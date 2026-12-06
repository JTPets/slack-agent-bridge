'use strict';

/**
 * tests/update-drain.test.js
 *
 * Tests lib/update-drain.js — the pending-update marker — and THE GUARD that the
 * poll loop actually refuses a dispatch while one is set.
 *
 * How the second half is tested
 * ------------------------------
 * Until 2026-12-06 it was a source walk, because bridge-agent.js validates config and
 * arms a poll interval at load and cannot be required. Since WORK-TODO #10 split it,
 * the refusal (lib/dispatch-drain.js) and the TASK: intake that consults it
 * (lib/poll-task-intake.js) are real modules, so the guard drives them for real against
 * the real marker file. One source assertion remains: the poll sweep hands every fresh
 * TASK: to that intake.
 *
 * What is NOT claimed by any of this
 * ----------------------------------
 * None of it says a self-update happens. `auto-update.js` is started by nothing
 * (WORK-TODO #17), so the marker is written by a process that does not run today.
 * The bridge-side refusal is live code on the live path; it simply never fires until
 * something starts the updater. These tests assert the mechanism, not a deployment.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

const originalWorkDir = process.env.WORK_DIR;
const originalStale = process.env.UPDATE_PENDING_STALE_MS;
const originalInterval = process.env.CHECK_INTERVAL_MS;

const WORK_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'update-drain-'));
process.env.WORK_DIR = WORK_DIR;

const drain = require('../lib/update-drain');

const MARKER = path.join(WORK_DIR, '.update-pending');
const COMMIT = 'bbbbbbb2222222222222222222222222222222bb';

let logSpy;
let warnSpy;
let errorSpy;

beforeEach(() => {
    logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    fs.rmSync(MARKER, { force: true });
    delete process.env.UPDATE_PENDING_STALE_MS;
    delete process.env.CHECK_INTERVAL_MS;
});

afterEach(() => {
    logSpy.mockRestore();
    warnSpy.mockRestore();
    errorSpy.mockRestore();
    jest.clearAllMocks();
});

afterAll(() => {
    // Restore every global this suite moved — jest runs several files per worker
    // process, so leaking any of these hands another suite our deleted temp dir or
    // our shortened staleness threshold.
    fs.rmSync(WORK_DIR, { recursive: true, force: true });
    const restore = (name, value) => {
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
    };
    restore('WORK_DIR', originalWorkDir);
    restore('UPDATE_PENDING_STALE_MS', originalStale);
    restore('CHECK_INTERVAL_MS', originalInterval);
});

describe('the marker records a waiting update', () => {
    test('no marker means no update is pending', () => {
        const state = drain.inspect({ markerFile: MARKER });
        expect(state.pending).toBe(false);
        expect(state.stale).toBe(false);
        expect(state.commit).toBeNull();
    });

    test('marking writes a readable marker naming the commit', () => {
        const result = drain.markPending({ commit: COMMIT, reason: 'waiting', markerFile: MARKER });
        expect(result.marked).toBe(true);
        expect(result.refreshed).toBe(false);

        const state = drain.inspect({ markerFile: MARKER });
        expect(state.pending).toBe(true);
        expect(state.commit).toBe(COMMIT);
        expect(state.reason).toBe('waiting');
        expect(state.format).toBe('json');
    });

    test('clearing removes it, and says whether it was there', () => {
        drain.markPending({ commit: COMMIT, markerFile: MARKER });

        const first = drain.clear({ markerFile: MARKER, reason: 'applied' });
        expect(first).toMatchObject({ cleared: true, existed: true });
        expect(drain.inspect({ markerFile: MARKER }).pending).toBe(false);

        const second = drain.clear({ markerFile: MARKER });
        expect(second).toMatchObject({ cleared: false, existed: false });
    });
});

describe('the wait has no ceiling, and the heartbeat is not one', () => {
    // These two clocks are the decided shape: an update may wait indefinitely, but a
    // marker nobody is refreshing is an orphan. Conflating them would either force
    // updates (forbidden) or leave the bridge refusing all work forever.

    test('a refresh keeps the original `since` for the same commit', () => {
        const t0 = 1_000_000_000_000;
        drain.markPending({ commit: COMMIT, markerFile: MARKER, now: t0 });

        const later = t0 + (45 * 60 * 1000);
        const refresh = drain.markPending({ commit: COMMIT, markerFile: MARKER, now: later });
        expect(refresh.refreshed).toBe(true);

        const state = drain.inspect({ markerFile: MARKER, now: later });
        expect(state.since).toBe(t0);
        expect(state.waitingMs).toBe(45 * 60 * 1000);
        // Refreshed, therefore NOT stale, however long it has been waiting.
        expect(state.sinceHeartbeatMs).toBe(0);
        expect(state.stale).toBe(false);
    });

    test('a different commit starts its own clock', () => {
        const t0 = 1_000_000_000_000;
        drain.markPending({ commit: COMMIT, markerFile: MARKER, now: t0 });

        const later = t0 + (90 * 60 * 1000);
        const other = 'ccccccc3333333333333333333333333333333cc';
        drain.markPending({ commit: other, markerFile: MARKER, now: later });

        const state = drain.inspect({ markerFile: MARKER, now: later });
        expect(state.commit).toBe(other);
        expect(state.since).toBe(later);
        expect(state.waitingMs).toBe(0);
    });

    test('a marker waiting for hours is NOT stale while its heartbeat continues', () => {
        const t0 = 1_000_000_000_000;
        let now = t0;
        drain.markPending({ commit: COMMIT, markerFile: MARKER, now });

        // Six hours of five-minute heartbeats. No ceiling: still pending, still not stale.
        for (let i = 0; i < 72; i++) {
            now += 5 * 60 * 1000;
            drain.markPending({ commit: COMMIT, markerFile: MARKER, now });
        }

        const state = drain.inspect({ markerFile: MARKER, now });
        expect(state.pending).toBe(true);
        expect(state.stale).toBe(false);
        expect(state.waitingMs).toBe(6 * 60 * 60 * 1000);
    });

    test('a marker whose heartbeat stopped is stale', () => {
        const t0 = 1_000_000_000_000;
        drain.markPending({ commit: COMMIT, markerFile: MARKER, now: t0 });

        const quiet = t0 + (25 * 60 * 1000); // > 4 x the 5-minute default interval
        const state = drain.inspect({ markerFile: MARKER, now: quiet });
        expect(state.pending).toBe(true);
        expect(state.stale).toBe(true);
    });

    test('the threshold follows the updater\'s own interval', () => {
        process.env.CHECK_INTERVAL_MS = '60000';
        expect(drain.defaultStaleAfterMs()).toBe(4 * 60000);

        process.env.UPDATE_PENDING_STALE_MS = '123456';
        expect(drain.defaultStaleAfterMs()).toBe(123456);
    });
});

describe('an orphaned marker is cleared and SAID, never honoured and never silent', () => {
    test('a stale marker is cleared with a verdict a caller can post', () => {
        const t0 = 1_000_000_000_000;
        drain.markPending({ commit: COMMIT, markerFile: MARKER, now: t0 });

        const result = drain.clearIfStale({ markerFile: MARKER, now: t0 + (60 * 60 * 1000) });

        expect(result.action).toBe('cleared');
        expect(result.verdict).toEqual(expect.any(String));
        expect(fs.existsSync(MARKER)).toBe(false);

        // The verdict must not read as "an update was cancelled", which it is not.
        expect(result.verdict).toMatch(/did not cancel, force or hurry any update/i);
    });

    test('a live marker is left completely alone, with no verdict to post', () => {
        const t0 = 1_000_000_000_000;
        drain.markPending({ commit: COMMIT, markerFile: MARKER, now: t0 });

        const result = drain.clearIfStale({ markerFile: MARKER, now: t0 + 1000 });

        expect(result.action).toBe('none');
        expect(result.verdict).toBeNull();
        expect(fs.existsSync(MARKER)).toBe(true);
    });

    test('an absent marker produces no verdict', () => {
        expect(drain.clearIfStale({ markerFile: MARKER }).action).toBe('none');
    });
});

describe('it errs toward refusing, the way the task lock errs toward held', () => {
    test('an unparseable marker is pending, dated by its mtime', () => {
        fs.writeFileSync(MARKER, 'not json at all', 'utf8');

        const state = drain.inspect({ markerFile: MARKER });
        expect(state.pending).toBe(true);
        expect(state.format).toBe('mtime');
        expect(state.lastSeenAt).toEqual(expect.any(Number));
    });

    test('an unparseable marker still ages out rather than refusing forever', () => {
        fs.writeFileSync(MARKER, '{{{', 'utf8');
        const mtime = fs.statSync(MARKER).mtimeMs;

        const state = drain.inspect({ markerFile: MARKER, now: mtime + (60 * 60 * 1000) });
        expect(state.pending).toBe(true);
        expect(state.stale).toBe(true);
    });

    test('a marker with no commit recorded is still a refusal, described without crashing', () => {
        fs.writeFileSync(MARKER, JSON.stringify({ since: Date.now(), lastSeenAt: Date.now() }), 'utf8');

        const state = drain.inspect({ markerFile: MARKER });
        expect(state.pending).toBe(true);
        expect(drain.describeRefusal(state, 'some task')).toContain('(unknown commit)');
    });
});

describe('the refusal message says what was refused, why, and what to do', () => {
    test('it names the task, the update, and that nothing else was lost', () => {
        const t0 = 1_000_000_000_000;
        drain.markPending({ commit: COMMIT, markerFile: MARKER, now: t0 });
        const state = drain.inspect({ markerFile: MARKER, now: t0 + (12 * 60 * 1000) });

        const text = drain.describeRefusal(state, 'rebuild the widget');

        expect(text).toContain('rebuild the widget');
        expect(text).toContain('NOT queued');
        expect(text).toContain(COMMIT.substring(0, 7));
        expect(text).toMatch(/12m/);
        expect(text).toMatch(/resubmit/i);
        // It must not imply the operator's task is queued somewhere. It is not.
        expect(text).not.toMatch(/queued for later|will run when/i);
    });

    test('it works without a description', () => {
        drain.markPending({ commit: COMMIT, markerFile: MARKER });
        const text = drain.describeRefusal(drain.inspect({ markerFile: MARKER }));
        expect(text).toContain('this task');
    });
});

// ---------------------------------------------------------------------------
// THE GUARD: the poll loop actually refuses
// ---------------------------------------------------------------------------
//
// LOGIC CHANGE 2026-12-06 (WORK-TODO #10): since bridge-agent.js became a composition
// root, the refusal is lib/dispatch-drain.js and the TASK: intake that calls it is
// lib/poll-task-intake.js. Both are requireable, so this half no longer reads source
// text: it drives the REAL intake and the REAL drain against the real marker file,
// with only Slack, the queue and the task runner doubled. The one source assertion
// left is that the poll sweep hands every fresh TASK: to that intake.

const { createDispatchDrain } = require('../lib/dispatch-drain');
const { createRunState, createTaskIntake } = require('../lib/poll-task-intake');

function harness({ postMessage, updateDrain = drain } = {}) {
    const posts = [];
    const ops = [];
    const processed = [];
    const enqueued = [];
    const ran = [];
    const slack = { chat: { postMessage: postMessage || (async (args) => { posts.push(args); return { ok: true }; }) } };
    const postToOps = async (text) => { ops.push(text); return true; };
    const markTaskProcessed = (ts) => processed.push(ts);
    const dispatchDrain = createDispatchDrain({ slack, updateDrain, postToOps, markTaskProcessed });
    const taskQueue = { getQueue: () => ({ enqueue: (row) => { enqueued.push(row); return { id: `q${enqueued.length}` }; } }) };
    const intakeTask = createTaskIntake({
        taskQueue, dispatchDrain, markTaskProcessed, runState: createRunState(),
        processTask: async (...args) => { ran.push(args); },
    });
    return { intakeTask, dispatchDrain, posts, ops, processed, enqueued, ran };
}

const TASK_MSG = { ts: '1700000000.000100', text: 'TASK: do the thing\nINSTRUCTIONS: please', user: 'U1' };
const CHANNEL = { channelId: 'C0TASKS', agentId: 'bridge', agentConfig: { id: 'bridge' } };

describe('the poll loop refuses a dispatch while an update is pending', () => {
    test('with no update pending the task is enqueued, marked processed and run', async () => {
        const h = harness();
        await h.intakeTask(TASK_MSG, CHANNEL);
        expect(h.enqueued).toHaveLength(1);
        expect(h.processed).toEqual([TASK_MSG.ts]);
        expect(h.ran).toHaveLength(1);
        expect(h.posts).toHaveLength(0);
    });

    test('a refused dispatch is posted back in its own channel and thread, and NOT queued or run', async () => {
        // Before the enqueue: after it the entry exists, the updater sees live work, and
        // the deferral is back to waiting on arrival rate.
        drain.markPending({ commit: COMMIT, markerFile: MARKER });
        const h = harness();
        await h.intakeTask(TASK_MSG, CHANNEL);
        expect(h.enqueued).toHaveLength(0);
        expect(h.ran).toHaveLength(0);
        expect(h.posts).toHaveLength(1);
        expect(h.posts[0]).toMatchObject({ channel: 'C0TASKS', thread_ts: TASK_MSG.ts });
        expect(h.posts[0].text).toContain('do the thing');
        expect(h.posts[0].text).toMatch(/resubmit/i);
    });

    test('a refused dispatch is marked processed, so it is not re-refused every poll', async () => {
        drain.markPending({ commit: COMMIT, markerFile: MARKER });
        const h = harness();
        await h.intakeTask(TASK_MSG, CHANNEL);
        expect(h.processed).toEqual([TASK_MSG.ts]);
    });

    test('a refusal that cannot be posted escalates instead of vanishing', async () => {
        drain.markPending({ commit: COMMIT, markerFile: MARKER });
        const h = harness({ postMessage: async () => { throw new Error('channel_not_found'); } });
        await h.intakeTask(TASK_MSG, CHANNEL);
        expect(h.ops).toHaveLength(1);
        expect(h.ops[0]).toMatch(/has not been told/i);
        expect(h.ops[0]).toContain('channel_not_found');
        expect(h.enqueued).toHaveLength(0);
    });

    test('the refusal text is redacted like every other outbound string', async () => {
        const saved = process.env.SLACK_BOT_TOKEN;
        process.env.SLACK_BOT_TOKEN = ['xoxb', '0000000000', '0000000000000', 'drainredactiontest'].join('-');
        try {
            drain.markPending({ commit: COMMIT, markerFile: MARKER });
            const h = harness();
            await h.intakeTask({ ...TASK_MSG, text: `TASK: leak ${process.env.SLACK_BOT_TOKEN}\nINSTRUCTIONS: x` }, CHANNEL);
            expect(h.posts[0].text).not.toContain('drainredactiontest');
        } finally {
            if (saved === undefined) delete process.env.SLACK_BOT_TOKEN; else process.env.SLACK_BOT_TOKEN = saved;
        }
    });

    test('the poll sweep hands every fresh TASK: to this intake', () => {
        const { partSource } = require('./helpers/bridge-sources');
        const sweep = partSource('poll-sweep');
        expect(sweep).toMatch(/if \(runsAsTask && fresh\(msg\)\) \{\s*await deps\.intakeTask\(msg, channelInfo\);/);
        expect(partSource('bridge-agent')).toMatch(/createTaskIntake\(\{[\s\S]{0,200}dispatchDrain,/);
    });
});

describe('the drain check degrades open, and says so', () => {
    test('a check that throws accepts the dispatch and reports once per process', async () => {
        // Refusing every task forever because a marker file could not be parsed is
        // worse than the race drain-one closes, and looks identical to a dead bridge.
        const broken = { clearIfStale: () => { throw new Error('marker unreadable'); }, inspect: () => ({}) };
        const h = harness({ updateDrain: broken });
        await h.intakeTask(TASK_MSG, CHANNEL);
        await h.intakeTask({ ...TASK_MSG, ts: '1700000000.000200' }, CHANNEL);
        expect(h.enqueued).toHaveLength(2);
        expect(h.ran).toHaveLength(2);
        expect(h.ops).toHaveLength(1);
        expect(h.ops[0]).toMatch(/ACCEPTED/);
    });

    test('a stale marker is swept on the way past, its verdict is posted, and nothing is refused', async () => {
        drain.markPending({ commit: COMMIT, markerFile: MARKER, now: Date.now() - 365 * 24 * 3600 * 1000 });
        const h = harness();
        await h.intakeTask(TASK_MSG, CHANNEL);
        // The verdict post is fire-and-forget; let it settle.
        await new Promise((r) => setImmediate(r));
        expect(h.ops.some(t => t.startsWith(':unlock:'))).toBe(true);
        expect(fs.existsSync(MARKER)).toBe(false);
        expect(h.enqueued).toHaveLength(1);
    });

    test('a stale marker that could not be removed does not refuse', () => {
        // clearIfStale returning `clear-failed` leaves the file in place; inspect()
        // still reports it stale, and the gate is `pending && !stale`.
        const stuck = {
            clearIfStale: () => ({ action: 'clear-failed', verdict: null }),
            inspect: () => ({ pending: true, stale: true, commit: COMMIT }),
        };
        expect(harness({ updateDrain: stuck }).dispatchDrain.drainStateForDispatch().refuse).toBe(false);
        const live = { clearIfStale: () => ({ verdict: null }), inspect: () => ({ pending: true, stale: false, commit: COMMIT }) };
        expect(harness({ updateDrain: live }).dispatchDrain.drainStateForDispatch().refuse).toBe(true);
    });
});
