'use strict';

/**
 * tests/task-rerun-guard.test.js
 *
 * THE GUARD for WORK-TODO #23: a task killed mid-run is not re-read and re-run on
 * the next poll.
 *
 * The poll loop's dedup guards were both written only AFTER the task finished, so
 * a kill (a container restart, an OOM, a task that crashes the bridge) left the
 * message looking unprocessed and it ran again on the next poll - a loop under
 * `restart: unless-stopped`. The fix marks the message processed between the
 * enqueue and the run. A kill cannot reach into processTask's `finally`, and it
 * cannot reach code after `await currentTaskPromise`, so the mark has to precede
 * the run. This suite reads the poll loop's TASK: branch from its own source
 * (lib/poll-task-intake.js since 2026-12-06), because the property is an ordering and no mocked run can observe it.
 */

const { functionBody } = require('./helpers/task-path-sources');
const { partSource } = require('./helpers/bridge-sources');

// LOGIC CHANGE 2026-12-06 (WORK-TODO #10): the TASK: branch moved out of bridge-agent.js's
// poll loop into lib/poll-task-intake.js intakeTask, which the sweep calls only for a
// TASK: that passed the dedup checks (lib/poll-sweep.js handleMessage, read below).
const SOURCE = partSource('poll-task-intake');
const SWEEP = partSource('poll-sweep');

/** The TASK: branch: intakeTask's body, split at the processTask call. */
function taskBranch(src) {
    const body = functionBody(src, 'intakeTask');
    if (!body) return null;
    const run = body.indexOf('processTask(msg');
    if (run < 0) return null;
    return { pre: body.slice(0, run), post: body.slice(run) };
}

/** Violations of "marked after the enqueue, before the run, and not only after it". */
function check(src) {
    const b = taskBranch(src);
    if (!b) return ['TASK: branch not found'];
    const out = [];
    const enqueueIdx = b.pre.indexOf('queue.enqueue(');
    // the drain refusal marks inside lib/dispatch-drain.js; look only after the enqueue
    const markIdx = enqueueIdx < 0 ? -1 : b.pre.indexOf('markTaskProcessed(msg.ts)', enqueueIdx);
    if (enqueueIdx < 0) out.push('no enqueue in the TASK: branch');
    if (markIdx < 0) out.push('message is not marked processed between enqueue and run');
    return out;
}

describe('the guard detects what it claims to (negative controls)', () => {
    test('a mark only after the run is reported', () => {
        const mutated = SOURCE
            .replace(/\n\s*markTaskProcessed\(msg\.ts\);\n/, '\n')
            .replace(/(processTask\(msg, channelId, queuedTask\.id, channelAgentConfig\)\);\n)/,
                '$1    markTaskProcessed(msg.ts);\n');
        expect(mutated).not.toBe(SOURCE);
        expect(check(mutated)).toContain('message is not marked processed between enqueue and run');
    });

    test('a source with no TASK: branch is reported, not passed', () => {
        expect(check('const x = 1;')).toEqual(['TASK: branch not found']);
    });
});

describe('the poll loop marks a TASK: message processed before running it', () => {
    test('the mark sits between the enqueue and processTask', () => {
        expect(check(SOURCE)).toEqual([]);
    });

    test('the branch is the real one: drain first, the run awaited, the channel agent passed', () => {
        const b = taskBranch(SOURCE);
        expect(b.pre).toContain('dispatchDrain.refuseTaskForPendingUpdate(');
        expect(b.pre.indexOf('refuseTaskForPendingUpdate(')).toBeLessThan(b.pre.indexOf('queue.enqueue('));
        expect(b.pre).toMatch(/await runTracked\(runState, \(\) => $/);
        expect(b.post).toMatch(/^processTask\(msg, channelId, queuedTask\.id, channelAgentConfig\)\);/);
    });

    test('the sweep reaches the branch only for a TASK: not already processed', () => {
        expect(SWEEP).toMatch(/if \(runsAsTask && fresh\(msg\)\) \{\s*await deps\.intakeTask\(msg, channelInfo\);/);
        expect(SWEEP).toMatch(/const fresh = \(msg\) => !alreadyProcessed\(msg\) && !state\.isTaskProcessed\(msg\.ts\);/);
    });
});
