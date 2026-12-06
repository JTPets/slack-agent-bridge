'use strict';

/**
 * SIGTERM/SIGINT: stop taking work, let the running task finish (up to 60 s), exit 0.
 *
 * LOGIC CHANGE 2026-12-06 (WORK-TODO #10): moved unchanged out of bridge-agent.js
 * (gracefulShutdown). History moved with it: 2026-03-27 the shuttingDown flag and the
 * bounded wait for the current task; 2026-03-28 the scheduler is stopped; 2026-09-14 the
 * Socket Mode connection is closed (bounded at 5 s, so a wedged WebSocket cannot hold
 * shutdown open) so a deliberate shutdown is not reported as an unexplained outage;
 * 2026-10-10 (#73) the live compose delivers SIGTERM with a 90 s grace period.
 */

const SHUTDOWN_TIMEOUT_MS = 60000;
const SOCKET_STOP_TIMEOUT_MS = 5000;

/**
 * @param {object} deps
 * @param {object} deps.runState - lib/poll-task-intake.js createRunState()
 * @param {Function} deps.stopScheduler
 * @param {Function} deps.socketMode - () => the Socket Mode handle, or null
 * @param {Function} deps.postToOps
 * @param {Function} [deps.exit=process.exit]
 * @returns {Function} gracefulShutdown(signal)
 */
function createGracefulShutdown({ runState, stopScheduler, socketMode, postToOps, exit = (code) => process.exit(code) }) {
  return async function gracefulShutdown(signal) {
    if (runState.shuttingDown) {
      console.log(`[bridge-agent] Already shutting down, ignoring ${signal}`);
      return;
    }
    runState.shuttingDown = true;
    console.log(`[bridge-agent] Received ${signal}, initiating graceful shutdown`);

    try {
      stopScheduler();
    } catch (err) {
      console.error('[bridge-agent] Failed to stop scheduler:', err.message);
    }

    const socket = socketMode();
    if (socket && typeof socket.stop === 'function') {
      try {
        await Promise.race([
          socket.stop(),
          new Promise((resolve) => setTimeout(resolve, SOCKET_STOP_TIMEOUT_MS)),
        ]);
      } catch (err) {
        console.error('[bridge-agent] Failed to stop Socket Mode:', err.message);
      }
    }

    try {
      await postToOps(`:wave: Bridge agent shutting down gracefully. ${runState.isRunning ? 'Current task will complete.' : 'No task running.'}`);
    } catch (err) {
      console.error('[bridge-agent] Failed to post shutdown message:', err.message);
    }

    if (runState.isRunning && runState.currentTaskPromise) {
      console.log('[bridge-agent] Waiting for current task to complete...');
      const timeoutPromise = new Promise((resolve) => {
        setTimeout(() => {
          console.log('[bridge-agent] Shutdown timeout reached, exiting');
          resolve('timeout');
        }, SHUTDOWN_TIMEOUT_MS);
      });
      const result = await Promise.race([runState.currentTaskPromise, timeoutPromise]);
      console.log(result === 'timeout'
        ? '[bridge-agent] Task did not complete within timeout'
        : '[bridge-agent] Current task completed');
    }

    console.log('[bridge-agent] Shutdown complete');
    exit(0);
  };
}

module.exports = { createGracefulShutdown, SHUTDOWN_TIMEOUT_MS, SOCKET_STOP_TIMEOUT_MS };
