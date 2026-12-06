'use strict';

/**
 * tests/poll-reentrancy.test.js
 *
 * THE guard that poll() runs one sweep at a time (2026-10-04, found while adding the
 * immediate poll for WORK-TODO #4). The old check was only `isRunning`, set around a
 * TASK: and not around an ASK: answer, so an interval tick during a long ASK: started
 * a second concurrent sweep. poll() and pollNow() are lib/poll-loop.js since 2026-12-06
 * and run here against a controllable sweep.
 */

// LOGIC CHANGE 2026-12-06 (WORK-TODO #10): poll() and pollNow() moved out of
// bridge-agent.js into lib/poll-loop.js, so this suite runs the REAL module around a
// controllable sweep instead of lifting the guard out of bridge-agent.js by source text.
const { createPollLoop } = require('../lib/poll-loop');
const SRC = require('./helpers/bridge-sources').partSource('bridge-agent');

/** Build poll/pollNow around a sweep the test controls, capturing the console. */
function build(sweep) {
  const logs = [];
  const loop = createPollLoop({ sweep });
  const capture = (m) => logs.push(m);
  const pollNow = (reason) => {
    const log = jest.spyOn(console, 'log').mockImplementation(capture);
    const err = jest.spyOn(console, 'error').mockImplementation(capture);
    loop.pollNow(reason);
    return new Promise((r) => setImmediate(r)).then(() => { log.mockRestore(); err.mockRestore(); });
  };
  return { poll: loop.poll, pollNow, inFlight: loop.inFlight, logs };
}

/** The pre-2026-10-04 shape, as a negative control: guarded only by an ASK:-blind flag. */
function buildOld(sweep) {
  let isRunning = false;
  return { poll: async () => { if (isRunning) return undefined; await sweep(); return true; } };
}

function deferredSweep() {
  let release;
  let calls = 0;
  const sweep = () => { calls += 1; return new Promise((r) => { release = r; }); };
  return { sweep, release: () => release(), calls: () => calls };
}

describe('one sweep at a time', () => {
  test('a second call while a sweep is in flight does nothing and says so', async () => {
    const d = deferredSweep();
    const { poll } = build(d.sweep);
    const first = poll();
    const second = await poll();
    expect(second).toBe(false);
    expect(d.calls()).toBe(1);
    d.release();
    expect(await first).toBe(true);
  });

  test('the next call after a sweep finishes runs', async () => {
    const d = deferredSweep();
    const { poll } = build(d.sweep);
    const first = poll(); d.release(); await first;
    const next = poll(); d.release();
    expect(await next).toBe(true);
    expect(d.calls()).toBe(2);
  });

  test('a sweep that throws releases the guard, so polling does not stop for good', async () => {
    let n = 0;
    const { poll } = build(async () => { n += 1; if (n === 1) throw new Error('slack down'); });
    await expect(poll()).rejects.toThrow('slack down');
    expect(await poll()).toBe(true);
  });

  test('pollNow never throws and never rejects, whether skipped or failed', async () => {
    const d = deferredSweep();
    const ok = build(d.sweep);
    ok.poll();
    expect(ok.inFlight()).toBe(true);
    await expect(ok.pollNow('dispatch')).resolves.toBeUndefined();
    expect(ok.logs.join('\n')).toMatch(/skipped: a sweep is in flight/);

    const bad = build(async () => { throw new Error('boom'); });
    await bad.pollNow('dispatch');
    expect(bad.logs.join('\n')).toMatch(/failed; the next tick retries/);
  });
});

describe('negative control: the pre-2026-10-04 shape allowed two sweeps', () => {
  test('a poll guarded only by an isRunning flag that an ASK: never sets runs twice', async () => {
    const d = deferredSweep();
    const { poll } = buildOld(d.sweep);
    poll(); poll();
    expect(d.calls()).toBe(2);
  });
});

test('the interval and the boot call both go through poll(), not the unguarded sweep', () => {
  expect(SRC).toMatch(/setInterval\(poll, POLL_INTERVAL\)/);
  expect(SRC).not.toMatch(/setInterval\(pollSweep/);
  // The sweep is handed to the guard and called nowhere else in the root.
  expect(SRC).toMatch(/createPollLoop\(\{ sweep: pollSweep \}\)/);
  expect(SRC).not.toMatch(/pollSweep\(/);
});
