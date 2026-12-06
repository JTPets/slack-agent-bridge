'use strict';

/**
 * tests/llm-runner-deadline.test.js
 *
 * The claude adapter's deadline, which it now owns instead of spawn's `timeout` option.
 *
 *   - WORK-TODO #58: a spawn that failed with ENOENT left Node's kill-timer referenced, so
 *     the process could not exit for the full timeout (600 s at the default). The first
 *     test runs the adapter in a child node process with the DEFAULT timeout and asserts
 *     that process exits on its own within seconds. Against the old code it is killed by
 *     the 20 s guard instead.
 *   - The deadline still kills: a stub that never exits is SIGTERMed. Since 2026-12-06
 *     (WORK-TODO #90) the kill is a FAILED run named as a deadline stop, the same whether
 *     the child dies by the signal or, like the real Claude CLI, catches it and exits 143.
 *     Before, the first was "interrupted" and the second a bare "Exit code 143", while the
 *     80% warning promised "interrupted"; these tests encoded the first half of that.
 *   - WORK-TODO #7: `onDeadlineWarning` fires once, before the kill, and not at all for a
 *     task that finishes first; a throwing callback cannot affect the task.
 *
 * Real spawns against stub binaries, because a timer that outlives a failed spawn is a
 * property of the real child_process module that a mock cannot show.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const RUNNER = path.join(__dirname, '..', 'lib', 'llm-runner.js');
const { runClaudeAdapter, WARN_AT_FRACTION } = require('../lib/llm-runner');

let dir;
let hangs;
let quick;
let catches;

beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'llm-deadline-'));
    hangs = path.join(dir, 'hangs');
    quick = path.join(dir, 'quick');
    // The real CLI's shape: it catches SIGTERM and exits 143 (observed 2026-11-27).
    catches = path.join(dir, 'catches');
    fs.writeFileSync(catches, `#!${process.execPath}\nprocess.stdin.resume();\nprocess.on('SIGTERM', () => process.exit(143));\nsetTimeout(() => {}, 60000);\n`, { mode: 0o755 });
    fs.writeFileSync(hangs, `#!${process.execPath}\nprocess.stdin.resume();\nsetTimeout(() => {}, 60000);\n`, { mode: 0o755 });
    fs.writeFileSync(quick, `#!${process.execPath}\nprocess.stdout.write('done');\n`, { mode: 0o755 });
});

afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

test('a failed spawn at the DEFAULT timeout lets the process exit (WORK-TODO #58)', () => {
    const script = `
        const { runClaudeAdapter } = require(${JSON.stringify(RUNNER)});
        runClaudeAdapter('p', { claudeBin: ${JSON.stringify(path.join(dir, 'does-not-exist'))}, cwd: ${JSON.stringify(dir)} })
            .then(() => console.log('RESOLVED'), (e) => console.log('REJECTED ' + e.message));`;
    const started = Date.now();
    const res = spawnSync(process.execPath, ['-e', script], { encoding: 'utf8', timeout: 20000 });
    expect(res.signal).toBeNull();
    expect(res.stdout).toMatch(/REJECTED Spawn failed: .*ENOENT/);
    expect(Date.now() - started).toBeLessThan(15000);
}, 30000);

const rejection = (p) => p.then(() => null, (e) => e);

test('the deadline still kills a task that runs too long, reported as a deadline stop (#90)', async () => {
    const err = await rejection(runClaudeAdapter('p', { claudeBin: hangs, cwd: dir, timeout: 400 }));
    expect(err).toMatchObject({ deadline: true, timeoutMs: 400, signal: 'SIGTERM' });
    expect(err.message).toMatch(/^Stopped at its 0s deadline \(TASK_TIMEOUT_MS\): no result by then\./);
});

test('a child that catches SIGTERM and exits 143, as the CLI does, is the SAME deadline stop (#90)', async () => {
    // Before #90 this rejected as a bare "Exit code 143 (killed by SIGTERM)" with no deadline
    // flag, while a child dying by the signal resolved as interrupted.
    const err = await rejection(runClaudeAdapter('p', { claudeBin: catches, cwd: dir, timeout: 400 }));
    expect(err).toMatchObject({ deadline: true, exitCode: 143, signal: 'SIGTERM' });
    expect(err.message).toMatch(/deadline/);
    expect(err.message).toMatch(/Exit code 143/);
});

test('a non-zero exit with no deadline kill is an ordinary failure, not a deadline stop', async () => {
    const fails = path.join(dir, 'fails');
    fs.writeFileSync(fails, `#!${process.execPath}\nprocess.exit(3);\n`, { mode: 0o755 });
    const err = await rejection(runClaudeAdapter('p', { claudeBin: fails, cwd: dir, timeout: 5000 }));
    expect(err.deadline).toBeUndefined();
    expect(err.message).toMatch(/^Exit code 3/);
});

test('the warning fires once, before the kill, with the remaining time (WORK-TODO #7)', async () => {
    const calls = [];
    const err = await rejection(runClaudeAdapter('p', {
        claudeBin: hangs, cwd: dir, timeout: 1000,
        onDeadlineWarning: (info) => calls.push({ ...info, at: Date.now() }),
    }));
    expect(err.deadline).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ elapsedMs: 1000 * WARN_AT_FRACTION, remainingMs: 1000 - 1000 * WARN_AT_FRACTION, timeoutMs: 1000 });
});

test('a task that finishes first gets no warning, and a throwing callback is harmless', async () => {
    const onDeadlineWarning = jest.fn(() => { throw new Error('boom'); });
    const result = await runClaudeAdapter('p', { claudeBin: quick, cwd: dir, timeout: 500, onDeadlineWarning });
    expect(result.output).toBe('done');
    await new Promise((r) => setTimeout(r, 600));
    expect(onDeadlineWarning).not.toHaveBeenCalled();

    const throwing = jest.fn(() => { throw new Error('boom'); });
    const killed = await rejection(runClaudeAdapter('p', { claudeBin: hangs, cwd: dir, timeout: 300, onDeadlineWarning: throwing }));
    expect(throwing).toHaveBeenCalledTimes(1);
    expect(killed.deadline).toBe(true);
});
