'use strict';

/**
 * tests/run-stats-weekly.test.js
 *
 * WORK-TODO #86 (2026-12-06): the weekly estimated-cost line (lib/run-stats-weekly.js),
 * over a fake clock, a temp state file and an injected run record.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

const { createRunStatsWeekly } = require('../lib/run-stats-weekly');

let dir;
let stateFile;
beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'run-stats-weekly-'));
    stateFile = path.join(dir, 'run-stats-weekly.json');
});
afterEach(() => {
    jest.restoreAllMocks();
    fs.rmSync(dir, { recursive: true, force: true });
});

// 2026-12-07 is a Monday. Toronto is UTC-5 in December, UTC-4 in July.
const MON_0800_EST = new Date('2026-12-07T13:00:00Z');
const MON_0759_EST = new Date('2026-12-07T12:59:00Z');
const SUN_EVENING = new Date('2026-12-07T04:00:00Z'); // Sunday 23:00 Toronto
const TUE = new Date('2026-12-08T15:00:00Z');
const MON_0800_EDT = new Date('2026-07-06T12:00:00Z');
const MON_0759_EDT = new Date('2026-07-06T11:59:00Z');

const RUN = {
    agent_id: 'secretary', at: '2026-12-05T12:00:00Z', exit: 0, durationMs: 20000,
    numTurns: 3, costUsd: 0.06, maxQuietMs: 1000, maxRepeat: 1, alerts: [],
};

function weekly({ now, notify, readRuns } = {}) {
    const posts = [];
    const w = createRunStatsWeekly({
        notify: notify || (async (t) => { posts.push(t); return true; }),
        stateFile,
        now: () => now,
        readRuns: readRuns || (() => [RUN]),
    });
    return { w, posts };
}

test('not due before Monday 08:00 Toronto, in both DST phases', async () => {
    for (const now of [MON_0759_EST, SUN_EVENING, MON_0759_EDT]) {
        const { w, posts } = weekly({ now });
        await expect(w.tick()).resolves.toBe('not_due');
        expect(posts).toHaveLength(0);
    }
    expect(await weekly({ now: MON_0800_EDT }).w.tick()).toBe('posted');
});

test('posts the 7-day runs report once, and says the cost is an estimate', async () => {
    const { w, posts } = weekly({ now: MON_0800_EST });
    await expect(w.tick()).resolves.toBe('posted');
    await expect(w.tick()).resolves.toBe('already_posted');
    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatch(/Weekly Claude run cost \(estimate\)\*, week ending 2026-12-07/);
    expect(posts[0]).toMatch(/secretary/);
    expect(posts[0]).toMatch(/not an invoice/);
    expect(JSON.parse(fs.readFileSync(stateFile, 'utf8')).lastPostedWeek).toBe('2026-12-07');
});

test('a restart the same Monday does not post it twice; the next Monday does', async () => {
    await weekly({ now: MON_0800_EST }).w.tick();
    const again = weekly({ now: new Date('2026-12-07T18:00:00Z') });
    await expect(again.w.tick()).resolves.toBe('already_posted');
    const tuesday = weekly({ now: TUE });
    await expect(tuesday.w.tick()).resolves.toBe('not_due');
    const next = weekly({ now: new Date('2026-12-14T13:30:00Z') });
    await expect(next.w.tick()).resolves.toBe('posted');
});

test('a failed post records nothing and is tried again on the next check', async () => {
    let ok = false;
    const posts = [];
    const { w } = weekly({ now: MON_0800_EST, notify: async (t) => { posts.push(t); return ok; } });
    await expect(w.tick()).resolves.toBe('post_failed');
    expect(fs.existsSync(stateFile)).toBe(false);
    ok = true;
    await expect(w.tick()).resolves.toBe('posted');
    expect(posts).toHaveLength(2);
});

test('an unreadable run record is posted as a failure, never as an empty week', async () => {
    const { w, posts } = weekly({ now: MON_0800_EST, readRuns: () => { throw new Error('corrupt'); } });
    await w.tick();
    expect(posts[0]).toMatch(/Could not read the run record: corrupt/);
    expect(posts[0]).not.toMatch(/No Claude runs/);
});

test('a state file that cannot be written costs at most one post per process', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    stateFile = path.join(dir, 'blocker', 'x.json');
    fs.writeFileSync(path.join(dir, 'blocker'), 'a file, not a directory');
    const { w, posts } = weekly({ now: MON_0800_EST });
    await expect(w.tick()).resolves.toBe('posted');
    await expect(w.tick()).resolves.toBe('already_posted');
    expect(posts).toHaveLength(1);
    expect(console.error).toHaveBeenCalledWith(expect.stringMatching(/Could not record the weekly post/));
});

test('lib/background-watches.js starts it from RUN_STATS_WEEKLY_CHECK_MS and posts to ops', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'lib', 'background-watches.js'), 'utf8');
    expect(src).toMatch(/const RUN_STATS_WEEKLY_CHECK_MS = parseInt\(process\.env\.RUN_STATS_WEEKLY_CHECK_MS \|\| '3600000', 10\);\s*if \(RUN_STATS_WEEKLY_CHECK_MS > 0\) \{\s*const weekly = createRunStatsWeekly\(\{ notify: postToOps \}\);\s*startPeriodic\('run-stats-weekly', \(\) => weekly\.tick\(\)/);
});
