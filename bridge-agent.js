#!/usr/bin/env node
// LOGIC CHANGE 2026-03-27: Load .env file on startup so a restarted process retains
// its env vars. LOGIC CHANGE 2026-09-14: was "so PM2 restarts retain env vars" - the
// reason is unchanged, the supervisor named was not this one. The `jt-agent` container
// has no pm2; it restarts via the container runtime's `restart: unless-stopped`.
require('dotenv').config();

/**
 * bridge-agent.js v2: polls the agent channels for TASK:/ASK: messages, runs each
 * through the Claude CLI (a TASK: against a fresh scratch clone of its REPO:), and
 * posts results to #sqtools-ops. Run with `node bridge-agent.js`; in the deployment it
 * is the `jt-agent` container's command and a restart is `docker compose restart bridge`
 * (`up -d --force-recreate` for an .env change). The task message format and every
 * environment variable are documented in CLAUDE.md.
 */

// LOGIC CHANGE 2026-12-06 (WORK-TODO #10): this file is the COMPOSITION ROOT and nothing
// else. It reads the config, builds the clients, builds each part once with what it
// needs, and starts them in order. The work is in the parts, each with its own header
// and the history of its rules:
//   lib/process-task.js        a TASK:, the hub over the lib/task-*.js spokes
//   lib/conversation.js        an ASK:, the hub over conversation-commands/-builtins/-answer
//   lib/poll-sweep.js          one pass over the polled channels (lib/poll-task-intake.js
//                              queues and runs a TASK:, lib/bot-task-check.js #81,
//                              lib/skip-reason.js)
//   lib/poll-loop.js           poll() and pollNow(): one sweep at a time
//   lib/dispatch-drain.js      DRAIN-ONE at the poll loop
//   lib/rate-limit-pause.js    the task path's rate-limit pause
//   lib/status-response.js     the `what's queued` reply
//   lib/channel-startup.js     the poll set; resolve, poll, schedule and join at boot
//   lib/startup-recovery.js    memory, the task queue and an orphaned lock at boot
//   lib/background-watches.js  main-watch, the HIGH digest, backups, the Claude CLI check
//   lib/socket-routing.js      what each Socket Mode envelope reaches
//   lib/graceful-shutdown.js   SIGTERM/SIGINT
// Before this the file was 1,934 lines holding all of them, and every one of its
// source-reading guards now reads the part that holds its rule.

const fs = require('fs');
const path = require('path');

// Every Slack client is built by lib/slack-web.js, which redacts secrets out of every
// chat.* post (WORK-TODO #30). There is no shell API anywhere in this file
// (tests/no-shell-execution.test.js).
const { createWebClient, postText, messageLink } = require('./lib/slack-web');
const memory = require('./memory/memory-manager');
const { DEFAULT_TURNS, MIN_TURNS, TURNS_CEILING } = require('./lib/task-parser');
const { config, validate, isUserAuthorized } = require('./lib/config');
const { getAgent, loadAgents, getActiveAgents, registryExists } = require('./lib/agent-registry');
const { validateGeminiOnStartup, validateOllamaOnStartup } = require('./lib/llm-runner');
const { createSlackClient } = require('./lib/slack-client');
const notifyOwner = require('./lib/notify-owner');
const { stopScheduler } = require('./lib/agent-scheduler');
const taskQueue = require('./lib/task-queue');
const taskLock = require('./lib/task-lock');
const updateDrain = require('./lib/update-drain');
const bridgeState = require('./lib/bridge-state');
const repoHistory = require('./lib/repo-history');
const botTaskLedger = require('./lib/bot-task-ledger');
const { resolveMergeStates } = require('./lib/merge-state');
const { truncate } = require('./lib/text-truncate');
const { createRateLimitPause } = require('./lib/rate-limit-pause');
const { createDispatchDrain } = require('./lib/dispatch-drain');
const { formatStatusResponse } = require('./lib/status-response');
const { createProcessTask } = require('./lib/process-task');
const { createProcessConversation } = require('./lib/conversation');
const { createRunState, createTaskIntake } = require('./lib/poll-task-intake');
const { createBotTaskCheck } = require('./lib/bot-task-check');
const { createPollSweep } = require('./lib/poll-sweep');
const { createPollLoop } = require('./lib/poll-loop');
const { createPollWake } = require('./lib/poll-wake');
const { buildChannelsToPoll, reRegisterAgents, activateDeclaredChannels } = require('./lib/channel-startup');
const { runStartupMemoryMaintenance, recoverTaskQueue, clearOrphanedTaskLock } = require('./lib/startup-recovery');
const { startBackgroundWatches } = require('./lib/background-watches');
const { createSelfDeploy } = require('./lib/self-deploy');
const { startSocketMode } = require('./lib/slack-socket');
const { buildSocketHandlers } = require('./lib/socket-routing');
const { createGracefulShutdown } = require('./lib/graceful-shutdown');

// ---- Config and clients ----

validate(config);

// The bridge's own record from the registry; the fallback agent for a task or an
// answer in a channel no other agent owns.
let agentConfig = null;
if (registryExists()) {
  agentConfig = getAgent('bridge');
  if (agentConfig) console.log('[bridge-agent] Loaded config from agent registry');
}

const {
  SLACK_BOT_TOKEN, BRIDGE_CHANNEL, OPS_CHANNEL, POLL_INTERVAL, TASK_TIMEOUT, CLAUDE_BIN,
  WORK_DIR, EMOJI_DONE, ALLOWED_USER_IDS, BOT_USER_ID,
} = config;

const slack = createWebClient(SLACK_BOT_TOKEN);
const slackClient = createSlackClient(SLACK_BOT_TOKEN);
notifyOwner.init({ slack, ownerId: ALLOWED_USER_IDS[0], opsChannelId: OPS_CHANNEL });

if (!fs.existsSync(WORK_DIR)) fs.mkdirSync(WORK_DIR, { recursive: true });

// Poll cursors and task dedup (lib/bridge-state.js, seam B).
bridgeState.init({ bridgeChannel: BRIDGE_CHANNEL });
const { markTaskProcessed, isTaskProcessed, cleanupProcessedTasks } = bridgeState;

// Returns whether the post landed; never throws (lib/slack-web.js postText).
async function postToOps(text) {
  return postText(slack, OPS_CHANNEL, text, 'bridge-agent');
}

async function react(channel, timestamp, emoji) {
  try {
    await slack.reactions.add({ channel, timestamp, name: emoji });
  } catch (err) {
    if (err.data?.error !== 'already_reacted') {
      console.error(`[bridge-agent] react(${emoji}) failed:`, err.message);
    }
  }
}

/** Agent ids, or none when the registry cannot be read (a verb argument check, not a gate). */
function knownAgentIds() {
  try {
    return loadAgents().map(a => a.id);
  } catch (err) {
    return [];
  }
}

// ---- The parts ----

const TASK_LOCK_FILE = taskLock.DEFAULT_LOCK_FILE;
const runState = createRunState();
const pause = createRateLimitPause({ notifyOwner, initialPauseMs: config.RATE_LIMIT_PAUSE_MS || 1800000 });
const dispatchDrain = createDispatchDrain({ slack, updateDrain, postToOps, markTaskProcessed });

// The poll set: built at boot, rebuilt after channel resolution and after an activation.
let channelsToPoll = [];
const setChannels = (channels) => { channelsToPoll = channels; };
const onActivationChanged = () =>
  reRegisterAgents({ slack, bridgeChannel: BRIDGE_CHANNEL, bridgeAgent: agentConfig, setChannels });

const statusResponse = (mergeStates) => formatStatusResponse({
  queue: taskQueue.getQueue(),
  pause,
  loadHistory: () => memory.loadMemory(path.join(__dirname, 'memory', 'history.json')),
  mergeStates,
});

/** What the task spokes need from this process, built per task. */
function taskDeps() {
  return {
    slack, postToOps, opsChannel: OPS_CHANNEL, react, truncate, clearRateLimitState: pause.clear, onRateLimit: pause.handle,
    workDir: WORK_DIR, ownerId: ALLOWED_USER_IDS[0], taskTimeout: TASK_TIMEOUT, botUserId: BOT_USER_ID, claudeBin: CLAUDE_BIN, emojiDone: EMOJI_DONE,
  };
}
const processTask = createProcessTask({
  bridgeAgent: agentConfig, bridgeChannel: BRIDGE_CHANNEL, lockFile: TASK_LOCK_FILE, taskDeps,
});

const processConversation = createProcessConversation({
  slack, slackClient, bridgeAgent: agentConfig, bridgeChannel: BRIDGE_CHANNEL, opsChannel: OPS_CHANNEL,
  storeTasksChannel: config.STORE_TASKS_CHANNEL, taskTimeout: TASK_TIMEOUT, claudeBin: CLAUDE_BIN,
  postToOps, knownAgentIds, onActivationChanged, botUserId: BOT_USER_ID,
  resolveMergeStates: () => resolveMergeStates(taskQueue.getQueue().getRecentCompleted(5), { workDir: WORK_DIR }),
  formatStatusResponse: statusResponse,
});

const pollSweep = createPollSweep({
  slack,
  channels: () => channelsToPoll,
  state: bridgeState,
  isUserAuthorized,
  botUserId: BOT_USER_ID,
  naturalMode: config.NATURAL_CONVERSATION_MODE,
  runState,
  pause,
  intakeTask: createTaskIntake({ taskQueue, dispatchDrain, markTaskProcessed, processTask, runState }),
  isBridgePostedTask: createBotTaskCheck({
    botTaskLedger, postToOps, isTaskProcessed, markTaskProcessed, msgLink: messageLink,
  }),
  processConversation,
  refuseAskForPendingUpdate: dispatchDrain.refuseAskForPendingUpdate,
});
const { poll, pollNow, inFlight: pollInFlight } = createPollLoop({ sweep: pollSweep });

// A Socket Mode `message` event in a polled channel starts one poll ~1.5 s later
// (WORK-TODO #4). A wake-up only; poll() still reads the message.
const pollWake = createPollWake({ trigger: pollNow, watchedChannels: () => channelsToPoll });

// ---- Startup ----

console.log('[bridge-agent] Starting v2');
// The rate-limit pause is in memory only, so every restart clears it.
console.log('[bridge-agent] Startup: rate limit state is in-memory only, cleared on every restart');

channelsToPoll = buildChannelsToPoll({ bridgeChannel: BRIDGE_CHANNEL, bridgeAgent: agentConfig });

console.log(`  Config:   ${agentConfig ? 'agent registry' : 'env vars'}`);
console.log(`  Claude:   ${CLAUDE_BIN}`);
console.log(`  Bridge:   #claude-bridge (${BRIDGE_CHANNEL})`);
console.log(`  Ops:      #sqtools-ops (${OPS_CHANNEL})`);
console.log(`  GitHub:   ${config.GITHUB_ORG || "jtpets"}`);
console.log(`  WorkDir:  ${WORK_DIR}`);
console.log(`  Interval: ${POLL_INTERVAL / 1000}s`);
console.log(`  Timeout:  ${TASK_TIMEOUT / 1000}s`);
// WORK-TODO #20: where a task's turn budget actually comes from.
console.log(`  Turns:    ${DEFAULT_TURNS} per task unless TURNS: says otherwise (${MIN_TURNS}-${TURNS_CEILING})`);

// WORK-TODO #17: the commit this process booted on, read ONCE and posted, so "is the
// running bridge on main?" is answered by the running process (and lib/boot-record.js
// keeps it for the jester's digest).
const BOOT_COMMIT = require('./lib/boot-record').recordBootCommit(repoHistory.loadedCommit());
console.log(`  Commit:   ${BOOT_COMMIT.available ? `${BOOT_COMMIT.short}${BOOT_COMMIT.dirty ? ' (tracked files modified)' : ''}` : `unknown (${BOOT_COMMIT.reason})`}`);
postToOps(repoHistory.describeLoadedCommit(BOOT_COMMIT));

// WORK-TODO #17 (owner's choice): merged code deploys itself once the full suite passes
// on it; `busy` is the poll sweep, which holds every TASK: and ASK: while it runs (#71).
const selfDeploy = createSelfDeploy({
  repoDir: __dirname,
  busy: () => (pollInFlight() ? 'a task or an answer is in progress' : null),
  postToOps,
});
selfDeploy.start().then((r) => {
  console.log(`  Deploy:   ${r.started ? 'self-deploy ON (gated by the full suite)' : `self-deploy OFF (${r.reason})`}`);
});

startBackgroundWatches({
  bootCommit: BOOT_COMMIT, repoRoot: repoHistory.REPO_ROOT, postToOps,
  bridgeChannel: BRIDGE_CHANNEL, workDir: WORK_DIR, slack, ownerId: ALLOWED_USER_IDS[0],
});
console.log(`  Allowed:  ${ALLOWED_USER_IDS.join(', ')}`);
console.log(`  Channels: ${channelsToPoll.length} (${channelsToPoll.map(c => c.agentId).join(', ')})`);

runStartupMemoryMaintenance({ repoDir: __dirname });
recoverTaskQueue({ taskQueue, postToOps, msgLink: messageLink });
clearOrphanedTaskLock({ taskLock, lockFile: TASK_LOCK_FILE, postToOps });
cleanupProcessedTasks();

// The Socket Mode handle, so a shutdown can close it. Null while Socket Mode is off (a
// normal state) and while the startup sequence below is still opening it.
let socketMode = null;

(async () => {
  // Resolve, then poll, schedule and join: one declaration, its consequences in order.
  // The scheduler starts here, after resolution (lib/channel-startup.js).
  await activateDeclaredChannels({
    slack, slackClient, bridgeChannel: BRIDGE_CHANNEL, bridgeAgent: agentConfig,
    notifyOps: notifyOwner.notifyOps, setChannels,
  });
  // Provider checks never block boot.
  await validateGeminiOnStartup();
  try {
    await validateOllamaOnStartup({ agents: getActiveAgents() });
  } catch (ollamaErr) {
    console.error('[bridge-agent] Ollama startup check threw unexpectedly:', ollamaErr.message);
  }
  poll();
  setInterval(poll, POLL_INTERVAL);

  // Socket Mode opens LAST and is not awaited: the poll loop is already running, so a
  // connection that is unconfigured, slow or failing cannot delay the one path every
  // task arrives on. startSocketMode() never rejects; the .catch() guards a future edit.
  startSocketMode(buildSocketHandlers({
    slack, isUserAuthorized, postToOps,
    watchedChannels: () => channelsToPoll,
    pollNow, pollWake,
  }))
    .then((handle) => {
      socketMode = handle;
      if (!handle.started) {
        console.log(`[bridge-agent] Socket Mode not started (${handle.reason}). Poll loop unaffected.`);
      }
    })
    .catch((socketErr) => {
      console.error('[bridge-agent] Socket Mode startup threw unexpectedly:', socketErr.message);
    });
})();

const gracefulShutdown = createGracefulShutdown({
  runState, stopScheduler, socketMode: () => socketMode, postToOps,
});
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
