'use strict';

/**
 * tests/helpers/bridge-sources.js
 *
 * WORK-TODO #10 (2026-12-06): what the bridge-wiring guards read since bridge-agent.js
 * became a composition root. Before the split each of them read bridge-agent.js alone;
 * the rule a guard is about now lives in the part that holds it, so a guard reads that
 * part, or every part when its claim is about the whole process.
 *
 *   PARTS / PART_FILES      bridge-agent.js and every part it was split into, by name
 *   partSource(name)        one part's source ('bridge-agent' is the root itself)
 *   bridgeSource()          every part, root first, for claims about the whole process
 *
 * Declared, not scanned. tests/bridge-parts.test.js fails when a lib module whose header
 * says it moved out of bridge-agent.js on 2026-12-06 is missing here, and when a part
 * here is not required by the root (directly, or by a part that is).
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');

const PARTS = [
    'bridge-agent',
    'process-task', 'conversation', 'conversation-commands', 'conversation-answer',
    'poll-loop', 'poll-sweep', 'poll-task-intake', 'bot-task-check', 'skip-reason',
    'dispatch-drain', 'rate-limit-pause', 'status-response', 'text-truncate',
    'channel-startup', 'startup-recovery', 'background-watches', 'socket-routing',
    'graceful-shutdown',
];
const PART_FILES = Object.fromEntries(PARTS.map((n) => [
    n, n === 'bridge-agent' ? path.join(ROOT, 'bridge-agent.js') : path.join(ROOT, 'lib', `${n}.js`),
]));

function partSource(name) {
    if (!PART_FILES[name]) throw new Error(`no bridge part named ${name}`);
    return fs.readFileSync(PART_FILES[name], 'utf8');
}

function bridgeSource() {
    return PARTS.map(partSource).join('\n');
}

module.exports = { ROOT, PARTS, PART_FILES, partSource, bridgeSource };
