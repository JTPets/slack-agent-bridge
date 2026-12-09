'use strict';

/**
 * lib/memory-suggestions.js
 *
 * WORK-TODO #95 phase 2 (owner, 2026-12-06: "i am not a good note taker"; "suggestion saves
 * for sure!"). THE store of suggested saves: facts an agent's answer or an owner's
 * "Remember" email PROPOSES for bot memory, waiting for the owner's Save or Skip
 * (lib/memory-buttons.js). Nothing here writes a fact: only Save does, through
 * lib/memory-vault.js remember(). Kept in the vault's inbox, `inbox/suggestions.json`, so a
 * capture stays next to the facts and in the vault's history.
 *
 *   { id: 's-…', topic, text, source, origin: { channel?, ts?, gmailId? },
 *     createdAt, status: 'pending' | 'saved' | 'skipped' | 'refused' | 'expired',
 *     decidedAt?, decidedBy?, factId?, reason? }
 *
 * A suggestion that repeats a current fact is never made. A Gmail message is captured once.
 * Pending ones expire after PENDING_DAYS; decided ones are dropped after KEEP_DAYS. Under
 * jest the live vault is never written (lib/memory-vault.js assertWritable).
 *
 * LOGIC CHANGE 2026-12-09 (nightly security review): no raw `capture` (an email's body) is
 * stored any more; the file sits in the vault's git history. save() drops the field from
 * rows written before this change.
 *
 * LOGIC CHANGE 2026-12-08: new file.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const vault = require('./memory-vault');
const note = require('./memory-vault-note');
const { isDuplicate } = require('./memory-vault-words');

const PENDING_DAYS = 30;
const KEEP_DAYS = 90;
const DAY_MS = 86400000;

function storeFile() {
    return path.join(vault.vaultDir(), 'inbox', 'suggestions.json');
}

/** The store. A file that exists but cannot be parsed THROWS: it is never overwritten. */
function load() {
    const file = storeFile();
    if (!fs.existsSync(file)) return { suggestions: [] };
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    return { suggestions: Array.isArray(data.suggestions) ? data.suggestions : [] };
}

function save(data, now) {
    vault.assertWritable();
    const t = now.getTime();
    data.suggestions = data.suggestions
        .map(({ capture, ...s }) => s)
        .map(s => (s.status === 'pending' && t - Date.parse(s.createdAt) > PENDING_DAYS * DAY_MS
            ? { ...s, status: 'expired', decidedAt: now.toISOString() } : s))
        .filter(s => s.status === 'pending' || t - Date.parse(s.decidedAt || s.createdAt) <= KEEP_DAYS * DAY_MS);
    fs.mkdirSync(path.dirname(storeFile()), { recursive: true });
    vault.writeAtomic(storeFile(), JSON.stringify(data, null, 2));
}

const newId = () => `s-${crypto.randomBytes(4).toString('hex')}`;

/**
 * Propose a fact. An unknown topic becomes `general` (an agent may name one we do not have).
 *
 * @param {object} p - { topic, text, source, origin? }
 * @returns {{ ok: boolean, suggestion?: object, existing?: boolean, reason?: string, duplicateOf?: object }}
 */
function suggest({ topic, text, source, origin = {} }, now = new Date()) {
    vault.assertWritable();
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    const refused = note.refuseText(clean);
    if (refused) return { ok: false, reason: refused };
    const t = note.TOPICS[String(topic || '').toLowerCase()] ? String(topic).toLowerCase() : 'general';
    const data = load();
    if (origin.gmailId && data.suggestions.some(s => s.origin && s.origin.gmailId === origin.gmailId)) {
        return { ok: false, reason: 'this email was already captured' };
    }
    const duplicateOf = vault.currentFacts(now).find(f => f.topic === t && isDuplicate(clean, f.text));
    if (duplicateOf) return { ok: false, reason: 'it repeats a fact already saved', duplicateOf };
    const open = data.suggestions.find(s => s.status === 'pending' && s.topic === t && isDuplicate(clean, s.text));
    if (open) return { ok: true, suggestion: open, existing: true };
    const suggestion = {
        id: newId(), topic: t, text: clean, source: String(source || 'unknown'), origin,
        createdAt: now.toISOString(), status: 'pending',
    };
    data.suggestions.push(suggestion);
    save(data, now);
    return { ok: true, suggestion };
}

/** A suggestion by id, or null. */
function find(id) {
    return load().suggestions.find(s => s.id === id) || null;
}

/**
 * Decide a pending suggestion: pending -> decided in ONE write, so a second press finds it
 * decided and does nothing.
 *
 * @returns {{ ok: boolean, suggestion?: object, reason?: string }}
 */
function decide(id, status, userId, extra = {}, now = new Date()) {
    const data = load();
    const s = data.suggestions.find(x => x.id === id);
    if (!s) return { ok: false, reason: `no suggestion ${id}` };
    if (s.status !== 'pending') return { ok: false, reason: `already ${s.status}`, suggestion: s };
    Object.assign(s, { status, decidedBy: userId || null, decidedAt: now.toISOString() }, extra);
    save(data, now);
    return { ok: true, suggestion: s };
}

/** Overwrite fields of a decided suggestion (a Save the vault then refused is `refused`). */
function update(id, fields, now = new Date()) {
    const data = load();
    const s = data.suggestions.find(x => x.id === id);
    if (!s) return { ok: false, reason: `no suggestion ${id}` };
    Object.assign(s, fields);
    save(data, now);
    return { ok: true, suggestion: s };
}

/** Pending suggestions, oldest first. */
function pending() {
    return load().suggestions.filter(s => s.status === 'pending');
}

module.exports = { suggest, find, decide, update, pending, load, storeFile, PENDING_DAYS, KEEP_DAYS };
