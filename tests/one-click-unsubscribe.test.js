/**
 * tests/one-click-unsubscribe.test.js
 *
 * WORK-TODO #29 (owner's decision 2026-12-06): `ASK: sender <id> unsubscribe` sends the
 * RFC 8058 one-click POST to the List-Unsubscribe header URL of a sender that offers
 * One-Click, once, and records the outcome. Real bulk-mail parsing, real ledger on a temp
 * file, real verb handler; the network is an injected fetch and DNS lookup.
 */

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const senders = require('../lib/mail-senders');
const commands = require('../lib/mail-sender-commands');
const oneClick = require('../lib/one-click-unsubscribe');
const { describeBulkMail } = require('../lib/integrations/bulk-mail');
const { decideAgentChannelVerb } = require('../lib/agent-channel-verbs');

const T0 = new Date('2026-12-08T15:00:00Z');
const PUBLIC = async () => [{ address: '93.184.216.34', family: 4 }];

let dir;
let file;
beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'one-click-'));
    file = path.join(dir, 'mail-senders.json');
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

/** A Gmail 'full' message as the inbox check fetches it. */
function gmail(id, headers) {
    return {
        id,
        payload: { mimeType: 'text/plain', headers: Object.entries({ From: 'Pet Deals <deals@petdeals.example>', Subject: 'Sale', ...headers })
            .map(([name, value]) => ({ name, value })), body: { data: '' } },
    };
}
function record(id, headers) {
    const msg = gmail(id, headers);
    senders.recordBulkMail([{ id, bulk: describeBulkMail(msg) }], { now: T0, file });
    return senders.senderId('deals@petdeals.example');
}
const ONE_CLICK_HEADERS = {
    'List-Unsubscribe': '<https://mail.petdeals.example/u/abc?x=1>, <mailto:unsub@petdeals.example>',
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
};
function fakeFetch(status = 200) {
    const calls = [];
    const fn = async (url, init) => { calls.push({ url, init }); return { status }; };
    fn.calls = calls;
    return fn;
}
const ledgerEntry = () => senders.readLedger(file).state.senders['deals@petdeals.example'];

describe('ASK: sender <id> unsubscribe', () => {
    test('a one-click sender gets ONE POST of the RFC 8058 body to its header URL, and is marked unsubscribed', async () => {
        const id = record('m1', ONE_CLICK_HEADERS);
        const fetchImpl = fakeFetch(200);
        const r = await commands.handleSender({ file, args: `${id} unsubscribe`, fetchImpl, lookup: PUBLIC, now: T0, userId: 'U1' });
        expect(r.ok).toBe(true);
        expect(r.text).toMatch(/One-click unsubscribe sent/);
        expect(fetchImpl.calls).toHaveLength(1);
        const { url, init } = fetchImpl.calls[0];
        expect(url).toBe('https://mail.petdeals.example/u/abc?x=1');
        expect(init).toMatchObject({ method: 'POST', body: 'List-Unsubscribe=One-Click', redirect: 'manual', credentials: 'omit' });
        expect(init.headers['Content-Type']).toBe('application/x-www-form-urlencoded');
        expect(ledgerEntry()).toMatchObject({ verdict: 'unsubscribed', verdictBy: 'U1', oneClick: { ok: true, status: 200 } });

        // once per sender: a second command sends nothing
        const again = await commands.handleSender({ file, args: `${id} unsubscribe`, fetchImpl, lookup: PUBLIC, now: T0 });
        expect(again.ok).toBe(false);
        expect(again.text).toMatch(/already sent/);
        expect(fetchImpl.calls).toHaveLength(1);
    });

    test('a sender with no List-Unsubscribe-Post is refused and nothing is sent (negative control for the header rule)', async () => {
        const id = record('m1', { 'List-Unsubscribe': '<https://mail.petdeals.example/u/abc>' });
        const fetchImpl = fakeFetch();
        const r = await commands.handleSender({ file, args: `${id} unsubscribe`, fetchImpl, lookup: PUBLIC });
        expect(r.ok).toBe(false);
        expect(r.text).toMatch(/does not offer one-click/);
        expect(fetchImpl.calls).toHaveLength(0);
        expect(ledgerEntry().verdict).toBeNull();
    });

    test('a refusal or a redirect is recorded, not marked unsubscribed, and not sent again', async () => {
        const id = record('m1', ONE_CLICK_HEADERS);
        const fetchImpl = fakeFetch(302);
        const r = await commands.handleSender({ file, args: `${id} unsubscribe`, fetchImpl, lookup: PUBLIC, now: T0 });
        expect(r.ok).toBe(false);
        expect(r.text).toMatch(/redirect \(HTTP 302\), which is not followed/);
        expect(ledgerEntry()).toMatchObject({ verdict: null, oneClick: { ok: false, status: 302 } });
        await commands.handleSender({ file, args: `${id} unsubscribe`, fetchImpl, lookup: PUBLIC, now: T0 });
        expect(fetchImpl.calls).toHaveLength(1);
    });

    test('a host that resolves to a private address is never contacted, and may be retried', async () => {
        const id = record('m1', ONE_CLICK_HEADERS);
        const fetchImpl = fakeFetch();
        const r = await commands.handleSender({ file, args: `${id} unsubscribe`, fetchImpl, lookup: async () => [{ address: '192.168.1.20' }] });
        expect(r.text).toMatch(/private address/);
        expect(fetchImpl.calls).toHaveLength(0);
        expect(ledgerEntry().oneClick).toBeUndefined();
    });

    test('a hung request is bounded', async () => {
        const entry = { unsubscribe: { url: 'https://mail.petdeals.example/u', oneClick: true, source: 'header' } };
        const hang = (url, init) => new Promise((_, reject) => init.signal.addEventListener('abort', () => {
            const e = new Error('aborted'); e.name = 'AbortError'; reject(e);
        }));
        const r = await oneClick.sendOneClick(entry, { fetchImpl: hang, lookup: PUBLIC, timeoutMs: 20 });
        expect(r).toMatchObject({ sent: true, ok: false });
        expect(r.detail).toMatch(/no answer/);
    });

    test('the verb is recognised in an agent channel and refused there, never handed to a model', () => {
        expect(decideAgentChannelVerb('sender 1a2b3c4d unsubscribe', [])).toMatchObject({ action: 'refuse', verb: 'sender' });
    });
});

describe('oneClickRefusal: only the header URL, only https, never a local host', () => {
    const entry = (url, more = {}) => ({ unsubscribe: { url, oneClick: true, source: 'header', ...more } });
    test.each([
        [entry('https://mail.petdeals.example/u'), null],
        [entry('https://mail.petdeals.example/u', { source: 'footer' }), /footer/],
        [entry('https://mail.petdeals.example/u', { oneClick: false }), /one-click/],
        [entry('http://mail.petdeals.example/u'), /not https/],
        [entry('https://mail.petdeals.example:8443/u'), /port/],
        [entry('https://user:pw@mail.petdeals.example/u'), /user name/],
        [entry('https://10.0.0.5/u'), /IP address/],
        [entry('https://[::1]/u'), /IP address/],
        [entry('https://nas/u'), /local host/],
        [entry('https://nas.local/u'), /local host/],
        [{ unsubscribe: null }, /no unsubscribe link/],
    ])('%j', (e, expected) => {
        const r = oneClick.oneClickRefusal(e);
        if (expected === null) expect(r).toBeNull(); else expect(r).toMatch(expected);
    });

    test('private address ranges', () => {
        for (const a of ['10.1.2.3', '127.0.0.1', '172.16.0.1', '192.168.0.1', '169.254.1.1', '100.100.1.1', '::1', 'fd00::1', '::ffff:192.168.1.1']) {
            expect(oneClick.isPrivateAddress(a)).toBe(true);
        }
        for (const a of ['93.184.216.34', '8.8.8.8', '2606:4700::1']) expect(oneClick.isPrivateAddress(a)).toBe(false);
    });
});
