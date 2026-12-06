'use strict';

/**
 * lib/run-stats-weekly.js
 *
 * WORK-TODO #86 (2026-12-06): the optional weekly line. Once a week, on Monday from
 * 08:00 Toronto, the last 7 days of Claude runs (the same text `ASK: runs 7` gives,
 * lib/run-stats-report.js) are posted to #sqtools-ops, so the estimated cost per agent
 * is seen without anyone asking for it.
 *
 * - Checked every RUN_STATS_WEEKLY_CHECK_MS (default hourly; 0 turns it off) by
 *   lib/background-watches.js, which reads that variable. The check is cheap: it reads the clock and, on a Monday
 *   from 08:00, a small state file.
 * - Posted at most once per week: the Monday it was posted for is kept in
 *   `$WORK_DIR/run-stats-weekly.json` (WORK_DIR is a bind mount on the box, so a restart
 *   or a recreate does not post it twice), and in memory, so a state file that cannot
 *   be written costs at most one post per process, never one per hour.
 * - Recorded only when the post landed: a failed post is tried again on the next check.
 * - An unreadable run record is posted as the failure it is, never as an empty week.
 * - It says the cost is an estimate (the report's own last line).
 */

const fs = require('fs');
const path = require('path');

const { zonedParts, dayKey, STORE_TIME_ZONE } = require('./time-format');
const { handleRuns } = require('./run-stats-report');

const DEFAULT_STATE_FILE = path.join(process.env.WORK_DIR || '/tmp/bridge-agent', 'run-stats-weekly.json');
const POST_WEEKDAY = 1; // Monday
const POST_FROM_HOUR = 8;

function readState(file) {
    try {
        return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (err) {
        return {};
    }
}

function writeState(file, state) {
    const tmp = `${file}.${process.pid}.tmp`;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
    fs.renameSync(tmp, file);
}

/**
 * @param {object} deps
 * @param {Function} deps.notify - (text) => Promise<boolean>, true when the post landed
 * @param {string} [deps.stateFile]
 * @param {Function} [deps.now] - () => Date, for tests
 * @param {Function} [deps.readRuns] - for tests; defaults to lib/run-stats-store.js
 * @returns {{ tick: Function }} tick() resolves to 'not_due' | 'already_posted' | 'posted' | 'post_failed'
 */
function createRunStatsWeekly({ notify, stateFile = DEFAULT_STATE_FILE, now = () => new Date(), readRuns } = {}) {
    let postedInProcess = null;

    async function tick() {
        const at = now();
        const p = zonedParts(at, STORE_TIME_ZONE);
        if (p.weekday !== POST_WEEKDAY || p.hour < POST_FROM_HOUR) return 'not_due';
        const week = dayKey(at, STORE_TIME_ZONE);
        if (postedInProcess === week || readState(stateFile).lastPostedWeek === week) return 'already_posted';

        const report = await handleRuns({ args: '7' }, readRuns ? { readRuns, now: at } : { now: at });
        const text = `:bar_chart: *Weekly Claude run cost (estimate)*, week ending ${week}\n${report.text}`;
        if (!(await notify(text))) return 'post_failed';

        postedInProcess = week;
        try {
            writeState(stateFile, { lastPostedWeek: week, postedAt: at.toISOString() });
        } catch (err) {
            console.error(`[run-stats-weekly] Could not record the weekly post (${err.message}); a restart this Monday may post it again`);
        }
        return 'posted';
    }

    return { tick };
}

module.exports = { createRunStatsWeekly, DEFAULT_STATE_FILE, POST_WEEKDAY, POST_FROM_HOUR };
