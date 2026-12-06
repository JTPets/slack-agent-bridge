'use strict';

/**
 * processConversation's first step: a bridge VERB, answered without a model.
 *
 * LOGIC CHANGE 2026-12-06 (WORK-TODO #10): moved unchanged out of bridge-agent.js
 * processConversation. History moved with it:
 *
 * - 2026-09-15: the command router runs ahead of the LLM and the phrase-matched
 *   built-ins. A command is a VERB with known parameters mapped to a handler (#45); a
 *   deterministic verb needs no model, no turn budget and no clone. In #claude-bridge
 *   the router gets the two seams the activation verbs need: `slackClient` (FINDS a
 *   channel, never creates one) and `onActivationChanged` (re-derives the poll set and
 *   the scheduler so an activation takes effect now). `runCommand` returns
 *   { handled: false } for anything it does not own.
 * - 2026-10-04 (#64, the safe half): a verb typed on its own in an agent's channel no
 *   longer falls through to that agent's model.
 * - 2026-11-09 (#64, owner's answer 2026-11-08): there a read-only verb RUNS, with that
 *   channel's agent as the invoking agent; a verb that changes something is refused
 *   with the reason (lib/agent-channel-verbs.js decides from the table's `kind`).
 */

const commandRouter = require('./command-router');
const { decideAgentChannelVerb, describeVerbRefusal } = require('./agent-channel-verbs');

/**
 * @param {string} questionText - the ASK: text without its prefix
 * @param {object} ctx
 * @param {object} ctx.msg, ctx.slack, ctx.slackClient, ctx.bridgeAgent, ctx.currentAgent
 * @param {string} ctx.sourceChannel, ctx.bridgeChannel, ctx.agentId
 * @param {Function} ctx.knownAgentIds - () => string[]
 * @param {Function} ctx.onActivationChanged
 * @returns {Promise<boolean>} true when a verb answered (or was refused) and was posted
 */
async function answerCommand(questionText, ctx) {
  const { msg, slack, sourceChannel, bridgeChannel, agentId } = ctx;
  const reply = (text) => slack.chat.postMessage({
    channel: sourceChannel, thread_ts: msg.ts, text, unfurl_links: false,
  });

  if (sourceChannel === bridgeChannel) {
    const routed = await commandRouter.runCommand(questionText, {
      slack,
      agent: ctx.bridgeAgent,
      channelId: sourceChannel,
      userId: msg.user,
      slackClient: ctx.slackClient,
      onActivationChanged: ctx.onActivationChanged,
    });
    if (!routed.handled) return false;
    console.log(`[${agentId}] Command \`${routed.verb}\` handled: ${msg.ts} (ok=${routed.ok})`);
    await reply(routed.text);
    return true;
  }

  const agentChannelVerb = decideAgentChannelVerb(questionText, ctx.knownAgentIds());
  if (!agentChannelVerb.action) return false;
  const { verb } = agentChannelVerb;
  let replyText;
  if (agentChannelVerb.action === 'run') {
    const routed = await commandRouter.runCommand(questionText, {
      slack, agent: ctx.currentAgent, channelId: sourceChannel, userId: msg.user,
    });
    console.log(`[${agentId}] Read-only command \`${verb}\` handled in an agent channel: ${msg.ts} (ok=${routed.ok})`);
    replyText = routed.text;
  } else {
    console.log(`[${agentId}] Bridge verb \`${verb}\` refused in an agent channel: ${msg.ts}`);
    replyText = describeVerbRefusal(verb, bridgeChannel);
  }
  await reply(replyText);
  return true;
}

module.exports = { answerCommand };
