'use strict';

/**
 * tests/task-thread.test.js
 *
 * WORK-TODO #16 (owner 2026-12-06: "minimal noise, perhaps 1 thread in the channel it
 * owns, or in ops"): one thread per task in #sqtools-ops. The REAL processTask hub, the
 * REAL task-outcome spoke, the REAL notify-owner result card and the REAL lib/task-thread.js
 * run against a Slack double; only the lock/queue gate, the workspace, the prompt, the model
 * run and memory are mocked.
 *
 * What it proves: a task makes exactly ONE top-level post in the ops channel; the run's
 * own posts (a deadline warning here) and the result card are replies in its thread; the
 * parent is edited at the end to say how the task ended; and a parent that cannot be posted
 * costs nothing (every post goes top-level, as before).
 */

jest.mock('../lib/task-state-gate', () => ({
    beginTask: jest.fn(async () => ({ startRefusal: null, lockOwned: false })),
    releaseTaskLock: jest.fn(),
    endTask: jest.fn(async () => true),
}));
jest.mock('../lib/task-workspace', () => ({
    prepareWorkspace: jest.fn(async () => '/tmp/x'),
    cleanupWorkspace: jest.fn(async () => {}),
    readTaskWork: jest.fn(() => null),
}));
jest.mock('../lib/task-prompt', () => ({ buildTaskPrompt: jest.fn(async () => ({ prompt: 'p' })) }));
jest.mock('../lib/task-llm-run', () => ({ runTaskLlm: jest.fn() }));
jest.mock('../lib/task-followups', () => ({ afterCompletion: jest.fn(async () => {}) }));
jest.mock('../lib/task-memory-record', () => ({
    startRecord: jest.fn(() => 'm1'), clearWorkingMemory: jest.fn(), recordFailed: jest.fn(), recordInterrupted: jest.fn(),
}));
jest.mock('../lib/heartbeat', () => ({
    createHeartbeat: () => ({ start: async () => {}, stop: async () => {} }),
}));

const notifyOwner = require('../lib/notify-owner');
const { runTaskLlm } = require('../lib/task-llm-run');
const { createProcessTask } = require('../lib/process-task');
const { openTaskThread, parentText } = require('../lib/task-thread');

const OPS = 'C0OPS';

function slackDouble({ failParent = false } = {}) {
    const posts = [];
    const updates = [];
    let n = 0;
    return {
        posts,
        updates,
        chat: {
            postMessage: async (args) => {
                if (failParent && !args.thread_ts && /Task running/.test(args.text)) throw new Error('channel_not_found');
                n += 1;
                const ts = `900.${n}`;
                posts.push({ ...args, ts });
                return { ok: true, ts };
            },
            update: async (args) => { updates.push(args); return { ok: true }; },
        },
    };
}

function hub(slack) {
    const fallback = jest.fn(async (text) => { slack.posts.push({ channel: OPS, text, fallback: true }); return true; });
    notifyOwner.init({ slack, ownerId: null, opsChannelId: OPS });
    const processTask = createProcessTask({
        bridgeAgent: { id: 'bridge' }, bridgeChannel: 'C0BRIDGE', lockFile: '/tmp/none',
        taskDeps: () => ({ slack, postToOps: fallback, opsChannel: OPS, truncate: (s) => s, react: async () => {} }),
    });
    return { processTask, fallback };
}

const msg = { ts: '100.1', text: 'TASK: tidy the docs\nINSTRUCTIONS: x' };
const ops = (slack) => slack.posts.filter((p) => p.channel === OPS);

beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('one thread per task', () => {
    test('a completed task: one top-level post, the warning and the card in its thread, the parent edited', async () => {
        const slack = slackDouble();
        runTaskLlm.mockImplementation(async (run, prompt, cwd, deps) => {
            await deps.postToOps(':hourglass: 80% of the deadline');
            return { result: { output: 'all done', hitMaxTurns: false, provider: 'claude' }, didRetry: false };
        });
        const h = hub(slack);
        await h.processTask(msg, 'C0CODE', 'q1', { id: 'code-bridge' });

        // Negative control for the wiring: the top-level ops post the spokes used before #16
        // is never called.
        expect(h.fallback).not.toHaveBeenCalled();
        const top = ops(slack).filter((p) => !p.thread_ts);
        expect(top).toHaveLength(1);
        expect(top[0].text).toMatch(/Task running.*tidy the docs.*code-bridge/s);
        const replies = ops(slack).filter((p) => p.thread_ts === top[0].ts);
        expect(replies.map((r) => r.text).join('\n')).toMatch(/80% of the deadline/);
        expect(replies.some((r) => Array.isArray(r.blocks))).toBe(true); // the result card
        expect(slack.updates).toHaveLength(1);
        expect(slack.updates[0]).toMatchObject({ channel: OPS, ts: top[0].ts });
        expect(slack.updates[0].text).toMatch(/^:white_check_mark: \*Task completed\* \(\d+s\): tidy the docs/);
    });

    test('a failed task: the failure card is a reply and the parent says failed', async () => {
        const slack = slackDouble();
        runTaskLlm.mockRejectedValue(new Error('tests failed'));
        await hub(slack).processTask(msg, 'C0CODE', 'q1', { id: 'code-bridge' });
        const top = ops(slack).filter((p) => !p.thread_ts);
        expect(top).toHaveLength(1);
        expect(ops(slack).filter((p) => p.thread_ts === top[0].ts).length).toBeGreaterThanOrEqual(1);
        expect(slack.updates[0].text).toMatch(/^:x: \*Task failed\*/);
    });

    test('a parent that cannot be posted costs nothing: every post goes top-level, as before', async () => {
        const slack = slackDouble({ failParent: true });
        const h = hub(slack);
        runTaskLlm.mockImplementation(async (run, prompt, cwd, deps) => {
            await deps.postToOps('retrying');
            return { result: { output: 'ok', hitMaxTurns: true, provider: 'claude' }, didRetry: true };
        });
        await h.processTask(msg, 'C0CODE', 'q1', null);
        expect(h.fallback).toHaveBeenCalledWith('retrying');
        expect(ops(slack).some((p) => Array.isArray(p.blocks) && !p.thread_ts)).toBe(true);
        expect(slack.updates).toHaveLength(0);
    });
});

describe('lib/task-thread.js on its own', () => {
    test('the parent names the task, agent, repo and source, and the edit names the ending', async () => {
        const run = { task: { description: 'fix  it\nnow', repo: 'jtpets/x' }, currentAgentId: 'code-bridge', sourceLink: '<l|source>', startTime: Date.now() };
        expect(parentText(run)).toBe(':hourglass_flowing_sand: *Task running*: fix it now · code-bridge · `jtpets/x` · <l|source>\n_Details in this thread._');
        const slack = slackDouble();
        const t = await openTaskThread({ slack, channel: OPS, run, fallback: jest.fn() });
        expect(t.ts).toBe('900.1');
        expect(await t.reply('hi')).toBe(true);
        expect(slack.posts[1]).toMatchObject({ channel: OPS, thread_ts: '900.1', text: 'hi' });
        expect(await t.finish('interrupted')).toBe(true);
        expect(slack.updates[0].text).toMatch(/^:double_vertical_bar: \*Task interrupted\*/);
    });

    test('no channel or no client: replies go to the fallback and finish does nothing', async () => {
        const fallback = jest.fn(async () => true);
        const t = await openTaskThread({ slack: null, channel: OPS, run: { task: {} }, fallback });
        await t.reply('x');
        expect(fallback).toHaveBeenCalledWith('x');
        expect(await t.finish('completed')).toBe(false);
    });

    test('a failed edit is logged, never thrown', async () => {
        const slack = slackDouble();
        slack.chat.update = async () => { throw new Error('cant_update_message'); };
        const t = await openTaskThread({ slack, channel: OPS, run: { task: {}, startTime: Date.now() }, fallback: jest.fn() });
        await expect(t.finish('failed')).resolves.toBe(false);
    });
});
