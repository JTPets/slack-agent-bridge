/**
 * tests/sqtools-alert-ids.test.js
 *
 * WORK-TODO #93 parts 1 and 2, against the real intake, verb and buttons on temp state
 * files (only Slack is a double):
 *   1. SqTools' nightly mails share their first 6 Gmail-id characters, so the shown id
 *      was ambiguous and the typed `ASK: ack <id> close` refused. The shown id is now the
 *      shortest prefix unique among the recorded alerts, and typing it works.
 *   2. Three daily subjects arrived as "Unrecognised SqTools alert" (needs the owner).
 */

'use strict';

// A synthetic sender, never the owner's real address (nightly security review 2026-12-09).
const savedAlertSenders = process.env.SQTOOLS_ALERT_SENDERS;
process.env.SQTOOLS_ALERT_SENDERS = 'alerts@sqtools.example';
afterAll(() => {
    if (savedAlertSenders === undefined) delete process.env.SQTOOLS_ALERT_SENDERS;
    else process.env.SQTOOLS_ALERT_SENDERS = savedAlertSenders;
});

const fs = require('fs');
const os = require('os');
const path = require('path');

const intake = require('../lib/sqtools-alert-intake');
const ack = require('../lib/sqtools-alert-ack');
const alerts = require('../lib/sqtools-alerts');

const FROM = 'JT Pets - SqTools Alerts <alerts@sqtools.example>';
const NOW = new Date('2026-12-06T14:00:00Z');
// Two ids sharing their first 6 characters, as 2026-12-06's `1a2496` did.
const JOB = '1a2496aa11bb22cc';
const SYNC = '1a2496f0e1d2c3b4';

const mail = (id, subject) => ({ id, from: FROM, subject, body: '', date: '2026-12-06T13:00:00Z' });

let dir;
let stateFile;
let posts;
const slack = { chat: { postMessage: async (a) => { posts.push(a); return { ok: true }; } } };

beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sqtools-ids-'));
    stateFile = path.join(dir, 'sqtools-alerts.json');
    posts = [];
    await intake.processSqToolsAlerts({
        emails: [mail(JOB, '[SqTools] ALERT: Job FAILED: nightly backup'), mail(SYNC, '[SqTools] ALERT: Sync Partial Failure')],
        slack, channelId: 'C_SEC', now: NOW, stateFile,
    });
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe('part 1: the shown id is unique', () => {
    test('shortId lengthens past 6 only as far as needed', () => {
        expect(ack.shortId(JOB, [JOB, SYNC])).toBe('1a2496a');
        expect(ack.shortId(SYNC, [JOB, SYNC])).toBe('1a2496f');
        expect(ack.shortId(JOB, ['zz9999'])).toBe('1a2496');
        expect(ack.shortId(JOB)).toBe('1a2496');
        expect(ack.shortId(null)).toBe('------');
        // an id that is itself a prefix of another is shown whole
        expect(ack.shortId('abcdef', ['abcdef', 'abcdefg'])).toBe('abcdef');
    });

    test('the post and its buttons show the unique ids, never the shared 6', () => {
        const { text, blocks } = posts[0];
        expect(text).toContain('`1a2496a`');
        expect(text).toContain('`1a2496f`');
        expect(text).not.toContain('`1a2496`');
        const labels = blocks.filter((b) => b.type === 'actions').flatMap((b) => b.elements.map((e) => e.text.text));
        expect(labels).toContain('Close today 1a2496a');
        expect(labels).toContain('Silence 1a2496f');
    });

    test('typing the shown id acknowledges that alert (negative control: the shared 6 is refused)', async () => {
        const refused = await ack.handleAck({ args: '1a2496 close', now: NOW, stateFile });
        expect(refused.ok).toBe(false);
        expect(refused.text).toContain('matches 2 alerts');

        const listed = await ack.handleAck({ args: '', now: NOW, stateFile });
        expect(listed.text).toContain('`1a2496a`');

        const done = await ack.handleAck({ args: '1a2496a close', now: NOW, stateFile, userId: 'U1' });
        expect(done.ok).toBe(true);
        expect(done.text).toContain('`1a2496a`');
        const rec = intake.readState(stateFile).recent.find((r) => r.id === JOB);
        expect(rec.ack.state).toBe('closed');
    });

    test('a prefix shared with an alert that no longer waits picks the one that does', () => {
        const state = { recent: [
            { id: JOB, needsAck: true, ack: null },
            { id: SYNC, needsAck: true, ack: { state: 'silenced' } },
        ] };
        expect(ack.findAlert(state, '1a2496').record.id).toBe(JOB);
        state.recent[1].ack = null;
        expect(ack.findAlert(state, '1a2496').record).toBeNull();
    });
});

describe('part 2: the daily subjects are recognised', () => {
    const kind = (subject) => alerts.classify({ subject }).kind;

    test.each([
        ['[SqTools] Daily report — JT Pets: Min Stock Auto-Adjustment: 3 reduced, 1 increased', 'min_stock_adjusted', 'info'],
        ['[SqTools] ALERT: Daily report — JT Pets: Min Stock Auto-Adjustment: 3 reduced, 1 increased', 'min_stock_adjusted', 'info'],
        ['[SqTools] Daily report: Loyalty: 2 new item(s) not in any offer', 'loyalty_coverage_gap', 'review'],
        ['[SqTools] ALERT: Daily report: Loyalty: 2 new item(s) not in any offer', 'loyalty_coverage_gap', 'review'],
        ['[SqTools] ALERT: Kibble Chicken 5kg went below zero (-2)', 'below_zero', 'info'],
        ['[SqTools] Kibble Chicken 5kg went below zero (-1)', 'below_zero', 'info'],
    ])('%s', (subject, k, severity) => {
        const c = alerts.classify({ subject });
        expect(c).toMatchObject({ kind: k, severity });
        expect(c.needsAck).toBe(severity === 'review');
    });

    test('an unknown subject is still surfaced as unrecognised, with or without the prefix', () => {
        expect(kind('[SqTools] ALERT: Something brand new')).toBe('unrecognised');
        expect(kind('[SqTools] Daily report: Something brand new')).toBe('unrecognised');
        expect(alerts.classify({ subject: '[SqTools] ALERT: Something brand new' }).needsAck).toBe(true);
    });

    test('the catalogue moved out keeps every kind reachable through lib/sqtools-alerts.js', () => {
        const catalogue = require('../lib/sqtools-alert-catalogue');
        expect(alerts.KINDS).toBe(catalogue.KINDS);
        expect(alerts.SEVERITY).toBe(catalogue.SEVERITY);
        expect(new Set(alerts.KINDS.map((k) => k.kind)).size).toBe(alerts.KINDS.length);
    });
});

describe('nightly security review 2026-12-09', () => {
    test('a shared prefix that falls back to the open alert NAMES it; silence through the fallback is refused', async () => {
        await ack.handleAck({ args: '1a2496f silence', now: NOW, stateFile, userId: 'U1' });
        const silenced = await ack.handleAck({ args: '1a2496 silence', now: NOW, stateFile, userId: 'U1' });
        expect(silenced.ok).toBe(false);
        expect(silenced.text).toMatch(/matches 2 alerts.*exact id: `1a2496a`/);
        expect(intake.readState(stateFile).recent.find((r) => r.id === JOB).ack).toBeNull();
        const closed = await ack.handleAck({ args: '1a2496 close', now: NOW, stateFile, userId: 'U1' });
        expect(closed.ok).toBe(true);
        expect(closed.text).toMatch(/`1a2496` matches 2 alerts; this is the one still open: Job FAILED: nightly backup/);
    });

    test('a subject carrying Slack control text is shown literally', async () => {
        const out = [];
        const own = path.join(dir, 'escape.json');
        await intake.processSqToolsAlerts({
            emails: [mail('ffee0011', '[SqTools] ALERT: Job FAILED: <!channel> see <https://evil.example|your bank>')],
            slack: { chat: { postMessage: async (a) => { out.push(a); return { ok: true }; } } }, channelId: 'C_SEC', now: NOW, stateFile: own,
        });
        expect(out[0].text).not.toMatch(/<!channel>|<https:/);
        expect(out[0].text).toContain('&lt;!channel&gt;');
        const listed = await ack.handleAck({ args: '', now: NOW, stateFile: own });
        expect(listed.text).not.toContain('<!channel>');
    });

    test('no test file carries the owner\'s real address', () => {
        const real = ['jtpets', 'jtpets.ca'].join('@');
        const dirTests = path.join(__dirname);
        const hits = fs.readdirSync(dirTests).filter((f) => f.endsWith('.js'))
            .filter((f) => fs.readFileSync(path.join(dirTests, f), 'utf8').includes(real));
        expect(hits).toEqual([]);
    });
});
