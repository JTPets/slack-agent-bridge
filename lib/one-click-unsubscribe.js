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
 * Residual, stated: the address is checked once and fetch resolves the name again, so a
 * name that changes its answer between the two (DNS rebinding) is not caught.
 *
 * Never throws; every outcome is a value the caller records and replies with.
 */

'use strict';

const dns = require('dns').promises;
const net = require('net');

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

/** True for an address no public unsubscribe service has. */
function isPrivateAddress(address) {
    const a = String(address).toLowerCase();
    if (net.isIPv4(a)) {
        const [p, q] = a.split('.').map(Number);
        return p === 10 || p === 127 || p === 0 || (p === 169 && q === 254) || (p === 172 && q >= 16 && q <= 31)
            || (p === 192 && q === 168) || (p === 100 && q >= 64 && q <= 127) || p >= 224;
    }
    if (a === '::1' || a === '::') return true;
    if (a.startsWith('::ffff:')) return isPrivateAddress(a.slice(7));
    return /^(fc|fd|fe8|fe9|fea|feb)/.test(a);
}

/**
 * Send the one-click POST for one ledger entry.
 *
 * @param {Object} entry - a lib/mail-senders.js ledger entry
 * @param {{ fetchImpl?: Function, lookup?: Function, timeoutMs?: number, now?: Date }} [opts]
 * @returns {Promise<{ sent: boolean, ok: boolean, status: number|null, detail: string, at: string }>}
 *   sent: a request left the bridge; ok: the sender answered 2xx.
 */
async function sendOneClick(entry, { fetchImpl = globalThis.fetch, lookup = dns.lookup, timeoutMs = ONE_CLICK_TIMEOUT_MS, now = new Date() } = {}) {
    const at = now.toISOString();
    const refused = oneClickRefusal(entry);
    if (refused) return { sent: false, ok: false, status: null, detail: `not sent: ${refused}`, at };
    const url = new URL(entry.unsubscribe.url);
    try {
        const addrs = await lookup(url.hostname, { all: true });
        const list = Array.isArray(addrs) ? addrs : [addrs];
        if (list.length === 0 || list.some((x) => isPrivateAddress(x.address || x))) {
            return { sent: false, ok: false, status: null, detail: 'not sent: the link\'s host resolves to a private address', at };
        }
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
        });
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

module.exports = { sendOneClick, oneClickRefusal, isPrivateAddress, ONE_CLICK_TIMEOUT_MS, BODY };
