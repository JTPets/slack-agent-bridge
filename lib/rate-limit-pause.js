'use strict';

/**
 * The task path's rate-limit pause: state, backoff and the two notices.
 *
 * LOGIC CHANGE 2026-12-06 (WORK-TODO #10): moved unchanged out of bridge-agent.js
 * (docs/WIRING-AND-SEAMS.md, seam D). The history of each rule moved with it:
 *
 * - 2026-03-26: pause with exponential backoff, retry the failed task when it expires.
 * - 2026-03-27: the first pause is CLAUDE_RATE_LIMIT_PAUSE (config.RATE_LIMIT_PAUSE_MS),
 *   each later one doubles, capped at 4 hours (30m -> 60m -> 2h -> 4h at defaults).
 * - 2026-03-27: in memory only, so every restart clears it (desired).
 *
 * THE PAUSE HALF IS UNWIRED, and was before this move: `handle()` (handleRateLimit) has
 * no production caller, so `pauseUntil` and `failedTask` are never set, `isPaused()` is
 * always false and the poll loop's retry branch never runs. `clear()` IS live: every
 * completed task calls it (lib/task-followups.js). The seam note asked that extracting
 * and deciding (wire or delete) not share a commit; the decision is the owner's and is
 * recorded in WORK-TODO #10.
 */

const MAX_PAUSE_MS = 4 * 60 * 60 * 1000;

/** h:mm AM/PM in Toronto. */
function torontoTime(ms) {
  return new Date(ms).toLocaleTimeString('en-US', {
    hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'America/Toronto',
  });
}

/**
 * @param {object} deps
 * @param {object} deps.notifyOwner - lib/notify-owner.js (rateLimitHit, rateLimitCleared)
 * @param {number} [deps.initialPauseMs=1800000]
 * @param {number} [deps.maxPauseMs=MAX_PAUSE_MS]
 */
function createRateLimitPause({ notifyOwner, initialPauseMs = 1800000, maxPauseMs = MAX_PAUSE_MS }) {
  const state = { pauseUntil: null, retryCount: 0, failedTask: null };

  const isPaused = () => Boolean(state.pauseUntil) && Date.now() < state.pauseUntil;
  const resumeTime = () => (state.pauseUntil ? torontoTime(state.pauseUntil) : null);
  const pauseDuration = () => Math.min(initialPauseMs * Math.pow(2, state.retryCount), maxPauseMs);

  async function handle(failedTask) {
    const duration = pauseDuration();
    state.pauseUntil = Date.now() + duration;
    state.retryCount++;
    state.failedTask = failedTask;
    const pauseMinutes = Math.round(duration / 60000);
    const resume = torontoTime(state.pauseUntil);
    console.log(`[bridge-agent] Rate limit hit. Pausing for ${pauseMinutes} minutes until ${resume}`);
    await notifyOwner.rateLimitHit({ pauseMinutes, resumeTime: resume, retryCount: state.retryCount });
  }

  async function clear() {
    if (state.retryCount > 0) {
      console.log('[bridge-agent] Rate limit pause cleared after successful task');
      await notifyOwner.rateLimitCleared();
    }
    state.pauseUntil = null;
    state.retryCount = 0;
    state.failedTask = null;
  }

  /** The task waiting for the pause to end, handed over once (so it cannot loop). */
  function takeFailedTask() {
    if (!state.failedTask || isPaused()) return null;
    const msg = state.failedTask;
    state.failedTask = null;
    return msg;
  }

  return {
    isPaused, resumeTime, pauseDuration, handle, clear, takeFailedTask,
    retryCount: () => state.retryCount,
    hasFailedTask: () => Boolean(state.failedTask),
  };
}

module.exports = { createRateLimitPause, MAX_PAUSE_MS };
