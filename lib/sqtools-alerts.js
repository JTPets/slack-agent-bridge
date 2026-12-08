/**
 * lib/sqtools-alerts.js
 *
 * Which emails are SqTools alerts, and what each one is.
 *
 * LOGIC CHANGE 2026-11-02: Created. SqTools reaches the bridge only by email (the
 * bridge has no SqTools access, by design). Its alerts already arrive in the inbox
 * the email-monitor reads, and the generic rules in
 * agents/email-monitor/memory/rules.json misfiled them: every "Min Stock
 * Auto-Adjustment" was flagged `urgent`, and every "Expiry Discount Report" and
 * "Job OK: ..." was flagged `vendor_deal`, because the keywords `urgent`,
 * `discount` and `promo` appear in them. This module recognises them by sender and
 * subject prefix and classifies them from a catalogue, so no model decides what an
 * alert means.
 *
 * THE CATALOGUE IS A COPY OF SQTOOLS' SUBJECT TEMPLATES, read from
 * JTPets/SquareDashboardTool at 0eef658 (2026-11-02): utils/email-notifier.js
 * builds `[SqTools] ALERT: <subject>` (sendAlert), `[SqTools] CRITICAL: <subject>`
 * (sendCritical), `[SqTools] Daily Heartbeat — System Healthy` and
 * `[SqTools] Test Email`; each `sendAlert(` call site supplies the subject. A
 * subject SqTools adds later matches no entry and is classified `unrecognised`,
 * which is surfaced for review, never dropped.
 *
 * Severity says what the owner owes the alert:
 *   action - something is broken or waiting on a person; needs acknowledgement
 *   review - a report with findings worth reading; needs acknowledgement
 *   info   - a routine report of work SqTools did; logged, posted, no ack
 *   ok     - a liveness signal (heartbeat, Job OK, clean digest); counted only
 *
 * TRUST: the sender check is on the From header, which a sender outside the
 * domain can forge. Nothing here acts on an alert: the worst a forged one can do
 * is cause a Slack post. Subjects and bodies have already been through
 * lib/integrations/email-sanitizer.js by the Gmail fetch.
 *
 * Pure: no I/O, no Slack, no state.
 */

'use strict';

const { SEVERITY, NEEDS_ACK, KINDS, DAILY_REPORT, HEARTBEAT, TEST_EMAIL, CRITICAL, UNRECOGNISED } = require('./sqtools-alert-catalogue');

// LOGIC CHANGE 2026-11-02: the address SqTools sends from in production. Observed on
// every SqTools alert in #email-monitor-agent 2026-10-13..2026-11-02 as
// `JT Pets - SqTools Alerts <jtpets@jtpets.ca>`.
const DEFAULT_SENDERS = 'jtpets@jtpets.ca';

const SUBJECT_PREFIX = /^\s*\[SqTools\]\s*/i;

// The most of an alert email's text kept on its record (alertExcerpt).
const EXCERPT_MAX = 1500;

/**
 * The configured sender addresses, lower-cased.
 *
 * @param {string} [raw] - Comma-separated list (default SQTOOLS_ALERT_SENDERS)
 * @returns {string[]}
 */
function configuredSenders(raw = process.env.SQTOOLS_ALERT_SENDERS || DEFAULT_SENDERS) {
    return String(raw).split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
}

/**
 * The bare address out of a From header (`Name <a@b>` or `a@b`).
 *
 * @param {string} from
 * @returns {string}
 */
function senderAddress(from) {
    const text = String(from || '');
    const angle = text.match(/<([^>]+)>/);
    return (angle ? angle[1] : text).trim().toLowerCase();
}

/**
 * True when the email came from a SqTools sender AND carries the `[SqTools]`
 * subject prefix. Both, so a person writing from the same address is not an alert.
 *
 * @param {{ from?: string, subject?: string }} email
 * @param {string[]} [senders]
 * @returns {boolean}
 */
function isSqToolsAlert(email, senders = configuredSenders()) {
    if (!email) return false;
    return senders.includes(senderAddress(email.from)) && SUBJECT_PREFIX.test(String(email.subject || ''));
}

/**
 * Facts read out of a cycle count report body. The body is SqTools' HTML table
 * after the Gmail fetch stripped the tags, so labels and values may be separated
 * by any whitespace. Unparseable is `null`, never 0.
 *
 * @param {string} body
 * @returns {{ discrepancies: number|null, totalVariance: number|null }}
 */
function cycleCountFacts(body) {
    const text = String(body || '');
    const disc = text.match(/Discrepancies Found:\s*(\d+)/i);
    const variance = text.match(/Total Variance:\s*(-?\d+(?:\.\d+)?)/i);
    return {
        discrepancies: disc ? Number(disc[1]) : null,
        totalVariance: variance ? Number(variance[1]) : null,
    };
}

/**
 * Classify one SqTools email. Call only on an email isSqToolsAlert() accepted.
 *
 * @param {{ id?: string, subject?: string, body?: string, snippet?: string, date?: string }} email
 * @returns {{ kind: string, severity: string, title: string, detail: string, next: string|null, needsAck: boolean, facts: Object, source: string|null }}
 */
function classify(email) {
    const subject = String(email.subject || '').replace(SUBJECT_PREFIX, '');
    let entry;
    let detail = subject.trim();
    const marker = subject.match(/^(ALERT|CRITICAL):\s*/i);

    // LOGIC CHANGE 2026-12-08 (#93): a "Daily report ..." prefix is removed before the
    // catalogue is matched, and an unmarked subject is matched against it too.
    const known = (text) => KINDS.find(k => k.match.test(text.replace(DAILY_REPORT, '')));
    if (marker) {
        detail = subject.slice(marker[0].length).trim();
        entry = marker[1].toUpperCase() === 'CRITICAL' ? CRITICAL : (known(detail) || UNRECOGNISED);
    } else if (/^Daily Heartbeat/i.test(subject)) {
        entry = HEARTBEAT;
    } else if (/^Test Email/i.test(subject)) {
        entry = TEST_EMAIL;
    } else {
        entry = known(detail) || UNRECOGNISED;
    }

    let severity = entry.severity;
    let facts = {};
    // LOGIC CHANGE 2026-11-02: a cycle count with no discrepancies is routine; one
    // with discrepancies is the variance the owner asked to be alerted on. A body
    // that cannot be read stays at REVIEW rather than being downgraded.
    if (entry.kind === 'cycle_count') {
        facts = cycleCountFacts(email.body || email.snippet);
        if (facts.discrepancies === 0) severity = SEVERITY.INFO;
        else if (facts.discrepancies > 0) severity = SEVERITY.ACTION;
    }

    return {
        kind: entry.kind,
        severity,
        title: entry.title,
        detail,
        next: entry.next,
        needsAck: NEEDS_ACK.has(severity),
        facts,
        source: entry.source,
    };
}

/**
 * The text of an alert's email, kept on its record so the secretary can answer a
 * question about it. The body was already sanitised for prompts at fetch
 * (lib/integrations/gmail-message.js); whitespace is collapsed and the result capped.
 * No body is null, never an empty string.
 *
 * LOGIC CHANGE 2026-12-07: a record kept only the subject, so asked about a failed
 * job the secretary had "no details beyond" its name.
 *
 * @param {{ body?: string, snippet?: string }} email
 * @param {number} [max]
 * @returns {string|null}
 */
function alertExcerpt(email, max = EXCERPT_MAX) {
    const text = String((email && (email.body || email.snippet)) || '').replace(/\s+/g, ' ').trim();
    if (!text) return null;
    return text.length > max ? `${text.slice(0, max)} [cut]` : text;
}

module.exports = {
    SEVERITY,
    KINDS,
    DEFAULT_SENDERS,
    configuredSenders,
    senderAddress,
    isSqToolsAlert,
    cycleCountFacts,
    classify,
    alertExcerpt,
    EXCERPT_MAX,
};
