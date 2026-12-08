#!/usr/bin/env node
'use strict';

/**
 * scripts/ask-owner.js — a running task asks the owner one question and waits for the
 * answer (WORK-TODO #5, owner 2026-12-06: "yes").
 *
 *   node <bridge>/scripts/ask-owner.js --file <question file> [--wait <seconds>] <question...>
 *
 * Run by the model INSIDE a task, through its shell tool; the task prompt gives it the
 * exact command (lib/task-question.js questionInstructions). It writes the question to
 * `--file`, then waits for `<file>.answer`, which the bridge writes when the owner replies
 * in the task's thread. It prints the answer, or that none came in time and the task
 * should go on with its best judgement and say what it assumed. It always exits 0 with
 * something to read, so a question never fails a task.
 *
 * Bounded: --wait defaults to 300 s and is capped at 900 s; the task's own deadline
 * (TASK_TIMEOUT_MS) still applies around it.
 */

const fs = require('fs');

const DEFAULT_WAIT_S = 300;
const MAX_WAIT_S = 900;
const MAX_QUESTION = 1500;
const POLL_MS = 2000;

function parseArgs(argv) {
    const out = { file: null, wait: DEFAULT_WAIT_S, question: [] };
    for (let i = 0; i < argv.length; i++) {
        if (argv[i] === '--file') out.file = argv[++i];
        else if (argv[i] === '--wait') out.wait = Number(argv[++i]);
        else out.question.push(argv[i]);
    }
    out.wait = Number.isFinite(out.wait) && out.wait > 0 ? Math.min(out.wait, MAX_WAIT_S) : DEFAULT_WAIT_S;
    out.question = out.question.join(' ').trim().slice(0, MAX_QUESTION);
    return out;
}

function readJson(file) {
    try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { return null; }
}

/**
 * Ask and wait. Returns the text to print.
 * @param {{ file: string, wait: number, question: string, pollMs?: number, sleep?: Function }} a
 */
async function ask({ file, wait, question, pollMs = POLL_MS, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
    if (!file || !question) return 'ask-owner: usage: --file <file> [--wait <seconds>] <question>. Nothing was asked; go on with your best judgement.';
    const answerFile = `${file}.answer`;
    if (fs.existsSync(file) && !fs.existsSync(answerFile)) {
        return 'ask-owner: a question is already waiting. Ask one at a time; go on with your best judgement meanwhile.';
    }
    // The old question goes first, so the bridge never sees it without its answer.
    fs.rmSync(file, { force: true });
    fs.rmSync(answerFile, { force: true });
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ question, wait, askedAt: new Date().toISOString() }));
    fs.renameSync(tmp, file);
    const until = Date.now() + wait * 1000;
    while (Date.now() < until) {
        const a = readJson(answerFile);
        if (a) {
            if (a.answer) return `ANSWER from the owner: ${a.answer}`;
            return `NO ANSWER: ${a.reason || 'the question could not be asked'}. Go on with your best judgement and say in your result what you assumed.`;
        }
        await sleep(pollMs);
    }
    return `NO ANSWER within ${Math.round(wait / 60)} min. Go on with your best judgement and say in your result what you assumed.`;
}

if (require.main === module) {
    ask(parseArgs(process.argv.slice(2)))
        .then((text) => { process.stdout.write(`${text}\n`); })
        .catch((err) => { process.stdout.write(`ask-owner failed (${err.message}). Go on with your best judgement.\n`); });
}

module.exports = { ask, parseArgs, DEFAULT_WAIT_S, MAX_WAIT_S, MAX_QUESTION };
