'use strict';

// WORK-TODO #89: a time written into a model prompt is the store's wall clock with the zone
// named. The task history every agent is given carried the raw ISO string (UTC) and the model
// read it as local: the secretary called a 2026-11-27 18:05 Toronto failure "11:05 PM" on six
// mornings (#secretary-inbox, 2026-11-28 to 12-03).

const fs = require('fs');
const path = require('path');
const { formatPromptTime, formatTimestamp } = require('../lib/time-format');

describe('formatPromptTime', () => {
    test('the 2026-11-27 failure is 6:05 PM Toronto time, not 11:05 PM', () => {
        expect(formatPromptTime('2026-11-27T23:05:04.000Z')).toBe('Nov 27, 6:05 PM Toronto time');
    });

    test('summer time is EDT (UTC-4)', () => {
        expect(formatPromptTime('2026-07-01T16:30:00.000Z')).toBe('Jul 1, 12:30 PM Toronto time');
    });

    test('a missing or unreadable value is "unknown time", never "Invalid Date"', () => {
        for (const v of [null, undefined, '', 'not a date']) {
            expect(formatPromptTime(v)).toBe('unknown time');
        }
    });

    test('it is formatTimestamp plus the zone, not a third format', () => {
        const at = '2026-03-08T07:30:00.000Z';
        expect(formatPromptTime(at)).toBe(`${formatTimestamp(at)} Toronto time`);
    });
});

describe('buildTaskContext renders history and active tasks in Toronto time', () => {
    function contextWith({ history = [], tasks = [] }) {
        let out;
        jest.isolateModules(() => {
            jest.doMock('../memory/memory-store', () => {
                const real = jest.requireActual('../memory/memory-store');
                return {
                    ...real,
                    loadMemory: (file) => {
                        if (file === real.HISTORY_FILE) return history;
                        if (file === real.TASKS_FILE) return tasks;
                        return {};
                    },
                };
            });
            out = require('../memory/memory-context').buildTaskContext();
        });
        jest.dontMock('../memory/memory-store');
        return out;
    }

    test('a failed task shows its Toronto time and no UTC clock', () => {
        const text = contextWith({
            history: [{ status: 'failed', description: 'Draft weekly LinkedIn posts', failedAt: '2026-11-27T23:05:04.000Z' }],
        });
        expect(text).toContain('[Nov 27, 6:05 PM Toronto time] [failed] Draft weekly LinkedIn posts');
        expect(text).not.toContain('23:05');
        expect(text).not.toContain('2026-11-27T');
    });

    test('an active task says when it started, in Toronto time', () => {
        const text = contextWith({
            tasks: [{ status: 'active', description: 'Morning briefing', created: '2026-12-06T12:00:01.000Z' }],
        });
        expect(text).toContain('Morning briefing (started: Dec 6, 7:00 AM Toronto time)');
    });

    test('an entry with no time says so', () => {
        const text = contextWith({ history: [{ status: 'completed', description: 'x' }] });
        expect(text).toContain('[unknown time] [completed] x');
    });
});

// The class guard: the files that build model prompts must not interpolate a stored time
// field straight into the text. A field rendered through formatPromptTime / formatTimestamp
// is fine; `${task.completedAt}` is the defect.
const PROMPT_BUILDERS = [
    'memory/memory-context.js',
    'lib/agent-context.js',
    'lib/agent-context-ops.js',
    'lib/agent-context-sources.js',
    'lib/agent-context-voices.js',
    'lib/critique-digest.js',
    'lib/task-prompt.js',
    'lib/watercooler-context.js',
    'lib/watercooler-prompt.js',
    'lib/nightly-security-review.js',
];

const RAW_TIME = /\$\{\s*[\w$.?]*\.(?:\w*At|timestamp|created|since|windowSince)\s*\}/;

function rawTimeLines(src) {
    return src.split('\n')
        .map((line, i) => ({ line: i + 1, text: line }))
        .filter(({ text }) => RAW_TIME.test(text) && !/^\s*(\/\/|\*)/.test(text));
}

describe('no prompt builder interpolates a raw stored time', () => {
    test.each(PROMPT_BUILDERS)('%s', (rel) => {
        const src = fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
        expect(rawTimeLines(src)).toEqual([]);
    });

    test('negative control: the pre-#89 lines are caught', () => {
        expect(rawTimeLines('result += `- [${task.completedAt}] [${status}]`;')).toHaveLength(1);
        expect(rawTimeLines('L.push(`DIGEST — ending ${d.generatedAt} (opens ${d.windowSince}).`);')).toHaveLength(1);
        expect(rawTimeLines('const t = `${formatPromptTime(task.completedAt)}`;')).toHaveLength(0);
    });

    test('every listed builder exists, so the guard is not reading nothing', () => {
        for (const rel of PROMPT_BUILDERS) {
            expect(fs.existsSync(path.join(__dirname, '..', rel))).toBe(true);
        }
    });
});
