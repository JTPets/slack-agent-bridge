'use strict';

/**
 * lib/memory-review.js
 *
 * WORK-TODO #95 phase 2: the monthly "still true?" post. Deterministic task `memory-review`,
 * scheduled from the bridge agent's `schedules:` map (1st of the month, 09:00 Toronto) and
 * run now by `ASK: memory-review`. It lists the current facts nobody has written or
 * confirmed in STALE_DAYS (lib/memory-vault.js staleFacts), oldest first, in ONE post in
 * the bridge's channel, each with Still true / Forget (lib/memory-buttons.js). The owner
 * asked for fewer alerts (#16): a month with nothing stale posts nothing on its schedule;
 * asked on demand, it says so. An unreadable vault is a failure, never "nothing stale".
 *
 * LOGIC CHANGE 2026-12-08: new file.
 */

const vault = require('./memory-vault');
const { buildReviewBlocks, MAX_ROWS } = require('./memory-buttons');

const STALE_DAYS = 180;

/**
 * @param {object} p - { slack, agent, onDemand?, now? }
 * @returns {Promise<{ ok: boolean, channel?: string, stale?: number, posted?: boolean, status?: string, error?: string }>}
 */
async function runMemoryReview({ slack, agent, onDemand = false, now = new Date() }) {
    const channel = agent && agent.channel;
    if (!slack || !channel) return { ok: false, error: 'no channel to post the still-true review in' };
    let stale;
    try {
        stale = vault.staleFacts(STALE_DAYS, now);
    } catch (err) {
        return { ok: false, channel, error: `the memory vault could not be read: ${err.message}` };
    }
    if (!stale.length) {
        if (!onDemand) return { ok: true, channel, stale: 0, posted: false, status: 'nothing stale' };
        await slack.chat.postMessage({ channel, text: `:brain: Nothing in bot memory is older than ${STALE_DAYS} days without a check.`, unfurl_links: false });
        return { ok: true, channel, stale: 0, posted: true };
    }
    const more = stale.length > MAX_ROWS ? `\n_${stale.length - MAX_ROWS} more after these; next month's post shows them, or \`ASK: memory-review\` again._` : '';
    const text = `:brain: *Still true?* ${stale.length} fact(s) in bot memory not written or confirmed in ${STALE_DAYS} days. `
        + `Press *Still true* to keep one for another ${STALE_DAYS} days, or *Forget*.${more}`;
    try {
        await slack.chat.postMessage({ channel, text, blocks: buildReviewBlocks(text, stale), unfurl_links: false });
    } catch (err) {
        return { ok: false, channel, error: `the still-true post failed: ${err.message}` };
    }
    return { ok: true, channel, stale: stale.length, posted: true };
}

module.exports = { runMemoryReview, STALE_DAYS };
