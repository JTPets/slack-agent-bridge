'use strict';

/**
 * processConversation: one ASK: (or natural) message, answered in its thread.
 *
 * LOGIC CHANGE 2026-12-06 (WORK-TODO #10): moved out of bridge-agent.js as a HUB over
 * three spokes, tried in this order and stopping at the first that answers:
 *   lib/conversation-commands.js  a bridge verb (the command table), no model
 *   lib/conversation-builtins.js  the phrase-matched built-ins (B35), no model
 *   lib/conversation-answer.js    the channel's agent answers with its model
 * Behaviour is unchanged. History: 2026-03-26 ASK: answered as a thread reply;
 * 2026-03-27 each agent answers in its own channel with its own persona (the handling
 * agent, else the bridge); 2026-03-30 a failure is posted to #sqtools-ops, because the
 * gemini-2.5-flash outage went unseen for two days when it was only logged.
 */

const { answerCommand } = require('./conversation-commands');
const { answerBuiltin } = require('./conversation-builtins');
const { answerWithModel } = require('./conversation-answer');
const { truncate } = require('./text-truncate');

/**
 * @param {object} deps - built once by bridge-agent.js:
 *   { slack, slackClient, bridgeAgent, bridgeChannel, opsChannel, storeTasksChannel,
 *     taskTimeout, claudeBin, postToOps, knownAgentIds, onActivationChanged,
 *     resolveMergeStates, formatStatusResponse }
 * @returns {Function} processConversation(msg, sourceChannel, handlingAgent)
 */
function createProcessConversation(deps) {
  const { bridgeAgent: agentConfig, bridgeChannel: BRIDGE_CHANNEL } = deps;
  return async function processConversation(msg, sourceChannel = BRIDGE_CHANNEL, handlingAgent = null) {
    const currentAgent = handlingAgent || agentConfig;
    const agentId = currentAgent?.id || 'bridge';

    try {
      const questionText = msg.text.replace(/^ASK:\s*/i, '').trim();
      if (!questionText) {
        console.log(`[${agentId}] Empty ASK: message, skipping`);
        return;
      }

      // 1. A bridge verb.
      if (await answerCommand(questionText, {
        msg, slack: deps.slack, slackClient: deps.slackClient, sourceChannel,
        bridgeChannel: deps.bridgeChannel, bridgeAgent: deps.bridgeAgent, currentAgent, agentId,
        knownAgentIds: deps.knownAgentIds, onActivationChanged: deps.onActivationChanged,
      })) return;

      // 2. A phrase-matched built-in.
      const answered = await answerBuiltin(questionText, {
        reply: (text) => deps.slack.chat.postMessage({
          channel: sourceChannel, thread_ts: msg.ts, text, unfurl_links: false,
        }),
        inBridgeChannel: sourceChannel === deps.bridgeChannel,
        agentId,
        msgTs: msg.ts,
        userId: msg.user,
        slack: deps.slack,
        slackClient: deps.slackClient,
        storeTasksChannel: deps.storeTasksChannel,
        postToOps: deps.postToOps,
        resolveMergeStates: deps.resolveMergeStates,
        formatStatusResponse: deps.formatStatusResponse,
      });
      if (answered) return;

      // 3. The agent's model.
      await answerWithModel(questionText, {
        msg, slack: deps.slack, sourceChannel, currentAgent, agentId,
        taskTimeout: deps.taskTimeout, claudeBin: deps.claudeBin, truncate, botUserId: deps.botUserId,
      });
    } catch (err) {
      console.error(`[${agentId}] Conversation ${msg.ts} failed:`, err.message);
      try {
        await deps.slack.chat.postMessage({
          channel: deps.opsChannel,
          text: `:x: [${agentId}] ASK handler failed (msg ${msg.ts}): ${err.message}`,
        });
      } catch (postErr) {
        console.error(`[${agentId}] Failed to post error to ops:`, postErr.message);
      }
    }
  };
}

module.exports = { createProcessConversation };
