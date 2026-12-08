'use strict';

/**
 * lib/task-question.js
 *
 * A running task asks the owner a question and gets his answer (WORK-TODO #5, owner
 * 2026-12-06: "yes", after #16, because the question and its answer belong in the task's
 * own thread).
 *
 * LOGIC CHANGE 2026-12-08: tasks ran fully autonomously; a model that needed a decision
 * guessed or stopped. Now, for a task whose agent runs with the full tool set (the code
 * agents: a shell is needed to run the helper) and whose thread exists, the prompt gains a
 * short section naming the exact command (scripts/ask-owner.js) and a question file under
 * $WORK_DIR/questions/. While the model runs, this watcher:
 *   1. sees the question file, posts the question as a reply in the task's thread with an
 *      @-mention of the owner (the ONE notification this adds, per question: he asked for
 *      fewer alerts, but a question that waits on him is useless unread);
 *   2. reads that thread's replies (conversations.replies) for the first message from an
 *      allowlisted person after the question, and writes it to `<file>.answer`, which the
 *      helper prints to the model;
 *   3. when the helper's wait has passed with no reply, says so in the thread.
 * At most MAX_QUESTIONS per task; a further question is answered at once with "limit
 * reached". The reply text is the owner's, passed to the model as an answer and nothing
 * more; only allowlisted users' replies count. The files are removed when the run ends.
 * Never throws.
 */

const fs = require('fs');
const path = require('path');

const { resolveClaudeTools } = require('./agent-tools');
const { isUserAuthorized } = require('./config');
const { escapeSlackText } = require('./untrusted-text');

const SCRIPT = path.join(__dirname, '..', 'scripts', 'ask-owner.js');
const MAX_QUESTIONS = 3;
const TICK_MS = 5000;

const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return null; } };

function writeAnswer(file, body) {
    const tmp = `${file}.answer.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(body));
    fs.renameSync(tmp, `${file}.answer`);
}

/** Whether this task can ask: a shell to run the helper, and a thread to ask in. */
function canAsk(run) {
    return Boolean(run.thread && run.thread.ts && resolveClaudeTools(run.currentAgent).full);
}

/** The prompt section naming the exact command. */
function questionInstructions(file) {
    return '\n\n## Asking the owner (only when you truly need a decision)\n'
        + 'If you reach a decision you cannot make from the instructions, the repository or its docs, '
        + 'ask ONE short question and wait for the answer by running:\n'
        + `  node ${SCRIPT} --file ${file} "<your question>"\n`
        + `It prints the owner's answer, or that none came in time (it waits up to 5 minutes). At most ${MAX_QUESTIONS} `
        + 'questions per task. Do not ask what you can find out yourself. If no answer comes, go on with your best '
        + 'judgement and say in your result what you assumed.\n';
}

/**
 * Start watching for this task's questions.
 *
 * @param {object} run - processTask's run (thread, msg, currentAgent)
 * @param {object} deps - { slack, workDir, ownerId?, isAuthorized?, tickMs?, now? }
 * @returns {{ instructions: string, tick: () => Promise<void>, stop: () => void, file: string|null }}
 */
function watchQuestions(run, deps) {
    if (!canAsk(run) || !deps.slack || !deps.workDir) return { instructions: '', tick: async () => {}, stop: () => {}, file: null };
    const dir = path.join(deps.workDir, 'questions');
    const file = path.join(dir, `${String(run.msg.ts).replace(/[^0-9]/g, '-')}.json`);
    try {
        fs.mkdirSync(dir, { recursive: true });
        for (const f of [file, `${file}.answer`]) fs.rmSync(f, { force: true });
    } catch (err) {
        console.error('[task-question] Cannot prepare the question file; the task cannot ask:', err.message);
        return { instructions: '', tick: async () => {}, stop: () => {}, file: null };
    }
    const authorized = deps.isAuthorized || ((u) => isUserAuthorized(u));
    const now = deps.now || (() => Date.now());
    const { channel, ts: threadTs } = run.thread;
    let asked = 0;
    let pending = null; // { questionTs, until }
    let busy = false;

    const post = async (text) => {
        const res = await deps.slack.chat.postMessage({ channel, thread_ts: threadTs, text, unfurl_links: false });
        return res && res.ts;
    };

    async function tick() {
        if (busy) return;
        busy = true;
        try {
            if (!pending) {
                const q = readJson(file);
                if (!q || fs.existsSync(`${file}.answer`)) return;
                if (asked >= MAX_QUESTIONS) {
                    writeAnswer(file, { reason: `the limit of ${MAX_QUESTIONS} questions per task is reached` });
                    return;
                }
                asked += 1;
                const mention = deps.ownerId ? `<@${deps.ownerId}> ` : '';
                const questionTs = await post(`:question: ${mention}This task asks: ${escapeSlackText(q.question)}\n`
                    + `_Reply in this thread; it waits up to ${Math.round((q.wait || 300) / 60)} min, then goes on with its best guess._`);
                pending = { questionTs, until: now() + (q.wait || 300) * 1000 };
                return;
            }
            const replies = await deps.slack.conversations.replies({ channel, ts: threadTs, oldest: pending.questionTs, limit: 50 });
            const reply = (replies.messages || []).find((m) => m.ts !== pending.questionTs && Number(m.ts) > Number(pending.questionTs)
                && m.user && !m.bot_id && authorized(m.user) && m.text);
            if (reply) {
                writeAnswer(file, { answer: reply.text, by: reply.user, at: new Date(now()).toISOString() });
                await post(':white_check_mark: Answer passed to the task.');
                pending = null;
            } else if (now() > pending.until) {
                await post(':hourglass: No answer in time; the task went on with its best guess and will say what it assumed.');
                fs.rmSync(file, { force: true });
                pending = null;
            }
        } catch (err) {
            console.error('[task-question] Question watch tick failed:', err.message);
        } finally {
            busy = false;
        }
    }

    const timer = setInterval(tick, deps.tickMs || TICK_MS);
    if (timer.unref) timer.unref();
    return {
        file,
        instructions: questionInstructions(file),
        tick,
        stop() {
            clearInterval(timer);
            for (const f of [file, `${file}.answer`]) fs.rmSync(f, { force: true });
        },
    };
}

module.exports = { watchQuestions, questionInstructions, canAsk, SCRIPT, MAX_QUESTIONS };
