'use strict';

/**
 * WORK-TODO #96 phase 1: the owner inbox. Real store, real approval queue and real
 * bot-task ledger on temp files; only Slack is a double. Fixtures: tests/helpers/owner-inbox-fixtures.js
 */

const fs = require('fs');
const path = require('path');

const store = require('../lib/owner-inbox-store');
const cards = require('../lib/owner-inbox-cards');
const inboxMod = require('../lib/owner-inbox');
const approvalQueue = require('../lib/approval-queue');
const highNotices = require('../lib/high-notices');
const { createHighDigest } = require('../lib/high-digest');
const { MORNING, OWNER, fakeSlack, queueOne, useOwnerInboxFixtures } = require('./helpers/owner-inbox-fixtures');

const { createOwnerInbox, pingVerdict, isQuietHours, PING_GAP_MS } = inboxMod;

const fx = useOwnerInboxFixtures();
let clock;
beforeEach(() => { clock = MORNING; });
describe('the store: one card per thing', () => {
    test('an open key is counted again, never added twice; a decided key is never re-offered', () => {
        expect(store.add({ key: 'notice:a', kind: 'notice', text: 'x' }, clock).added).toBe(true);
        expect(store.add({ key: 'notice:a', kind: 'notice', text: 'x' }, clock)).toEqual({ added: false, reason: 'already in the inbox' });
        expect(store.get('notice:a').seen).toBe(2);
        store.resolve('notice:a', 'Done', clock);
        expect(store.add({ key: 'notice:a', kind: 'notice', text: 'x' }, clock).added).toBe(false);
        expect(store.undelivered(clock)).toEqual([]);
    });

    test('a snoozed item is held until its date, then waiting again', () => {
        store.add({ key: 'notice:a', kind: 'notice', text: 'x' }, clock);
        store.attach(['notice:a'], { channel: 'D', ts: '1.1' }, clock);
        expect(store.snooze('notice:a', clock + 1000, clock).ok).toBe(true);
        expect(store.undelivered(clock)).toEqual([]);
        expect(store.undelivered(clock + 1000).map((i) => i.key)).toEqual(['notice:a']);
        expect(store.onMessage('1.1').map((i) => i.key)).toEqual(['notice:a']); // still shown on its old DM
    });

    test('an unreadable file throws rather than being overwritten', () => {
        fs.writeFileSync(path.join(fx.dir, 'owner-inbox.json'), '{ not json');
        expect(() => store.add({ key: 'k', kind: 'notice' }, clock)).toThrow();
        expect(fs.readFileSync(path.join(fx.dir, 'owner-inbox.json'), 'utf8')).toBe('{ not json');
    });
});

describe('the ping rules', () => {
    const item = { key: 'k', critical: false };
    test('quiet hours are 21:00-07:00 Toronto in both DST phases', () => {
        expect(isQuietHours(MORNING)).toBe(false);
        expect(isQuietHours(Date.parse('2026-12-10T02:30:00Z'))).toBe(true); // 21:30 EST
        expect(isQuietHours(Date.parse('2026-07-09T10:30:00Z'))).toBe(true); // 06:30 EDT
        expect(isQuietHours(Date.parse('2026-07-09T11:30:00Z'))).toBe(false); // 07:30 EDT
    });

    test('at most one ping per 4 hours; a critical item skips the gap but not the night', () => {
        const last = new Date(MORNING - PING_GAP_MS + 60000).toISOString();
        expect(pingVerdict({ items: [item], lastPingAt: last, nowMs: MORNING }).send).toBe(false);
        expect(pingVerdict({ items: [item], lastPingAt: last, nowMs: MORNING + 60000 }).send).toBe(true);
        expect(pingVerdict({ items: [{ ...item, critical: true }], lastPingAt: last, nowMs: MORNING }).send).toBe(true);
        expect(pingVerdict({ items: [{ ...item, critical: true }], lastPingAt: null, nowMs: Date.parse('2026-12-10T03:00:00Z') }).send).toBe(false);
        expect(pingVerdict({ items: [], lastPingAt: null, nowMs: MORNING }).send).toBe(false);
    });
});

describe('the inbox: approvals reach the owner as one DM', () => {
    test('pending approvals become ONE batch DM to the owner; a second tick sends nothing', async () => {
        const slack = fakeSlack();
        const ids = [queueOne(), queueOne('decomposer')];
        const inbox = createOwnerInbox({ slack, ownerId: OWNER, now: () => clock });
        const r = await inbox.tick();
        expect(r).toMatchObject({ sent: true, count: 2 });
        expect(slack.calls.opens).toEqual([{ users: OWNER }]);
        expect(slack.calls.posts).toHaveLength(1);
        const post = slack.calls.posts[0];
        expect(post.text).toBe('2 things need you');
        const actionRows = post.blocks.filter((b) => b.type === 'actions');
        expect(actionRows.map((b) => b.block_id)).toEqual(ids.map((id) => `${cards.BLOCK_PREFIX}approval:${id}`));
        clock += PING_GAP_MS * 2;
        expect(await inbox.tick()).toMatchObject({ sent: false, reason: 'nothing waiting' });
        expect(slack.calls.posts).toHaveLength(1);
        expect(store.get(`approval:${ids[0]}`).seen).toBe(1); // polling is not a repeat
    });

    test('a new item inside the 4-hour gap waits, then goes in the next batch', async () => {
        const slack = fakeSlack();
        queueOne();
        const inbox = createOwnerInbox({ slack, ownerId: OWNER, now: () => clock });
        await inbox.tick();
        queueOne();
        clock += 3600000;
        expect(await inbox.tick()).toMatchObject({ sent: false, reason: 'pinged under 4 hours ago', waiting: 1 });
        clock += PING_GAP_MS;
        expect(await inbox.tick()).toMatchObject({ sent: true, count: 1 });
        expect(slack.calls.posts).toHaveLength(2);
    });

    test('a batch holds at most MAX_PER_MESSAGE items and says how many wait', async () => {
        const slack = fakeSlack();
        for (let i = 0; i < cards.MAX_PER_MESSAGE + 2; i++) queueOne();
        const r = await createOwnerInbox({ slack, ownerId: OWNER, now: () => clock }).tick();
        expect(r).toMatchObject({ sent: true, count: cards.MAX_PER_MESSAGE, waiting: 2 });
        expect(slack.calls.posts[0].blocks.length).toBeLessThanOrEqual(50);
        expect(JSON.stringify(slack.calls.posts[0].blocks)).toContain('2 more waiting');
    });

    test('an approval decided by a typed verb is closed on its card at the next tick', async () => {
        const slack = fakeSlack();
        const id = queueOne();
        const inbox = createOwnerInbox({ slack, ownerId: OWNER, now: () => clock });
        await inbox.tick();
        approvalQueue.rejectTask(id, OWNER, 'typed');
        await inbox.tick();
        expect(store.get(`approval:${id}`)).toMatchObject({ status: 'resolved', outcome: 'Rejected outside the inbox' });
        expect(slack.calls.updates).toHaveLength(1);
        expect(slack.calls.updates[0].blocks.some((b) => b.type === 'actions')).toBe(false);
    });

    test('task text is escaped on the card, so a model cannot write a mention or a link', async () => {
        const slack = fakeSlack();
        approvalQueue.queueTask({ source: 'high-digest', targetChannel: 'C1', taskMessage: 'TASK: hi <!channel> <https://x.example|click>\nINSTRUCTIONS: x' });
        await createOwnerInbox({ slack, ownerId: OWNER, now: () => clock }).tick();
        const body = JSON.stringify(slack.calls.posts[0].blocks);
        expect(body).not.toContain('<!channel>');
        expect(body).toContain('&lt;!channel&gt;');
    });

    test('a failure is reported to ops and keeps the items; no owner id does nothing', async () => {
        const slack = fakeSlack();
        slack.chat.postMessage.mockRejectedValueOnce(new Error('channel_not_found'));
        const notify = jest.fn(async () => true);
        queueOne();
        const inbox = createOwnerInbox({ slack, ownerId: OWNER, notify, now: () => clock });
        expect(await inbox.tick()).toMatchObject({ sent: false, reason: 'error' });
        expect(notify.mock.calls[0][0]).toMatch(/owner inbox could not deliver \(channel_not_found\)/);
        expect(await inbox.tick()).toMatchObject({ sent: true, count: 1 });
        expect(await createOwnerInbox({ slack, ownerId: '' }).tick()).toEqual({ sent: false, reason: 'no owner id' });
    });
});

describe('the HIGH digest offers notices to the inbox', () => {
    const diagnose = async () => ({ proposals: [], error: null });

    test('with the inbox on, notices become inbox items and nothing is posted to ops', async () => {
        highNotices.record('ACTION REQUIRED: add FOO to .env', { now: clock });
        const notify = jest.fn(async () => true);
        const inbox = createOwnerInbox({ slack: fakeSlack(), ownerId: OWNER, now: () => clock });
        const r = await createHighDigest({ notify, bridgeChannelId: 'C', diagnose, inbox }).tick();
        expect(r).toMatchObject({ posted: true, inbox: true });
        expect(notify).not.toHaveBeenCalled();
        expect(store.undelivered(clock).map((i) => i.text)).toEqual(['ACTION REQUIRED: add FOO to .env']);
        expect(highNotices.undigested()).toEqual([]);
    });

    test('an inbox that cannot be written falls back to the ops digest (negative control for the line above)', async () => {
        highNotices.record('ACTION REQUIRED: add FOO to .env', { now: clock });
        fs.writeFileSync(path.join(fx.dir, 'owner-inbox.json'), '{ broken');
        const notify = jest.fn(async () => true);
        const inbox = createOwnerInbox({ slack: fakeSlack(), ownerId: OWNER, now: () => clock });
        const r = await createHighDigest({ notify, bridgeChannelId: 'C', diagnose, inbox }).tick();
        expect(r).toMatchObject({ posted: true, inbox: false });
        expect(notify.mock.calls[0][0]).toMatch(/Owner notices \(1\)/);
    });
});

describe('`ASK: ping`', () => {
    test('DMs whoever typed it and says so; no Slack sends nothing', async () => {
        const slack = fakeSlack();
        const r = await inboxMod.handlePingTest({ slack, userId: OWNER });
        expect(r.ok).toBe(true);
        expect(slack.calls.opens).toEqual([{ users: OWNER }]);
        expect(slack.calls.posts[0].text).toMatch(/Test ping from the bridge/);
        expect((await inboxMod.handlePingTest({})).ok).toBe(false);
    });

    test('is a registered verb', () => {
        const router = require('../lib/command-router');
        const table = router.COMMANDS || router.COMMAND_TABLE || router.commands;
        expect(table && table.ping).toBeTruthy();
    });
});
