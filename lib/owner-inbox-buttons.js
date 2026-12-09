'use strict';

/**
 * lib/owner-inbox-buttons.js
 *
 * WORK-TODO #96 phase 1: what a press on an owner-inbox card does, over the Socket Mode
 * `interactive` seam (lib/socket-routing.js), like the SqTools alert and bot-memory
 * buttons. Every decision runs through the module that owns it today, so nothing here
 * is a second copy:
 *
 *   Approve     lib/approval-queue.js approveTask, then the task is posted to its agent's
 *               channel through lib/conversation-builtins.js postApproved (the ledger, #81),
 *               exactly what a typed `ASK: approve <id>` does.
 *   Reject      lib/approval-queue.js rejectTask.
 *   Done        the item is resolved.
 *   Snooze      the item is hidden for 7 days and comes back in a new batch.
 *
 * A press is allowlist-gated (the same isUserAuthorized as everything else), acknowledged
 * first, and the DM is then re-rendered from the store (lib/owner-inbox.js refresh), so
 * the pressed item shows what happened. Never rejects.
 *
 * LOGIC CHANGE 2026-12-09: new file.
 */

const defaultStore = require('./owner-inbox-store');
const cards = require('./owner-inbox-cards');
const { SNOOZE_MS } = require('./owner-inbox');
const { formatTimestamp } = require('./time-format');

const isInboxAction = (body) => cards.readAction(body) !== null;

/**
 * Carry out one press. Returns { ok, text }.
 * @param {object} d - { store, queue, postApproved, slack, postToOps }
 */
async function apply(action, key, userId, nowMs, d) {
    const item = d.store.get(key);
    if (!item) return { ok: false, text: 'That item is no longer in the inbox; nothing changed' };
    if (item.status === 'resolved') return { ok: false, text: `Already decided: ${item.outcome}` };
    const by = `by <@${userId}> at ${formatTimestamp(new Date(nowMs))}`;

    if (action === 'approve' || action === 'reject') {
        if (item.kind !== 'approval') return { ok: false, text: 'That button does not belong to this item' };
        const id = key.slice('approval:'.length);
        if (action === 'reject') {
            const r = d.queue.rejectTask(id, userId, 'rejected from the owner inbox');
            if (!r.success) return { ok: false, text: `Not rejected: ${r.error}` };
            d.store.resolve(key, `Rejected ${by}`, nowMs);
            return { ok: true, text: 'Rejected' };
        }
        const r = d.queue.approveTask(id, userId);
        if (!r.success) return { ok: false, text: `Not approved: ${r.error}` };
        const posted = await d.postApproved(r.task, { slack: d.slack, postToOps: d.postToOps });
        const where = r.task.targetChannel ? ` and posted to <#${r.task.targetChannel}>` : '';
        d.store.resolve(key, posted ? `Approved${where} ${by}` : `Approved ${by}, but it has no channel to run in; see #sqtools-ops`, nowMs);
        if (!posted) await d.postToOps(`:warning: Approved task \`${id}\` has no target channel or message, so nothing will run it.`);
        return { ok: posted, text: posted ? 'Approved' : 'Approved, but not posted' };
    }
    if (action === 'done') {
        d.store.resolve(key, `Done ${by}`, nowMs);
        return { ok: true, text: 'Done' };
    }
    const r = d.store.snooze(key, nowMs + SNOOZE_MS, nowMs);
    return r.ok ? { ok: true, text: 'Snoozed for 7 days' } : { ok: false, text: `Not snoozed: ${r.reason}` };
}

/**
 * Handle one press. Acknowledges first (Slack's three-second window).
 *
 * @param {{ ack: Function, body: object }} envelope
 * @param {object} deps - isAuthorized, slack, postEphemeral, notify (ops), store, queue,
 *   postApproved, now
 * @returns {Promise<{ ok: boolean, reason: string }>} Never rejects.
 */
async function handleInboxAction({ ack, body }, deps = {}) {
    const { isAuthorized, slack, postEphemeral, logger = console } = deps;
    const notify = deps.notify || (async () => {});
    try { await ack(); } catch (err) { logger.error(`[owner-inbox] Failed to acknowledge: ${err.message}`); }
    const userId = (body && body.user && body.user.id) || '';
    const channel = (body && body.channel && body.channel.id) || (body && body.container && body.container.channel_id) || null;
    const reply = async (text) => {
        try {
            if (!postEphemeral || !channel || !userId) throw new Error('no channel or user to reply to');
            await postEphemeral({ channel, user: userId, text });
        } catch (err) {
            logger.error(`[owner-inbox] Could not reply to the presser: ${err.message}`);
            await Promise.resolve(notify(`:warning: An owner-inbox press got no reply (${err.message}). Its outcome: ${text}`)).catch(() => {});
        }
    };
    try {
        const pressed = cards.readAction(body);
        if (!pressed) return { ok: false, reason: 'not_ours' };
        if (typeof isAuthorized !== 'function' || !isAuthorized(userId)) {
            await reply(':x: You are not on the bridge allowlist (ALLOWED_USER_IDS); nothing was changed.');
            return { ok: false, reason: 'unauthorized' };
        }
        const store = deps.store || defaultStore;
        const nowMs = deps.now ? deps.now() : Date.now();
        const out = await apply(pressed.action, pressed.key, userId, nowMs, {
            store,
            queue: deps.queue || require('./approval-queue'),
            postApproved: deps.postApproved || require('./conversation-builtins').postApproved,
            slack,
            postToOps: notify,
        });
        if (!out.ok) await reply(`:x: ${out.text}.`);
        const message = body.message && body.message.ts && channel ? { channel, ts: body.message.ts } : null;
        if (message) {
            try {
                await require('./owner-inbox').createOwnerInbox({ slack, ownerId: userId, store }).refresh(message);
            } catch (err) {
                await reply(`${out.text}. _(The message could not be updated: ${err.message}.)_`);
            }
        }
        return { ok: out.ok, reason: out.ok ? 'done' : 'refused' };
    } catch (err) {
        logger.error(`[owner-inbox] Button press failed: ${err.message}`);
        await reply(`:x: That press failed (${err.message}); \`ASK: pending approvals\` still lists the queue.`);
        return { ok: false, reason: 'error' };
    }
}

module.exports = { isInboxAction, handleInboxAction, apply };
