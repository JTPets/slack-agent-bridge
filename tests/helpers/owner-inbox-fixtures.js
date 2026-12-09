'use strict';

/**
 * WORK-TODO #96: what the two owner-inbox suites share. A temp dir per test holding the
 * REAL inbox store, approval queue, bot-task ledger and HIGH-notice store; a Slack double;
 * a queued approval; and an inbox button press.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

const store = require('../../lib/owner-inbox-store');
const cards = require('../../lib/owner-inbox-cards');
const approvalQueue = require('../../lib/approval-queue');
const botTaskLedger = require('../../lib/bot-task-ledger');
const highNotices = require('../../lib/high-notices');

// 2026-12-09 15:00 UTC = 10:00 Toronto (EST).
const MORNING = Date.parse('2026-12-09T15:00:00Z');
const OWNER = 'UOWNER';
const TASK = 'TASK: Fix the thing\nINSTRUCTIONS: do it';

function fakeSlack() {
    const calls = { posts: [], updates: [], opens: [], ephemerals: [] };
    let n = 0;
    return {
        calls,
        conversations: { open: jest.fn(async (args) => { calls.opens.push(args); return { channel: { id: 'DOWNER' } }; }) },
        chat: {
            postMessage: jest.fn(async (args) => { calls.posts.push(args); n += 1; return { ts: `100.${n}`, channel: args.channel }; }),
            update: jest.fn(async (args) => { calls.updates.push(args); return { ok: true }; }),
            postEphemeral: jest.fn(async (args) => { calls.ephemerals.push(args); return { ok: true }; }),
        },
    };
}

function queueOne(source = 'high-digest') {
    const r = approvalQueue.queueTask({ source, targetChannel: 'CBRIDGE', targetAgent: 'bridge', taskMessage: TASK });
    expect(r.queued).toBe(true);
    return r.id;
}

function press(action, key, user = OWNER, ts = '100.1') {
    return {
        ack: jest.fn(async () => {}),
        body: {
            type: 'block_actions', user: { id: user }, channel: { id: 'DOWNER' }, message: { ts },
            actions: [{ action_id: `${cards.ACTION_PREFIX}${action}`, value: key }],
        },
    };
}

/** Registers beforeEach/afterEach; returns live getters for the temp dir. */
function useOwnerInboxFixtures() {
    const state = { dir: null };
    beforeEach(() => {
        state.dir = fs.mkdtempSync(path.join(os.tmpdir(), 'owner-inbox-'));
        store.init({ file: path.join(state.dir, 'owner-inbox.json') });
        approvalQueue.init({ queueFile: path.join(state.dir, 'approval-queue.json') });
        botTaskLedger.init({ file: path.join(state.dir, 'bot-task-posts.json') });
        highNotices.init({ file: path.join(state.dir, 'high-notices.json') });
        jest.spyOn(console, 'log').mockImplementation(() => {});
    });
    afterEach(() => {
        jest.restoreAllMocks();
        fs.rmSync(state.dir, { recursive: true, force: true });
    });
    return state;
}

module.exports = { MORNING, OWNER, TASK, fakeSlack, queueOne, press, useOwnerInboxFixtures };
