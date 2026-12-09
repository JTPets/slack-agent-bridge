'use strict';

/**
 * lib/memory-buttons.js
 *
 * WORK-TODO #95 phase 2 (owner, 2026-12-06: "suggestion saves for sure!"). The buttons that
 * turn bot-memory proposals into decisions, over the Socket Mode `interactive` seam
 * (lib/socket-routing.js), like the SqTools alert buttons (#78):
 *
 *   Save / Skip            on a suggested save (lib/memory-suggestions.js). Save writes the
 *                          fact through lib/memory-vault.js remember(); Skip records nothing
 *                          in memory. The suggestion is decided in ONE write first, so a
 *                          second press does nothing.
 *   Still true / Forget    on a fact in the monthly still-true post (lib/memory-review.js):
 *                          confirm() or forget() in the vault.
 *
 * A press is allowlist-gated (the same isUserAuthorized as everything else), acknowledged
 * first, and the pressed row on the post is replaced by the outcome. Never rejects.
 *
 * LOGIC CHANGE 2026-12-08: new file.
 *
 * LOGIC CHANGE 2026-12-09 (nightly security review): all four buttons need the memory OWNER
 * (lib/memory-owner.js), not merely the allowlist, and a press must name an id of the kind
 * its button acts on (`s-` for Save / Skip, `m-`/`h-` for Still true / Forget).
 */

const vault = require('./memory-vault');
const suggestions = require('./memory-suggestions');
const { textSections } = require('./sqtools-alert-buttons');
const { escapeSlackText } = require('./untrusted-text');
const { formatTimestamp } = require('./time-format');
const { isMemoryOwner, NOT_OWNER } = require('./memory-owner');

const ACTION_PREFIX = 'memory_';
const BLOCK_PREFIX = 'memory:';
const ACTIONS = {
    save: { label: 'Save', on: 'suggestion' },
    skip: { label: 'Skip', on: 'suggestion' },
    keep: { label: 'Still true', on: 'fact' },
    forget: { label: 'Forget', on: 'fact' },
};
const MAX_ROWS = 10;

function row(id, line, actions) {
    return [
        { type: 'section', text: { type: 'mrkdwn', text: line.slice(0, 2900) } },
        {
            type: 'actions',
            block_id: `${BLOCK_PREFIX}${id}`,
            elements: actions.map((a) => ({
                type: 'button', action_id: `${ACTION_PREFIX}${a}`, value: id,
                text: { type: 'plain_text', text: ACTIONS[a].label },
                ...(a === 'save' || a === 'keep' ? { style: 'primary' } : {}),
            })),
        },
    ];
}

/** A post offering suggested saves: the text, then Save / Skip per suggestion (at most MAX_ROWS). */
function buildSuggestionBlocks(text, list) {
    const blocks = textSections(text);
    for (const s of list.slice(0, MAX_ROWS)) {
        blocks.push(...row(s.id, `*${s.topic}*: ${escapeSlackText(s.text)}\n_${escapeSlackText(s.source)}_`, ['save', 'skip']));
    }
    return blocks;
}

/** The still-true post: the text, then Still true / Forget per fact (at most MAX_ROWS). */
function buildReviewBlocks(text, facts) {
    const blocks = textSections(text);
    for (const f of facts.slice(0, MAX_ROWS)) {
        blocks.push(...row(f.id, `*${f.topic}* \`${f.id}\` ${escapeSlackText(f.text)}\n_written ${f.at}${f.confirmed ? `, last confirmed ${f.confirmed}` : ''}_`, ['keep', 'forget']));
    }
    return blocks;
}

/** The first action of an interactive payload, when it is one of these buttons. */
function readAction(body) {
    if (!body || body.type !== 'block_actions' || !Array.isArray(body.actions)) return null;
    const a = body.actions[0];
    if (!a || typeof a.action_id !== 'string' || !a.action_id.startsWith(ACTION_PREFIX)) return null;
    const action = a.action_id.slice(ACTION_PREFIX.length);
    if (!ACTIONS[action]) return null;
    const id = typeof a.value === 'string' ? a.value : '';
    const shape = ACTIONS[action].on === 'suggestion' ? /^s-[0-9a-f]+$/ : /^[mh]-[0-9a-z]+$/;
    return { action, id: shape.test(id) ? id : '' };
}

const isMemoryAction = (body) => readAction(body) !== null;

/** Carry out one press. Returns { ok, text } for the row that replaces the buttons. */
function apply(action, id, userId, now) {
    if (!id) return { ok: false, text: 'That button carries no valid id; nothing changed.' };
    if (action === 'save' || action === 'skip') {
        const s = suggestions.find(id);
        if (!s) return { ok: false, text: `No suggestion ${id}; nothing changed.` };
        if (action === 'skip') {
            const d = suggestions.decide(id, 'skipped', userId, {}, now);
            return d.ok ? { ok: true, text: 'Skipped; nothing saved' } : { ok: false, text: `Already ${d.suggestion ? d.suggestion.status : 'decided'}` };
        }
        const claimed = suggestions.decide(id, 'saved', userId, {}, now);
        if (!claimed.ok) return { ok: false, text: `Already ${claimed.suggestion ? claimed.suggestion.status : 'decided'}` };
        const r = vault.remember({ topic: s.topic, text: s.text, source: `owner saved a suggestion (${s.source})` }, now);
        if (!r.ok) {
            suggestions.update(id, { status: 'refused', reason: r.reason }, now); // the store must not say "saved"
            return { ok: false, text: `Not saved: ${r.reason}${r.duplicateOf ? ` (already saved as \`${r.duplicateOf.id}\`)` : ''}` };
        }
        return { ok: true, text: `Saved in *${s.topic}* as \`${r.fact.id}\`${r.committed ? '' : ' (history not recorded)'}` };
    }
    const r = action === 'keep' ? vault.confirm(id, now) : vault.forget(id, now);
    if (!r.ok) return { ok: false, text: `${r.reason}; nothing changed` };
    return { ok: true, text: action === 'keep' ? 'Still true; asked again in 6 months' : 'Forgotten (kept under Past)' };
}

/**
 * Handle one press. Acknowledges first (Slack's three-second window).
 *
 * @param {{ ack: Function, body: object }} envelope
 * @param {object} deps - isAuthorized, updateMessage, postEphemeral, notify, logger, now
 * @returns {Promise<{ ok: boolean, reason: string }>} Never rejects.
 */
async function handleMemoryAction({ ack, body }, deps = {}) {
    const { isAuthorized, updateMessage, postEphemeral, logger = console } = deps;
    const notify = deps.notify || (async () => {});
    try { await ack(); } catch (err) { logger.error(`[memory-buttons] Failed to acknowledge: ${err.message}`); }
    const userId = (body && body.user && body.user.id) || '';
    const channel = (body && body.channel && body.channel.id) || (body && body.container && body.container.channel_id) || null;
    const message = (body && body.message) || null;
    const reply = async (text) => {
        try {
            if (!postEphemeral || !channel || !userId) throw new Error('no channel or user to reply to');
            await postEphemeral({ channel, user: userId, text });
        } catch (err) {
            logger.error(`[memory-buttons] Could not reply to the presser: ${err.message}`);
            try { await notify(`:warning: A bot-memory button press got no reply (${err.message}). Its outcome: ${text}`); } catch (_) { /* logged */ }
        }
    };
    try {
        const pressed = readAction(body);
        if (!pressed) return { ok: false, reason: 'not_ours' };
        if (typeof isAuthorized !== 'function' || !isAuthorized(userId)) {
            await reply(':x: You are not on the bridge allowlist (ALLOWED_USER_IDS); nothing was changed.');
            return { ok: false, reason: 'unauthorized' };
        }
        if (!isMemoryOwner(userId, deps.memoryOwners)) {
            await reply(`:x: ${NOT_OWNER}`);
            return { ok: false, reason: 'not_owner' };
        }
        const now = deps.now || new Date();
        const out = apply(pressed.action, pressed.id, userId, now);
        const line = `${out.ok ? ':white_check_mark:' : ':x:'} ${out.text}, by <@${userId}> at ${formatTimestamp(now)}`;
        if (!updateMessage || !message || !message.ts || !channel) {
            await reply(line);
        } else {
            const blocks = (message.blocks || []).map((b) => (b && b.block_id === `${BLOCK_PREFIX}${pressed.id}`
                ? { type: 'context', elements: [{ type: 'mrkdwn', text: line }] } : b));
            try {
                await updateMessage({ channel, ts: message.ts, text: message.text || 'Bot memory', blocks });
            } catch (err) {
                await reply(`${line} _(The post could not be updated: ${err.message}.)_`);
            }
        }
        return { ok: out.ok, reason: out.ok ? 'done' : 'refused' };
    } catch (err) {
        logger.error(`[memory-buttons] Button press failed: ${err.message}`);
        await reply(`:x: That press failed (${err.message}); check with \`ASK: memory\`.`);
        return { ok: false, reason: 'error' };
    }
}

module.exports = {
    ACTION_PREFIX, BLOCK_PREFIX, ACTIONS, MAX_ROWS,
    buildSuggestionBlocks, buildReviewBlocks, readAction, isMemoryAction, handleMemoryAction,
};
