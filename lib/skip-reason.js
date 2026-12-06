'use strict';

/**
 * Why a polled message was not acted on, for the poll loop's skip log line.
 *
 * LOGIC CHANGE 2026-12-06 (WORK-TODO #10): moved unchanged out of bridge-agent.js
 * (describeSkipReason); the processed-tasks check and the natural-conversation switch
 * are passed in. History: 2026-09-13, a message with no TASK:/ASK: prefix while
 * NATURAL_CONVERSATION_MODE was unset fell through every branch and logged nothing,
 * which from outside looks like the bot being down. Returns a short reason; never the
 * message body (log lines can carry customer detail and untrusted email content).
 */

const { isTaskMessage, isConversationMessage, alreadyProcessed } = require('./task-parser');

/**
 * @param {{ ts: string, text?: string, subtype?: string }} msg
 * @param {object} opts
 * @param {boolean} opts.naturalMode - NATURAL_CONVERSATION_MODE
 * @param {Function} opts.isTaskProcessed - (ts) => boolean
 * @returns {string}
 */
function describeSkipReason(msg, { naturalMode, isTaskProcessed }) {
  if (msg.subtype) return `message subtype "${msg.subtype}" is not actionable`;
  if (!msg.text || !msg.text.trim()) return 'message has no text';

  const isTask = isTaskMessage(msg);
  const isAsk = isConversationMessage(msg);

  if (isTask || isAsk) {
    const kind = isTask ? 'TASK:' : 'ASK:';
    if (alreadyProcessed(msg)) return `${kind} message already carries a done/failed reaction`;
    if (isTaskProcessed(msg.ts)) return `${kind} message already recorded in processed-tasks.json`;
    return `${kind} message matched no handler`;
  }

  if (!naturalMode) return 'no TASK:/ASK: prefix and NATURAL_CONVERSATION_MODE is off';
  if (alreadyProcessed(msg)) return 'unprefixed message already carries a done/failed reaction';
  if (isTaskProcessed(msg.ts)) return 'unprefixed message already recorded in processed-tasks.json';
  return 'unprefixed message rejected by isNaturalConversationMessage';
}

module.exports = { describeSkipReason };
