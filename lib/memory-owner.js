'use strict';

/**
 * lib/memory-owner.js
 *
 * WHO may change bot memory. Nightly security review, 2026-12-09: every agent reads the
 * vault, so a write is a standing instruction to all of them, and the allowlist alone was
 * the gate (any allowlisted person, and for the verbs no user check at all). Now every
 * write path asks isMemoryOwner: Save, Skip, Still true and Forget (lib/memory-buttons.js)
 * and `remember` / `forget` / bare `remember:` (lib/memory-commands.js).
 *
 * The owners are MEMORY_OWNER_IDS (comma-separated Slack user ids); unset, the FIRST id in
 * ALLOWED_USER_IDS (the owner). A bot's user id is never an owner unless listed. Pure.
 *
 * LOGIC CHANGE 2026-12-09: new file.
 */

const { config } = require('./config');

/** The Slack user ids allowed to write bot memory. */
function memoryOwnerIds(env = process.env, allowed = config.ALLOWED_USER_IDS) {
    const raw = env.MEMORY_OWNER_IDS;
    if (raw && raw.trim()) return raw.split(',').map((s) => s.trim()).filter(Boolean);
    return allowed && allowed[0] ? [allowed[0]] : [];
}

/** True when userId may write bot memory. */
function isMemoryOwner(userId, owners = memoryOwnerIds()) {
    return typeof userId === 'string' && userId !== '' && owners.includes(userId);
}

const NOT_OWNER = 'Only the memory owner (MEMORY_OWNER_IDS, else the first ALLOWED_USER_IDS) can change bot memory; nothing was changed.';

module.exports = { memoryOwnerIds, isMemoryOwner, NOT_OWNER };
