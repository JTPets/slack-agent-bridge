'use strict';

/**
 * WORK-TODO #5 (2026-12-08): a running task asks the owner a question in its thread.
 * The REAL scripts/ask-owner.js against the REAL lib/task-question.js watcher, with a
 * Slack double whose thread replies the test controls. Also the gating (only a task with
 * a thread and a full tool set can ask) with the secretary as the negative control, the
 * allowlist, the per-task limit, the timeout, and the wiring in lib/task-llm-run.js.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const { watchQuestions, canAsk, questionInstructions, SCRIPT, MAX_QUESTIONS } = require('../lib/task-question');
const { ask, parseArgs, MAX_WAIT_S } = require('../scripts/ask-owner');
const { getAgent } = require('../lib/agent-registry');

const OWNER = 'U_OWNER';
let dir;
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'task-question-')); });
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

function slackDouble() {
    const posts = [];
    const replies = [];
    let seq = 100;
    return {
        posts, replies,
        // A reply gets the next ts, as real Slack timestamps grow with time.
        reply: (user, text, extra = {}) => { seq += 1; replies.push({ ts: `${seq}.000`, user, text, ...extra }); },
        chat: { postMessage: jest.fn(async (m) => { posts.push(m); seq += 1; return { ok: true, ts: `${seq}.000` }; }) },
        conversations: { replies: jest.fn(async () => ({ messages: replies.slice() })) },
    };
}

const codeAgent = { id: 'code-bridge', permissions: ['claude-code'] };
const runFor = (agent, thread = { channel: 'C_OPS', ts: '50.000' }) => ({ msg: { ts: '1765.4321' }, currentAgent: agent, thread });
const tickUntil = async (w, cond) => { for (let i = 0; i < 50 && !cond(); i++) { await w.tick(); await new Promise((r) => setTimeout(r, 20)); } };

describe('who can ask', () => {
    test('a code agent with a thread can; no thread, or a no-tools agent, cannot', () => {
        expect(canAsk(runFor(codeAgent))).toBe(true);
        expect(canAsk(runFor(codeAgent, null))).toBe(false);
        expect(canAsk(runFor({ id: 'secretary', permissions: ['gmail-read'] }))).toBe(false);
    });

    test('the live definitions: code-bridge can ask, the secretary (negative control) cannot', () => {
        expect(canAsk(runFor(getAgent('code-bridge')))).toBe(true);
        expect(canAsk(runFor(getAgent('secretary')))).toBe(false);
    });

    test('an agent that cannot ask gets no prompt section and nothing is watched', () => {
        const slack = slackDouble();
        const w = watchQuestions(runFor({ id: 'secretary' }), { slack, workDir: dir });
        expect(w.instructions).toBe('');
        expect(w.file).toBeNull();
    });

    test('the prompt section names the real script and the file', () => {
        const text = questionInstructions('/q/x.json');
        expect(text).toContain(`node ${SCRIPT} --file /q/x.json`);
        expect(fs.existsSync(SCRIPT)).toBe(true);
    });
});

describe('a question and its answer, end to end', () => {
    test('the real helper process gets the owner\'s thread reply', async () => {
        const slack = slackDouble();
        const w = watchQuestions(runFor(codeAgent), { slack, workDir: dir, ownerId: OWNER, isAuthorized: (u) => u === OWNER, tickMs: 60000 });
        try {
            const child = spawn(process.execPath, [SCRIPT, '--file', w.file, '--wait', '20', 'Keep the <!channel> old name?'], { stdio: ['ignore', 'pipe', 'pipe'] });
            let out = '';
            child.stdout.on('data', (d) => { out += d; });
            const exited = new Promise((r) => child.on('close', r));

            await tickUntil(w, () => slack.posts.length === 1);
            const q = slack.posts[0];
            expect(q.thread_ts).toBe('50.000');
            expect(q.text).toContain(`<@${OWNER}>`);
            expect(q.text).toContain('&lt;!channel&gt;'); // the model's text cannot ping the channel
            const qTs = '101.000';

            // A stranger and a bot answer first; neither counts.
            slack.reply('U_STRANGER', 'no');
            slack.reply(OWNER, 'bot', { bot_id: 'B1' });
            await w.tick();
            expect(fs.existsSync(`${w.file}.answer`)).toBe(false);

            slack.reply(OWNER, 'yes, keep it');
            await w.tick();
            expect(await exited).toBe(0);
            expect(out).toContain('ANSWER from the owner: yes, keep it');
            expect(slack.posts[1].text).toContain('Answer passed');
            expect(slack.conversations.replies).toHaveBeenCalledWith(expect.objectContaining({ ts: '50.000', oldest: qTs }));
        } finally {
            w.stop();
        }
        expect(fs.existsSync(w.file)).toBe(false);
    }, 15000);

    test('no reply in time: the thread is told and the helper says to go on', async () => {
        const slack = slackDouble();
        let t = 0;
        const w = watchQuestions(runFor(codeAgent), { slack, workDir: dir, ownerId: OWNER, isAuthorized: () => true, tickMs: 60000, now: () => t });
        const asked = ask({ file: w.file, wait: 1, question: 'Which one?', pollMs: 10 });
        await tickUntil(w, () => slack.posts.length === 1);
        t = 5000;
        await w.tick();
        expect(slack.posts[1].text).toContain('No answer in time');
        expect(await asked).toMatch(/^NO ANSWER within/);
        w.stop();
    });

    test(`after ${MAX_QUESTIONS} questions the next is answered "limit reached" and not posted`, async () => {
        const slack = slackDouble();
        const w = watchQuestions(runFor(codeAgent), { slack, workDir: dir, isAuthorized: () => true, tickMs: 60000 });
        for (let i = 0; i < MAX_QUESTIONS; i++) {
            const asked = ask({ file: w.file, wait: 5, question: `q${i}`, pollMs: 10 });
            await tickUntil(w, () => slack.posts.length === 2 * i + 1);
            slack.reply(OWNER, `a${i}`);
            await w.tick();
            expect(await asked).toBe(`ANSWER from the owner: a${i}`);
        }
        const posted = slack.posts.length;
        const extra = ask({ file: w.file, wait: 5, question: 'one more', pollMs: 10 });
        await tickUntil(w, () => fs.existsSync(`${w.file}.answer`));
        expect(await extra).toMatch(/limit of 3 questions/);
        expect(slack.posts.length).toBe(posted);
        w.stop();
    });
});

describe('the helper on its own', () => {
    test('arguments: wait capped, question joined', () => {
        expect(parseArgs(['--file', 'f', '--wait', '99999', 'a', 'b'])).toEqual({ file: 'f', wait: MAX_WAIT_S, question: 'a b' });
        expect(parseArgs(['x']).wait).toBe(300);
    });

    test('no file or question: nothing is asked, and it says to go on', async () => {
        expect(await ask({ file: null, wait: 1, question: 'x' })).toMatch(/Nothing was asked/);
    });

    test('a question already waiting is refused', async () => {
        const file = path.join(dir, 'q.json');
        fs.writeFileSync(file, '{}');
        expect(await ask({ file, wait: 1, question: 'x' })).toMatch(/already waiting/);
    });
});

describe('the wiring', () => {
    test('runTaskLlm adds the section and stops the watcher in a finally', () => {
        const src = fs.readFileSync(path.join(__dirname, '..', 'lib', 'task-llm-run.js'), 'utf8');
        expect(src).toMatch(/const questions = watchQuestions\(run, \{ slack: deps\.slack, workDir: deps\.workDir, ownerId: deps\.ownerId \}\)/);
        expect(src).toMatch(/prompt \+= questions\.instructions/);
        expect(src).toMatch(/\} finally \{\s*questions\.stop\(\);/);
        expect(fs.readFileSync(path.join(__dirname, '..', 'bridge-agent.js'), 'utf8')).toMatch(/ownerId: ALLOWED_USER_IDS\[0\]/);
    });
});
