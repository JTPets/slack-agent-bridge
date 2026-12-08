/**
 * lib/email-check.js
 *
 * Deterministic scheduled inbox check for the email-monitor agent.
 *
 * LOGIC CHANGE 2026-09-14: Created. The scheduled `check-inbox` job used to post
 * a prose TASK: message to the email-monitor channel, which bridge-agent picked
 * up and handed to an LLM with instructions to "check the email inbox". Nothing
 * in that path ever called lib/integrations/gmail.js: the LLM ran in an empty
 * scratch directory with no mailbox access of any kind, so the summary it posted
 * every 30 minutes was either a refusal or an invention. This module replaces
 * that dispatch with a fetch the operator can reason about:
 *
 *   gmail.fetchRecentEmails()  ->  emailCategorizer.categorizeEmails()  ->  Slack
 *
 * No model decides what matters. Filtering is entirely
 * agents/email-monitor/memory/rules.json, read on every run by
 * emailCategorizer.loadRules().
 *
 * READ-ONLY. Gmail list/get only - never sends, deletes, archives, labels or
 * unsubscribes (the declared `gmail-unsubscribe` permission is WORK-TODO #29).
 *
 * A check that finds nothing and a check that failed are different outcomes and
 * are reported differently - see runInboxCheck()'s `status`.
 *
 * LOGIC CHANGE 2026-10-02: a successful SCHEDULED check that finds nothing to act
 * on no longer posts at all. Whether and what it posts is
 * lib/email-check-report.js; failures still escalate from here, unchanged.
 */

'use strict';

const fs = require('fs');
const path = require('path');

const gmail = require('./integrations/gmail');
const emailCategorizer = require('./integrations/email-categorizer');
const notifyOwner = require('./notify-owner');
const report = require('./email-check-report');
const alertIntake = require('./sqtools-alert-intake');
const mailSenders = require('./mail-senders');
const memoryCapture = require('./memory-capture');

// Where the last successful check time is recorded, so a missed or failed cycle
// does not silently drop the emails that arrived during it. Runtime state:
// agents/*/memory/* is gitignored except for an allowlist this file is not on.
const STATE_FILE = path.join(__dirname, '..', 'agents', 'email-monitor', 'memory', 'check-state.json');

// Ceiling on how far back a check will look when state is missing or stale.
// Without it, a first run (or a run after a long outage) would pull the entire
// inbox in one pass and rate-limit itself against #sqtools-ops.
const MAX_LOOKBACK_MS = Number(process.env.EMAIL_CHECK_MAX_LOOKBACK_MS) || 24 * 60 * 60 * 1000;

// Ceiling on messages fetched per check. Gmail's list cap, not a filter.
const MAX_RESULTS = Number(process.env.EMAIL_CHECK_MAX_RESULTS) || 50;

// Outcome statuses. `ok` is the only one that means the check ran; everything
// else needs a human, which is why runInboxCheck escalates on all of them.
const STATUS = {
    OK: 'ok',
    NOT_CONFIGURED: 'not_configured',
    FETCH_FAILED: 'fetch_failed',
    CATEGORIZE_FAILED: 'categorize_failed',
};

/**
 * Read the last successful check time. A missing or unreadable state file means
 * "first run" and falls back to the lookback ceiling; the reason is carried in
 * the verdict so a file that can never be read shows up rather than quietly
 * re-scanning the same window forever.
 *
 * @param {string} [stateFile] - Override path (tests)
 * @returns {{ lastSuccessfulCheckAt: string|null, lastHeartbeatDay: string|null, error: string|null }}
 */
function readState(stateFile = STATE_FILE) {
    try {
        if (!fs.existsSync(stateFile)) {
            return { lastSuccessfulCheckAt: null, lastHeartbeatDay: null, error: null };
        }
        const parsed = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
        const stamp = parsed?.lastSuccessfulCheckAt;
        // A missing heartbeat day reads as "not posted today", so the next check posts one.
        const lastHeartbeatDay = typeof parsed?.lastHeartbeatDay === 'string' ? parsed.lastHeartbeatDay : null;
        if (typeof stamp !== 'string' || Number.isNaN(Date.parse(stamp))) {
            return { lastSuccessfulCheckAt: null, lastHeartbeatDay, error: 'lastSuccessfulCheckAt is missing or unparseable' };
        }
        return { lastSuccessfulCheckAt: stamp, lastHeartbeatDay, error: null };
    } catch (err) {
        return { lastSuccessfulCheckAt: null, lastHeartbeatDay: null, error: err.message };
    }
}

/**
 * Record a successful check time.
 *
 * @param {Date} at - Time to record
 * @param {string} [stateFile] - Override path (tests)
 * @param {string|null} [lastHeartbeatDay] - Toronto day the daily heartbeat last posted
 * @returns {{ written: boolean, error: string|null }}
 */
function writeState(at, stateFile = STATE_FILE, lastHeartbeatDay = null) {
    try {
        fs.mkdirSync(path.dirname(stateFile), { recursive: true });
        fs.writeFileSync(stateFile, JSON.stringify({ lastSuccessfulCheckAt: at.toISOString(), lastHeartbeatDay }, null, 2));
        return { written: true, error: null };
    } catch (err) {
        return { written: false, error: err.message };
    }
}

/**
 * Work out the window this check should cover.
 *
 * @param {Date} now - Current time
 * @param {string|null} lastSuccessfulCheckAt - ISO stamp from state, or null
 * @returns {{ since: Date, sinceSource: string }}
 */
function resolveWindow(now, lastSuccessfulCheckAt) {
    const floor = new Date(now.getTime() - MAX_LOOKBACK_MS);
    if (!lastSuccessfulCheckAt) {
        return { since: floor, sinceSource: 'lookback_ceiling' };
    }
    const last = new Date(lastSuccessfulCheckAt);
    if (last.getTime() < floor.getTime()) {
        return { since: floor, sinceSource: 'lookback_ceiling_capped' };
    }
    return { since: last, sinceSource: 'last_successful_check' };
}

/**
 * Run one deterministic inbox check. Every non-`ok` status escalates through
 * notifyOwner.taskFailed(), which posts to #sqtools-ops AND sends a CRITICAL
 * owner notification, so a check that stops working reaches a person rather
 * than a log line. Dependencies are injectable so the whole path is testable
 * without a network, a Slack workspace or a mailbox.
 *
 * @param {Object} [deps] - Injectable dependencies
 * @param {Object} [deps.slack] - Slack WebClient (for the summary post)
 * @param {string} [deps.channelId] - Channel to post the summary to
 * @param {Object} [deps.gmailClient=gmail] - Module exposing fetchRecentEmails
 * @param {Object} [deps.categorizer=emailCategorizer] - Module exposing categorizeEmails
 * @param {Object} [deps.notifier=notifyOwner] - Module exposing taskFailed
 * @param {Date} [deps.now] - Clock override
 * @param {string} [deps.stateFile] - State file override
 * @param {boolean} [deps.onDemand=false] - A person ran it: always post. A scheduled
 *   check posts only for the reasons in lib/email-check-report.js decidePost().
 * @param {string|null} [deps.secretaryChannelId] - Where SqTools alerts post; [deps.alertStateFile] overrides their state
 * @param {string} [deps.senderFile] - Sender ledger override (lib/mail-senders.js, #88)
 * @returns {Promise<{ status: string, ok: boolean, fetched: number, since: string, summary: Object|null, error: string|null, posted: boolean, postReasons: string[], escalated: boolean, stateWritten: boolean }>}
 */
async function runInboxCheck(deps = {}) {
    const {
        slack = null,
        channelId = null,
        gmailClient = gmail,
        categorizer = emailCategorizer,
        notifier = notifyOwner,
        now = new Date(),
        stateFile = STATE_FILE,
        onDemand = false,
        secretaryChannelId = null,
        alertStateFile = alertIntake.STATE_FILE,
        senderFile = mailSenders.STATE_FILE,
    } = deps;

    const state = readState(stateFile);
    const { since, sinceSource } = resolveWindow(now, state.lastSuccessfulCheckAt);

    /**
     * Post the summary of a successful check. Failure to post is itself a
     * failure - a check nobody can see did not happen.
     */
    const post = async (text) => {
        if (!slack || !channelId) return false;
        try {
            await slack.chat.postMessage({ channel: channelId, text, unfurl_links: false });
            return true;
        } catch (err) {
            console.error('[email-check] Failed to post inbox summary:', err.message);
            return false;
        }
    };

    /**
     * Escalate a failed check to a human via #sqtools-ops and a CRITICAL owner
     * notification. Never swallows: an escalation that itself fails is logged.
     */
    const escalate = async (status, message) => {
        console.error(`[email-check] ${status}: ${message}`);
        try {
            const result = await notifier.taskFailed(
                { description: 'Scheduled inbox check (email-monitor)' },
                `${status}: ${message}`,
                { elapsed: '0' }
            );
            return Boolean(result?.opsPosted || result?.ownerNotified);
        } catch (err) {
            console.error('[email-check] Failed to escalate inbox check failure:', err.message);
            return false;
        }
    };

    const base = {
        fetched: 0,
        since: since.toISOString(),
        sinceSource,
        summary: null,
        posted: false,
        postReasons: [],
        stateWritten: false,
        stateError: state.error,
    };

    // ---- Fetch ----
    let fetch;
    try {
        fetch = await gmailClient.fetchRecentEmails(since, MAX_RESULTS, { sanitize: true });
    } catch (err) {
        return { ...base, status: STATUS.FETCH_FAILED, ok: false, error: err.message, escalated: await escalate(STATUS.FETCH_FAILED, err.message) };
    }

    if (!fetch.ok) {
        const status = fetch.reason === 'no_credentials' || fetch.reason === 'service_account_key_missing'
            ? STATUS.NOT_CONFIGURED
            : STATUS.FETCH_FAILED;
        const message = fetch.error || `Gmail fetch failed (${fetch.reason || 'unknown reason'})`;
        return { ...base, status, ok: false, error: message, escalated: await escalate(status, message) };
    }

    // LOGIC CHANGE 2026-11-02: SqTools alerts go to the secretary's intake, before and
    // instead of the generic rules (which misfiled them as urgent/vendor_deal).
    const { sqtools, rest } = alertIntake.partition(fetch.emails);
    base.sqtools = await alertIntake.processSqToolsAlerts({
        emails: sqtools, slack, channelId: secretaryChannelId, fallbackChannelId: channelId, now, stateFile: alertStateFile,
    });
    if (base.sqtools.error) await escalate('sqtools_alert_intake_failed', base.sqtools.error);
    // LOGIC CHANGE 2026-11-25 (#88): bulk senders and their unsubscribe links, for `ASK: unsubscribe`.
    base.senders = mailSenders.recordBulkMail(fetch.emails, { now, file: senderFile });
    if (base.senders.error) await escalate('sender_ledger_failed', base.senders.error);
    // LOGIC CHANGE 2026-12-08 (#95 phase 2): the owner's "Remember" emails become suggested saves.
    base.memory = await memoryCapture.captureRememberEmails({ emails: fetch.emails, slack, channel: secretaryChannelId || channelId, now });
    if (base.memory.error) await escalate('memory_capture_failed', base.memory.error);

    // ---- Filter (rules file, no model) ----
    let summary;
    try {
        summary = categorizer.categorizeEmails(rest);
    } catch (err) {
        return { ...base, fetched: fetch.emails.length, status: STATUS.CATEGORIZE_FAILED, ok: false, error: err.message, escalated: await escalate(STATUS.CATEGORIZE_FAILED, err.message) };
    }

    // ---- Report ---- (LOGIC CHANGE 2026-10-02: a routine scheduled check posts only
    // when decidePost() finds a reason; see the header and lib/email-check-report.js.)
    const partial = fetch.reason === 'partial' ? fetch.error : null;
    const decision = report.decidePost({
        summary,
        partial,
        onDemand,
        now,
        lastSuccessfulCheckAt: state.lastSuccessfulCheckAt,
        lastHeartbeatDay: state.lastHeartbeatDay,
    });
    const posted = decision.post
        ? await post(report.formatOkMessage({ since, summary, partial, reasons: decision.reasons, gapMs: decision.gapMs }, categorizer))
        : false;
    // The heartbeat day only advances when a post actually landed, so a failed
    // heartbeat post is retried on the next check rather than skipped for the day.
    const heartbeatDay = posted ? report.torontoDay(now) : state.lastHeartbeatDay;
    const written = writeState(now, stateFile, heartbeatDay);

    // A state file that cannot be written means the next check re-scans this
    // window. Visible, not silent - but the check itself succeeded.
    if (!written.written) {
        await escalate('state_write_failed', `Inbox check succeeded but could not record its timestamp: ${written.error}. The next check will re-scan from ${since.toISOString()}.`);
    }

    return {
        ...base,
        status: STATUS.OK,
        ok: true,
        fetched: fetch.emails.length,
        summary,
        error: fetch.reason === 'partial' ? fetch.error : null,
        posted,
        postReasons: decision.reasons,
        escalated: false,
        stateWritten: written.written,
    };
}

module.exports = {
    runInboxCheck, STATUS, STATE_FILE, MAX_LOOKBACK_MS, MAX_RESULTS,
    readState, writeState, resolveWindow, // exported for testing
    // Re-exported from lib/email-check-report.js so existing callers are unchanged.
    formatOkMessage: report.formatOkMessage,
};
