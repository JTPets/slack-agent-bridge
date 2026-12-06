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
 * LOGIC CHANGE 2026-12-06 (owner, WORK-TODO #10: "yes wire it in"): the pause is WIRED.
 * lib/process-task.js calls `handle()` after a task's failure is delivered, when
 * isUsageLimitFailure(err) says the Claude run hit the account's usage or rate limit. The
 * poll sweep then starts no task until the pause ends, and re-runs the stopped task through
 * the normal intake (a new queue row, the same channel and agent). A success clears the
 * backoff. Until this, `handle()` had no production caller, so a limit failed every task
 * that arrived while it lasted.
 *
 * Why this is safe now when 2026-03-27 removed it (false positives killed tasks): the
 * signal is no longer a text match on any failure. It is the adapter's RateLimitError,
 * raised only for a non-zero exit whose stderr or SHORT stdout carries one of the tight
 * patterns (lib/llm-errors.js), or that error behind a failed fallback. A billing failure
 * is a different error and never pauses (#79).
 */

const MAX_PAUSE_MS = 4 * 60 * 60 * 1000;

/**
 * Did this task fail because Claude refused for the account's usage or rate limit?
 * True for the adapter's RateLimitError, and for runWithFallback's combined error when
 * the primary was rate limited and the fallback failed too. A BillingError is not.
 * @param {Error} err
 * @returns {boolean}
 */
function isUsageLimitFailure(err) {
  if (!err) return false;
  if (err.isRateLimit === true) return true;
  return err.fallbackReason === 'rate_limit' && err.primaryError?.isRateLimit === true;
}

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
/**
 * What the pause keeps to run a task again: the message and the poll channel record the
 * intake takes ({ channelId, agentId, agentConfig }), so the retry runs as the same agent.
 * @param {object} msg
 * @param {string} channelId
 * @param {string} agentId
 * @param {object|null} agent - the agent the task was addressed to (null: the bridge)
 */
function stoppedTask(msg, channelId, agentId, agent) {
  return { msg, channelInfo: { channelId, agentId, agentConfig: agent } };
}

function createRateLimitPause({ notifyOwner, initialPauseMs = 1800000, maxPauseMs = MAX_PAUSE_MS }) {
  const state = { pauseUntil: null, retryCount: 0, failedTask: null };

  const isPaused = () => Boolean(state.pauseUntil) && Date.now() < state.pauseUntil;
  const resumeTime = () => (state.pauseUntil ? torontoTime(state.pauseUntil) : null);
  const pauseDuration = () => Math.min(initialPauseMs * Math.pow(2, state.retryCount), maxPauseMs);

  /**
   * Pause, and keep the stopped task to run again when the pause ends.
   * @param {{ msg: object, channelInfo: object }} failedTask - the message and the poll
   *   channel record it came from ({ channelId, agentId, agentConfig })
   */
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

  /** The task waiting for the pause to end ({ msg, channelInfo }), handed over once. */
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

module.exports = { createRateLimitPause, isUsageLimitFailure, stoppedTask, MAX_PAUSE_MS };
