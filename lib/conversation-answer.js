'use strict';

/**
 * processConversation's last step: the agent's model answers, in the thread.
 *
 * LOGIC CHANGE 2026-12-06 (WORK-TODO #10): moved unchanged out of bridge-agent.js
 * processConversation. History moved with it:
 *
 * - 2026-03-28: unread bulletins go in the context, and buildEnrichedPrompt injects the
 *   agent's REAL data (calendar, owner tasks, bulletins) with an anti-hallucination rule.
 * - 2026-10-04 (#20): turns from conversationTurns() (the agent's max_turns, default 10,
 *   capped at 20), not literals.
 * - 2026-09-11 / 2026-09-13: the agent's llm_model and metrics id; runWithFallback, so a
 *   provider that is rate limited or unreachable falls through the chain; the provider
 *   from resolveLlmProvider, which honours LLM_PROVIDER_<AGENTID>.
 * - 2026-11-07: the agent record, for its Claude tool permissions (lib/agent-tools.js).
 * - 2026-11-25 (#82): the answer runs in an empty directory of its own, never WORK_DIR
 *   (every clone, the gate checkout, the queue), removed in a finally.
 *
 * LOGIC CHANGE 2026-12-08 (WORK-TODO #95 phase 2, owner: "suggestion saves for sure!"):
 * answering a PERSON (never a bot post), the agent may end its reply with `REMEMBER?` lines
 * (lib/memory-capture.js). They are taken out of the reply and offered in the same thread
 * with Save / Skip; nothing is saved until the owner presses Save.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

const memory = require('../memory/memory-manager');
const bulletinBoard = require('./bulletin-board');
const agentContext = require('./agent-context');
const { conversationTurns } = require('./task-parser');
const { resolveLlmProvider } = require('./config');
const { runWithFallback } = require('./llm-runner');
const memoryCapture = require('./memory-capture');
const { NO_ACTION_REPLY } = require('./bulletin-watcher');

/**
 * LOGIC CHANGE 2026-12-10: a reply that is only NO_ACTION_REPLY (case and surrounding
 * punctuation ignored) to a message the BOT posted (a bulletin notice) says nothing worth
 * a post. A person's question always gets its reply posted, whatever it says.
 */
function isSilentReply(text, fromPerson) {
  if (fromPerson) return false;
  const bare = String(text || '').trim().replace(/^[*_`\s]+|[*_`.!\s]+$/g, '');
  return bare.toUpperCase() === NO_ACTION_REPLY;
}

/** The prompt: the agent's data, its recent task memory and its unread bulletins. */
async function buildConversationPrompt(currentAgent, agentId, questionText) {
  let memoryContext = '';
  try {
    memoryContext = memory.buildTaskContext() || '';
  } catch (contextErr) {
    console.error(`[${agentId}] buildTaskContext failed:`, contextErr.message);
  }
  let bulletinContext = '';
  try {
    bulletinContext = bulletinBoard.formatBulletinsForContext(agentId, 10);
  } catch (bulletinErr) {
    console.error(`[${agentId}] formatBulletinsForContext failed:`, bulletinErr.message);
  }
  return agentContext.buildEnrichedPrompt(currentAgent, questionText, { memoryContext, bulletinContext });
}

/**
 * @param {string} questionText
 * @param {object} ctx - { msg, slack, sourceChannel, currentAgent, agentId, taskTimeout,
 *   claudeBin, truncate }
 */
async function answerWithModel(questionText, ctx) {
  const { msg, slack, sourceChannel, currentAgent, agentId } = ctx;
  console.log(`[${agentId}] Processing conversation: ${msg.ts}`);
  const fromPerson = Boolean(msg.user) && !msg.bot_id && msg.user !== ctx.botUserId;
  const prompt = (await buildConversationPrompt(currentAgent, agentId, questionText))
    + (fromPerson ? memoryCapture.SUGGEST_INSTRUCTIONS : '');
  const maxTurns = conversationTurns(currentAgent);

  const askCwd = fs.mkdtempSync(path.join(os.tmpdir(), 'bridge-ask-'));
  let result;
  try {
    result = await runWithFallback(prompt, {
      cwd: askCwd,
      maxTurns,
      timeout: ctx.taskTimeout,
      claudeBin: ctx.claudeBin,
      provider: resolveLlmProvider(currentAgent, agentId),
      model: currentAgent?.llm_model,
      agentId,
      agentRecord: currentAgent,
    });
  } finally {
    try {
      fs.rmSync(askCwd, { recursive: true, force: true });
    } catch (rmErr) {
      console.error(`[bridge-agent] Could not remove ${askCwd}:`, rmErr.message);
    }
  }

  const { text, proposals } = fromPerson ? memoryCapture.extractSuggestions(result.output) : { text: result.output, proposals: [] };
  if (isSilentReply(text, fromPerson)) {
    console.log(`[${agentId}] Conversation ${msg.ts}: no action needed, nothing posted`);
    return;
  }
  await slack.chat.postMessage({
    channel: sourceChannel,
    thread_ts: msg.ts,
    text: ctx.truncate(text),
    unfurl_links: false,
  });
  console.log(`[${agentId}] Conversation ${msg.ts} answered`);
  if (proposals.length) {
    const offer = await memoryCapture.offerSuggestions({
      slack, channel: sourceChannel, threadTs: msg.ts, proposals,
      source: `${agentId} suggestion`, origin: { channel: sourceChannel, ts: msg.ts },
    });
    if (offer.error) throw new Error(`the answer was posted, but its suggested memory could not be offered: ${offer.error}`);
  }
}

module.exports = { answerWithModel, buildConversationPrompt, isSilentReply };
