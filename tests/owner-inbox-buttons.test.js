'use strict';

/**
 * WORK-TODO #96 phase 1: the owner inbox buttons. Real store, real approval queue and real
 * bot-task ledger on temp files; only Slack is a double. Fixtures: tests/helpers/owner-inbox-fixtures.js
 */

const fs = require('fs');
const path = require('path');

const store = require('../lib/owner-inbox-store');
const buttons = require('../lib/owner-inbox-buttons');
const approvalQueue = require('../lib/approval-queue');
const botTaskLedger = require('../lib/bot-task-ledger');
const { createOwnerInbox } = require('../lib/owner-inbox');
const { MORNING, OWNER, TASK, fakeSlack, queueOne, press, useOwnerInboxFixtures } = require('./helpers/owner-inbox-fixtures');

useOwnerInboxFixtures();
let clock;
beforeEach(() => { clock = MORNING; });

describe('the buttons', () => {
    async function delivered() {
        const slack = fakeSlack();
        const id = queueOne();
        await createOwnerInbox({ slack, ownerId: OWNER, now: () => clock }).tick();
        return { slack, id, key: `approval:${id}` };
    }
    const deps = (slack, extra = {}) => ({
        isAuthorized: (u) => u === OWNER, slack, postEphemeral: slack.chat.postEphemeral,
        notify: jest.fn(async () => true), now: () => clock, ...extra,
    });

    test('Approve approves, posts the task through the ledger once, and edits the DM; a second press does nothing', async () => {
        const { slack, id, key } = await delivered();
        const env = press('approve', key);
        expect(await buttons.handleInboxAction(env, deps(slack))).toEqual({ ok: true, reason: 'done' });
        expect(env.ack).toHaveBeenCalled();
        expect(approvalQueue.getTaskById(id).status).toBe('approved');
        const taskPosts = slack.calls.posts.filter((p) => p.channel === 'CBRIDGE');
        expect(taskPosts).toHaveLength(1);
        expect(taskPosts[0].text).toBe(TASK);
        expect(await botTaskLedger.lookup('CBRIDGE', taskPosts[0].ts || '100.2')).toBeTruthy();
        expect(store.get(key).outcome).toMatch(/^Approved and posted to <#CBRIDGE> by <@UOWNER>/);
        expect(slack.calls.updates.at(-1).blocks.some((b) => b.type === 'actions')).toBe(false);

        expect(await buttons.handleInboxAction(press('approve', key), deps(slack))).toEqual({ ok: false, reason: 'refused' });
        expect(slack.calls.posts.filter((p) => p.channel === 'CBRIDGE')).toHaveLength(1);
    });

    test('a stranger changes nothing', async () => {
        const { slack, id, key } = await delivered();
        expect(await buttons.handleInboxAction(press('approve', key, 'USTRANGER'), deps(slack))).toEqual({ ok: false, reason: 'unauthorized' });
        expect(approvalQueue.getTaskById(id).status).toBe('pending');
        expect(store.get(key).status).toBe('open');
    });

    test('Reject rejects; Done resolves a notice; Snooze hides it and it comes back in a new DM', async () => {
        const { slack, id, key } = await delivered();
        await buttons.handleInboxAction(press('reject', key), deps(slack));
        expect(approvalQueue.getTaskById(id).status).toBe('rejected');
        expect(store.get(key).outcome).toMatch(/^Rejected by/);

        store.add({ key: 'notice:n1', kind: 'notice', text: 'Add FOO to .env' }, clock);
        store.add({ key: 'notice:n2', kind: 'notice', text: 'Renew the domain' }, clock);
        store.attach(['notice:n1', 'notice:n2'], { channel: 'DOWNER', ts: '200.1' }, clock);
        await buttons.handleInboxAction(press('done', 'notice:n1', OWNER, '200.1'), deps(slack));
        expect(store.get('notice:n1').outcome).toMatch(/^Done by/);
        await buttons.handleInboxAction(press('snooze', 'notice:n2', OWNER, '200.1'), deps(slack));
        expect(JSON.stringify(slack.calls.updates.at(-1).blocks)).toContain('Snoozed until');

        const inbox = createOwnerInbox({ slack, ownerId: OWNER, now: () => clock });
        clock += 6 * 24 * 3600000;
        expect((await inbox.tick()).sent).toBe(false);
        clock += 2 * 24 * 3600000;
        expect(await inbox.tick()).toMatchObject({ sent: true, count: 1 });
    });

    test('an approve button on a notice is refused', async () => {
        const slack = fakeSlack();
        store.add({ key: 'notice:n1', kind: 'notice', text: 'x' }, clock);
        expect((await buttons.handleInboxAction(press('approve', 'notice:n1'), deps(slack))).ok).toBe(false);
        expect(store.get('notice:n1').status).toBe('open');
    });

    test('only inbox presses are claimed; the socket routes them first', () => {
        expect(buttons.isInboxAction(press('done', 'k').body)).toBe(true);
        expect(buttons.isInboxAction({ type: 'block_actions', actions: [{ action_id: 'memory_save', value: 'x' }] })).toBe(false);
        expect(buttons.isInboxAction({ type: 'block_actions', actions: [{ action_id: 'inbox_delete', value: 'x' }] })).toBe(false);
        const src = fs.readFileSync(path.join(__dirname, '..', 'lib', 'socket-routing.js'), 'utf8');
        expect(src.indexOf('inboxButtons.isInboxAction')).toBeLessThan(src.indexOf('socialButtons.isSocialInteraction'));
    });
});
