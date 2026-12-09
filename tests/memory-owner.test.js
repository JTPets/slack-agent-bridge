/**
 * tests/memory-owner.test.js
 *
 * Nightly security review 2026-12-09: bot memory is read by every agent, so a write must
 * come from the memory OWNER, not merely an allowlisted person, and a Remember email must
 * be authenticated by Gmail, not just carry the owner's From line. Real vault on a temp dir,
 * real button handler and verbs.
 */

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const vault = require('../lib/memory-vault');
const suggestions = require('../lib/memory-suggestions');
const buttons = require('../lib/memory-buttons');
const commands = require('../lib/memory-commands');
const { memoryOwnerIds, isMemoryOwner } = require('../lib/memory-owner');
const { authenticatedSender } = require('../lib/mail-auth');

const OWNER = 'U_OWNER';
const STAFF = 'U_STAFF'; // on the allowlist, not the owner
const NOW = new Date('2026-12-09T15:00:00Z');
let dir;

beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'memory-owner-'));
    vault.init({ dir });
});
afterEach(() => {
    vault.init();
    fs.rmSync(dir, { recursive: true, force: true });
});

function press(action, id, user) {
    return {
        ack: jest.fn(async () => {}),
        body: { type: 'block_actions', user: { id: user }, channel: { id: 'C1' },
            message: { ts: '90.0', text: 't', blocks: [] }, actions: [{ action_id: `memory_${action}`, value: id }] },
    };
}
const deps = { isAuthorized: () => true, memoryOwners: [OWNER], now: NOW, logger: { error() {} },
    updateMessage: async () => {}, postEphemeral: async () => {} };

/** A pending suggestion or a current fact, whichever the action acts on. */
function target(action) {
    if (buttons.ACTIONS[action].on === 'suggestion') {
        return suggestions.suggest({ topic: 'vendors', text: 'Acme delivers on Tuesdays', source: 'test' }, NOW).suggestion.id;
    }
    return vault.remember({ topic: 'store', text: 'Open 9-5 Sundays', source: 'owner' }, NOW).fact.id;
}
const snapshot = () => JSON.stringify({ facts: vault.currentFacts(NOW), pending: suggestions.pending() });

describe('every memory button needs the owner', () => {
    test.each(['save', 'skip', 'keep', 'forget'])('%s by an allowlisted non-owner changes nothing', async (action) => {
        const id = target(action);
        const before = snapshot();
        const r = await buttons.handleMemoryAction(press(action, id, STAFF), deps);
        expect(r).toEqual({ ok: false, reason: 'not_owner' });
        expect(snapshot()).toBe(before);
    });

    test.each(['save', 'skip', 'keep', 'forget'])('%s by the owner is carried out (positive control)', async (action) => {
        const id = target(action);
        const r = await buttons.handleMemoryAction(press(action, id, OWNER), deps);
        expect(r.ok).toBe(true);
    });

    test('a button carrying an id of the wrong kind acts on nothing', async () => {
        const factId = target('forget');
        const before = snapshot();
        const r = await buttons.handleMemoryAction(press('save', factId, OWNER), deps);
        expect(r.ok).toBe(false);
        expect(snapshot()).toBe(before);
        expect(buttons.readAction(press('forget', 's-abcd', OWNER).body)).toEqual({ action: 'forget', id: '' });
    });
});

describe('remember / forget verbs need the owner', () => {
    test.each([STAFF, 'U0AP5PLQB44', '', undefined])('remember from %p is refused and writes nothing', async (userId) => {
        const r = await commands.handleRemember({ args: 'vendors: Acme delivers Fridays', userId, memoryOwners: [OWNER] });
        expect(r.ok).toBe(false);
        expect(r.text).toMatch(/memory owner/);
        expect(vault.currentFacts(NOW)).toHaveLength(0);
    });

    test('forget from a non-owner is refused; the owner can', async () => {
        const id = target('forget');
        const no = await commands.handleForget({ args: id, userId: STAFF, memoryOwners: [OWNER] });
        expect(no.ok).toBe(false);
        expect(vault.currentFacts(NOW).map((f) => f.id)).toContain(id);
        const yes = await commands.handleForget({ args: id, userId: OWNER, memoryOwners: [OWNER] });
        expect(yes.ok).toBe(true);
    });

    test('the owner list: MEMORY_OWNER_IDS, else the first allowlisted id; never empty-string', () => {
        expect(memoryOwnerIds({ MEMORY_OWNER_IDS: 'U1, U2' }, ['U9'])).toEqual(['U1', 'U2']);
        expect(memoryOwnerIds({}, ['U9', 'U8'])).toEqual(['U9']);
        expect(memoryOwnerIds({}, [])).toEqual([]);
        expect(isMemoryOwner('', [''])).toBe(false);
    });
});

describe('Gmail sender authentication (lib/mail-auth.js)', () => {
    const from = 'Owner <owner@example.com>';
    test.each([
        ['the SENT label', { labels: ['SENT'] }, true],
        ['DMARC pass for the domain', { authResults: 'mx.google.com; dkim=pass header.i=@example.com; dmarc=pass (p=REJECT) header.from=example.com' }, true],
        ['aligned DKIM pass', { authResults: 'mx.google.com; dkim=pass header.i=@example.com header.s=s1; spf=softfail' }, true],
        ['no verdict at all', { labels: ['INBOX'] }, false],
        ['DMARC fail', { authResults: 'mx.google.com; dmarc=fail (p=NONE) header.from=example.com' }, false],
        ['DMARC pass for ANOTHER domain', { authResults: 'mx.google.com; dmarc=pass header.from=evil.example' }, false],
        ['DKIM pass by another domain', { authResults: 'mx.google.com; dkim=pass header.i=@evil.example' }, false],
        ['a verdict not written by Gmail', { authResults: 'evil.example; dmarc=pass header.from=example.com' }, false],
    ])('%s -> %p', (_, extra, ok) => {
        expect(authenticatedSender({ from, ...extra }).ok).toBe(ok);
    });
});

test('transformEmail carries the TOP Authentication-Results header (the one Gmail prepended)', () => {
    const { transformEmail } = require('../lib/integrations/gmail-message');
    const e = transformEmail({ id: 'x', labelIds: ['INBOX'], payload: { mimeType: 'text/plain', body: { data: '' }, headers: [
        { name: 'Authentication-Results', value: 'mx.google.com; dmarc=fail header.from=example.com' },
        { name: 'From', value: 'owner@example.com' },
        { name: 'Authentication-Results', value: 'mx.google.com; dmarc=pass header.from=example.com' },
    ] } });
    expect(authenticatedSender(e).ok).toBe(false);
});

describe('bot memory refuses secrets (lib/memory-vault-note.js refuseText)', () => {
    const { refuseText } = require('../lib/memory-vault-note');
    const fake = ['xoxb', '1234567890', 'abcdefghijklmnop'].join('-');
    test.each(['the alarm code is 4512', 'PIN: 1234', 'pay to account 12345678', 'card 4111 1111 1111 1111', `token ${fake}`])('refused: %s', (t) => {
        expect(refuseText(t)).toMatch(/must not hold/);
        expect(vault.remember({ topic: 'general', text: t, source: 'owner' }, NOW).ok).toBe(false);
    });
    test.each(['Acme delivers on Tuesdays', 'The back door code changes Monday', 'Acme rep (905) 555-0100', 'Open 9-5 Sundays'])('kept: %s', (t) => {
        expect(refuseText(t)).toBeNull();
    });
});
