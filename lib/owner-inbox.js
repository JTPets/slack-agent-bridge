'use strict';

/**
 * lib/owner-inbox.js
 *
 * WORK-TODO #96 phase 1 (owner, 2026-12-09: "we need to start pointing tasks into a
 * single thread or window for me - today everything is scattered around to rooms i
 * rarely read"; ping path chosen the same day: a Slack DM from the bot).
 *
 * Everything that needs the owner becomes an item in lib/owner-inbox-store.js, and
 * items reach him as ONE batch DM from the bot, which is also the ping. So he is pinged
 * at most once per PING_GAP_MS (4 h), and never between QUIET_FROM and QUIET_UNTIL
 * Toronto time: items that arrive meanwhile wait and go out together. An item marked
 * critical skips the 4-hour wait, never the night. A press on a card edits that DM, and
 * an edit does not notify.
 *
 * Phase 1 sources: the approval queue (every pending task gets a card; one decided by a
 * typed `ASK: approve`/`reject` is closed on its card at the next tick) and HIGH owner
 * notices (lib/high-digest.js offers them here instead of posting them to #sqtools-ops).
 *
 * LOGIC CHANGE 2026-12-09: new file. tick() never throws; a failure is posted to
 * #sqtools-ops through `notify` and the items stay for the next tick.
 */

const defaultStore = require('./owner-inbox-store');
const cards = require('./owner-inbox-cards');
const { zonedParts } = require('./time-format');

const PING_GAP_MS = 4 * 3600 * 1000;
const QUIET_FROM = 21;
const QUIET_UNTIL = 7;
const ZONE = 'America/Toronto';
const SNOOZE_MS = 7 * 24 * 3600 * 1000;

/** True between QUIET_FROM and QUIET_UNTIL Toronto time. Pure. */
function isQuietHours(nowMs) {
    const { hour } = zonedParts(new Date(nowMs), ZONE);
    return hour >= QUIET_FROM || hour < QUIET_UNTIL;
}

/** Whether a batch may go out now, and why not. Pure. */
function pingVerdict({ items, lastPingAt, nowMs }) {
    if (!items.length) return { send: false, reason: 'nothing waiting' };
    if (isQuietHours(nowMs)) return { send: false, reason: 'quiet hours' };
    const since = lastPingAt ? nowMs - Date.parse(lastPingAt) : Infinity;
    if (since < PING_GAP_MS && !items.some((i) => i.critical)) return { send: false, reason: 'pinged under 4 hours ago' };
    return { send: true, reason: 'due' };
}

/** The card line for an approval-queue task. Pure. */
function approvalItem(task) {
    const where = task.targetChannel ? ` for <#${task.targetChannel}>` : '';
    return {
        key: `approval:${task.id}`,
        kind: 'approval',
        meta: `\`${task.id}\` from ${task.source}${where}`,
        text: String(task.taskMessage || '').slice(0, 600),
    };
}

/**
 * @param {object} deps
 * @param {object} deps.slack - Slack Web client (conversations.open, chat.postMessage, chat.update)
 * @param {string} deps.ownerId - who the batch DM goes to
 * @param {Function} [deps.notify] - async (text) posts to #sqtools-ops
 * @param {object} [deps.store] - lib/owner-inbox-store.js
 * @param {object} [deps.queue] - { getPendingTasks, getTaskById } (lib/approval-queue.js)
 * @param {Function} [deps.now] - () => ms
 */
function createOwnerInbox({ slack, ownerId, notify = async () => {}, store = defaultStore,
    queue = require('./approval-queue'), now = Date.now }) {

    /** Add one item; never throws. */
    function offer(item) {
        try {
            return store.add(item, now());
        } catch (err) {
            return { added: false, reason: `the inbox could not be written: ${err.message}` };
        }
    }

    /** Re-render one batch DM from the store. */
    async function refresh(message) {
        const items = store.onMessage(message.ts);
        if (!items.length) return false;
        await slack.chat.update({ channel: message.channel, ts: message.ts, ...cards.renderMessage(items) });
        return true;
    }

    /** Card every pending approval; close the cards of approvals decided elsewhere. */
    async function syncApprovals() {
        const pending = queue.getPendingTasks();
        const pendingIds = new Set(pending.map((t) => `approval:${t.id}`));
        for (const task of pending) {
            if (!store.get(`approval:${task.id}`)) store.add(approvalItem(task), now());
        }
        const touched = new Map();
        for (const item of store.openWithPrefix('approval:')) {
            if (pendingIds.has(item.key)) continue;
            const task = queue.getTaskById(item.key.slice('approval:'.length));
            const outcome = task ? `${task.status === 'approved' ? 'Approved' : 'Rejected'} outside the inbox` : 'No longer in the approval queue';
            const r = store.resolve(item.key, outcome, now());
            const msg = r.ok && (r.item.message || r.item.snoozedFrom);
            if (msg) touched.set(msg.ts, msg);
        }
        for (const msg of touched.values()) await refresh(msg);
    }

    /** Send waiting items as one DM when the ping rules allow it. */
    async function deliver() {
        const waiting = store.undelivered(now());
        const verdict = pingVerdict({ items: waiting, lastPingAt: store.read().lastPingAt, nowMs: now() });
        if (!verdict.send) return { sent: false, reason: verdict.reason, waiting: waiting.length };
        const batch = waiting.slice(0, cards.MAX_PER_MESSAGE);
        const opened = await slack.conversations.open({ users: ownerId });
        const channel = opened.channel.id;
        const shown = batch.map((i) => ({ ...i, message: { channel, ts: '', index: 0 } }));
        const res = await slack.chat.postMessage({
            channel, unfurl_links: false, ...cards.renderMessage(shown, { more: waiting.length - batch.length }),
        });
        store.attach(batch.map((i) => i.key), { channel, ts: res.ts }, now());
        return { sent: true, count: batch.length, waiting: waiting.length - batch.length };
    }

    /** One pass: sync the sources, then deliver. Never throws. */
    async function tick() {
        if (!ownerId) return { sent: false, reason: 'no owner id' };
        try {
            await syncApprovals();
            return await deliver();
        } catch (err) {
            await Promise.resolve(notify(`:x: The owner inbox could not deliver (${err.message}); its items are kept for the next try.`)).catch(() => {});
            return { sent: false, reason: 'error', error: err.message };
        }
    }

    return { offer, refresh, syncApprovals, deliver, tick };
}

/**
 * `ASK: ping test`: one DM from the bot to whoever typed it, so the owner can check that
 * his phone alerts for it before relying on the inbox (the path he chose, 2026-12-09).
 * @returns {Promise<{ ok: boolean, text: string }>}
 */
async function handlePingTest(ctx = {}) {
    const { sendDM } = require('./slack-web');
    if (!ctx.slack || !ctx.userId) return { ok: false, text: 'No Slack client or user to ping; nothing was sent.' };
    const sent = await sendDM(ctx.slack, ctx.userId,
        ':bell: Test ping from the bridge. If your phone alerted for this DM, the owner inbox will reach you here: '
        + 'one message at most every 4 hours, none between 9 PM and 7 AM.', 'owner-inbox');
    return sent
        ? { ok: true, text: ':bell: Sent you a DM from the bot. Did your phone alert? If not, check Slack\'s mobile notification setting for DMs.' }
        : { ok: false, text: ':x: The test DM could not be sent; see the bridge log.' };
}

/** OWNER_INBOX_INTERVAL_MS; 0 turns the inbox off. */
function intervalFromEnv(env = process.env) {
    const v = parseInt(env.OWNER_INBOX_INTERVAL_MS, 10);
    return Number.isFinite(v) && v >= 0 ? v : 300000;
}

module.exports = {
    createOwnerInbox, pingVerdict, isQuietHours, approvalItem, intervalFromEnv, handlePingTest,
    PING_GAP_MS, QUIET_FROM, QUIET_UNTIL, SNOOZE_MS,
};
