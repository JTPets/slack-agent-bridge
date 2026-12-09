'use strict';

/**
 * lib/memory-vault-note.js
 *
 * WORK-TODO #95 (owner chose the Markdown vault, 2026-12-06). The FORMAT of the bot memory
 * vault: the closed topic list, one topic note per topic and how a fact is written in it,
 * the generated map (index.md) and the filing rules (RULES.md). Pure: text in, text out.
 *
 * A topic note, topics/vendors.md:
 *
 *   # Vendors
 *   Suppliers: contacts, delivery days, ordering terms.
 *
 *   ## Current
 *   - Acme delivers Tuesdays now · 2026-12-06 · owner via Slack · ^m-k3x9q2
 *
 *   ## Past
 *   - Acme delivers Mondays · 2026-11-01 · owner via Slack · replaced by m-k3x9q2 on 2026-12-06 · ^m-a1b2c3
 *
 * `^id` is an Obsidian block id, so a note can link to one fact. The owner may edit a note
 * in Obsidian: a bullet that does not have this shape is still read, as a fact written in
 * the vault, with an id derived from its text. Nothing a person wrote is dropped.
 *
 * LOGIC CHANGE 2026-12-06: new file. LOGIC CHANGE 2026-12-08 (phase 2): a fact the owner
 * said is still true carries `confirmed YYYY-MM-DD`, read by the monthly still-true post.
 */

const crypto = require('crypto');
const { redact } = require('./redact-secrets');

/**
 * THE topics. Closed: a new topic is a reviewed change, so facts cannot sprawl into ad-hoc
 * buckets. No topic holds customers' personal information.
 */
const TOPICS = {
    owner: 'How John wants things done: preferences, standing decisions, ways of working.',
    store: 'The store itself: hours, policies, procedures, equipment.',
    vendors: 'Suppliers: contacts, delivery days, ordering terms.',
    staff: 'Staff: who does what, schedules, responsibilities. No personal matters.',
    marketing: 'Marketing and social media: campaigns, voice, what worked.',
    sqtools: 'SqTools: how the inventory system behaves and how it is run.',
    bridge: 'The bot itself: how the agents are run, what was decided about them.',
    general: 'Anything that fits no other topic.',
};

const FACT_MAX = 300;
const SEP = ' · ';
const ID_RE = /^[mh]-[0-9a-z]{4,16}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function titleOf(topic) {
    return topic.charAt(0).toUpperCase() + topic.slice(1);
}

/** A new fact id: `m-` and 8 base-36 characters. */
function newId() {
    return 'm-' + BigInt('0x' + crypto.randomBytes(6).toString('hex')).toString(36).padStart(8, '0').slice(-8);
}

/** Why a fact's text cannot be stored, or null. */
function refuseText(text) {
    const t = String(text || '').trim();
    if (!t) return 'the fact is empty';
    if (/[\r\n]/.test(t)) return 'a fact is one line';
    if (t.length > FACT_MAX) return `a fact is at most ${FACT_MAX} characters (this one is ${t.length})`;
    if (t.includes(SEP.trim())) return `a fact cannot contain "${SEP.trim()}", which separates its fields in the note`;
    if (/\^[mh]-/.test(t)) return 'a fact cannot contain a block id (^m-...)';
    // LOGIC CHANGE 2026-12-09 (nightly security review): every agent reads memory, so it
    // must not hold a secret. Refused: a credential shape lib/redact-secrets.js knows, a
    // run of 8+ digits (an account or card number; a phone number written as one is allowed), and a code, PIN or password with a value.
    if (redact(t) !== t) return 'it looks like a credential, which bot memory must not hold';
    const noPhones = t.replace(/(?:\+?1[ .-]?)?\(?\b\d{3}\)?[ .-]\d{3}[ .-]\d{4}\b/g, ' ');
    if (/\d(?:[ -]?\d){7,}/.test(noPhones)) return 'it holds a long number (an account or card number?), which bot memory must not hold';
    if (/\b(?:password|passcode|passwd|pin|code|combination)\b\s*(?:is|was|:|=|now|to)?\s*[^\s]*\d/i.test(t)) {
        return 'it holds a code or password, which bot memory must not hold';
    }
    return null;
}

/** One fact as its bullet line. */
function renderFact(f) {
    const parts = [f.text, f.at, f.source];
    if (f.expires) parts.push(`expires ${f.expires}`);
    if (f.confirmed) parts.push(`confirmed ${f.confirmed}`);
    if (f.supersedes) parts.push(`replaces ${f.supersedes}`);
    if (f.replacedBy) parts.push(`replaced by ${f.replacedBy} on ${f.endedAt}`);
    else if (f.forgotten) parts.push(`forgotten on ${f.endedAt}`);
    else if (f.expired) parts.push(`expired on ${f.endedAt}`);
    parts.push(`^${f.id}`);
    return `- ${parts.join(SEP)}`;
}

/** A bullet line back to a fact. A bullet of another shape is a fact written in the vault. */
function parseFact(line, { topic, section, fallbackAt }) {
    const body = line.replace(/^\s*[-*]\s+/, '').trim();
    const parts = body.split(SEP);
    const last = parts[parts.length - 1] || '';
    const id = last.startsWith('^') ? last.slice(1) : null;
    if (parts.length >= 4 && id && ID_RE.test(id) && DATE_RE.test(parts[1])) {
        const fact = { id, topic, text: parts[0], at: parts[1], source: parts[2], current: section !== 'past' };
        for (const p of parts.slice(3, -1)) {
            let m;
            if ((m = /^expires (\d{4}-\d{2}-\d{2})$/.exec(p))) fact.expires = m[1];
            else if ((m = /^confirmed (\d{4}-\d{2}-\d{2})$/.exec(p))) fact.confirmed = m[1];
            else if ((m = /^replaces ([mh]-[0-9a-z]+)$/.exec(p))) fact.supersedes = m[1];
            else if ((m = /^replaced by ([mh]-[0-9a-z]+) on (\S+)$/.exec(p))) { fact.replacedBy = m[1]; fact.endedAt = m[2]; }
            else if ((m = /^forgotten on (\S+)$/.exec(p))) { fact.forgotten = true; fact.endedAt = m[1]; }
            else if ((m = /^expired on (\S+)$/.exec(p))) { fact.expired = true; fact.endedAt = m[1]; }
        }
        return fact;
    }
    const hash = crypto.createHash('sha1').update(`${topic}\n${body}`).digest('hex').slice(0, 8);
    return { id: `h-${hash}`, topic, text: body, at: fallbackAt, source: 'written in the vault', current: section !== 'past', handWritten: true };
}

/**
 * A topic note to its facts, in order. Bullets before any `##` heading, or under one that is
 * not "Past", are current.
 */
function parseTopicNote(text, { topic, fallbackAt }) {
    const facts = [];
    let section = 'current';
    for (const line of String(text || '').split('\n')) {
        const h = /^##\s+(.*)$/.exec(line);
        if (h) { section = /^past\b/i.test(h[1].trim()) ? 'past' : 'current'; continue; }
        if (/^\s*[-*]\s+\S/.test(line)) facts.push(parseFact(line, { topic, section, fallbackAt }));
    }
    return facts;
}

/** A topic note from its facts. */
function renderTopicNote(topic, facts) {
    const current = facts.filter(f => f.current);
    const past = facts.filter(f => !f.current);
    return [
        `# ${titleOf(topic)}`,
        TOPICS[topic] || '',
        '',
        '## Current',
        ...current.map(renderFact),
        '',
        '## Past',
        ...past.map(renderFact),
        '',
    ].join('\n');
}

/** The map, index.md: one line per topic, then the hottest words. */
function renderIndex(rows, hot) {
    return [
        '# Bot memory',
        'Generated by the bridge on every write. Do not edit: edit the topic notes.',
        '',
        '| Topic | Facts | Last written | What it holds |',
        '|---|---|---|---|',
        ...rows.map(r => `| [[topics/${r.topic}\\|${titleOf(r.topic)}]] | ${r.count} | ${r.last || '—'} | ${TOPICS[r.topic]} |`),
        '',
        '## Most common words',
        hot.length ? hot.map(([w, n]) => `${w} (${n})`).join(', ') : '(none yet)',
        '',
    ].join('\n');
}

/** RULES.md: the filing rules every agent and every editor follows. */
function renderRules() {
    return [
        '# Filing rules',
        '',
        '- One fact per bullet, one line, at most ' + FACT_MAX + ' characters.',
        `- Each fact goes in exactly one topic: ${Object.keys(TOPICS).join(', ')}.`,
        '- A fact is never edited in place. A changed fact is written as a new fact that replaces the old one;',
        '  the old one moves to "Past" with the id that replaced it.',
        '- Every fact carries the date it was written and its source (the owner, or an agent and where it came from).',
        '- Only the owner saves a fact. An agent may suggest one; nothing an agent suggests is saved until the owner says so.',
        '- No customer personal information, no credentials, no passwords.',
        '- index.md is generated. Edit the topic notes, never the index.',
        '',
    ].join('\n');
}

module.exports = {
    TOPICS, FACT_MAX, newId, refuseText, renderFact, parseFact, parseTopicNote, renderTopicNote,
    renderIndex, renderRules, titleOf,
};
