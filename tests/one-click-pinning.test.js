/**
 * tests/one-click-pinning.test.js
 *
 * Nightly security review 2026-12-09, the one-click unsubscribe HIGH: the host was checked
 * with one DNS answer and then fetched by NAME, so a name answering public for the check and
 * private for the connection (DNS rebinding) reached the NAS's network. Now the checked
 * address is the one connected to (pinnedPost), every IANA special-purpose range is refused
 * (lib/ip-ranges.js), and a second command while one request is in flight sends nothing.
 */

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

const oneClick = require('../lib/one-click-unsubscribe');
const { isPublicAddress } = require('../lib/ip-ranges');
const senders = require('../lib/mail-senders');
const commands = require('../lib/mail-sender-commands');
const { describeBulkMail } = require('../lib/integrations/bulk-mail');

const ENTRY = {
    address: 'deals@petdeals.example', name: 'Pet Deals',
    unsubscribe: { url: 'https://mail.petdeals.example/u/abc', source: 'header', oneClick: true },
};

describe('the checked address is the connected address', () => {
    test('a rebinding name (public, then private) is resolved ONCE and the request is given the public answer', async () => {
        const answers = [[{ address: '93.184.216.34', family: 4 }], [{ address: '127.0.0.1', family: 4 }]];
        const lookup = jest.fn(async () => answers.shift());
        const fetchImpl = jest.fn(async () => ({ status: 200 }));
        const r = await oneClick.sendOneClick(ENTRY, { lookup, fetchImpl });
        expect(r.ok).toBe(true);
        expect(lookup).toHaveBeenCalledTimes(1);
        expect(fetchImpl.mock.calls[0][2]).toEqual({ address: '93.184.216.34', family: 4 });
    });

    test('one private address among the answers refuses the send', async () => {
        const lookup = async () => [{ address: '93.184.216.34', family: 4 }, { address: '::ffff:10.0.0.5', family: 6 }];
        const fetchImpl = jest.fn();
        const r = await oneClick.sendOneClick(ENTRY, { lookup, fetchImpl });
        expect(r.sent).toBe(false);
        expect(fetchImpl).not.toHaveBeenCalled();
    });

    test('the REAL pinnedPost connects to the pinned address and never resolves the name', async () => {
        let seen = null;
        const server = http.createServer((req, res) => {
            let body = '';
            req.on('data', (c) => { body += c; });
            req.on('end', () => { seen = { method: req.method, host: req.headers.host, url: req.url, body }; res.end('ok'); });
        });
        await new Promise((r) => server.listen(0, '127.0.0.1', r));
        const { port } = server.address();
        try {
            // `.invalid` never resolves (RFC 6761): reaching the server proves no lookup was made.
            const res = await oneClick.pinnedPost(`http://rebind.invalid:${port}/u?x=1`,
                { headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: oneClick.BODY },
                { address: '127.0.0.1', family: 4 }, http);
            expect(res.status).toBe(200);
            expect(seen).toEqual({ method: 'POST', host: `rebind.invalid:${port}`, url: '/u?x=1', body: oneClick.BODY });
        } finally {
            await new Promise((r) => server.close(r));
        }
    });

    test('negative control: a plain request to the same name, unpinned, does not reach the server', async () => {
        const err = await new Promise((resolve) => {
            const req = http.request({ hostname: 'rebind.invalid', port: 9, method: 'POST' }, () => resolve(null));
            req.on('error', resolve);
            req.end();
        });
        expect(err).toBeTruthy();
    });
});

describe('only global unicast is public (lib/ip-ranges.js)', () => {
    test.each(['8.8.8.8', '93.184.216.34', '2606:4700::1', '2001:4860:4860::8888'])('%s is public', (a) => {
        expect(isPublicAddress(a)).toBe(true);
    });
    test.each([
        '0.1.2.3', '10.1.1.1', '100.64.0.1', '127.0.0.1', '169.254.169.254', '172.16.0.1', '192.0.0.1',
        '192.0.2.1', '192.168.1.1', '198.18.1.1', '198.51.100.1', '203.0.113.1', '224.0.0.1', '255.255.255.255',
        '::', '::1', 'fe80::1', 'fd00::1', 'fec0::1', 'ff02::1', '2001:db8::1', '2002:c0a8::1',
        '::ffff:127.0.0.1', '::ffff:7f00:1', '::7f00:1', '64:ff9b::a00:1', 'not-an-ip',
    ])('%s is refused', (a) => {
        expect(isPublicAddress(a)).toBe(false);
        expect(oneClick.isPrivateAddress(a)).toBe(true);
    });
});

describe('one request in flight per sender', () => {
    let dir;
    let file;
    beforeEach(() => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'one-click-lock-'));
        file = path.join(dir, 'mail-senders.json');
        const headers = {
            From: 'Pet Deals <deals@petdeals.example>', Subject: 'Sale',
            'List-Unsubscribe': '<https://mail.petdeals.example/u/abc>', 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        };
        const msg = { id: 'm1', payload: { mimeType: 'text/plain', headers: Object.entries(headers).map(([name, value]) => ({ name, value })), body: { data: '' } } };
        senders.recordBulkMail([{ id: 'm1', bulk: describeBulkMail(msg) }], { now: new Date('2026-12-08T15:00:00Z'), file });
    });
    afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

    test('a second command while the first is waiting sends nothing; after it, the ledger refuses', async () => {
        const id = senders.senderId('deals@petdeals.example');
        let release;
        const fetchImpl = jest.fn(() => new Promise((r) => { release = () => r({ status: 200 }); }));
        const lookup = async () => [{ address: '93.184.216.34', family: 4 }];
        const first = commands.handleSender({ file, args: `${id} unsubscribe`, fetchImpl, lookup });
        await new Promise((r) => setImmediate(r));
        const second = await commands.handleSender({ file, args: `${id} unsubscribe`, fetchImpl, lookup });
        expect(second.ok).toBe(false);
        expect(second.text).toMatch(/being sent now/);
        release();
        expect((await first).ok).toBe(true);
        const third = await commands.handleSender({ file, args: `${id} unsubscribe`, fetchImpl, lookup });
        expect(third.text).toMatch(/already sent/);
        expect(fetchImpl).toHaveBeenCalledTimes(1);
    });
});
