'use strict';

/**
 * lib/diff-parts.js
 *
 * How the nightly security review fits a day's diff into model turns, and what it says,
 * in code, about what it could not fit. Pure: no git, no model, no I/O.
 *
 * LOGIC CHANGE 2026-12-06 (WORK-TODO #91): the review passed `diff.slice(0, 50000)` to one
 * model turn. `git diff` orders files by path, so `CLAUDE.md` and `WORK-TODO.md` came first
 * and filled the cut: on 2026-11-26 (14 commits) and 2026-12-06 (3 commits) the review saw
 * documentation and none of the changed code, and only the model's own wording said so.
 * Now the diff is split per file, code first, packed into parts of at most `maxChars` each
 * (one model turn per part), and the files cut or left out are listed by this module, so a
 * partial review can never read as a complete one whatever the model writes.
 */

const { redact } = require('./redact-secrets');

/** Default size of one part, and how many parts (model turns) one repository may take. */
const PART_CHARS = 50000;
const MAX_PARTS = 6;

/** Split a unified diff into one entry per file, in the order git printed them. */
function splitDiffByFile(diff) {
    const text = String(diff || '');
    const starts = [];
    const re = /^diff --git a\/(.+?) b\/(.+)$/gm;
    let m;
    while ((m = re.exec(text)) !== null) starts.push({ index: m.index, path: m[2] });
    if (starts.length === 0) return text.trim() ? [{ path: '(unparsed diff)', text }] : [];
    return starts.map((s, i) => ({
        path: s.path,
        text: text.slice(s.index, i + 1 < starts.length ? starts[i + 1].index : text.length),
    }));
}

/**
 * Review order: 0 code and configuration, 1 documentation, 2 lockfiles. A lockfile change
 * is still listed (and package.json, which says what changed, is code), but its bulk is
 * the last thing a part is spent on.
 */
function tierOf(filePath) {
    const base = filePath.split('/').pop();
    if (/^(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|poetry\.lock)$/.test(base)) return 2;
    if (/\.(md|markdown|txt|rst)$/i.test(base) || filePath.startsWith('docs/')) return 1;
    return 0;
}

/**
 * Pack the files into parts.
 *
 * @param {Array<{path: string, text: string}>} files
 * @param {{ partChars?: number, maxParts?: number }} [opts]
 * @returns {{ parts: Array<{ files: string[], text: string }>, cut: string[], skipped: string[], total: number }}
 *   cut: files whose own diff was longer than a part and was reviewed only up to the cut;
 *   skipped: files that did not fit in maxParts parts and were not reviewed at all.
 */
function planDiffParts(files, { partChars = PART_CHARS, maxParts = MAX_PARTS } = {}) {
    const ordered = files
        .map((f, i) => ({ ...f, tier: tierOf(f.path), i }))
        .sort((a, b) => a.tier - b.tier || a.i - b.i);
    const parts = [];
    const cut = [];
    const skipped = [];
    let current = null;
    for (const f of ordered) {
        let text = f.text;
        if (text.length > partChars) {
            text = `${text.slice(0, partChars - 200)}\n... [${f.path}: diff cut at ${partChars} characters; the rest was not reviewed]\n`;
            cut.push(f.path);
        }
        if (!current || current.text.length + text.length > partChars) {
            if (parts.length >= maxParts) {
                skipped.push(f.path);
                if (cut[cut.length - 1] === f.path) cut.pop();
                continue;
            }
            current = { files: [], text: '' };
            parts.push(current);
        }
        current.files.push(f.path);
        current.text += text;
    }
    return { parts, cut, skipped, total: files.length };
}

/**
 * Checks code makes on the ADDED lines, whatever the model says (the 2026-11-26 report's
 * LOW: a prompt injection inside a reviewed diff can only lower the model's findings).
 * Returns one line per finding, at most 20.
 */
function deterministicChecks(files) {
    const findings = [];
    for (const f of files) {
        if (/(^|\/)package\.json$/.test(f.path)) findings.push(`${f.path}: changed (dependencies or scripts; read it)`);
        const added = f.text.split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++'));
        for (const line of added) {
            if (/\beval\s*\(|\bexecSync\s*\(|(^|[^.\w])exec\s*\(|shell\s*:\s*true/.test(line)) {
                findings.push(`${f.path}: an added line calls a shell or eval API`);
                break;
            }
        }
        if (added.some((l) => redact(l, { env: {} }) !== l)) {
            findings.push(`${f.path}: an added line has the shape of a credential`);
        }
    }
    return findings.slice(0, 20);
}

/** The coverage block appended by code to every repository's review. */
function formatCoverage(plan, checks) {
    const reviewedFiles = plan.parts.reduce((n, p) => n + p.files.length, 0);
    const lines = [`_Coverage (from the code, not the model): ${reviewedFiles} of ${plan.total} changed file(s) reviewed in ${plan.parts.length} part(s)._`];
    if (plan.cut.length) lines.push(`*Reviewed only in part* (diff longer than one part): ${plan.cut.join(', ')}`);
    if (plan.skipped.length) lines.push(`*NOT REVIEWED* (over ${plan.parts.length} parts): ${plan.skipped.join(', ')}`);
    lines.push(checks.length
        ? `*Deterministic checks on added lines:*\n${checks.map((c) => `- ${c}`).join('\n')}`
        : '_Deterministic checks on added lines: nothing flagged (shell/eval calls, credential shapes, package.json)._');
    return lines.join('\n');
}

module.exports = { PART_CHARS, MAX_PARTS, splitDiffByFile, tierOf, planDiffParts, deterministicChecks, formatCoverage };
