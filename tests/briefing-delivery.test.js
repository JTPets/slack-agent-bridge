'use strict';

/**
 * tests/briefing-delivery.test.js
 *
 * 2026-12-10: the owner reported no morning briefing. The briefing ran (07:00, 12 s, full
 * facts) but since WORK-TODO #16 (2026-12-08) its only copy was a reply inside the task's
 * thread in #sqtools-ops. What reached a channel he reads was story-bot's answer to the
 * task_completed bulletin notice in #social-media: "No action needed. The Dec 10 morning
 * briefing (commit ee1ecf1) ..." plus an offer of LinkedIn drafts, posted every morning
 * since at least 2026-12-05. ee1ecf1 was a SqTools commit the briefing QUOTED from an
 * alert email, recorded on the bulletin as the briefing's own commit.
 *
 * Each test below fails against the code before this change:
 *   - a no-repo task's output is posted in its source thread, shown in the channel when the
 *     bridge posted the task (the old afterCompletion posted nothing there);
 *   - a task_completed bulletin for a no-repo task wakes no watcher (it woke story-bot and
 *     security);
 *   - no commit is read out of a no-repo task's output (ee1ecf1 was);
 *   - a bot-posted notice answered with NO_ACTION posts nothing (it posted the reply).
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

jest.mock('../lib/llm-runner', () => ({
    ...jest.requireActual('../lib/llm-runner'),
    runWithFallback: jest.fn(),
}));

const bulletinBoard = require('../lib/bulletin-board');
const bulletinWatcher = require('../lib/bulletin-watcher');
const notifyOwner = require('../lib/notify-owner');
const { afterCompletion, postResultInSource } = require('../lib/task-followups');

const OPS = 'C_OPS';
const SECRETARY = 'C_SECRETARY';
const BOT = 'U_BOT';

// The 2026-12-10 briefing's shape, cut down: it quotes another repository's commit.
const BRIEFING = '**Morning Briefing: Thursday, December 10**\n' +
    '- Host automation watch FAILED: a deploy went out from commit ee1ecf1.';

let tmp;
beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'briefing-delivery-'));
    bulletinBoard.init({ bulletinFile: path.join(tmp, 'bulletin.json') });
    for (const m of ['log', 'warn', 'error']) jest.spyOn(console, m).mockImplementation(() => {});
    jest.spyOn(notifyOwner, 'processActionRequired').mockResolvedValue(undefined);
});
afterEach(() => {
    jest.restoreAllMocks();
    bulletinBoard.init();
    fs.rmSync(tmp, { recursive: true, force: true });
});

function slackDouble({ fail = false } = {}) {
    const posts = [];
    return {
        posts,
        chat: {
            postMessage: jest.fn(async (args) => {
                if (fail) throw new Error('channel_not_found');
                posts.push(args);
                return { ok: true, ts: '1.2' };
            }),
        },
    };
}

function scheduledBriefingRun() {
    return {
        task: { description: 'Morning briefing (scheduled by secretary)', repo: null },
        msg: { ts: '1796904000.973229', user: BOT, bot_id: 'B_BRIDGE', text: 'TASK: Morning briefing' },
        sourceChannel: SECRETARY,
        currentAgentId: 'secretary',
        memoryTaskId: null,
        sourceLink: '<l|source>',
    };
}

function deps(slack, opsPosts = []) {
    return {
        slack,
        opsChannel: OPS,
        botUserId: BOT,
        postToOps: async (t) => { opsPosts.push(t); return true; },
        truncate: (t) => t,
        clearRateLimitState: async () => {},
    };
}

const LLM = { didRetry: false, originalTurns: 20, currentTurns: 20 };
const done = (output) => ({ output, elapsed: '12', hitMaxTurns: false, validation: null, validationError: null });

describe('a no-repo task result reaches the channel it was asked in', () => {
    test('the scheduled briefing is posted in the secretary channel, in its thread AND shown in the channel', async () => {
        const slack = slackDouble();
        const spy = jest.spyOn(bulletinWatcher, 'processBulletin').mockResolvedValue({});
        await afterCompletion(scheduledBriefingRun(), LLM, done(BRIEFING), deps(slack));

        const inSource = slack.posts.filter(p => p.channel === SECRETARY);
        expect(inSource).toHaveLength(1);
        expect(inSource[0].thread_ts).toBe('1796904000.973229');
        expect(inSource[0].reply_broadcast).toBe(true);
        expect(inSource[0].text).toContain('Morning Briefing: Thursday, December 10');
        // No bulletin watcher is woken for a task that changed no code.
        expect(spy).not.toHaveBeenCalled();
    });

    test('a task a person typed is answered in their thread, not broadcast', async () => {
        const slack = slackDouble();
        const run = { ...scheduledBriefingRun(), msg: { ts: '5.6', user: 'U_JOHN', text: 'TASK: x' } };
        expect(await postResultInSource(run, done('the answer'), deps(slack))).toBe(true);
        expect(slack.posts).toHaveLength(1);
        expect(slack.posts[0].thread_ts).toBe('5.6');
        expect(slack.posts[0].reply_broadcast).toBeUndefined();
    });

    test('a repo task, or a task typed in the ops channel, posts nothing more', async () => {
        const slack = slackDouble();
        const repoRun = { ...scheduledBriefingRun(), task: { description: 'd', repo: 'jtpets/x' } };
        expect(await postResultInSource(repoRun, done('out'), deps(slack))).toBeNull();
        const opsRun = { ...scheduledBriefingRun(), sourceChannel: OPS };
        expect(await postResultInSource(opsRun, done('out'), deps(slack))).toBeNull();
        expect(slack.posts).toHaveLength(0);
    });

    test('a source post Slack refuses is said in the ops thread, and does not throw', async () => {
        const opsPosts = [];
        const posted = await postResultInSource(scheduledBriefingRun(), done(BRIEFING), deps(slackDouble({ fail: true }), opsPosts));
        expect(posted).toBe(false);
        expect(opsPosts).toHaveLength(1);
        expect(opsPosts[0]).toMatch(/not posted in its source channel/);
    });
});

describe('the task_completed bulletin', () => {
    test('a no-repo task records no commit quoted in its output', async () => {
        jest.spyOn(bulletinWatcher, 'processBulletin').mockResolvedValue({});
        await afterCompletion(scheduledBriefingRun(), LLM, done(BRIEFING), deps(slackDouble()));
        const [bulletin] = bulletinBoard.getBulletins({ type: 'task_completed' });
        expect(bulletin.agentId).toBe('secretary');
        expect(bulletin.data.commitHash).toBeNull();
    });

    test('a repo task still records its commit and still wakes its watchers', async () => {
        const spy = jest.spyOn(bulletinWatcher, 'processBulletin').mockResolvedValue({});
        const run = { ...scheduledBriefingRun(), task: { description: 'Hardening check', repo: 'jtpets/slack-agent-bridge' } };
        await afterCompletion(run, LLM, done('pushed [abc1234] to main'), deps(slackDouble()));
        const [bulletin] = bulletinBoard.getBulletins({ type: 'task_completed' });
        expect(bulletin.data.commitHash).toBe('abc1234');
        expect(spy).toHaveBeenCalledTimes(1);
    });
});

describe('a bulletin notice that needs nothing gets no post', () => {
    const { runWithFallback } = require('../lib/llm-runner');
    const memory = require('../memory/memory-manager');
    const agentContext = require('../lib/agent-context');
    const { answerWithModel, isSilentReply } = require('../lib/conversation-answer');

    beforeEach(() => {
        jest.spyOn(memory, 'buildTaskContext').mockReturnValue('');
        jest.spyOn(bulletinBoard, 'formatBulletinsForContext').mockReturnValue('');
        jest.spyOn(agentContext, 'buildEnrichedPrompt').mockResolvedValue('prompt');
    });

    function askCtx(slack, msg) {
        return {
            msg, slack, sourceChannel: 'C_SOCIAL', currentAgent: { id: 'story-bot' }, agentId: 'story-bot',
            taskTimeout: 1000, claudeBin: 'claude', truncate: (t) => t, botUserId: BOT,
        };
    }

    test('the notice tells the agent how to say nothing', () => {
        const text = bulletinWatcher.buildNotificationMessage({ type: 'task_completed', agentId: 'bridge', data: { description: 'd' } });
        expect(text).toContain(bulletinWatcher.NO_ACTION_REPLY);
    });

    test('NO_ACTION to a bot-posted notice is not posted', async () => {
        runWithFallback.mockResolvedValue({ output: ' **NO_ACTION.** ' });
        const slack = slackDouble();
        const notice = { ts: '9.9', user: BOT, bot_id: 'B_BRIDGE', text: 'ASK: New bulletin posted.' };
        await answerWithModel('New bulletin posted.', askCtx(slack, notice));
        expect(slack.posts).toHaveLength(0);
    });

    test('any other reply to a notice is posted (negative control)', async () => {
        runWithFallback.mockResolvedValue({ output: 'Security: the new commit adds a shell call.' });
        const slack = slackDouble();
        const notice = { ts: '9.9', user: BOT, bot_id: 'B_BRIDGE', text: 'ASK: New bulletin posted.' };
        await answerWithModel('New bulletin posted.', askCtx(slack, notice));
        expect(slack.posts).toHaveLength(1);
    });

    test('a person always gets the reply, even one that says NO_ACTION', () => {
        expect(isSilentReply('NO_ACTION', true)).toBe(false);
        expect(isSilentReply('NO_ACTION', false)).toBe(true);
        expect(isSilentReply('No action needed. The briefing is routine.', false)).toBe(false);
    });
});
