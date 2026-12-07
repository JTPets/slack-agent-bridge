'use strict';

/**
 * lib/security-review-state.js
 *
 * LOGIC CHANGE 2026-12-07 (owner, after the 2026-12-07 cost spike: "security should only
 * run if the hash changed?"). New file. The nightly review read "the last 24 hours" every
 * time it ran, so an `ASK: audit` after the 01:00 run, or two runs inside a day, reviewed
 * the same commits again at full model cost, and nothing recorded what had been reviewed.
 *
 * This module is that record and the choice it drives:
 *   - `$WORK_DIR/security-review-state.json` holds, per repository, the HEAD sha of the
 *     last review whose report REACHED Slack (recorded by lib/nightly-security-review.js
 *     after the post, so a lost report is reviewed again).
 *   - reviewWindow: HEAD equal to the recorded sha is UNCHANGED (no model call); a
 *     recorded sha that is an ancestor of HEAD gives exactly the commits since it; no
 *     record, or one outside the --depth 100 clone, falls back to the 24-hour window.
 * Under jest nothing is read from or written to the live file unless init({ file }) was
 * called. Written temp-then-rename; an unreadable file is reported and treated as empty.
 */

const fs = require('fs');
const path = require('path');

const DEFAULT_FILE = path.join(process.env.WORK_DIR || '/tmp/bridge-agent', 'security-review-state.json');
let stateFile = null;

function init({ file } = {}) {
    stateFile = file || null;
}

function activeFile() {
    if (stateFile) return stateFile;
    return process.env.JEST_WORKER_ID ? null : DEFAULT_FILE;
}

function readAll() {
    const file = activeFile();
    if (!file) return {};
    try {
        const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (err) {
        if (err.code !== 'ENOENT') console.error('[security-review-state] Unreadable, treated as empty:', err.message);
        return {};
    }
}

/** The sha last reviewed and reported for `repo`, or null. */
function lastReviewed(repo) {
    const entry = readAll()[repo];
    return entry && typeof entry.head === 'string' ? entry.head : null;
}

/** Record that `head` of `repo` was reviewed. Never throws; returns { ok, error? }. */
function recordReviewed(repo, head, now = new Date()) {
    const file = activeFile();
    // Under jest with no init() there is no file to record into; that is not a failure.
    if (!file) return { ok: true, recorded: false };
    try {
        const all = readAll();
        all[repo] = { head, at: now.toISOString() };
        fs.mkdirSync(path.dirname(file), { recursive: true });
        const tmp = `${file}.${process.pid}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(all, null, 2));
        fs.renameSync(tmp, file);
        return { ok: true };
    } catch (err) {
        return { ok: false, error: err.message };
    }
}

/** Record every reviewed result once its report reached Slack; returns the failures, worded. */
function recordReported(results, now = new Date()) {
    const failures = [];
    for (const r of results) {
        const rec = recordReviewed(r.repo, r.head, now);
        if (!rec.ok) failures.push(`${r.repo} @ ${r.head.slice(0, 7)} was not recorded as reviewed (${rec.error}); the next run reviews it again`);
    }
    return failures;
}

/**
 * Which commits a review of the clone covers.
 * @returns {Promise<object>} { unchanged: true, head } or { head, commits, commitLog, diff, since }
 */
async function reviewWindow(git, dir, last) {
    const head = await git.getHead(dir);
    if (last && last === head) return { unchanged: true, head };
    if (last && await git.isAncestorOfHead(dir, last)) {
        const commits = await git.getCommitsSince(dir, last);
        if (commits.length === 0) return { head, commits, commitLog: '', diff: '', since: last };
        return {
            head, commits, since: last,
            commitLog: await git.getCommitLogSince(dir, last),
            diff: await git.getDiffSince(dir, last),
        };
    }
    const commits = await git.getRecentCommits(dir);
    if (commits.length === 0) return { head, commits, commitLog: '', diff: '', since: null };
    return {
        head, commits, since: null,
        commitLog: await git.getCommitLog(dir, commits),
        diff: await git.getDiff(dir, commits),
    };
}

module.exports = { init, lastReviewed, recordReviewed, recordReported, reviewWindow, DEFAULT_FILE };
