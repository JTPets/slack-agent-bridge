'use strict';

/**
 * The rate-limit pause, WIRED (owner, 2026-12-06: "yes wire it in").
 *
 * Until this change lib/rate-limit-pause.js `handle()` had no production caller: a task
 * that hit the Claude usage limit failed, and every task after it failed the same way until
 * the limit reset. These tests drive the REAL modules:
 *
 *   1. isUsageLimitFailure: which errors pause (the adapter's RateLimitError, and that
 *      error behind a failed fallback) and which do not (billing, timeout, anything else).
 *   2. the REAL processTask hub (lib/process-task.js), its spokes mocked, calls
 *      deps.onRateLimit after the failure is delivered, with the message and the channel
 *      record it came from. Red without the wiring: nothing calls it.
 *   3. the REAL poll sweep with a REAL pause: while paused nothing starts; once the pause
 *      has passed the stopped task goes back through the intake, once, with its channel.
 *   4. the root hands pause.handle to the task path.
 */

const fs = require('fs');
const path = require('path');

jest.mock('../lib/task-state-gate', () => ({
    beginTask: jest.fn(async () => ({ startRefusal: null, lockOwned: false })),
    releaseTaskLock: jest.fn(),
}));
jest.mock('../lib/task-workspace', () => ({
    prepareWorkspace: jest.fn(async () => '/tmp/x'),
    cleanupWorkspace: jest.fn(async () => {}),
}));
jest.mock('../lib/task-prompt', () => ({ buildTaskPrompt: jest.fn(async () => ({ prompt: 'p' })) }));
jest.mock('../lib/task-llm-run', () => ({ runTaskLlm: jest.fn() }));
jest.mock('../lib/task-outcome', () => ({
    deliverInterrupted: jest.fn(), deliverCompleted: jest.fn(), reportAlreadyDone: jest.fn(),
    deliverFailure: jest.fn(async () => {}),
}));
jest.mock('../lib/task-followups', () => ({ afterCompletion: jest.fn(async () => {}) }));
jest.mock('../lib/task-memory-record', () => ({
    startRecord: jest.fn(() => 'm1'), clearWorkingMemory: jest.fn(),
}));
jest.mock('../lib/heartbeat', () => ({
    createHeartbeat: () => ({ start: async () => {}, stop: async () => {} }),
}));

const { createRateLimitPause, isUsageLimitFailure } = require('../lib/rate-limit-pause');
const { RateLimitError } = require('../lib/llm-errors');
const { BillingError } = require('../lib/llm-http-failure');
const { runTaskLlm } = require('../lib/task-llm-run');
const { deliverFailure } = require('../lib/task-outcome');
const { createProcessTask } = require('../lib/process-task');
const { createPollSweep } = require('../lib/poll-sweep');

/** The shape runWithFallback throws when the primary was rate limited and the fallback failed. */
function fallbackFailed(primaryError, reason) {
    const e = new Error(`Primary (claude) ${reason}, fallback (gemini) failed: depleted`);
    e.primaryError = primaryError;
    e.fallbackReason = reason;
    return e;
}

describe('isUsageLimitFailure', () => {
    test('the adapter rate-limit error pauses', () => {
        expect(isUsageLimitFailure(new RateLimitError('Claude rate limit detected: usage limit reached'))).toBe(true);
    });
    test('a rate limit behind a failed fallback pauses (what happens today: Gemini is depleted)', () => {
        expect(isUsageLimitFailure(fallbackFailed(new RateLimitError('x'), 'rate_limit'))).toBe(true);
    });
    test('billing, a timeout, an ordinary failure and nothing do not pause', () => {
        expect(isUsageLimitFailure(new BillingError('credits exhausted'))).toBe(false);
        expect(isUsageLimitFailure(fallbackFailed(new Error('t'), 'timeout'))).toBe(false);
        expect(isUsageLimitFailure(new Error('rate limit mentioned in a test name failed'))).toBe(false);
        expect(isUsageLimitFailure(null)).toBe(false);
    });
});

describe('processTask starts the pause after a usage-limit failure', () => {
    const agent = { id: 'code-bridge' };
    const msg = { ts: '100.1', text: 'TASK: do it\nINSTRUCTIONS: x' };

    function hub(onRateLimit) {
        const postToOps = jest.fn(async () => true);
        const processTask = createProcessTask({
            bridgeAgent: { id: 'bridge' }, bridgeChannel: 'C0BRIDGE', lockFile: '/tmp/none',
            taskDeps: () => ({ slack: {}, postToOps, onRateLimit }),
        });
        return { processTask, postToOps };
    }

    beforeEach(() => jest.clearAllMocks());

    test('the failure is delivered first, then the pause gets the message and its channel', async () => {
        const order = [];
        deliverFailure.mockImplementation(async () => { order.push('deliver'); });
        const onRateLimit = jest.fn(async () => { order.push('pause'); });
        runTaskLlm.mockRejectedValue(new RateLimitError('Claude rate limit detected: usage limit reached'));
        await hub(onRateLimit).processTask(msg, 'C0CODE', 'q1', agent);
        expect(order).toEqual(['deliver', 'pause']);
        expect(onRateLimit).toHaveBeenCalledWith({
            msg, channelInfo: { channelId: 'C0CODE', agentId: 'code-bridge', agentConfig: agent },
        });
    });

    test('a rate limit behind a failed fallback pauses too', async () => {
        const onRateLimit = jest.fn(async () => {});
        runTaskLlm.mockRejectedValue(fallbackFailed(new RateLimitError('x'), 'rate_limit'));
        await hub(onRateLimit).processTask(msg, 'C0CODE', 'q1', agent);
        expect(onRateLimit).toHaveBeenCalledTimes(1);
    });

    test('a billing or ordinary failure does not pause', async () => {
        const onRateLimit = jest.fn(async () => {});
        runTaskLlm.mockRejectedValueOnce(new BillingError('credits'));
        await hub(onRateLimit).processTask(msg, 'C0CODE', 'q1', agent);
        runTaskLlm.mockRejectedValueOnce(new Error('tests failed'));
        await hub(onRateLimit).processTask(msg, 'C0CODE', 'q2', agent);
        expect(onRateLimit).not.toHaveBeenCalled();
        expect(deliverFailure).toHaveBeenCalledTimes(2);
    });

    test('a pause that fails to start is posted to ops, not swallowed', async () => {
        runTaskLlm.mockRejectedValue(new RateLimitError('x'));
        const h = hub(jest.fn(async () => { throw new Error('notify down'); }));
        jest.spyOn(console, 'error').mockImplementation(() => {});
        await h.processTask(msg, 'C0CODE', 'q1', agent);
        expect(h.postToOps).toHaveBeenCalledWith(expect.stringMatching(/pause failed to start: notify down/));
        console.error.mockRestore();
    });
});

describe('the poll sweep honours the pause and re-runs the stopped task', () => {
    afterEach(() => jest.restoreAllMocks());

    test('nothing starts while paused; afterwards the task goes back through the intake once', async () => {
        jest.spyOn(console, 'log').mockImplementation(() => {});
        const notifyOwner = { rateLimitHit: jest.fn(async () => {}), rateLimitCleared: jest.fn(async () => {}) };
        const pause = createRateLimitPause({ notifyOwner, initialPauseMs: 60000 });
        const history = jest.fn(async () => ({ messages: [] }));
        const intakeTask = jest.fn(async () => {});
        const sweep = createPollSweep({
            slack: { conversations: { history } },
            channels: () => [{ channelId: 'C0CODE', agentId: 'code-bridge' }],
            state: { getLastChecked: () => '0', setLastChecked: () => {}, isTaskProcessed: () => false, markTaskProcessed: () => {} },
            isUserAuthorized: () => true, botUserId: 'UBOT', naturalMode: false,
            runState: { isRunning: false, shuttingDown: false },
            pause, intakeTask,
            isBridgePostedTask: async () => false, processConversation: jest.fn(),
            refuseAskForPendingUpdate: async () => false,
        });

        let now = 1_000_000;
        jest.spyOn(Date, 'now').mockImplementation(() => now);
        const stopped = { msg: { ts: '100.1', text: 'TASK: t' }, channelInfo: { channelId: 'C0CODE', agentId: 'code-bridge', agentConfig: { id: 'code-bridge' } } };
        await pause.handle(stopped);
        expect(notifyOwner.rateLimitHit).toHaveBeenCalledWith(expect.objectContaining({ pauseMinutes: 1, retryCount: 1 }));

        await sweep();
        expect(history).not.toHaveBeenCalled();
        expect(intakeTask).not.toHaveBeenCalled();

        now += 60001;
        await sweep();
        expect(intakeTask).toHaveBeenCalledWith(stopped.msg, stopped.channelInfo);
        await sweep();
        expect(intakeTask).toHaveBeenCalledTimes(1);
        expect(history).toHaveBeenCalled();
    });
});

describe('the root wiring', () => {
    test('bridge-agent.js hands pause.handle to the task path', () => {
        const root = fs.readFileSync(path.join(__dirname, '..', 'bridge-agent.js'), 'utf8');
        expect(root).toMatch(/onRateLimit:\s*pause\.handle\b/);
    });
});
