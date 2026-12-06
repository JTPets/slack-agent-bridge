'use strict';

/**
 * tests/diff-parts.test.js
 *
 * WORK-TODO #91: the nightly security review gave the model `diff.slice(0, 50000)`. git
 * orders a diff by path, so on 2026-11-26 and 2026-12-06 CLAUDE.md and WORK-TODO.md filled
 * the cut and no changed code was reviewed. lib/diff-parts.js splits the diff per file, code
 * first, one model turn per part, and the coverage line is written by code.
 *
 * The last describe runs the REAL reviewRepo against a real temporary repository whose
 * first file in git's order is a 60 KB CLAUDE.md change: under the old slice the code change
 * after it never reached the model (the negative control computes that slice).
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const parts = require('../lib/diff-parts');
const gitReads = require('../lib/security-review-git');
const { reviewRepo } = require('../lib/nightly-security-review');

function fileDiff(p, body) {
    return `diff --git a/${p} b/${p}\n--- a/${p}\n+++ b/${p}\n@@ -1 +1 @@\n${body}\n`;
}

describe('splitDiffByFile and tierOf', () => {
    test('one entry per file, in git order, the whole text kept', () => {
        const diff = fileDiff('a.js', '+x') + fileDiff('docs/b.md', '+y');
        const files = parts.splitDiffByFile(diff);
        expect(files.map(f => f.path)).toEqual(['a.js', 'docs/b.md']);
        expect(files.map(f => f.text).join('')).toBe(diff);
    });

    test('empty is no files; text with no header is one unparsed entry', () => {
        expect(parts.splitDiffByFile('')).toEqual([]);
        expect(parts.splitDiffByFile('junk')).toEqual([{ path: '(unparsed diff)', text: 'junk' }]);
    });

    test('code before docs before lockfiles', () => {
        expect(parts.tierOf('lib/x.js')).toBe(0);
        expect(parts.tierOf('package.json')).toBe(0);
        expect(parts.tierOf('CLAUDE.md')).toBe(1);
        expect(parts.tierOf('docs/x.txt')).toBe(1);
        expect(parts.tierOf('package-lock.json')).toBe(2);
    });
});

describe('planDiffParts', () => {
    const big = (p, n) => ({ path: p, text: fileDiff(p, `+${'x'.repeat(n)}`) });

    test('code goes into the first part even when git printed docs first', () => {
        const plan = parts.planDiffParts([big('CLAUDE.md', 1000), big('lib/a.js', 10)], { partChars: 5000 });
        expect(plan.parts[0].files[0]).toBe('lib/a.js');
        expect(plan.total).toBe(2);
    });

    test('a file longer than a part is cut and named; nothing exceeds a part', () => {
        const plan = parts.planDiffParts([big('lib/a.js', 9000)], { partChars: 5000 });
        expect(plan.cut).toEqual(['lib/a.js']);
        expect(plan.parts[0].text.length).toBeLessThanOrEqual(5000);
        expect(plan.parts[0].text).toContain('diff cut at 5000 characters');
    });

    test('files past maxParts are skipped and named, never silently dropped', () => {
        const files = ['a.js', 'b.js', 'c.js'].map(p => big(p, 3000));
        const plan = parts.planDiffParts(files, { partChars: 4000, maxParts: 2 });
        expect(plan.parts).toHaveLength(2);
        expect(plan.skipped).toEqual(['c.js']);
        const cov = parts.formatCoverage(plan, []);
        expect(cov).toContain('2 of 3 changed file(s) reviewed in 2 part(s)');
        expect(cov).toContain('*NOT REVIEWED*');
        expect(cov).toContain('c.js');
    });
});

describe('deterministicChecks', () => {
    test('flags an added shell call, a credential shape and package.json; ignores removed lines', () => {
        const token = ['ghp', 'A'.repeat(36)].join('_');
        const files = parts.splitDiffByFile(
            fileDiff('lib/a.js', `+const r = execSync(cmd);\n-old exec(x)`) +
            fileDiff('lib/b.js', `+const t = '${token}';`) +
            fileDiff('package.json', '+"x": "1"') +
            fileDiff('lib/c.js', '-execSync(gone)'));
        const found = parts.deterministicChecks(files);
        expect(found).toEqual(expect.arrayContaining([
            'lib/a.js: an added line calls a shell or eval API',
            'lib/b.js: an added line has the shape of a credential',
            'package.json: changed (dependencies or scripts; read it)',
        ]));
        expect(found.join('\n')).not.toContain('lib/c.js');
        expect(found.join('\n')).not.toContain(token);
    });

    test('nothing flagged is said, not left blank', () => {
        const plan = parts.planDiffParts(parts.splitDiffByFile(fileDiff('a.js', '+1')));
        expect(parts.formatCoverage(plan, [])).toContain('nothing flagged');
    });
});

describe('the real reviewRepo against a repository whose docs sort first', () => {
    const CODE_LINE = 'const leaked = process.env.SLACK_BOT_TOKEN; console.log(leaked);';
    let origin;
    const git = (dir, args) => execFileSync('git', args, {
        cwd: dir, encoding: 'utf8',
        env: { ...process.env, GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@example.invalid',
            GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@example.invalid' },
    });

    beforeEach(() => {
        origin = fs.mkdtempSync(path.join(os.tmpdir(), 'diff-parts-origin-'));
        git(origin, ['init', '-q', '-b', 'main']);
        fs.writeFileSync(path.join(origin, 'config.js'), 'module.exports = {};\n');
        git(origin, ['add', '.']);
        git(origin, ['commit', '-q', '-m', 'initial']);
        fs.writeFileSync(path.join(origin, 'CLAUDE.md'), `${'documentation line\n'.repeat(3500)}`);
        fs.writeFileSync(path.join(origin, 'config.js'), `${CODE_LINE}\n`);
        git(origin, ['add', '.']);
        git(origin, ['commit', '-q', '-m', 'docs and a leak']);
    });
    afterEach(() => fs.rmSync(origin, { recursive: true, force: true }));

    test('the code change reaches the model and the coverage line is appended', async () => {
        const prompts = [];
        let fullDiff;
        const ctx = {
            git: {
                ...gitReads,
                cloneRepo: async (repo, dir) => git(dir, ['clone', '-q', '--', origin, '.']),
                getDiff: async (dir, commits) => { fullDiff = await gitReads.getDiff(dir, commits); return fullDiff; },
            },
            llm: { runLLM: async (prompt) => { prompts.push(prompt); return { output: 'HIGH: token logged - config.js:1' }; } },
        };

        const result = await reviewRepo('jtpets/slack-agent-bridge', '# skill', ctx);

        // Negative control: git printed CLAUDE.md first, and the old 50 KB slice held no code.
        expect(fullDiff.indexOf('a/CLAUDE.md')).toBeLessThan(fullDiff.indexOf('a/config.js'));
        expect(fullDiff.slice(0, 50000)).not.toContain(CODE_LINE);

        expect(prompts.length).toBeGreaterThanOrEqual(1);
        expect(prompts[0]).toContain(CODE_LINE);
        expect(prompts[0]).toMatch(/part 1 of \d+; files: config\.js/);
        expect(prompts.every(p => p.length < 60000)).toBe(true);
        expect(result.review).toContain('HIGH: token logged');
        expect(result.review).toMatch(/Coverage \(from the code, not the model\): (\d+) of \1 changed file\(s\) reviewed/);
        expect(result.review).toContain('*Reviewed only in part* (diff longer than one part): CLAUDE.md');
    });
});
