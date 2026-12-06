'use strict';

/**
 * The `what's queued` reply: running task, queued tasks, the last five finished.
 *
 * LOGIC CHANGE 2026-12-06 (WORK-TODO #10): moved unchanged out of bridge-agent.js
 * (formatStatusResponse). Its callers pass the queue, the rate-limit pause and the
 * history file instead of reading module-scope state. History moved with it:
 * 2026-03-26 built from memory, rate-limit line on top; 2026-04-01 from the task queue,
 * memory history only when the queue holds no finished rows; 2026-10-04 (#39) each row
 * with the branch and commit it left; 2026-11-08 (#39) with its merge state, resolved by
 * the caller (lib/merge-state.js) because asking the remote is async.
 */

const { formatWork } = require('./task-work');
const { formatMergeState } = require('./merge-state');

function torontoClock(timestamp) {
  return new Date(timestamp).toLocaleTimeString('en-US', {
    hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'America/Toronto',
  });
}

function pauseSection(queueStatus, pause) {
  if (!pause || !pause.isPaused()) return '';
  const waitingCount = queueStatus.pending + (pause.hasFailedTask() ? 1 : 0);
  return `:warning: *Queue paused due to rate limit.*\n` +
    `Resumes at ${pause.resumeTime()}. ${waitingCount} task(s) waiting.\n` +
    `Retry attempt: ${pause.retryCount()}\n\n`;
}

function runningSection(running) {
  if (!running) return `*Currently running:* none\n`;
  const minutesAgo = Math.round((Date.now() - new Date(running.startedAt).getTime()) / 60000);
  return `*Currently running:* ${running.description || 'No description'} (started ${minutesAgo} min ago)\n`;
}

function pendingSection(pending) {
  if (pending.length === 0) return `*Queued:* none\n`;
  let text = `*Queued:* ${pending.length} task(s)\n`;
  for (const task of pending.slice(0, 5)) text += `  • ${task.description || 'No description'}\n`;
  if (pending.length > 5) text += `  ... and ${pending.length - 5} more\n`;
  return text;
}

function queueHistorySection(recentCompleted, mergeStates) {
  let text = `\n*Last 5 completed:*\n`;
  for (const task of recentCompleted) {
    const emoji = task.status === 'completed' ? '✅' : task.status === 'interrupted' ? '⚠️' : '❌';
    text += `• ${torontoClock(task.completedAt || task.enqueuedAt)} ${emoji} ${task.description || 'No description'} (${task.status})${formatWork(task.work)}${formatMergeState(mergeStates.get(task.id))}\n`;
  }
  return text;
}

function memoryHistorySection(history) {
  const last5 = history.slice(-5).reverse();
  if (last5.length === 0) return `\n*Last 5 completed:* none\n`;
  let text = `\n*Last 5 completed:*\n`;
  for (const task of last5) {
    const emoji = task.status === 'completed' ? '✅' : '❌';
    const elapsed = task.outcome?.elapsed ? `${task.outcome.elapsed}s` : 'N/A';
    text += `• ${torontoClock(task.completedAt || task.failedAt || task.created)} ${emoji} ${task.description || 'No description'} (${elapsed})\n`;
  }
  return text;
}

/**
 * @param {object} args
 * @param {object} args.queue - a TaskQueue
 * @param {object} [args.pause] - lib/rate-limit-pause.js instance
 * @param {Function} args.loadHistory - () => memory/history.json entries
 * @param {Map} [args.mergeStates]
 * @returns {string}
 */
function formatStatusResponse({ queue, pause, loadHistory, mergeStates = new Map() }) {
  const queueStatus = queue.getStatus();
  const recentCompleted = queue.getRecentCompleted(5);
  return pauseSection(queueStatus, pause) +
    runningSection(queue.getRunning()) +
    pendingSection(queue.getPending()) +
    (recentCompleted.length > 0
      ? queueHistorySection(recentCompleted, mergeStates)
      : memoryHistorySection(loadHistory()));
}

module.exports = { formatStatusResponse };
