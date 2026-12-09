'use strict';

/**
 * lib/mail-auth.js
 *
 * Whether an email really came from the address in its From line. A From header is typed
 * by the sender, so an address allowlist alone is spoofable (nightly security review,
 * 2026-12-09: a stranger could send "Remember: ..." as the owner). Two proofs count:
 *
 *   - the message carries Gmail's SENT label: the mailbox's own account sent it (the
 *     owner mailing himself). A sender cannot set a label;
 *   - Gmail's own verdict, the TOP `Authentication-Results` header with authserv-id
 *     `mx.google.com` (Gmail prepends it on delivery, so a header the sender wrote sits
 *     below it), shows `dmarc=pass` with `header.from=` the From address's domain, or
 *     `dkim=pass` with `header.i=` / `header.d=` that domain (aligned).
 *
 * Anything else, including no verdict at all, is NOT authenticated. Pure.
 *
 * LOGIC CHANGE 2026-12-09: new file.
 */

const { senderAddress } = require('./sqtools-alerts');

/** The domain of an email's From address, lower-cased, or ''. */
function fromDomain(from) {
    const addr = senderAddress(from);
    const at = addr.lastIndexOf('@');
    return at > 0 ? addr.slice(at + 1) : '';
}

/** The `key=value` method results of one Authentication-Results header from mx.google.com. */
function googleVerdicts(header) {
    const text = String(header || '').replace(/\([^)]*\)/g, ' ');
    const parts = text.split(';').map((p) => p.trim());
    if ((parts[0] || '').toLowerCase() !== 'mx.google.com') return null;
    return parts.slice(1).map((p) => {
        const m = /^([a-z]+)\s*=\s*([a-z]+)\b(.*)$/i.exec(p);
        if (!m) return null;
        const props = {};
        for (const kv of m[3].matchAll(/([a-z.]+)\s*=\s*(\S+)/gi)) props[kv[1].toLowerCase()] = kv[2].toLowerCase();
        return { method: m[1].toLowerCase(), result: m[2].toLowerCase(), props };
    }).filter(Boolean);
}

/**
 * @param {{ from: string, labels?: string[], authResults?: string }} email
 * @returns {{ ok: boolean, how: string }}
 */
function authenticatedSender(email) {
    if (!email) return { ok: false, how: 'no email' };
    if ((email.labels || []).includes('SENT')) return { ok: true, how: 'sent by this mailbox' };
    const domain = fromDomain(email.from);
    if (!domain) return { ok: false, how: 'no From address' };
    const verdicts = googleVerdicts(email.authResults);
    if (!verdicts) return { ok: false, how: 'no Gmail authentication verdict' };
    const aligned = (v) => (v || '').replace(/^@/, '').replace(/^.*@/, '') === domain;
    if (verdicts.some((v) => v.method === 'dmarc' && v.result === 'pass' && aligned(v.props['header.from']))) {
        return { ok: true, how: `DMARC pass for ${domain}` };
    }
    if (verdicts.some((v) => v.method === 'dkim' && v.result === 'pass' && (aligned(v.props['header.i']) || aligned(v.props['header.d'])))) {
        return { ok: true, how: `DKIM pass for ${domain}` };
    }
    return { ok: false, how: `Gmail did not authenticate ${domain}` };
}

module.exports = { authenticatedSender, googleVerdicts, fromDomain };
