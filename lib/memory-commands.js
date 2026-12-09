'use strict';

/**
 * lib/memory-commands.js
 *
 * WORK-TODO #95: the bot memory verbs (owner, 2026-12-06: from his phone, in any bot channel).
 *
 *   remember [<topic>:] <fact> [(replaces <id>)] [(until YYYY-MM-DD)]
 *   forget <id>
 *   memory                 the map: topics, counts, last write
 *   memory <topic>         that topic's current facts
 *   memory find <words>    the facts best matching the words
 *
 * No topic means `general`. Every fact text is escaped before it is posted back. Handlers
 * return { ok, text } and post nothing (lib/command-router.js).
 *
 * LOGIC CHANGE 2026-12-06: new file.
 *
 * LOGIC CHANGE 2026-12-09 (nightly security review): `remember` and `forget` write only for
 * the memory owner (lib/memory-owner.js); anyone else, a bot included, is refused before the
 * vault is touched. `memory` (read-only) is unchanged.
 */

const vault = require('./memory-vault');
const { TOPICS } = require('./memory-vault-note');
const { escapeSlackText } = require('./untrusted-text');
const { isMemoryOwner, NOT_OWNER } = require('./memory-owner');

const USAGE = '`remember [topic:] <fact> [(replaces <id>)] [(until YYYY-MM-DD)]`, `forget <id>`, `memory [topic | find <words>]`. ' +
    `Topics: ${Object.keys(TOPICS).join(', ')}.`;

/** `[topic:] fact (replaces id) (until date)` to its parts. */
function parseRemember(args) {
    let text = String(args || '').trim();
    let replaces = null;
    let expires = null;
    let m;
    while ((m = /\s*\((replaces|until)\s+([^)\s]+)\)\s*$/i.exec(text))) {
        if (m[1].toLowerCase() === 'replaces') replaces = m[2];
        else expires = m[2];
        text = text.slice(0, m.index).trim();
    }
    let topic = 'general';
    const t = /^([a-z]+)\s*:\s*([\s\S]*)$/i.exec(text);
    if (t && TOPICS[t[1].toLowerCase()]) {
        topic = t[1].toLowerCase();
        text = t[2].trim();
    } else if (text.startsWith(':')) {
        text = text.slice(1).trim();
    }
    return { topic, text, replaces, expires };
}

function factLine(f) {
    return `\`${f.id}\` ${escapeSlackText(f.text)} _(${f.at}, ${escapeSlackText(f.source)}${f.expires ? `, until ${f.expires}` : ''})_`;
}

function commitNote(r) {
    return r.committed ? '' : `\n:warning: Saved, but the vault's history was not recorded: ${escapeSlackText(r.commitReason || 'unknown')}`;
}

const ownerOnly = (ctx) => (isMemoryOwner(ctx.userId, ctx.memoryOwners) ? null : { ok: false, text: `:x: ${NOT_OWNER}` });

async function handleRemember(ctx = {}) {
    const refused = ownerOnly(ctx);
    if (refused) return refused;
    const p = parseRemember(ctx.args);
    if (!p.text) return { ok: false, text: `:information_source: Nothing to remember. ${USAGE}` };
    const r = vault.remember({ ...p, source: 'owner via Slack' });
    if (!r.ok) {
        const dup = r.duplicateOf ? `\nAlready saved: ${factLine(r.duplicateOf)}\nTo change it: \`remember ${p.topic}: <new fact> (replaces ${r.duplicateOf.id})\`` : '';
        return { ok: false, text: `:x: Not saved: ${escapeSlackText(r.reason)}.${dup}` };
    }
    const repl = r.replaced ? `\nIt replaces ${factLine(r.replaced)}` : '';
    return { ok: true, text: `:brain: Saved in *${p.topic}*: ${factLine(r.fact)}${repl}${commitNote(r)}` };
}

async function handleForget(ctx = {}) {
    const refused = ownerOnly(ctx);
    if (refused) return refused;
    const id = String(ctx.args || '').trim();
    if (!/^[mh]-[0-9a-z]+$/.test(id)) return { ok: false, text: `:information_source: \`forget <id>\`: the id is shown beside each fact (\`memory <topic>\`).` };
    const r = vault.forget(id);
    if (!r.ok) return { ok: false, text: `:x: ${escapeSlackText(r.reason)}. Nothing changed.` };
    return { ok: true, text: `:wastebasket: Forgotten (kept under Past in *${r.fact.topic}*): ${factLine(r.fact)}${commitNote(r)}` };
}

async function handleMemory(ctx = {}) {
    const args = String(ctx.args || '').trim();
    const find = /^find\s+(.+)$/i.exec(args);
    if (find) {
        const r = vault.lookup({ query: find[1], limit: 15 });
        if (!r.available) return { ok: false, text: `:x: Memory could not be read: ${escapeSlackText(r.reason)}` };
        if (!r.facts.length) return { ok: true, text: `Nothing in memory matches "${escapeSlackText(find[1])}".` };
        return { ok: true, text: [`*Memory matching "${escapeSlackText(find[1])}"*`, ...r.facts.map(f => `• [${f.topic}] ${factLine(f)}`)].join('\n') };
    }
    if (args) {
        const topic = args.toLowerCase();
        if (!TOPICS[topic]) return { ok: false, text: `:information_source: Unknown topic "${escapeSlackText(args)}". ${USAGE}` };
        let facts;
        try {
            facts = vault.readTopic(topic).filter(f => vault.isCurrent(f, vault.today()));
        } catch (err) {
            return { ok: false, text: `:x: Memory could not be read: ${escapeSlackText(err.message)}` };
        }
        if (!facts.length) return { ok: true, text: `*${topic}* holds no facts yet.` };
        return { ok: true, text: [`*${topic}* (${facts.length})`, ...facts.map(f => `• ${factLine(f)}`)].join('\n') };
    }
    const r = vault.lookup({ query: '' });
    if (!r.available) return { ok: false, text: `:x: Memory could not be read: ${escapeSlackText(r.reason)}` };
    const rows = Object.keys(TOPICS).map(t => {
        const row = r.map.find(x => x.topic === t);
        return `• *${t}*: ${row ? `${row.count} fact(s), last ${row.last}` : 'empty'}`;
    });
    return { ok: true, text: ['*Bot memory*', ...rows, USAGE].join('\n') };
}

module.exports = { handleRemember, handleForget, handleMemory, parseRemember, USAGE };
