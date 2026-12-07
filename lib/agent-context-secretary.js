/**
 * lib/agent-context-secretary.js
 *
 * The secretary's two owner-facing fact blocks: every pending owner task, and the
 * SqTools alerts of the last 24 hours with the text of each alert's email.
 *
 * LOGIC CHANGE 2026-12-07: John replied to the secretary's briefing and she said she
 * could see only "the top 5 of your 43 pending owner tasks" and had "no details" on a
 * failed SqTools job. Both were true of her context, not of the bridge: the context
 * carried the first 5 tasks (a 2026-03-28 cut meant to keep the BRIEFING short), and
 * an alert record kept only its subject. The briefing template now does the shortening
 * (lib/agent-task-catalogue.js), so a reply in her channel sees the whole list, and
 * each alert record keeps a bounded excerpt of its email (lib/sqtools-alerts.js
 * alertExcerpt). buildSqToolsAlertLines moved here from lib/agent-context-ops.js,
 * which re-exports it.
 */

'use strict';

const { formatTimestamp } = require('./time-format');
const { ownerTasks } = require('./agent-context-sources');
const { wrapEmailContent } = require('./integrations/email-prompt-wrap');

// Enough for every checklist step there is today (43 on 2026-12-07) with room to
// grow. Past it the prompt says how many were left out and where the rest are.
const MAX_OWNER_TASK_LINES = 80;
const MAX_ALERTS = 10;
const PRIORITY_LABEL = { high: '[HIGH]', medium: '[MED]', low: '[LOW]' };

/**
 * Every pending owner task, highest priority first, each with the agent id and step
 * number `ASK: activate <id> done <n>` takes.
 *
 * @param {{ maxLines?: number, getPendingTasks?: Function }} [opts]
 * @returns {string[]}
 */
function buildOwnerTaskLines(opts = {}) {
    const max = opts.maxLines || MAX_OWNER_TASK_LINES;
    const read = opts.getPendingTasks || (() => ownerTasks.getPendingTasks());
    let pending;
    try {
        pending = read();
    } catch (err) {
        console.error('[agent-context] Failed to fetch owner tasks:', err.message);
        return ['PENDING OWNER TASKS: Unable to load'];
    }
    if (!pending || pending.length === 0) return ['PENDING OWNER TASKS: All complete!'];

    const lines = [
        `PENDING OWNER TASKS (all ${pending.length}, highest priority first):`,
        'An "Add X to .env" step clears itself once the variable is set. Any other step John marks done with `ASK: activate <agent id> done <step>` in #claude-bridge.',
    ];
    for (const t of pending.slice(0, max)) {
        const where = t.agentId && Number.isInteger(t.taskIndex) ? ` (${t.agentId} step ${t.taskIndex + 1})` : '';
        lines.push(`- ${PRIORITY_LABEL[t.priority] || '[MED]'} [${t.agentName}]${where} ${t.description}`);
    }
    if (pending.length > max) {
        lines.push(`(${pending.length - max} more not listed here; \`ASK: my tasks\` in #claude-bridge lists them all)`);
    }
    return lines;
}

/**
 * The secretary's view of email: when the inbox was last read, and the SqTools
 * alerts recorded in the last 24 hours, each with its email's text when recorded.
 *
 * LOGIC CHANGE 2026-11-02: the secretary was given no email facts at all, so her
 * briefing guessed, and from 2026-10 told the owner "the Gmail connection has
 * expired" while the email-monitor's checks were succeeding. She is now told
 * whether the inbox is being read, and what SqTools reported.
 *
 * @param {Date} now
 * @param {{ checkStateFile?: string, alertStateFile?: string }} [files] - Overrides (tests)
 * @returns {string[]}
 */
function buildSqToolsAlertLines(now, files = {}) {
    const lines = [];
    try {
        const { readState } = require('./email-check');
        const last = readState(files.checkStateFile).lastSuccessfulCheckAt;
        lines.push(last
            ? `EMAIL: the email-monitor last read the inbox successfully at ${formatTimestamp(new Date(last))}. You do not read email yourself.`
            : 'EMAIL: no successful inbox check is recorded on this machine. You do not read email yourself.');
        const { recentAlerts } = require('./sqtools-alert-intake');
        const result = recentAlerts(new Date(now.getTime() - 24 * 60 * 60 * 1000), files.alertStateFile);
        if (!result.available) {
            lines.push(`SQTOOLS ALERTS: unable to load (${result.reason})`);
            return lines;
        }
        const shown = result.alerts.filter(a => a.severity !== 'ok');
        lines.push(shown.length ? `SQTOOLS ALERTS (last 24 hours, ${shown.length}):` : 'SQTOOLS ALERTS (last 24 hours): none');
        for (const a of shown.slice(0, MAX_ALERTS)) {
            lines.push(`- [${a.severity.toUpperCase()}] ${a.title}: ${a.detail}${a.next ? ` (next: ${a.next})` : ''}`);
            lines.push(...alertTextLines(a));
        }
    } catch (err) {
        console.error('[agent-context] Failed to load SqTools alerts:', err.message);
        lines.push('SQTOOLS ALERTS: unable to load');
    }
    return lines;
}

/**
 * The email text of one recorded alert, as an untrusted block, or a line saying it
 * was not kept (records written before 2026-12-07 hold the subject only).
 *
 * @param {{ excerpt?: string, receivedAt?: string }} alert
 * @returns {string[]}
 */
function alertTextLines(alert) {
    if (!alert.excerpt) return ['  (the email text was not recorded for this alert; John has the email)'];
    const date = alert.receivedAt ? formatTimestamp(new Date(alert.receivedAt)) : undefined;
    return wrapEmailContent(alert.excerpt, date ? { date } : {}).split('\n').map(l => `  ${l}`);
}

module.exports = {
    MAX_OWNER_TASK_LINES,
    buildOwnerTaskLines,
    buildSqToolsAlertLines,
    alertTextLines,
};
