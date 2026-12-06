'use strict';

/**
 * poll() and pollNow(): one sweep of the polled channels at a time.
 *
 * LOGIC CHANGE 2026-12-06 (WORK-TODO #10): moved unchanged out of bridge-agent.js. The
 * sweep itself is lib/poll-sweep.js. History moved with it:
 *
 * - 2026-10-04 (WORK-TODO #4, cheap half): one sweep at a time. The only re-entrancy
 *   check used to be `isRunning`, set around a TASK: and NOT around an ASK: answer, so
 *   an interval tick during a long answer started a SECOND sweep: it could answer the
 *   same ASK: again (the dedup mark is written after the answer), start a task beside
 *   the conversation, and clear the flag under another sweep's task. A call that finds
 *   a sweep in flight returns false and does nothing: the sweep in flight, or the next
 *   tick, reads whatever it would have read. Guard: tests/poll-reentrancy.test.js.
 * - pollNow polls once outside the interval (after /dispatch posts a task, and on a
 *   Socket Mode wake-up). It never throws and never reaches the operator: a skipped or
 *   failed immediate poll leaves the message for the next tick.
 */

/**
 * @param {object} deps
 * @param {Function} deps.sweep - () => Promise<void>, one pass over every polled channel
 * @returns {{ poll: Function, pollNow: Function, inFlight: Function }}
 */
function createPollLoop({ sweep }) {
  let pollInFlight = false;

  async function poll() {
    if (pollInFlight) return false;
    pollInFlight = true;
    try {
      await sweep();
      return true;
    } finally {
      pollInFlight = false;
    }
  }

  function pollNow(reason) {
    poll()
      .then((ran) => {
        if (!ran) console.log(`[bridge-agent] Immediate poll (${reason}) skipped: a sweep is in flight`);
      })
      .catch((err) => {
        console.error(`[bridge-agent] Immediate poll (${reason}) failed; the next tick retries:`, err.message);
      });
  }

  return { poll, pollNow, inFlight: () => pollInFlight };
}

module.exports = { createPollLoop };
