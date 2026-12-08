'use strict';

/**
 * WORK-TODO #27 (2026-12-08): the cheap container hardening the owner approved lives as
 * LIVE keys in docker-compose.example.yml, the off-box copy of the deployment. This pins
 * them, so a later edit cannot silently comment one back out or add a capability back.
 * It reads the example only: whether the box carries them is #27's close check.
 */

const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', 'docker-compose.example.yml');

/** The `bridge` service's uncommented lines: comments and blank lines dropped. */
function liveLines(text) {
    return text.split('\n')
        .filter((l) => l.trim() !== '' && !/^\s*#/.test(l))
        .map((l) => l.replace(/\s+#.*$/, ''));
}

function hardening(text) {
    const lines = liveLines(text);
    const at = (re) => lines.findIndex((l) => re.test(l));
    const after = (i) => (i < 0 ? '' : (lines[i + 1] || '').trim());
    const capAdd = at(/^\s{4}cap_add:/);
    return {
        noNewPrivileges: after(at(/^\s{4}security_opt:\s*$/)) === '- no-new-privileges:true',
        capDropAll: after(at(/^\s{4}cap_drop:\s*$/)) === '- ALL',
        capAdd: capAdd >= 0,
        memLimit: (lines.find((l) => /^\s{4}mem_limit:/.test(l)) || '').split(':')[1],
        pidsLimit: Number((lines.find((l) => /^\s{4}pids_limit:/.test(l)) || '').split(':')[1]),
        user: (lines.find((l) => /^\s{4}user:/.test(l)) || '').split(/:\s*/).slice(1).join(':').trim(),
    };
}

describe('the #27 hardening in docker-compose.example.yml', () => {
    const h = hardening(fs.readFileSync(FILE, 'utf8'));

    test('no-new-privileges and every capability dropped, none added back', () => {
        expect(h.noNewPrivileges).toBe(true);
        expect(h.capDropAll).toBe(true);
        expect(h.capAdd).toBe(false);
    });

    test('memory and pids are bounded', () => {
        expect((h.memLimit || '').trim()).toBe('4g');
        expect(h.pidsLimit).toBeGreaterThanOrEqual(512);
    });

    test('the container still runs unprivileged, which is why dropping ALL costs nothing', () => {
        expect(h.user).toBe('"1000:100"');
    });
});

describe('negative controls: the reader sees a commented-out block as absent', () => {
    const commented = [
        'services:',
        '  bridge:',
        '    user: "1000:100"',
        '    # security_opt:',
        '    #   - no-new-privileges:true',
        '    # cap_drop:',
        '    #   - ALL',
        '    # mem_limit: 4g',
        '    # pids_limit: 1024',
    ].join('\n');

    test('the pre-2026-12-08 commented proposal fails every assertion', () => {
        const h = hardening(commented);
        expect(h.noNewPrivileges).toBe(false);
        expect(h.capDropAll).toBe(false);
        expect(h.memLimit).toBeUndefined();
        expect(Number.isNaN(h.pidsLimit)).toBe(true);
    });

    test('a cap_add is seen', () => {
        expect(hardening(`${commented}\n    cap_add:\n      - SYS_ADMIN`).capAdd).toBe(true);
    });
});
