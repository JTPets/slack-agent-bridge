'use strict';

/**
 * lib/memory-vault.js
 *
 * WORK-TODO #95 (owner, 2026-12-06: Markdown vault, "make context massive but look ups
 * cheap"). THE store behind bot memory: a folder of Markdown notes the owner can open in
 * Obsidian, at BOT_MEMORY_DIR (default `$WORK_DIR/bot-memory`, bind-mounted on the NAS):
 *
 *   topics/<topic>.md   the facts, one note per topic (lib/memory-vault-note.js)
 *   inbox/              raw captures, kept as they arrived (phase 2: suggested saves, email)
 *   index.md            the generated map: facts, last write, hottest words per topic
 *   words.json          the generated word index (lib/memory-vault-words.js)
 *   RULES.md            the filing rules
 *   .git/               a local repository; every write is one commit, so a bad edit is one
 *                       revert and the log is the audit trail. No remote.
 *
 * Only the bridge writes; agents read through lookup(). A write that is refused writes
 * nothing. Under jest the live vault is never touched: only an init({ dir }) one.
 *
 * LOGIC CHANGE 2026-12-06: new file.
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const note = require('./memory-vault-note');
const wordsLib = require('./memory-vault-words');
const { dayKey, STORE_TIME_ZONE } = require('./time-format');

let dirOverride = null;

/** Point the vault at a directory (tests); no argument resets it. Returns the vault path. */
function init({ dir } = {}) {
    dirOverride = dir || null;
    return vaultDir();
}

function vaultDir() {
    if (dirOverride) return dirOverride;
    const base = process.env.WORK_DIR || '/tmp/bridge-agent';
    return process.env.BOT_MEMORY_DIR || path.join(base, 'bot-memory');
}

function assertWritable() {
    if (!dirOverride && process.env.JEST_WORKER_ID) {
        throw new Error('memory-vault: refusing to write the live vault under jest; call init({ dir })');
    }
}

function today(now = new Date()) {
    return dayKey(now, STORE_TIME_ZONE);
}

function topicFile(topic) {
    return path.join(vaultDir(), 'topics', `${topic}.md`);
}

function writeAtomic(file, text) {
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, text);
    fs.renameSync(tmp, file);
}

/** Every fact of a topic (current and past), or [] when the note does not exist yet. */
function readTopic(topic) {
    const file = topicFile(topic);
    if (!fs.existsSync(file)) return [];
    const fallbackAt = today(fs.statSync(file).mtime);
    return note.parseTopicNote(fs.readFileSync(file, 'utf8'), { topic, fallbackAt });
}

/** A fact past its expiry date is not current, whatever its section says. */
function isCurrent(fact, todayKey) {
    return fact.current && !(fact.expires && fact.expires < todayKey);
}

/** Every current fact in the vault, each with its topic. Throws when a note cannot be read. */
function currentFacts(now = new Date()) {
    const t = today(now);
    return Object.keys(note.TOPICS).flatMap(topic => readTopic(topic).filter(f => isCurrent(f, t)));
}

function git(args) {
    return execFileSync('git', ['-C', vaultDir(), '-c', 'user.name=bridge', '-c', 'user.email=bridge@localhost', ...args],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

/** The folder, RULES.md and the local repository, made once. */
function ensureVault() {
    const dir = vaultDir();
    fs.mkdirSync(path.join(dir, 'topics'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'inbox'), { recursive: true });
    const rules = path.join(dir, 'RULES.md');
    if (!fs.existsSync(rules)) writeAtomic(rules, note.renderRules());
    if (!fs.existsSync(path.join(dir, '.git'))) {
        try {
            git(['init', '-q']);
        } catch (err) {
            return { git: false, reason: `git init failed: ${err.message}` };
        }
    }
    return { git: true };
}

/** Rebuild index.md and words.json from the topic notes. */
function rebuildIndex(now = new Date()) {
    const t = today(now);
    const rows = [];
    const current = [];
    for (const topic of Object.keys(note.TOPICS)) {
        const facts = readTopic(topic).filter(f => isCurrent(f, t));
        current.push(...facts);
        rows.push({ topic, count: facts.length, last: facts.map(f => f.at).sort().pop() || null });
    }
    const index = wordsLib.buildWordIndex(current);
    writeAtomic(path.join(vaultDir(), 'index.md'), note.renderIndex(rows, wordsLib.hotWords(index)));
    writeAtomic(path.join(vaultDir(), 'words.json'), JSON.stringify({ builtAt: now.toISOString(), words: index }));
    return { rows, index, facts: current };
}

/** Commit everything; the verdict is returned, never thrown, so a written fact is never lost. */
function commit(message) {
    try {
        git(['add', '-A']);
        git(['commit', '-q', '-m', message]);
        return { committed: true };
    } catch (err) {
        const out = `${err.stdout || ''}${err.stderr || ''}`;
        if (/nothing to commit/.test(out)) return { committed: true, nothingToCommit: true };
        return { committed: false, reason: (out || err.message).trim().split('\n').pop() };
    }
}

/**
 * Save a fact. Refused (nothing written) for an unknown topic, a bad text, a duplicate of a
 * current fact in the topic, or a `replaces` id that is not a current fact of the topic.
 *
 * @returns {{ ok: boolean, reason?: string, fact?: object, duplicateOf?: object, replaced?: object, committed?: boolean, commitReason?: string }}
 */
function remember({ topic, text, source, expires = null, replaces = null }, now = new Date()) {
    assertWritable();
    if (!note.TOPICS[topic]) return { ok: false, reason: `unknown topic "${topic}"; topics: ${Object.keys(note.TOPICS).join(', ')}` };
    const clean = String(text || '').trim();
    const refused = note.refuseText(clean);
    if (refused) return { ok: false, reason: refused };
    if (expires && !/^\d{4}-\d{2}-\d{2}$/.test(expires)) return { ok: false, reason: 'an expiry is a date, YYYY-MM-DD' };
    const vault = ensureVault();
    const t = today(now);
    const facts = readTopic(topic);
    let replaced = null;
    if (replaces) {
        replaced = facts.find(f => f.id === replaces && isCurrent(f, t));
        if (!replaced) return { ok: false, reason: `${replaces} is not a current fact in ${topic}` };
    }
    const duplicateOf = facts.find(f => isCurrent(f, t) && f !== replaced && wordsLib.isDuplicate(clean, f.text));
    if (duplicateOf) return { ok: false, reason: 'it repeats a fact already saved', duplicateOf };

    const fact = { id: note.newId(), topic, text: clean, at: t, source, current: true, expires, supersedes: replaced ? replaced.id : null };
    if (replaced) Object.assign(replaced, { current: false, replacedBy: fact.id, endedAt: t });
    // An expired fact moves to Past on the next write of its topic.
    for (const f of facts) if (f.current && f.expires && f.expires < t) Object.assign(f, { current: false, expired: true, endedAt: t });
    writeAtomic(topicFile(topic), note.renderTopicNote(topic, [...facts, fact]));
    rebuildIndex(now);
    const c = vault.git ? commit(`remember ${fact.id} (${topic}): ${clean.slice(0, 60)}`) : { committed: false, reason: vault.reason };
    return { ok: true, fact, replaced, committed: c.committed, commitReason: c.reason };
}

/** Move a current fact to Past as forgotten. */
function forget(id, now = new Date()) {
    assertWritable();
    const t = today(now);
    for (const topic of Object.keys(note.TOPICS)) {
        const facts = readTopic(topic);
        const f = facts.find(x => x.id === id && isCurrent(x, t));
        if (!f) continue;
        const vault = ensureVault();
        Object.assign(f, { current: false, forgotten: true, endedAt: t });
        writeAtomic(topicFile(topic), note.renderTopicNote(topic, facts));
        rebuildIndex(now);
        const c = vault.git ? commit(`forget ${id} (${topic})`) : { committed: false, reason: vault.reason };
        return { ok: true, fact: f, committed: c.committed, commitReason: c.reason };
    }
    return { ok: false, reason: `${id} is not a current fact` };
}

/**
 * LOGIC CHANGE 2026-12-08 (WORK-TODO #95 phase 2): the owner says a current fact is still
 * true. It stays where it is and carries `confirmed <today>`, so the monthly still-true post
 * (lib/memory-review.js) leaves it alone for another STALE_DAYS.
 */
function confirm(id, now = new Date()) {
    assertWritable();
    const t = today(now);
    for (const topic of Object.keys(note.TOPICS)) {
        const facts = readTopic(topic);
        const f = facts.find(x => x.id === id && isCurrent(x, t));
        if (!f) continue;
        const vault = ensureVault();
        f.confirmed = t;
        writeAtomic(topicFile(topic), note.renderTopicNote(topic, facts));
        const c = vault.git ? commit(`confirm ${id} (${topic})`) : { committed: false, reason: vault.reason };
        return { ok: true, fact: f, committed: c.committed, commitReason: c.reason };
    }
    return { ok: false, reason: `${id} is not a current fact` };
}

/** Current facts neither written nor confirmed in the last `days` days, oldest first. */
function staleFacts(days, now = new Date()) {
    const cutoff = today(new Date(now.getTime() - days * 86400000));
    const seen = (f) => (f.confirmed && f.confirmed > f.at ? f.confirmed : f.at);
    return currentFacts(now).filter(f => seen(f) < cutoff).sort((a, b) => seen(a).localeCompare(seen(b)));
}

/**
 * The facts best matching a query, within some topics, plus the map. Reads the notes each
 * time (they are small; words.json is for people and other tools), so a hand edit in
 * Obsidian is seen at once.
 *
 * @param {object} p - { query, topics?: string[], limit? }
 * @returns {{ available: boolean, reason?: string, map: Array, facts: Array }}
 */
function lookup({ query, topics = null, limit = 15 }, now = new Date()) {
    if (!fs.existsSync(path.join(vaultDir(), 'topics'))) return { available: true, map: [], facts: [] };
    try {
        const t = today(now);
        const wanted = (topics && topics.length ? topics : Object.keys(note.TOPICS)).filter(x => note.TOPICS[x]);
        const map = [];
        const facts = [];
        for (const topic of wanted) {
            const cur = readTopic(topic).filter(f => isCurrent(f, t));
            if (cur.length) map.push({ topic, count: cur.length, last: cur.map(f => f.at).sort().pop() });
            facts.push(...cur);
        }
        const index = wordsLib.buildWordIndex(facts);
        return { available: true, map, facts: wordsLib.scoreFacts({ facts, index, query, limit }) };
    } catch (err) {
        return { available: false, reason: err.message, map: [], facts: [] };
    }
}

module.exports = {
    init, vaultDir, ensureVault, readTopic, currentFacts, rebuildIndex, remember, forget, lookup, isCurrent, today,
    confirm, staleFacts, assertWritable, writeAtomic,
};
