'use strict';

/**
 * lib/memory-vault-words.js
 *
 * WORK-TODO #95 (owner, 2026-12-06: "make context massive but look ups cheap"). The word
 * half of the bot memory vault: normalising text to words, the duplicate rule, and the
 * scoring that picks the few facts an agent is given. Pure: no file, no clock.
 *
 * LOGIC CHANGE 2026-12-06: new file.
 */

/** Words too common to say what a fact is about. */
const STOP_WORDS = new Set((
    'a an and are as at be been but by can could did do does for from had has have he her his ' +
    'i if in into is it its just me my no not now of on or our out she so than that the their them ' +
    'then there these they this to too up us was we were what when where which who will with you your ' +
    'about after again all also any because before being both each few more most other over own same ' +
    'should some such only very once until while how why would here off'
).split(' '));

/** Two facts in one topic sharing this much of the smaller one's words are one fact. */
const DUPLICATE_OVERLAP = 0.8;

/**
 * The distinct meaningful words of a text: lower-cased, split on anything that is not a
 * letter or digit, stop words and one-letter words dropped.
 * @param {string} text
 * @returns {string[]}
 */
function words(text) {
    const out = new Set();
    for (const w of String(text || '').toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
        if (w.length > 1 && !STOP_WORDS.has(w)) out.add(w);
    }
    return [...out];
}

/**
 * Whether `text` repeats `existing`: the same word set, or an overlap of at least
 * DUPLICATE_OVERLAP of the smaller set when both have three words or more.
 * @returns {boolean}
 */
function isDuplicate(text, existing) {
    const a = new Set(words(text));
    const b = new Set(words(existing));
    if (a.size === 0 || b.size === 0) return false;
    let shared = 0;
    for (const w of a) if (b.has(w)) shared++;
    if (shared === a.size && shared === b.size) return true;
    const smaller = Math.min(a.size, b.size);
    return smaller >= 3 && shared / smaller >= DUPLICATE_OVERLAP;
}

/**
 * The word index: word -> ids of the current facts holding it.
 * @param {Array<{id: string, text: string}>} facts
 * @returns {Object<string, string[]>}
 */
function buildWordIndex(facts) {
    const index = {};
    for (const f of facts) {
        for (const w of words(f.text)) (index[w] = index[w] || []).push(f.id);
    }
    return index;
}

/**
 * The facts that best match a query, through the word index: each query word a fact holds
 * scores log(1 + N / facts-holding-it), so a rare word counts for more than a common one.
 * Ties go to the newer fact. Facts matching nothing are not returned.
 *
 * @param {object} p
 * @param {Array<object>} p.facts - current facts ({ id, text, at })
 * @param {Object<string, string[]>} p.index - buildWordIndex(facts)
 * @param {string} p.query
 * @param {number} [p.limit]
 * @returns {Array<object>} facts, best first
 */
function scoreFacts({ facts, index, query, limit = 15 }) {
    const n = facts.length;
    const score = new Map();
    for (const w of words(query)) {
        const ids = index[w];
        if (!ids) continue;
        const weight = Math.log(1 + n / ids.length);
        for (const id of ids) score.set(id, (score.get(id) || 0) + weight);
    }
    return facts
        .filter(f => score.has(f.id))
        .sort((x, y) => (score.get(y.id) - score.get(x.id)) || String(y.at).localeCompare(String(x.at)))
        .slice(0, limit);
}

/** The hottest words: the "heat map" of what memory is mostly about. */
function hotWords(index, limit = 10) {
    return Object.entries(index)
        .map(([w, ids]) => [w, ids.length])
        .sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0]))
        .slice(0, limit);
}

module.exports = { words, isDuplicate, buildWordIndex, scoreFacts, hotWords, STOP_WORDS, DUPLICATE_OVERLAP };
