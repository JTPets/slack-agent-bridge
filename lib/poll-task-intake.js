'use strict';

/**
 * The poll loop's TASK: intake: refuse it for a pending update, or queue it, mark it
 * processed and run it to the end.
 *
 * LOGIC CHANGE 2026-12-06 (WORK-TODO #10): moved unchanged out of bridge-agent.js
 * pollSweep's TASK: branch, with the run state the shutdown handler reads (`isRunning`,
 * `currentTaskPromise`, `shuttingDown`). History moved with it:
 *
 * - 2026-03-27: the running task's promise is kept so a shutdown can wait for it.
 * - 2026-04-01: a task is enqueued before it runs (persisted, so a self-update can see
 *   in-flight work and defer).
 * - 2026-09-20 DRAIN-ONE: a dispatch is refused, never swallowed, while an update is
 *   pending (lib/dispatch-drain.js), BEFORE the enqueue.
 * - 2026-10-02 (WORK-TODO #23): the message is marked processed BEFORE the task runs.
 *   Both dedup guards used to be written only after completion and neither runs when
 *   the process is killed, so a killed task was re-read and run again, and under
 *   `restart: unless-stopped` a task that kills the bridge became a loop. Now a killed
 *   task is recorded interrupted at the next startup and reported for re-submission.
 *   Guard: tests/task-rerun-guard.test.js.
 * - 2026-09-15 (WORK-TODO #38): the task runs as the channel's agent, the SAME
 *   `channelAgentConfig` the ASK: path gets (null for none: processTask falls back).
 */

const { parseTask } = require('./task-parser');

/** The task path's run state: what a shutdown waits for and what stops new work. */
function createRunState() {
  return { isRunning: false, currentTaskPromise: null, shuttingDown: false };
}

/**
 * Run one task to the end, recording it as the running one.
 *
 * @param {object} runState - from createRunState()
 * @param {Function} start - () => Promise, starts the task
 */
async function runTracked(runState, start) {
  runState.isRunning = true;
  runState.currentTaskPromise = start();
  await runState.currentTaskPromise;
  runState.currentTaskPromise = null;
  runState.isRunning = false;
}

/**
 * @param {object} deps - { taskQueue, dispatchDrain, markTaskProcessed, processTask, runState }
 * @returns {Function} intakeTask(msg, channelInfo) => Promise<void>
 */
function createTaskIntake({ taskQueue, dispatchDrain, markTaskProcessed, processTask, runState }) {
  return async function intakeTask(msg, channelInfo) {
    const { channelId, agentId, agentConfig: channelAgentConfig } = channelInfo;
    console.log(`[bridge-agent] Task found in ${agentId} channel: ${msg.ts}`);
    const taskData = parseTask(msg.text);

    // DRAIN-ONE: refused before the enqueue, so the only task an update waits for is
    // the one already in flight.
    if (await dispatchDrain.refuseTaskForPendingUpdate(msg, channelId, taskData.description)) return;

    const queue = taskQueue.getQueue();
    const queuedTask = queue.enqueue({
      msgTs: msg.ts,
      channelId,
      text: msg.text,
      description: taskData.description || 'Unnamed task',
      repo: taskData.repo,
    });

    // WORK-TODO #23: processed BEFORE it runs, so a killed task is not re-run.
    markTaskProcessed(msg.ts);

    await runTracked(runState, () => processTask(msg, channelId, queuedTask.id, channelAgentConfig));
  };
}

module.exports = { createRunState, runTracked, createTaskIntake };
