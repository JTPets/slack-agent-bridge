'use strict';

/**
 * tests/bridge-parts.test.js
 *
 * WORK-TODO #10 (2026-12-06): bridge-agent.js became a composition root over the lib
 * parts it was split into. This suite holds the split to its word:
 *
 *   1. the declared part list (tests/helpers/bridge-sources.js) is complete and live:
 *      every lib module whose header says it moved out of bridge-agent.js on 2026-12-06
 *      is listed, and every listed part is required by the root, directly or through
 *      another part. A guard reading a part nothing loads would be proving dead code.
 *   2. the root stays a root: under 300 lines, no file-size exception, and no function
 *      that is more than wiring.
 *   3. the parts that had no behaviour test before the split get one here, against the
 *      real module: the periodic-watch timer, the Socket Mode routing and the
 *      rate-limit pause.
 */

const fs = require('fs');
const path = require('path');

const { ROOT, PARTS, PART_FILES, partSource } = require('./helpers/bridge-sources');

function requiredLocalModules(name) {
    const src = partSource(name);
    const prefix = name === 'bridge-agent' ? './lib/' : './';
    const out = new Set();
    for (const m of src.matchAll(/require\('(\.\/[^']+)'\)/g)) {
        if (!m[1].startsWith(prefix)) continue;
        out.add(m[1].slice(prefix.length).replace(/\.js$/, ''));
    }
    return out;
}

describe('the declared part list', () => {
    test('every lib module that says it moved out of bridge-agent.js on 2026-12-06 is a part', () => {
        const moved = fs.readdirSync(path.join(ROOT, 'lib'))
            .filter((f) => f.endsWith('.js'))
            .filter((f) => {
                const head = fs.readFileSync(path.join(ROOT, 'lib', f), 'utf8').split('\n').slice(0, 40).join('\n');
                return /2026-12-06 \(WORK-TODO #10\)/.test(head) && /out of bridge-agent\.js/.test(head);
            })
            .map((f) => f.replace(/\.js$/, ''))
            .sort();
        expect(moved.length).toBeGreaterThan(10);
        expect(moved).toEqual(PARTS.filter((p) => p !== 'bridge-agent').sort());
    });

    test('every part exists and is loaded from the root, directly or through another part', () => {
        for (const file of Object.values(PART_FILES)) expect(fs.existsSync(file)).toBe(true);
        const reached = new Set(['bridge-agent']);
        const frontier = ['bridge-agent'];
        while (frontier.length) {
            for (const dep of requiredLocalModules(frontier.pop())) {
                if (PARTS.includes(dep) && !reached.has(dep)) {
                    reached.add(dep);
                    frontier.push(dep);
                }
            }
        }
        expect(PARTS.filter((p) => !reached.has(p))).toEqual([]);
    });

    test('negative control: the walk would miss a part nothing requires', () => {
        const root = requiredLocalModules('bridge-agent');
        expect(root.has('process-task')).toBe(true);
        expect(root.has('conversation-answer')).toBe(false); // reached only through conversation
        expect(requiredLocalModules('conversation').has('conversation-answer')).toBe(true);
    });
});

describe('the root stays a root', () => {
    const src = partSource('bridge-agent');

    test('it is under the 300-line limit and carries no file-size exception', () => {
        expect(src.split('\n').length).toBeLessThanOrEqual(300);
        const exceptions = require('../lib/validate-exceptions.json').exceptions.map((e) => e.path);
        expect(exceptions).not.toContain('bridge-agent.js');
    });

    test('its only named functions are small wiring helpers', () => {
        const names = [...src.matchAll(/^(?:async )?function (\w+)\(/gm)].map((m) => m[1]).sort();
        expect(names).toEqual(['knownAgentIds', 'postToOps', 'react', 'taskDeps']);
    });

    test('it starts the poll loop before Socket Mode, and never awaits the socket', () => {
        expect(src.indexOf('setInterval(poll, POLL_INTERVAL);')).toBeLessThan(src.indexOf('startSocketMode('));
        expect(src).not.toMatch(/await\s+startSocketMode/);
    });
});

describe('lib/background-watches.js startPeriodic', () => {
    const { startPeriodic } = require('../lib/background-watches');
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });

    test('first tick after the first delay, then on the interval', async () => {
        const tick = jest.fn(async () => {});
        startPeriodic('t', tick, 1000, 5000);
        await jest.advanceTimersByTimeAsync(999);
        expect(tick).not.toHaveBeenCalled();
        await jest.advanceTimersByTimeAsync(1);
        expect(tick).toHaveBeenCalledTimes(1);
        await jest.advanceTimersByTimeAsync(5000);
        expect(tick).toHaveBeenCalledTimes(2);
    });

    test('both timers are unref\'d, so a watch never holds the process open', () => {
        const unrefs = [];
        const real = { setTimeout: global.setTimeout, setInterval: global.setInterval };
        for (const k of ['setTimeout', 'setInterval']) {
            jest.spyOn(global, k).mockImplementation((...a) => {
                const h = real[k](...a);
                const unref = h.unref.bind(h);
                h.unref = () => { unrefs.push(k); return unref(); };
                return h;
            });
        }
        startPeriodic('t', async () => {}, 1000, 5000);
        expect(unrefs.sort()).toEqual(['setInterval', 'setTimeout']);
    });

    test('a rejecting tick is logged under its label and does not stop the next one', async () => {
        const err = jest.spyOn(console, 'error').mockImplementation(() => {});
        const tick = jest.fn(async () => { throw new Error('boom'); });
        startPeriodic('my-watch', tick, 10, 100);
        await jest.advanceTimersByTimeAsync(110);
        expect(tick).toHaveBeenCalledTimes(2);
        expect(err).toHaveBeenCalledWith('[my-watch] tick threw:', 'boom');
    });
});

describe('lib/socket-routing.js', () => {
    const socialButtons = require('../lib/social-buttons');
    const sqtoolsAlertButtons = require('../lib/sqtools-alert-buttons');
        afterEach(() => jest.restoreAllMocks());

    function build(overrides = {}) {
        // The handlers call through the module objects, so the spies above apply.
        const { buildSocketHandlers } = require('../lib/socket-routing');
        const deps = {
            slack: { chat: {}, views: {} },
            isUserAuthorized: (u) => u === 'U_OK',
            postToOps: jest.fn(async () => true),
            watchedChannels: () => [],
            pollNow: jest.fn(),
            pollWake: { wake: jest.fn() },
            ...overrides,
        };
        return { handlers: buildSocketHandlers(deps), deps };
    }

    test('a social press goes to the social handler first, with the allowlist', async () => {
        jest.spyOn(socialButtons, 'isSocialInteraction').mockReturnValue(true);
        const social = jest.spyOn(socialButtons, 'handleSocialInteraction').mockResolvedValue('s');
        const ack = jest.spyOn(sqtoolsAlertButtons, 'isAckAction');
        const { handlers } = build();
        await expect(handlers.onInteractive({ body: { type: 'block_actions' } })).resolves.toBe('s');
        expect(ack).not.toHaveBeenCalled();
        expect(social.mock.calls[0][1].isAuthorized('U_OK')).toBe(true);
        expect(social.mock.calls[0][1].isAuthorized('U_NO')).toBe(false);
    });

    test('a SqTools alert button goes to the ack handler; anything else is a dispatch submission', async () => {
        jest.spyOn(socialButtons, 'isSocialInteraction').mockReturnValue(false);
        const isAck = jest.spyOn(sqtoolsAlertButtons, 'isAckAction');
        const ack = jest.spyOn(sqtoolsAlertButtons, 'handleAckAction').mockResolvedValue('a');
        const { handlers } = build();
        isAck.mockReturnValueOnce(true);
        await expect(handlers.onInteractive({ body: {} })).resolves.toBe('a');
        // The rest reaches the REAL /dispatch submission handler, which owns nothing here
        // (its own routing is tests/dispatch-routing.test.js).
        isAck.mockReturnValueOnce(false);
        await expect(handlers.onInteractive({ ack: async () => {}, body: { type: 'block_actions' } }))
            .resolves.toMatchObject({ posted: false, reason: 'not_ours' });
        expect(ack).toHaveBeenCalledTimes(1);
    });

    test('a message signal wakes the poll with the channel id only', () => {
        const { handlers, deps } = build();
        handlers.onMessageSignal('C123');
        expect(deps.pollWake.wake).toHaveBeenCalledWith('C123');
    });
});

describe('lib/rate-limit-pause.js', () => {
    const { createRateLimitPause, MAX_PAUSE_MS } = require('../lib/rate-limit-pause');
    const notifier = () => ({ rateLimitHit: jest.fn(async () => {}), rateLimitCleared: jest.fn(async () => {}) });
    beforeEach(() => jest.spyOn(console, 'log').mockImplementation(() => {}));
    afterEach(() => jest.restoreAllMocks());

    test('the pause doubles per retry and is capped', async () => {
        const n = notifier();
        const pause = createRateLimitPause({ notifyOwner: n, initialPauseMs: 60000, maxPauseMs: 200000 });
        expect(pause.pauseDuration()).toBe(60000);
        await pause.handle({ ts: '1' });
        expect(pause.isPaused()).toBe(true);
        expect(pause.retryCount()).toBe(1);
        expect(pause.pauseDuration()).toBe(120000);
        await pause.handle({ ts: '1' });
        expect(pause.pauseDuration()).toBe(200000);
        expect(n.rateLimitHit).toHaveBeenCalledTimes(2);
        expect(MAX_PAUSE_MS).toBe(4 * 60 * 60 * 1000);
    });

    test('the failed task is handed back once, and only after the pause ends', async () => {
        const pause = createRateLimitPause({ notifyOwner: notifier(), initialPauseMs: 1 });
        await pause.handle({ ts: '9' });
        expect(pause.hasFailedTask()).toBe(true);
        await new Promise((r) => setTimeout(r, 5));
        expect(pause.takeFailedTask()).toEqual({ ts: '9' });
        expect(pause.takeFailedTask()).toBeNull();
    });

    test('clearing announces recovery only when there was a pause', async () => {
        const n = notifier();
        const pause = createRateLimitPause({ notifyOwner: n });
        await pause.clear();
        expect(n.rateLimitCleared).not.toHaveBeenCalled();
        await pause.handle({ ts: '1' });
        await pause.clear();
        expect(n.rateLimitCleared).toHaveBeenCalledTimes(1);
        expect(pause.isPaused()).toBe(false);
        expect(pause.retryCount()).toBe(0);
    });
});
