'use strict';

/**
 * tests/agent-channel-verbs.test.js
 *
 * WORK-TODO #64 (the safe half) and #49 (the bot path), 2026-10-04.
 *
 * #64: a bridge verb typed on its own in an agent's channel never reaches the agent's
 * model. Since 2026-11-09 (owner's answer 2026-11-08) a READ-ONLY verb runs there with
 * the channel's agent; a verb that changes something or starts work is refused.
 *
 * #49: with NATURAL_CONVERSATION_MODE on, a message posted by a bot (the bridge's own
 * reports included) must never reach a model as natural conversation.
 */

const fs = require('fs');
const path = require('path');
const { isBareCommand } = require('../lib/command-router');
const { isNaturalConversationMessage } = require('../lib/task-parser');

const IDS = ['secretary', 'bridge'];

describe('isBareCommand: narrow on purpose', () => {
  test.each([
    ['status', true], ['agents', true], ['history 20', true], ['status secretary', true],
    ['create a post about the sale', false], ['help me', false], ['status of the order?', false],
    ['what is the status', false], ['history of the store', false], ['', false],
  ])('%j -> %s', (text, expected) => {
    expect(isBareCommand(text, IDS)).toBe(expected);
  });
});

describe('#64: which verbs run in an agent channel is decided by the table kind', () => {
  const { decideAgentChannelVerb, describeVerbRefusal, readOnlyVerbs } = require('../lib/agent-channel-verbs');
  const { COMMANDS } = require('../lib/command-router');

  test.each([
    ['status', 'run'], ['agents', 'run'], ['history 20', 'run'], ['channels', 'run'], ['status secretary', 'run'],
    ['activate secretary', 'refuse'], ['lock', 'refuse'], ['provider', 'refuse'], ['check-inbox', 'refuse'], ['critique', 'refuse'],
    ['create a post about the sale', null], ['status of the order?', null],
  ])('%j -> %s', (text, action) => {
    expect(decideAgentChannelVerb(text, IDS).action).toBe(action);
  });

  // Since 2026-12-06 (WORK-TODO #95) a verb the table marks `anyChannel` (remember, forget)
  // also runs: the owner asked to save a memory from any bot channel. The rule is still read
  // from the table, so a mutating verb without the flag stays refused.
  test('every report or anyChannel verb runs and every other verb is refused, enumerated from the table', () => {
    for (const [verb, entry] of Object.entries(COMMANDS)) {
      const runs = entry.kind === 'report' || entry.anyChannel === true;
      expect(decideAgentChannelVerb(verb, IDS).action).toBe(runs ? 'run' : 'refuse');
    }
  });

  test('anyChannel is held only by remember and forget (negative control: lock stays refused)', () => {
    expect(Object.keys(COMMANDS).filter(v => COMMANDS[v].anyChannel === true).sort()).toEqual(['forget', 'remember']);
    expect(decideAgentChannelVerb('remember', IDS).action).toBe('run');
    expect(decideAgentChannelVerb('lock', IDS).action).toBe('refuse');
  });

  test('the refusal lists exactly the read-only verbs, generated from the table', () => {
    const text = describeVerbRefusal('lock', 'C0BRIDGE');
    expect(text).toMatch(/runs only in <#C0BRIDGE>/);
    expect(text).toMatch(/Nothing was run/);
    expect(readOnlyVerbs()).toEqual(Object.keys(COMMANDS).filter(v => COMMANDS[v].kind === 'report').sort());
    for (const v of readOnlyVerbs()) expect(text).toContain(v);
    expect(text).not.toMatch(/\bactivate\b/);
  });
});

describe('processConversation wiring for a bare verb in an agent channel', () => {
  // Since 2026-12-06 (WORK-TODO #10) the verb step is lib/conversation-commands.js
  // answerCommand, which the processConversation hub (lib/conversation.js) calls first.
  const { partSource } = require('./helpers/bridge-sources');
  const CMD = partSource('conversation-commands');
  const HUB = partSource('conversation');
  const fn = CMD.slice(CMD.indexOf('async function answerCommand('));
  const branch = fn.slice(fn.indexOf('const agentChannelVerb = '), fn.indexOf('return true;', fn.indexOf('const agentChannelVerb = ')));

  test('the agent-channel branch is reached only outside the bridge channel', () => {
    expect(fn).toMatch(/if \(sourceChannel === bridgeChannel\) \{\s*const routed = await commandRouter\.runCommand/);
    // The bridge-channel branch always returns, so the agent-channel decision is its else.
    const bridgeBranch = fn.slice(fn.indexOf('if (sourceChannel === bridgeChannel) {'), fn.indexOf('const agentChannelVerb = '));
    expect(bridgeBranch).toMatch(/return true;\s*\}\s*$/);
    expect(branch).toMatch(/^const agentChannelVerb = decideAgentChannelVerb\(questionText, ctx\.knownAgentIds\(\)\);/);
    expect(branch).toMatch(/if \(!agentChannelVerb\.action\) return false;/);
  });

  test('a read-only verb runs with the CHANNEL agent; anything else gets the refusal', () => {
    expect(branch).toMatch(/if \(agentChannelVerb\.action === 'run'\) \{\s*const routed = await commandRouter\.runCommand\(questionText, \{\s*slack, agent: ctx\.currentAgent,/);
    expect(branch).toMatch(/replyText = describeVerbRefusal\(verb, bridgeChannel\)/);
    expect(branch).not.toMatch(/onActivationChanged|slackClient/);
  });

  test('it posts and returns before any LLM call', () => {
    expect(CMD).not.toMatch(/runWithFallback|runLLM/);
    const verbStep = HUB.indexOf('await answerCommand(');
    expect(verbStep).toBeGreaterThan(-1);
    expect(HUB.indexOf('await answerWithModel(')).toBeGreaterThan(verbStep);
    expect(HUB.slice(verbStep, verbStep + 400)).toMatch(/\}\)\) return;/);
  });
});

describe('#49: a bot message is never natural conversation', () => {
  test('a bot-token post (bot_id, no subtype) is excluded', () => {
    expect(isNaturalConversationMessage({ text: 'Inbox check: 3 flagged', user: 'U_BOT', bot_id: 'B123' })).toBe(false);
  });

  test('negative control: the same text from a person is natural conversation', () => {
    expect(isNaturalConversationMessage({ text: 'Inbox check: 3 flagged', user: 'U_OWNER' })).toBe(true);
  });

  test('the natural path in poll has no bot exemption', () => {
    // The poll sweep's message step (lib/poll-sweep.js since 2026-12-06, WORK-TODO #10).
    const SWEEP = require('./helpers/bridge-sources').partSource('poll-sweep');
    const start = SWEEP.indexOf('if (deps.naturalMode &&');
    const branch = SWEEP.slice(start, SWEEP.indexOf("return 'handled';", SWEEP.indexOf('processConversation(', start)));
    expect(start).toBeGreaterThan(0);
    expect(branch).toMatch(/if \(!deps\.isUserAuthorized\(msg\.user\)\) \{/);
    expect(branch).not.toMatch(/isBotMessage/);
  });
});

describe('#49: natural conversation only where the agent can write nothing', () => {
  const { naturalConversationVerdict } = require('../lib/natural-conversation');
  const { loadAgents } = require('../lib/agent-registry');

  test.each([
    [{ id: 'chat', permissions: [] }, true],
    [{ id: 'mail', permissions: ['gmail-read', 'twilio-outbound'] }, true],
    [{ id: 'reader', permissions: ['github-read'] }, true],
    [{ id: 'coder', permissions: ['claude-code'] }, false],
    [{ id: 'editor', permissions: ['file-system'] }, false],
    [null, false],
  ])('%j -> allowed %s', (agent, allowed) => {
    expect(naturalConversationVerdict(agent).allowed).toBe(allowed);
  });

  test('a tool that is not a read tool disqualifies, even one this file has never heard of', () => {
    const tools = require('../lib/agent-tools');
    const saved = tools.GRANTS;
    jest.spyOn(tools, 'resolveClaudeTools').mockReturnValue({ full: false, tools: ['Read', 'SendMail'] });
    try {
      const v = naturalConversationVerdict({ id: 'future-secretary' });
      expect(v.allowed).toBe(false);
      expect(v.reason).toMatch(/SendMail/);
    } finally {
      jest.restoreAllMocks();
    }
    expect(tools.GRANTS).toBe(saved);
  });

  test('the live definitions: the code agents need a prefix, the tool-less agents do not', () => {
    const verdicts = Object.fromEntries(loadAgents().map(a => [a.id, naturalConversationVerdict(a).allowed]));
    for (const id of ['bridge', 'code-bridge', 'code-sqtools']) expect(verdicts[id]).toBe(false);
    for (const id of ['secretary', 'jester', 'email-monitor', 'story-bot', 'security']) expect(verdicts[id]).toBe(true);
  });

  test('the poll loop consults the verdict before processConversation, and skips with the reason', () => {
    // The poll sweep's message step (lib/poll-sweep.js since 2026-12-06, WORK-TODO #10).
    const SWEEP = require('./helpers/bridge-sources').partSource('poll-sweep');
    const start = SWEEP.indexOf('if (deps.naturalMode &&');
    const branch = SWEEP.slice(start, SWEEP.indexOf("return 'handled';", SWEEP.indexOf('processConversation(', start)));
    const verdictAt = branch.indexOf('naturalConversationVerdict(channelAgentConfig)');
    expect(verdictAt).toBeGreaterThan(0);
    expect(verdictAt).toBeLessThan(branch.indexOf('processConversation('));
    expect(branch).toMatch(/if \(!natural\.allowed\) \{\s*console\.log\(`[^`]*\$\{natural\.reason\}`\);\s*return 'handled';/);
  });
});
