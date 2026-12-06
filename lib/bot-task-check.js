'use strict';

/**
 * WORK-TODO #81, the poll loop's half: is this bot-authored TASK message one the bridge
 * posted as a task? (lib/bot-task-ledger.js records the bridge's own task posts.)
 *
 * LOGIC CHANGE 2026-12-06 (WORK-TODO #10): moved unchanged out of bridge-agent.js
 * (isBridgePostedTask). Waits for task posts still being recorded (the poll can read a
 * post before its poster's await has run), then looks the message up. Not posted by the
 * bridge: logged, and when it parses as a well-formed task (so something real was
 * refused) also posted to #sqtools-ops, once per message. An unreadable ledger refuses
 * every bot task and is reported once per process. Never throws.
 */

const { parseTask } = require('./task-parser');

/**
 * @param {object} deps
 * @param {object} deps.botTaskLedger - lib/bot-task-ledger.js
 * @param {Function} deps.postToOps
 * @param {Function} deps.isTaskProcessed
 * @param {Function} deps.markTaskProcessed
 * @param {Function} deps.msgLink - (ts, channelId) => URL
 * @returns {Function} isBridgePostedTask(msg, channelId) => Promise<boolean>
 */
function createBotTaskCheck({ botTaskLedger, postToOps, isTaskProcessed, markTaskProcessed, msgLink }) {
  let botTaskLedgerReported = false;

  return async function isBridgePostedTask(msg, channelId) {
    try {
      await botTaskLedger.settle();
      const found = botTaskLedger.lookup(channelId, msg.ts);
      if (found.posted) return true;
      if (found.error) {
        console.error(`[bridge-agent] Bot task ledger unreadable, refusing bot task ${msg.ts}: ${found.error}`);
        if (!botTaskLedgerReported) {
          botTaskLedgerReported = true;
          await postToOps(
            `:rotating_light: *The bot task ledger cannot be read, so no task the bridge posts will run* ` +
            `(scheduled, approved and /dispatch tasks included): ${found.error}\n` +
            `Fix or remove ${botTaskLedger.DEFAULT_FILE}; a missing file is an empty ledger (WORK-TODO #81).`
          );
        }
        return false;
      }
      console.log(`[bridge-agent] Bot message ${msg.ts} in ${channelId} contains TASK: but the bridge did not post it as a task; not run`);
      const parsed = parseTask(msg.text);
      if (parsed.description && (!parsed.errors || parsed.errors.length === 0)) {
        if (!isTaskProcessed(msg.ts)) {
          markTaskProcessed(msg.ts);
          await postToOps(
            `:shield: *A bot post that carried a task block was not run* (WORK-TODO #81). ` +
            `The bridge did not post it as a task, so it is text the bot relayed (an email, an alert, ` +
            `a task's output). Task line: ${parsed.description || 'none'}. ` +
            `<${msgLink(String(msg.ts), channelId)}|message>`
          );
        }
      }
      return false;
    } catch (err) {
      console.error(`[bridge-agent] Bot task check failed for ${msg.ts}; not run: ${err.message}`);
      return false;
    }
  };
}

module.exports = { createBotTaskCheck };
