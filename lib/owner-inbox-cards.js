'use strict';

/**
 * lib/owner-inbox-cards.js
 *
 * WORK-TODO #96 phase 1: how the owner inbox looks. Pure: builds Block Kit, posts nothing.
 *
 * One batch DM holds up to MAX_PER_MESSAGE items. Each item is a section (what it is)
 * and, while it is open, one actions row (its buttons). A decided item's buttons are
 * replaced by a context line saying what happened, and a snoozed one by "Snoozed until
 * ...", so the DM reads top to bottom as what is still open. The message is always
 * rendered whole from the store (lib/owner-inbox-store.js), never patched block by block.
 *
 * Every action_id starts with ACTION_PREFIX and every button's value is the item key,
 * which is how lib/owner-inbox-buttons.js knows a press is the inbox's.
 *
 * LOGIC CHANGE 2026-12-09: new file.
 */

const { escapeSlackText } = require('./untrusted-text');
const { formatTimestamp } = require('./time-format');

const ACTION_PREFIX = 'inbox_';
const BLOCK_PREFIX = 'inbox:';
const MAX_PER_MESSAGE = 12;
const MAX_SECTION = 2900;

/** The kinds of item and their buttons; the first button is the primary one. */
const KINDS = Object.freeze({
    approval: { heading: 'Approve this task?', buttons: [['approve', 'Approve'], ['reject', 'Reject']] },
    notice: { heading: 'For you to do', buttons: [['done', 'Done'], ['snooze', 'Snooze 7 days']] },
});

/** Every action the buttons can carry, derived from KINDS. */
const ACTIONS = Object.freeze([...new Set(Object.values(KINDS).flatMap((k) => k.buttons.map(([a]) => a)))]);

function sectionFor(item) {
    const kind = KINDS[item.kind] || { heading: item.kind };
    const seen = item.seen > 1 ? ` _(raised ${item.seen} times)_` : '';
    const meta = item.meta ? `\n_${item.meta}_` : '';
    const text = `*${kind.heading}*${seen}${meta}\n${escapeSlackText(item.text)}`;
    return { type: 'section', text: { type: 'mrkdwn', text: text.length > MAX_SECTION ? `${text.slice(0, MAX_SECTION - 1)}…` : text } };
}

function context(text) {
    return { type: 'context', elements: [{ type: 'mrkdwn', text }] };
}

/** The blocks for one item: its section, then its buttons or what happened to it. */
function itemBlocks(item) {
    const blocks = [sectionFor(item)];
    if (item.status === 'resolved') {
        blocks.push(context(`:white_check_mark: ${item.outcome}`));
    } else if (item.snoozedUntil) {
        blocks.push(context(`:zzz: Snoozed until ${formatTimestamp(new Date(item.snoozedUntil))}; it comes back in a new message`));
    } else {
        const kind = KINDS[item.kind];
        blocks.push({
            type: 'actions',
            block_id: `${BLOCK_PREFIX}${item.key}`,
            elements: (kind ? kind.buttons : []).map(([action, label], i) => ({
                type: 'button', action_id: `${ACTION_PREFIX}${action}`, value: item.key,
                text: { type: 'plain_text', text: label },
                ...(i === 0 ? { style: 'primary' } : {}),
            })),
        });
    }
    return blocks;
}

/** The fallback text (what a notification shows). */
function summaryText(items) {
    const open = items.filter((i) => i.status === 'open' && !i.snoozedUntil).length;
    return open
        ? `${open} thing${open === 1 ? '' : 's'} need${open === 1 ? 's' : ''} you`
        : 'Nothing here needs you any more';
}

/**
 * A whole batch DM, rendered from its items in card order.
 * @param {object[]} items
 * @param {{ more?: number }} [opts] - items still waiting beyond this message
 * @returns {{ text: string, blocks: object[] }}
 */
function renderMessage(items, { more = 0 } = {}) {
    const text = summaryText(items);
    const blocks = [{ type: 'section', text: { type: 'mrkdwn', text: `:inbox_tray: *${text}*` } }];
    for (const item of items) blocks.push({ type: 'divider' }, ...itemBlocks(item));
    if (more > 0) blocks.push(context(`${more} more waiting; they come in the next message.`));
    return { text, blocks };
}

/** The first action of an interactive payload when it is an inbox button, else null. */
function readAction(body) {
    if (!body || body.type !== 'block_actions' || !Array.isArray(body.actions)) return null;
    const a = body.actions[0];
    if (!a || typeof a.action_id !== 'string' || !a.action_id.startsWith(ACTION_PREFIX)) return null;
    const action = a.action_id.slice(ACTION_PREFIX.length);
    if (!ACTIONS.includes(action) || typeof a.value !== 'string' || !a.value) return null;
    return { action, key: a.value };
}

module.exports = {
    KINDS, ACTIONS, ACTION_PREFIX, BLOCK_PREFIX, MAX_PER_MESSAGE,
    itemBlocks, renderMessage, summaryText, readAction,
};
