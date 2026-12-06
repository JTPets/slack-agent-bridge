'use strict';

/**
 * lib/memory-vault-context.js
 *
 * WORK-TODO #95: what an agent is GIVEN from bot memory. Not the vault: the map of the
 * agent's topics and the facts that best match what it is working on (at most 15, at most
 * 8 KB), so memory can grow and a prompt cannot. An agent's topics are its definition's
 * `memory_topics:`; an agent that declares none reads every topic (the cap still holds).
 *
 * A vault that cannot be read is said to be unreadable, never shown as empty. An empty one
 * adds nothing to the prompt.
 *
 * LOGIC CHANGE 2026-12-06: new file.
 */

const vault = require('./memory-vault');

const MAX_FACTS = 15;
const MAX_BYTES = 8 * 1024;

function topicsOf(agent) {
    const t = agent && agent.memory_topics;
    return Array.isArray(t) && t.length ? t : null;
}

/**
 * @param {object} agent - the agent definition
 * @param {string} query - the question or task text
 * @returns {string} a prompt section, or '' when memory holds nothing for this agent
 */
function buildMemoryContext(agent, query) {
    const r = vault.lookup({ query: query || '', topics: topicsOf(agent), limit: MAX_FACTS });
    if (!r.available) return `BOT MEMORY: unavailable this time (${r.reason}). Do not assume it is empty.`;
    if (!r.map.length) return '';
    const lines = [
        'BOT MEMORY (facts the owner saved; each is dated with its source; a newer fact replaces an older one):',
        `Topics: ${r.map.map(m => `${m.topic} (${m.count} facts, last ${m.last})`).join('; ')}`,
    ];
    if (r.facts.length) {
        lines.push('Facts relevant to this request:');
        let size = lines.join('\n').length;
        for (const f of r.facts) {
            const line = `- [${f.topic}] ${f.text} (${f.at}, ${f.source})`;
            if (size + line.length + 1 > MAX_BYTES) break;
            lines.push(line);
            size += line.length + 1;
        }
    } else {
        lines.push('No saved fact matches this request.');
    }
    return lines.join('\n');
}

module.exports = { buildMemoryContext, MAX_FACTS, MAX_BYTES };
