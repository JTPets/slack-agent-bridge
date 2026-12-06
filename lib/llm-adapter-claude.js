/**
 * lib/llm-adapter-claude.js
 *
 * The Claude adapter: spawns the Claude Code CLI with the prompt on stdin, owns its own
 * deadline and the 80% deadline warning, and turns the exit into a result or a
 * labelled error. tests/llm-runner-prompt-size.test.js and
 * tests/llm-runner-deadline.test.js spawn it for real.
 *
 * Moved unchanged out of lib/llm-runner.js on 2026-10-05 (WORK-TODO #10). lib/llm-runner.js
 * re-exports every name here, so callers are unchanged.
 */

'use strict';

const { spawn } = require('child_process');
const os = require('os');
const {
  DEFAULT_MAX_TURNS, DEFAULT_TIMEOUT, DEFAULT_CLAUDE_BIN,
  DEFAULT_STALL_MS, DEFAULT_LOOP_REPEAT, DEFAULT_LIMITER_MODE,
} = require('./llm-defaults');
const { createStreamWatch } = require('./claude-stream-watch');
const { armDeadline } = require('./claude-deadline');
const { isRateLimitError, RateLimitError, describeClaudeExit, signalFromExitCode, deadlineStopError, isBillingError, BillingError,
  tagFallbackReason } = require('./llm-errors');
const { redact } = require('./redact-secrets');
// At load, not in the close handler: a late close after jest teardown failed the require (2026-12-06).
const { recordRunStats } = require('./run-stats-store');
const { resolveClaudeTools, claudeToolArgs, claudeModelArgs, runDeadline } = require('./agent-tools');

/**
 * The agent record whose permissions govern this run: `options.agentRecord` when the
 * caller already holds it, else the registry's record for `options.agentId`. A failed
 * lookup is null, which lib/agent-tools.js turns into no tools.
 */
function resolveToolAgent(options) {
  if (options.agentRecord && typeof options.agentRecord === 'object') return options.agentRecord;
  if (!options.agentId) return null;
  try {
    // Lazy: the registry reads agent definitions from disk; the adapter must load without it.
    return require('./agent-registry').getAgent(options.agentId);
  } catch (err) {
    console.error(`[llm-runner] Could not read agent "${options.agentId}" for tool permissions: ${err.message} (running with no tools)`);
    return null;
  }
}

// A failed exit's stdout this short is the CLI's own message, not task output.
const MAX_FAILURE_STDOUT_SCAN = 500;

// LOGIC CHANGE 2026-10-04 (WORK-TODO #7): when, as a fraction of the timeout, a running
// Claude task triggers its caller's deadline warning.
const WARN_AT_FRACTION = 0.8;

/**
 * Claude adapter - spawns Claude Code CLI with -p flag.
 * Contains all spawn logic previously in bridge-agent.js runClaudeCode function.
 *
 * @param {string} prompt - The prompt to send
 * @param {Object} options - Options for execution
 * @returns {Promise<{ output: string, hitMaxTurns: boolean }>}
 */
function runClaudeAdapter(prompt, options = {}) {
  return new Promise((resolve, reject) => {
    const maxTurns = options.maxTurns || DEFAULT_MAX_TURNS;
    const toolAgent = resolveToolAgent(options); // LOGIC CHANGE 2026-11-25 (#85): no-tools deadline cap
    const deadline = runDeadline(options.timeout || DEFAULT_TIMEOUT, toolAgent);
    const timeout = deadline.timeout;
    const cwd = options.cwd || process.cwd();
    const claudeBin = options.claudeBin || DEFAULT_CLAUDE_BIN;

    // LOGIC CHANGE 2026-09-20: The prompt is written to the child's STDIN instead
    // of being passed as the `-p` argv entry. Linux caps a SINGLE argv entry at
    // MAX_ARG_STRLEN (32 * PAGE_SIZE = 131072 bytes) independently of the much
    // larger total argv/environ limit, so a long prompt failed at execve with
    // `spawn E2BIG` before any work was attempted. Measured on this platform: the
    // largest prompt that could exec was 131071 bytes. That ceiling was already
    // being reached in normal use - buildPrompt() embeds the cloned repo's
    // CLAUDE.md verbatim, and this repo's CLAUDE.md is ~127 KB on its own, so an
    // ordinary dispatch sat within ~2.5 KB of a hard exec failure.
    //
    // `claude --print` reads its prompt from stdin when no positional prompt is
    // given (`--input-format text` is the default, and is documented as applying
    // to --print). Stdin was previously 'ignore'; it is now 'pipe'. Stdin is used
    // rather than a temp file deliberately: a prompt can carry sensitive context,
    // and a pipe has no on-disk lifetime, no file mode to get wrong, and no
    // cleanup path that can be missed on a failure branch.
    //
    // LOGIC CHANGE 2026-10-10 (WORK-TODO #59): `stream-json` instead of `text`, so the
    // run can be watched while it happens (lib/claude-stream-watch.js stops a stalled or
    // looping run). The CLI requires --verbose with stream-json under -p. Plain-text
    // output is still accepted, so an older CLI or a stub behaves as before.
    const args = [
      '-p',
      '--output-format', 'stream-json',
      '--verbose',
      '--max-turns', String(maxTurns),
    ];

    // LOGIC CHANGE 2026-11-07: per-agent tool permissions. `--dangerously-skip-permissions`
    // used to be on every run; it is now only on a run whose agent declares `claude-code`.
    // Every other run is `--restricted` with exactly the tools its definition grants
    // (lib/agent-tools.js). No id, or an unreadable definition, is no tools at all:
    // default-deny, never default-allow.
    const toolArgs = [...claudeModelArgs(options.model), ...claudeToolArgs(toolAgent)]; // model: #85
    args.push(...toolArgs);

    const promptText = typeof prompt === 'string' ? prompt : String(prompt ?? '');

    console.log(
      `[llm-runner] Spawning Claude in ${cwd} ` +
      `(${options.model ? `model=${options.model}, ` : ''}max-turns=${maxTurns}, prompt=${Buffer.byteLength(promptText)} bytes via stdin, ` +
      `tools: ${resolveClaudeTools(toolAgent).reason}${deadline.capped ? `, deadline capped at ${timeout}ms` : ''})`
    );

    // LOGIC CHANGE 2026-10-04 (WORK-TODO #58): the deadline is owned here, not by spawn's
    // `timeout` option. Node arms that option's kill-timer at spawn and clears it only on
    // 'exit'; a spawn that fails emits 'error' and never 'exit', so a wrong CLAUDE_BIN
    // (ENOENT) left a referenced timer holding the event loop for the full timeout, ten
    // minutes at the default. Same kill (SIGTERM; since 2026-12-06, #90, reported as a
    // failed deadline stop), but the timers are unref'd and cleared on 'close' AND 'error'.
    //
    // LOGIC CHANGE 2026-10-04 (WORK-TODO #7): the kill used to arrive with no warning.
    // `options.onDeadlineWarning`, when given, is called once at WARN_AT_FRACTION of the
    // timeout with { elapsedMs, remainingMs, timeoutMs }, so the caller can say so in
    // Slack before the task is killed. The kill itself is unchanged. A throwing callback
    // is logged and cannot affect the task.
    const timers = [];
    const clearTimers = () => { while (timers.length) clearTimeout(timers.pop()); };
    const arm = (ms, fn) => { const t = setTimeout(fn, ms); if (t.unref) t.unref(); timers.push(t); };

    let child;
    try {
      child = spawn(claudeBin, args, {
        cwd,
        env: { ...process.env, HOME: os.homedir() },
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch (err) {
      // LOGIC CHANGE 2026-09-20: spawn() can throw SYNCHRONOUSLY (E2BIG did, which
      // is why the observed failure never reached the 'error' handler below).
      // Normalise it to the same rejection shape as the async failure instead of
      // letting a raw throw escape with a different message.
      reject(new Error(`Spawn failed: ${err.message}`));
      return;
    }

    // LOGIC CHANGE 2026-10-10 (WORK-TODO #59): watch the run for a stall or a loop. The
    // owner's rule is report first: in `report` mode (the default) an alert goes to the
    // caller's onRunAlert and the run continues; only `enforce` stops it. The turn cap
    // stays the brake until real runs have set these thresholds.
    let stopReason = null;
    const enforce = (options.limiterMode ?? DEFAULT_LIMITER_MODE) === 'enforce';
    const watch = createStreamWatch({
      stallMs: options.stallMs ?? DEFAULT_STALL_MS,
      loopRepeat: options.loopRepeat ?? DEFAULT_LOOP_REPEAT,
      onAlert: (reason, detail) => {
        console.error(`[llm-runner] Run ${enforce ? 'stopped' : 'alert'} (${reason}): ${detail}`);
        if (typeof options.onRunAlert === 'function') {
          Promise.resolve()
            .then(() => options.onRunAlert({ reason, detail, enforced: enforce }))
            .catch((err) => console.error(`[llm-runner] Run alert callback failed: ${err.message}`));
        }
        if (enforce && !stopReason) {
          stopReason = { reason, detail };
          child.kill('SIGTERM');
        }
      },
    });

    // LOGIC CHANGE 2026-12-06 (WORK-TODO #90): armed by lib/claude-deadline.js, which records the kill.
    const deadlineTimer = armDeadline({ arm, child, timeout, warnFraction: WARN_AT_FRACTION, onDeadlineWarning: options.onDeadlineWarning });

    // LOGIC CHANGE 2026-09-20: Deliver the prompt over stdin. A child that exits
    // before draining the pipe makes this write fail with EPIPE/ERR_STREAM_*; that
    // is not itself the task's failure - the close handler below reports the real
    // exit cause - so it is logged and swallowed rather than thrown, which would
    // otherwise surface as an unhandled 'error' on the stream and crash the bridge.
    child.stdin.on('error', (err) => {
      console.error(`[llm-runner] Failed writing prompt to Claude stdin: ${err.message}`);
    });
    child.stdin.end(promptText);

    let stderr = '';

    child.stdout.on('data', (chunk) => {
      watch.feed(chunk.toString());
    });

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      watch.touch();
    });

    // LOGIC CHANGE 2026-09-13: Take the `signal` arg Node passes to close. A
    // signal kill reports code=null + signal set; without capturing signal that
    // information was lost and the interrupted path threw stderr away entirely.
    child.on('close', (code, signal) => {
      clearTimers();
      // LOGIC CHANGE 2026-03-26: hitMaxTurns lets callers handle a partial completion.
      // Since 2026-10-10 it also comes from the stream's result event (lib/claude-stream-watch.js).
      const { output, hitMaxTurns, message, stats } = watch.finish();
      const trimmedErr = stderr.trim();
      // The data the limiter's thresholds are set from (2026-10-10); since 2026-11-25 also kept per run (#86, `ASK: runs`).
      recordRunStats({ agent_id: options.agentId || null, exit: code, signal: signal || null, ...stats });

      if (stopReason) {
        const err = new Error(`Stopped by the run limiter (${stopReason.reason}): ${stopReason.detail}`);
        err.stopReason = stopReason.reason;
        err.stderr = trimmedErr;
        err.partialOutput = output;
        reject(err);
        return;
      }

      // LOGIC CHANGE 2026-12-06 (WORK-TODO #90): a deadline kill is a failed deadline stop,
      // whatever exit the child gives (the CLI exits 143, a plain child dies by signal).
      if (deadlineTimer.hit() && code !== 0) {
        reject(deadlineStopError({ timeout, capped: deadline.capped, code, signal, stderr, message, output }));
        return;
      }

      // LOGIC CHANGE 2026-03-27: Exit code null means the process was killed
      // (e.g., container restart, SIGTERM). Treat as interrupted, not failed.
      // LOGIC CHANGE 2026-09-13: Carry the signal and any stderr through instead
      // of discarding them, and log what stderr the process managed to emit
      // before dying so an interruption with a real cause is not silent.
      if (code === null) {
        if (trimmedErr) {
          console.error(
            `[llm-runner] Claude killed by ${signal || 'unknown signal'}; stderr before exit:\n` +
            trimmedErr.slice(0, 2000)
          );
        } else {
          console.error(`[llm-runner] Claude killed by ${signal || 'unknown signal'} (no stderr output)`);
        }
        resolve({
          output: output || '',
          hitMaxTurns: false,
          interrupted: true,
          signal: signal || null,
          stderr: trimmedErr,
        });
        return;
      }

      // LOGIC CHANGE 2026-04-01: Check for rate limit errors in stderr to enable
      // Claude → Gemini fallback. This detection only throws RateLimitError,
      // it does NOT pause the entire bot (that behavior was disabled in 2026-03-27).
      // LOGIC CHANGE 2026-10-10: the CLI prints its usage-limit message on STDOUT, not
      // stderr, so this check never saw it and a rate-limited claude call failed the
      // task instead of falling back. A short stdout is checked too; a long one is task
      // output that may merely mention rate limits, so it is not.
      const shortStdout = message.length <= MAX_FAILURE_STDOUT_SCAN ? message : '';
      // LOGIC CHANGE 2026-11-07 (WORK-TODO #79): billing ("Credit balance is too low") is
      // checked first and labelled billing, never rate limit. Same scope as below.
      if (code !== 0 && (isBillingError(stderr) || isBillingError(shortStdout))) {
        const cause = trimmedErr || shortStdout;
        reject(tagFallbackReason(new BillingError(`Claude billing failure: the account's credits are exhausted (NOT a rate limit; waiting will not clear it): ${redact(cause.slice(0, 500))}`), 'billing'));
        return;
      }

      if (code !== 0 && (isRateLimitError(stderr) || isRateLimitError(shortStdout))) {
        const cause = trimmedErr || shortStdout;
        reject(new RateLimitError(`Claude rate limit detected: ${redact(cause.slice(0, 500))}`));
        return;
      }

      if (code === 0) {
        resolve({ output, hitMaxTurns });
      } else {
        // LOGIC CHANGE 2026-09-13: Surface the real cause. describeClaudeExit keeps
        // the "Exit code N" prefix callers/tests match on, decodes a 128+N code
        // (e.g. 143 -> SIGTERM) and states explicitly when there was no stderr,
        // so a failed task no longer reports a bare, undiagnosable number.
        // LOGIC CHANGE 2026-10-10: the CLI's own message is passed too - it prints its
        // failure on stdout and leaves stderr empty (see describeClaudeExit). Under
        // stream-json that is the result event's text, not the raw event lines.
        const err = new Error(describeClaudeExit(code, signal, stderr, message));
        err.exitCode = code;
        err.signal = signal || signalFromExitCode(code) || null;
        err.stderr = trimmedErr;
        err.stdout = message;
        reject(err);
      }
    });

    child.on('error', (err) => {
      clearTimers();
      watch.dispose();
      reject(new Error(`Spawn failed: ${err.message}`));
    });
  });
}

module.exports = {
  WARN_AT_FRACTION,
  runClaudeAdapter,
  resolveToolAgent,
};
