'use strict';

/**
 * What the bridge repairs at startup, before the first poll: memory, the task queue
 * and an orphaned task lock. Each step logs, posts what a person must know, and never
 * blocks the boot.
 *
 * LOGIC CHANGE 2026-12-06 (WORK-TODO #10): moved unchanged out of bridge-agent.js's
 * top-level startup code. History moved with each step:
 *
 * - Memory (2026-03-26): expire, archive and promote tiered memory for every agent, and
 *   migrate the legacy files (bridge only). 2026-03-27: a `running` entry in the
 *   bridge's working.json was interrupted by the restart and is marked so.
 * - Queue (2026-04-01): `running` rows become `interrupted`, old rows are cleaned up.
 *   2026-09-14 (WORK-TODO #22): an interrupted task is POSTED (it used to be one log
 *   line, and the person who submitted it saw "it never answered"); a queue that fails
 *   to load is posted too, because it is how a killed task is ever noticed.
 * - Lock (2026-09-14): a task lock on disk at startup is an orphan (the bridge is its
 *   only writer and is single-instance, and a `finally` does not run when the process
 *   is killed), so it is released and the release posted. lib/task-lock.js's staleness
 *   rule is the backstop for a lock orphaned while the bridge keeps running.
 */

const fs = require('fs');
const path = require('path');

const memory = require('../memory/memory-manager');
const { loadAgents } = require('./agent-registry');

/** Mark the bridge's working-memory entries left `running` as `interrupted`. */
function clearStaleWorkingMemory(repoDir) {
  try {
    const workingPath = path.join(repoDir, 'agents', 'bridge', 'memory', 'working.json');
    if (!fs.existsSync(workingPath)) return;
    const raw = fs.readFileSync(workingPath, 'utf8');
    if (!raw || !raw.trim()) return;
    let working;
    try {
      working = JSON.parse(raw);
    } catch (parseErr) {
      console.warn('[bridge-agent] working.json corrupted, resetting to empty array');
      working = [];
    }
    if (!Array.isArray(working)) return;
    let cleared = 0;
    for (const entry of working) {
      if (entry && entry.content && entry.content.status === 'running') {
        entry.content.status = 'interrupted';
        cleared++;
      }
    }
    if (cleared > 0) {
      fs.writeFileSync(workingPath, JSON.stringify(working, null, 2), 'utf8');
      console.log(`[bridge-agent] Cleared ${cleared} stale running task(s) in working.json`);
    }
  } catch (wErr) {
    console.error('[bridge-agent] Failed to clear stale working memory:', wErr.message);
  }
}

/** Legacy memory files into the tiers (bridge only for now). */
function migrateLegacyMemory() {
  try {
    const migrationResult = memory.migrateAgentMemory('bridge');
    if (migrationResult.alreadyMigrated) {
      console.log('[bridge-agent] Memory already migrated');
    } else if (migrationResult.migratedTasks > 0 || migrationResult.migratedHistory > 0 || migrationResult.migratedContext) {
      console.log(`[bridge-agent] Migrated legacy memory: tasks=${migrationResult.migratedTasks}, history=${migrationResult.migratedHistory}, context=${migrationResult.migratedContext}`);
    }
  } catch (migErr) {
    console.error('[bridge-agent] Memory migration failed:', migErr.message);
  }
}

/** Expire, archive and promote every agent's tiered memory, logging the totals. */
function cleanupAgentMemory(agentIds) {
  const cleanupResult = memory.startupMemoryCleanup(agentIds);
  let totalExpired = 0;
  let totalArchived = 0;
  let totalPromoted = 0;
  for (const [agentId, result] of Object.entries(cleanupResult)) {
    if (result.error) {
      console.error(`[bridge-agent] Cleanup error for ${agentId}:`, result.error);
    } else {
      totalExpired += result.expiredCount || 0;
      totalArchived += result.archivedCount || 0;
      totalPromoted += result.promotedCount || 0;
    }
  }
  if (totalExpired > 0 || totalArchived > 0 || totalPromoted > 0) {
    console.log(`[bridge-agent] Memory cleanup: expired=${totalExpired}, archived=${totalArchived}, promoted=${totalPromoted}`);
  }
}

/** Memory maintenance at startup. Optional work: it never blocks the boot. */
function runStartupMemoryMaintenance({ repoDir }) {
  try {
    const agentIds = loadAgents().map(a => a.id);
    if (agentIds.length === 0) {
      console.log('[bridge-agent] No agents in registry, skipping memory maintenance');
      return;
    }
    clearStaleWorkingMemory(repoDir);
    migrateLegacyMemory();
    cleanupAgentMemory(agentIds);
  } catch (err) {
    console.error('[bridge-agent] Startup memory maintenance failed:', err.message);
  }
}

/**
 * Interrupted rows recorded and posted, old rows cleaned up.
 *
 * @param {object} deps - { taskQueue, postToOps, msgLink }
 */
function recoverTaskQueue({ taskQueue, postToOps, msgLink }) {
  try {
    const queue = taskQueue.getQueue();
    const interruptedCount = queue.recoverInterrupted();
    if (interruptedCount > 0) {
      console.log(`[bridge-agent] Recovered ${interruptedCount} interrupted task(s) from queue`);
      postToOps(
        `:warning: *${interruptedCount} task(s) were interrupted by a restart.*\n` +
        queue.getRecentCompleted(10)
          .filter(t => t.status === 'interrupted')
          .slice(0, 5)
          .map(t => `• ${t.description}${t.repo ? ` (${t.repo})` : ''}${t.msgTs && t.channelId ? ` — <${msgLink(t.msgTs, t.channelId)}|source>` : ''}`)
          .join('\n') +
        '\nThey were not retried. Re-submit any that still matter.'
      ).catch(postErr => {
        console.error('[bridge-agent] Could not post interrupted-task report:', postErr.message);
      });
    }
    const cleanedCount = queue.cleanup();
    if (cleanedCount > 0) {
      console.log(`[bridge-agent] Cleaned up ${cleanedCount} old queue entries`);
    }
    const queueStatus = queue.getStatus();
    if (queueStatus.pending > 0) {
      console.log(`[bridge-agent] Queue has ${queueStatus.pending} pending task(s) from previous session`);
    }
  } catch (queueErr) {
    console.error('[bridge-agent] Task queue startup failed:', queueErr.message);
    postToOps(`:x: *Task queue failed to start:* ${queueErr.message}\nInterrupted-task recovery and queue status are unavailable this session.`)
      .catch(postErr => console.error('[bridge-agent] Could not post queue startup failure:', postErr.message));
  }
}

/**
 * Release a task lock the previous process left behind, and post the verdict.
 *
 * @param {object} deps - { taskLock, lockFile, postToOps }
 */
function clearOrphanedTaskLock({ taskLock, lockFile, postToOps }) {
  try {
    const orphan = taskLock.inspect({ lockFile });
    if (!orphan.held) return;
    const ageMin = Math.round((orphan.ageMs || 0) / 60000);
    const who = orphan.description || orphan.msgTs || 'unknown task';
    const cleared = taskLock.release(lockFile);
    const verdict = cleared.released
      ? `Cleared an orphaned task lock at startup: "${who}" had held \`${lockFile}\` for ${ageMin}m. ` +
        `Its task did not survive the restart, so the lock could not be released by the task itself. ` +
        `Self-update is no longer blocked by it.`
      : `Found an orphaned task lock at \`${lockFile}\` ("${who}", ${ageMin}m) but could NOT remove it ` +
        `(${cleared.error}). Self-update stays blocked until it ages out or is removed by hand.`;
    console.warn(`[bridge-agent] ${verdict}`);
    postToOps(`:unlock: ${verdict}`).catch(postErr => {
      console.error('[bridge-agent] Failed to post orphaned-lock notice:', postErr.message);
    });
  } catch (lockErr) {
    console.error('[bridge-agent] Startup task-lock check failed:', lockErr.message);
  }
}

module.exports = {
  runStartupMemoryMaintenance, recoverTaskQueue, clearOrphanedTaskLock,
  clearStaleWorkingMemory,
};
