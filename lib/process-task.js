'use strict';

/**
 * processTask: one TASK:, from "may it start" to "clean up". The HUB over the task
 * spokes (WORK-TODO #10, B36, 2026-11-25):
 *   lib/task-thread.js        the task's one thread in #sqtools-ops (#16)
 *   lib/task-state-gate.js    the lock and the queue row, in and out (middleware)
 *   lib/task-split.js         a complex task split into approval-queue subtasks (#94)
 *   lib/task-workspace.js     the temp dir or scratch clone, made and removed
 *   lib/task-prompt.js        the prompt
 *   lib/task-llm-run.js       the model run, with the one max-turns retry
 *   lib/task-outcome.js       the result delivered, THEN the terminal queue row
 *   lib/task-followups.js     Phase-3 detail, bulletin, ACTION REQUIRED, history
 *   lib/task-memory-record.js the history entry and the agent's working memory
 *
 * LOGIC CHANGE 2026-12-06 (WORK-TODO #10): the hub moved unchanged out of bridge-agent.js,
 * which now builds it once with what it needs from the process (createProcessTask). The
 * history of each rule moved with it:
 *
 * - 2026-09-15 (WORK-TODO #38): a task executes as the agent it was addressed to: the
 *   SAME `handlingAgent || bridge agent` fallback processConversation uses. The agent
 *   decides its own IDENTITY (persona, provider, model, metrics id, bulletin voice,
 *   working memory), never the orchestrator's bookkeeping (queue, lock, ops channel, the
 *   owner's action inbox, the global task history).
 * - 2026-09-13: the per-agent LLM_PROVIDER_<AGENTID> wins (survives a pull).
 * - 2026-09-14: a field parseTask rejected stops the task before any work.
 * - 2026-11-08 (WORK-TODO #72): a start refused by the lock or the queue is a failure
 *   posted with the reason; a human overrules it with `ASK: lock clear`.
 * - 2026-12-06: a usage or rate limit pauses the queue (deps.onRateLimit) and the task
 *   runs again when the pause ends.
 * - 2026-12-08 (WORK-TODO #16): one thread per task in #sqtools-ops. Every post a spoke
 *   makes through deps.postToOps is a reply in it, the result card included, and the
 *   parent is edited at the end to say how the task ended.
 * - The lock is released LAST, after every terminal write.
 */

const { parseTask } = require('./task-parser');
const { resolveLlmProvider } = require('./config');
const { createHeartbeat } = require('./heartbeat');
const { messageLink } = require('./slack-web');
const { describeStartRefusal } = require('./task-start-check');
const { beginTask, releaseTaskLock } = require('./task-state-gate');
const { prepareWorkspace, cleanupWorkspace } = require('./task-workspace');
const { splitIntoSubtasks } = require('./task-split');
const { buildTaskPrompt } = require('./task-prompt');
const { runTaskLlm } = require('./task-llm-run');
const {
  deliverInterrupted, deliverCompleted, deliverFailure, reportAlreadyDone,
} = require('./task-outcome');
const { afterCompletion } = require('./task-followups');
const taskMemory = require('./task-memory-record');
const { isUsageLimitFailure, stoppedTask } = require('./rate-limit-pause');
const { openTaskThread } = require('./task-thread');

/**
 * @param {object} p
 * @param {object} p.bridgeAgent - the bridge's own record (the fallback agent)
 * @param {string} p.bridgeChannel
 * @param {string} p.lockFile
 * @param {Function} p.taskDeps - () => what the spokes need from the process, built per task
 * @returns {Function} processTask(msg, sourceChannel, queueId, handlingAgent)
 */
function createProcessTask({ bridgeAgent: agentConfig, bridgeChannel: BRIDGE_CHANNEL, lockFile: TASK_LOCK_FILE, taskDeps }) {
  return async function processTask(msg, sourceChannel = BRIDGE_CHANNEL, queueId = null, handlingAgent = null) {
    const currentAgent = handlingAgent || agentConfig;
    const currentAgentId = currentAgent?.id || 'bridge';
    const task = parseTask(msg.text);
    const base = taskDeps();
    const run = {
      msg, sourceChannel, queueId, task, currentAgent, currentAgentId,
      startTime: Date.now(),
      sourceLink: `<${messageLink(msg.ts, sourceChannel)}|source>`,
      taskDir: null, scratchCwd: null, taskBaseSha: null, taskSuccess: false,
      // The repo's own test script, set by lib/task-prompt.js from Phase 1; null lets
      // validateOutput use its own default (lib/code-review-pipeline.js).
      taskTestScript: null,
      // Progress reactions on the source message (2026-03-27).
      heartbeat: createHeartbeat(base.slack, sourceChannel, msg.ts),
      llmProvider: resolveLlmProvider(currentAgent, currentAgentId),
      memoryTaskId: null,
    };

    // 0. The task's one thread in #sqtools-ops (WORK-TODO #16); every post below replies in it.
    run.thread = await openTaskThread({ slack: base.slack, channel: base.opsChannel, run, fallback: base.postToOps });
    const deps = { ...base, postToOps: run.thread.reply };

    // 1. May it start? Lock and queue row (WORK-TODO #72: refuse, a human overrules).
    const { startRefusal, lockOwned } = await beginTask({
      msg, task, queueId, lockFile: TASK_LOCK_FILE, postToOps: deps.postToOps,
    });
    run.memoryTaskId = taskMemory.startRecord(task);

    try {
      if (task.errors && task.errors.length > 0) {
        throw new Error(`Task message rejected: ${task.errors.join('; ')}`);
      }
      if (startRefusal) throw new Error(describeStartRefusal(startRefusal));
      await run.heartbeat.start();

      // LOGIC CHANGE 2026-12-06 (WORK-TODO #94, owner: "it should be wired in"): a complex
      // task a person typed becomes subtasks in the approval queue instead of one run.
      if (await splitIntoSubtasks(run, deps)) return;

      // 2. Where it runs, 3. what it is told.
      const cwd = await prepareWorkspace(run, deps);
      const built = await buildTaskPrompt(run);
      if (built.alreadyDone) {
        await reportAlreadyDone(run, built.alreadyDone, deps);
        return;
      }

      // 4. The run.
      const llm = await runTaskLlm(run, built.prompt, cwd, deps);
      if (llm.result.interrupted) {
        await deliverInterrupted(run, llm, deps);
        return;
      }

      // 5. Verify and deliver, then the follow-ups.
      const done = await deliverCompleted(run, llm, deps);
      await afterCompletion(run, llm, done, deps);
    } catch (err) {
      await deliverFailure(run, err, deps);
      // LOGIC CHANGE 2026-12-06 (owner: "wire it in"): a usage or rate limit pauses the
      // queue and keeps this task to run again when the pause ends (lib/rate-limit-pause.js).
      // After the failure is delivered, so the row and the card are written first.
      if (isUsageLimitFailure(err) && deps.onRateLimit) {
        try {
          await deps.onRateLimit(stoppedTask(msg, sourceChannel, currentAgentId, handlingAgent));
        } catch (pauseErr) {
          console.error('[bridge-agent] Rate-limit pause failed to start:', pauseErr.message);
          await deps.postToOps(`:x: A task hit the Claude rate limit but the pause failed to start: ${pauseErr.message}`);
        }
      }
    } finally {
      // 6. Clean up. The lock is released LAST, after every terminal write above.
      try {
        await run.heartbeat.stop(run.taskSuccess);
      } catch (heartbeatErr) {
        console.error('[bridge-agent] Heartbeat cleanup failed:', heartbeatErr.message);
      }
      await cleanupWorkspace(run, deps);
      await run.thread.finish(run.outcome);
      taskMemory.clearWorkingMemory(currentAgentId);
      releaseTaskLock({ lockOwned, lockFile: TASK_LOCK_FILE });
    }
  };
}

module.exports = { createProcessTask };
