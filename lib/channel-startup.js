'use strict';

/**
 * The poll set, and the boot step that makes it real: resolve each declared channel
 * name, then poll, schedule and join from the one rule.
 *
 * LOGIC CHANGE 2026-12-06 (WORK-TODO #10): moved unchanged out of bridge-agent.js
 * (buildChannelsToPoll, reRegisterAgents and the channel half of the startup IIFE).
 * History moved with it:
 *
 * - 2026-03-27: the poll set is the bridge channel plus every active agent's channel.
 * - 2026-09-15: it DELEGATES to `activeChannels()` in lib/agent-surface.js. Joining and
 *   polling were two rules and had drifted (story-bot was joined to a channel nothing
 *   read), so resolving, joining, polling and scheduling are now four consequences of
 *   one declaration, or none of them.
 * - 2026-09-15: ONE DECLARATION, THREE CONSEQUENCES, in order: resolve the declared NAME
 *   to an id (cached in the local channel map, so a known channel costs no API call),
 *   then poll it, schedule it and join it. NOTHING HERE CREATES A CHANNEL; an agent
 *   whose channel does not resolve gets none of them and the reason is posted.
 * - 2026-09-15: the scheduler starts AFTER resolution, so a channel resolved on this
 *   boot has its schedule registered on this boot.
 * - 2026-09-15: a failed join is posted, not only logged: a channel the bot is not in is
 *   a scheduled job whose output reaches nobody.
 * - 2026-09-15: re-registering (after an activation) rebuilds the poll set and restarts
 *   the scheduler, reusing the one path rather than a second, partial one.
 */

const { getAgent, loadAgents } = require('./agent-registry');
const { joinableChannels, activeChannels } = require('./agent-surface');
const { resolveAgentChannel } = require('./agent-activation');
const { startScheduler, stopScheduler } = require('./agent-scheduler');

/**
 * @param {object} args - { bridgeChannel, bridgeAgent }
 * @returns {Array<{ channelId, agentId, agentConfig }>}
 */
function buildChannelsToPoll({ bridgeChannel, bridgeAgent }) {
  let declared = [];
  try {
    declared = activeChannels(loadAgents(), bridgeChannel);
  } catch (err) {
    console.error('[bridge-agent] Failed to load active agents:', err.message);
    // Continue with just the bridge channel - the path every task arrives on.
    declared = bridgeChannel ? [{ channelId: bridgeChannel, agentId: 'bridge' }] : [];
  }
  return declared.map(entry => ({
    channelId: entry.channelId,
    agentId: entry.agentId,
    agentConfig: entry.agentId === 'bridge' ? bridgeAgent : getAgent(entry.agentId),
  }));
}

/**
 * Rebuild the poll set and re-register every schedule (after an activation).
 *
 * @param {object} args - { slack, bridgeChannel, bridgeAgent, setChannels }
 * @returns {{ channels: number, jobs: number }}
 */
function reRegisterAgents({ slack, bridgeChannel, bridgeAgent, setChannels }) {
  const channels = buildChannelsToPoll({ bridgeChannel, bridgeAgent });
  setChannels(channels);
  stopScheduler();
  const result = startScheduler(slack);
  console.log(`[bridge-agent] Re-registered: ${channels.length} channel(s), ${result.jobCount} job(s)`);
  return { channels: channels.length, jobs: result.jobCount };
}

/** Resolve every active agent's declared channel name; post the ones that did not. */
async function resolveDeclaredChannels({ slackClient, notifyOps }) {
  const unresolved = [];
  for (const agent of loadAgents()) {
    if (agent.status === 'planned' || agent.channel || !agent.channel_name) continue;
    const resolution = await resolveAgentChannel(agent, slackClient);
    if (!resolution.resolved) unresolved.push(`• \`${agent.id}\` — ${resolution.reason}`);
    else console.log(`[bridge-agent] Resolved #${agent.channel_name} -> ${resolution.channelId} for ${agent.id}`);
  }
  if (!unresolved.length) return;
  await notifyOps(
    `:mag: *${unresolved.length} active agent(s) declare a channel that could not be resolved.*\n` +
    unresolved.join('\n') + '\n' +
    'They are not joined, not polled, and their schedules are not registered — three consequences of one ' +
    'declaration, or none. Nothing here creates a channel: create it, then the next restart picks it up. ' +
    'Run `node scripts/agent-surface.js` for the per-agent picture.'
  ).catch(notifyErr => {
    console.error('[bridge-agent] Could not escalate unresolved channels:', notifyErr.message);
  });
}

/** Join the joinable set (the polled set, by the same rule); post a failed join. */
async function joinDeclaredChannels({ slackClient, bridgeChannel, notifyOps }) {
  const joinResult = await slackClient.joinAgentChannels(joinableChannels(loadAgents(), bridgeChannel));
  if (joinResult && joinResult.failed > 0) {
    await notifyOps(
      `:door: *Could not join ${joinResult.failed} of ${joinResult.total} agent channel(s)* at startup.\n` +
      'Anything scheduled to post there reaches nobody until the bot is a member. ' +
      'Check the `channels:join` scope, or invite the bot manually. ' +
      'Run `node scripts/agent-surface.js` for the per-agent picture.'
    ).catch(notifyErr => {
      console.error('[bridge-agent] Could not escalate channel-join failures:', notifyErr.message);
    });
  }
}

/**
 * The boot step: resolve, then poll, schedule and join. A throw is posted; the bridge
 * keeps polling whatever it already had.
 *
 * @param {object} deps - { slack, slackClient, bridgeChannel, bridgeAgent, notifyOps, setChannels }
 */
async function activateDeclaredChannels(deps) {
  try {
    await resolveDeclaredChannels(deps);
    const channels = buildChannelsToPoll(deps);
    deps.setChannels(channels);
    console.log(`  Channels: ${channels.length} (${channels.map(c => c.agentId).join(', ')})`);
    const schedulerResult = startScheduler(deps.slack);
    console.log(`  Scheduler: ${schedulerResult.jobCount} jobs (${schedulerResult.agents.join(', ') || 'none'})`);
    await joinDeclaredChannels(deps);
  } catch (joinErr) {
    console.error('[bridge-agent] Failed to join agent channels on startup:', joinErr.message);
    await deps.notifyOps(
      `:door: *Agent channel join threw at startup* — ${joinErr.message}\n` +
      'The bridge is still polling, but it may not be a member of every agent channel.'
    ).catch(notifyErr => {
      console.error('[bridge-agent] Could not escalate channel-join throw:', notifyErr.message);
    });
  }
}

module.exports = { buildChannelsToPoll, reRegisterAgents, activateDeclaredChannels };
