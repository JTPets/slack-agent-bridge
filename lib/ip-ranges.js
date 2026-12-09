'use strict';

/**
 * lib/ip-ranges.js
 *
 * THE test for "is this an address a public internet service can have": global unicast
 * only. An allowlist, not a denylist, so a special-purpose range nobody listed is refused.
 *
 * LOGIC CHANGE 2026-12-09 (nightly security review of 2026-12-09, findings on
 * lib/one-click-unsubscribe.js): the old denylist missed 198.18.0.0/15, 192.0.0.0/24, the
 * TEST-NETs, IPv6 site-local fec0::/10, NAT64 64:ff9b::/96 and IPv4-mapped addresses in hex
 * form (`::ffff:7f00:1`). Here:
 *   - IPv4 is public unless it is in an IANA special-purpose block (RFC 6890 and updates);
 *   - IPv6 is public only inside 2000::/3 (global unicast) and outside its special blocks
 *     (documentation, 6to4, Teredo/IETF, NAT64, ORCHIDv2...);
 *   - an IPv6 address that EMBEDS an IPv4 one (mapped ::ffff:0:0/96, compatible ::/96,
 *     NAT64 64:ff9b::/96) is refused outright: what it reaches depends on the network.
 * Pure; built on net.BlockList.
 */

const net = require('net');

const V4_SPECIAL = [
    ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
    ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.31.196.0', 24], ['192.52.193.0', 24],
    ['192.88.99.0', 24], ['192.168.0.0', 16], ['192.175.48.0', 24], ['198.18.0.0', 15], ['198.51.100.0', 24],
    ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
];
const V6_SPECIAL = [
    ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['100::', 64], ['2001::', 23], ['2001:db8::', 32],
    ['2002::', 16], ['3fff::', 20], ['5f00::', 16],
];

const v4Special = new net.BlockList();
for (const [a, p] of V4_SPECIAL) v4Special.addSubnet(a, p, 'ipv4');
const v6Special = new net.BlockList();
for (const [a, p] of V6_SPECIAL) v6Special.addSubnet(a, p, 'ipv6');
const v6Global = new net.BlockList();
v6Global.addSubnet('2000::', 3, 'ipv6');

/** An IPv6 address as eight 16-bit numbers, or null. */
function v6Groups(address) {
    const a = String(address).toLowerCase().split('%')[0];
    if (!net.isIPv6(a)) return null;
    let s = a;
    const dotted = /(\d+\.\d+\.\d+\.\d+)$/.exec(s);
    if (dotted) {
        const [p, q, r, t] = dotted[1].split('.').map(Number);
        s = s.slice(0, -dotted[1].length) + `${((p << 8) | q).toString(16)}:${((r << 8) | t).toString(16)}`;
    }
    const [head, tail] = s.split('::');
    const h = head ? head.split(':') : [];
    const t = tail !== undefined ? (tail ? tail.split(':') : []) : [];
    const fill = tail !== undefined ? 8 - h.length - t.length : 0;
    return [...h, ...Array(fill).fill('0'), ...t].map((g) => parseInt(g, 16));
}

/** True when an IPv6 address carries an IPv4 one in its low 32 bits (mapped, compatible, NAT64). */
function embedsIPv4(groups) {
    const zero5 = groups.slice(0, 5).every((g) => g === 0);
    if (zero5 && (groups[5] === 0xffff || groups[5] === 0)) return true;
    return groups[0] === 0x64 && groups[1] === 0xff9b;
}

/**
 * Whether a public internet host can have this address.
 * @param {string} address
 * @returns {boolean} false for anything that is not a well-formed global unicast address
 */
function isPublicAddress(address) {
    const a = String(address || '').trim().replace(/^\[|\]$/g, '');
    if (net.isIPv4(a)) return !v4Special.check(a, 'ipv4');
    const groups = v6Groups(a);
    if (!groups) return false;
    if (embedsIPv4(groups)) return false;
    const norm = groups.map((g) => g.toString(16)).join(':');
    return v6Global.check(norm, 'ipv6') && !v6Special.check(norm, 'ipv6');
}

module.exports = { isPublicAddress, V4_SPECIAL, V6_SPECIAL };
