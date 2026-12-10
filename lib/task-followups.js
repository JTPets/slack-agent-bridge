'use strict';

/**
 * lib/task-followups.js
 *
 * WORK-TODO #10, B36 (2026-11-25): what happens after a completed task's result card and
 * terminal queue row, moved out of bridge-agent.js processTask. None of it decides
 * whether the task succeeded, and no failure here fails it.
 *
 *   1. the rate-limit pause is cleared (a task just succeeded)
 *   1a. a task with no REPO: its output posted where it was asked for (the source thread)
 *   2. Phase 3 DETAIL the card does not hold: a gate that threw, did not run, or failed,
 *      and the advisory warnings
 *   3. the task_completed bulletin, posted AS the executing agent, and its watchers
 *   4. ACTION REQUIRED lines into the OWNER's inbox
 *   5. the history entry
 */

const notifyOwner = require('./notify-owner');
const { postText } = require('./slack-web');
const bulletinBoard = require('./bulletin-board');
const bulletinWatcher = require('./bulletin-watcher');
const taskMemory = require('./task-memory-record');

/**
 * LOGIC CHANGE 2026-11-12 (WORK-TODO #6): the gate ran before the result card, which
 * carries its verdict; the green "Code review passed" post is gone. LOGIC CHANGE
 * 2026-09-14: three outcomes, none of them silence — a gate that threw is not a gate that
 * passed, and a run that executed nothing countable did not run (docs/EXECUTOR-CONTRACT.md
 * section 4).
 */
async function postPhase3Detail(run, { validation, validationError }, postToOps) {
  const { task } = run;
  if (validationError) {
    console.error('[bridge-agent] Phase 3 validation error:', validationError.message);
    await postToOps(
      `:rotating_light: *Code review did not complete* — the gate threw before reaching a verdict.\n` +
      `Task: ${task.description}\n${validationError.message}\n` +
      `Source: ${run.sourceLink}`
    ).catch(postErr => {
      console.error('[bridge-agent] Could not post Phase 3 failure:', postErr.message);
    });
    return;
  }
  if (!validation) return;
  try {
    const testRun = validation.testRun;
    if (!validation.passed && testRun && !testRun.ran) {
      // The runner never started, or nothing countable executed: not a test failure.
      await postToOps(
        `:rotating_light: *Code review: the test gate DID NOT RUN.*\n` +
        `Task: ${task.description}\n` +
        `Command: \`${validation.testCommand || run.taskTestScript}\` — outcome: \`${testRun.outcome}\`\n` +
        `${testRun.reason}\n` +
        `\`\`\`\n${validation.testOutput.slice(-1200)}\n\`\`\`\n` +
        `Source: ${run.sourceLink}`
      );
    } else if (!validation.passed) {
      await postToOps(
        `:warning: *Code review: tests failed after task completion.*\n` +
        `Task: ${task.description}\n` +
        `Failed: ${validation.testsFailed}, Passed: ${validation.testsPassed}\n` +
        `\`\`\`\n${validation.testOutput.slice(-1500)}\n\`\`\`\n` +
        `Source: ${run.sourceLink}`
      );
    }
    if (validation.warnings.length > 0) {
      await postToOps(
        `:mag: *Code review warnings:*\n${validation.warnings.map(w => `• ${w}`).join('\n')}\n` +
        `Source: ${run.sourceLink}`
      );
    }
  } catch (detailErr) {
    console.error('[bridge-agent] Could not post the Phase 3 detail:', detailErr.message);
  }
}

/**
 * LOGIC CHANGE 2026-03-28: a task_completed bulletin for inter-agent awareness, and its
 * watchers notified. LOGIC CHANGE 2026-09-15: posted AS the agent that did the work, not
 * the bridge: lib/bulletin-watcher.js skips the poster when fanning out, so posting as the
 * bridge notified the agent about its OWN completion and left bridge watchers silent.
 */
function postCompletionBulletin(run, { output, elapsed, hitMaxTurns }, slack) {
  const { task, currentAgentId } = run;
  try {
    // LOGIC CHANGE 2026-12-10: a commit is read from the output only for a task that had a
    // repository. The 2026-12-10 briefing QUOTED a SqTools commit (ee1ecf1) from an alert
    // email, and the bulletin recorded it as the briefing's own commit.
    const commitMatch = task.repo
      ? output.match(/\[([a-f0-9]{7,40})\]|commit\s+([a-f0-9]{7,40})/i)
      : null;
    const commitHash = commitMatch ? (commitMatch[1] || commitMatch[2]) : null;
    const bulletinResult = bulletinBoard.postBulletin(currentAgentId, 'task_completed', {
      description: task.description,
      repo: task.repo || null,
      branch: task.branch || 'main',
      commitHash,
      elapsed: parseInt(elapsed, 10),
      partial: hitMaxTurns || false,
    });
    // LOGIC CHANGE 2026-12-10: watchers are woken only for a task that worked on a
    // repository. A task_completed watch exists to react to new code (security audits it,
    // story-bot looks for build-in-public material); a task with no repo (the morning
    // briefing, a draft) changed none, and waking a model on it produced a reply in its
    // channel every morning (story-bot, #social-media, 07:00 since at least 2026-12-05).
    // The bulletin is still posted, so every agent still sees it in its context.
    if (bulletinResult.success && bulletinResult.bulletin && task.repo) {
      bulletinWatcher.processBulletin(slack, bulletinResult.bulletin).catch(watchErr => {
        console.error('[bridge-agent] Bulletin watcher error:', watchErr.message);
      });
    }
  } catch (bulletinErr) {
    console.error('[bridge-agent] Failed to post task completion bulletin:', bulletinErr.message);
  }
}

/**
 * LOGIC CHANGE 2026-12-10: a task with no REPO produces text, and the text IS the result
 * (the secretary's morning briefing, story-bot's drafts). Since WORK-TODO #16 (2026-12-08)
 * the result card is a reply inside the task's thread in #sqtools-ops, so from 2026-12-08
 * the briefing reached the owner nowhere he looks: the owner reported "no morning
 * briefing" on 2026-12-10 while the card sat in that thread. The text is now also posted
 * where the task was asked for: a reply to the source message, shown in the channel too
 * when the bridge posted the task (a scheduled one), because nobody follows the thread of
 * a bot's post. A task a person typed is answered in their thread only, which notifies
 * them. A task typed in #sqtools-ops itself already has the card there. A failed post is
 * said in the task's ops thread; it never fails the task (the card was delivered).
 *
 * @returns {Promise<boolean|null>} Whether it landed; null when the task had a repo.
 */
async function postResultInSource(run, { output }, deps) {
  const { task, msg, sourceChannel } = run;
  if (task.repo || !output || !sourceChannel || sourceChannel === deps.opsChannel) return null;
  const scheduled = Boolean(msg.bot_id) || (Boolean(deps.botUserId) && msg.user === deps.botUserId);
  const posted = await postText(deps.slack, sourceChannel, deps.truncate(output), 'task-result', {
    threadTs: msg.ts,
    broadcast: scheduled,
  });
  if (!posted) {
    await deps.postToOps(`:warning: The result above was not posted in its source channel (${run.sourceLink}). It is only here.`);
  }
  return posted;
}

/**
 * @param {object} run - processTask's run record
 * @param {object} llm - runTaskLlm's return ({ didRetry, originalTurns, currentTurns })
 * @param {object} done - deliverCompleted's return
 * @param {object} deps - { slack, postToOps, truncate, clearRateLimitState, opsChannel, botUserId }
 */
async function afterCompletion(run, llm, done, deps) {
  const { output, elapsed, hitMaxTurns } = done;

  // LOGIC CHANGE 2026-03-26: a success resets the rate-limit backoff.
  await deps.clearRateLimitState();
  await postResultInSource(run, done, deps);
  await postPhase3Detail(run, done, deps.postToOps);
  postCompletionBulletin(run, done, deps.slack);

  // LOGIC CHANGE 2026-03-26: ACTION REQUIRED lines go to the owner's action inbox.
  // LOGIC CHANGE 2026-09-15: DELIBERATELY still the bridge's, the one identity that did
  // NOT move to the executing agent: it is the OWNER's inbox, not the agent's identity,
  // and addTask() returns false, telling nobody, for an agent with no entry in
  // agents/activation-checklists.json, so routing by agent would add a silent drop path to
  // the one message class that must not be lost (WORK-TODO #38's close).
  try {
    await notifyOwner.processActionRequired(output, { agentId: 'bridge' });
  } catch (actionErr) {
    console.error('[bridge-agent] Failed to process ACTION REQUIRED:', actionErr.message);
  }

  taskMemory.recordCompleted(run.memoryTaskId, {
    output: deps.truncate(output, 500),
    elapsed,
    hitMaxTurns,
    didRetry: llm.didRetry,
    originalTurns: llm.originalTurns,
    currentTurns: llm.currentTurns,
  });
}

module.exports = { afterCompletion, postPhase3Detail, postCompletionBulletin, postResultInSource };
