'use strict';

/**
 * lib/task-split.js
 *
 * WORK-TODO #94 (owner, 2026-12-06: "the goal is to make tasks manageable and not overload
 * context and keep tasks specific, it should be wired in. 'clear backlog' is potentially 20
 * tasks... not 1 super task"). The task hub's first step after the start check:
 *
 *   - a TASK: a PERSON typed whose instructions the heuristic scores complex
 *     (lib/task-complexity.js) is decomposed by one model turn with no tools, in an empty
 *     temp directory of its own (#82);
 *   - two or more subtasks become TASK messages in the APPROVAL QUEUE (source
 *     `decomposer`), each to run as the same agent in the same channel, and the list is
 *     posted in the task's thread; nothing runs until the owner approves;
 *   - the parent task ends `completed`, its delivery being that post.
 *
 * A task the bridge posted (an approved subtask, a scheduled task) is never split again,
 * so an approval cannot fan out a second time. A decomposition that fails, says the task
 * is atomic, or yields one subtask returns null: the task runs as before.
 */

const fs = require('fs/promises');
const os = require('os');
const path = require('path');

const { analyzeComplexity, decomposeTask, formatSubtaskAsMessage } = require('./task-decomposer');
const { parseTask } = require('./task-parser');
const approvalQueueModule = require('./approval-queue');
const { endTask: endTaskDefault } = require('./task-state-gate');

const SOURCE = 'decomposer';
/** The most subtasks one task may queue (the owner's example was about 20). */
const MAX_SUBTASKS = 25;

/** Whether this task is one to split: typed by a person, and complex by the heuristic. */
function shouldSplit(run, botUserId) {
    const { msg, task } = run;
    if (!msg || msg.bot_id || (botUserId && msg.user === botUserId)) return false;
    return analyzeComplexity(task.instructions || task.description || '').isComplex;
}

/**
 * LOGIC CHANGE 2026-12-06 (owner: "one of those tasks would need to be an integration
 * coordinator, to rebase and merge the final work"): when the subtasks touch a repo, each
 * delivers on its own branch `split/<parent ts>/<n>` and a LAST subtask, after all of them,
 * merges those branches into `split/<parent ts>/final` and pushes it for the owner to merge.
 */
function branchPrefix(run) {
    return `split/${String(run.msg.ts).replace(/[^0-9]/g, '-')}`;
}

function integrationSubtask(run, repo, branches) {
    const prefix = branchPrefix(run);
    return {
        id: 'integration',
        description: `Integrate the ${branches.length} subtask branches of: ${run.task.description}`,
        repo,
        instructions: [
            'You are the integration coordinator for a task that was split into subtasks (WORK-TODO #94).',
            `The subtask branches, in order: ${branches.join(', ')}.`,
            '1. git fetch origin. If any of those branches is missing on origin, STOP and report which; never integrate a partial set.',
            `2. git checkout -b ${prefix}/final origin/main`,
            '3. Merge each branch in the order listed with git merge --no-ff. On a conflict, rebase that branch onto the integration branch locally when it makes the conflict resolvable, keep the intent of both changes, and never force-push a subtask branch. If a conflict cannot be resolved safely, STOP and report it.',
            '4. Run the full test suite. Report the counts, including skipped.',
            `5. Push ${prefix}/final. Never merge into main and never push to main: the owner merges.`,
            'Report the final branch, its SHA, the test result, and what happened to each subtask branch.',
        ].join('\n'),
        dependsOn: [],
    };
}

/** Each subtask as a message the parser accepts, or the reason it was not queued. */
function toQueueEntries(subtasks, run) {
    const ids = new Map(subtasks.map((st, i) => [st.id, i + 1]));
    const repo = run.task.repo || (subtasks.find(st => st.repo) || {}).repo || null;
    const capped = subtasks.slice(0, repo ? MAX_SUBTASKS - 1 : MAX_SUBTASKS).map((st, i) => {
        if (!repo) return st;
        const branch = `${branchPrefix(run)}/${i + 1}`;
        return { ...st, repo: st.repo || repo, branchName: branch,
            instructions: `${st.instructions}\n\nDeliver this on a NEW branch named ${branch}, cut from main (git checkout -b ${branch}). Commit, push that branch, and do not merge it: the last subtask, the integration coordinator, merges it.` };
    });
    return capped.map((st, i) => toEntry(st, i + 1, (st.dependsOn || []).map(d => ids.get(d)).filter(Boolean), run));
}

/** The integration coordinator, after every queued subtask, over exactly their branches. */
function integrationEntry(run, queued) {
    const first = queued.find(q => q.branch);
    const withBranch = first ? queued.filter(q => q.branch && q.repo === first.repo) : [];
    if (withBranch.length < 2) return null;
    const st = integrationSubtask(run, withBranch[0].repo, withBranch.map(q => q.branch));
    return toEntry(st, queued[queued.length - 1].n + 1, withBranch.map(q => q.n), run);
}

function toEntry(st, n, after, run) {
    const message = formatSubtaskAsMessage(st);
    const parsed = parseTask(message);
    return {
        n,
        branch: st.branchName || null,
        repo: st.repo || null,
        description: st.description,
        after,
        message,
        error: parsed.errors && parsed.errors.length ? parsed.errors.join('; ') : null,
        agentId: run.currentAgentId,
        integration: st.id === 'integration',
    };
}

function formatSplitReply(run, decomposition, queued, refused, dropped) {
    const lines = [`:scissors: *Split into ${queued.length} subtask(s), waiting for your approval* (WORK-TODO #94): "${run.task.description}"`];
    if (decomposition.reason) lines.push(`_${String(decomposition.reason).slice(0, 300)}_`);
    for (const q of queued) {
        lines.push(`${q.n}. \`${q.id}\` ${q.description}${q.after.length ? ` (after ${q.after.join(', ')})` : ''}`);
    }
    if (refused.length) lines.push(`Not queued: ${refused.map(r => `${r.n}. ${r.reason}`).join('; ')}`);
    if (dropped > 0) lines.push(`${dropped} more were proposed and not queued (at most ${MAX_SUBTASKS}).`);
    lines.push('`ASK: approve <id>` runs one, `ASK: approve all` runs them all, `ASK: reject <id>` drops one. ' +
        'Approve a subtask only after the ones it comes after have finished; nothing orders them for you.' +
        (queued.some(q => q.integration) ? ' The last one is the integration coordinator: it merges the subtask branches into one final branch for you to merge.' : ''));
    return lines.join('\n');
}

/**
 * The split step. Returns null when the task runs as a whole; otherwise the outcome,
 * after the reply was posted and the parent's terminal row written.
 *
 * @param {object} run - the task hub's run record
 * @param {object} deps - { slack, postToOps, botUserId }; approvalQueue, endTask and decompose
 *   default to the real modules (a test passes its own)
 */
async function splitIntoSubtasks(run, deps) {
    if (!shouldSplit(run, deps.botUserId)) return null;
    const decompose = deps.decompose || decomposeTask;
    const approvalQueue = deps.approvalQueue || approvalQueueModule;
    const endTask = deps.endTask || endTaskDefault;
    let cwd;
    let decomposition;
    try {
        cwd = await fs.mkdtemp(path.join(os.tmpdir(), 'task-split-'));
        decomposition = await decompose(run.task, { cwd });
    } catch (err) {
        // A failed split never fails the task: it runs whole, as before #94.
        console.error('[task-split] Decomposition failed, running the task whole:', err.message);
        return null;
    } finally {
        if (cwd) await fs.rm(cwd, { recursive: true, force: true }).catch(() => {});
    }
    if (!decomposition || !decomposition.decomposed || decomposition.subtasks.length < 2) {
        console.log(`[task-split] Not split: ${decomposition ? decomposition.reason : 'no answer'}`);
        return null;
    }

    const entries = toQueueEntries(decomposition.subtasks, run);
    const queued = [];
    const refused = [];
    const queueOne = (e) => {
        if (e.error) { refused.push({ n: e.n, reason: e.error }); return; }
        const r = approvalQueue.queueTask({
            source: SOURCE, targetChannel: run.sourceChannel, targetAgent: e.agentId,
            taskMessage: e.message, metadata: { parent: run.msg.ts, n: e.n, after: e.after },
        });
        if (r.queued) queued.push({ ...e, id: r.id });
        else refused.push({ n: e.n, reason: r.reason });
    };
    entries.forEach(queueOne);
    if (queued.length === 0) return null;
    const integration = integrationEntry(run, queued);
    if (integration) queueOne(integration);

    const dropped = decomposition.subtasks.length - entries.length;
    const text = formatSplitReply(run, decomposition, queued, refused, dropped);
    let delivered = false;
    try {
        await deps.slack.chat.postMessage({
            channel: run.sourceChannel, thread_ts: run.msg.thread_ts || run.msg.ts, text, unfurl_links: false,
        });
        delivered = true;
    } catch (err) {
        console.error('[task-split] Could not post the subtask list:', err.message);
        await deps.postToOps(`:x: A task was split into ${queued.length} queued subtask(s) but the list could not be posted in its thread (${err.message}). \`ASK: pending approvals\` shows them.\nSource: ${run.sourceLink}`);
    }
    run.taskSuccess = true;
    run.outcome = 'split';
    await endTask('complete', {
        queueId: run.queueId,
        reason: `Split into ${queued.length} subtask(s) in the approval queue`,
        delivery: {
            delivered,
            detail: delivered ? 'subtask list posted in the task thread' : 'the subtask list post failed',
        },
        description: run.task.description,
        postToOps: deps.postToOps,
    });
    return { queued, refused, dropped };
}

module.exports = { splitIntoSubtasks, shouldSplit, toQueueEntries, formatSplitReply, branchPrefix, SOURCE, MAX_SUBTASKS };
