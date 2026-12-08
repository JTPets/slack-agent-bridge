'use strict';

/**
 * tests/standup-schedule.test.js
 *
 * WORK-TODO #92: the Monday kickoff and Friday retro standups were started by host cron on
 * the Raspberry Pi, which died, and the bridge agent's `watercooler:` key was read by no
 * code. They are now two deterministic tasks run in-process from the bridge agent's
 * `schedules:` map. Also the on-demand words: `ASK: kickoff standup` ran a retro, because
 * the built-in never passed the type it parsed.
 */

const watercooler = require('../lib/watercooler');
const { getDeterministicTask, scheduleEntries } = require('../lib/agent-task-catalogue');
const { getAgent } = require('../lib/agent-registry');
const { describeSchedule } = require('../lib/agent-surface');
const { answerBuiltin } = require('../lib/conversation-builtins');

let spy;
const ORIGINAL_OPS = process.env.OPS_CHANNEL_ID;
beforeEach(() => {
    process.env.OPS_CHANNEL_ID = 'C0OPS';
    spy = jest.spyOn(watercooler, 'runStandup').mockResolvedValue({ success: true, messagesPosted: 5, errors: [] });
});
afterEach(() => {
    spy.mockRestore();
    if (ORIGINAL_OPS === undefined) delete process.env.OPS_CHANNEL_ID; else process.env.OPS_CHANNEL_ID = ORIGINAL_OPS;
});

describe('the two standups are deterministic tasks', () => {
    test.each([['watercooler-kickoff', 'kickoff'], ['watercooler-retro', 'retro']])(
        '%s runs runStandup(%s) in #sqtools-ops and reports ok', async (task, type) => {
            const slack = { chat: {} };
            const verdict = await getDeterministicTask(task).run({ slack, agent: getAgent('bridge') });
            expect(spy).toHaveBeenCalledWith(slack, 'C0OPS', type);
            expect(verdict).toEqual({ ok: true, channel: 'C0OPS', error: null });
        });

    test('a standup with errors is a failed verdict carrying them, so the scheduler escalates it', async () => {
        spy.mockResolvedValue({ success: false, messagesPosted: 0, errors: ['Failed to post standup header: x'] });
        const verdict = await getDeterministicTask('watercooler-retro').run({ slack: {} });
        expect(verdict.ok).toBe(false);
        expect(verdict.error).toContain('Failed to post standup header');
    });
});

describe('scheduled from the declaration', () => {
    test('the live bridge definition declares kickoff Monday 08:30 and retro Friday 17:00', () => {
        const bridge = getAgent('bridge');
        expect(bridge.watercooler).toBeUndefined();
        expect(scheduleEntries(bridge)).toEqual([
            { cron: '30 8 * * 1', task: 'watercooler-kickoff' },
            { cron: '0 17 * * 5', task: 'watercooler-retro' },
            { cron: '0 9 1 * *', task: 'memory-review' }, // 2026-12-08, #95 phase 2
        ]);
    });

    test('the retro comes before story-bot\'s Friday draft, which reads it (#14)', () => {
        const draft = getAgent('story-bot').schedule.cron;
        const retro = scheduleEntries(getAgent('bridge')).find(e => e.task === 'watercooler-retro').cron;
        const hour = c => Number(c.split(' ')[1]);
        expect(draft.split(' ')[4]).toBe(retro.split(' ')[4]);
        expect(hour(retro)).toBeLessThan(hour(draft));
    });

    test('scheduleEntries: one schedule, a map, both, neither', () => {
        expect(scheduleEntries({ schedule: { cron: 'a', task: 't' } })).toEqual([{ cron: 'a', task: 't' }]);
        expect(scheduleEntries({ schedules: { t1: 'a', t2: 'b' } })).toEqual([{ cron: 'a', task: 't1' }, { cron: 'b', task: 't2' }]);
        expect(scheduleEntries({ schedule: { cron: 'a', task: 't' }, schedules: { u: 'b' } })).toHaveLength(2);
        expect(scheduleEntries({ schedule: null })).toEqual([]);
        expect(scheduleEntries(null)).toEqual([]);
    });

    test('the agent surface reports both jobs, registered only when every one is', () => {
        const row = describeSchedule({ id: 'bridge', channel: 'C1', schedules: { 'watercooler-kickoff': '30 8 * * 1', 'watercooler-retro': '0 17 * * 5' } });
        expect(row).toMatchObject({ registered: true, task: 'watercooler-kickoff, watercooler-retro', kind: 'deterministic' });
        const bad = describeSchedule({ id: 'x', channel: 'C1', schedules: { 'watercooler-retro': '0 17 * * 5', 'no-such-task': '0 1 * * *' } });
        expect(bad.registered).toBe(false);
        expect(bad.reason).toContain('no-such-task');
    });
});

describe('the on-demand words run the standup they name', () => {
    const ctx = () => ({ reply: async () => {}, inBridgeChannel: true, agentId: 'bridge', msgTs: '1', slack: { chat: {} } });

    test.each([['kickoff standup', 'kickoff'], ['retro standup', 'retro']])('`ASK: %s` runs a %s', async (q, type) => {
        expect(await answerBuiltin(q, ctx())).toBe(true);
        // Negative control: the old built-in called runStandup(slack) with no type, which
        // runStandup turns into its default, a retro, whatever was asked.
        expect(spy.mock.calls[0][2]).toBe(type);
    });
});
