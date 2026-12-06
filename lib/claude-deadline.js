'use strict';

/**
 * lib/claude-deadline.js
 *
 * The Claude adapter's deadline for one run: the kill at `timeout` and the warning at
 * WARN_AT_FRACTION of it, armed on the adapter's own unref'd, cleared-on-close timers.
 *
 * LOGIC CHANGE 2026-12-06 (WORK-TODO #90): moved out of lib/llm-adapter-claude.js, unchanged
 * apart from recording that the kill fired (`hit()`), so the close handler can report a
 * deadline kill as a deadline stop whatever exit code the child gives. The Claude CLI catches
 * SIGTERM and exits 143; a plain child dies by the signal (code null).
 */

/**
 * @param {object} p
 * @param {(ms: number, fn: Function) => void} p.arm - The adapter's timer helper.
 * @param {{ kill: Function }} p.child
 * @param {number} p.timeout
 * @param {number} p.warnFraction
 * @param {Function} [p.onDeadlineWarning] - Called once with { elapsedMs, remainingMs, timeoutMs }.
 * @returns {{ hit: () => boolean }}
 */
function armDeadline({ arm, child, timeout, warnFraction, onDeadlineWarning }) {
  let fired = false;
  arm(timeout, () => {
    fired = true;
    console.error(`[llm-runner] Claude exceeded its ${timeout}ms deadline; sending SIGTERM`);
    child.kill('SIGTERM');
  });
  if (typeof onDeadlineWarning === 'function') {
    const warnAt = Math.floor(timeout * warnFraction);
    arm(warnAt, () => {
      Promise.resolve()
        .then(() => onDeadlineWarning({ elapsedMs: warnAt, remainingMs: timeout - warnAt, timeoutMs: timeout }))
        .catch((err) => console.error(`[llm-runner] Deadline warning callback failed: ${err.message}`));
    });
  }
  return { hit: () => fired };
}

module.exports = { armDeadline };
