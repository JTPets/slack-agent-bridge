'use strict';

/**
 * WORK-TODO #95 (owner, 2026-12-06): bot memory as a Markdown vault. Real files and real git
 * in a temp directory; nothing mocked but the clock where a date matters.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const vault = require('../lib/memory-vault');
const note = require('../lib/memory-vault-note');
const words = require('../lib/memory-vault-words');

let dir;
const NOW = new Date('2026-12-06T17:00:00Z');

beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'memory-vault-'));
    vault.init({ dir });
});
afterEach(() => {
    vault.init();
    fs.rmSync(dir, { recursive: true, force: true });
});

function save(topic, text, extra = {}) {
    return vault.remember({ topic, text, source: 'owner via Slack', ...extra }, NOW);
}

describe('words', () => {
    test('normalised, distinct, stop words and one-letter words dropped', () => {
        expect(words.words('The Acme truck delivers on Tuesdays, the TRUCK!')).toEqual(['acme', 'truck', 'delivers', 'tuesdays']);
    });

    test('duplicates: the same words, or 80% of the smaller set', () => {
        expect(words.isDuplicate('Acme delivers Tuesdays', 'acme DELIVERS tuesdays.')).toBe(true);
        expect(words.isDuplicate('Acme delivers fresh food Tuesdays', 'Acme delivers fresh food Tuesdays mornings')).toBe(true);
        expect(words.isDuplicate('Acme delivers Tuesdays', 'Acme delivers Mondays')).toBe(false);
    });

    test('a rarer shared word outranks a common one, and nothing matching is not returned', () => {
        const facts = [
            { id: 'm-1', text: 'Acme store order', at: '2026-01-01' },
            { id: 'm-2', text: 'Bolt store order', at: '2026-01-02' },
            { id: 'm-3', text: 'Acme invoice terms net 30', at: '2026-01-03' },
            { id: 'm-4', text: 'Staff rota', at: '2026-01-04' },
        ];
        const index = words.buildWordIndex(facts);
        const got = words.scoreFacts({ facts, index, query: 'acme invoice' }).map(f => f.id);
        expect(got).toEqual(['m-3', 'm-1']);
    });
});

describe('the note format', () => {
    test('a fact round-trips through its bullet line', () => {
        const f = { id: 'm-abc12345', topic: 'vendors', text: 'Acme delivers Tuesdays', at: '2026-12-06', source: 'owner via Slack', expires: '2026-12-31', supersedes: 'm-old00001', current: true };
        const back = note.parseFact(note.renderFact(f), { topic: 'vendors', section: 'current', fallbackAt: 'x' });
        expect(back).toMatchObject({ id: f.id, text: f.text, at: f.at, source: f.source, expires: f.expires, supersedes: f.supersedes, current: true });
    });

    test('a bullet written by hand in Obsidian is still a fact, never dropped', () => {
        const facts = note.parseTopicNote('# Vendors\n\n## Current\n- Call Bolt before 10am\n\n## Past\n- old thing\n', { topic: 'vendors', fallbackAt: '2026-12-01' });
        expect(facts).toHaveLength(2);
        expect(facts[0]).toMatchObject({ text: 'Call Bolt before 10am', current: true, source: 'written in the vault', at: '2026-12-01' });
        expect(facts[0].id).toMatch(/^h-[0-9a-f]{8}$/);
        expect(facts[1].current).toBe(false);
    });

    test('a text that would break the note is refused', () => {
        expect(note.refuseText('')).toMatch(/empty/);
        expect(note.refuseText('a\nb')).toMatch(/one line/);
        expect(note.refuseText('x'.repeat(301))).toMatch(/300/);
        expect(note.refuseText('a · b')).toMatch(/separates/);
        expect(note.refuseText('fine fact')).toBeNull();
    });
});

describe('remember, forget, and the vault on disk', () => {
    test('a saved fact lands in its topic note, the map, the word index, RULES.md and one git commit', () => {
        const r = save('vendors', 'Acme delivers Tuesdays now');
        expect(r.ok).toBe(true);
        expect(r.committed).toBe(true);
        const md = fs.readFileSync(path.join(dir, 'topics', 'vendors.md'), 'utf8');
        expect(md).toContain(`- Acme delivers Tuesdays now · 2026-12-06 · owner via Slack · ^${r.fact.id}`);
        expect(fs.readFileSync(path.join(dir, 'index.md'), 'utf8')).toMatch(/\[\[topics\/vendors\\\|Vendors\]\] \| 1 \| 2026-12-06/);
        expect(JSON.parse(fs.readFileSync(path.join(dir, 'words.json'), 'utf8')).words.acme).toEqual([r.fact.id]);
        expect(fs.existsSync(path.join(dir, 'RULES.md'))).toBe(true);
        const log = execFileSync('git', ['-C', dir, 'log', '--oneline'], { encoding: 'utf8' });
        expect(log).toContain(`remember ${r.fact.id} (vendors)`);
    });

    test('a duplicate is refused with the fact it repeats, and nothing is written', () => {
        const first = save('vendors', 'Acme delivers Tuesdays');
        const before = fs.readFileSync(path.join(dir, 'topics', 'vendors.md'), 'utf8');
        const r = save('vendors', 'acme delivers tuesdays!');
        expect(r.ok).toBe(false);
        expect(r.duplicateOf.id).toBe(first.fact.id);
        expect(fs.readFileSync(path.join(dir, 'topics', 'vendors.md'), 'utf8')).toBe(before);
    });

    test('replaces moves the old fact to Past, linked to the new one', () => {
        const old = save('vendors', 'Acme delivers Mondays');
        const r = save('vendors', 'Acme delivers Tuesdays now', { replaces: old.fact.id });
        expect(r.ok).toBe(true);
        const facts = vault.readTopic('vendors');
        expect(facts.find(f => f.id === old.fact.id)).toMatchObject({ current: false, replacedBy: r.fact.id });
        expect(facts.find(f => f.id === r.fact.id)).toMatchObject({ current: true, supersedes: old.fact.id });
    });

    test('an unknown topic, a bad expiry and a replaces id that is not current are refused', () => {
        expect(save('customers', 'x').ok).toBe(false);
        expect(save('store', 'Closed Boxing Day', { expires: 'tomorrow' }).ok).toBe(false);
        expect(save('store', 'Open late Fridays', { replaces: 'm-nothere1' }).reason).toMatch(/not a current fact/);
        expect(fs.existsSync(path.join(dir, 'topics', 'store.md'))).toBe(false);
    });

    test('an expired fact stops being current on its date', () => {
        save('store', 'Closed for inventory', { expires: '2026-12-10' });
        const later = new Date('2026-12-11T17:00:00Z');
        expect(vault.lookup({ query: 'closed inventory' }, NOW).facts).toHaveLength(1);
        expect(vault.lookup({ query: 'closed inventory' }, later).facts).toHaveLength(0);
    });

    test('forget keeps the fact under Past and drops it from lookups', () => {
        const r = save('staff', 'Sam opens on Saturdays');
        expect(vault.forget(r.fact.id, NOW).ok).toBe(true);
        expect(vault.readTopic('staff')[0]).toMatchObject({ current: false, forgotten: true });
        expect(vault.lookup({ query: 'Sam Saturdays' }, NOW).facts).toEqual([]);
        expect(vault.forget(r.fact.id, NOW).ok).toBe(false);
    });

    test('lookup stays within the given topics', () => {
        save('vendors', 'Acme order cutoff is noon');
        save('store', 'Acme shelf is aisle 3');
        const r = vault.lookup({ query: 'acme', topics: ['store'] }, NOW);
        expect(r.facts.map(f => f.topic)).toEqual(['store']);
        expect(r.map).toEqual([{ topic: 'store', count: 1, last: '2026-12-06' }]);
    });

    test('the live vault is never written under jest', () => {
        vault.init();
        expect(() => save('general', 'x y z')).toThrow(/refusing to write the live vault/);
    });
});

describe('what an agent is given', () => {
    const { buildMemoryContext, MAX_BYTES } = require('../lib/memory-vault-context');

    test('only its own topics, only the matching facts, and the map', () => {
        save('vendors', 'Acme delivers Tuesdays');
        save('sqtools', 'Cycle counts run Sunday night');
        const text = buildMemoryContext({ memory_topics: ['vendors', 'owner'] }, 'when does Acme deliver?');
        expect(text).toContain('[vendors] Acme delivers Tuesdays (2026-12-06, owner via Slack)');
        expect(text).not.toContain('Cycle counts');
        expect(text).toContain('Topics: vendors (1 facts');
    });

    test('an empty vault adds nothing; an unreadable one says so', () => {
        expect(buildMemoryContext({}, 'anything')).toBe('');
        fs.mkdirSync(path.join(dir, 'topics'), { recursive: true });
        fs.mkdirSync(path.join(dir, 'topics', 'vendors.md'));
        expect(buildMemoryContext({}, 'anything')).toMatch(/unavailable this time/);
    });

    test('the injection is capped in bytes however many facts match', () => {
        for (let i = 0; i < 40; i++) save('general', `Widget ${i} ${'detail'.repeat(5)}${i} ${'x'.repeat(200)}${i}`);
        const text = buildMemoryContext({}, 'widget');
        expect(text.length).toBeLessThanOrEqual(MAX_BYTES);
        expect((text.match(/^- \[general\]/gm) || []).length).toBeLessThanOrEqual(15);
    });

    test('the ASK: prompt carries it (negative control: absent before anything is saved)', async () => {
        const { buildEnrichedPrompt } = require('../lib/agent-context');
        const agent = { id: 'tester', system_prompt: 'You test.' };
        expect(await buildEnrichedPrompt(agent, 'acme?')).not.toContain('BOT MEMORY');
        save('vendors', 'Acme delivers Tuesdays');
        expect(await buildEnrichedPrompt(agent, 'acme?')).toContain('Acme delivers Tuesdays');
    });
});

describe('the verbs', () => {
    const cmd = require('../lib/memory-commands');
    const router = require('../lib/command-router');
    const OWNER_ID = 'U_OWNER';
    const savedOwners = process.env.MEMORY_OWNER_IDS;
    beforeAll(() => { process.env.MEMORY_OWNER_IDS = OWNER_ID; });
    afterAll(() => {
        if (savedOwners === undefined) delete process.env.MEMORY_OWNER_IDS;
        else process.env.MEMORY_OWNER_IDS = savedOwners;
    });
    const { decideAgentChannelVerb } = require('../lib/agent-channel-verbs');

    test('parseRemember reads topic, replaces and until; no topic is general', () => {
        expect(cmd.parseRemember('vendors: Acme delivers Tuesdays (replaces m-abc12345) (until 2026-12-31)'))
            .toEqual({ topic: 'vendors', text: 'Acme delivers Tuesdays', replaces: 'm-abc12345', expires: '2026-12-31' });
        expect(cmd.parseRemember('Note: the alarm code changed')).toMatchObject({ topic: 'general', text: 'Note: the alarm code changed' });
    });

    test('`remember: <fact>` as the owner types it reaches the verb', async () => {
        const r = await router.runCommand('remember: vendors: Acme delivers <Tuesdays>', { userId: OWNER_ID });
        expect(r).toMatchObject({ handled: true, verb: 'remember', ok: true });
        expect(r.text).toContain('Acme delivers &lt;Tuesdays&gt;');
        const m = await router.runCommand('memory vendors');
        expect(m.text).toContain('*vendors* (1)');
        const f = await router.runCommand('memory find tuesdays');
        expect(f.text).toContain('[vendors]');
    });

    test('a duplicate is refused with the id to replace', async () => {
        await router.runCommand('remember vendors: Acme delivers Tuesdays', { userId: OWNER_ID });
        const r = await router.runCommand('remember vendors: acme delivers tuesdays', { userId: OWNER_ID });
        expect(r.ok).toBe(false);
        expect(r.text).toMatch(/\(replaces m-[0-9a-z]+\)/);
    });

    test('remember and forget run in an agent channel (the owner asked for any bot channel); create still does not', () => {
        expect(decideAgentChannelVerb('remember: vendors: Acme delivers Tuesdays').action).toBe('run');
        expect(decideAgentChannelVerb('forget m-abc12345').action).toBe('run');
        expect(decideAgentChannelVerb('memory find acme').action).toBe('run');
        expect(decideAgentChannelVerb('activate secretary', ['secretary']).action).toBe('refuse');
    });
});
