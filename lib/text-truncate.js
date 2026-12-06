'use strict';

/**
 * truncate(text, max = 3500): keep both ends of a long text and mark the cut, so a model
 * answer or task output fits one Slack message (and a 500-character memory record).
 *
 * LOGIC CHANGE 2026-12-06 (WORK-TODO #10): moved unchanged out of bridge-agent.js, whose
 * callers (the ASK: answer and the task spokes, through taskDeps) now require it here.
 * It differs from lib/notify-owner-tasks.js truncateMiddle (fixed 3500/1750, no `max`),
 * which cuts a card's text; the two are not merged here because merging would change
 * how many characters either path keeps.
 */
function truncate(text, max = 3500) {
  if (text.length <= max) return text;
  const half = Math.floor(max / 2) - 30;
  return text.slice(0, half) + '\n\n... [truncated] ...\n\n' + text.slice(-half);
}

module.exports = { truncate };
