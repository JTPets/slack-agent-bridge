'use strict';

/**
 * One pass over every polled channel: read new messages and hand each to its path.
 *
 * LOGIC CHANGE 2026-12-06 (WORK-TODO #10): moved out of bridge-agent.js (pollSweep) as a
 * hub. It reads as its steps: may a sweep run now; a rate-limited task to retry; then,
 * per channel, the new messages, and per message the first path that takes it:
 *   a TASK:              lib/poll-task-intake.js (drain, queue, mark, run)
 *   an ASK:              processConversation (lib/conversation.js)
 *   an unprefixed one    processConversation, when natural conversation allows it
 *   none of these        a skip line naming why (lib/skip-reason.js)
 * Behaviour is unchanged. History moved with each rule:
 *
 * - 2026-03-26: only an allowlisted sender's TASK:/ASK: is acted on.
 * - 2026-04-01: the bot's own posts pass the allowlist, so scheduled tasks posted AS the
 *   bot are not dropped; every polled channel is an agent channel.
 * - 2026-11-25 (WORK-TODO #81): a bot post runs as a task only when the bridge posted it
 *   as one (lib/bot-task-check.js). A refused bot post that is not a task falls through,
 *   so a bot ASK: still reaches the conversation path.
 * - 2026-03-28: isTaskProcessed() dedup beside the reaction check (alreadyProcessed).
 * - 2026-11-08 (WORK-TODO #71): a new model ASK: waits while an update is pending.
 * - 2026-10-04 (WORK-TODO #49): no bot exemption for natural conversation; 2026-11-09:
 *   only an agent whose model run can write nothing answers one.
 * - 2026-03-27: a channel's error is logged and the other channels are still polled.
 */

const {
  isTaskMessage, isConversationMessage, isNaturalConversationMessage, alreadyProcessed,
} = require('./task-parser');
const { naturalConversationVerdict } = require('./natural-conversation');
const { describeSkipReason } = require('./skip-reason');
const { runTracked } = require('./poll-task-intake');

/**
 * @param {object} deps
 * @param {object} deps.slack
 * @param {Function} deps.channels - () => the current poll set
 * @param {object} deps.state - { getLastChecked, setLastChecked, isTaskProcessed, markTaskProcessed }
 * @param {Function} deps.isUserAuthorized
 * @param {string} deps.botUserId
 * @param {boolean} deps.naturalMode
 * @param {object} deps.runState - lib/poll-task-intake.js createRunState()
 * @param {object} deps.pause - lib/rate-limit-pause.js
 * @param {Function} deps.intakeTask, deps.isBridgePostedTask, deps.processConversation,
 *   deps.processTask, deps.refuseAskForPendingUpdate
 * @returns {Function} pollSweep() => Promise<void>
 */
function createPollSweep(deps) {
  const { state, runState, pause } = deps;
  const fresh = (msg) => !alreadyProcessed(msg) && !state.isTaskProcessed(msg.ts);

  /** Hand one message to the first path that takes it: 'task', 'handled', or null. */
  async function handleMessage(msg, channelInfo) {
    const { channelId, agentId, agentConfig: channelAgentConfig } = channelInfo;
    const isBotMessage = msg.user === deps.botUserId;
    if ((isTaskMessage(msg) || isConversationMessage(msg)) && !deps.isUserAuthorized(msg.user) && !isBotMessage) {
      console.log(`[bridge-agent] Ignoring message from unauthorized user: ${msg.user}`);
      return 'handled';
    }

    let runsAsTask = isTaskMessage(msg);
    if (runsAsTask && isBotMessage) runsAsTask = await deps.isBridgePostedTask(msg, channelId);
    if (runsAsTask && fresh(msg)) {
      await deps.intakeTask(msg, channelInfo);
      return 'task';
    }

    if (isConversationMessage(msg) && fresh(msg)) {
      if (await deps.refuseAskForPendingUpdate(msg, channelId)) return 'handled';
      await deps.processConversation(msg, channelId, channelAgentConfig);
      state.markTaskProcessed(msg.ts);
      return 'handled';
    }

    if (deps.naturalMode && isNaturalConversationMessage(msg) && fresh(msg)) {
      if (!deps.isUserAuthorized(msg.user)) {
        console.log(`[bridge-agent] Ignoring natural message from unauthorized user: ${msg.user}`);
        return 'handled';
      }
      const natural = naturalConversationVerdict(channelAgentConfig);
      if (!natural.allowed) {
        console.log(`[bridge-agent] Skipped natural message in ${agentId} channel (${channelId}) ts=${msg.ts}: ${natural.reason}`);
        return 'handled';
      }
      console.log(`[bridge-agent] Natural conversation in ${agentId} channel: ${msg.ts}`);
      if (await deps.refuseAskForPendingUpdate(msg, channelId)) return 'handled';
      await deps.processConversation(msg, channelId, channelAgentConfig);
      state.markTaskProcessed(msg.ts);
      return 'handled';
    }

    return null;
  }

  /** One channel's new messages, oldest first. False when a task tripped the pause. */
  async function sweepChannel(channelInfo) {
    const { channelId, agentId } = channelInfo;
    const result = await deps.slack.conversations.history({
      channel: channelId,
      oldest: state.getLastChecked(channelId),
      limit: 5,
      inclusive: false,
    });
    if (!result.messages?.length) return true;

    for (const msg of result.messages.reverse()) {
      if (msg.ts > state.getLastChecked(channelId)) state.setLastChecked(channelId, msg.ts);
      const taken = await handleMessage(msg, channelInfo);
      if (taken) {
        if (taken === 'task' && pause.isPaused()) {
          console.log('[bridge-agent] Rate limit triggered. Pausing task processing.');
          return false;
        }
        continue;
      }
      console.log(
        `[bridge-agent] Skipped message in ${agentId} channel (${channelId}) ts=${msg.ts}: ${describeSkipReason(msg, { naturalMode: deps.naturalMode, isTaskProcessed: state.isTaskProcessed })}`
      );
    }
    return true;
  }

  return async function pollSweep() {
    if (runState.isRunning) return;
    if (runState.shuttingDown) {
      console.log('[bridge-agent] Shutting down, not processing new tasks');
      return;
    }
    if (pause.isPaused()) {
      console.log(`[bridge-agent] Rate limit pause active. Resumes at ${pause.resumeTime()}`);
      return;
    }

    // The rate-limited task, retried once the pause has passed. Unwired today (see
    // lib/rate-limit-pause.js): nothing sets it. It passes NO handlingAgent, so a revived
    // retry falls back to the bridge: `failedTask` stores the message, not its channel.
    const failedMsg = pause.takeFailedTask();
    if (failedMsg) {
      console.log(`[bridge-agent] Retrying rate-limited task: ${failedMsg.ts}`);
      await runTracked(runState, () => deps.processTask(failedMsg));
      return;
    }

    for (const channelInfo of deps.channels()) {
      try {
        if (!(await sweepChannel(channelInfo))) return;
      } catch (err) {
        console.error(`[bridge-agent] Poll error for channel ${channelInfo.channelId} (${channelInfo.agentId}):`, err.message);
      }
    }
    runState.isRunning = false;
  };
}

module.exports = { createPollSweep };
