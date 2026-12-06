'use strict';

/**
 * DRAIN-ONE at the poll loop: refuse a new TASK: (and a new model ASK:) while a
 * self-update is pending, and say so where it was typed.
 *
 * LOGIC CHANGE 2026-12-06 (WORK-TODO #10): moved unchanged out of bridge-agent.js. The
 * marker and its rules are lib/update-drain.js's; the ASK: rule is lib/ask-drain.js's.
 * This module is the poll loop's use of them: the check, the two refusals and their
 * posts. The history of each rule moved with it:
 *
 * - 2026-09-20: the refusal BOUNDS the wait. The updater already stood aside for a
 *   running task, but its wait was bounded by the arrival rate of new dispatches; a
 *   succession of healthy tasks deferred a deploy forever. Refusing here means the only
 *   task an update waits for is the one already in flight.
 * - REFUSED, NEVER SWALLOWED. The reason goes to the channel the task was typed in and
 *   the message is marked processed so it is not re-refused every POLL_INTERVAL_MS; a
 *   refusal that cannot be posted is posted to #sqtools-ops instead.
 * - The check degrades OPEN: if it throws, dispatches are accepted (the behaviour before
 *   drain-one). Refusing every task forever because a marker could not be parsed would
 *   be worse than the race and look like a dead bridge. Reported once per process.
 * - 2026-11-08 (WORK-TODO #71): a new model ASK: is refused the same way; built-in
 *   commands still answer.
 */

const { redact } = require('./redact-secrets');
const { shouldRefuseAsk, describeAskRefusal } = require('./ask-drain');

/**
 * @param {object} deps
 * @param {object} deps.slack - Slack Web API client
 * @param {object} deps.updateDrain - lib/update-drain.js
 * @param {Function} deps.postToOps - (text) => Promise<boolean>, never throws
 * @param {Function} deps.markTaskProcessed - (ts) => void
 */
function createDispatchDrain({ slack, updateDrain, postToOps, markTaskProcessed }) {
  let drainCheckFailureReported = false;

  /**
   * Should the next dispatch be refused because a self-update is pending? Also sweeps
   * an ORPHANED marker (a heartbeat that stopped), posting the verdict.
   *
   * @returns {{ refuse: boolean, state: object }}
   */
  function drainStateForDispatch() {
    try {
      const sweep = updateDrain.clearIfStale();
      if (sweep.verdict) {
        postToOps(`:unlock: ${sweep.verdict}`).catch(postErr => {
          console.error('[bridge-agent] Failed to post stale pending-update verdict:', postErr.message);
        });
      }
      const state = updateDrain.inspect();
      // A stale marker that could NOT be removed still does not refuse: its verdict
      // above already told a human the file needs removing by hand.
      return { refuse: state.pending && !state.stale, state };
    } catch (err) {
      console.error('[bridge-agent] Pending-update check threw; accepting dispatches:', err.message);
      if (!drainCheckFailureReported) {
        drainCheckFailureReported = true;
        postToOps(
          `:warning: *The pending-update check threw* — ${err.message}\n` +
          `Dispatches are being ACCEPTED (the behaviour before drain-one existed), so a self-update ` +
          `could restart a task that starts from now on. Reported once per process.`
        ).catch(postErr => {
          console.error('[bridge-agent] Failed to post drain-check failure:', postErr.message);
        });
      }
      return { refuse: false, state: { pending: false, stale: false, commit: null } };
    }
  }

  /**
   * Refuse a TASK: when an update is pending. Returns true when the message was refused
   * (and marked processed); the caller then moves on to the next message.
   */
  async function refuseTaskForPendingUpdate(msg, channelId, description) {
    const drain = drainStateForDispatch();
    if (!drain.refuse) return false;
    console.warn(
      `[bridge-agent] Refusing dispatch ${msg.ts}: a self-update is pending ` +
      `(${drain.state.commit || 'unknown commit'})`
    );
    try {
      await slack.chat.postMessage({
        channel: channelId,
        thread_ts: msg.thread_ts || msg.ts,
        text: redact(updateDrain.describeRefusal(drain.state, description)),
        unfurl_links: false,
      });
    } catch (refusalErr) {
      // The refusal itself failing is the one thing worse than the refusal.
      console.error('[bridge-agent] Could not post dispatch refusal:', refusalErr.message);
      await postToOps(
        `:rotating_light: *A dispatch was refused for a pending update and the refusal could not be posted.*\n` +
        `Task: ${description || 'unknown'}\n` +
        `Channel: <#${channelId}> — ${refusalErr.message}\n` +
        `The operator has not been told their task was dropped.`
      );
    }
    markTaskProcessed(msg.ts);
    return true;
  }

  /** WORK-TODO #71: refuse a model ASK: while an update is pending. True when refused. */
  async function refuseAskForPendingUpdate(msg, channelId) {
    const pending = drainStateForDispatch();
    if (!shouldRefuseAsk({ text: msg.text, drain: pending })) return false;
    console.warn(`[bridge-agent] Refusing ask ${msg.ts}: a self-update is pending (${pending.state.commit || 'unknown commit'})`);
    try {
      await slack.chat.postMessage({
        channel: channelId, thread_ts: msg.thread_ts || msg.ts,
        text: redact(describeAskRefusal(pending.state)), unfurl_links: false,
      });
    } catch (err) {
      await postToOps(`:rotating_light: A question in <#${channelId}> was held for a pending update and the notice could not be posted (${err.message}). The person has not been told.`);
    }
    markTaskProcessed(msg.ts);
    return true;
  }

  return { drainStateForDispatch, refuseTaskForPendingUpdate, refuseAskForPendingUpdate };
}

module.exports = { createDispatchDrain };
