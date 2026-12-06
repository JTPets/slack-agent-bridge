'use strict';

/**
 * WORK-TODO #94 (2026-12-06): a complex TASK: a person typed is split into subtasks in the
 * approval queue (lib/task-split.js), wired into the processTask hub. The real approval
 * queue on a temp file, a fake decomposer (the model call is the one thing replaced).
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

const approvalQueue = require('../lib/approval-queue');
const { requiresApproval } = require('../lib/approval-queue-store');
const { parseTask } = require('../lib/task-parser');
const { splitIntoSubtasks, shouldSplit, SOURCE, MAX_SUBTASKS } = require('../lib/task-split');

const COMPLEX = [
    'Clear the backlog:',
    '1. Fix the lint warnings in lib/foo.js',
    '2. Add a test for the parser',
    '3. Then update the README',
    '4. Also bump the version',
].join('\n');

function makeRun(over = {}) {
    const text = `TASK: Clear the backlog\nREPO: jtpets/slack-agent-bridge\nINSTRUCTIONS: ${COMPLEX}`;
    return {
        msg: { ts: '1700000000.000100', user: 'U_OWNER', text },
        sourceChannel: 'C0FIXBRIDGE',
        queueId: 'q-1',
        task: parseTask(text),
        currentAgentId: 'code-bridge',
        sourceLink: '<x|source>',
        taskSuccess: false,
        ...over,
    };
}

function subtasks(n) {
    return Array.from({ length: n }, (_, i) => ({
        id: `st-${i + 1}`,
        description: `Subtask number ${i + 1}`,
        instructions: `Do part ${i + 1} of the work.`,
        repo: 'jtpets/slack-agent-bridge',
        dependsOn: i > 0 ? [`st-${i}`] : [],
    }));
}

let dir;
let originalQueueFile;
let posts;
let opsPosts;
let ends;
let cwds;

function deps(decomposition, extra = {}) {
    return {
        botUserId: 'U_BOT',
        slack: { chat: { postMessage: async (m) => { posts.push(m); return { ok: true }; } } },
        postToOps: async (t) => { opsPosts.push(t); return true; },
        endTask: async (write, args) => { ends.push({ write, ...args }); },
        decompose: async (task, opts) => {
            cwds.push(opts.cwd);
            expect(fs.existsSync(opts.cwd)).toBe(true);
            return decomposition;
        },
        ...extra,
    };
}

beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'task-split-test-'));
    originalQueueFile = approvalQueue.init();
    approvalQueue.init({ queueFile: path.join(dir, 'approval-queue.json') });
    posts = []; opsPosts = []; ends = []; cwds = [];
});

afterEach(() => {
    approvalQueue.init({ queueFile: originalQueueFile });
    fs.rmSync(dir, { recursive: true, force: true });
});

describe('which tasks are split', () => {
    test('a complex task a person typed is a candidate', () => {
        expect(shouldSplit(makeRun(), 'U_BOT')).toBe(true);
    });

    test('a task the bot posted (an approved subtask, a scheduled task) is never split again', () => {
        expect(shouldSplit(makeRun({ msg: { ts: '1', user: 'U_BOT' } }), 'U_BOT')).toBe(false);
        expect(shouldSplit(makeRun({ msg: { ts: '1', bot_id: 'B1' } }), 'U_BOT')).toBe(false);
    });

    test('a simple task is not a candidate, and no model is asked', async () => {
        const text = 'TASK: Fix a typo\nINSTRUCTIONS: Fix the typo in README.';
        const run = makeRun({ task: parseTask(text) });
        const d = deps({ decomposed: true, subtasks: subtasks(3) });
        expect(await splitIntoSubtasks(run, d)).toBeNull();
        expect(cwds).toEqual([]);
    });

    test('the decomposer source requires approval', () => {
        expect(requiresApproval(SOURCE)).toBe(true);
    });
});

describe('a split', () => {
    test('queues each subtask for approval, posts the list in the thread, and ends the parent completed', async () => {
        const run = makeRun();
        const out = await splitIntoSubtasks(run, deps({ decomposed: true, reason: 'four parts', subtasks: subtasks(4) }));

        expect(out.queued).toHaveLength(4);
        const pending = approvalQueue.getPendingTasks();
        expect(pending).toHaveLength(4);
        for (const p of pending) {
            expect(p.source).toBe('decomposer');
            expect(p.targetChannel).toBe('C0FIXBRIDGE');
            expect(p.targetAgent).toBe('code-bridge');
            expect(parseTask(p.taskMessage).errors).toEqual([]);
        }
        expect(posts).toHaveLength(1);
        expect(posts[0].thread_ts).toBe('1700000000.000100');
        expect(posts[0].text).toContain('Split into 4 subtask(s)');
        expect(posts[0].text).toContain('(after 1)');
        expect(ends).toEqual([expect.objectContaining({
            write: 'complete', queueId: 'q-1', delivery: expect.objectContaining({ delivered: true }),
        })]);
        expect(run.taskSuccess).toBe(true);
        // The model ran in an empty temp dir of its own, removed afterwards (#82).
        expect(cwds).toHaveLength(1);
        expect(fs.existsSync(cwds[0])).toBe(false);
    });

    test('a list that cannot be posted is reported to ops and recorded undelivered', async () => {
        const d = deps({ decomposed: true, subtasks: subtasks(2) });
        d.slack = { chat: { postMessage: async () => { throw new Error('channel_not_found'); } } };
        await splitIntoSubtasks(makeRun(), d);
        expect(opsPosts.join('\n')).toContain('channel_not_found');
        expect(ends[0].delivery.delivered).toBe(false);
    });

    test(`at most ${MAX_SUBTASKS} are queued and the rest are named`, async () => {
        await splitIntoSubtasks(makeRun(), deps({ decomposed: true, subtasks: subtasks(MAX_SUBTASKS + 3) }));
        expect(approvalQueue.getPendingTasks()).toHaveLength(MAX_SUBTASKS);
        expect(posts[0].text).toContain('3 more were proposed and not queued');
    });

    test('a subtask the parser refuses is not queued and is named', async () => {
        const list = subtasks(3);
        list[1].repo = 'not a repo; rm -rf';
        await splitIntoSubtasks(makeRun(), deps({ decomposed: true, subtasks: list }));
        expect(approvalQueue.getPendingTasks()).toHaveLength(2);
        expect(posts[0].text).toContain('Not queued: 2.');
    });
});

describe('the task runs whole', () => {
    test.each([
        ['an atomic answer', { decomposed: false, reason: 'atomic', subtasks: [] }],
        ['one subtask', { decomposed: true, subtasks: subtasks(1) }],
        ['no answer', null],
    ])('on %s: nothing queued, posted or ended', async (_, decomposition) => {
        expect(await splitIntoSubtasks(makeRun(), deps(decomposition))).toBeNull();
        expect(approvalQueue.getPendingTasks()).toEqual([]);
        expect(posts).toEqual([]);
        expect(ends).toEqual([]);
        expect(fs.existsSync(cwds[0])).toBe(false);
    });

    test('a decomposer that throws runs the task whole and removes its temp dir', async () => {
        const d = deps(null);
        d.decompose = async (task, opts) => { cwds.push(opts.cwd); throw new Error('model down'); };
        jest.spyOn(console, 'error').mockImplementation(() => {});
        expect(await splitIntoSubtasks(makeRun(), d)).toBeNull();
        console.error.mockRestore();
        expect(fs.existsSync(cwds[0])).toBe(false);
    });
});
