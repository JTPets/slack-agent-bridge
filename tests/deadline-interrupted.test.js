'use strict';

/**
 * tests/deadline-interrupted.test.js
 *
 * WORK-TODO #90 (owner, 2026-12-06: "interrupted is fine"): a TASK: killed at its deadline
 * ends INTERRUPTED, named as a deadline stop. The adapter rejects with deadlineStopError
 * (tests/llm-runner-deadline.test.js); lib/task-llm-run.js turns that, and only that, into
 * the interrupted result, and lib/task-outcome.js reports it with the deadline instead of
 * "likely container restart". Real queue file; the model call is mocked.
 */

jest.mock('../lib/llm-runner', () => ({ runWithFallback: jest.fn() }));

const fx = require('./helpers/task-spoke-fixtures').useTaskSpokeFixtures();
const { runWithFallback } = require('../lib/llm-runner');
const { deadlineStopError } = require('../lib/llm-errors');
const { runTaskLlm } = require('../lib/task-llm-run');
const { deliverInterrupted } = require('../lib/task-outcome');

const run = (queueId = null) => ({
    msg: { ts: '1.2' }, sourceChannel: 'C', queueId, task: { description: 'd', repo: null, turns: 20 },
    startTime: Date.now(), sourceLink: 'l', taskDir: null, llmProvider: 'claude',
    currentAgent: { id: 'story-bot' }, currentAgentId: 'story-bot', memoryTaskId: null, taskSuccess: false,
});
const deps = (posts) => ({ postToOps: async (t) => { posts.push(t); return true; }, taskTimeout: 300000 });

test('a deadline rejection becomes an interrupted result carrying the deadline', async () => {
    runWithFallback.mockRejectedValue(deadlineStopError({ timeout: 300000, capped: true, code: 143, signal: null, output: 'half' }));
    const { result } = await runTaskLlm(run(), 'p', '/tmp', deps([]));
    expect(result).toMatchObject({ interrupted: true, hitMaxTurns: false, output: 'half', provider: 'claude' });
    expect(result.deadline.message).toMatch(/^Stopped at its 300s deadline \(NO_TOOLS_TIMEOUT_MS/);
});

test('any other rejection is still thrown, so it fails the task as before', async () => {
    runWithFallback.mockRejectedValue(new Error('Exit code 1'));
    await expect(runTaskLlm(run(), 'p', '/tmp', deps([]))).rejects.toThrow('Exit code 1');
});

test('the interrupted report names the deadline, not a container restart', async () => {
    fx.quiet();
    const queue = fx.useTempQueue();
    const id = fx.enqueue(queue);
    queue.markRunning(id);
    const posts = [];
    const r = run(id);
    const result = { interrupted: true, deadline: { message: 'Stopped at its 300s deadline (TASK_TIMEOUT_MS): no result by then.' },
        signal: 'SIGTERM', stderr: '', provider: 'claude' };
    await deliverInterrupted(r, { result }, deps(posts));
    expect(posts.join('\n')).toContain('Stopped at its 300s deadline');
    expect(posts.join('\n')).not.toContain('likely container restart');
    const row = fx.row(queue, id);
    expect(row.status).toBe('interrupted');
    expect(row.error || row.reason || JSON.stringify(row)).toMatch(/stopped at its deadline/);
    expect(r.taskSuccess).toBe(true);
});

test('negative control: an unexplained kill still reads as a likely container restart', async () => {
    fx.quiet();
    const queue = fx.useTempQueue();
    const id = fx.enqueue(queue);
    queue.markRunning(id);
    const posts = [];
    await deliverInterrupted(run(id), { result: { interrupted: true, signal: 'SIGTERM', stderr: '', provider: 'claude' } }, deps(posts));
    expect(posts.join('\n')).toContain('likely container restart');
});
