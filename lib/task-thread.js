'use strict';

/**
 * lib/task-thread.js
 *
 * ONE THREAD PER TASK in #sqtools-ops (WORK-TODO #16, owner 2026-12-06: "minimal noise,
 * perhaps 1 thread in the channel it owns, or in ops - but i want less alerts to me
 * honestly - my slack notifications are noise i ignore").
 *
 * LOGIC CHANGE 2026-12-08: a task used to post up to six separate top-level messages to
 * #sqtools-ops (the max-turns retry, the deadline warning, each run-watch alert, the
 * result card, the Phase-3 detail, a preserved-clone alert). Now its first post is ONE
 * parent line, and everything after it is a reply in that thread. When the task ends the
 * parent is EDITED to say how it ended, so the channel reads as one line per task with its
 * outcome, and the detail is one click away. An edit and a reply in a thread the bot
 * started notify nobody who has not joined the thread.
 *
 * The thread is in #sqtools-ops for every task, whichever channel it came from (the
 * owner's "or in ops"): one place to look, and an agent channel stays a conversation.
 * The source message keeps its progress reactions (lib/heartbeat.js).
 *
 * If the parent cannot be posted, every reply falls back to a top-level post, which is
 * what happened before: a failed parent never costs a message. Never throws.
 */

const { redact } = require('./redact-secrets');
const { postText } = require('./slack-web');

/** How each ending reads on the edited parent. */
const ENDINGS = Object.freeze({
    completed: ':white_check_mark: *Task completed*',
    'max-turns': ':warning: *Task stopped at max turns*',
    failed: ':x: *Task failed*',
    interrupted: ':double_vertical_bar: *Task interrupted*',
    split: ':scissors: *Task split into subtasks*',
    'already-done': ':white_check_mark: *Task already done*',
});

/** The parent line: what the task is, who runs it, where it came from. */
function parentText(run, heading = ':hourglass_flowing_sand: *Task running*') {
    const t = run.task || {};
    const desc = String(t.description || 'TASK').replace(/\s+/g, ' ').slice(0, 200);
    const repo = t.repo ? ` · \`${t.repo}\`` : '';
    const elapsed = run.endedAt ? ` (${Math.round((run.endedAt - run.startTime) / 1000)}s)` : '';
    return `${heading}${elapsed}: ${desc} · ${run.currentAgentId || 'bridge'}${repo} · ${run.sourceLink || ''}\n_Details in this thread._`;
}

/**
 * Open the task's thread: post the parent and return the posting handles.
 *
 * @param {{ slack: object, channel: string, run: object, fallback: Function }} p
 *   fallback: the top-level ops post (bridge-agent.js postToOps), used when no parent exists
 * @returns {Promise<{ channel: string, ts: string|null,
 *   reply: (text: string) => Promise<boolean>,
 *   finish: (outcome: string) => Promise<boolean> }>}
 */
async function openTaskThread({ slack, channel, run, fallback }) {
    let ts = null;
    if (slack && channel) {
        try {
            const res = await slack.chat.postMessage({ channel, text: redact(parentText(run)), unfurl_links: false });
            ts = (res && res.ts) || null;
        } catch (err) {
            console.error('[task-thread] Could not post the task thread parent; replies go top-level:', err.message);
        }
    }
    const opts = { threadTs: ts };
    return {
        channel,
        ts,
        reply: (text) => (ts ? postText(slack, channel, text, 'task-thread', opts) : fallback(text)),
        async finish(outcome) {
            if (!ts) return false;
            run.endedAt = run.endedAt || Date.now();
            const heading = ENDINGS[outcome] || ENDINGS[run.taskSuccess ? 'completed' : 'failed'];
            try {
                await slack.chat.update({ channel, ts, text: redact(parentText(run, heading)) });
                return true;
            } catch (err) {
                console.error('[task-thread] Could not update the task thread parent:', err.message);
                return false;
            }
        },
    };
}

module.exports = { openTaskThread, parentText, ENDINGS };
