'use strict';

/**
 * lib/memory-capture.js
 *
 * WORK-TODO #95 phase 2 (owner, 2026-12-06: "i am not a good note taker"; "suggestion saves
 * for sure!"). Where suggested saves come from, and how they are offered:
 *
 *   - an agent's ASK: answer to a PERSON may end with up to MAX_PER_ANSWER lines
 *     `REMEMBER? <topic>: <fact>` (the prompt section SUGGEST_INSTRUCTIONS asks for them).
 *     extractSuggestions takes them out of the reply; offerSuggestions records them and posts
 *     them in the answer's thread with Save / Skip (lib/memory-buttons.js).
 *   - an email from the owner's own address (MEMORY_EMAIL_SENDERS) with "Remember" in the
 *     subject, read by the inbox check: captureRememberEmails proposes the subject's fact (or
 *     the first line of the body when the subject holds only "Remember"). The email is
 *     untrusted text: it is escaped, it only PROPOSES, and the owner's Save decides.
 *
 * LOGIC CHANGE 2026-12-09 (nightly security review): a From address is typed by the sender,
 * so a Remember email must ALSO be authenticated (lib/mail-auth.js: Gmail's SENT label, or
 * Gmail's DMARC/aligned-DKIM pass for that address's domain). MEMORY_EMAIL_SENDERS has no
 * default (no address in the code): unset, no email is captured. The email's raw text is
 * no longer kept with the suggestion (it went into the vault's git history).
 *
 * Nothing here writes a fact. Posts go through the redacting Slack client. Never throws.
 *
 * LOGIC CHANGE 2026-12-08: new file.
 */

const suggestions = require('./memory-suggestions');
const { buildSuggestionBlocks } = require('./memory-buttons');
const { TOPICS, FACT_MAX } = require('./memory-vault-note');
const { senderAddress } = require('./sqtools-alerts');
const { authenticatedSender } = require('./mail-auth');

const MAX_PER_ANSWER = 3;
const MARKER = /^\s*REMEMBER\?\s*(.+)$/i;
const DEFAULT_MEMORY_SENDERS = '';

const SUGGEST_INSTRUCTIONS = '\n\n## Suggesting a memory\n'
    + 'If the person states a durable fact worth keeping (a vendor contact or delivery day, changed store hours, '
    + `a decision about how things are done), you may end your reply with at most ${MAX_PER_ANSWER} lines of the form\n`
    + '  REMEMBER? <topic>: <the fact, one sentence>\n'
    + `Topics: ${Object.keys(TOPICS).join(', ')}. The person decides with a Save or Skip button; nothing is saved unless they press Save. `
    + 'Suggest only facts the person said or confirmed, never guesses, never customer personal information or credentials.\n';

/** `topic: fact` to its parts; an unknown or missing topic is general. */
function splitTopic(text) {
    const m = /^([a-z]+)\s*:\s*(.+)$/i.exec(String(text).trim());
    if (m && TOPICS[m[1].toLowerCase()]) return { topic: m[1].toLowerCase(), text: m[2].trim() };
    return { topic: 'general', text: String(text).trim() };
}

/**
 * Take the REMEMBER? lines out of an answer.
 * @returns {{ text: string, proposals: Array<{ topic: string, text: string }> }}
 */
function extractSuggestions(output) {
    const keep = [];
    const proposals = [];
    for (const line of String(output || '').split('\n')) {
        const m = MARKER.exec(line);
        if (!m) { keep.push(line); continue; }
        if (proposals.length < MAX_PER_ANSWER) proposals.push(splitTopic(m[1]));
    }
    return { text: keep.join('\n').trimEnd(), proposals };
}

/**
 * Record proposals and post them with Save / Skip. One post for all of them.
 *
 * @param {object} p - { slack, channel, threadTs?, proposals, source, origin?, intro?, now? }
 * @returns {Promise<{ offered: Array, refused: Array, posted: boolean, error?: string }>}
 */
async function offerSuggestions({ slack, channel, threadTs = null, proposals, source, origin = {}, intro, now = new Date() }) {
    const offered = [];
    const refused = [];
    try {
        for (const p of proposals) {
            const r = suggestions.suggest({ ...p, source, origin }, now);
            if (r.ok && !r.existing) offered.push(r.suggestion);
            else if (!r.ok) refused.push({ ...p, reason: r.reason });
        }
    } catch (err) {
        console.error('[memory-capture] Could not record a suggestion:', err.message);
        return { offered, refused, posted: false, error: err.message };
    }
    if (!offered.length) return { offered, refused, posted: false };
    const text = intro || `:brain: Worth remembering? (${offered.length})`;
    try {
        await slack.chat.postMessage({
            channel, text, blocks: buildSuggestionBlocks(text, offered), unfurl_links: false,
            ...(threadTs ? { thread_ts: threadTs } : {}),
        });
        return { offered, refused, posted: true };
    } catch (err) {
        console.error('[memory-capture] Could not post suggestions:', err.message);
        return { offered, refused, posted: false, error: err.message };
    }
}

/** The owner's addresses a Remember email may come from, lower-cased. */
function memorySenders(raw = process.env.MEMORY_EMAIL_SENDERS || DEFAULT_MEMORY_SENDERS) {
    return String(raw).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
}

/** The fact a Remember email proposes, or null. */
function emailProposal(email) {
    const m = /\bremember\b\s*[:\-–—]?\s*(.*)$/i.exec(String(email.subject || ''));
    if (!m) return null;
    let text = m[1].trim();
    if (!text) text = (String(email.body || '').split('\n').map((l) => l.trim()).find(Boolean) || '');
    text = text.replace(/\s+/g, ' ').slice(0, FACT_MAX);
    return text ? splitTopic(text) : null;
}

/**
 * The inbox check's step: Remember emails from the owner become suggested saves.
 *
 * @param {object} p - { emails, slack, channel, now?, senders? }
 * @returns {Promise<{ captured: number, error: string|null }>}
 */
async function captureRememberEmails({ emails, slack, channel, now = new Date(), senders = memorySenders() }) {
    const mine = (emails || []).filter((e) => senders.includes(senderAddress(e.from))
        && authenticatedSender(e).ok && emailProposal(e));
    if (!mine.length) return { captured: 0, error: null };
    if (!slack || !channel) return { captured: 0, error: 'no channel to offer Remember emails in' };
    let captured = 0;
    const errors = [];
    for (const e of mine) {
        const r = await offerSuggestions({
            slack, channel, proposals: [emailProposal(e)], now,
            source: 'owner by email', origin: { gmailId: e.id },
            intro: `:brain: From a "Remember" email (${authenticatedSender(e).how}). Save it?`,
        });
        captured += r.offered.length;
        if (r.error) errors.push(r.error);
    }
    return { captured, error: errors.length ? errors.join('; ') : null };
}

module.exports = {
    SUGGEST_INSTRUCTIONS, MAX_PER_ANSWER, extractSuggestions, offerSuggestions, captureRememberEmails,
    emailProposal, memorySenders, splitTopic,
};
