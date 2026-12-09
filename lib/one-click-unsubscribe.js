/**
 * lib/one-click-unsubscribe.js
 *
 * THE one exception to "the bridge never opens a link" (WORK-TODO #88): an RFC 8058
 * one-click unsubscribe, sent for a sender the owner approved.
 *
 * LOGIC CHANGE 2026-12-08 (WORK-TODO #29, owner's decision 2026-12-06: "most are links
 * to click not needing write?"). RFC 8058 one-click is an HTTPS POST of the body
 * `List-Unsubscribe=One-Click` to the URL in the sender's `List-Unsubscribe` header,
 * offered by a `List-Unsubscribe-Post: List-Unsubscribe=One-Click` header. It needs no
 * Gmail scope (gmail.readonly stays the only one). Narrow on purpose:
 *   - POST only, never GET, and only to the HEADER url (a footer link is an arbitrary
 *     page and stays for the owner to open);
 *   - only when the sender published One-Click, only https, on port 443;
 *   - never to an IP literal, a single-label or .local/.internal/.lan host, or a name
 *     that resolves to a private, loopback or link-local address (a header is written
 *     by a stranger; the NAS sits on a private network);
 *   - no cookies, no credentials, no redirect followed (a 3xx is "not confirmed");
 *   - once per sender: a recorded attempt is not repeated;
 *   - bounded by ONE_CLICK_TIMEOUT_MS.
 *
 * LOGIC CHANGE 2026-12-09 (nightly security review of 2026-12-09): the request now connects
 * to the address that was CHECKED. The name is resolved once, every answer is checked, and
 * pinnedPost hands that address to the socket through its own `lookup`, so a name that
 * changes its answer between the check and the connection (DNS rebinding) reaches nothing
 * new. TLS still verifies the certificate against the name (SNI = the URL's host). The
 * private test is now an allowlist: only global unicast passes (lib/ip-ranges.js, every
 * IANA special-purpose range and IPv4-mapped/NAT64/6to4 forms refused).
 *
 * Never throws; every outcome is a value the caller records and replies with.
 */

'use strict';

const dns = require('dns').promises;
const https = require('https');
const net = require('net');
const { isPublicAddress } = require('./ip-ranges');

const ONE_CLICK_TIMEOUT_MS = 15000;
const BODY = 'List-Unsubscribe=One-Click';

/** Why a ledger entry cannot be one-clicked, or null when it can. */
function oneClickRefusal(entry) {
    const u = entry && entry.unsubscribe;
    if (!u || !u.url) return 'it published no unsubscribe link';
    if (u.source !== 'header') return 'its link is in the email footer, not the List-Unsubscribe header';
    if (!u.oneClick) return 'its header does not offer one-click (List-Unsubscribe-Post)';
    let url;
    try { url = new URL(u.url); } catch (_) { return 'its link does not parse'; }
    if (url.protocol !== 'https:') return 'its link is not https';
    if (url.port && url.port !== '443') return 'its link names a port other than 443';
    if (url.username || url.password) return 'its link carries a user name or password';
    const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
    if (net.isIP(host)) return 'its link is an IP address, not a name';
    if (!host.includes('.') || /\.(local|internal|lan|home|localhost)$/.test(host) || host === 'localhost') {
        return 'its link names a local host';
    }
    return null;
}

/** True for an address no public unsubscribe service has (anything but global unicast). */
function isPrivateAddress(address) {
    return !isPublicAddress(address);
}

/**
 * POST to `url`, connecting ONLY to `pinned.address` (the checked one), never re-resolving.
 * fetch-shaped: resolves { status }, rejects on a network error; `init.signal` aborts it.
 * The body of the answer is never read. `transport` is injectable for tests (http/https).
 */
function pinnedPost(url, init, pinned, transport = https) {
    return new Promise((resolve, reject) => {
        const u = new URL(url);
        const lookup = (host, opts, cb) => {
            const done = typeof opts === 'function' ? opts : cb;
            if (opts && opts.all) return done(null, [{ address: pinned.address, family: pinned.family }]);
            return done(null, pinned.address, pinned.family);
        };
        const req = transport.request({
            protocol: u.protocol, hostname: u.hostname, port: u.port || undefined, path: `${u.pathname}${u.search}`,
            method: 'POST', headers: { ...init.headers, 'Content-Length': Buffer.byteLength(init.body) },
            lookup, servername: u.hostname, agent: false,
        }, (res) => { res.resume(); resolve({ status: res.statusCode }); });
        req.on('error', reject);
        if (init.signal) {
            init.signal.addEventListener('abort', () => {
                const e = new Error('aborted'); e.name = 'AbortError'; req.destroy(e);
            }, { once: true });
        }
        req.end(init.body);
    });
}

/**
 * Send the one-click POST for one ledger entry.
 *
 * @param {Object} entry - a lib/mail-senders.js ledger entry
 * @param {{ fetchImpl?: Function, lookup?: Function, timeoutMs?: number, now?: Date }} [opts]
 *   fetchImpl(url, init, pinned) is called with the checked address; the default, pinnedPost,
 *   connects to it and nothing else.
 * @returns {Promise<{ sent: boolean, ok: boolean, status: number|null, detail: string, at: string }>}
 *   sent: a request left the bridge; ok: the sender answered 2xx.
 */
async function sendOneClick(entry, { fetchImpl = pinnedPost, lookup = dns.lookup, timeoutMs = ONE_CLICK_TIMEOUT_MS, now = new Date() } = {}) {
    const at = now.toISOString();
    const refused = oneClickRefusal(entry);
    if (refused) return { sent: false, ok: false, status: null, detail: `not sent: ${refused}`, at };
    const url = new URL(entry.unsubscribe.url);
    let pinned;
    try {
        const addrs = await lookup(url.hostname, { all: true });
        const list = (Array.isArray(addrs) ? addrs : [addrs]).map((x) => (typeof x === 'string' ? { address: x } : x));
        if (list.length === 0 || list.some((x) => isPrivateAddress(x.address))) {
            return { sent: false, ok: false, status: null, detail: 'not sent: the link\'s host resolves to a private address', at };
        }
        pinned = { address: list[0].address, family: list[0].family || net.isIP(list[0].address) };
    } catch (err) {
        return { sent: false, ok: false, status: null, detail: `not sent: the link's host does not resolve (${err.code || err.message})`, at };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    if (timer.unref) timer.unref();
    try {
        const res = await fetchImpl(url.href, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: BODY,
            redirect: 'manual',
            credentials: 'omit',
            signal: controller.signal,
        }, pinned);
        const status = res.status;
        if (status >= 200 && status < 300) return { sent: true, ok: true, status, detail: `accepted (HTTP ${status})`, at };
        if (status >= 300 && status < 400) return { sent: true, ok: false, status, detail: `not confirmed: it answered with a redirect (HTTP ${status}), which is not followed`, at };
        return { sent: true, ok: false, status, detail: `refused (HTTP ${status})`, at };
    } catch (err) {
        const why = err.name === 'AbortError' ? `no answer in ${Math.round(timeoutMs / 1000)} s` : (err.cause && err.cause.code) || err.message;
        return { sent: true, ok: false, status: null, detail: `failed: ${why}`, at };
    } finally {
        clearTimeout(timer);
    }
}

module.exports = { sendOneClick, oneClickRefusal, isPrivateAddress, pinnedPost, ONE_CLICK_TIMEOUT_MS, BODY };
