'use strict';

/**
 * The report-only watches the bridge runs beside the poll loop, each started from its
 * env switch with a first check soon after boot and a steady interval after that.
 *
 * LOGIC CHANGE 2026-12-06 (WORK-TODO #10): moved out of bridge-agent.js's top-level
 * startup code. The four copies of "first check after N ms, then every M ms, unref'd,
 * a tick that throws is logged" are one helper, startPeriodic. Each watch's own module
 * is unchanged; history moved with each:
 *
 * - main-watch (2026-10-04, #66): origin main against the boot commit, posted once per
 *   new main sha; first check a minute after boot; MAIN_WATCH_INTERVAL_MS (0 off).
 * - high-digest (2026-11-09, #37): HIGH owner notices posted as a digest every
 *   HIGH_DIGEST_INTERVAL_MS, the secretary's proposals into the approval queue.
 * - backup-watch (2026-10-04, #42 c): BACKUP_STATUS_FILE read hourly; off, and said so,
 *   until it is set (owner 2026-11-08: not applied).
 * - claude-auth-watch (2026-11-01, #77): one one-turn Claude call 45 s after boot, then
 *   every CLAUDE_AUTH_CHECK_INTERVAL_MS. Never awaited, so it cannot delay boot.
 * - owner-inbox (2026-12-09, #96): every OWNER_INBOX_INTERVAL_MS the approval queue is
 *   synced and waiting items go to the owner as one batch DM (at most one per 4 h, none at
 *   night); the HIGH digest offers its notices to it. Off without an owner id or at 0.
 */

const { createMainWatch, remoteMainSha } = require('./main-watch');
const { createBackupWatch } = require('./backup-watch');
const { createHighDigest, intervalFromEnv: highDigestInterval } = require('./high-digest');
const { createClaudeAuthWatch, probeClaudeAuth } = require('./claude-auth-watch');
const { DEFAULT_CLAUDE_BIN } = require('./llm-defaults');
const { createRunStatsWeekly } = require('./run-stats-weekly');
const { createOwnerInbox, intervalFromEnv: ownerInboxInterval } = require('./owner-inbox');

/**
 * Run `tick` once after `firstMs`, then every `everyMs`. Both timers are unref'd, so a
 * watch never holds the process open; a tick that rejects is logged under `label`.
 *
 * @returns {Function} the tick runner (for tests)
 */
function startPeriodic(label, tick, firstMs, everyMs) {
  const run = () => tick().catch(err => console.error(`[${label}] tick threw:`, err.message));
  setTimeout(run, firstMs).unref();
  setInterval(run, everyMs).unref();
  return run;
}

/**
 * @param {object} deps
 * @param {object} deps.bootCommit - lib/boot-record.js's record
 * @param {string} deps.repoRoot - the checkout origin main is compared for
 * @param {Function} deps.postToOps
 * @param {string} deps.bridgeChannel
 * @param {string} deps.workDir
 * @param {object} [deps.slack] - the bot's Slack client (the owner inbox's DM)
 * @param {string} [deps.ownerId] - who the owner inbox DMs
 */
function startBackgroundWatches({ bootCommit, repoRoot, postToOps, bridgeChannel, workDir, slack, ownerId }) {
  const OWNER_INBOX_INTERVAL_MS = ownerInboxInterval();
  const inbox = OWNER_INBOX_INTERVAL_MS > 0 && slack && ownerId
    ? createOwnerInbox({ slack, ownerId, notify: postToOps }) : null;
  if (inbox) {
    startPeriodic('owner-inbox', () => inbox.tick(), 100000, OWNER_INBOX_INTERVAL_MS);
    console.log(`  Inbox:    owner inbox ON, batch DM to ${ownerId} at most every 4h, none 21:00-07:00 Toronto`);
  } else {
    console.log('  Inbox:    owner inbox OFF (OWNER_INBOX_INTERVAL_MS=0 or no owner id)');
  }

  const MAIN_WATCH_INTERVAL_MS = parseInt(process.env.MAIN_WATCH_INTERVAL_MS || '1800000', 10);
  if (MAIN_WATCH_INTERVAL_MS > 0) {
    const mainWatch = createMainWatch({
      bootCommit,
      readMain: () => remoteMainSha(repoRoot),
      notify: postToOps,
    });
    startPeriodic('main-watch', () => mainWatch.tick(), 60000, MAIN_WATCH_INTERVAL_MS);
  }

  const HIGH_DIGEST_INTERVAL_MS = highDigestInterval();
  if (HIGH_DIGEST_INTERVAL_MS > 0) {
    const highDigest = createHighDigest({ notify: postToOps, bridgeChannelId: bridgeChannel, inbox });
    startPeriodic('high-digest', () => highDigest.tick(), 120000, HIGH_DIGEST_INTERVAL_MS);
  }

  const BACKUP_STATUS_FILE = process.env.BACKUP_STATUS_FILE || '';
  if (BACKUP_STATUS_FILE) {
    const backupWatch = createBackupWatch({
      file: BACKUP_STATUS_FILE,
      maxAgeMs: (parseFloat(process.env.BACKUP_MAX_AGE_HOURS) || 26) * 3600000,
      notify: postToOps,
    });
    startPeriodic('backup-watch', () => backupWatch.tick(), 90000, 3600000);
  } else {
    console.log('  Backups:  NOT watched (BACKUP_STATUS_FILE unset; see scripts/backup-status.sh)');
  }

  const CLAUDE_AUTH_CHECK_INTERVAL_MS = parseInt(process.env.CLAUDE_AUTH_CHECK_INTERVAL_MS || '86400000', 10);
  if (CLAUDE_AUTH_CHECK_INTERVAL_MS > 0) {
    const claudeAuthWatch = createClaudeAuthWatch({
      probe: () => probeClaudeAuth({ claudeBin: DEFAULT_CLAUDE_BIN, cwd: workDir }),
      notify: postToOps,
    });
    startPeriodic('claude-auth', () => claudeAuthWatch.tick(), 45000, CLAUDE_AUTH_CHECK_INTERVAL_MS);
    console.log(`  ClaudeOK: CLI health check 45s after boot, then every ${Math.round(CLAUDE_AUTH_CHECK_INTERVAL_MS / 3600000)}h`);
  } else {
    console.log('  ClaudeOK: CLI health check OFF (CLAUDE_AUTH_CHECK_INTERVAL_MS=0)');
  }

  // LOGIC CHANGE 2026-12-06 (WORK-TODO #86): the weekly estimated-cost line, Monday from
  // 08:00 Toronto, at most once a week (lib/run-stats-weekly.js).
  const RUN_STATS_WEEKLY_CHECK_MS = parseInt(process.env.RUN_STATS_WEEKLY_CHECK_MS || '3600000', 10);
  if (RUN_STATS_WEEKLY_CHECK_MS > 0) {
    const weekly = createRunStatsWeekly({ notify: postToOps });
    startPeriodic('run-stats-weekly', () => weekly.tick(), 150000, RUN_STATS_WEEKLY_CHECK_MS);
  }
}

module.exports = { startBackgroundWatches, startPeriodic };
