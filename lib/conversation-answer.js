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
  const prompt = await buildConversationPrompt(currentAgent, agentId, questionText);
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

  await slack.chat.postMessage({
    channel: sourceChannel,
    thread_ts: msg.ts,
    text: ctx.truncate(result.output),
    unfurl_links: false,
  });
  console.log(`[${agentId}] Conversation ${msg.ts} answered`);
}

module.exports = { answerWithModel, buildConversationPrompt };
