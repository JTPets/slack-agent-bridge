'use strict';

/**
 * lib/owner-inbox-store.js
 *
 * WORK-TODO #96 phase 1: THE store behind the owner inbox, `$WORK_DIR/owner-inbox.json`.
 * One item per thing that needs the owner, keyed by a stable key (`approval:<queue id>`,
 * `notice:<notice id>`), so the same thing is never carded twice:
 *
 *   - adding a key that is open counts it again (`seen`) and changes nothing else;
 *   - adding a key that was resolved adds nothing (a decided item is never re-offered);
 *   - a snoozed item is offered again once `snoozedUntil` has passed.
 *
 * It also holds `lastPingAt`, the time of the last batch DM, which is what limits the
 * owner to one ping per PING_GAP_MS (lib/owner-inbox.js).
 *
 * LOGIC CHANGE 2026-12-09: new file. WORK_DIR is a bind mount on the box (#25), so the
 * inbox survives a recreate. Writes are temp-then-rename. Under jest nothing touches the
 * live file unless init({ file }) was called. Resolved items are kept RETAIN_MS.
 */

const fs = require('fs');
const path = require('path');

const RETAIN_MS = 30 * 24 * 3600 * 1000;
const MAX_TEXT = 1500;

let file = null;

function defaultFile() {
    return path.join(process.env.WORK_DIR || '/tmp/bridge-agent', 'owner-inbox.json');
}

/** Tests point the store at a temp file. */
function init(options = {}) {
    file = options.file || null;
}

function currentFile() {
    if (file) return file;
    if (process.env.JEST_WORKER_ID) throw new Error('owner-inbox-store: no init({ file }) under jest');
    return defaultFile();
}

/** The whole state. Throws on an unreadable file, so a corrupt inbox is never overwritten. */
function read() {
    try {
        const parsed = JSON.parse(fs.readFileSync(currentFile(), 'utf8'));
        return {
            items: parsed && typeof parsed.items === 'object' && parsed.items ? parsed.items : {},
            lastPingAt: (parsed && parsed.lastPingAt) || null,
        };
    } catch (err) {
        if (err.code === 'ENOENT') return { items: {}, lastPingAt: null };
        throw err;
    }
}

function write(state, now) {
    const keepAfter = now - RETAIN_MS;
    for (const [key, item] of Object.entries(state.items)) {
        if (item.status === 'resolved' && Date.parse(item.resolvedAt) < keepAfter) delete state.items[key];
    }
    const target = currentFile();
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const tmp = `${target}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmp, target);
}

function update(now, fn) {
    const state = read();
    const result = fn(state);
    write(state, now);
    return result;
}

/**
 * Add one item. `item` = { key, kind, text, meta?, critical? }: `text` may be untrusted (it is
 * escaped on the card); `meta` is one line the bridge itself wrote (where it came from).
 * @returns {{ added: boolean, reason?: string }}
 */
function add(item, now = Date.now()) {
    if (!item || typeof item.key !== 'string' || !item.key || typeof item.kind !== 'string') {
        return { added: false, reason: 'an item needs a key and a kind' };
    }
    return update(now, (state) => {
        const at = new Date(now).toISOString();
        const existing = state.items[item.key];
        if (existing && existing.status === 'resolved') return { added: false, reason: 'already decided' };
        if (existing) {
            existing.seen = (existing.seen || 1) + 1;
            existing.lastSeenAt = at;
            return { added: false, reason: 'already in the inbox' };
        }
        state.items[item.key] = {
            key: item.key, kind: item.kind, text: String(item.text || '').slice(0, MAX_TEXT), meta: String(item.meta || '').slice(0, 300),
            critical: Boolean(item.critical), status: 'open', seen: 1,
            createdAt: at, lastSeenAt: at, message: null, snoozedUntil: null, outcome: null, resolvedAt: null,
        };
        return { added: true };
    });
}

/** Mark an item decided, with the line its card shows from now on. */
function resolve(key, outcome, now = Date.now()) {
    return update(now, (state) => {
        const item = state.items[key];
        if (!item) return { ok: false, reason: 'not in the inbox' };
        if (item.status === 'resolved') return { ok: false, reason: `already ${item.outcome}`, item };
        item.status = 'resolved';
        item.outcome = String(outcome);
        item.resolvedAt = new Date(now).toISOString();
        return { ok: true, item };
    });
}

/** Snooze an open item: its card says so, and it is offered again in a new batch after `until`. */
function snooze(key, until, now = Date.now()) {
    return update(now, (state) => {
        const item = state.items[key];
        if (!item || item.status !== 'open') return { ok: false, reason: item ? `already ${item.outcome}` : 'not in the inbox' };
        item.snoozedUntil = new Date(until).toISOString();
        item.snoozedFrom = item.message;
        item.message = null;
        return { ok: true, item };
    });
}

/** Open items not on any card yet (or whose snooze has passed), oldest first. */
function undelivered(now = Date.now()) {
    return Object.values(read().items)
        .filter((i) => i.status === 'open' && !i.message && (!i.snoozedUntil || Date.parse(i.snoozedUntil) <= now))
        .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
}

/** Record the batch DM the given keys went out in, and that it was the ping. */
function attach(keys, message, now = Date.now()) {
    return update(now, (state) => {
        keys.forEach((key, index) => {
            const item = state.items[key];
            if (!item) return;
            item.message = { channel: message.channel, ts: message.ts, index };
            item.snoozedUntil = null;
            item.snoozedFrom = null;
        });
        state.lastPingAt = new Date(now).toISOString();
    });
}

/** Every item shown on one batch DM (also a snoozed one still listed there), in card order. */
function onMessage(ts) {
    return Object.values(read().items)
        .filter((i) => (i.message && i.message.ts === ts) || (i.snoozedFrom && i.snoozedFrom.ts === ts))
        .sort((a, b) => ((a.message || a.snoozedFrom).index - (b.message || b.snoozedFrom).index));
}

/** One item, or null. */
function get(key) {
    return read().items[key] || null;
}

/** Open items whose key starts with `prefix`. */
function openWithPrefix(prefix) {
    return Object.values(read().items).filter((i) => i.status === 'open' && i.key.startsWith(prefix));
}

module.exports = {
    init, read, add, resolve, snooze, undelivered, attach, onMessage, get, openWithPrefix,
    RETAIN_MS, MAX_TEXT,
};
