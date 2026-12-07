'use strict';

/**
 * tests/security-review-state.test.js
 *
 * Owner, 2026-12-07, after the weekly cost line showed the security agent's spend: "security
 * should only run if the hash changed?". It was never built: the nightly review read the
 * last 24 hours every time, so a second run inside a day reviewed the same commits again.
 * These run the REAL runNightlyReview over a REAL local origin, with the record on a temp
 * file; only the clone source and the model are injected.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const gitReads = require('../lib/security-review-git');
const state = require('../lib/security-review-state');
const { runNightlyReview } = require('../lib/nightly-security-review');

const REPO = 'jtpets/slack-agent-bridge';
const SECURITY = {
    id: 'security', channel: 'C0SECURITY', permissions: ['github-read'], llm_provider: 'claude',
    schedule: { cron: '0 1 * * *', task: 'nightly-audit' },
};

function git(dir, args) {
    return execFileSync('git', args, {
        cwd: dir, encoding: 'utf8',
        env: { ...process.env, GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@example.invalid',
            GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@example.invalid' },
    }).trim();
}

let tmp, origin, stateFile;
beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'srs-'));
    origin = path.join(tmp, 'origin');
    fs.mkdirSync(origin);
    git(origin, ['init', '-q', '-b', 'main']);
    stateFile = path.join(tmp, 'work', 'security-review-state.json');
    state.init({ file: stateFile });
});
afterEach(() => {
    state.init({});
    fs.rmSync(tmp, { recursive: true, force: true });
});

function commit(name, content) {
    fs.writeFileSync(path.join(origin, name), content);
    git(origin, ['add', name]);
    git(origin, ['commit', '-q', '-m', `change ${name}`]);
    return git(origin, ['rev-parse', 'HEAD']);
}

function run({ postFails = false, reviewState = state } = {}) {
    const seen = { prompts: [], posts: [], ops: [] };
    const deps = {
        slack: { chat: { postMessage: async (m) => { if (postFails) throw new Error('channel_not_found'); seen.posts.push(m.text); return { ok: true }; } } },
        agent: SECURITY,
        repos: [REPO],
        git: { ...gitReads, cloneRepo: async (r, dir) => git(dir, ['clone', '-q', '--', origin, '.']) },
        llm: { runLLM: async (prompt) => { seen.prompts.push(prompt); return { output: 'No issues.' }; } },
        notifier: { notifyOps: async (t) => { seen.ops.push(t); return true; } },
        bulletinBoard: { postBulletin: (a, type, data) => ({ success: true, bulletin: { id: 'b', agentId: a, type, data } }) },
        securityFollowup: { processSecurityBulletin: async () => ({ tasks: [] }), formatFollowupSummary: () => '' },
        config: { SECURITY_FOLLOWUP_ENABLED: true, SECURITY_FOLLOWUP_INCLUDE_MEDIUM: false },
        loadAgentsFn: () => [SECURITY],
        resolveLlm: () => ({ provider: 'claude', model: null }),
        readSkill: async () => '# skill',
        reviewState,
    };
    return runNightlyReview(deps).then(verdict => ({ verdict, seen }));
}

describe('the review runs only when the hash changed', () => {
    test('a first run reviews the window and records HEAD after the post', async () => {
        const head = commit('a.js', 'const first = 1;\n');
        const { verdict, seen } = await run();
        expect(verdict.ok).toBe(true);
        expect(seen.prompts.length).toBe(1);
        expect(state.lastReviewed(REPO)).toBe(head);
    });

    test('a second run on the same HEAD calls no model and says so', async () => {
        const head = commit('a.js', 'const first = 1;\n');
        await run();
        const { verdict, seen } = await run();
        expect(verdict.ok).toBe(true);
        expect(seen.prompts).toEqual([]);
        expect(seen.posts[0]).toContain(`Unchanged since the last review, not reviewed again: ${REPO} @ ${head.slice(0, 7)}`);
    });

    test('negative control: without the record the same HEAD is reviewed again (the pre-change behaviour)', async () => {
        commit('a.js', 'const first = 1;\n');
        const none = { lastReviewed: () => null, recordReported: () => [] };
        await run({ reviewState: none });
        const { seen } = await run({ reviewState: none });
        expect(seen.prompts.length).toBe(1);
    });

    test('a new commit is reviewed from the recorded sha: only the new change reaches the model', async () => {
        commit('a.js', 'const OLD_CHANGE = 1;\n');
        await run();
        const head = commit('b.js', 'const NEW_CHANGE = 2;\n');
        const { seen } = await run();
        expect(seen.prompts.length).toBe(1);
        expect(seen.prompts[0]).toContain('NEW_CHANGE');
        expect(seen.prompts[0]).not.toContain('OLD_CHANGE');
        expect(state.lastReviewed(REPO)).toBe(head);
    });

    test('a report that did not reach Slack is not recorded, so the next run reviews it again', async () => {
        commit('a.js', 'const first = 1;\n');
        const failed = await run({ postFails: true });
        expect(failed.verdict.status).toBe('post_failed');
        expect(state.lastReviewed(REPO)).toBeNull();
        const { seen } = await run();
        expect(seen.prompts.length).toBe(1);
    });

    test('a recorded sha the clone does not hold falls back to the 24-hour window', async () => {
        commit('a.js', 'const first = 1;\n');
        state.recordReviewed(REPO, 'f'.repeat(40));
        const { seen } = await run();
        expect(seen.prompts.length).toBe(1);
    });

    test('a record that cannot be written is reported, not silent', async () => {
        commit('a.js', 'const first = 1;\n');
        fs.mkdirSync(stateFile, { recursive: true }); // a directory where the file should be
        const { verdict, seen } = await run();
        expect(verdict.status).toBe('partial');
        expect(seen.ops.join('\n')).toMatch(/was not recorded as reviewed .*the next run reviews it again/);
    });
});

describe('the record and the git reads on their own', () => {
    test('an unreadable record is treated as empty', () => {
        fs.mkdirSync(path.dirname(stateFile), { recursive: true });
        fs.writeFileSync(stateFile, '{not json');
        expect(state.lastReviewed(REPO)).toBeNull();
    });

    test('a value not shaped like a full sha never reaches git', async () => {
        for (const bad of ['--output=/tmp/x', 'HEAD', 'abc123']) {
            await expect(gitReads.getCommitsSince(origin, bad)).rejects.toThrow(/not a full commit sha/);
            await expect(gitReads.getDiffSince(origin, bad)).rejects.toThrow(/not a full commit sha/);
            await expect(gitReads.isAncestorOfHead(origin, bad)).rejects.toThrow(/not a full commit sha/);
        }
    });

    test('under jest with no init() nothing is read from or written to the live file', () => {
        state.init({});
        expect(state.recordReviewed(REPO, 'a'.repeat(40))).toEqual({ ok: true, recorded: false });
        expect(state.lastReviewed(REPO)).toBeNull();
    });
});
