# CLAUDE.md - Slack Agent Bridge

> ## Executors: read [`docs/EXECUTOR-CONTRACT.md`](docs/EXECUTOR-CONTRACT.md) first
>
> It is the standing contract for every task dispatched to this repository — the branch
> gate, what counts as proof, when `Closes` is allowed, and the bridge-specific
> operational facts. Read it **in full** before anything else in this file, and confirm
> the read in your report. A dispatch may add to it; nothing waives it.

## Project Overview

Node.js Slack polling agent that monitors Slack channels for task messages and executes them via Claude Code CLI. No database, no frontend, no multi-tenant.

**Deployment (as of 2026-09-13):** runs as the `jt-agent` container (`node:20` until 2026-11-01, `node:26` after) on a QNAP NAS. The Raspberry Pi that previously hosted it is dead. The live `docker-compose.yml` lives beside the repo on the NAS — inside the git working tree the bridge runs — and stays untracked because it carries host paths. **As of 2026-09-15 it is also gitignored**, so `git clean -fd` in the deploy directory can no longer delete the only on-box copy of the deployment definition, and `docker-compose.example.yml` in this repository is the off-box copy (see `docs/CONFIG-SURFACE-AND-REBUILD.md` → Step 7.9). Line endings are pinned to LF by `.gitattributes` — a Windows clone copied to Linux once made the entire tree uncommittable.

**`package-lock.json` is committed (as of 2026-09-13).** It was gitignored, which meant every container start resolved semver ranges afresh: the deployed dependency tree was whatever npm picked that minute, and `.github/dependabot.yml`'s weekly npm PRs could only ever bump direct ranges in `package.json` — transitive dependencies, where most published advisories actually live, were unpinnable and invisible.

> **That action was required on the NAS and is DONE — corrected 2026-09-15.** This
> paragraph previously said the compose `command:` still had to move from `npm install`
> to `npm ci`. The compose file captured from inside the running container on 2026-09-14
> already runs `npm ci` (`docs/CONFIG-SURFACE-AND-REBUILD.md` → Step 5 and the Appendix;
> the same correction is recorded in WORK-TODO #4b). So the lockfile pins production too,
> not only CI and local installs. `npm ci` matters here because `npm install` is free to
> re-resolve and rewrite the lockfile, which would make committing it buy nothing at
> deploy time. Re-confirm on the box with
> `grep -n "command" /share/CACHEDEV1_DATA/jt-agent/docker-compose.yml`; the tracked
> `docker-compose.example.yml` carries the same command.

## Tech Stack

- **Runtime**: Node.js 26 (the newest LTS since 2026-11-01; `node:26.13.1-bookworm` in the Dockerfile since 2026-11-25 (Dependabot #105), whose image `jt-agent:local` the live compose has run since 2026-11-09). The production tree needs Node >=22 (undici 8, googleapis 190, the Claude CLI), and `tests/dependency-upgrade.test.js` fails on any production package the image's Node cannot run. **Every dependency and the base image are kept at their newest release** (owner rule, 2026-11-01); Dependabot watches npm and the Dockerfile
- **`package.json` `overrides` (2026-11-25): `glob` `^14.0.6`, `minimatch` `^11.0.9`.** Dev tree only, under jest 30.5.2 (the newest jest): `babel-plugin-istanbul` 8.0.0 -> `test-exclude` 7.0.2 still asks for `glob` 10 / `minimatch` 9, which carry GHSA-3g3m-2fjr-6pw4 (glob <=14.0.1) and GHSA-g3hv-75wg-m249 (minimatch <11.0.1). The overrides move them UP to the fixed releases; they pin nothing old. `npm audit` is 0 with them, 18 moderate without. The production tree (`npm audit --omit=dev`) was 0 either way. Remove them once jest's own tree declares the fixed versions: `npm ls glob minimatch` then shows no `overridden`
- **Slack SDK**: @slack/web-api ^8.2.0 (fetch transport since 2026-10-05; errors still carry `err.data.error`, proven by `tests/dependency-upgrade.test.js`)
- **Process supervisor**: the container runtime (`restart: unless-stopped`). There is no PM2 and no process manager inside the `jt-agent` image.
- **Timezone**: `America/Toronto`, named **explicitly at every site** — the code does
  not depend on the process timezone. No file reads `process.env.TZ`; every
  `toLocale*String` call passes `timeZone: 'America/Toronto'` and the cron registrar
  passes `timezone: 'America/Toronto'` (`lib/agent-scheduler.js:224`). The one
  deliberate exception is `lib/llm-metrics.js`, which buckets by UTC so a day key is
  stable across a DST transition.

  **The `jt-agent` container sets `TZ: America/New_York`** in its compose
  `environment:` block (owner-supplied; regenerate on the NAS with
  `grep -n "TZ:" /share/CACHEDEV1_DATA/jt-agent/docker-compose.yml`, and see
  `docs/CONFIG-SURFACE-AND-REBUILD.md` → Step 0). This documentation previously said
  only "America/Toronto", which read as a claim about the deployment and was wrong
  about it. The deployment is not changed by this repo and does not need to be: the two
  zones share an offset and a DST rule, and — the part that actually matters — nothing
  reads `TZ`, so the container value reaches no behaviour. **What keeps that true is a
  test, not this paragraph:** `tests/timezone-explicit.test.js` enumerates every source
  file from disk and fails when a new date-format or cron site omits its zone, when
  anything starts reading `process.env.TZ`, or (since 2026-11-07, WORK-TODO #76) when
  production code reads or writes a Date's LOCAL fields (`getDate()`, `setDate()`,
  `new Date(y, m, d)`, ...). Calendar arithmetic in a named zone is
  `lib/time-format.js` `zonedParts`/`addDays`/`zonedMidnight`.

---

## Critical Rules

### Security First
- **NEVER log tokens** — Slack tokens, API keys, and secrets must never appear in logs or console output
- **No eval/exec** — Never use `eval()`, `child_process.exec()` or `child_process.execSync()` **at all** (not merely "with an interpolated value" — a call with no interpolation today is the next one's template). Use `child_process.spawn()` (async) or `child_process.execFileSync()` (sync) with an **argv array** — those never involve a shell, so a metacharacter in an argument is just a character. Do not import `exec` or `execSync` from `child_process` either; a dead shell import is the next shell call's missing half
- **Argv arrays defeat a shell, not git's option parser** — a positional value beginning with `-` is read by `git` as a flag however it arrived. Validate the value (reject, never sanitise) **and** pass `--` before positional arguments where the subcommand accepts one. `git clone`, `git config`, `git fetch` and `git ls-remote` all do; `git log` does **not** — after `git log`, `--` begins a *pathspec*, so revisions are shape-asserted instead
- **The enumerating guard for this class is `tests/no-shell-execution.test.js`.** It scans every non-test `.js` file in the repo, enumerated from disk, with comments and string contents stripped. Cite it — not a count and not a grep you ran once — when claiming the class is closed. The shell equivalent, for a one-off check:
  ```bash
  find . -name '*.js' -not -path './node_modules/*' -not -path './.git/*' \
         -not -path './tests/*' -not -path './coverage/*' \
    | xargs grep -nE '\bexecSync\s*\(|(^|[^.\w])exec\s*\(|shell\s*:\s*true'
  ```
  That grep is **comment-blind** — it matches prose naming a banned API as readily as a
  call, and it currently reports exactly one such false positive (a LOGIC CHANGE comment
  in `bridge-agent.js`). It is a lead, not a verdict. The test strips comments and string
  contents first, which is why the test is the authority and the grep is the convenience.
- **Every Slack client comes from `lib/slack-web.js` `createWebClient()`** — the client redacts secrets out of every `chat.*` post, so a new post site is covered without anyone remembering. Never `new WebClient(` anywhere else; `tests/slack-redaction.test.js` fails on it (WORK-TODO #30, 2026-10-04)
- **Sanitize all input** — Validate and sanitize any data from Slack before processing
- **No hardcoded secrets** — All credentials via environment variables

### Error Handling
- **Fewer messages reach the owner (owner, 2026-12-06, WORK-TODO #16)** — "my slack notifications are noise i ignore". A new alerting path says which of his notifications it adds, and prefers a reply in an existing thread (a task's posts go in its one thread in `#sqtools-ops`, `lib/task-thread.js`) or a digest line to a new top-level post
- **ALL errors posted to Slack** — Every caught error must be reported back to the originating Slack channel
- **Never silent failures** — If something fails, the user must know via Slack message
- **Cleanup temp dirs in finally blocks** — Any temporary directories must be cleaned up in `finally` blocks, not just success paths

```javascript
// CORRECT: Cleanup in finally
let tempDir;
try {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'task-'));
    // ... do work ...
} catch (error) {
    await postErrorToSlack(channel, error);
    throw error;
} finally {
    if (tempDir) {
        await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
    }
}

// WRONG: Cleanup only on success
try {
    tempDir = await fs.mkdtemp(...);
    // ... do work ...
    await fs.rm(tempDir, ...); // Never reached on error!
} catch (error) {
    // tempDir leaks!
}
```

### Child Process Safety
```javascript
// CORRECT: spawn only
const { spawn } = require('child_process');
const child = spawn('claude', ['--print', message], {
    cwd: workingDir,
    env: { ...process.env }
});

// WRONG: exec allows shell injection
const { exec } = require('child_process');
exec(`claude --print "${message}"`); // NEVER DO THIS
```

#### An argv array is not a place to put a prompt — MAX_ARG_STRLEN

**LOGIC CHANGE 2026-09-20.** `runClaudeAdapter` (`lib/llm-adapter-claude.js`, exported through `lib/llm-runner.js`) passes the prompt on
the child's **stdin**, not as the `-p` argv entry. Linux caps a **single argv entry** at
`MAX_ARG_STRLEN` = `32 * PAGE_SIZE` = **131072 bytes**, independently of the much larger
total argv/environ limit that `getconf ARG_MAX` reports. Exceeding it fails at `execve`
with `E2BIG`.

**Measured, not read off the constant** — the largest prompt that could exec was
**131071 bytes**; 131072 failed. Regenerate on any host:

```bash
node -e "
const {spawn}=require('child_process');
const t=n=>{try{spawn('/bin/true',['-p','x'.repeat(n)]).on('error',()=>{});return true}catch(e){return false}};
let lo=1,hi=400000;while(lo<hi){const m=(lo+hi+1)>>1;t(m)?lo=m:hi=m-1}
console.log('largest single argv entry =',lo,'bytes');"
```

**Why an ordinary dispatch hit it.** `buildPrompt()` (`lib/code-review-pipeline.js`, section
4) embeds the cloned repo's `CLAUDE.md` **verbatim**, and this file is ~127 KB on its own
(`wc -c CLAUDE.md`). Every dispatch against this repository was therefore sitting within a
couple of KB of a hard `execve` failure, and crossed it on 2026-09-20: `spawn E2BIG`, two
seconds, no work attempted.

**Two properties of that failure worth remembering.** It is thrown **synchronously** out of
`spawn()` — it never reaches a `child.on('error')` handler, which is why the adapter's
error path did not report it. And it is raised by the kernel at `execve`, so **no mocked
`child_process` can reproduce it**: every existing suite mocked spawn and all of them
stayed green. The guard is `tests/llm-runner-prompt-size.test.js`, which spawns for real.

**The standing rule:** a value of unbounded size — a prompt, a file's contents, an assembled
context — goes over **stdin**, never into argv. Stdin is preferred over a temp file here
because a prompt can carry sensitive context: a pipe has no on-disk lifetime, no file mode
to get wrong, and no cleanup path that a failure branch can miss.

### Logic Change Comments
- **Every logic change gets a LOGIC CHANGE comment** — When modifying business logic, add a dated comment explaining what changed and why

```javascript
// LOGIC CHANGE 2026-03-26: Added 5-second delay between polls to avoid rate limiting
const POLL_INTERVAL = 5000;
```

### Testing
- **NO new function ships without a unit test** — This is non-negotiable
- **Tests use Jest** — Test files go in `tests/` mirroring the source structure
- **Run `npm test` before every commit** — If tests fail, do not commit
- **Run `npm run test:smoke` before every deploy** — This catches missing requires, broken imports, and startup crashes that unit tests miss
- **Mock external dependencies** — Slack API calls, child_process.spawn for CC, file system for memory
- **Test the task parser independently** — Various REPO formats, missing fields, multiline INSTRUCTIONS
- **Test memory-manager CRUD operations** — Use a temp directory for isolation
- **Test isTaskMessage and isConversationMessage** — Include edge cases
- **Coverage target** — Every exported function must have at least one test
- **No fix without regression test** — Every bug fix must include a test that would have caught the bug
- **Test error paths** — Ensure error handling is tested, not just happy paths

### Git Rules
- Always start work with: `git checkout main && git pull origin main`
- When told "do not commit" or "show me before committing", do NOT run `git commit` or `git push`
- Never commit tokens or secrets

---

## Code Rules

| Rule | Requirement |
|------|-------------|
| Token logging | NEVER — immediate security violation |
| Error reporting | ALL errors to Slack |
| Shell execution | spawn()/execFileSync() with an argv array only, never exec(), execSync() or eval(). Guarded repo-wide by `tests/no-shell-execution.test.js` |
| git positional args | Validate the value AND pass `--` before positionals (not for `git log` — see Critical Rules) |
| Error message vs pattern | A rejection message must be GENERATED from the same character list the pattern is built around, never retyped beside it |
| Temp cleanup | Always in finally block |
| Organization | Functions and files stay organized, readable, testable and fixable: no monoliths, no mixed concerns, and each piece of a split can be tested and fixed on its own. 300 lines is the trigger, not a cap: a function past it must be reviewed and declared in `tests/function-size.test.js`, either `single-concern` (with the one job it does) or `split-owed` (with the concerns and the batch that splits it into a hub and spokes). A single-purpose function may stay longer; a mixed one is split by concern. Logic written twice moves into one helper. Why (owner, 2026-11-25): no duplication and no code rot, so that anyone, a person without AI help or a smaller model when compute gets expensive, can fix it with minimal trouble. The file-level gate (`lib/file-size-gate.js`) makes each over-300 file carry a written reason |
| Logic changes | LOGIC CHANGE comment required |
| Bug fixes | Regression test required |
| Dependencies | `npm install --save` only — never manually edit package.json |
| Env vars | Document in README if adding new ones |
| Refactor validation | Before committing any refactor that moves variables or changes imports, run: `node -e "require('./bridge-agent.js')"` to verify the process loads. This catches missing references that unit tests miss. |
| dotenv required | Every executable JS file (bridge-agent.js, auto-update.js, cron scripts) MUST have `require('dotenv').config()` as its first line. A restarted process does not inherit shell environment variables — originally a PM2 problem, now a container-restart one. |

### Organization: helpers, middleware, hubs and spokes (owner, 2026-11-25)
The shape every split aims for, so the code stays readable, testable and fixable by anyone:
- **Helpers**: logic needed in two places is one named function in one module, called from
  both (`docs/CANONICAL-HELPERS.md` maps them). Never a second copy.
- **Middleware**: a concern that wraps many operations (the allowlist, the task lock and queue
  state, run stats, notifying Slack) is one step that the operations pass through, not code
  repeated inside each of them.
- **Hubs and spokes**: a long flow is a thin hub that reads top to bottom as the list of its
  steps (for example `processTask`: check, prepare the workspace, build the prompt, run, verify,
  deliver, clean up) and calls one spoke module per step. A spoke does one job, is named for it,
  and is tested on its own.

### Anti-Duplication
• BEFORE creating any file or function, check if it already exists (find/grep first)
• BEFORE writing tests, check for existing test files covering those functions
• If work is already done, report what exists and skip
• Update CLAUDE.md architecture section when adding new files
• CLAUDE.md is the source of truth. If it is wrong, fix it.

### Environment Variable Management
• The .env file is LOCAL ONLY. It is gitignored and must never be committed.
• When adding a new env var to code, you MUST:
    a. Add a sensible default in the code (e.g., process.env.NEW_VAR || 'default')
    b. Update the Environment Variables section in this CLAUDE.md with the var name, description, and default
    c. Include in your task completion message: 'ACTION REQUIRED: Add to .env: NEW_VAR=recommended_value'
• When removing an env var, note it in the completion message so the owner can clean up .env.
• Never hardcode secrets. All tokens, keys, and credentials go in .env.
• The bot cannot edit .env directly. All .env changes require manual action by the owner.

---

## Environment Variables

### Required
| Variable | Description |
|----------|-------------|
| `SLACK_BOT_TOKEN` | Slack bot OAuth token (xoxb-). **Never log this.** |
| `BRIDGE_CHANNEL_ID` | #claude-bridge channel ID |
| `OPS_CHANNEL_ID` | #sqtools-ops channel ID |

### Optional
| Variable | Description | Default |
|----------|-------------|---------|
| `ALLOWED_USER_IDS` | Comma-separated Slack user IDs allowed to submit tasks | `U02QKNHHU7J` |
| `BOT_USER_ID` | Slack user ID of the bot itself; allows bot to post scheduled tasks in agent channels | `U0AP5PLQB44` |
| `LLM_PROVIDER` | Which LLM backend to use (global default) | `claude` |
| `LLM_PROVIDER_<AGENTID>` | Per-agent provider override; wins over the agent's `agents.json` `llm_provider`. `<AGENTID>` is the agent id upper-cased with non-alphanumerics as `_` (e.g. `code-bridge` → `LLM_PROVIDER_CODE_BRIDGE`). Lives in `.env`, so it survives auto-update's `git reset --hard`. | - |
| `GITHUB_ORG` | Default GitHub org | `jtpets` |
| `CLAUDE_BIN` | Path to claude binary | `/usr/local/bin/claude` |
| `CLAUDE_CODE_OAUTH_TOKEN` | Long-lived Claude CLI credential from `claude setup-token` (about a year). Read by the CLI, which inherits the bridge's environment; the bridge only reports SET/unset in the #77 alert. Unset = the CLI uses its `/login` credential under `HOME`, which expired unnoticed on 2026-11-01. **Never log this.** | - |
| `CLAUDE_AUTH_CHECK_INTERVAL_MS` | How often `lib/claude-auth-watch.js` makes one one-turn Claude call to prove the CLI can run, posting to `#sqtools-ops` while it cannot and once on recovery (WORK-TODO #77). First check 45 s after boot. Report-only. `0` turns it off | `86400000` (24 h) |
| `RUN_STATS_WEEKLY_CHECK_MS` | How often `lib/run-stats-weekly.js` checks whether the weekly Claude run-cost line is due (WORK-TODO #86): on Monday from 08:00 Toronto the last 7 days of `ASK: runs` are posted to `#sqtools-ops`, once a week (recorded in `$WORK_DIR/run-stats-weekly.json`, so a restart does not post it twice). Cost is the CLI's API-price estimate, not an invoice. `0` turns it off | `3600000` (1 h) |
| `POLL_INTERVAL_MS` | Poll frequency in ms | `30000` |
| `MAIN_WATCH_INTERVAL_MS` | How often `lib/main-watch.js` compares origin `main` (`git ls-remote`) with the commit the bridge booted on. A difference is posted to `#sqtools-ops` once per new `main` sha; an unreadable remote once per process. Report-only. `0` turns it off | `1800000` (30 min) |
| `SLACK_APP_TOKEN` | Slack **app-level** token (`xapp-`) for the additive Socket Mode connection. **Never log this.** Absent or blank = Socket Mode off, which is a reported condition and **not** a startup failure; the poll loop is unaffected either way. A `xoxb-` bot token here is refused on shape. | - |
| `SOCKET_MODE_DOWN_ALERT_MS` | How long the Socket Mode connection may be down before it is reported to `#sqtools-ops`, re-posted once per interval until it recovers | `300000` (5 min) |
| `TASK_TIMEOUT_MS` | Hard kill timeout in ms. A running task is announced in `#sqtools-ops` at 80% of it (`lib/deadline-warning.js`, WORK-TODO #7). A task killed at it ends INTERRUPTED, named as a deadline stop (since 2026-12-06, WORK-TODO #90, owner's choice; it was a bare "Exit code 143" failure): the adapter rejects with `deadlineStopError` and `lib/task-llm-run.js` turns that into the interrupted result. Any other caller (an ASK: answer, the audit) gets the named rejection as a failure. Not re-run | `600000` |
| `NO_TOOLS_TIMEOUT_MS` | Deadline for a Claude run whose agent resolves to no tools at all (`lib/agent-tools.js` `runDeadline`, WORK-TODO #85). The lower of it and the caller's timeout wins; a run with any tool keeps `TASK_TIMEOUT_MS`. Exists because the secretary's no-tools briefing ran silent for 13-15 minutes on 2026-11-20/21 and was refused by the model's safeguards. `0` turns the cap off | `300000` (5 min) |
| `TASK_STALL_MS` | Run watch (`lib/claude-stream-watch.js`, WORK-TODO #59): a running Claude task with no output for this long is reported to `#sqtools-ops`. `0` turns the rule off | `600000` (10 min) |
| `TASK_LOOP_REPEAT` | Run watch: the same tool call (same tool, same input) this many times in a row is reported as a possible loop. `0` turns the rule off | `5` |
| `TASK_LIMITER_MODE` | `report` posts a run-watch alert and lets the run continue; `enforce` also stops it. Report-only until real runs (the `[run-stats]` log line) show where the thresholds belong; the turn cap stays the brake until then | `report` |
| `TASK_LOCK_STALE_MS` | Age at which a task lock is treated as orphaned and released. Must exceed the longest a task can legitimately run. | `2 × TASK_TIMEOUT_MS + 600000` (30 min at defaults) |
| `INSTALL_TIMEOUT_MS` | Hard timeout for installing a scratch clone's own dependencies (`lib/dependency-install.js`). Separate from `TASK_TIMEOUT_MS` so a hung install cannot eat the LLM turn allowance; a timeout is a HARNESS failure with its own message. Raise it if a slow network causes false harness failures. | `300000` (5 min) |
| `UPDATE_DEFER_ALERT_MS` | How long one self-update may be deferred before every cycle escalates to `#sqtools-ops` | `3600000` (60 min) |
| `UPDATE_PENDING_STALE_MS` | How long the DRAIN-ONE pending-update marker (`$WORK_DIR/.update-pending`) may go unrefreshed before the bridge treats it as an orphan, clears it and reports it. **This is a heartbeat, not a ceiling on the wait** — a live updater refreshes it every `CHECK_INTERVAL_MS`, so a marker this quiet belongs to a process that is gone, and honouring it would leave the bridge silently refusing every dispatch for an update that is never coming. | `4 × CHECK_INTERVAL_MS` (20 min at defaults) |
| `WORK_DIR` | Base dir for temp clones | `/tmp/bridge-agent` |
| `BOT_MEMORY_DIR` | The bot memory vault (`lib/memory-vault.js`, WORK-TODO #95): Markdown topic notes the owner can open in Obsidian, `index.md` (the map), `words.json` (the word index), `RULES.md`, and a local git history of every write. Keep it under the bind-mounted `WORK_DIR` so it survives a recreate, and add it to the NAS backup | `$WORK_DIR/bot-memory` |
| `BACKUP_STATUS_FILE` | Container path of the backup status file `scripts/backup-status.sh` writes from HOST cron (on the NAS, `/share/CACHEDEV1_DATA/jt-agent/.backup-status.json` = `/bridge/.backup-status.json`). Unset = backups are not watched, and the startup log says so. `lib/backup-watch.js` reads it hourly (WORK-TODO #42) | - |
| `BACKUP_MAX_AGE_HOURS` | A backup, or the status file itself (the host job stopped), older than this is posted to `#sqtools-ops`; repeated daily while it persists, and once on recovery | `26` |
| `DEPLOY_KEY_PATH` | SSH deploy key a scratch clone pushes with (`lib/clone-lifecycle.js` `cloneRepo`). No file at the path, or a path containing a `'`, leaves the clone **READ-ONLY**: the task runs and its push fails, and the undelivered clone is preserved and reported. The default is the container path | `/bridge/.deploy_key` |
| `CRITIQUE_TIMEOUT_MS` | Timeout for the jester's one-shot weekly critique call (`lib/weekly-critique.js`) | `120000` |
| `REPOS` | Comma-separated repos. Read by `getConfiguredRepos()` in `lib/config.js` — the single owner of the list — for the nightly security review AND for the `/dispatch` form's repository select. Adding a repository is this variable plus `docker compose up -d --force-recreate bridge`; it is not a code change. **The default stopped naming `jtpets/SquareDashboardTool` on 2026-10-02**: the bridge cannot clone it (WORK-TODO #57), so listing it only made the audit and the form offer something that fails | `jtpets/slack-agent-bridge` |
| `CLAUDE_RATE_LIMIT_PAUSE` | First pause (ms) when a task's Claude run hits the usage or rate limit; each later one doubles, capped at 4 h, and a success resets it (`lib/rate-limit-pause.js`, wired 2026-12-06) | `1800000` |
| `STORE_TASKS_CHANNEL_ID` | #store-tasks channel ID for staff task management | - |
| `NATURAL_CONVERSATION_MODE` | Enable natural language processing for messages without TASK:/ASK: prefixes. Only an allowlisted person's message qualifies — a bot's post (this bot's included) never does, since 2026-10-04 (WORK-TODO #49). Since 2026-11-09 it is answered only in a channel whose agent's model run can write nothing (`lib/natural-conversation.js`): bridge, code-bridge and code-sqtools need a prefix | `false` |
| `GEMINI_API_KEY` | Google Gemini API key for fallback provider. **Never log this.** | - |
| `LLM_FALLBACK_ENABLED` | Enable automatic fallback to secondary LLM on rate limits | `true` |
| `LLM_FALLBACK_PROVIDER` | Secondary LLM provider to use when primary hits rate limits | `gemini` |
| `SECURITY_FOLLOWUP_ENABLED` | Auto-create tasks from CRITICAL/HIGH security findings | `true` |
| `SECURITY_FOLLOWUP_INCLUDE_MEDIUM` | Also create tasks for MEDIUM severity findings | `false` |
| `EMAIL_RATE_LIMIT_EMAILS_PER_WINDOW` | Max emails to process per rate limit window | `50` |
| `EMAIL_RATE_LIMIT_BULLETINS_PER_WINDOW` | Max bulletins to post per rate limit window | `10` |
| `EMAIL_RATE_LIMIT_SLACK_PER_WINDOW` | Max Slack messages to post per rate limit window | `20` |
| `EMAIL_CHECK_MAX_LOOKBACK_MS` | Ceiling on how far back a scheduled inbox check looks when no successful check is recorded | `86400000` (24 h) |
| `EMAIL_CHECK_MAX_RESULTS` | Max messages fetched per scheduled inbox check | `50` |
| `OWNER_INBOX_INTERVAL_MS` | How often the owner inbox (`lib/owner-inbox.js`, WORK-TODO #96) syncs the approval queue and, when allowed, sends waiting items to the owner (`ALLOWED_USER_IDS`' first id) as one batch DM from the bot, with Approve / Reject / Done / Snooze buttons. The DM is the only ping: at most one per 4 h, none 21:00-07:00 Toronto. With it on, HIGH notices become inbox items instead of an ops digest. Buttons need Socket Mode and Interactivity. `0` turns it off | `300000` (5 min) |
| `HIGH_DIGEST_INTERVAL_MS` | How often HIGH owner notices (`notifyOwner(…, PRIORITY.HIGH)`, today the ACTION REQUIRED lines tasks print) are posted as a digest to `#sqtools-ops`, followed by next steps the secretary proposes into the approval queue (`lib/high-digest.js`, WORK-TODO #37). Posts only when there are notices. `0` turns it off | `3600000` (1 h) |
| `SQTOOLS_ALERT_NAG_MS` | Minimum gap between two reminders of a SqTools alert the owner asked to be nagged about (`ASK: ack <id> nag`, `lib/sqtools-alert-ack.js`). Reminders ride on the inbox check, so they also wait for the next one | `7200000` (2 h) |
| `MEMORY_EMAIL_SENDERS` | Comma-separated owner From addresses whose emails with "Remember" in the subject become suggested bot-memory saves, offered with Save / Skip in the secretary's channel by the inbox check (`lib/memory-capture.js`, WORK-TODO #95 phase 2). The email only proposes; the owner's Save decides. **Since 2026-12-09 no default** (no address in code) and Gmail must authenticate the sender too: the SENT label, or DMARC / aligned DKIM pass for the address's domain (`lib/mail-auth.js`), because a From line is typed by the sender | - (none: nothing captured) |
| `MEMORY_OWNER_IDS` | Comma-separated Slack user ids allowed to change bot memory: the Save, Skip, Still true and Forget buttons and the `remember` / `forget` verbs (`lib/memory-owner.js`, nightly security review 2026-12-09). Anyone else, a bot included, is refused before the vault is touched | the first id in `ALLOWED_USER_IDS` |
| `SQTOOLS_ALERT_SENDERS` | Comma-separated From addresses whose `[SqTools] …` emails are SqTools alerts: taken out of the generic email rules and posted to the secretary's channel by `lib/sqtools-alert-intake.js` | `jtpets@jtpets.ca` |
| `EMAIL_RATE_LIMIT_WINDOW_MS` | Rate limit sliding window size in ms | `300000` (5 min) |
| `EMAIL_RATE_LIMIT_COOLDOWN_MS` | Cooldown period after hitting rate limit | `60000` (1 min) |
| `OLLAMA_MODEL` | Model for the ollama provider. **No default** — ollama calls fail their precondition check without it. | - |
| `OLLAMA_BASE_URL` | Ollama server base URL. Loopback by design. | `http://127.0.0.1:11434` |
| `OLLAMA_KEEP_ALIVE` | How long the model stays resident in RAM after a request | `5m` |
| `OLLAMA_NUM_CTX` | Context window in tokens | `8192` |
| `OLLAMA_TIMEOUT_MS` | Per-request timeout for ollama (used when the caller passes none) | `120000` |
| `OLLAMA_THINK` | Thinking mode: `false`, `true`, or a level (`low`/`medium`/`high`/`max`) | `false` |
| `LLM_METRICS_FILE` | Path to the provider verdict counter | `agents/shared/llm-metrics.json` |
| `LLM_METRICS_RETENTION_DAYS` | Days of verdict history to keep | `30` |

**LLM_PROVIDER options:** `claude` (default), `gemini`, `ollama`, `openai` (not yet implemented)

**Every agent definition declares `llm_provider: claude` since 2026-11-07** (owner: "move all to claude", after the Gemini prepayment credits ran out). That is safe only because the claude adapter now enforces each agent's declared permissions (`lib/agent-tools.js`); before it, a move to claude handed the email-reading agents a shell.

**There is no `MAX_TURNS` variable (removed 2026-10-04, WORK-TODO #20).** It reached no LLM
call: every caller passes its own turn count. A `TASK:` gets the `TURNS:` header, default
`DEFAULT_TURNS` (50), clamped to `MIN_TURNS`-`TURNS_CEILING` (5-100), and one max-turns
retry at double, capped at the ceiling. An `ASK:` gets the answering agent's `max_turns`,
default 10, capped at 20 (`conversationTurns()`). All of these live in
`lib/task-parser.js`. A `MAX_TURNS` line left in `.env` is ignored.

**Per-agent provider precedence:** `LLM_PROVIDER_<AGENTID>` env > the agent's definition `llm_provider` > global `LLM_PROVIDER` env > `claude`. Resolved by `resolveLlmProvider()` in `lib/config.js`. Because `agents.json` is tracked and auto-update runs `git reset --hard HEAD` before each pull, on-box edits to it are silently discarded — set the per-agent env var in `.env` (gitignored) instead so the override survives a pull.

**LLM Fallback:** When `LLM_FALLBACK_ENABLED=true` (default), a provider failure automatically retries on the next provider in the chain. `LLM_FALLBACK_PROVIDER` accepts a single provider or a comma-separated chain; when unset, the chain defaults per primary — `ollama` -> `gemini` -> `claude`, everything else -> `gemini`. Gemini requires `GEMINI_API_KEY`; an unconfigured provider is skipped (with a logged reason) rather than attempted.

**Fallback triggers** (any of these on the primary moves to the next provider):

| Trigger | `fallback_reason` |
|---------|-------------------|
| Request exceeded the timeout | `timeout` |
| Server refused the connection / unreachable | `connection_refused` |
| Non-2xx response | `http_error` |
| HTTP 429 or a rate-limit / quota message | `rate_limit` |
| HTTP 402, or a billing / prepaid-credit message under any status | `billing` |
| HTTP 401 / 403, or an invalid-key message | `auth` |
| 200 with empty output | `empty_output` |
| 200 with unparseable or wrong-shaped output | `malformed_output` |

**A billing failure is never a rate limit (WORK-TODO #79, 2026-11-07).** Both HTTP
adapters classify a non-2xx answer through one function,
`lib/llm-http-failure.js` `classifyHttpFailure`, which checks billing first: Gemini answers
a depleted prepaid account with HTTP 402 **and** status `RESOURCE_EXHAUSTED`, and the old
adapter read the second and reported "Gemini rate limit". A billing failure is a
`BillingError` with no `isRateLimit` flag, its message says waiting will not fix it, the
Claude CLI's "Credit balance is too low" is labelled the same way, and the morning digest
groups it separately. Until 2026-11-07 the Gemini adapter tagged none of its other
failures, so a Gemini 5xx was not a fallback trigger despite the table above. Guard:
`tests/llm-http-failure.test.js`.

An **unknown provider name is a configuration defect, not a fallback trigger** — it throws so the typo is visible rather than being masked by another engine.

### No silent fallback

**Where it is wired in:** `bridge-agent.js` calls `runWithFallback` at both LLM entry
points — `processTask` (TASK:) and `processConversation` (ASK:). Until 2026-09-13 both
called `runLLM` directly, so `runWithFallback` had zero non-test callers and everything
documented in this section described code that never ran. `tests/integration.test.js`
pins the wiring so it cannot become dead code again. The remaining `runLLM` callers —
`security-review.js`, `bots/storefront.js`, `lib/watercooler.js`, `lib/task-decomposer.js`
— still bypass the chain and are **not** covered by this section.

Every LLM call records exactly one verdict via `lib/llm-metrics.js`, whether or not it fell back:

- **One structured log line per call:** `[llm-verdict] {"provider_requested":…,"provider_used":…,"fallback_reason":…,"latency_ms":…,"model":…,"agent_id":…,"ok":…}`. `fallback_reason` is `null` when the requested provider served the call — that null distinguishes "no fallback" from "never measured".
- **A durable counter**, day-bucketed per agent, so the question is answerable without grepping logs:

```bash
# What fraction of the secretary's calls fell back this week?
node -e "console.log(require('./lib/llm-metrics').getStats({ agentId: 'secretary', days: 7 }))"
```

Fallback is meant to be invisible to the agent. Invisible to the *operator* is the defect this exists to prevent.

### Local LLM (Ollama) provider

`runOllamaAdapter` in `lib/llm-adapter-ollama.js` (exported through `lib/llm-runner.js`) posts to Ollama's **native** `/api/chat` (not the OpenAI-compatible `/v1/chat/completions`), non-streaming, single-shot.

**Why native and not the OpenAI-compatible path:** the compat endpoint's request struct carries no `keep_alive` and no `options` field, so model residency and context size cannot be set per request — both are load-bearing on a memory-fenced Pi. Thinking control *is* reachable over compat (`reasoning_effort: "none"`), but `keep_alive`/`num_ctx` are not. **There is no `enable_thinking` field on either path** — Ollama's knob is `think`, which takes a boolean or one of `low`/`medium`/`high`/`max`.

**Portability cost of that choice:** this adapter speaks Ollama's wire format, so pointing it at llama.cpp's server, vLLM or LM Studio needs a second request/response mapping rather than just a base-URL swap. Accepted deliberately.

**Contract:** single-shot, so `maxTurns` is ignored and `hitMaxTurns` is always `false` (same as the Gemini adapter). Returns `{ output, hitMaxTurns: false, model }`. `options.timeout` is honored via `AbortController`.

**Per-agent model override:** an agent in `agents/agents.json` may carry `llm_model` alongside `llm_provider`; it is passed through as `options.model` and wins over `OLLAMA_MODEL`. **Since 2026-11-25 (WORK-TODO #85) the claude adapter honours it too**, as `--model` (`lib/agent-tools.js` `claudeModelArgs`, which refuses a value not shaped like a model id); before that every claude agent ran on the CLI's default model whatever it declared. The secretary declares `claude-sonnet-5-5`. This is what lets a router model and a workhorse model share one provider. There is no hardcoded model name in the adapter — with neither `options.model` nor `OLLAMA_MODEL` set, the call throws a precondition error rather than guessing a model that may not be pulled.

**Startup check:** `validateOllamaOnStartup()` probes `GET /api/tags` and, like `validateGeminiOnStartup`, **never prevents boot**. An unreachable or down server logs a loud warning, marks the provider unavailable, and the bridge starts normally with every agent on its configured provider. The availability flag is reporting state only — it never gates dispatch, because a sticky flag would route an agent away from its provider forever after one bad boot.

**Model lists: ground truth for a local provider, a guess for a hosted one** (rule moved here
from WORK-TODO #48, 2026-10-04). Whoever builds a model picker must not build one list:

- For `ollama`, enumerate from `GET /api/tags` and treat the result as authoritative: a name
  it returns can run now, a name it omits cannot. A model in `OLLAMA_MODEL` or an agent's
  `llm_model` that is absent from it is a precondition failure, which is what the adapter
  already does rather than guessing.
- For `claude` and `gemini`, never present a list as if it were verified. A published model
  list is not scoped to the credential in `.env`, the account, the region or the tier, and a
  list hardcoded here goes stale silently. Accept a free-text model id and let the call fail
  loudly with the provider's own error, or verify one id with one real call before recording
  it. `resolveAgentLlm` (`lib/agent-llm-resolver.js`) returns `model_source`, so a UI can say
  where a name came from without claiming it was validated.

The two must not share a code path that implies equal confidence.

#### Pi-side resource fencing (reproducible)

Ollama on the Pi runs alongside `sqtools` (PRODUCTION) and must never starve it. The fencing below lives in a systemd drop-in so it survives package upgrades — config that lives only on the box is the same class of problem as a finding that lives only in chat.

```bash
sudo mkdir -p /etc/systemd/system/ollama.service.d
sudo tee /etc/systemd/system/ollama.service.d/override.conf >/dev/null <<'EOF'
[Service]
# Loopback only. The model server must never be reachable off-box.
Environment="OLLAMA_HOST=127.0.0.1:11434"

# One model resident, one request at a time, short queue.
Environment="OLLAMA_MAX_LOADED_MODELS=1"
Environment="OLLAMA_NUM_PARALLEL=1"
Environment="OLLAMA_MAX_QUEUE=4"

# Unload promptly so RAM returns to sqtools between bursts.
Environment="OLLAMA_KEEP_ALIVE=5m"

# Hard memory ceiling: the kernel kills ollama, not postgres, under pressure.
MemoryMax=4G
MemoryHigh=3G
CPUQuota=300%

# ollama is the first thing to die under global memory pressure.
OOMScoreAdjust=500
EOF

sudo systemctl daemon-reload
sudo systemctl restart ollama

# Verify the fence actually applied:
systemctl show ollama -p MemoryMax -p CPUQuota -p OOMScoreAdjust
sudo ss -lntp | grep 11434   # must show 127.0.0.1:11434, never 0.0.0.0
curl -s http://127.0.0.1:11434/api/tags | head -c 200
```

Tune `MemoryMax` to the model actually pulled — it must be below `(total RAM - sqtools + postgres working set)`. Matching app-side values go in `.env`: `OLLAMA_BASE_URL`, `OLLAMA_MODEL`, `OLLAMA_KEEP_ALIVE`, `OLLAMA_NUM_CTX`.

**Not done by this change:** no agent's `llm_provider` was migrated to ollama, and ollama is not installed or configured on any machine by this repo. Migration is a separate, observed, one-at-a-time decision.

**Security Followup:** When `SECURITY_FOLLOWUP_ENABLED=true` (default), the nightly security review creates TASK messages for CRITICAL and HIGH severity findings. Tasks are queued in the approval queue for owner review instead of executing immediately. Use `ASK: pending approvals` to review and `ASK: approve <id>` to execute. This prevents prompt injection attacks via malicious security findings.

**Email Rate Limiting:** Protects Slack from flood attacks when large volumes of emails arrive (spam, attack, or legitimate burst). Uses a sliding window approach: if limits are exceeded, excess items are suppressed and aggregated into a summary message. Hitting the email limit triggers a cooldown period during which all email pipeline operations are blocked. The rate limiter is integrated into `email-categorizer.js` and automatically tracks emails processed, bulletins posted, and Slack messages sent.

### Google Calendar and Gmail integration
| Variable | Description | Default |
|----------|-------------|---------|
| `GOOGLE_SERVICE_ACCOUNT_KEY` | Path to Google service account JSON key file | - |
| `GOOGLE_REFRESH_TOKEN` | OAuth refresh token (covers both Calendar and Gmail) | - |
| `GOOGLE_CALENDAR_REFRESH_TOKEN` | Alias for GOOGLE_REFRESH_TOKEN (legacy) | - |
| `GOOGLE_CLIENT_ID` | OAuth client ID (required with refresh token) | - |
| `GOOGLE_CLIENT_SECRET` | OAuth client secret (required with refresh token) | - |
| `GOOGLE_CALENDAR_IDS` | Comma-separated calendar IDs to fetch events from | `primary` |

**Note:** Either `GOOGLE_SERVICE_ACCOUNT_KEY` OR the OAuth trio (`GOOGLE_REFRESH_TOKEN`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`) is required for calendar/Gmail integration. `GOOGLE_CALENDAR_REFRESH_TOKEN` is supported as an alias for `GOOGLE_REFRESH_TOKEN`. If neither is set, calendar and email sections in the morning digest will be skipped.

### Auto-update vars
| Variable | Description | Default |
|----------|-------------|---------|
| `LOCAL_REPO_DIR` | Path to the deploy tree auto-update operates on. **Leave it unset.** Since 2026-11-08 the default is the checkout `auto-update.js` is in (`/bridge` in the container); in-process self-deploy refuses to start, and says so in `#sqtools-ops`, when this names a different checkout | the checkout itself (`__dirname`) |
| `SELF_DEPLOY_INTERVAL_MS` | How often the bridge checks `main` and, for a new commit, runs the update gate and deploys on green (`lib/self-deploy.js`, WORK-TODO #17). `0` turns self-deploy off | `300000` (5 min) |
| `UPDATE_GATE_TIMEOUT_MS` | Per-command timeout inside the update gate (`npm ci`, then the full `npm test`); a timeout is a red gate | `2700000` (45 min) |
| `BRIDGE_REPO` | The bridge's own repository. `ASK: create` and `ASK: provider` push their change there as a new branch for the owner to merge (`lib/definition-branch.js`, WORK-TODO #51), using `DEPLOY_KEY_PATH` | `jtpets/slack-agent-bridge` |
| `JEST_WORKER_ID` | **Never set it.** Jest sets it in every test worker; while it is set, `lib/definition-branch.js` refuses its default (real GitHub) clone, so no test can push a branch. Added 2026-11-09 after a test run pushed `agents/test-create-honesty` (PR #90) | - |
| `CHECK_INTERVAL_MS` | Git poll frequency | `300000` |
| `STATE_FILE` | auto-update's own state file (`lastKnownCommit`, `failedCommit`, `restartedIntoCommit`) | `$LOCAL_REPO_DIR/.auto-update-state.json` |

### Self-update — DESIGNED AND TESTED, **NOT WIRED** (verified 2026-09-14)

> **SUPERSEDED 2026-11-08 by "Deploy on green" below**, the owner's answer to WORK-TODO #17
> ("once merged, it should run a gate check of our testing and if it passes it can auto
> deploy"). Once the commit carrying it is deployed, the bridge deploys itself. This banner
> and the one below stay true for every process started before that commit.

> **How the bridge actually deploys today: a human restarts the container.**
> `auto-update.js` is never started, so nothing in this section describes running
> behaviour. Merging to `main` changes nothing about the running process until
> someone runs `docker compose restart bridge` (or `up -d --force-recreate` for an
> `.env` change) on the NAS.
>
> **Evidence (repo-side, regenerable from any checkout):**
> - No npm script starts it — `node -e "console.log(Object.keys(require('./package.json').scripts))"` → `[ 'test', 'test:smoke', 'validate' ]`.
> - Nothing spawns or forks it — `grep -rn "auto-update" --include=*.js --include=*.json . | grep -v node_modules | grep -v package-lock | grep -v '^./tests/'` returns only comments, doc prose, and `auto-update.js`'s own body.
> - The repo contains no Procfile, systemd unit or supervisor config of any kind. The
>   `docker-compose.example.yml` added 2026-09-15 is the off-box copy of the live file,
>   not a second deployment, and its `command:` starts `node bridge-agent.js` only.
>
> **Evidence (container-side):** a check run from inside the `jt-agent` container
> recorded that the compose service's `command:` starts `node bridge-agent.js` only —
> see `docs/CONFIG-SURFACE-AND-REBUILD.md` Step 5 ("The compose service starts only
> `node bridge-agent.js`"). The compose file itself is untracked and off-repo, so from
> a checkout that remains an unverified lead; re-check on the NAS with
> `grep -n "command\|entrypoint\|auto-update" /share/CACHEDEV1_DATA/jt-agent/docker-compose.yml`.
>
> **It would also fail to start today if launched unchanged.** `validateConfig()`
> (`auto-update.js:803-823`) hard-fails when `LOCAL_REPO_DIR` does not exist, and the
> default is the dead Raspberry Pi path `/home/jtpets/jt-agent` (`auto-update.js:40`).
> Observed: `node auto-update.js` with no `LOCAL_REPO_DIR` set prints
> `LOCAL_REPO_DIR does not exist: /home/jtpets/jt-agent` and exits **1**. Whether the
> live `.env` sets it is not knowable from this repo. Note the shape of that failure:
> exit 1 under `restart: unless-stopped` is a restart loop, so wiring this in without
> setting `LOCAL_REPO_DIR` first trades a silent no-deploy for a crash-looping service.
>
> **The guard suites are green and prove nothing about the deployment.**
> `tests/auto-update-restart.test.js`, `tests/auto-update-defer.test.js` and
> `tests/update-verifier.test.js` pass (62 tests) by injecting a dependency bag into
> `checkForUpdates()`. Neither `main()` nor `validateConfig()` is exported or exercised,
> so the startup path that fails above is untested. A green suite for a daemon that is
> never started is a verification-integrity failure, not a passing gate.
>
> **The design below is kept, not deleted** — it is correct about what the code does,
> and it is what shape (a) in `WORK-TODO.md` item **#17** would make live. Read every
> sentence in it as "would, once started", not "does".

**There is no `PM2_PROCESS_NAME`.** `auto-update.js` used to run
`pm2 restart $PM2_PROCESS_NAME` after a successful pull. The `jt-agent` container has no
`pm2` on PATH, so that spawn failed with `ENOENT` on every update and returned **before**
saving the new commit hash — re-pulling and re-failing every check interval, permanently.

The restart is now **`process.exit(0)`**. The container runs with
`restart: unless-stopped`, so the supervisor re-runs `npm install && node bridge-agent.js`
— exiting *is* the restart. Nothing configures this; there is no branch knob either.
auto-update tracks `main` deliberately (single-operator repo; a hand-moved deploy branch
would just go stale), which *would* mean **merging to `main` deploys within
`CHECK_INTERVAL_MS`** — once the daemon is started. It is not. Merging to `main` deploys
nothing today; see the banner at the top of this section.

Self-updating is the point of a code agent, but `unless-stopped` turns a commit that
cannot start into an endless restart loop with no shell to fix it from. Four guards gate
the exit — see `lib/update-verifier.js` and `checkForUpdates()` in `auto-update.js`:

| Guard | Implementation | Prevents |
|-------|----------------|----------|
| (a) Verify before exiting | `node --check` on every entry point + `npm install` exits 0 + `npm run test:smoke` passes (`runSmokeTest()`, bounded by `SMOKE_TEST_TIMEOUT_MS`). On failure: revert to the commit that was running, post to `#sqtools-ops`, keep running | Exiting into code that cannot start |
| (b) Save state before exiting | `lastKnownCommit` written and the write confirmed before `exit()` | The pm2 bug — state written after the restart point is never written, so the commit re-pulls forever |
| (c) Never re-exit for the same commit | `restartedIntoCommit` persisted; `planRestart()` refuses a repeat | A restart loop on a commit that comes back around |
| (d) Post before exiting | Slack post awaited, stdout flushed, then exit | A silent restart — there is no "after" an exit |

A commit that fails (a) is recorded in `failedCommit` and not retried; the next commit on
`main` deploys normally. Exit code is `0` — a clean intentional restart, not a crash.

A fifth gate, added 2026-09-14, runs **before** all of these: the **deferral gate**
(`evaluateTaskDeferral()`). Guards (a)-(d) stop the bridge restarting into code that
cannot start; the deferral gate stops it restarting *out of* work that is still running.
It sits ahead of `git reset --hard`/`git pull` so a deferred update mutates nothing.
See "Task lock and self-update deferral" below.

> **Why (a) runs the smoke suite, not just `node --check`:** `node --check` is a *syntax*
> check — a commit that deletes a required file or adds a dependency missing from
> `package.json` parses clean and would still brick the bridge. `npm run test:smoke`
> `require()`s every entry point and lib module, so it catches exactly those breakages.
> It runs after `npm install` (it needs `node_modules`) and is bounded by
> `SMOKE_TEST_TIMEOUT_MS` (< `CHECK_INTERVAL_MS`), so a wedged smoke run reverts rather
> than hanging the update loop. It became wireable once the jest open handle at
> `bots/storefront.js` (an un-`.unref()`'d module-scope `setInterval`) was fixed.

#### Deploy on green (WORK-TODO #17, owner's choice 2026-11-08)

`lib/self-deploy.js` runs `auto-update.js`'s `checkForUpdates` **inside the bridge process**
every `SELF_DEPLOY_INTERVAL_MS`, one cycle at a time. In-process, because the container's
main process is `node bridge-agent.js`: a second daemon's exit restarts nothing. A cycle:

1. `git fetch origin main` in the deploy tree (`-c safe.directory`, per call).
2. **The gate** (`lib/update-gate.js`), once per new commit: the commit is checked out in
   `$WORK_DIR/update-gate` (fetched from the deploy tree's own `origin/main`, so no network
   or credential), `npm ci --ignore-scripts`, then the **full** `npm test -- --ci
   --maxWorkers=2` with a scrubbed environment (PATH, a temp HOME and WORK_DIR; no token).
   Green means `lib/test-verdict.js` passed **and 0 skipped**. Red is posted with the
   failing tail, recorded in `failedCommit` and never retried; the next commit is gated
   normally. If `main` moved during the run, nothing is judged and the next cycle gates the
   new commit. Nothing is refused while the gate runs.
3. On green: the drain-one marker is set, so new `TASK:`s **and new model `ASK:`s** are
   refused (`lib/ask-drain.js`; built-in commands still answer), and the update waits for
   the work in flight: the task lock, the queue, and the poll sweep (`busy`, which holds
   every task and answer).
4. Then `git reset --hard HEAD`, **`git merge --ff-only <the gated sha>`** (never a pull:
   main may have moved), the existing guards (a)-(d), and `process.exit(0)`; the container
   restarts into the gated commit. A refused fast-forward is a stop, never a force.

**Prerequisite on the box, stated:** the gate runs this repository's whole suite, and
`tests/python-venv.test.js` needs `python3 -m venv`, which today's `node:26` image lacks
(no `ensurepip`). **The tracked `Dockerfile` (#70) was adopted on 2026-11-09** (image
`jt-agent:local`, `python3 -m venv` exit 0 in it), so this prerequisite is met; every gate
before that was red at that test, which was the safe failure. A rebuilt image is the
command in the Dockerfile header. `.env` changes still need
`docker compose up -d --force-recreate bridge` by hand: an exit restarts the same container.

#### Two open questions (stated, not decided — owner's call)

These are separate problems. The second is the real requirement and it does not depend
on how the first is answered.

**1. What would make merged code reach the running process?** Three shapes exist; none
is chosen here, and none is implemented by this repo.

| Shape | What changes | What it costs |
|-------|--------------|---------------|
| Start the daemon | The compose `command:` runs `auto-update.js` alongside `bridge-agent.js`. Everything documented above becomes true. | `LOCAL_REPO_DIR` must be set first or it exits 1 into a restart loop. The exit-restart assumes the *container* dies on exit, so which process is PID 1 decides whether an exit restarts anything — a backgrounded updater whose exit leaves PID 1 alive restarts nothing. Its guards have never run outside tests. |
| Push-triggered restart | A GitHub Action or webhook restarts the container on merge to `main`. | Needs an inbound path to the NAS and a credential to hold; the deploy decision moves off-box. |
| Keep manual, say so | `auto-update.js`, `lib/update-verifier.js`, the deferral gate and their 62 tests become acknowledged dead code. | Deploys stay a human step that is easy to forget — which is the failure already observed. The docs are now honest about this either way. |

Whatever is chosen, the compose file is untracked and off-repo, so **this repo cannot
make any of them true.** That is itself the finding: the deploy path belongs to no
repository today (`docs/CONFIG-SURFACE-AND-REBUILD.md`, Step 6).

**2. What would make "is the running process on current `main`?" answerable at all?**
**Answered at boot since 2026-10-02 (WORK-TODO #17).** On startup `bridge-agent.js` reads
the commit its checkout is at **once** (`lib/repo-history.js` `loadedCommit()`), logs it in
the banner and posts it to `#sqtools-ops`: short and full SHA, subject, and a warning when
tracked files in the deploy tree differ from that commit. Compare that line with `main`. It
is read at boot and kept, so a later `git pull` without a restart does not change it. If the
container's `git` cannot read the checkout (for example a "dubious ownership" refusal, which
this repository cannot test for), the post says the commit is UNKNOWN and why. **Unverified
on the live box:** whether `git` in the `jt-agent` container can read `/bridge`. Before this,
"merged" and "deployed" were unrelated facts and the observed 11-hour gap was found by a
person noticing, not by the system reporting.

Answering it needs the running process to state the commit it loaded, somewhere a human
or an agent can read without shell access to the NAS. Anything that does that would do:
a boot line to `#sqtools-ops`, an `ASK: version` built-in, a field on the existing
heartbeat, a written state file. The requirement is only that the *running* process is
the one reporting — a value read from the repo working tree or from `git rev-parse` at
query time answers a different question and would have shown "current" throughout the
11-hour gap.

This is the scheduled-job-with-no-liveness-check class applied to the deploy itself, and
it is worth landing **before** any self-restart is armed: the first real self-update
should be observable while it happens.

### httpSMS integration (Primary SMS)
| Variable | Description | Default |
|----------|-------------|---------|
| `HTTPSMS_API_KEY` | API key from httpsms.com. **Never log this.** | - |
| `HTTPSMS_PHONE_NUMBER` | Owner's phone number with httpSMS app (+1...) | - |
| `STORE_INBOX_CHANNEL_ID` | Slack channel for SMS/call logs | - |
| `SMS_SESSION_TTL_MS` | SMS session expiry | `86400000` |

**Note:** httpSMS uses the owner's Android phone for free SMS. Customers see a real local number. See [docs/SMS-INTEGRATION.md](docs/SMS-INTEGRATION.md) for full specification.

### Twilio integration (Voice/Fallback)
| Variable | Description | Default |
|----------|-------------|---------|
| `TWILIO_ACCOUNT_SID` | Twilio account SID (AC...). **Never log this.** | - |
| `TWILIO_AUTH_TOKEN` | Twilio auth token. **Never log this.** | - |
| `TWILIO_PHONE_NUMBER` | JT Pets Twilio phone number (+1...) | - |
| `TWILIO_WEBHOOK_URL` | Public webhook URL via Cloudflare Tunnel | - |
| `VOICE_MAX_DURATION_SEC` | Max voice call duration | `300` |

**Note:** Twilio is optional, only needed for voice/IVR features. See [docs/SMS-INTEGRATION.md](docs/SMS-INTEGRATION.md).

### Storefront chat widget
| Variable | Description | Default |
|----------|-------------|---------|
| `STOREFRONT_PORT` | Port for storefront Express server | `3001` |
| `STOREFRONT_ALLOWED_ORIGINS` | Comma-separated CORS origins | `http://localhost:3000,https://jtpets.ca` |
| `STOREFRONT_SESSION_TTL_MS` | Session expiry time in ms | `3600000` |
| `STOREFRONT_RATE_WINDOW_MS` | Window of the rate limit on `POST /api/chat` and `POST /api/delivery-quote`, each counted on its own (`bots/storefront-guards.js`, WORK-TODO #87) | `60000` |
| `STOREFRONT_RATE_PER_CLIENT` | Calls per client (`req.ip`) per window, per route; over it is a 429 with `Retry-After` | `10` |
| `STOREFRONT_RATE_GLOBAL` | Calls in all per window, per route; the limit that bounds model spend. The first refusal in a window is posted to `#store-inbox` | `60` |
| `STOREFRONT_TRUST_PROXY` | Express `trust proxy` value (for example `loopback`) so `req.ip` is the visitor behind the Cloudflare tunnel. Unset: the socket address, and forwarded headers are ignored | - |
| `DELIVERY_QUOTES_FILE` | Path to delivery quotes JSON file | `data/delivery-quotes.json` |
| `SQUARE_ACCESS_TOKEN` | Square API token for the storefront's catalog (`lib/integrations/square-catalog.js`). **Never log this.** Unset = the catalog is served from the cache file only | - |
| `CATALOG_CACHE_FILE` | Local cache of the Square catalog | `data/catalog-cache.json` |
| `CATALOG_CACHE_TTL_MS` | Age at which the cached catalog is refetched (when `SQUARE_ACCESS_TOKEN` is set) | `3600000` (1 h) |

### Social media (`lib/social-*.js`, 2026-11-09)
A platform with nothing set is skipped and named as "not set up". Nothing publishes without an allowlisted person pressing **Publish** on a draft (`lib/social-buttons.js`). **Never log any of these.**

| Variable | Description | Default |
|----------|-------------|---------|
| `META_PAGE_ACCESS_TOKEN` | Long-lived Facebook Page token; also used for the linked Instagram account. Needs pages_manage_posts, pages_read_engagement, read_insights, instagram_basic, instagram_content_publish, instagram_manage_insights, instagram_manage_comments | - |
| `META_PAGE_ID` | Facebook Page id | - |
| `INSTAGRAM_BUSINESS_ID` | Instagram business account id linked to the Page | - |
| `META_GRAPH_VERSION` | Graph API version | `v26.0` |
| `GBP_ACCOUNT_ID` / `GBP_LOCATION_ID` | Google Business Profile account and location ids | - |
| `GBP_REFRESH_TOKEN` | OAuth refresh token minted with `business.manage` (uses `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`). `GOOGLE_REFRESH_TOKEN` is not reused: it lacks the scope | - |
| `BLUESKY_HANDLE` | Bluesky handle; reading needs only this | - |
| `BLUESKY_APP_PASSWORD` | Bluesky APP password (never the account password) | - |
| `BLUESKY_PDS` | The account's PDS | `https://bsky.social` |

`SQUARE_ACCESS_TOKEN` (storefront table above) is also what the daily new-item check reads; a read-only `ITEMS_READ` token is enough.

**Note:** `STORE_INBOX_CHANNEL_ID` (listed in Twilio section) is also used by the storefront widget for logging conversations and delivery quote requests.

---

## Commands

```bash
# Development
npm start                    # Run the agent
node bridge-agent.js         # Direct execution

# Production: the `jt-agent` container (node:26 since 2026-11-01; was node:20) on the QNAP NAS.
# The compose file lives at the repo's path on the NAS and is untracked.
docker compose up -d bridge
docker compose restart bridge
docker compose logs -f bridge

# PM2 does not exist on this host and no longer appears anywhere in the code.
#
# DEPLOYING A MERGE: since 2026-11-08 (WORK-TODO #17) the bridge gates and deploys
# itself once the commit carrying "Deploy on green" is running (SELF_DEPLOY_INTERVAL_MS=0
# turns it off). Until then, and for every .env change, it is a manual step: merging to
# main does not reach the running process. `docker compose restart bridge` is what
# deploys. An .env change needs `up -d --force-recreate`, not `restart` — restart
# reuses the existing container and its baked-in environment.
# See "Self-update — DESIGNED AND TESTED, NOT WIRED" above.
#
# A RESTART WAITS UP TO 60s FOR A RUNNING TASK, THEN KILLS IT (since 2026-10-10,
# WORK-TODO #73). The live compose runs `exec node` behind `init: true` with
# `stop_grace_period: 90s`, so SIGTERM reaches bridge-agent.js's gracefulShutdown(),
# which waits up to 60s for the current task. A task still running after that is
# lost: it is NOT re-run (its message is marked processed before it runs, WORK-TODO
# #23), and the next startup posts it to #sqtools-ops as interrupted, to be
# re-submitted by hand. Check `ASK: what's queued` before restarting.
# $WORK_DIR is bind-mounted from /share/CACHEDEV1_DATA/jt-agent/work (WORK-TODO #25),
# so a `--force-recreate` keeps the task lock, task-queue.json, .update-pending and
# every preserved scratch clone. The compose SERVICE is `bridge` (the container is
# `jt-agent`): `docker compose up -d --force-recreate bridge`.

# Cron jobs. <repo> is the repo path as the cron host sees it; on the NAS the
# host path is /share/CACHEDEV1_DATA/jt-agent, and the in-container path differs.
# Morning digest:
# 0 8 * * * cd <repo> && set -a && source .env && set +a && node morning-digest.js

# Security review: since 2026-11-25 (WORK-TODO #83) it runs IN THE BRIDGE as the security
# agent's scheduled task `nightly-audit` (01:00, lib/nightly-security-review.js), and
# `ASK: audit` runs it now. No cron is needed. The script remains for a manual run
# (owner DM + #sqtools-ops):
# node security-review.js

# Storefront chat widget
node bots/storefront.js              # Direct execution

# Testing
npm test
```

---

## Error Handling Pattern

```javascript
async function handleTask(channel, message) {
    let tempDir;
    try {
        tempDir = await createTempDir();

        const result = await executeTask(tempDir, message);
        await postToSlack(channel, result);

    } catch (error) {
        // ALWAYS report errors to Slack
        await postToSlack(channel, `❌ Error: ${error.message}`);

        // Log error details (but NEVER tokens)
        console.error('Task failed:', {
            message: error.message,
            stack: error.stack,
            // NEVER: token: process.env.SLACK_BOT_TOKEN
        });

    } finally {
        // ALWAYS cleanup temp dirs
        if (tempDir) {
            await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
        }
    }
}
```

---

## Architecture

```
slack-agent-bridge/
├── bridge-agent.js       # Main entry point and, since 2026-12-06 (WORK-TODO #10), the COMPOSITION ROOT only (under 300 lines, no file-size exception): reads the config, builds the clients, builds each lib part below once with what it needs, and starts them in order. The work is in lib/process-task.js, lib/conversation.js, lib/poll-*.js, lib/dispatch-drain.js, lib/rate-limit-pause.js, lib/status-response.js, lib/channel-startup.js, lib/startup-recovery.js, lib/background-watches.js, lib/socket-routing.js and lib/graceful-shutdown.js. It was 1,934 lines holding all of them. Guard: tests/bridge-parts.test.js
├── auto-update.js        # The self-update cycle: checkForUpdates (fetch, gate, mark pending, defer or apply), its dependency bag (DEFAULT_DEPS, gatedDeps) and the run-directly entry. Run in-process by lib/self-deploy.js. Facade since 2026-11-11 (WORK-TODO #10 Wave 4) over the six lib/update-*.js modules below (config, git, state, deferral, apply, daemon), every old export the same object
├── morning-digest.js     # Cron job script: sends daily task stats DM to owner. Since 2026-10-05 (WORK-TODO #10) keeps the token check, the Slack client and main(); the text is built by lib/digest-sections.js
├── security-review.js    # Manual entry point for the security audit of commits from the last 24h, delivered to the owner DM and #sqtools-ops. Since 2026-11-25 (WORK-TODO #83) the review, report, bulletin and follow-up are lib/nightly-security-review.js, which the bridge runs in-process as `nightly-audit`; nothing schedules this script (its cron host was the Pi)
├── scripts/
│   ├── watercooler.js    # Cron/manual script: weekly team standup conversation (Friday 5PM)
│   ├── backup-status.sh  # HOST-side (NAS cron, never a container): writes the newest file name and age per backup directory to a JSON status file that lib/backup-watch.js reads (WORK-TODO #42). POSIX sh, temp file + rename
│   ├── migrate-agent-definitions.js # THE migration from agents/agents.json to agents/<id>/agent.md, and the seeding step that made it safe: it writes the definitions AND seeds agents/shared/channel-map.json with the ids the legacy file held, keyed by the name each definition declares. Without the seed the bridge would resolve a convention-derived channel name against Slack at boot and a wrong name would silently stop a working channel being polled. `--dry-run` to print without writing
│   ├── channel-map.js    # THE command that answers "which channel does each agent actually run in?" and rebuilds the answer when the workspace state is lost. `--from-git` reconstructs from the deleted agents/agents.json in git history (this workspace, offline, no token); `--resolve` resolves every declared name against Slack (any workspace, needs a token); no flag is a read-only report. Creates no channel and writes no tracked file
│   ├── close-reconcile.js # `node scripts/close-reconcile.js [--at <sha>] [--repo <dir>]`: prints lib/close-reconcile.js's report. Exit 0 clean, 1 when a `Closes #N` leaves #N in WORK-TODO.md, 2 when it could not look (shallow clone, no git, a refused ref) — never 0 for that. Also run by `npm run validate`
│   ├── jest-stress.js    # WORK-TODO #56: `node scripts/jest-stress.js [--runs N] [-- <jest args>]` runs the full suite N times (default 10), keeps each run's whole output in a temp dir, classifies each through lib/test-verdict.js (green = passed AND 0 skipped AND no global-hook record), and prints any `.jest-global-hook-failures.jsonl` record appended during that run. Exit 0 all green, 1 otherwise, 2 usage or no runner. The child gets no value dotenv loaded from .env
│   ├── ask-owner.js      # WORK-TODO #5: run by the MODEL inside a task, through its shell: `node scripts/ask-owner.js --file <f> [--wait s] <question>` writes the question, waits (default 300 s, max 900) for the bridge to write the owner's answer, and prints it, or says none came and to go on with its best judgement. Always exits 0
│   ├── backlog-id-check.js # `node scripts/backlog-id-check.js [--no-fetch] [--base <ref>] [--repo <dir>]`: run BEFORE a push. Fetches origin main and prints lib/backlog-id-check.js's report. Exit 0 every new WORK-TODO id is free on main, 1 when main already holds one under another title or used it before and purged it (WORK-TODO #67), 2 when it could not look (shallow clone, failed fetch, bad ref) — never 0 for that
│   └── agent-surface.js  # THE regenerating command for the agent surface: one row per declared agent — channel, joined, polled, scheduled job, resolved provider with its source, and whether anything it produces has a reader. Read-only; needs no Slack token. `--json` for the same rows machine-readable. Prints the "output that reaches nobody" list that tests/agent-surface.test.js pins
├── bots/
│   ├── storefront.js     # Express server for storefront chat widget (POST /api/chat, GET /widget, POST /api/delivery-quote). Since 2026-10-05 (WORK-TODO #10) keeps the app and routes and re-exports the three modules below
│   ├── storefront-session.js # Chat sessions: the session Map, its unref'd expiry timer, getOrCreateSession, sanitizeInput
│   ├── storefront-records.js # Conversation and delivery-quote logging to #store-inbox, and the delivery-quotes JSON file
│   ├── storefront-prompt.js # The product catalog (loaded once, read through isCatalogInitialized), the storefront persona, buildPrompt
│   ├── storefront-guards.js # WORK-TODO #87: the request guards in front of the public routes: createRateLimiter (sliding window, per client AND global, a refusal not counted) and rateLimitMiddleware (429 + Retry-After, the global refusal reported once per window), buildCorsOptions (exact origins, credentials off, a `*` dropped and reported), acceptSessionId (a short id shape, else a new id)
│   └── storefront-delivery.js # WORK-TODO #87: handleDeliveryQuote, the POST /api/delivery-quote intake (validate, save, post to #store-inbox), moved out of storefront.js; the price must be a number or null and the log line goes through logSafe
├── data/
│   └── delivery-quotes.json  # Delivery quote requests (created at runtime)
├── public/
│   ├── widget.html       # Embeddable chat widget HTML (mobile-responsive, floating button)
│   └── delivery.html     # Courier intake page with geocoding and auto-quote (JTPets.ca/delivery)
├── agents/
│   ├── <id>/agent.md             # THE tracked definition of one agent: frontmatter (identity, provider, schedule, watches, and the channel NAME) plus body sections for role/personality/system prompt. Portable and reviewable — no Slack channel id may appear in one, and lib/agent-markdown.js REFUSES a definition that carries one. Replaced agents/agents.json 2026-09-15
│   ├── shared/agent-activation.json # Which agents THIS workspace activated (created at runtime, gitignored). The definition declares `default_status`; this file overrides it, and being gitignored it survives auto-update's `git reset --hard`
│   ├── activation-checklists.json # Owner action items for activating each agent
│   ├── shared/
│   │   ├── bulletin.json         # Inter-agent bulletin board (created at runtime, gitignored)
│   │   ├── watercooler-state.json # Tracks last standup timestamp (created at runtime, gitignored)
│   │   ├── processed-tasks.json  # Task deduplication: Slack msg timestamps (created at runtime, gitignored)
│   │   ├── channel-map.json      # Resolved channel ID cache (created at runtime, gitignored)
│   │   ├── activation-answers.json # The owner's answers to activation checklist steps (`activate <id> done <n>`, WORK-TODO #80), keyed by step text (created at runtime, gitignored)
│   │   ├── approval-queue.json   # Manual approval queue for auto-generated tasks (created at runtime, gitignored)
│   │   ├── staff.json            # Staff member definitions (name, slackId, role)
│   │   └── daily-tasks-template.json  # Recurring daily store tasks template
│   ├── bridge/
│   │   └── memory/       # Bridge agent's tiered memory directory. NOTHING WRITES THESE in production apart from a one-time legacy import into context.json/long-term.json — see docs/AGENTS.md → Memory Tiers (WORK-TODO #63)
│   │       ├── context.json      # Permanent: owner info, preferences
│   │       ├── working.json      # Session: current task state
│   │       ├── short-term.json   # 24-72h TTL: recent events, reminders
│   │       ├── long-term.json    # Weeks/months: patterns, preferences
│   │       └── archive.json      # Decayed long-term (reference only)
│   ├── social-media/
│   │   └── memory/       # Social Media Manager's memory directory
│   │       ├── backlog.json      # Activation backlog and feature roadmap
│   │       └── .gitkeep          # Placeholder for memory files
│   └── email-monitor/
│       └── memory/       # Email Monitor's memory directory
│           ├── rules.json        # Email categorization rules. Operator-editable; read on every check by emailCategorizer.loadRules(). categorizeEmail() walks `categories` in declared (insertion) order and returns the first whose `keywords` OR `senders` match — so the file is the whole specification: order is precedence, and `action`/`priority` come from the file. A category may set `match_in` (any of subject/snippet/body; default all three) and `whole_word: true` (default substring); `vendor_deal` uses both, subject-only and whole-word, since 2026-10-02. A category whose resolved action is `push_to_secretary` also posts a bulletin typed by the category name.
│           └── check-state.json  # Last successful inbox-check timestamp (created at runtime, gitignored)
├── lib/
│   ├── agent-activation.js # Turning a DEFINITION into a running agent in this workspace: resolveAgentChannel (local channel map first, then Slack by name — and it NEVER creates a channel), activateAgent/deactivateAgent/resetActivation writing workspace-local state via lib/bridge-state.js, getAgentsNeedingActivation, plus the handlers behind the `available`/`activate`/`deactivate` verbs. Refuses, changing nothing, when the declared channel does not exist. An activation re-derives the poll set and the scheduler through the caller's onActivationChanged hook, and when it cannot, the verdict SAYS a restart is needed rather than implying a live effect it did not have
│   ├── activation-checklist.js # WORK-TODO #80: `ASK: activate <id>` as a question-and-answer session over agents/activation-checklists.json. checklistGate runs before activateAgent: an `Add <NAME> to .env` step is checked by the bridge (SET/EMPTY, never the value, cannot be ticked; a SET one is then probed live through lib/credential-probe.js and fails the step when the probe fails), any other step is answered with `activate <id> done <n>` (`undo <n>`), stored in the gitignored agents/shared/activation-answers.json keyed by step text; activates only when every step passes. A refused answer writes nothing. taskPasses also drops passing steps from getPendingTasks
│   ├── credential-probe.js # WORK-TODO #80 (B30, 2026-11-12): probeCredential(name) makes ONE live read-only call for a credential that a read-only client already exists for (Meta readFacebook/readInstagram, Google Business readGbp, Bluesky readBluesky, Square catalog list, Gmail getProfile) and answers works / fails with a reason / not_probed. Bounded by PROBE_TIMEOUT_MS, never rejects, never returns a value: the reason is cut of the probe's own values and run through lib/redact-secrets.js. Run only by `activate`
│   ├── agent-frontmatter.js # A deliberately tiny YAML-subset codec — scalars, lists of scalars, one level of nested maps — for the frontmatter block of an agent definition. Knows nothing about agents. THROWS with a line number on anything outside the subset rather than guessing. No js-yaml: it resolves only as a transitive jest dependency and is absent under `npm ci --omit=dev`
│   ├── agent-markdown.js # THE reader and writer of agents/<id>/agent.md: parseAgentMarkdown, serializeAgent, loadDefinitions. Enforces the one rule that makes a definition portable — a `channel:` key, or any value shaped like a Slack id, is REFUSED, not stripped
│   ├── agent-create.js   # `create` — a new agent DEFINITION from a template, given an id, a channel NAME, a provider and an optional target repo. Separate from lib/agent-activation.js because the two have different durability: activation writes gitignored workspace state and survives a pull, creation writes a TRACKED file that the next `git reset --hard HEAD` discards, and the verdict says so in those words (WORK-TODO #51). Creates no Slack channel, resolves none, activates nothing — the new definition is `planned` with no schedule and no watches. Fields are REJECTED, never sanitised, and a refusal writes nothing
│   ├── agent-context.js  # Agent context builder: injects real data into agent prompts to prevent hallucination. `buildEnrichedPrompt` is the ASK: path's assembler and has exactly one production caller (processConversation); `buildAgentDataContext(agentId)` is the per-agent data switch on its own, extracted 2026-09-15 so the TASK: path can inject the same facts — before that a scheduled agent got its persona and none of its data, which for story-bot meant drafting posts about milestones it was never told. It returns '' for an agent with no builder unless asked for the generic placeholder Facade since 2026-10-05 (WORK-TODO #10): keeps buildAgentDataContext and buildEnrichedPrompt and re-exports the three modules below
│   ├── agent-context-sources.js # The degraded-mode handles on google-calendar, owner-tasks and bulletin-board, ANTI_HALLUCINATION_RULE, formatEventsForPrompt
│   ├── agent-context-ops.js # Data contexts for the secretary, the security auditor and the code agents
│   ├── agent-context-secretary.js # 2026-12-07: the secretary's owner-facing facts: buildOwnerTaskLines (EVERY pending owner task with its agent id and step, bounded at MAX_OWNER_TASK_LINES 80; it was the first 5, so a reply to her briefing could see 5 of 43) and buildSqToolsAlertLines (moved from agent-context-ops.js, which re-exports it), which now gives each alert's email text (the record's `excerpt`, lib/sqtools-alerts.js alertExcerpt) inside an untrusted-email block. The briefing template keeps the briefing itself to the top 5
│   ├── agent-context-voices.js # Data contexts for the jester and story-bot, and the generic placeholder
│   ├── agent-scheduler.js # Cron registrar for agents' proactive schedules: startScheduler reads each agent's `schedule` from agents.json and registers a node-cron job (timezone America/Toronto) that posts a TASK message built from TASK_TEMPLATES to that agent's channel; stopScheduler/getActiveJobs/triggerTask manage them. Registration follows the SAME declaration as resolving, joining and polling (`activeChannels` in lib/agent-surface.js): a `planned` agent's job and an agent whose declared channel has not resolved are both REFUSED and REPORTED to #sqtools-ops, where both used to be a silent skip (WORK-TODO #3). A task name in `DETERMINISTIC_TASKS` runs code instead of posting a TASK message (`check-inbox` -> `lib/email-check.js`); a name in neither registry is now REFUSED at registration instead of registering a job that could never do anything
│   ├── agent-task-catalogue.js # WHAT scheduled tasks exist: TASK_TEMPLATES (the LLM prompt templates a cron tick posts) and DETERMINISTIC_TASKS (names that run code instead — `check-inbox` -> `lib/email-check.js`), plus getTaskTemplate/getDeterministicTask. Extracted from agent-scheduler.js 2026-09-15 (WORK-TODO #10): what tasks exist is a different concern from when they fire. Re-exported by lib/agent-scheduler.js, so callers are unchanged Since 2026-12-06 (WORK-TODO #92) also the standups `watercooler-kickoff`/`watercooler-retro` and scheduleEntries(agent), every job an agent declares (`schedule:` plus the `schedules:` map), which the scheduler and lib/agent-surface.js read
│   ├── agent-registry.js # Agent registry loader: loadAgents, getAgent, getAgentByChannel, activateAgent
│   ├── agent-surface.js  # THE enumerator for the declared-agent surface: buildSurface returns one row per agent (channel, joined, polled, scheduled job, provider + provenance, reader), findOrphans returns the rows whose output reaches nobody, and `activeChannels` is THE ONE membership rule — pollableChannels and joinableChannels both return it, bridge-agent.js's buildChannelsToPoll delegates to it, and the scheduler refuses anything it excludes, so resolving, joining, polling and scheduling are four consequences of one declaration or none of them. Pure: no Slack call, no write
│   ├── agent-tools.js    # THE per-agent Claude tool permissions (2026-11-07): resolveClaudeTools maps a definition's `permissions`/`denied` over a CLOSED vocabulary to CLI tools — `claude-code` is the only grant of the full set (`--dangerously-skip-permissions`); `github-read`/`file-system-read` give Read/Glob/Grep; `file-system` adds the edit tools; everything else (gmail-read, twilio-*, ...) grants nothing. Every other run is `--restricted --strict-mcp-config --tools <list>`, which confines file tools to the cwd. No agent, or an unknown one, is no tools. Enforced inside lib/llm-adapter-claude.js, so every caller is covered
│   ├── agent-llm-resolver.js # THE resolver for "what is this agent running on, and where did each value come from": resolveAgentLlm returns provider, model, adapter inputs and a SOURCE for each. Calls lib/config.js resolveLlmProvider for the provider precedence rather than re-deriving it; owns the model precedence and the adapter-input mapping, which were inline at the call sites. NEVER emits a credential value — a key is reported as `key_set: true/false` plus the variable name, because this output is built to be posted to Slack
│   ├── backlog-report.js # THE parser for WORK-TODO.md: parseBacklog/loadBacklog/stalest turn the backlog into records so "how long has this been open" is a computation rather than an impression. Pure text — no subprocess, no network. A file it cannot read is `available: false` with a reason, NEVER an empty backlog. Guarded by tests/backlog-report.test.js, whose live assertions compare its counts against WORK-TODO.md's own documented grep/awk commands rather than a hardcoded number
│   ├── repo-history.js   # Git-derived signals about THIS repository, read from the checkout the bridge runs out of (a task's scratch clone is `--depth 1` and can answer none of it): commitsSince, claimsFrom (`Closes <ID>` vs `Addresses <ID>`, and items addressed repeatedly), revisionsSince, plus loadedCommit/describeLoadedCommit, which bridge-agent.js calls once at boot to post the commit it is running (WORK-TODO #17). Every call is an execFileSync argv array. A shallow clone, a missing .git or an absent git is `available: false` — never a count of zero
│   ├── critique-signals.js # The individual computed signals behind the jester's digest, one function per source (backlog, git claims, task outcomes, bulletins, orphaned output). Each returns `{ available, reason, ... }` and none collapses "I could not read it" into "there was nothing there". Split from lib/critique-digest.js at creation because the combined module broke the 300-line rule
│   ├── critique-digest.js # THE material the jester is given: not a transcript but a digest of computed facts, assembled from lib/critique-signals.js. buildDigest, formatDigestForPrompt (a fact sheet, explicitly labelled UNAVAILABLE where a sensor failed), formatCoverage (what was checked, so a short post is distinguishable from a broken job) and isThin (judged on WINDOWED signals only, so a standing backlog cannot make a quiet week look eventful). Reads and computes; posts nothing, writes nothing, calls no model
│   ├── bulletin-board.js # Inter-agent communication: postBulletin, getBulletins, markRead, cleanupOldBulletins, plus formatBulletinsForContext — THE stream every active agent sees, injected into each agent's prompt on every ASK. It carries the type, the poster, the Toronto-local time and EVERY scalar payload field (each value capped at 200 chars) via formatBulletinData; it does NOT carry the bulletin id, any link back to the work, anything past the newest 10, or anything past the 7-day retention. postBulletin REJECTS an unknown type by returning { success: false } rather than throwing, so a caller that ignores the result drops bulletins silently Facade since 2026-11-12 (WORK-TODO #10, B28): keeps isBulletinQuery and re-exports the two modules below; BULLETIN_FILE is read through the store, so init() here still moves it
│   ├── bulletin-board-store.js # The bulletin file: its path (init() override), BULLETIN_TYPES, and every read and write of bulletin.json (post, get, mark read, cleanup). Moved out 2026-11-12 (WORK-TODO #10, B28); re-exported by lib/bulletin-board.js
│   ├── bulletin-board-format.js # Rendering only: formatBulletinsForSlack, formatBulletinData, formatBulletinsForContext. Writes nothing. Moved out 2026-11-12 (WORK-TODO #10, B28); re-exported by lib/bulletin-board.js
│   ├── bulletin-watcher.js # Event-driven fan-out for the bulletin board: processBulletin finds agents whose agents.json `watches.bulletin_types` includes the posted type and posts an ASK notification to each one's channel, rate-limited to one trigger per agent per RATE_LIMIT_MS (5 min)
│   ├── close-reconcile.js # THE join of the backlog's two halves (WORK-TODO #69): reconcile() reads every `Closes #N` reachable from a ref (repo-history's claimsFrom) and the open items at that ref (backlog-report's parseBacklog), and reports a claim whose #N is still in WORK-TODO.md under the SAME title. A different title is a reused id (#67), reported, not flagged; no heading at the closing commit's parent is unverifiable, never purged. A shallow clone is `available: false`. Read-only; every git call is repo-history's argv-array runGit
│   ├── backlog-id-check.js # WORK-TODO #67's pre-push check: checkBacklogIds compares the ids a branch files since its merge base with main's WORK-TODO.md (a different title under the same number is a COLLISION) and with main's history (a number main used and purged is a REUSE). Same title on both sides is one item landed twice, not a collision. Shallow clone or a ref of an unexpected shape is `available: false`. Read-only; every git call is repo-history's argv-array runGit
│   ├── config.js         # Environment variable loading, validation, and defaults
│   ├── source-walk.js    # THE one walk of the source tree from disk: walkFiles(root, { skipDirs, ext }). Used by lib/file-size-gate.js measure() and, through tests/helpers/source-scan.js, by every enumerating guard. A directory that vanishes mid-walk (a parallel jest worker removing a temp dir) is skipped; a missing ROOT throws, because a guard enumerating nothing must not pass. Replaced eight copies of the same loop 2026-10-04 (WORK-TODO #36)
│   ├── file-size-gate.js # THE rule engine for the 300-line-per-file limit: measure() walks every .js file from disk, evaluate() is pure and applies the rule, check() runs both against lib/validate-exceptions.json. FOUR ways to fail — an undeclared file over the limit, an entry whose file is gone or is back under the limit, an entry with a blank reason, a path declared twice. Run by `npm run validate`, guarded by tests/file-size-gate.test.js
│   ├── validate-exceptions.json # The declared exceptions to the 300-line limit: one { path, reason } per file allowed to exceed it. The source of truth for lib/file-size-gate.js — a file over the limit that is not in here fails the gate, and an entry that no longer describes reality fails it too. The full record behind each entry (category, disposition, the seam a deferred split would cut on) is WORK-TODO #10
│   ├── heartbeat.js      # Per-task progress reactions on the source Slack message: createHeartbeat().start() adds :eyes: then cycles HEARTBEAT_EMOJIS every 30s; .stop(success) clears them and adds the terminal :white_check_mark:/:x: (null = none, the rate-limit case). Every Slack call is try/caught — a heartbeat failure can never fail a task
│   ├── git-identifiers.js # Boundary validation for Slack-controlled REPO:/BRANCH: values (isValidRepo, isValidBranch, assertValid*); *_PUNCTUATION + describeCharset() generate the rejection messages from the same character lists the patterns use
│   ├── llm-runner.js     # LLM execution abstraction with provider adapters (claude, gemini, ollama), fallback chain, startup validation. Facade since 2026-10-05 (WORK-TODO #10): every name it exported, each the same object as in the seven modules below
│   ├── llm-errors.js     # Rate-limit and bandwidth detection (isRateLimitError, the pattern lists), exit diagnostics (describeClaudeExit, signalFromExitCode), RateLimitError/BandwidthExhaustedError, and the fallback-reason tags. Re-exports lib/llm-http-failure.js
│   ├── llm-http-failure.js # WORK-TODO #79: THE classifier for a hosted model API's non-2xx answer (classifyHttpFailure: billing first, then rate_limit, auth, http_error), describeHttpFailure (a message naming the fix), isBillingError and BillingError (no isRateLimit flag). Used by the Gemini and Ollama adapters; the Claude adapter uses isBillingError. Pure
│   ├── llm-defaults.js   # The LLM configuration read from the environment (provider, binary, turns, timeout, fallback chains, Ollama settings) and normalizeThink
│   ├── llm-dispatch.js   # runLLM: one provider, one call, one recorded verdict. Its own module so lib/llm-fallback.js can call it without a require cycle through the facade
│   ├── llm-adapter-claude.js # The Claude CLI adapter: prompt on stdin (MAX_ARG_STRLEN), the deadline kill and the 80% warning (WARN_AT_FRACTION)
│   ├── llm-adapter-gemini.js # The Gemini adapter and its startup check, plus the OpenAI placeholder adapter
│   ├── llm-adapter-ollama.js # The Ollama adapter (native /api/chat), its startup check and the reporting-only availability flag
│   ├── llm-fallback.js   # resolveFallbackChain, providerAvailability and runWithFallback, the chain both LLM entry points in bridge-agent.js call
│   ├── memory-tiers.js   # Tiered memory system: TTL expiry, auto-promote, cleanup, archive. Facade since 2026-10-05 (WORK-TODO #10) over the three modules below
│   ├── memory-tiers-store.js # Tier file names, TTL constants, the entry shape, per-agent paths, tolerant load/save, isExpired/shouldDecay
│   ├── memory-tiers-entries.js # Per-tier reads and writes for one agent: working, short-term (re-add counting), promotion, permanent context, getRelevantMemory, touchEntry
│   ├── memory-tiers-maintenance.js # cleanupMemory (expire and archive), autoPromote, startupCleanup across agents, migrateToTiers from the legacy layout
│   ├── owner-tasks.js    # Owner task PRESENTATION and command recognition: formatPendingTasks, isOwnerTasksQuery, extractActionRequired (ACTION REQUIRED detection). Also the facade that re-exports lib/owner-tasks-store.js, so `require('./lib/owner-tasks')` still answers for the whole surface
│   ├── owner-tasks-store.js # The activation-checklist STORE: sole reader/writer of agents/activation-checklists.json plus the CRUD and readiness maths (loadChecklists, saveChecklists, getPendingTasks, completeTask, completeChecklistItem, getAgentReadiness, getAllAgentReadiness, addTask). Extracted from owner-tasks.js 2026-09-15 (WORK-TODO #10); the dependency runs one way, store <- view, so there is no cycle. Re-exported by lib/owner-tasks.js, so callers are unchanged
│   ├── notify-owner.js   # Owner notification layer, the single path for owner-facing messages: init() injects the Slack client/owner id/ops channel; notifyOps posts an operational failure to #sqtools-ops (redacted) so a lib module never needs a fourth postToOps; notifyOwner routes by PRIORITY (CRITICAL -> the secretary agent's channel when active, else a direct DM; HIGH -> recorded in lib/high-notices.js for the digest lib/high-digest.js posts, or posted to ops at once when it cannot be recorded (WORK-TODO #37); LOW -> logged only) plus taskFailed/taskCompleted/actionRequired/rateLimitHit/rateLimitCleared. Given `options.result` (lib/task-result.js), taskCompleted/taskFailed post the task result card instead of the old text (WORK-TODO #6). Redacts via lib/redact-secrets.js before anything leaves. Since 2026-11-25 (WORK-TODO #10, B38) the hub that re-exports the four lib/notify-owner-*.js modules below, every old export the same object
│   ├── notify-owner-core.js # The routing half of notify-owner (WORK-TODO #10, B38, 2026-11-25): the injected Slack client and ids (init, getContext), PRIORITY, notifyChannel, notifyOps, notifyOwner and getSecretaryStatus. The only holder of the state, so one init() reaches every notice module. Re-exported by lib/notify-owner.js
│   ├── notify-owner-tasks.js # Task result notices (B38): taskFailed, taskCompleted, postResultCard (the result card with its text fallback) and truncateMiddle, the one copy of the 3500-character middle cut. Re-exported by lib/notify-owner.js
│   ├── notify-owner-actions.js # ACTION REQUIRED (B38): actionRequired (checklist entry plus a HIGH notice) and processActionRequired (found in task output). Re-exported by lib/notify-owner.js
│   ├── notify-owner-rate-limit.js # Model rate-limit notices (B38): rateLimitHit, rateLimitCleared. Re-exported by lib/notify-owner.js
│   ├── dispatch-command.js # THE COMMAND half of /dispatch: handleSlashCommand acknowledges within Slack's three-second window and THEN opens the modal from the trigger_id; handleViewSubmission composes the submission and POSTS it to the channel /dispatch was opened in when the poll loop watches it (so the task runs as that channel's agent), REFUSES it in the form anywhere else — never redirected to the bridge channel (WORK-TODO #46) — and then calls onDispatched, which bridge-agent.js uses to poll immediately (#4). poll() picks it up like any other message (one intake path, one dedup owner) — it never calls the task path. Authorisation is this module's own gate via lib/config.js isUserAuthorized, because a bot-posted message bypasses the poll loop's allowlist by design. Neither handler ever rejects
│   ├── dispatch-delivery.js # Where and how a /dispatch submission is delivered: resolveDispatchTarget (the invoking channel when it is in the poll set, otherwise a refusal with the reason — WORK-TODO #46) and raceWithTimeout (the post bounded inside Slack's ack window). Split from dispatch-command.js 2026-10-04 for the 300-line rule; re-exported by it
│   ├── dispatch-modal.js   # THE FORM half of /dispatch: buildModalView builds the five separate inputs FROM lib/dispatch-message.js's FIELD_KEYS (so form and generator cannot gain a field independently), extractSubmission reads them back out of a view_submission (Slack sends a blank optional input as null), and toSlackErrors keys a rejection by block_id so it lands on the offending input
│   ├── dispatch-message.js # THE GENERATOR half of the /dispatch slash-command form: validateDispatchFields rejects (never sanitises) the five modal inputs — REPO:/BRANCH: through lib/git-identifiers.js, TURNS: against the parser's own MIN_TURNS/TURNS_CEILING, and an instructions body carrying a line that starts with a task field label — buildDispatchMessage emits UPPERCASE line-anchored labels with INSTRUCTIONS: last, and assertRoundTrip parses the result back and THROWS on any mismatch before it can be posted. The round trip is pinned in tests/integration.test.js beside the three other generators
│   ├── task-history.js   # The `history [n]` verb (WORK-TODO #9): the last n finished tasks, newest first, with when (Toronto time) and how each ended, read from memory/history.json via memory-manager getTaskHistory. A non-number is refused with usage; an unreadable memory is a failure, never an empty history
│   ├── channel-reconcile.js # The `channels` verb (WORK-TODO #52): public channels the bot is in vs channels an agent or a *_CHANNEL_ID declares, both directions. One paginated conversations.list; creates, joins and writes nothing. Private channels need groups:read, not held, and the report says so
│   ├── claude-auth-watch.js # WORK-TODO #77: one one-turn Claude call 45 s after boot and every CLAUDE_AUTH_CHECK_INTERVAL_MS (daily), posting to #sqtools-ops when the CLI cannot run — "not logged in" named as such, with the fix — on every failing check, and once on recovery. Names the credential source (CLAUDE_CODE_OAUTH_TOKEN set or not), never its value. Report-only; spawn with an argv array, prompt on stdin
│   ├── main-watch.js     # WORK-TODO #66: `git ls-remote origin refs/heads/main` (async, argv) on MAIN_WATCH_INTERVAL_MS, compared with the boot commit from lib/repo-history.js; posts to #sqtools-ops ONCE per new main sha when they differ, and says "differs", never "behind" (ls-remote gives no history). An unreadable remote is reported once per process. Report-only
│   ├── command-router.js # THE verb -> handler table for built-in commands. A command is a VERB with known parameters; an agent is addressed by its channel, never by a command name (WORK-TODO #45). It is NOT a second registry: a verb whose kind is `scheduled` carries a task NAME from lib/agent-task-catalogue.js and delegates to getDeterministicTask(name).run(), because a cron job and an on-demand command are the same operation triggered differently. Handlers never post — they return { ok, text } and the caller posts. Registered today: help (renders the table itself), status (per-agent provider/model/adapter with provenance), agents (the surface table), holidays, history (#9), channels (#52), available/activate/deactivate/create, check-inbox, critique, remember/forget/memory (#95, remember and forget run in any bot channel). isBareCommand() recognises a verb typed on its own, which bridge-agent.js REFUSES in an agent channel with a pointer to #claude-bridge rather than letting a model answer it (#64, the safe half). `weather` is NOT registered: fetchWeather moved to lib/integrations/weather.js on 2026-10-05, so a verb is buildable but is not yet a command
│   ├── command-renderers.js # The read-only report handlers behind the table (status, agents, holidays, channels) and renderHelp, the pure renderer `help` calls with the table. Split from command-router.js 2026-10-05 (WORK-TODO #10); the table itself stays in the router
│   ├── code-review-pipeline.js  # 3-phase task pipeline: reviewTask (Phase 1), buildPrompt (Phase 2), validateOutput (Phase 3). Facade since 2026-11-25 (WORK-TODO #10, B37), one part per phase below, every old export the same object
│   ├── pipeline-command.js # runCommand: the pipeline's one way to run a command in a clone (spawnSync, argv array). Shared by Phase 1 and Phase 3 (B37)
│   ├── review-context.js # Phase 1: reviewTask as a hub over its reads (readOptional for CLAUDE.md/COMMANDMENTS.md/package.json, the JS file list, the git log, a sample test, findRelevantFiles by keyword) and createExecutionPlan, whose default test command is Phase 3's DEFAULT_TEST_SCRIPT (B37)
│   ├── review-prompt.js  # Phase 2: buildPrompt, the executor's prompt in its fixed section order. Pure (B37)
│   ├── review-validate.js # Phase 3: validateOutput as a hub over runTestGate (the test command, classified by lib/test-verdict.js), changedFilesOf and checkChangedFile (the per-file rules as structured findings); DEFAULT_TEST_SCRIPT (B37)
│   ├── channel-map-rebuild.js # THE reproduction path for the workspace channel mapping (WORK-TODO #55): reconstructFromHistory() recovers the ids from agents/agents.json as it stood when the markdown migration deleted it, joining on the AGENT ID so a name correction cannot orphan one; resolveDeclaredChannels() asks Slack what the declared names mean HERE, via the same resolveAgentChannel() the boot path calls. A value already resolved against the live workspace always beats a reconstructed one. Creates no channel, writes no tracked file
│   ├── clone-lifecycle.js # Git/clone lifecycle (seam A): cloneRepo, cleanupDir, detectUndeliveredWork, assertValidTargetDir. Every git call is an execFileSync argv array — no function here builds a shell command string Since 2026-11-12 (WORK-TODO #10, B28) keeps cloneRepo and cleanupDir and re-exports the two modules below
│   ├── clone-target.js   # assertValidTargetDir, the clone-directory boundary check both cloneRepo and detectUndeliveredWork apply. Moved out 2026-11-12 (WORK-TODO #10, B28); re-exported by lib/clone-lifecycle.js
│   ├── clone-delivery.js # detectUndeliveredWork (is a clone's work on the remote, via git ls-remote) and SHA_PATTERN. execFileSync argv arrays. Moved out 2026-11-12 (WORK-TODO #10, B28); re-exported by lib/clone-lifecycle.js; tests/undelivered-work.test.js lifts its source from here
│   ├── preserved-clone-alert.js # The text of the #sqtools-ops alert posted when a scratch clone is kept for undelivered work: formatPreservedCloneAlert says the path is INSIDE the jt-agent container, gives the `docker exec` that reaches it, and says a `--force-recreate` deletes it unless WORK_DIR is on a mount (WORK-TODO #25). Pure: builds a string, posts nothing
│   ├── python-test-command.js # WORK-TODO #68, Phase-3 half (2026-11-12): pythonTestCommand says what Phase 3 runs for a python clone: `.venv/bin/python -m pytest -p no:cacheprovider` with PYTHONDONTWRITEBYTECODE=1 (argv, and no cache or bytecode left to make a delivered clone look undelivered); null for any other ecosystem, so node repos are unchanged. Run and classified by validateOutput
│   ├── task-result.js    # WORK-TODO #6 (2026-11-12): THE task result record. buildTaskResult (outcome completed/failed/interrupted/max-turns, repo, work from lib/task-work.js, the Phase-3 verdict from lib/test-verdict.js, engine, elapsed, output or error), resultFacts (the one fact list), renderText/renderBlocks (the text fallback and the Block Kit card, both from resultFacts), withDelivery and formatResultLogLine (the `[task-result]` log line with the delivery verdict). Pure
│   ├── python-venv.js    # WORK-TODO #68's venv half: createVenv runs `python3 -m venv .venv` in a python clone (PEP 668 refuses a system-wide pip install) after adding `/.venv/` to the clone's .git/info/exclude, so the clone never reads as holding uncommitted work. A venv that cannot be created is reported for INSTALLER_ABSENT (the image's failure), a timeout for TIMED_OUT
│   ├── backup-watch.js   # WORK-TODO #42 (c): reads BACKUP_STATUS_FILE hourly (written on the HOST by scripts/backup-status.sh) and posts to #sqtools-ops when a backup directory is missing, empty or older than BACKUP_MAX_AGE_HOURS, or when the status file itself is stale (the host cron stopped). Posts when the problem set changes, daily while it persists, once on recovery. Sees file names and ages only, never the dumps
│   ├── dependency-install.js # Installs a scratch clone's OWN dependencies BEFORE the LLM runs, so Phase-3's test gate is real instead of vacuous (WORK-TODO #61): detectEcosystem (node -> npm ci/npm install, both --ignore-scripts, python -> python3 -m pip) and installDependencies, which returns one of three failure outcomes NEVER collapsed into one — INSTALL_FAILED / INSTALLER_ABSENT / TIMED_OUT are all HARNESS failures the caller stops the dispatch on, distinct from a CODE failure (tests ran and failed) and a pass. A repo with no recognised manifest installs nothing and proceeds. No shell: spawnSync with an argv array. Bounded by INSTALL_TIMEOUT_MS
│   ├── conversation-builtins.js # WORK-TODO #10, B35 (2026-11-25): the phrase-matched ASK: built-ins (status, owner tasks, create channel, staff tasks, bulletins, team standup, approval queue list/approve/reject/show), one spoke each, and answerBuiltin, the hub processConversation calls before any model. Same order and channel rule as before (status, owner tasks and create channel only in #claude-bridge); every reply through one ctx.reply
│   ├── process-task.js   # WORK-TODO #10 (2026-12-06): createProcessTask, the TASK: HUB moved unchanged out of bridge-agent.js: check, prepare the workspace, build the prompt, run, deliver, clean up, one lib/task-*.js spoke per step. Built once by the root with the bridge agent, the bridge channel, the lock file and taskDeps
│   ├── conversation.js   # WORK-TODO #10 (2026-12-06): createProcessConversation, the ASK: HUB moved out of bridge-agent.js: a bridge verb (conversation-commands), else a phrase-matched built-in (conversation-builtins), else the channel's agent with its model (conversation-answer); a failure is posted to #sqtools-ops (2026-03-30)
│   ├── conversation-commands.js # WORK-TODO #10 (2026-12-06): answerCommand, the verb step: in #claude-bridge the command table with slackClient and onActivationChanged; in an agent channel a read-only verb runs with that channel's agent and any other verb is refused (#64). Never calls a model
│   ├── conversation-answer.js # WORK-TODO #10 (2026-12-06): answerWithModel, the model step: the enriched prompt, runWithFallback as the answering agent with its provider, model and tool record, in an empty temp cwd of its own removed in finally (#82), the reply truncated in its thread
│   ├── poll-loop.js      # WORK-TODO #10 (2026-12-06): createPollLoop: poll() runs ONE sweep at a time (a second call while one is in flight does nothing), pollNow(reason) never rejects, inFlight() is self-deploy's busy signal
│   ├── poll-sweep.js     # WORK-TODO #10 (2026-12-06): createPollSweep, one pass over every polled channel, oldest message first: allowlist, a bot TASK: only when the bridge posted it (#81), TASK: to the intake, ASK: and natural messages to processConversation behind the drain (#71, #49), the skip log, per-channel cursors, and the rate-limit retry
│   ├── poll-task-intake.js # WORK-TODO #10 (2026-12-06): createTaskIntake: a TASK: is refused while an update is pending, else enqueued, marked processed BEFORE it runs (#23) and run through runTracked, which records the running task for graceful shutdown (createRunState)
│   ├── bot-task-check.js # WORK-TODO #10 (2026-12-06): createBotTaskCheck -> isBridgePostedTask, the poll loop's use of lib/bot-task-ledger.js: a bot-authored TASK: runs only when the ledger recorded it; a relayed one is marked processed and reported once (#81)
│   ├── skip-reason.js    # WORK-TODO #10 (2026-12-06): describeSkipReason, why the poll loop left a message alone, for the skip log line. Pure
│   ├── dispatch-drain.js # WORK-TODO #10 (2026-12-06): createDispatchDrain, DRAIN-ONE at the poll loop: drainStateForDispatch (degrades OPEN, sweeps an orphaned marker), refuseTaskForPendingUpdate and refuseAskForPendingUpdate (posted in the thread, marked processed, escalated when the post fails)
│   ├── rate-limit-pause.js # WORK-TODO #10 (2026-12-06): createRateLimitPause, the task path's in-memory pause (doubling, capped at 4 h) and the failed task handed back once. Wired 2026-12-06 (owner): isUsageLimitFailure picks a task's Claude usage or rate-limit failure (never billing), lib/process-task.js starts the pause after the failure is delivered, and the poll sweep starts nothing until it ends, then re-runs the stopped task through the intake. Guard: tests/rate-limit-pause-wiring.test.js
│   ├── status-response.js # WORK-TODO #10 (2026-12-06): formatStatusResponse, the `what's queued` reply: the pause, the running task, the queued ones, and the last 5 finished with their work (#39) and merge state. Pure
│   ├── text-truncate.js  # WORK-TODO #10 (2026-12-06): truncate(text, max=3500), the reply cut ASK: answers use (head and tail, marker between). Not lib/notify-owner-tasks.js truncateMiddle, whose marker and arithmetic differ; listed in docs/CANONICAL-HELPERS.md
│   ├── channel-startup.js # WORK-TODO #10 (2026-12-06): buildChannelsToPoll (delegates to activeChannels), reRegisterAgents (the onActivationChanged hook: poll set and scheduler re-derived) and activateDeclaredChannels (resolve, then poll, schedule and join, at boot)
│   ├── startup-recovery.js # WORK-TODO #10 (2026-12-06): what boot repairs: tiered-memory cleanup and promotion, the task queue (a `running` row is interrupted and posted), an orphaned task lock (released and posted), stale working memory
│   ├── background-watches.js # WORK-TODO #10 (2026-12-06): startBackgroundWatches (main-watch, the HIGH digest, backups, the Claude CLI check, each from its env interval) over startPeriodic, the one copy of "first tick after a delay, then every interval, both timers unref'd, a rejection logged"
│   ├── socket-routing.js # WORK-TODO #10 (2026-12-06): buildSocketHandlers, what each Socket Mode envelope reaches: /dispatch, then a press routed social buttons first, then SqTools alert buttons, then the /dispatch submission (posted through the bot-task ledger), and a message event as a poll wake-up. Every handler gets the same isUserAuthorized
│   ├── graceful-shutdown.js # WORK-TODO #10 (2026-12-06): createGracefulShutdown: SIGTERM/SIGINT stop the scheduler, close Socket Mode (bounded at 5 s), post to ops, wait up to 60 s for the running task, exit 0
│   ├── task-split.js     # WORK-TODO #94 (2026-12-06): the task hub's step after the start check: a TASK: a PERSON typed whose instructions analyzeComplexity scores complex is decomposed (one turn, no tools, its own temp cwd) and two or more subtasks are queued in the APPROVAL QUEUE (source `decomposer`, same channel and agent, each parsed before queueing), listed in the task's thread; the parent ends completed with that post as its delivery. When the subtasks touch a repo, each delivers on its own branch `split/<parent ts>/<n>` and a LAST subtask, the integration coordinator (owner, 2026-12-06), runs after them, merges exactly the queued branches into `split/<parent ts>/final`, runs the suite and pushes it for the owner to merge (never to main). A bot-posted task (an approved subtask) is never split again; a failed, atomic or one-part split returns null and the task runs whole. At most 25 queued
│   ├── task-thread.js    # WORK-TODO #16 (2026-12-08): ONE THREAD PER TASK in #sqtools-ops. openTaskThread posts one parent line (task, agent, repo, source); every post the task makes after it (max-turns retry, deadline warning, run-watch alerts, the result card, Phase-3 detail, a preserved-clone alert) is a reply in that thread, and finish(outcome) edits the parent to say how it ended. A parent that cannot be posted sends every reply top-level, as before. Never throws
│   ├── task-question.js  # WORK-TODO #5 (2026-12-08): a running task asks the owner in its thread. For a task with a thread whose agent has the full tool set (the code agents), watchQuestions adds a prompt section naming scripts/ask-owner.js and a question file under $WORK_DIR/questions/, posts each question in the thread with an @-mention of the owner (the one notification it adds), reads the thread's replies (conversations.replies) for the first allowlisted person's answer and writes it back for the helper; no answer in time is said in the thread. At most MAX_QUESTIONS (3) per task; files removed when the run ends. Started and stopped by lib/task-llm-run.js. Never throws
│   ├── task-state-gate.js # WORK-TODO #10, B36 (2026-11-25): the MIDDLEWARE every TASK: passes through, moved out of bridge-agent.js processTask: beginTask (start check, lock, `running` row; a refusal is returned for the hub to throw), endTask (THE one terminal queue write, complete/fail/interrupt, with its delivery verdict; a failed write posts the #72 divergence) and releaseTaskLock (only a lock this task wrote)
│   ├── task-memory-record.js # WORK-TODO #10, B36: the task's global history entry (start, interrupted, completed with retry turns, failed) and the executing agent's working-memory clear. Every call logged, never thrown
│   ├── task-workspace.js # WORK-TODO #10, B36: where a task runs, made and removed in one module: prepareWorkspace (an empty temp dir for a no-repo task, #82; else the scratch clone, its HEAD and its dependency install, a HARNESS failure stopping the dispatch, #61), readTaskWork/recordTaskWork (#39) and cleanupWorkspace (an undelivered clone is kept and reported, #25; a delivered one and the temp dir are removed)
│   ├── task-prompt.js    # WORK-TODO #10, B36: a TASK:'s prompt as the executing agent (#38): the code-review pipeline's enriched prompt with its skill, production warning, memory and bulletins (or the basic prompt when the pipeline throws), or for a no-repo task the persona, the agent's own data context and the task history. Sets the repo's own test script for Phase 3
│   ├── task-llm-run.js   # WORK-TODO #10, B36: a TASK:'s model run through runWithFallback with the executing agent's provider, model, metrics id and tool record, the 80% deadline warning and run-watch alerts, and ONE max-turns retry at double the turns (capped at TURNS_CEILING). Since 2026-12-06 (WORK-TODO #90) a deadline rejection becomes the interrupted result (deadlineInterruption), named as a deadline stop
│   ├── task-outcome.js   # WORK-TODO #10, B36: how a TASK: ends, each delivering FIRST and then writing its terminal row through endTask with that post's verdict: deliverInterrupted, deliverCompleted (Phase 3, then one result card), deliverFailure (redacted), reportAlreadyDone
│   ├── task-followups.js # WORK-TODO #10, B36: after a completed task's card and row: the rate-limit reset, the Phase-3 detail a card does not hold, the task_completed bulletin as the executing agent, ACTION REQUIRED into the OWNER's inbox (deliberately the bridge's), and the history entry. Never fails the task
│   ├── bot-task-ledger.js # WORK-TODO #81 (2026-11-25): which bot-authored TASK messages the bridge itself posted. postBridgeTask posts a task message and records its channel and ts in $WORK_DIR/bot-task-posts.json (14 days, no text); the poll loop runs a bot-authored TASK only when lookup finds it, after settle() waits for posts still being recorded. Used by the scheduler, approve, /dispatch and the security follow-up. An unreadable ledger fails closed and is reported
│   ├── bridge-state.js    # State persistence (seam B): sole owner of .bridge-agent-state.json (per-channel poll cursors) and processed-tasks.json (task dedup); init, get/setLastChecked, isTaskProcessed, markTaskProcessed, cleanupProcessedTasks. Facade since 2026-10-05 (WORK-TODO #10): init() forwards to both modules below
│   ├── bridge-state-poll.js # Poll cursors (.bridge-agent-state.json, with the legacy single-channel migration) and the task-dedup set (processed-tasks.json)
│   ├── bridge-state-workspace.js # The workspace-resolved state: channel-map.json and agent-activation.json, read on demand, with one shared JSON codec
│   ├── slack-client.js   # Slack client wrapper: channel management (createChannel, ensureChannel, joinAgentChannels, loadChannelMap). Its client comes from lib/slack-web.js. Since 2026-11-25 (WORK-TODO #10, B34) createSlackClient only binds the three modules below to its client
│   ├── slack-channel-names.js # Slack's channel-name rules: normalizeChannelName, validateChannelName, CHANNEL_NAME_MAX_LENGTH, CHANNEL_NAME_PATTERN. Pure. Moved out of createSlackClient 2026-11-25 (B34)
│   ├── slack-channel-ops.js # The single-call channel operations, client first: createChannel, inviteBotToChannel, setChannelTopic, findChannelByName. Moved out of createSlackClient 2026-11-25 (B34)
│   ├── slack-channel-ensure.js # The composed ones, client first: ensureChannel (channel-map cache, then find, then create) and joinAgentChannels (the startup join). Moved out of createSlackClient 2026-11-25 (B34)
│   ├── slack-web.js      # THE one place a Slack Web API client is constructed (createWebClient) and THE post helpers (postText, postBlocks for a Block Kit message with its text fallback, sendDM). The client REDACTS: its chat.postMessage/postEphemeral/update/scheduleMessage run text, blocks and attachments through lib/redact-secrets.js before the request, so every post site in the repo is scrubbed, including ones not yet written. Its logger drops Slack's `already_in_channel` warning and passes every other warning through (WORK-TODO #21). postText/postBlocks/sendDM never throw and return whether the message landed; a caller whose job IS the message checks it. Replaced six divergent postToOps/sendDM copies 2026-10-04 (WORK-TODO #30)
│   ├── slack-socket.js   # ADDITIVE Slack Socket Mode connection: commands, and `message` events as a poll wake-up only (WORK-TODO #4, 2026-11-08). startSocketMode() opens one WebSocket for slash commands and NEVER throws: no SLACK_APP_TOKEN, a malformed token, a missing dependency or a rejected handshake each resolve to `{ started: false, reason }` and are reported to #sqtools-ops. The dependency is required lazily so it cannot break bridge-agent's load. Reconnection is the library's; an outage lasting SOCKET_MODE_DOWN_ALERT_MS reaches a human and re-posts until it recovers. Registers NO command — the seam is `onSlashCommand`
│   ├── poll-wake.js      # WORK-TODO #4: messageSignalHandler (the socket's `message` handler: acks, passes on the channel id ONLY) and createPollWake, which turns an event in a polled channel into one coalesced pollNow ~1.5 s later. A wake-up, never intake: the poll reads the message. Never throws
│   ├── staff-tasks.js    # Staff task management: daily tasks, assignments, escalations to #store-tasks. Facade since 2026-10-05 (WORK-TODO #10) over the four modules below
│   ├── staff-tasks-store.js # staff.json, the daily template, the state file (init() override for tests), and the read-only queries over today (getDailyTasks, getOverdueTasks, getCriticalOverdueTasks)
│   ├── staff-tasks-time.js # Store hours and HH:MM arithmetic: parseTimeToMinutes, getCurrentTimeMinutes, isStoreHours, normalizeTimeString
│   ├── staff-tasks-slack.js # Posting, completing and escalating tasks in #store-tasks, and posting the daily template
│   ├── staff-tasks-commands.js # The ASK: side: assign/list recognisers and parsing, plus the today, overdue and digest renderings
│   ├── review-findings.js # Structured findings for the Phase-3 verdict: a closed RULES catalogue of stable rule identifiers with severities, makeFinding (ruleId + file + line, prose GENERATED from those fields), buildVerdict, sameFinding/findRecurrence (comparison is by ruleId only — a fix that moves the same defect to another file has not converged), nextAction (the D5 generation cap and the D6 recurrence stop) and describeSpawnedTask (the lineage a spawned fix task must carry). Nothing spawns tasks; this is the contract, made executable
│   ├── test-verdict.js   # THE honest classifier for a test-command run: classifyTestRun distinguishes passed / failed / runner_absent / no_assertions / timed_out / not_run, and a pass requires exit 0 AND a positive parsed assertion count. A fully skipped suite, a command that exits 0 printing nothing, and `jest: not found` are each a failed gate, never a pass. Reads jest, mocha, node --test and (since 2026-11-12, #68) pytest summaries; `No module named pytest` is runner_absent. Since 2026-11-25 (#84) an absence word in the output (`ENOENT`, `not found`) counts only when no test count was parsed: a run that printed its count started, and the count decides. Every test invocation in the repo routes through it (tests/test-gate-honesty.test.js)
│   ├── untrusted-text.js # WORK-TODO #87: text a stranger typed, made safe for one sink each: escapeSlackText (& < >, so `<!channel>` and `<url|text>` are literal), quoteForSlack (escape, then `> ` on every line so a value cannot leave its quote) and logSafe (JSON string form, capped, so a newline cannot forge a log line). Used by the storefront
│   ├── redact-secrets.js # Secret scrubber for any string bound for Slack or the logs: redact() applies value-driven scrubbing (the live value of every env var whose NAME matches SENSITIVE_NAME, so a token is caught whatever its shape) then pattern-driven scrubbing (Slack/Anthropic/Google/GitHub tokens, PEM private keys, OAuth refresh tokens, bearer headers). Exists because spawned-LLM stderr was surfaced verbatim to #sqtools-ops
│   ├── security-followup.js # Security finding → auto-task pipeline: parses findings, creates TASK messages. Since 2026-10-05 (WORK-TODO #10) keeps processSecurityBulletin and its handler and re-exports the two modules below
│   ├── security-review-git.js # The nightly review's git half: cloneRepo (--depth 100, so the 24-hour window has history; clone-lifecycle's depth-1 push clone cannot serve it), getRecentCommits (last 24 h, no merges), getDiff (with the initial-commit `git show` fallback), getCommitLog, execCommand. Since 2026-12-07 also getHead, isAncestorOfHead, getCommitsSince, getDiffSince and getCommitLogSince, each refusing a value not shaped like a full sha before git sees it. spawn with argv arrays; the repo is validated before git runs. Moved out of security-review.js 2026-10-05
│   ├── security-findings.js # Severity scale, parseFindings, grouping by file, the code agent for a repo, the remediation TASK message, actionable filtering, the summary line
│   ├── security-followup-dedup.js # In-process 24-hour memory of queued (repo, file, severity) tasks so the same one is not queued twice; forgotten on restart
│   ├── approval-queue.js # Manual approval queue for auto-generated tasks: queueTask, approveTask, rejectTask. Facade since 2026-10-05 (WORK-TODO #10) over the three modules below; init() still returns it for chaining
│   ├── approval-queue-store.js # The queue file (path overridable by init for tests), load/save, ids, queueTask, lookups, requiresApproval
│   ├── approval-queue-decisions.js # approve/reject one or all, and the expiry sweep (cleanup)
│   ├── approval-queue-view.js # Slack rendering of the queue: getStats, formatPendingTasks, formatTaskDetails, getTaskAge. Writes nothing
│   ├── task-decomposer.js # Automated task decomposition: analyzeComplexity, decomposeTask, findAgentForTask, subtask management. Since 2026-11-25 (WORK-TODO #10, B37) keeps decomposeTask as the hub and re-exports the five parts below. Called by lib/task-split.js since 2026-12-06 (#94); takes `cwd` for its model run
│   ├── task-complexity.js # The decomposition heuristic: analyzeComplexity, MULTI_TASK_INDICATORS, DEFAULT_COMPLEXITY_THRESHOLD. Pure (B37)
│   ├── subtask-routing.js # detectTaskType and findAgentForTask (repository first, then task type), over the active agents (B37)
│   ├── subtask-graph.js  # SUBTASK_STATUS, createSubtask, getReadySubtasks (blocked and skipped by dependency), allSubtasksComplete (B37)
│   ├── subtask-format.js # generateSummary and formatSubtaskAsMessage (a TASK: message the parser reads back). Pure (B37)
│   ├── decomposition-prompt.js # The model prompt for a JSON decomposition and parseDecompositionResponse (B37)
│   ├── task-lock.js      # Sole owner of $WORK_DIR/.task-running: acquire/release plus the staleness rule that stops an orphaned lock freezing self-update
│   ├── task-state-divergence.js # The #sqtools-ops text for when the bridge's answers to "is a task running?" diverge (WORK-TODO #72): a task running without its lock, a queue entry not marked running, or a terminal queue write that failed. Each says what the divergence does to the poll loop and the self-update gate. Pure: builds a string, posts nothing; lib/task-state-gate.js posts it at each of its three write-failure sites (lock, markRunning, the one terminal write)
│   ├── update-drain.js   # Sole owner of $WORK_DIR/.update-pending, the DRAIN-ONE marker: once an update is known, bridge-agent.js REFUSES new dispatches, so the update waits for ONE task instead of for however long work keeps arriving. markPending/inspect/clear/clearIfStale/describeRefusal. THERE IS NO CEILING — a pending update may wait indefinitely, is never forced, and never kills a task; the staleness rule is a HEARTBEAT on `lastSeenAt` (a marker no updater is refreshing is an orphan, and honouring it would leave the bridge silently accepting no work at all), never a deadline on `since`, which grows without limit. Errs toward pending, like the task lock errs toward held. Decides and describes; does no I/O beyond the marker, no Slack call, no git call. Since 2026-11-25 (WORK-TODO #10, B38) the hub: keeps this reasoning and clearIfStale, and re-exports the two modules below
│   ├── update-drain-marker.js # The DRAIN-ONE marker file (WORK-TODO #10, B38, 2026-11-25): its path, the heartbeat staleness setting, markPending, clear, inspect. Re-exported by lib/update-drain.js
│   ├── update-drain-messages.js # DRAIN-ONE's words (B38): describeRefusal, the two orphaned-marker verdicts, short. Pure. Re-exported by lib/update-drain.js
│   ├── task-parser.js    # Task message parsing and message type detection. Facade since 2026-11-25 (WORK-TODO #10, B37) over the five parts below, every old export the same object
│   ├── task-message.js   # Reading a TASK message: FIELD_LABELS, parseTask (the hub: find each uppercase line-anchored label, apply its field rule, refuse unclaimed body text) and findUnclaimedLines. Pure (B37)
│   ├── task-fields.js    # Each single-line field's value rule: normalizeRepo, parseRepoField/parseBranchField/parseTurnsField/parseSkillField returning a value, a refusal or nothing; SKILL_PATTERN, SKILL_PUNCTUATION. Pure (B37)
│   ├── task-turns.js     # THE turn budgets: DEFAULT_TURNS, MIN_TURNS, TURNS_CEILING, the conversation default and ceiling, conversationTurns (B37)
│   ├── message-kind.js   # What kind of Slack message this is: isTaskMessage, isConversationMessage, isNaturalConversationMessage, alreadyProcessed, EMOJI_DONE/EMOJI_FAILED (B37)
│   ├── ask-commands.js   # The phrase-matched ASK: built-in recognisers and parsers (status query, create channel, approval list/approve/reject/show task); the handlers are lib/conversation-builtins.js (B37)
│   ├── task-queue.js     # Persistent task queue: coordinates tasks between bridge-agent and auto-update. markRunning() is the live `running` transition; dequeue() has no production caller. recordWork() writes a row's `work` field only (#39) Since 2026-11-12 (WORK-TODO #10, B28) holds the writers of the state machine only; the three modules below are its other parts, every old export the same object
│   ├── task-queue-status.js # STATUS, the queue's status vocabulary. Moved out 2026-11-12 (WORK-TODO #10, B28); re-exported by lib/task-queue.js
│   ├── task-queue-delivery.js # The delivery-verdict helpers: normalizeDelivery (never null), deliveryRecorded, DELIVERY_NOT_RECORDED. Moved out 2026-11-12 (WORK-TODO #10, B28); re-exported by lib/task-queue.js
│   ├── task-queue-view.js # The readers (getRunning, getPending, getActiveCount, isEmpty, getStatus, getRecentCompleted, formatStatus), installed on TaskQueue.prototype by installReaders. Writes nothing. Moved out 2026-11-12 (WORK-TODO #10, B28); re-exported by lib/task-queue.js
│   ├── task-work.js      # WORK-TODO #39, recording half: headSha (HEAD as cloned), describeWork (branch, head, commits added, files those commits changed, which remote refs/heads/* carry the head, asked via git ls-remote, never the single-branch clone) and formatWork for the status reply. Never throws; an unreachable remote is "not checked", never "not on the remote". Says nothing about merge state
│   ├── merge-state.js    # WORK-TODO #39, merge half: resolveMergeStates fetches each target repo's `main` into a bare cache under $WORK_DIR/merge-check/ (anonymous https, incremental) and asks `git merge-base --is-ancestor` whether each recent task's recorded head reached it: merged / not on main yet / unknown with the reason (a failed fetch is never "not merged"). A squash or rebase merge reads as not on main. formatMergeState renders it on the `what's queued` reply. execFile argv arrays; never rejects
│   ├── update-verifier.js # Pre-restart gate for auto-update: node --check on entry points, restart plan (guard c)
│   ├── update-config.js  # WORK-TODO #10 Wave 4: the self-update configuration read from the environment once (LOCAL_REPO_DIR defaulting to the checkout, CHECK_INTERVAL_MS, STATE_FILE, WORK_DIR and the lock/queue/marker paths, DEFER_ALERT_AFTER_MS, RESTART_EXIT_CODE). Moved out of auto-update.js 2026-11-11
│   ├── update-git.js     # The self-update git and npm porcelain in the deploy tree: runGit (`-c safe.directory` per call), heads, fetch, the ff-only move to the gated sha, reset, npm install. spawnSync argv arrays. Moved unchanged out of auto-update.js 2026-11-11
│   ├── update-state.js   # auto-update's state file: loadState/saveState over STATE_KEYS, THE one list of keys (since 2026-11-11 it includes gatedCommit, which loadState used to drop, so a green commit held back by a running task was re-gated every cycle). Guard: tests/update-state.test.js
│   ├── update-deferral.js # Whether a self-update stands aside for work in flight (checkTaskQueue, evaluateTaskDeferral: the lock and the queue, read-only) and what it does meanwhile (holdUpdate: per-commit clock, first post, escalation past UPDATE_DEFER_ALERT_MS; clearDeferral). Moved out of auto-update.js 2026-11-11
│   ├── update-apply.js   # Applying a cleared update: applyUpdate (reset, ff to the gated sha, guards (a)-(d), the exit), abortUpdate and revertTo when a guard refuses, flushAndExit. Every side effect through the caller's dependency bag. Moved out of auto-update.js 2026-11-11
│   ├── update-daemon.js  # `node auto-update.js` as its own process: startup log, validateConfig, the one-cycle-at-a-time polling loop. Takes the cycle as arguments, so it never requires auto-update.js back. The deployment does not start it (lib/self-deploy.js runs the cycle in the bridge)
│   ├── update-gate.js    # WORK-TODO #17: THE gate before a self-deploy. runGate checks one exact commit of main out in $WORK_DIR/update-gate (fetched from the deploy tree's origin/main), runs `npm ci --ignore-scripts` and the FULL `npm test` with a scrubbed env, and is green only when lib/test-verdict.js passes AND 0 skipped; `moved` when main moved. formatGateResult is the ops line. spawn argv arrays; never rejects
│   ├── self-deploy.js    # WORK-TODO #17: runs auto-update.js's gated cycle inside the bridge process every SELF_DEPLOY_INTERVAL_MS, one at a time, with the poll sweep as its in-process busy signal; refuses to start when LOCAL_REPO_DIR names another checkout. Never throws
│   ├── ask-drain.js      # WORK-TODO #71: while a self-update is pending, a new ASK: or natural message that needs a model is refused (describeAskRefusal); built-in commands (router verbs, `what's queued`) still answer. Pure
│   ├── task-start-check.js # WORK-TODO #72: checkTaskStart refuses a task when the lock is already held or another queue row is running; describeStartRefusal names `ASK: lock clear`. Pure
│   ├── lock-command.js   # WORK-TODO #72: `ASK: lock` shows the task lock and the running queue row; `lock clear` releases the lock and interrupts left-over running rows
│   ├── agent-channel-verbs.js # WORK-TODO #64: decideAgentChannelVerb — a bare verb in an agent channel RUNS when the command table says `kind: 'report'` (with that channel's agent) and is REFUSED otherwise; describeVerbRefusal lists the read-only verbs generated from the table. Pure
│   ├── memory-vault.js   # WORK-TODO #95 (2026-12-06): THE bot memory vault at BOT_MEMORY_DIR: topics/<topic>.md (## Current / ## Past), inbox/, the generated index.md and words.json, RULES.md, and a local git commit per write (execFileSync argv). remember (refuses a duplicate, an unknown topic, an over-long fact; supersedes by id; optional expiry), forget, lookup, rebuildIndex. Never writes the live vault under jest unless init({ dir }) was called
│   ├── memory-vault-note.js # WORK-TODO #95: the closed TOPICS list and the note format: one fact per bullet with date, source, expiry, replaces and its ^m- id; parse and render a topic note, the index and RULES.md. A hand-written bullet becomes an h- fact. Pure
│   ├── memory-vault-words.js # WORK-TODO #95: words (normalised, stop words dropped), isDuplicate (same word set, or 80% overlap of the smaller), buildWordIndex (the heat map), scoreFacts (rarer words weigh more), hotWords. Pure
│   ├── memory-vault-context.js # WORK-TODO #95: buildMemoryContext(agent, query), the BOT MEMORY block a prompt gets: the top 15 current facts within the agent's memory_topics (all topics when it declares none), capped at 8 KB; an unreadable vault says so. Used by lib/agent-context.js and lib/task-prompt.js
│   ├── memory-commands.js # WORK-TODO #95: the remember, forget and memory verbs over lib/memory-vault.js; replies escaped for Slack. Since 2026-12-09 remember and forget write only for the memory owner (lib/memory-owner.js)
│   ├── memory-owner.js   # 2026-12-09 (nightly security review): WHO may change bot memory: memoryOwnerIds (MEMORY_OWNER_IDS, else the first ALLOWED_USER_IDS) and isMemoryOwner, asked by all four memory buttons and by remember/forget. Pure
│   ├── mail-auth.js      # 2026-12-09 (nightly security review): authenticatedSender says whether Gmail vouches for an email's From address: the SENT label (this mailbox sent it), or the TOP Authentication-Results header from mx.google.com showing DMARC pass or aligned DKIM pass for that address's domain. No verdict is not authenticated. Used by Remember-email capture. Pure
│   ├── memory-suggestions.js # WORK-TODO #95 phase 2 (2026-12-08): THE store of suggested saves, `inbox/suggestions.json` in the vault: suggest (unknown topic -> general; a duplicate of a current fact is never suggested; a Gmail message captured once), decide (pending -> saved/skipped in one write, so a second press does nothing), update, pending. Pending expire after 30 days, decided are kept 90. Writes no fact
│   ├── memory-buttons.js # WORK-TODO #95 phase 2: Save / Skip on a suggested save (Save writes through memory-vault remember()) and Still true / Forget on a fact in the monthly review (confirm / forget). Allowlist-gated, acked first, the pressed row replaced by the outcome; routed by lib/socket-routing.js. Never rejects
│   ├── memory-capture.js # WORK-TODO #95 phase 2: where suggestions come from. An agent answering a PERSON may end with `REMEMBER? <topic>: <fact>` lines (SUGGEST_INSTRUCTIONS, at most 3): extractSuggestions takes them out of the reply and offerSuggestions posts them in the thread with Save / Skip. captureRememberEmails (run by lib/email-check.js): an email from MEMORY_EMAIL_SENDERS with "Remember" in the subject proposes the subject's fact (or the body's first line), offered in the secretary's channel. Writes no fact
│   ├── memory-review.js  # WORK-TODO #95 phase 2: deterministic task `memory-review` (the bridge's `schedules:`, 1st of the month 09:00, and `ASK: memory-review`): ONE post in the bridge channel listing facts not written or confirmed in 180 days (memory-vault staleFacts), each with Still true / Forget. Quiet on its schedule when nothing is stale
│   ├── natural-conversation.js # WORK-TODO #49: naturalConversationVerdict — an unprefixed message is answered only by an agent whose model run can write nothing (lib/agent-tools.js resolves no full set and only READ tools). An allowlist, so a tool granted later disqualifies the agent the day it is granted. Pure
│   ├── owner-inbox.js    # WORK-TODO #96 phase 1 (2026-12-09): THE owner inbox. createOwnerInbox: offer an item, syncApprovals (every pending approval-queue task gets a card; one decided by a typed approve/reject is closed on its card), deliver (waiting items go to the owner as ONE batch DM from the bot, which is the ping: at most one per 4 h, none 21:00-07:00 Toronto, a critical item skips the 4 h wait), refresh (re-render a DM from the store), tick (never throws). handlePingTest is the `ping` verb. Started by lib/background-watches.js every OWNER_INBOX_INTERVAL_MS
│   ├── owner-inbox-store.js # WORK-TODO #96: $WORK_DIR/owner-inbox.json, one item per key (`approval:<id>`, `notice:<id>`): an open key is counted again, never re-carded; a resolved key is never re-offered; a snoozed one comes back after its date; lastPingAt. Temp-then-rename; under jest only an init({ file }) file is written
│   ├── owner-inbox-cards.js # WORK-TODO #96: the batch DM's Block Kit, rendered whole from the store: a section per item, its buttons while open (approval: Approve / Reject; notice: Done / Snooze 7 days), the outcome or the snooze once decided. readAction reads an inbox press. Pure
│   ├── owner-inbox-buttons.js # WORK-TODO #96: a press on an inbox card, allowlist-gated and acked first: Approve runs approval-queue approveTask then conversation-builtins postApproved (the same path as a typed `ASK: approve`), Reject rejectTask, Done resolves, Snooze hides it 7 days; then the DM is re-rendered. Routed first by lib/socket-routing.js. Never rejects
│   ├── high-notices.js   # WORK-TODO #37: THE store behind PRIORITY.HIGH, $WORK_DIR/high-notices.json: record (never throws; a failed write returns the error so notify-owner posts the notice at once), undigested, markDigested. Digested notices kept 7 days
│   ├── high-digest.js    # WORK-TODO #37: every HIGH_DIGEST_INTERVAL_MS posts the undigested HIGH notices to #sqtools-ops, marks them only after the post landed, then asks the secretary (one turn, no tools, temp cwd; refused if her run could write) for at most 3 next steps, each composed by lib/dispatch-message.js and placed in the APPROVAL QUEUE for #claude-bridge. Never throws
│   ├── definition-branch.js # WORK-TODO #51 (owner's shape c): pushDefinitionBranch clones main of BRIDGE_REPO (cloneRepo, deploy key), writes files under agents/ only, commits, pushes a NEW branch (no force) and confirms it with ls-remote; the clone is removed in finally. Used by `create` and `provider`; nothing is written into the running checkout. execFileSync argv; never throws
│   ├── provider-switch.js # WORK-TODO #47: `ASK: provider <p> [id ...]` — edits each definition's `llm_provider:` line and pushes the result as a branch, listing every agent before and after with its source; an agent pinned by LLM_PROVIDER_<AGENTID> is left alone and named, and a code agent moving off claude is flagged (its tools exist only there)
│   ├── validate.js       # Pre-commit validation (`npm run validate`): checks bridge-agent.js loads in a subprocess, then runs the declaration-driven file-size gate (lib/file-size-gate.js) and the close reconciliation (lib/close-reconcile.js, which fails on a shallow clone). It needs a populated .env for the first check — without one it reports the missing vars and fails, which is a local-environment condition, not a code defect
│   ├── nightly-security-review.js # WORK-TODO #83 (2026-11-25): deterministic task `nightly-audit`, the security agent's 01:00 job and `ASK: audit`. For each REPOS entry: a --depth 100 clone (lib/security-review-git.js), the commits since the last REPORTED review (an unchanged HEAD calls no model, lib/security-review-state.js, 2026-12-07; else the last 24 hours) and their diff, split per file code first into parts (lib/diff-parts.js, WORK-TODO #91, 2026-12-06) and ONE model turn per part with NO tools, the coverage line appended by code, (an agent record with no permissions) in an EMPTY temp cwd, both temp dirs removed in finally; runLLM, never runWithFallback. Posts the report in the security agent's channel (resolved from the declaration, so `audit` typed anywhere posts there), then the security_finding bulletin and the security-followup pipeline (CRITICAL/HIGH -> approval queue). Every failure to #sqtools-ops; never throws. Also used by security-review.js
│   ├── security-review-state.js # 2026-12-07 (owner: "security should only run if the hash changed"): $WORK_DIR/security-review-state.json, per repository the HEAD sha of the last nightly review whose report reached Slack (recordReported, called after the post). reviewWindow: an unchanged HEAD calls no model; a recorded sha that is an ancestor of HEAD gives exactly the commits since it; no record, or one outside the --depth 100 clone, falls back to the 24-hour window. Temp-then-rename; under jest nothing touches the live file without init({ file })
│   ├── diff-parts.js     # WORK-TODO #91 (2026-12-06): how the nightly review fits a day's diff into model turns: splitDiffByFile, planDiffParts (code before docs before lockfiles, parts of PART_CHARS 50000, at most MAX_PARTS 6; a file over a part is cut and named, files past the last part are NOT REVIEWED and named), deterministicChecks (added shell/eval calls, credential shapes via lib/redact-secrets.js, package.json changed) and formatCoverage, the coverage line written by code, not the model. Replaced a single 50 KB slice that git's path order filled with CLAUDE.md and WORK-TODO.md. Pure
│   ├── weekly-critique.js # The jester's weekly post: deterministic task `weekly-critique`. Builds the digest (lib/critique-digest.js), resolves the critic from the SAME declaration the cron registrar reads (so the verb and the schedule cannot name different agents), and posts one critique in his channel on his provider. A THIN week calls no model at all — a model handed an empty digest and a contrarian persona produces a complaint, so the only reliable honest "nothing to report" is not to ask. Calls runLLM and NOT runWithFallback, deliberately: the chain can land on claude, whose adapter spawns a CLI with --dangerously-skip-permissions, and jester's definition denies file-system. It writes NO state of any kind and its verdict gates nothing — enforced by tests/weekly-critique.test.js, not asserted
│   ├── watercooler.js    # Multi-agent standup orchestrator: runStandup, agent conversation flow. Its milestone bulletin carries each agent's message as `highlights` (since 2026-11-07, #14), which story-bot's data context reads. Facade since 2026-10-05 (WORK-TODO #10): re-exports the three modules below under the names it always had
│   ├── watercooler-catalogue.js # WHAT a standup is: the kickoff/retro types and schedules, per-agent prompts, speaking order (jester last), participants, and the standup command recognisers. Pure
│   ├── watercooler-context.js # WHAT a standup is told: last-standup timestamp (its one state file, with the init() override), bulletins since, recent completions, an agent backlog
│   ├── watercooler-prompt.js # The prompt one agent gets for its turn: persona, theme, the context rendered as text, earlier speakers. Pure
│   ├── email-check.js    # Deterministic scheduled inbox check: runInboxCheck fetches via lib/integrations/gmail.js (fetchRecentEmails), filters with lib/integrations/email-categorizer.js against agents/email-monitor/memory/rules.json, posts to the email-monitor channel only when lib/email-check-report.js says to, and escalates every failure through notify-owner. Read-only: Gmail list/get only. An empty inbox and a failed check are different statuses, reported differently
│   ├── sqtools-alerts.js # WHICH emails are SqTools alerts (sender in SQTOOLS_ALERT_SENDERS AND a `[SqTools]` subject) and WHAT each is: a catalogue copied from SqTools' own subject templates (JTPets/SquareDashboardTool 0eef658), each with a severity (action / review / info / ok), a plain-language title and what to do next. A cycle count's severity comes from its "Discrepancies Found" line. An unknown subject is `unrecognised` and surfaced for review, never dropped. Pure
│   ├── sqtools-alert-catalogue.js # WORK-TODO #93 (2026-12-08): THE catalogue lib/sqtools-alerts.js classifies against (KINDS with severity, title and next step; the heartbeat, test, critical and unrecognised entries), moved out so it can grow. DAILY_REPORT is the `Daily report — <merchant>: ` prefix removed before matching; `below_zero` is INFO (no acknowledgement). Pure data
│   ├── sqtools-alert-intake.js # The secretary's SqTools alert intake, run by lib/email-check.js on every successful fetch: SqTools emails bypass the generic rules, are recorded once by Gmail id in agents/secretary/memory/sqtools-alerts.json (gitignored), and new ones are posted to the secretary's channel (the email-monitor channel, saying why, when hers is not resolved). A failed post records nothing, so the next check retries it. Reports a SqTools daily heartbeat older than 26 h once per Toronto day. Each record carries `ack` (null until acknowledged); nagged alerts are re-posted here on each check through lib/sqtools-alert-ack.js, and the state is re-read after the post so an acknowledgement written meanwhile survives
│   ├── sqtools-alert-ack.js # WORK-TODO #78, the verb half: `ASK: ack` lists the SqTools alerts waiting on the owner; `ack <id> silence|nag|close` records silence (never again), nag (re-posted every SQTOOLS_ALERT_NAG_MS until silenced or closed) or close for the Toronto day. An id is an unambiguous Gmail-id prefix; anything else is refused and nothing is written. An unacknowledged alert is never reminded. State through lib/sqtools-alert-intake.js readState/writeState
│   ├── sqtools-alert-buttons.js # WORK-TODO #78, the button half: Silence / Nag me / Close today on each SqTools alert post, one row per alert that needs the owner, valued by that alert's FULL Gmail id (acknowledgement is per occurrence: a new email with the same subject is a new alert). A press (block_actions over the Socket Mode `interactive` seam, routed by bridge-agent.js) is allowlist-gated, acked first, recorded through lib/sqtools-alert-ack.js handleAck, and the pressed row on the post is replaced by the outcome. Never rejects
│   ├── mail-senders.js   # WORK-TODO #88, phase 1 (2026-11-25): THE sender ledger, agents/secretary/memory/mail-senders.json (gitignored, written temp-then-rename): one entry per BULK-mail sender (at least one signal from lib/integrations/bulk-mail.js), keyed by lower-cased address: count, signals, the newest unsubscribe link, and the owner's verdict (unsubscribed / keep). recordBulkMail is called by lib/email-check.js on every successful fetch; a Gmail id is counted once; an unreadable ledger is reported and never overwritten; undecided senders quiet 180 days are forgotten. Under jest the live file is never written. Sends nothing to a model
│   ├── mail-sender-commands.js # WORK-TODO #88 (and #29's `sender <id> unsubscribe`, which calls lib/one-click-unsubscribe.js): `ASK: unsubscribe [n]` (read-only, so it also answers in the secretary's channel) lists the noisiest undecided bulk senders with their unsubscribe links, each escaped for Slack, the link's host shown and flagged when it is not the sender's domain; `ASK: sender <id> unsubscribed|keep` records a verdict, and an unsubscribed sender still writing two weeks later is listed again. THE BRIDGE OPENS NO LINK BUT THE ONE-CLICK POST THE OWNER ASKS FOR (#29); verb replies post with unfurl_links off because a preview is a GET
│   ├── one-click-unsubscribe.js # WORK-TODO #29 (2026-12-08): THE one exception to "the bridge never opens a link": sendOneClick POSTs `List-Unsubscribe=One-Click` (RFC 8058) to a sender's List-Unsubscribe HEADER url, only when it offers One-Click, only https on 443, never to an IP literal, a local name or a host resolving to a private address, no cookies, no redirect followed, bounded by ONE_CLICK_TIMEOUT_MS (15 s). oneClickRefusal says why an entry cannot be. Called only by `ASK: sender <id> unsubscribe`. Never throws. Since 2026-12-09 the name is resolved once, every answer must be global unicast (lib/ip-ranges.js), and pinnedPost connects to that checked address only (no second lookup, so DNS rebinding reaches nothing); TLS still verifies the name. mail-sender-commands.js holds one request in flight per sender
│   ├── ip-ranges.js      # 2026-12-09 (nightly security review): isPublicAddress, an ALLOWLIST: an address passes only when it is global unicast, every IANA special-purpose IPv4 and IPv6 range refused (V4_SPECIAL, V6_SPECIAL), and IPv4-mapped, IPv4-compatible and NAT64 IPv6 judged by the IPv4 inside them. Used by lib/one-click-unsubscribe.js. Pure
│   ├── email-check-report.js # Whether a SUCCESSFUL inbox check posts, and what it says (decidePost, formatOkMessage). A scheduled check is QUIET unless something is flagged, the fetch was partial or rate-limited, there was a >90-minute gap since the previous check that day, or it is the first check of the Toronto day (the heartbeat that makes a stopped job visible). An on-demand `check-inbox` always posts. Split from lib/email-check.js 2026-10-02 after the owner called the half-hourly "Inbox check OK" posts spam
│   ├── catalog-new-items.js # 2026-11-09, for the social media agent: checkNewItems diffs the read-only Square catalog against agents/shared/catalog-seen.json (gitignored) and reports items and category names never seen before. A first run is a BASELINE (records, reports nothing new); a failed read, an empty catalog or a corrupt state file is FAILED and records nothing. Ids are never forgotten, so a restored item is not new twice. formatNewItemsReport is the Slack text. Never rejects
│   ├── social-http.js # 2026-11-09: THE HTTP helper the social clients share: requestJson (JSON, a timeout, the credential ONLY in the Authorization header so no URL carries a token, every error passed through lib/redact-secrets.js) and fetchBytes (an image to re-upload). SocialApiError
│   ├── social-meta.js # 2026-11-09: Facebook Page and Instagram over Graph API v26.0: publishFacebook (photo or text post), publishInstagram (container, wait for FINISHED, publish; refuses without a photo), readFacebook/readInstagram (followers, last 10 posts, yesterday's account totals, recent commenters and whether each was answered). Meta returns no follower LIST and nothing here claims one
│   ├── social-gbp.js # 2026-11-09: Google Business Profile: publishGbp (a v4 localPost) and readGbp (reviews with unanswered ones, and last week's views, calls, direction requests and website clicks from the Performance API). Its own GBP_REFRESH_TOKEN with business.manage
│   ├── social-bluesky.js # 2026-11-09: Bluesky over XRPC: publishBluesky (app-password session, optional image blob; over 300 graphemes is REFUSED, never cut) and readBluesky (profile, last 10 posts, newest 100 follower handles, all public and unauthenticated)
│   ├── social-platforms.js # 2026-11-09: THE platform list (facebook, instagram, gbp, bluesky): publishEverywhere (an unconfigured platform is skipped and named, one failure never stops the others), readEverything (the daily snapshot), publishTargets, formatPublishResults. Never rejects
│   ├── social-drafts.js # 2026-11-09: post drafts for new items in agents/shared/social-drafts.json (gitignored): buildDraftPrompt (the item's facts only), parseDraftAnswer (JSON text + a Bluesky short version, or a failed draft), createDrafts, buildDraftBlocks (Publish behind a confirm dialog naming the platforms, Edit, Reject). Writes and shows; NEVER publishes
│   ├── social-buttons.js # 2026-11-09: THE ONLY path from a draft to a live post. A Publish press by an allowlisted person claims the draft (pending -> publishing in one write, so a second press publishes nothing), publishes everywhere, records each platform's outcome and updates the post; nothing live puts it back to pending. Edit opens a form; Reject records. Routed first from bridge-agent.js's interactive seam. Never rejects
│   ├── social-insights.js # 2026-11-09: the daily snapshot history in agents/shared/social-metrics.json (gitignored, 400 days) and buildWeeklyDigest, computed not written by a model: followers this week per platform, best post, unanswered Instagram comments, repeat commenters, new and lost Bluesky followers, unanswered Google reviews, the listing's week against the last. An unreadable source says so, never zero
│   ├── social-daily.js # 2026-11-09: deterministic task `social-daily` (the social-media agent's 09:00 cron and `ASK: social`): snapshot, new Square items -> model drafts (agent's own provider, one turn, empty temp cwd, no tools) posted with buttons (at most 5 a run), and the Monday digest. Failures to #sqtools-ops. Publishes nothing
│   ├── email-rate-limiter.js # Rate limiting for email-to-Slack pipeline: sliding window, cooldown, flood protection. Since 2026-11-25 (B38) the hub: the per-bucket names callers use, each one call into lib/email-rate-window.js, plus getStatus/reset composed from the two parts below
│   ├── email-rate-window.js # The limiter's window (WORK-TODO #10, B38, 2026-11-25): configuration, one timestamp list per bucket, the shared cooldown, and ONE checkBucket/recordIn driven by the BUCKETS table (three copies before; only the email bucket starts the cooldown). Re-exported by lib/email-rate-limiter.js
│   ├── email-rate-suppressed.js # What the limiter held back (B38): the suppressed tally, getSuppressedAndReset and formatSuppressedSummary. Re-exported by lib/email-rate-limiter.js
│   ├── boot-record.js    # The commit this process booted on, recorded once by bridge-agent.js (from lib/repo-history.js loadedCommit) so later readers in the same process, such as the jester's digest, report it instead of re-reading the working tree
│   ├── llm-metrics.js    # LLM provider verdict counter: recordVerdict, getStats (fallback visibility)
│   ├── time-format.js    # THE day-key and display-time helpers, each taking its zone explicitly: dayKey(date, timeZone) (no default zone, so a UTC day cannot be had by forgetting to choose; the store passes STORE_TIME_ZONE, lib/llm-metrics.js passes 'UTC') and formatTimestamp(date, { precision }) for every bulletin rendering. WORK-TODO #33 and #32. Since 2026-11-07 (#76) also zonedParts(date, zone), addDays(key, n) and zonedMidnight(key, zone): the calendar arithmetic that replaced every local-field Date read. Since 2026-12-06 (#89) also formatPromptTime(date): `Nov 27, 6:05 PM Toronto time` for a time written into a model prompt (the task history carried raw UTC ISO strings and the secretary read 23:05 out as "11:05 PM")
│   ├── digest-sections.js # The morning digest's text: buildDigest({ memoryDir }) assembles holidays, weather, calendar, staff tasks, email, the task summary, failures, active tasks and the action count, each optional section skipped (logged) when its source throws. Split from morning-digest.js 2026-10-05 (WORK-TODO #10)
│   ├── digest-failures.js # The morning digest's grouping and wording for yesterday's failed tasks: categorizeFailures (rate limit decided by lib/llm-runner.js isRateLimitError, not a third pattern set) and formatFailureSections. Every failure is action needed — nothing retries or re-queues a failed task, and the digest no longer says otherwise (WORK-TODO #31)
│   ├── claude-stream-watch.js # WORK-TODO #59: reads the Claude CLI's stream-json events as they arrive, reports a stall (no output for TASK_STALL_MS) or a loop (the same tool call TASK_LOOP_REPEAT times in a row) through the adapter's onRunAlert, and returns per-run stats (longest quiet gap, longest repeat, turns, cost) for the [run-stats] log line. Plain-text output passes through unchanged. Never kills anything itself; TASK_LIMITER_MODE decides, report by default
│   ├── run-stats-store.js # WORK-TODO #86 and #59 (2026-11-25): one record per Claude run in $WORK_DIR/run-stats.json (agent, exit, duration, turns, the CLI's estimated cost, tool calls, longest quiet gap, longest repeat, alerts; never output or prompt), 30 days and 5000 runs kept. recordRunStats is called by lib/llm-adapter-claude.js, the one write site, and logs the same `[run-stats]` line as before. Never throws; a corrupt file is set aside; under jest only an init({ file }) file is written
│   ├── run-stats-weekly.js # WORK-TODO #86 (2026-12-06): createRunStatsWeekly, the weekly line: on Monday from 08:00 Toronto the 7-day `runs` report goes to #sqtools-ops once a week (the week kept in $WORK_DIR/run-stats-weekly.json and in memory), recorded only when the post landed; an unreadable record is posted as a failure. Checked by lib/background-watches.js every RUN_STATS_WEEKLY_CHECK_MS
│   ├── run-stats-report.js # `ASK: runs [days]` (default 7, max 30): per agent runs, failed runs, estimated cost, turns, p50/p95 duration, longest and p95 quiet gap, longest repeat, stall/loop alerts, and cost per Toronto day. Says the cost is an API-price estimate, not an invoice. Read-only; an unreadable record is a failure, never an empty week
│   ├── claude-deadline.js # WORK-TODO #90 (2026-12-06): armDeadline, the Claude adapter's kill at its deadline and the 80% warning, on the adapter's unref'd timers, moved out of lib/llm-adapter-claude.js; hit() records that the kill fired, so the close handler reports a deadline stop whatever exit code the child gives
│   ├── deadline-warning.js # The #sqtools-ops text posted when a running task reaches 80% of TASK_TIMEOUT_MS (lib/llm-runner.js onDeadlineWarning, WORK-TODO #7). Pure: builds a string, posts nothing
│   └── integrations/
│       ├── google-calendar.js  # Google Calendar API integration for fetching events (today, tomorrow, yesterday). Since 2026-10-05 one dayRange, one per-calendar fetcher and one merge behind the twelve exported names (WORK-TODO #10), and the OAuth token read through lib/config.js getGoogleRefreshToken, so GOOGLE_REFRESH_TOKEN works here too. The day range is Toronto midnight to Toronto midnight since 2026-11-07 (WORK-TODO #76, closed); `dayRange(offset, now)` is exported for its tests
│       ├── gmail.js            # Gmail API integration: getRecentEmails, getEmailById, getEmailHeaders (read-only). Facade since 2026-10-05 (WORK-TODO #10): re-exports gmail-auth.js and gmail-message.js
│       ├── gmail-auth.js       # Building the read-only Gmail client from the environment (service account or OAuth trio), reporting WHY when it cannot: createGmailClient, getGmailClient, hasCredentials
│       ├── bulk-mail.js        # WORK-TODO #88: describeBulkMail reads a Gmail message (format 'full') for its sender, bulk signals (List-Unsubscribe, List-Id, Precedence, Gmail's Promotions/Social/Forums labels) and unsubscribe link (the List-Unsubscribe header, RFC 8058 one-click noted; a body footer link only when the header has none). Only https/http/mailto links, re-serialised by the URL parser. lib/integrations/gmail.js fetchRecentEmails attaches it to each email as `bulk`. Pure
│       ├── gmail-message.js    # A Gmail API message to the plain email object: MIME body extraction, HTML stripping, header lookup, prompt-injection sanitisation of body and snippet. Pure
│       ├── catalog-search.js   # Fuse.js fuzzy search over the loaded product catalog for storefront chat: initCatalog builds the index, searchCatalog queries it (weighted name/description/category/variation keys)
│       ├── email-categorizer.js # Email categorization by sender/subject patterns (vendor_deal, customer, newsletter, etc.). Since 2026-11-12 (WORK-TODO #10, B28) keeps categorizeEmail, categorizeEmails and formatSummary and re-exports the two modules below
│       ├── email-categorizer-rules.js # The rules: loadRules (rules.json or DEFAULT_RULES), keyword/whole-word/field matching, matchesSender, determinePriority, determineAction. Moved out 2026-11-12 (B28)
│       ├── email-categorizer-push.js # The bulletin side effect of a push_to_secretary category (pushToSecretary, rate-limited, sanitised). Moved out 2026-11-12 (B28)
│       ├── email-sanitizer.js  # Email content sanitization: prompt injection protection for LLM-bound content. Facade since 2026-11-12 (WORK-TODO #10, B28) over the three modules below
│       ├── email-injection-patterns.js # INJECTION_PATTERNS and detectInjectionPatterns. Moved out 2026-11-12 (B28)
│       ├── email-content-sanitize.js # Escaping, truncation, and the body and header sanitisers (sanitizeEmailContent, sanitizeMetadata) with their limits. Moved out 2026-11-12 (B28)
│       ├── email-prompt-wrap.js # wrapEmailContent (the delimited prompt block) and prepareEmailForLLM. Moved out 2026-11-12 (B28)
│       ├── square-catalog.js   # Square Catalog API loader with a local cache file: loadCatalog serves from CATALOG_CACHE_FILE while it is younger than CATALOG_CACHE_TTL_MS, otherwise fetches from Square when SQUARE_ACCESS_TOKEN is set; refreshCatalog/getCatalogStatus/clearCache
│       ├── square-catalog-api.js # The read-only Square Catalog API half of square-catalog.js (re-exported by it): squareApiRequest, listCatalogObjects (one paginator, cursor URL-encoded, deleted objects skipped), toCatalogItem and fetchCatalogFromSquare. Since 2026-11-09 an item also carries created_at, category_ids/category_names and image_url (the first image's public URL, which Instagram publishing needs)
│       ├── holidays.js         # Canadian public holidays (Nager.Date API) and pet awareness dates. Facade since 2026-10-05 (WORK-TODO #10) over the three modules below; keeps getTodaySpecialDates
│       ├── holidays-public.js  # The Nager.Date client, its in-process cache and the Ontario filter: getTodayHoliday, getUpcomingHolidays, isHoliday, clearCache
│       ├── pet-awareness.js    # The static pet-awareness date list and its lookups (today, active, upcoming)
│       ├── local-date.js       # parseDate/formatDate/storeDayStart for the holiday code, read in the store's zone since 2026-11-07 (WORK-TODO #76); a bare `YYYY-MM-DD` string is that calendar day
│       ├── weather.js          # Today's Hamilton forecast from Open-Meteo (no key): fetchWeather resolves null on any failure, never rejects; decodeWeatherCode. Moved out of morning-digest.js 2026-10-05 (WORK-TODO #10)
│       └── httpsms.js          # httpSMS API wrapper: sendSMS, getMessages, registerWebhook (free SMS via Android)
├── memory/
│   ├── memory-store.js   # The legacy memory files (tasks/context/history.json): tolerant load/save, task lifecycle writes, history and context reads, the lazy lib/memory-tiers.js handle. Split from memory-manager.js 2026-10-05 (WORK-TODO #10)
│   ├── memory-context.js # Prompt text from memory: buildTaskContext (recent tasks) and buildAgentContext (one agent's tiers). Reads only
│   └── memory-manager.js # Task history storage and context retrieval (legacy + tiered API). Keeps the per-agent tiered wrappers and re-exports memory-store.js and memory-context.js
├── skills/               # Reusable skill templates for common tasks
│   ├── run-tests/
│   │   └── SKILL.md      # Run test suite and report results
│   ├── code-review/
│   │   └── SKILL.md      # Review commits for issues and violations
│   ├── research/
│   │   └── SKILL.md      # Research topics with pros/cons/recommendations
│   ├── deploy-check/
│   │   └── SKILL.md      # Verify deployment health checks
│   ├── refactor/
│   │   └── SKILL.md      # Safe refactoring with pre/post checks
│   ├── security-review/
│   │   └── SKILL.md      # Security audit of commits for vulnerabilities
│   ├── security-fix/
│   │   └── SKILL.md      # Fix security vulnerabilities found by security-review
│   ├── accountability-check/
│   │   └── SKILL.md      # Review calendar events and verify task completion
│   └── decompose/
│       └── SKILL.md      # Task decomposition: break complex tasks into subtasks
├── tests/
│   ├── fixtures/
│   │   └── channel-map.json     # THE tracked channel-name -> id map the suites resolve against. Its ids are deliberately fake (C0FIX*) — a real workspace id never has to appear in a tracked test to make one pass. Exists because agents/shared/channel-map.json is gitignored, so 30 assertions were red in every fresh clone (WORK-TODO #50)
│   ├── helpers/
│   │   ├── llm-runner-harness.js # useLlmRunnerHarness(): the shared setup of the llm-* suites (fresh registry and env per test, a temp LLM_METRICS_FILE, a mocked spawn and its three helpers), moved out of tests/llm-runner.test.js by the 2026-11-07 split
│   │   ├── workspace-fixture.js # useFixtureWorkspace(): copies tests/fixtures/channel-map.json into a temp dir and points lib/bridge-state.js at the copy for the life of a suite. A suite gets a workspace instead of whichever workspace the checkout is sitting in, and a suite that RESOLVES a channel writes the copy, never the live map
│   │   ├── source-scan.js       # What the enumerating guards share: listSourceFiles() (every non-test .js, via lib/source-walk.js) and stripComments(src, { blankStrings }) — one character scanner with the deliberate difference kept as an option (blank string contents for a call-site ban; leave them for a check whose target IS a string literal). Extracted 2026-10-04 from the no-shell, timezone and test-gate guards (WORK-TODO #36). tests/architecture-tree.test.js now walks tests/ recursively, so this directory is enumerated
│   │   ├── task-result-fixtures.js # Shared fixtures for the two task-result suites (WORK-TODO #6): a task, a work record, a fully populated result, and blockText() to flatten a Block Kit tree
│   │   ├── task-queue-sources.js # What the task-queue guards read since the 2026-11-12 split (B28): assemblyFiles() (lib/task-queue.js and every lib/task-queue-*.js, from disk), methodSources() (every TaskQueue.prototype method), unlocated() (a method no file defines, matched by name) and pm2Literals()
│   │   ├── task-spoke-fixtures.js # WORK-TODO #10, B36: useTaskSpokeFixtures() for the two task-spoke suites: a temp dir per test, a REAL TaskQueue on a file in it served by getQueue(), one queued row, silenced console
│   │   ├── owner-inbox-fixtures.js # WORK-TODO #96: what the two owner-inbox suites share: useOwnerInboxFixtures() (a temp dir per test with the REAL inbox store, approval queue, bot-task ledger and HIGH-notice store), a Slack double, queueOne() and press()
│   │   ├── task-path-sources.js # WORK-TODO #10, B36: what the task-path guards read since processTask became a hub: hubBody (processTask, in lib/process-task.js since 2026-12-06), SPOKES in step order with spokeSource, functionBody (a brace-matched top-level function) and taskPathSource (hub plus every spoke)
│   │   ├── bridge-sources.js # WORK-TODO #10 (2026-12-06): what the bridge-wiring guards read since bridge-agent.js became a composition root: PARTS (the root and every lib part it was split into), partSource(name) and bridgeSource() (every part, root first, for a claim about the whole process). Declared; tests/bridge-parts.test.js keeps it complete
│   │   ├── module-splits-table.js # THE table tests/module-splits.test.js checks: facade, parts and pre-split export list per WORK-TODO #10 split. Moved out of the suite 2026-11-12 (B28) to keep it under 300 lines
│   │   ├── critique-fixtures.js # Shared doubles for the weekly-critique suites (the jester and bridge records, a digest shaped like buildDigest()'s return value, and Slack/LLM/notifier doubles that record what they were called with), so the behaviour suite and the gating guard cannot drift into two different ideas of what the jester looks like
│   │   ├── global-hook-capture.js # WORK-TODO #56: guard() wraps globalSetup/globalTeardown so any throw is appended, with jest/node versions, the cache directory and the other jest processes alive, to the gitignored `.jest-global-hook-failures.jsonl` in the project root AND printed to stderr, then rethrown. It and both live-state hooks are in package.json `transformIgnorePatterns`, so they load with node's own loader, not babel-jest and its cache
│   │   ├── live-state-setup.js  # jest globalSetup: fingerprints every durable state file (agents/shared/*.json + .bridge-agent-state.json), enumerated from disk. Also exports the pure diff() the teardown compares with. The snapshot is per jest process (`<tmpdir>/bridge-live-state-snapshot-<pid>.json`) since 2026-11-12 (WORK-TODO #56): one shared path let a run that finished first delete the snapshot a concurrent run needed
│   │   └── live-state-teardown.js # jest globalTeardown: THE guard that a test run never writes the files the deployment reads. Throws — failing the whole run — naming each file that was created, modified or deleted
│   ├── global-hook-capture.test.js # WORK-TODO #56, against REAL jest runs in throwaway projects: a throwing globalSetup leaves its message in the capture file (a passing one leaves none); a project whose transform throws on every file still records its hook's message, with the transformed-hook negative control dying in the transform with nothing recorded; the repo's real config sends its hooks around the transform; and two runs at once no longer share one snapshot file (fails against the old fixed path)
│   ├── jest-stress.test.js      # Tests for scripts/jest-stress.js with the jest spawn injected: green needs a pass AND 0 skipped AND no hook record, a record is attributed to its run, an absent runner is red, dotenv-loaded values never reach the child
│   ├── live-state-guard.test.js # The negative controls for that guard: it runs outside every suite, so without these its only evidence of working is a green run, which is what a guard comparing nothing also produces
│   ├── module-splits.test.js    # THE guard for WORK-TODO #10 splits: every name a split module exported before the split is still exported by its facade and is the SAME function object as in the part it moved to, every part is under 300 lines, and the watercooler, staff-tasks, approval-queue and bridge-state path overrides still reach the module that reads it. Carries a negative control
│   ├── smoke.test.js            # Smoke tests: module loading, dotenv checks, export verification
│   ├── integration.test.js      # Integration tests: critical paths, wiring, no circular deps
│   ├── close-reconcile.test.js  # Tests for lib/close-reconcile.js and its script against REAL git repos in temp dirs: the 723dfed shape (Closes #N, file untouched) is still_open and exits 1; a later purge clears it; the 3d7ad70 shape (a reused id) is reported, not flagged; a claim with no heading to compare is unverifiable; and THE shallow-clone guard — a `--depth 1` clone is UNAVAILABLE and exits 2, while the same history unshallowed exits 1
│   ├── backlog-id-check.test.js # Tests for lib/backlog-id-check.js and its script against REAL git repos in temp dirs: the #57-#61 shape (both sides file the next number) exits 1, a free number exits 0 as the negative control, a purged-and-reused number exits 1, an edited existing item and a cherry-picked one are not flagged, and a shallow clone, a bad ref or a failed fetch exits 2, never 0
│   ├── backlog-report.test.js   # Tests for lib/backlog-report.js: the parse, and THE agreement assertion — its counts must equal what WORK-TODO.md's own count commands produce, computed in the test, so it cannot go stale as the backlog changes. Also that an undated item is REPORTED rather than dropped, and that an unreadable file is distinguishable from a clean backlog
│   ├── repo-history.test.js     # Tests for lib/repo-history.js against REAL git repositories in temp dirs. Carries THE regression test for a fabricated citation: `Closes WORK-TODO P1 #18.` (a real commit body here, 6454fb0) was read as a claim about item #1 by an optional-`#` pattern, because `P1` supplies a digit first. Also that a shallow clone is UNAVAILABLE rather than a short history — the fixture clones via `file://` because git ignores --depth for a local path
│   ├── critique-digest.test.js  # Tests for lib/critique-digest.js and lib/critique-signals.js. THE property under test is that an UNAVAILABLE signal is never rendered as an empty one — every source is exercised in both states — plus the thinness rule (windowed signals only; a missing sensor is unknown, not quiet)
│   ├── bug-fixes.test.js        # Regression tests for named past defects: rate-limit false positives, memory-file corruption resilience, null exit code = interrupted, stale working memory, addTask on corrupted tasks.json
│   ├── activation-checklist.test.js # WORK-TODO #80: env steps SET/EMPTY never the value (every live `Add X to .env` step parses as one); open steps refuse with how to answer and activate nothing; `done` writes the temp answers file and activates once all pass; refused answers write nothing; the pending list drops a SET or answered step. 5 of 10 fail against the pre-change handleActivate
│   ├── credential-probe.test.js # WORK-TODO #80 (B30): every probe over an injected client or fetch (no network): works, fails, not_probed, an EMPTY sibling, a hung call, shared calls; an echoed credential never reaches the reason (the real readGbp over a fetch that echoes the refresh token); and THE gate test: a SET credential whose probe fails blocks activation (fails against the pre-change gate)
│   ├── agent-create.test.js     # Tests for lib/agent-create.js: that it creates and resolves no Slack channel, that a created definition is planned with no schedule, that every field is rejected rather than sanitised and a refusal writes nothing, and THE honesty assertion — the success verdict states that the next pull destroys the file unless it is committed
│   ├── agent-context-secretary.test.js # 2026-12-07: all 43 owner tasks reach the secretary (not 5), the bound and its overflow line, a throw is not "complete"; alertExcerpt; and through the REAL intake on a temp file, a failed-job alert's email text is recorded (not posted) and reaches her context inside the untrusted block, with a subject-only record as the negative control
│   ├── agent-context.test.js    # Tests for lib/agent-context.js (anti-hallucination, secretary context)
│   ├── agent-activation.test.js # Tests for lib/agent-activation.js and the workspace-state half of lib/bridge-state.js, against real files in a temp dir: THE guard that activation never creates a Slack channel (the replaced implementation did), that a declared channel which does not exist is refused with nothing recorded, and that the decision lands in a gitignored file so it survives a pull
│   ├── agent-markdown.test.js   # THE enumerating guard for the tracked-definition rule: it walks every agents/<id>/agent.md from disk and fails when one carries a Slack channel id, when one does not parse, or when a definition loses a field in a serialize/parse round trip. Carries its own negative controls
│   ├── standup-schedule.test.js # WORK-TODO #92: the kickoff and retro are deterministic tasks calling runStandup in #sqtools-ops (a failure is a failed verdict), the live bridge definition declares both (retro before story-bot's Friday draft), scheduleEntries' shapes, the surface row for two jobs, and `ASK: kickoff standup` running a kickoff (negative control: the old built-in passed no type, so a retro)
│   ├── agent-scheduler.test.js  # Tests for lib/agent-scheduler.js (schedule registration, task templates, cron validation)
│   ├── channel-map-rebuild.test.js # Tests for lib/channel-map-rebuild.js: that the mapping is recoverable from the repository ALONE with agents/agents.json deleted, that recovery joins on the agent id, that a live value is never overwritten by a reconstructed one, and that nothing there creates a channel or builds a shell string
│   ├── agent-surface.test.js    # THE enumerating guard for the agent surface: walks agents.json from disk and fails when the set of agents whose output reaches nobody changes, when a scheduled job posts to a channel the bridge does not join, or when lib/agent-surface.js's pure channel rules drift from buildChannelsToPoll's source in bridge-agent.js. Carries its own negative controls
│   ├── agent-tools.test.js      # THE guard for per-agent Claude tool permissions: the rule (default-deny, claude-code the only full grant, denied wins, a restricted run never carries the bypass flag), every live definition enumerated from disk (exactly bridge/code-bridge/code-sqtools hold the full set; the email, customer and content agents hold none; security reads only), and the adapter's REAL argv from a stub binary for a passed record, an id looked up in the registry, and an unknown id
│   ├── agent-llm-resolver.test.js # Tests for lib/agent-llm-resolver.js: the four-level provider precedence with its provenance label at each level, the model precedence, per-provider adapter inputs, and THE guard that no credential VALUE appears in any resolved output
│   ├── agent-registry.test.js   # Tests for lib/agent-registry.js (includes activation helpers)
│   ├── config.test.js           # Tests for lib/config.js
│   ├── env-documented.test.js   # THE enumerating guard for undocumented configuration (WORK-TODO #34, #4b): every process.env read in production code, enumerated from disk with comments stripped, must have a NAME= line in .env.example and a row in this file. States its blind spot: modules reading an injected env object are not seen. Carries its own negative controls
│   ├── turn-budgets.test.js     # WORK-TODO #20: the task and conversation turn budgets under their own names (TURNS_CEILING, conversationTurns), and a source read pinning bridge-agent.js to them rather than literals. Carries its own negative controls
│   ├── llm-dispatch.test.js     # Tests for lib/llm-dispatch.js (runLLM, verdict recording). This and the six below were tests/llm-runner.test.js until 2026-11-07 (WORK-TODO #10 Wave T: one suite per module); every test still requires the facade
│   ├── llm-defaults.test.js     # Tests for lib/llm-defaults.js (the exported configuration constants)
│   ├── llm-errors.test.js       # Tests for lib/llm-errors.js (isRateLimitError, the error classes, describeClaudeExit/signalFromExitCode, the disabled bandwidth check)
│   ├── llm-adapter-claude.test.js # Tests for lib/llm-adapter-claude.js over a mocked spawn (arguments, stdin, exits, rate-limit and the disabled bandwidth detection)
│   ├── llm-adapter-gemini.test.js # Tests for lib/llm-adapter-gemini.js (requests, responses, failures, the startup check) and the OpenAI placeholder
│   ├── llm-adapter-ollama.test.js # Tests for lib/llm-adapter-ollama.js (options, failure tags, the startup check)
│   ├── llm-fallback.test.js     # Tests for lib/llm-fallback.js (runWithFallback, the chain, the ollama -> gemini -> claude path)
│   ├── llm-runner-prompt-size.test.js # THE regression guard for the 2026-09-20 `spawn E2BIG` dispatch failure. It is the one suite here that spawns for REAL (against a stub binary written to a temp dir), because E2BIG is raised by execve and a mocked child_process will happily accept an argv entry of any size — which is exactly why no other suite caught it. Asserts the platform limit is where it is claimed to be, that a prompt at and well past MAX_ARG_STRLEN now runs with every byte delivered, that a realistic prompt carrying this repo's own CLAUDE.md runs, and that the prompt is no longer in argv at all
│   ├── llm-http-failure.test.js # THE regression guard for WORK-TODO #79: the 2026-11-07 boot-log 402 ("Your prepayment credits are depleted", RESOURCE_EXHAUSTED) is a BillingError tagged billing, not a RateLimitError, with the pre-fix condition as the negative control; the classifier table; every Gemini failure tagged (5xx http_error, auth, network, empty); the Ollama adapter on the same classifier; the Claude CLI's credit message via a real stub binary; and the digest's billing group
│   ├── llm-runner-exit-stdout.test.js # Regression test for the 2026-10-10 morning briefing reported as only "Exit code 1 (no stderr output)": the Claude CLI prints its own failure on STDOUT with stderr empty, and the adapter now carries the stdout tail in the error. Real spawn against a stub binary
│   ├── morning-briefing.test.js # WORK-TODO #85: every section the secretary's morning-briefing template names is supplied by her context (the pre-#85 template, which asked her to find the weather and overnight email, is the negative control); the weather and holidays reach her context and say unavailable when a source fails or hangs; and runDeadline caps a no-tools run, proven on the REAL adapter with a stub (a run with tools keeps the caller's deadline)
│   ├── deadline-interrupted.test.js # WORK-TODO #90, owner's choice: a TASK: killed at its deadline ends interrupted with the deadline named (not "likely container restart", which an unexplained kill still says), its queue row interrupted; any other rejection still fails the task
│   ├── llm-runner-deadline.test.js # The claude adapter's own deadline, against real stub binaries: a failed spawn at the DEFAULT timeout lets the process exit (it held the event loop 600 s before, WORK-TODO #58), the deadline still SIGTERMs and, since 2026-12-06 (WORK-TODO #90), is rejected as a named deadline stop (`lib/llm-errors.js` `deadlineStopError`; the task path reports it as interrupted) whether the child dies by the signal or exits 143 like the real CLI, and onDeadlineWarning fires once before the kill and never for a task that finishes first (#7)
│   ├── claude-stream-watch.test.js # Tests for lib/claude-stream-watch.js (result and turn-limit extraction, plain-text passthrough, stall and loop alerts once each, stats) and the adapter wiring: report mode alerts and lets the run finish, enforce mode stops it, and a real stub binary emitting a looping stream is reported
│   ├── run-stats-weekly.test.js # WORK-TODO #86: the weekly line over a fake clock and a temp state file: not due before Monday 08:00 Toronto (both DST phases), posted once a week, not twice after a restart, retried when the post failed, an unreadable record posted as a failure, and the background-watches wiring
│   ├── run-stats.test.js        # WORK-TODO #86/#59: the store on a temp file (declared fields only, retention and cap, corrupt file set aside, a failed write returned not thrown, nothing written under jest without init), the report (nearest-rank percentile, Toronto-day window, failed = non-zero exit or signal, partial cost stated), the `runs` verb, and the REAL adapter with a stub binary recording a run
│   ├── deadline-warning.test.js # The 80% warning's text, and that the task's runWithFallback call (lib/task-llm-run.js since B36) passes onDeadlineWarning posting it to ops (read from source). Carries a negative control
│   ├── memory-vault.test.js     # WORK-TODO #95 on a temp vault with real git: remember, duplicate refused, replaces and forget move a fact to Past, expiry, a hand-written bullet read, the index and word index rebuilt, lookup scoring and the 8 KB cap, the verbs (remember: with a colon, in an agent channel), and the live vault never written under jest
│   ├── memory-phase2.test.js # WORK-TODO #95 phase 2 on a temp vault: suggestions (topic fallback, duplicate never suggested, one capture per Gmail id), the REAL button handler (Save writes once, a second press does nothing, Skip writes nothing, a stranger changes nothing, Still true / Forget), REMEMBER? lines taken out of a person's answer and offered (a bot's post gets neither), Remember emails from the owner only, the monthly review (quiet when nothing is stale, confirmed facts left alone), and bare `remember:` from a person (never a bot)
│   ├── memory-tiers.test.js     # Tests for lib/memory-tiers.js (TTL, auto-promote, cleanup)
│   ├── message-detection.test.js # Tests for isTaskMessage/isConversationMessage
│   ├── owner-tasks.test.js      # Tests for the view half of lib/owner-tasks.js (extractActionRequired, isOwnerTasksQuery, formatPendingTasks)
│   ├── owner-tasks-store.test.js # Tests for lib/owner-tasks-store.js through the facade (checklists, pending tasks, completion, readiness). Split from owner-tasks.test.js 2026-11-08 (WORK-TODO #10 Wave T)
│   ├── notify-owner.test.js     # Tests for lib/notify-owner.js (priority routing, secretary-vs-DM fallback, redaction)
│   ├── retry-logic.test.js      # Tests for auto-retry on max turns behavior
│   ├── heartbeat.test.js        # Tests for lib/heartbeat.js (emoji cycle, terminal reaction, failures never propagate)
│   ├── dispatch-command.test.js # Tests for lib/dispatch-command.js: the ack precedes the modal open (a hanging views.open cannot delay it), the allowlist is the injected one, a rejected field is reported IN the form, and every failure path — modal open failure, post failure, and a post that outlives the ack window (reported as UNKNOWN, never as failed, because a confident 'failed' invites a resubmission that dispatches the task twice)
│   ├── dispatch-routing.test.js # WORK-TODO #46 and #4: a submission posts to the invoking channel when it is polled, is refused in the form (not redirected to the bridge) when it is not, and onDispatched runs once after the ack and never for a refused or failed post; plus the bridge-agent.js wiring
│   ├── poll-reentrancy.test.js # THE guard that poll() runs one sweep at a time: extracts poll()/pollNow() from bridge-agent.js's source and runs them against a controllable sweep (a second call while one is in flight does nothing; a throwing sweep releases the guard; pollNow never rejects), with the pre-2026-10-04 isRunning-only shape as the negative control
│   ├── dispatch-failure-paths.test.js # Part four of /dispatch: a failure must never look like success. views.open failing after the ack reaches the operator AND #sqtools-ops; a rejected field keeps the modal OPEN with the reason on that input; a post that fails names the failure; a post that outlives the ack window reports the outcome as UNKNOWN rather than failed, because a confident 'failed' invites a resubmission and dedup is by message ts
│   ├── dispatch-modal.test.js   # Tests for lib/dispatch-modal.js: five input blocks matching the generator's field list, only instructions multiline, defaults taken from the parser's own constants, and block_id-keyed error mapping
│   ├── dispatch-message.test.js # Tests for lib/dispatch-message.js: per-field rejection reusing the identifier module's payload set, a field label inside the instructions body refused, and assertRoundTrip's negative controls (it THROWS on a lowercase label and on a silently changed field)
│   ├── dispatch-body-delivery.test.js # THE regression guard for the 2026-09-20 "the dispatch body never reached the executor" failure. Two halves, because either alone is insufficient: that a body carrying no INSTRUCTIONS: label is REPORTED in task.errors rather than dropped in silence (the silence was the defect — the old parser returned errors: [] and the prompt fell back to the one-line TASK: description), and that a sentinel string in a well-formed body survives every hop from the raw Slack message text through parseTask and buildPrompt to the bytes the CLI receives on stdin. Like tests/llm-runner-prompt-size.test.js it SPAWNS FOR REAL, against a stub binary that copies stdin to stdout, because a mocked child_process accepts any payload and proves nothing about delivery
│   ├── task-history.test.js     # Tests for lib/task-history.js and memory-manager getTaskHistory: default 10, clamp to 1-50, a non-number refused, an unreadable memory a failure, outcomes named; `task status` is not captured by the verb
│   ├── channel-reconcile.test.js # Tests for lib/channel-reconcile.js: both directions, every owner named, pagination, an unfinished list throws, a Slack failure is a failure, and the module names no mutating Slack API
│   ├── claude-auth-watch.test.js # Tests for lib/claude-auth-watch.js against REAL stub binaries: the 2026-11-01 "Not logged in" exit 1 is not_logged_in, a working CLI passes and was given the prompt on stdin, a hang times out without holding the event loop, a missing binary never rejects; the alert never prints the token value; posts on every failing tick and once on recovery; and the bridge-agent.js wiring (never awaited)
│   ├── main-watch.test.js       # Tests for lib/main-watch.js: once per new main sha, "differs" never "behind", an unreadable remote once per process, an unknown boot commit compares nothing; and remoteMainSha against a REAL temp origin via git ls-remote
│   ├── agent-channel-verbs.test.js # WORK-TODO #64 (safe half) and #49: isBareCommand's narrow shape, processConversation refusing a bare verb in an agent channel before any LLM call (the gate not lifted), and a bot's own post never reaching the natural-conversation path
│   ├── command-router.test.js   # THE guard for the command table: it enumerates `async function handle*` from lib/command-router.js's and lib/command-renderers.js's own source and fails when one is not reachable from the table — a command that exists in code but not in the table. Also fails when a deterministic task is neither a registered verb nor an explicit NOT_COMMANDS entry, when a TASK_TEMPLATES name or an agent id is registered as a verb, and when help stops rendering from the table. Carries its own negative controls
│   ├── command-renderers.test.js # That the handler enumeration really reads lib/command-renderers.js (every renderer reachable from the table, the table holding the same function objects) with two negative controls — an unregistered renderer is caught, and a router-only read would miss them — plus renderHelp
│   ├── diff-parts.test.js       # WORK-TODO #91: split, tiers, cut and skipped files named, the deterministic checks (removed lines ignored, a token never echoed), and the REAL reviewRepo on a temp repo whose 60 KB CLAUDE.md change sorts first: the code reaches part 1 (negative control: the old 50 KB slice held none of it)
│   ├── nightly-security-review.test.js # WORK-TODO #83: nightly-audit is deterministic (not a template) with the `audit` verb; against a REAL temp repo the model is given the real 24-hour diff, runs with no tools, one turn and an empty cwd that is not the clone, both dirs removed; a quiet day calls no model; the post lands in the security channel whoever asked; bulletin and follow-up kept; every failure (clone, model, empty review, post, no channel, refused bulletin) reaches ops; never throws
│   ├── security-review-state.test.js # The owner's 2026-12-07 rule on the REAL runNightlyReview over a real local origin: a second run on the same HEAD calls no model and says so (negative control: without the record it reviews again), a new commit is reviewed from the recorded sha only, a report that did not reach Slack is not recorded, an unknown sha falls back to 24 hours, a record that cannot be written is reported, and a non-sha never reaches git
│   ├── security-review-git.test.js # Tests for lib/security-review-git.js against REAL temp repositories: the 24-hour window (older commits and merges left out), the diff across the window, the initial-commit fallback, a non-repository is [], and a malformed repo is refused before git runs
│   ├── google-calendar.test.js # Tests for lib/integrations/google-calendar.js over a mocked googleapis client, run against the three-copy code before the 2026-10-05 collapse: each window, the request shape, the event shape, the all-calendars merge order, every failure is [], and the regression test that GOOGLE_REFRESH_TOKEN alone configures it
│   ├── code-review-pipeline.test.js # Tests for lib/code-review-pipeline.js (reviewTask, buildPrompt, validateOutput)
│   ├── code-review-pipeline-parts.test.js # WORK-TODO #10, B37: each pipeline part on its own against a REAL temp git repo: runCommand, Phase 1's reads and default test command, Phase 2's section order, Phase 3's changed files, per-file findings and a command with no test count not passing
│   ├── clone-lifecycle.test.js  # Tests for lib/clone-lifecycle.js (cloneRepo argv/`--` separators, assertValidTargetDir rejections, deploy-key paths, cleanupDir, export surface)
│   ├── undelivered-work.test.js # Tests for detectUndeliveredWork + processTask's delivery-gated cleanup (the regression guard for the three tasks lost to unconditional cleanup)
│   ├── preserved-clone-alert.test.js # Regression test for WORK-TODO #25: the preserved-clone alert names the container, the `docker exec` to reach the path, and that a recreate deletes the clone unless WORK_DIR is mounted, using the configured WORK_DIR
│   ├── dependency-install.test.js # Tests for lib/dependency-install.js: ecosystem detection (node ci-vs-install, python, none), every classification via an injected runner, AND the three outcomes produced for real — a real out-of-sync `npm ci` proving the HARNESS classification, a real `npm ci` then a failing `node --test` proving the CODE classification, and the same then a passing suite proving a pass
│   ├── python-phase3.test.js    # WORK-TODO #68, Phase-3 half: a REAL venv with pytest installed by the real install step (reaches PyPI; no skip), judged by the real validateOutput: a passing suite PASSED with its count, a failing one FAILED, only skips and no tests NOT a pass, the clone left clean (negative control: plain pytest dirties it), a venv without pytest and a clone with no venv RUNNER_ABSENT, node repos unchanged; plus the pytest summary shapes under the classifier
│   ├── task-result.test.js      # WORK-TODO #6: the result record takes its verdicts from their owners, the card and the text carry the same facts for every outcome (with a negative control), Slack block limits, and the log line carries the delivery verdict and never the body
│   ├── task-result-delivery.test.js # WORK-TODO #6, the posting half: a card through a REAL createWebClient client has its blocks redacted (a plain WebClient as the negative control), notify-owner posts the card for taskCompleted/taskFailed and re-posts its text when Slack refuses it, and the bridge-agent.js wiring (Phase 3 before the post, one validateOutput, the failure and interrupted paths)
│   ├── briefing-delivery.test.js # 2026-12-10, the owner's "no morning briefing": a no-repo task's output is posted in its source thread (shown in the channel when the bridge posted the task), a task_completed bulletin for a no-repo task wakes no watcher and records no commit quoted in its output, and a bot-posted bulletin notice answered NO_ACTION posts nothing (other replies still post: negative control). 8 of its 10 tests fail against the code before it
│   ├── python-venv.test.js      # Tests for lib/python-venv.js and the python path of installDependencies: venv first then the VENV interpreter runs pip (never system python3 -m pip), a venv that cannot be created is INSTALLER_ABSENT and pip never runs, the exclude keeps the clone clean (negative control: without it .venv shows in git status), and a REAL venv install of an empty requirements.txt
│   ├── backup-watch.test.js     # Tests for lib/backup-watch.js against status files written by the REAL scripts/backup-status.sh: fresh, stale, empty, missing, and THE silent-stoppage case (a fresh dump in a status file nobody refreshed); when it posts (on change, daily, on recovery); and the bridge-agent.js wiring
│   ├── dependency-install-scripts.test.js # THE guard that a scratch clone's npm install runs NO lifecycle script: real lib/dependency-install.js, real npm, a package whose pre/post/install/prepare scripts write a marker — absent after both the lockfile (`npm ci --ignore-scripts`) and no-lockfile (`npm install --ignore-scripts`) paths, present in a negative control run without the flag. Split from dependency-install.test.js for the 300-line gate
│   ├── bot-task-ledger.test.js  # WORK-TODO #81: the ledger on a temp file (fail closed, retention, no text stored, the in-flight race), the poll loop's isBridgePostedTask extracted from bridge-agent.js and replayed (a relayed task block is not run and is reported once), and THE disk walk that fails on any production chat.postMessage of a task message outside the ledger, with a negative control
│   ├── rate-limit-pause-wiring.test.js # The rate-limit pause wired (owner, 2026-12-06): which errors pause (RateLimitError alone or behind a failed fallback; not billing, timeout or other), the REAL processTask hub starting it after the failure is delivered with the message and its channel, a pause that fails to start posted, and the REAL poll sweep starting nothing while paused and re-running the stopped task through the intake once
│   ├── bridge-parts.test.js     # WORK-TODO #10 (2026-12-06): every lib module that says it moved out of bridge-agent.js is a declared part and every part is loaded from the root (with a negative control); the root is under 300 lines with no exception and holds only wiring; and behaviour of the real startPeriodic (timing, unref, a rejection logged), socket routing and the rate-limit pause
│   ├── llm-scratch-cwd.test.js  # WORK-TODO #82: THE disk walk that fails on any production runLLM/runWithFallback call with cwd WORK_DIR (negative control), and the two bridge-agent.js sites (a no-repo task, an ASK: answer) making and removing their own empty directory
│   ├── bridge-state.test.js     # Tests for lib/bridge-state.js (poll cursors, legacy migration, processed-task dedup; temp-dir CRUD)
│   ├── slack-client.test.js     # Tests for lib/slack-client.js (channel management, joinAgentChannels)
│   ├── function-size.test.js    # THE trigger for the organization rule (WORK-TODO #10, B34): every production function past 300 lines, parsed with @babel/parser, must be declared `single-concern` (with its one job) or `split-owed` (with its concerns and the batch); a declaration that no longer describes the code fails. Negative controls: a 301-line function, arrows, methods and nested functions are each caught
│   ├── conversation-builtins.test.js # WORK-TODO #10, B35: the hub keeps processConversation's order and channel rule (status, owner tasks, create channel only in #claude-bridge), unmatched text returns false, status still replies when the merge-state resolver throws, and approve posts through the bot-task ledger on a temp file (reject posts nothing)
│   ├── task-hub.test.js         # WORK-TODO #10, B36: processTask's hub requires and calls every spoke in step order and stays under 120 lines, and every lib/task-*.js moved out of it is a declared spoke; then the gate on a REAL lock file and queue (free start, a held lock refused and never released, endTask's verdict, a failed write posted, a non-terminal write refused), the max-turns retry's turns, and the no-repo temp dir made and removed outside WORK_DIR
│   ├── task-split.test.js       # WORK-TODO #94: on the REAL approval queue (temp file) with a fake decomposer: a person's complex task queues each subtask (parseable, same channel and agent) and posts the list in its thread, the parent ends completed with the post's verdict, a failed post reaches ops, at most 25, a parser-refused subtask named; a bot-posted or simple task is never split; atomic, one-part, no-answer and a throwing decomposer run the task whole; the temp cwd is always removed; the integration coordinator: one branch per repo subtask, a last subtask over exactly the queued branches, none for a task with no repo
│   ├── task-thread.test.js # WORK-TODO #16: the REAL hub, task-outcome and result card against a Slack double: one top-level ops post per task, its warning and card in the thread (the old top-level postToOps never called), the parent edited to completed/failed; a parent that cannot be posted sends everything top-level; the module on its own
│   ├── task-question.test.js # WORK-TODO #5: the REAL helper process against the REAL watcher with a Slack double: the owner's thread reply reaches the helper, a stranger's or a bot's does not, the question is escaped and mentions the owner, the timeout, the 3-question limit; only a code agent with a thread can ask (the live secretary as the negative control); the wiring in task-llm-run.js
│   ├── task-spokes.test.js      # WORK-TODO #10, B36: the other task spokes on their own: memory never throwing and the retry turns recorded, the executing agent's prompt surviving a failed data context, a result Slack refused recorded delivered: false AFTER the post with the row still running during it, a failure redacted and failed with its verdict, ACTION REQUIRED into the owner's inbox and the bulletin as the executing agent, a gate that did not run posted
│   ├── slack-channel-parts.test.js # WORK-TODO #10, B34: each part createSlackClient was split into tested on its own: the name rules with no client, and the operations and the startup join with a plain object as the client
│   ├── notify-rate-drain-parts.test.js # WORK-TODO #10, B38: each part of the notify-owner, email-rate-limiter and update-drain splits tested on its own: the core context and a dropped ops notice, truncateMiddle, the one checkBucket per bucket (reasons, only email starts the cooldown, the window ageing), the suppressed tally and summary, the marker on a temp file, and the drain messages
│   ├── slack-socket.test.js     # Tests for lib/slack-socket.js: THE guard for the additivity contract (every failure mode resolves inert instead of throwing), that a rejection message never echoes the token it rejected, that an outage reaches a human and a recovery does too, and that bridge-agent.js starts the connection AFTER the poll interval is armed and does not await it
│   ├── poll-wake.test.js        # WORK-TODO #4: a burst of message events in polled channels is ONE poll after the delay, an unpolled channel or no channel wakes nothing, the poll set is read per event, nothing throws, the handler passes on the channel id and never the text, and the bridge-agent.js wiring
│   ├── multi-channel-routing.test.js # Tests for multi-channel polling and agent routing (buildChannelsToPoll, per-channel cursors, TASK vs ASK routing)
│   ├── task-parser.test.js      # Tests for task parsing logic (includes create channel command, label anchoring, field rejection)
│   ├── task-parser-parts.test.js # WORK-TODO #10, B37: each task-parser part on its own: every field rule's value/refusal/nothing, conversationTurns, the parseTask hub collecting every refusal in order, message kinds, the ASK recognisers
│   ├── gitignore-publishable.test.js # THE guard that files which must never be publishable are ignored: it asks `git check-ignore --no-index` itself (not a regex over .gitignore) about one representative of each family — every copy of `.env`, editor swap files, `*.local` overrides, a hand copy of state under agents/shared/, the live WORK_DIR at work/ — with the tracked seeds (.env.example, the two agents/shared/ seeds) as negative controls, and asserts `git ls-files -c -i --exclude-standard` is empty. WORK-TODO #62
│   ├── git-identifiers.test.js  # Tests for lib/git-identifiers.js (repo/branch allowlists, injection payload rejection, message-vs-pattern agreement probed over every ASCII punctuation character)
│   ├── no-shell-execution.test.js # THE enumerating guard for the command-injection class: scans every non-test .js file in the repo for execSync/exec/shell:true and for shell APIs imported from child_process
│   ├── architecture-tree.test.js # THE enumerating guard for THIS tree: every .js file under lib/, lib/integrations/, bots/, scripts/, memory/, tests/ and every top-level entry point must appear in the Architecture block below, and every basename in the block must exist on disk
│   ├── source-walk.test.js     # Tests for lib/source-walk.js and THE regression test for the 2026-09-20 red run: lib/file-size-gate.js measure() survives a directory, or a file, removed mid-walk by another jest worker (both cases fail against the old loop). Also that a missing root throws, and a disk walk asserting no file in tests/ or lib/ re-derives its own walker or comment scanner outside tests/helpers/source-scan.js (WORK-TODO #36). Carries its own negative control
│   ├── file-size-gate.test.js # THE enumerating guard for the 300-line rule: green only when every over-limit file carries a recorded justification, red when a new one appears undeclared, and red when a declared entry has rotted. Carries its own negative controls, because both live assertions are "expect this list to be empty"
│   ├── timezone-explicit.test.js # THE enumerating guard for the "no dependence on the process timezone" class: every non-test .js file must name timeZone/timezone at each toLocale*String, Intl.DateTimeFormat and cron.schedule call, nothing may read process.env.TZ, and (since #76) no Date local-field read/write or multi-argument `new Date(y, m, d)` in production code, with negative controls
│   ├── zoned-calendar.test.js   # WORK-TODO #76: the zoned helpers in lib/time-format.js (both DST phases, both transition days, a 365-day round trip) and the store-day readers — local-date, pet-awareness, the standup weekday, the staff-task clock — run in REAL child processes under five TZ values, which must all give one answer. Negative control: the old local-field read differs between zones
│   ├── prompt-timestamps.test.js # WORK-TODO #89: formatPromptTime (both DST phases, unreadable values), buildTaskContext rendering history and active tasks in Toronto time with the zone named (the 2026-11-27 23:05Z failure is 6:05 PM, not 11:05 PM), and THE class guard: no prompt-building file interpolates a stored time field (`${x.completedAt}`, `${d.generatedAt}`) raw, with a negative control
│   ├── time-format.test.js      # Tests for lib/time-format.js at the boundary hour in both DST phases, and THE enumerating guards for #33 (no `toISOString().split('T')`/`.slice(0, 10)` day key in production) and #32 (no inline bulletin-timestamp rendering), each with negative controls. Also the staff-task regression: state written at 21:30 Toronto is still today's at 21:30 Toronto
│   ├── compose-hardening.test.js # WORK-TODO #27 (2026-12-08): docker-compose.example.yml carries no-new-privileges, cap_drop ALL with no cap_add, mem_limit 4g and a pids_limit, as LIVE keys, and still runs as 1000:100; negative controls: the old commented-out proposal fails every assertion, a cap_add is seen. Reads the example only; the box check closed #27 on 2026-12-08
│   ├── dependency-upgrade.test.js # The 2026-10-05 dependency move: the REAL @slack/web-api 8 client over an injected fetch still rejects with `err.data.error` (read at a dozen sites) and still redacts on the wire (an unguarded client as the negative control), and every production package in the lockfile admits the Node version the Dockerfile pins and the compose image's major (googleapis 180+ need Node 22), with negative controls
│   ├── digest-sections.test.js  # CHARACTERISATION of the morning digest text (an empty day and a full day, pinned line by line; run against the pre-split code before the 2026-10-05 split), that a throwing section is skipped, the helpers that moved with it, and lib/integrations/weather.js via a mocked https.get
│   ├── digest-failures.test.js  # Regression tests for WORK-TODO #31: an error that merely mentions a rate limit is not filed as one, and no digest line promises an automatic retry or re-queue that does not happen
│   ├── storefront.test.js       # Tests for bots/storefront.js (chat API, session management)
│   ├── storefront-hardening.test.js # WORK-TODO #87 through the real app: both public routes rate limited (and a global refusal posted once), customer text and every quote field escaped for Slack, a non-number price refused, no forged log line from a business name or a sessionId, CORS exact with no credentials and `*` ignored. 12 of its 14 tests fail against the pre-#87 storefront
│   ├── storefront-guards.test.js # bots/storefront-guards.js on its own, plus THE enumerating guard that no console line in bots/storefront*.js interpolates anything but logSafe(...) or a listed server value, with a negative control (the pre-#87 delivery line)
│   ├── untrusted-text.test.js   # Tests for lib/untrusted-text.js
│   ├── catalog-search.test.js   # Tests for lib/integrations/catalog-search.js (fuzzy matching: exact, partial, misspelling, no-match)
│   ├── holidays.test.js         # Tests for the facade lib/integrations/holidays.js (getTodaySpecialDates, the export surface)
│   ├── holidays-public.test.js  # Tests for lib/integrations/holidays-public.js (the Nager.Date client with https mocked, its cache, the Ontario filter). This and the two below were tests/holidays.test.js until 2026-11-08 (WORK-TODO #10 Wave T)
│   ├── pet-awareness.test.js    # Tests for lib/integrations/pet-awareness.js (the date list and its lookups)
│   ├── local-date.test.js       # Tests for lib/integrations/local-date.js (parseDate, formatDate)
│   ├── gmail.test.js            # Tests for lib/integrations/gmail.js (OAuth, email parsing, API)
│   ├── email-categorizer.test.js # Tests for lib/integrations/email-categorizer.js (categorization, rules)
│   ├── sqtools-alerts.test.js   # Tests for lib/sqtools-alerts.js: the observed SqTools subjects that the generic rules misfiled, every action kind, an unknown subject surfaced not dropped, cycle-count severity from the body (unknown is not zero), and the catalogue's own shape
│   ├── sqtools-alert-ids.test.js # WORK-TODO #93: ids sharing their first 6 characters are shown by their shortest unique prefix in the post, the buttons and `ASK: ack`, and typing it acknowledges (negative control: the shared 6 is refused); the daily Min Stock, Loyalty and below-zero subjects are recognised with or without the `Daily report` prefix
│   ├── sqtools-alert-buttons.test.js # Tests for lib/sqtools-alert-buttons.js against real state files: a button row per alert needing the owner, valued by its full id; each press records what the typed verb records and updates the post; THE per-occurrence property (a silenced alert is never re-sent, a new email with the same subject is posted with its own buttons); refusals write nothing; Slack block limits; and the bridge-agent.js routing
│   ├── sqtools-alert-ack.test.js # Tests for lib/sqtools-alert-ack.js against real state files: the post carries each alert's short id and the verb, list/silence/nag/close, every refusal writes nothing, a nag re-posts at most once per interval, close stops the day and nagging resumes the next Toronto day, a failed reminder is retried, an ack written while a post is in flight survives (fails without the re-read), and `ack <id> <action>` in an agent channel is refused rather than answered by a model
│   ├── sqtools-alert-intake.test.js # Tests for lib/sqtools-alert-intake.js against temp state files: posted once to the secretary with the next step, a failed post records nothing and is retried, the fallback channel says why, liveness mail posts nothing, the heartbeat-quiet report, the wiring (SqTools mail never reaches the generic categorizer; a failed intake escalates) and the secretary's briefing lines
│   ├── email-check.test.js      # Tests for lib/email-check.js: THE guard that an empty inbox and a failed check are distinguishable, that a failure escalates to a human, and that the module names no Gmail mutation API
│   ├── bulk-mail.test.js        # WORK-TODO #88: header and footer links, unsafe schemes dropped, `<`/`|` re-encoded, sender parsing, a personal email not bulk, and the real fetchRecentEmails attaching `bulk` over a fake mailbox
│   ├── mail-senders.test.js     # WORK-TODO #88 on temp ledgers: one entry per sender, an id counted once, a person never recorded, an unreadable ledger never overwritten, retention, the live file never written by a test; the `unsubscribe` list (order, escaping, foreign-host flag, footer warning) and `sender` verdicts (refusals write nothing, still-sending after two weeks); the table kinds; and the inbox check recording into it and escalating a ledger failure
│   ├── one-click-pinning.test.js # Nightly security review 2026-12-09: a rebinding name is resolved ONCE and the request is handed the checked address; one private answer refuses; the REAL pinnedPost reaches a local server under a `.invalid` name (negative control: an unpinned request does not); the special-range table; and a second `sender <id> unsubscribe` while one is in flight sends nothing
│   ├── memory-owner.test.js # Nightly security review 2026-12-09 on a temp vault: all four memory buttons and remember/forget refused for an allowlisted non-owner, a bot and no user (owner as the positive control); a button's id must be of its kind; Gmail sender authentication (SENT, DMARC, aligned DKIM; a foreign verdict, another domain or none refused); refuseText keeps codes, account numbers and credentials out of memory
│   ├── one-click-unsubscribe.test.js # WORK-TODO #29: from a real Gmail message through the real parser, ledger and verb: one POST of the RFC 8058 body to the header URL, marked unsubscribed, never sent twice; no List-Unsubscribe-Post is refused with nothing sent (negative control); a redirect or refusal recorded and not retried; a private address never contacted; a hung request bounded; every refusal rule
│   ├── email-check-quiet.test.js # THE guard that a routine scheduled inbox check posts nothing, and that silence never hides a broken or stopped check: a failure still escalates, the first check of each Toronto day posts a heartbeat (retried if its post failed), and an in-day gap is reported
│   ├── email-rules.test.js      # Tests the LIVE agents/email-monitor/memory/rules.json against synthetic reconstructions of the two emails flagged [vendor_deal/high] on 2026-10-01 (a Nextdoor job digest, a Square Cash Drawer Report), with positive controls for real deal subjects and a negative control showing the old body-wide substring rule hit both. Also the `match_in`/`whole_word` category options
│   ├── failure-visibility.test.js # THE guard that a terminal failure reaches a human and not only a container log: notifyOps posts and redacts, a scheduled job rejected with not_in_channel escalates, a rejected bulletin notification escalates, and bridge-agent's startup/Phase-3 handlers post rather than swallow
│   ├── catalog-new-items.test.js # Tests for lib/catalog-new-items.js on temp state files: baseline, new once, restored not new, new category, and that a failed read, an empty catalog and a corrupt state file are failures that record nothing
│   ├── square-catalog-api.test.js # Tests for lib/integrations/square-catalog-api.js over an injected request: cursor followed and URL-encoded, deleted objects skipped, created_at/categories/image_url mapped, the older category_id, a failed image listing tolerated and a failed item listing thrown
│   ├── social-http.test.js # Tests for lib/social-http.js: the token rides only in the Authorization header, a platform error and a timeout are SocialApiErrors whose message carries no token, a non-JSON 200 is an error, fetchBytes' size limit
│   ├── social-platforms.test.js # Tests for lib/social-meta.js, lib/social-gbp.js, lib/social-bluesky.js and lib/social-platforms.js over an injected fetch: each platform's request shapes, Instagram's container wait and refusal without a photo, Bluesky's 300-grapheme refusal and image upload, the Google token exchange and metric sums, unconfigured platforms skipped and named, one failure not stopping the others, and a failed read reported unavailable
│   ├── social-drafts.test.js # Tests for lib/social-drafts.js and lib/social-buttons.js on temp files: the prompt carries only the item's facts, a malformed answer is a failed draft, the buttons, THE publish-once property (a second press publishes nothing), nothing live returns the draft to pending, an unauthorized press does nothing, Edit and Reject, and the bridge-agent.js routing
│   ├── social-insights.test.js # Tests for lib/social-insights.js and lib/social-daily.js: snapshot retention, the weekly digest's lines (follower change, best post, unanswered comments, regulars, Bluesky gained/lost, Google reviews and week), an unreadable source never zero, and the daily run's steps, the draft cap, the Monday digest and failure reporting
│   ├── email-rate-limiter.test.js # Tests for lib/email-rate-limiter.js (sliding window, cooldown, flood protection)
│   ├── email-sanitizer.test.js  # Tests for lib/integrations/email-sanitizer.js (prompt-injection detection and stripping)
│   ├── llm-metrics.test.js      # Tests for lib/llm-metrics.js (verdict recording, getStats, retention)
│   ├── staff-tasks.test.js      # Tests for lib/staff-tasks.js (assignments, escalations, daily tasks)
│   ├── bulletin-board.test.js   # Tests for lib/bulletin-board.js (inter-agent communication)
│   ├── bulletin-types.test.js   # THE enumerating guard for the bulletin stream's type vocabulary: every type an agent WATCHES and every type production code POSTS must be one postBulletin accepts, both enumerated from disk. It exists because `customer_interaction` was watched by two agents and is not a valid type, so those watches could never fire and nothing failed. Also pins what the stream carries. Carries its own negative controls
│   ├── bulletin-watcher.test.js # Tests for lib/bulletin-watcher.js (watcher matching, ASK fan-out, per-agent rate limiting)
│   ├── weekly-critique.test.js  # BEHAVIOUR tests for lib/weekly-critique.js: that it resolves to the JESTER rather than the caller's agent (the post lands in his channel even when the bridge invoked it, on his provider, billed to his metrics id), that the call is one shot with no fallback and an empty temp cwd removed in a finally, that a thin week calls no model at all, and that every failure is reported with nothing posted
│   ├── weekly-critique-gating.test.js # THE guard that the jester cannot gate anything, split from the behaviour suite so it is citable on its own: a source walk asserting the module names no state-mutating API (its only fs calls are mkdtemp and its own rm), a disk walk asserting exactly ONE production file calls runWeeklyCritique, a second asserting the task name is declared in exactly the catalogue and the command table, and an assertion that both consumers use the verdict only to choose what text to say. Carries its own negative controls
│   ├── retro-highlights.test.js # WORK-TODO #14: the retro's milestone bulletin records what each agent said (capped), and story-bot's context renders the latest retro's highlights; a milestone without them (the old shape) and a kickoff add no retro section. Real watercooler and bulletin board on a temp file
│   ├── watercooler.test.js      # Tests for lib/watercooler.js (standup orchestration, agent flow)
│   ├── task-queue.test.js       # Tests for lib/task-queue.js (queue persistence, auto-update coordination)
│   ├── task-queue-lifecycle.test.js # THE guard that the LIVE task path drives the queue state machine: extracts the lifecycle from bridge-agent.js's source and replays it against a real queue (a module-only test cannot see an unreachable path) Its PM2 check reads every task-queue file (B28)
│   ├── task-delivery-signal.test.js # THE guard that a finished task is a DELIVERED task. Two halves: a source walk over the three task endings (lib/task-outcome.js since B36: success/failure/interrupted) asserting the result post PRECEDES the terminal queue write and that the lock is released only after all of them — the ordering held before this suite but was incidental, and an incidental ordering is what lib/update-drain.js would have been gating a restart on; and a replay against a REAL TaskQueue proving the verdict is durable, that a caller recording nothing gets an explicit `delivered: false` rather than an optimistic default, and that a completed task whose post FAILED is distinguishable from one whose post landed. Carries its own negative controls
│   ├── task-rerun-guard.test.js # THE guard for WORK-TODO #23: the poll loop marks a TASK: message processed between the enqueue and processTask, so a task killed mid-run is not re-read and re-run on the next poll (a loop under `restart: unless-stopped`). Reads the TASK: branch from bridge-agent.js's source, because the property is an ordering. Carries its own negative controls
│   ├── task-state-divergence.test.js # THE guard for #72's reporting half: every lock/queue write failure on the task path (lock acquire, markRunning, and endTask's terminal write for complete, fail and interrupt) posts describeTaskStateDivergence with the right kind to #sqtools-ops rather than only logging, and every task ending writes through endTask. Reads lib/task-state-gate.js and lib/task-outcome.js (since B36). Carries its own negative controls
│   ├── task-work.test.js        # Tests for lib/task-work.js against a REAL bare origin and clone (unchanged, committed-unpushed, pushed feature branch with no local tracking ref, unreachable remote), TaskQueue.recordWork leaving status and delivery byte-identical, and the bridge-agent.js wiring (base sha after the clone, work recorded before cleanup, rendered in the status reply)
│   ├── merge-state.test.js      # Tests for lib/merge-state.js against a REAL bare origin: a merged commit reads merged, a pushed unmerged branch reads not on main yet and flips after a later merge, an unreachable remote is unknown (never not-merged), a refused repo name or non-hex head never reaches git, and the bridge-agent.js status-reply wiring
│   ├── task-queue-delivery-invariant.test.js # THE guard for WORK-TODO #74: no TaskQueue writer leaves a TERMINAL row without a delivery verdict. Since 2026-11-12 (B28) a source walk over EVERY file TaskQueue is assembled from (tests/helpers/task-queue-sources.js), and over every prototype method by its own source, asserts every method writing a terminal status calls normalizeDelivery() and that the only null-verdict writers are enqueue and _startRunning, plus a replay driving every terminal transition with no verdict. So auto-update's undelivered-row branch stays unreachable by invariant, not by accident. Carries its own negative controls
│   ├── task-decomposer.test.js  # Tests for lib/task-decomposer.js (complexity analysis, decomposition, agent routing). Carries B37's regression test: a subtask's dependency names the id of the subtask it depends on
│   ├── task-decomposer-parts.test.js # WORK-TODO #10, B37: each decomposer part on its own (complexity, routing over a mocked registry, the dependency graph, a subtask message round-tripping through parseTask, the answer parser)
│   ├── security-followup.test.js # Tests for lib/security-followup.js (finding parsing, task generation)
│   ├── approval-queue.test.js   # Tests for lib/approval-queue.js (queueing, approval/rejection, commands)
│   ├── update-verifier.test.js      # Tests for lib/update-verifier.js (entry-point syntax gate, planRestart)
│   ├── auto-update-restart.test.js  # Tests for the exit-based self-update: one per guard (a)-(d)
│   ├── redact-secrets.test.js   # Tests for lib/redact-secrets.js (value-driven and pattern-driven scrubbing)
│   ├── slack-redaction.test.js  # THE enumerating guard for WORK-TODO #30: a client from lib/slack-web.js redacts every chat.* post (spied on the REAL @slack/web-api apiCall, with a plain WebClient as the negative control), and no production file constructs a client any other way, requires @slack/web-api, or posts through a raw apiCall. Also the #21 logger and the postText/sendDM contract
│   ├── review-findings.test.js  # Tests for lib/review-findings.js and validateOutput's verdict. THE guard that recurrence is answered by rule identifier and not by prose: it asserts two renderings of one rule are different strings AND the same finding
│   ├── test-verdict-counted-run.test.js # WORK-TODO #84: a run that printed a test count is judged by the count, so `ENOENT` in a passing run's log is PASSED and in a failing one FAILED; ENOENT with no count, a spawn ENOENT and `jest: not found` stay runner_absent (negative controls)
│   ├── test-gate-honesty.test.js # THE enumerating guard for "a test invocation that can report a pass without running assertions": classification case-by-case against real runner output, plus a disk walk asserting every test-command site routes through lib/test-verdict.js, with negative controls
│   ├── toolchain-support.test.js # THE enumerating guard that the SUPPORTED TOOLCHAINS table in CLAUDE.md describes what lib/dependency-install.js actually detects: it reads detectEcosystem's OWN source for every `ecosystem:` name and every manifest filename it tests for, and fails when one has no row in the table — so an ecosystem added to the code without a declared image status is a red test, not a silently stale list. Also fails when the table claims an ecosystem the code cannot detect. Carries its own negative controls
│   ├── task-lock.test.js            # Tests for lib/task-lock.js (acquire/release, staleness, legacy + unparseable lock formats)
│   ├── auto-update-defer.test.js    # Tests the deferral gate: defers while a task holds the lock, releases a stale one, escalation bound. Also DRAIN-ONE's updater half: the marker is written before the deferral decision (so it covers the apply window too), cleared before the exit and on every abort path, and — THE task-0 assertion — a `completed` queue entry whose DELIVERY is not yet recorded still defers, while the same entry with a recorded verdict lets the update proceed
│   ├── auto-update-gate.test.js     # WORK-TODO #17: checkForUpdates with an injected gate: red never pulls and is not retried, green fast-forwards to EXACTLY the gated sha before the exit, a gated commit is not gated twice, a moved main is not judged, the marker is cleared during the gate, and in-process work (#71) defers
│   ├── update-gate.test.js          # Tests for lib/update-gate.js against REAL git (a temp deploy tree): the exact commit checked out, green only with 0 skipped, a failing suite / absent runner / failed install each red at its stage, a moved main never judged, the scrubbed env (no token, a temp WORK_DIR), a non-hex commit never reaching git, and a timeout killed
│   ├── owner-inbox.test.js          # WORK-TODO #96 phase 1 on a temp store with a Slack double: dedup (a key carded once, a decided key never again), the ping rules (4 h gap, night hold in both DST phases, critical skips the gap), the batch DM and its cap, approvals carded and closed when decided by a typed verb, card text escaped, a failed delivery posted to ops, the HIGH digest offering notices instead of posting them (an unwritable inbox falls back to the ops digest), and `ping`
│   ├── owner-inbox-buttons.test.js  # WORK-TODO #96: the REAL inbox buttons: Approve posts the task through the bot-task ledger once (a second press does nothing), a stranger changes nothing, Reject, Done, Snooze and its return, Approve on a notice refused, and the socket routing inbox presses first
│   ├── high-digest.test.js          # WORK-TODO #37: lib/high-notices.js on a real temp file; the digest posts before it marks (a failed post keeps the notices), proposals reach the approval queue as parseable TASK messages and a field label in one is refused, the secretary is asked with no tools and one turn or not at all; notify-owner's HIGH records, and posts at once when it cannot (the old `return true` as the negative control)
│   ├── definition-branch.test.js    # WORK-TODO #51 and #47 against a REAL bare origin: a new branch holds exactly the pushed commit and main is untouched, an existing branch is refused (no force), paths outside agents/ and a bad branch never reach git, and the provider switch's plan (pinned kept, already-there unchanged, one-line edit) and verdicts
│   ├── update-state.test.js         # lib/update-state.js against a REAL state file: every `state.<key> =` the cycle writes (read from the writers' source, with a negative control) is in STATE_KEYS and survives a save/load, and THE regression for the dropped gatedCommit: two real checkForUpdates cycles with a green gate and a busy bridge run the gate once
│   ├── self-deploy.test.js          # Tests for lib/self-deploy.js: off at 0, off and reported when LOCAL_REPO_DIR names another checkout, one cycle at a time with the gate and the busy view passed, a throwing cycle reported; and the bridge-agent.js wiring
│   ├── ask-drain.test.js            # WORK-TODO #71: a model question is refused only while an update is pending, built-in commands still answer, and both conversation paths in the poll loop check it before processConversation (read from source)
│   ├── task-lock-refusal.test.js    # WORK-TODO #72: the start rule, `ASK: lock` / `lock clear` on a REAL lock file and TaskQueue, and processTask's wiring (check before acquire, refusal thrown inside the try, only an owned lock released) read from source
│   ├── update-drain.test.js         # Tests lib/update-drain.js AND THE GUARD that the poll loop actually refuses: since 2026-12-06 it drives the REAL lib/poll-task-intake.js and lib/dispatch-drain.js against the real marker file (a source walk over bridge-agent.js before), asserting the drain is consulted BEFORE the enqueue, that a refusal is posted in the channel it was typed in, marked processed so it is not re-refused every poll, escalated when the refusal itself cannot be posted, and never falls through to being queued or run. Also that the check degrades OPEN — a throw accepts dispatches, because refusing everything forever is worse than the race and looks identical to a dead bridge. Carries its own negative controls
│   ├── task-agent-identity.test.js  # THE guard for WORK-TODO #38: a TASK: executes as the agent it was addressed to. It extracts processTask's agent resolution from bridge-agent.js's SOURCE and replays it against every declared agent record, asserts the poll loop hands processTask the same `channelAgentConfig` it already hands processConversation, and enumerates the seven identities that must follow the resolved agent (provider, persona, model, metrics id, bulletin stream, bulletin voice, working memory) plus the one that deliberately does not (the owner's ACTION REQUIRED inbox). Carries its own negative controls
│   ├── bridge-agent-scope.test.js   # AST scope guard: catches `X is not defined` in bridge-agent.js
│   └── silent-drop-logging.test.js  # Tests for describeSkipReason + the poll loop's skip logging
├── docs/
│   ├── EXECUTOR-CONTRACT.md # THE standing contract every dispatched executor reads first
│   ├── AGENTS.md            # Agent registry and memory tier documentation
│   ├── AUTONOMOUS-LOOP-DESIGN.md # THE design of record for the closed task loop: dispatch -> work -> review -> merge on green -> suite against main -> next. Owner-made decisions with their reasoning (merge gate, post-merge suite, halt-don't-heal, bounded rework lineage, preemption), plus the four prerequisites — the fourth (merge-state knowledge) exists since 2026-11-08 as an on-demand check (lib/merge-state.js), and nothing polls it, which is why nothing is wired
│   ├── DISPATCH-AND-BATCH-MODEL.md # A PROPOSAL, nothing built: the operator's nightly batch cycle across the estate, as decided 2026-09-20. ONE dated integration branch per batch, cut from main, built by MERGING (never rebasing — a rebase keeps the `Closes` body and destroys the SHA that cites it), gated ONCE, reviewed and merged in the morning, then DELETED; the batch holds a LOCK on main and abandoning it is cheap because the source branches are durable; ONE code-change dispatch in flight per repo; work skewed toward what verifies by READING; a bisect capped at THREE drops. THE CONSTRAINT is the operator's review time. Distinct from AUTONOMOUS-LOOP-DESIGN.md, which it cites rather than restates: that is a machine loop in one repo with no human at the gate, this is a human-gated cycle across three. Carries the finding that the bridge cannot run two dispatches at once at all (bridge-agent.js:1867) and that "verified" means different things in the two repos
│   ├── COMMAND-SURFACE.md   # THE design of record for the command surface: why there are exactly TWO slash registrations (each one is a manual step in the Slack app configuration and, for a public repo, a setup instruction someone else must follow), the `/jt` namespace whose verb table is the single source, and every verb in three groups — ready, blocked on a deterministic implementation, blocked on durable state. Carries the channel-as-routing-accident defect (a verb typed in an agent channel is answered by a model as conversation, bridge-agent.js:1298) and the two operations that are NOT commands because the container has no route to the host's container runtime. It describes INTENT; CLAUDE.md -> Built-in Commands describes what is registered
│   ├── CANONICAL-HELPERS.md # THE map of behaviour implemented in more than one place: every site with file:line, each pair marked IDENTICAL / EQUIVALENT / DIVERGENT, and the proposed extraction order. A DIVERGENT row is a defect and carries a WORK-TODO number
│   ├── WIRING-AND-SEAMS.md  # Entry points, what is actually wired, bridge-agent.js extraction seams
│   ├── CONFIG-SURFACE-AND-REBUILD.md # Config surface inventory and the rebuild path
│   ├── COURIER-INTAKE.md    # Courier intake page and delivery quote API documentation
│   ├── INTEGRATION-SPEC.md  # SqTools API integration specification and security requirements
│   ├── SMS-INTEGRATION.md    # SMS integration spec: httpSMS (primary), Twilio (fallback/voice)
│   ├── STOREFRONT-WIDGET.md  # Storefront chat widget documentation and embedding guide
│   ├── SOCIAL-MEDIA-DESIGN.md # Social Media Manager agent design and content strategy
│   ├── STORY-BOT-DESIGN.md   # Story Bot agent design (was missing from this tree until 2026-09-16)
│   ├── MARKETING-AGENT-DESIGN.md # Marketing agent design (was missing from this tree until 2026-09-16)
│   ├── SECRETARY-PHONE-DESIGN.md # Secretary phone/voice design (was missing from this tree until 2026-09-16)
│   ├── EMAIL-MONITOR-DESIGN.md # Email Monitor agent design (was missing from this tree until 2026-09-16)
│   ├── STATE-AND-MEMORY-DESIGN.md # A DESIGN, nothing built: the declared/learned split (a tracked file may be a SEED or a DEFAULT, never the live value of anything a person changes on the box), the rule that decides which stores go in a database and which stay files (with two deliberate counter-examples), the four constraints addressed, the schema as what-is-stored-and-why, the provisioning list — and the memory model: one append-only shared record, summaries as VIEWS that name their window and their sources, a computed spine under a written layer, promotion computed rather than judged, standing rules with origin and supersession history, and a read-only `memory` verb that is buildable before any of it
│   ├── CAPABILITY-AND-ISOLATION-DESIGN.md # A PROPOSAL over a REPORT. The report: `permissions` and `denied` are read by NO production code and validated against no vocabulary, so the capability layer is documentation that looks like configuration; the mail integration cannot scope a fetch by label at all (q is hardcoded 'in:inbox', users.labels.list is called nowhere); and lib/redact-secrets.js constrains credentials, never customer data. The proposal: three layers (remit / capability / rules, only the third editable from Slack), an INVERTED capability that names an emission SHAPE over a closed enumerated vocabulary, and the rule-cannot-widen-capability property held by a grammar in which the widening sentence is not expressible. Names the exfiltration exploit and the design rule it produces — no agent holds both a mail credential and a production data path — and flags the privacy consequence without deciding it
│   ├── KNOWLEDGE-BASE-PROPOSAL.md # A PROPOSAL, nothing built: a business wiki staff and agents both read, one file per subject with the answer at the top and the reasoning below. Argues for a SEPARATE PRIVATE repo (this one is going open source and a wiki carries vendor terms, margins and staff matters), names the reader (storefront, planned, declares #store-inbox) and the trigger, and carries the constraint that decides it: cloneRepo clones over ANONYMOUS HTTPS and only configures the deploy key afterwards for pushing, so a private repo cannot be read today. Says plainly that vendor costs are a SqTools query, not a document
│   └── JESTER-DESIGN.md      # THE design of record for the jester agent: what he can actually see (established from code — no Slack history, a depth-1 clone with no repo history, a 24-hour task queue), the computed digest he is given instead of a transcript, and WHY he gates nothing. Answered WORK-TODO #53's third gap; the first, the `#jester-agent` channel, the owner created 2026-09-15
├── package.json          # Dependencies and npm scripts
├── CLAUDE.md             # Project rules and documentation (this file)
├── README.md             # Project overview
├── COMMANDMENTS.md       # Non-negotiable rules, prepended to every task prompt
├── WORK-TODO.md          # The backlog: flat, one ### heading per OPEN item, stable numeric IDs never reused, closed items purged (git history + the `Closes <ID>` commit body are the record), index regenerated from the headings. Counts are commands, not figures: `grep -cE '^### [0-9]+[a-z]?\. ' WORK-TODO.md`
├── Dockerfile            # THE jt-agent image (WORK-TODO #70, closed), live as `jt-agent:local` since 2026-11-09: node:26.13.1-bookworm (Dependabot bumps it) and the newest @anthropic-ai/claude-code at build (`docker build --pull --no-cache`; unpinned 2026-11-09, owner's newest rule), python3-venv installed once (#68). Copies nothing in — the code is the bind-mounted checkout and the credentials stay in the env_file. The build command (with the QNAP `DOCKER_CONFIG` workaround) is in its header
├── .dockerignore         # Excludes the whole build context, because the Dockerfile copies nothing — so .env and .deploy_key are never sent to a build
├── docker-compose.example.yml # The deployment definition, off-box. Reproduces the live compose captured 2026-09-14 (untracked and now gitignored on the NAS) and carries the proposed container hardening as commented blocks — see docs/CONFIG-SURFACE-AND-REBUILD.md Step 7.7. No secret belongs in it; credentials live only in the off-repo env_file
├── .gitattributes        # Line-ending normalization (* text=auto eol=lf) - stops CRLF corruption
└── .gitignore            # Git ignore rules (node_modules, .env, .claude-home/, *.bak, etc.)
```

---

## Security

• GitHub branch protection MUST be enabled on main for all repos: block force pushes, prevent deletion
• Dependabot (`.github/dependabot.yml`): npm packages and the Dockerfile base image, weekly on Mondays, every update not only security ones (the owner's rule: newest version of everything). Minor and patch releases arrive grouped, one PR per ecosystem; a major comes alone
• Bot only processes messages from ALLOWED_USER_IDS
• A message posted by the bot itself skips the allowlist only for a `TASK:` the bridge recorded posting (`lib/bot-task-ledger.js`, WORK-TODO #81); relayed text (emails, alerts, task output) never runs as a task. A task with no `REPO:` and every `ASK:` answer run in an empty temp directory of their own, never in `WORK_DIR` (#82). Guards: `tests/bot-task-ledger.test.js`, `tests/llm-scratch-cwd.test.js`
• Never log or post tokens, API keys, or .env values
• **Claude tools are per agent (since 2026-11-07, `lib/agent-tools.js`).** Only an agent whose definition declares `claude-code` (bridge, code-bridge, code-sqtools) runs with `--dangerously-skip-permissions` (required for non-interactive CC; mitigated by: max turns cap, timeout, user allowlist, branch protection). Every other run is `--restricted --strict-mcp-config --tools <list>`: no shell, file tools confined to the working directory, and for the agents that read email or talk to customers no tools at all. Guard: `tests/agent-tools.test.js`
• NEVER run git push --force or git branch -D on main
• NEVER delete or overwrite .env files on the Pi

### External API Integration Security
See [docs/INTEGRATION-SPEC.md](docs/INTEGRATION-SPEC.md) for SqTools API security requirements including:
• API key authentication (X-API-Key header)
• Rate limiting (60 req/min per key)
• IP allowlist (127.0.0.1 only by default)
• Read-only access, no write operations without approval
• Response sanitization (no stack traces, internal paths, or DB details)

### Required Slack Scopes
The bot requires these OAuth scopes at [api.slack.com/apps](https://api.slack.com/apps):
| Scope | Purpose |
|-------|---------|
| `channels:history` | Read messages from public channels |
| `channels:read` | List and find channels by name |
| `channels:manage` | Create channels and set topics |
| `channels:join` | Join the bot to channels |
| `chat:write` | Post messages to channels |
| `reactions:write` | Add emoji reactions to messages |
| `reactions:read` | Check if messages have been processed |
| `users:read` | Resolve user IDs |

**Socket Mode is not a bot scope.** It needs an **app-level** token with the `connections:write` scope (Basic Information -> App-Level Tokens), plus Socket Mode enabled under Settings -> Socket Mode. That token is `SLACK_APP_TOKEN`; it is separate from `SLACK_BOT_TOKEN` and is not listed in the bot-scope table above because it is not a bot scope. Absent it, the bridge runs normally on the poll loop.

If the API returns `missing_scope` error, the log will show: `Missing Slack scope: <scope>. Add it at api.slack.com/apps`

### Required Google OAuth Scopes
When using OAuth (not service account), the refresh token must be generated with these scopes at [console.cloud.google.com](https://console.cloud.google.com):
| Scope | Purpose |
|-------|---------|
| `https://www.googleapis.com/auth/gmail.readonly` | Read emails for morning digest and inbox triage |
| `https://www.googleapis.com/auth/calendar.readonly` | Read calendar events for daily briefings |
| `https://www.googleapis.com/auth/analytics.readonly` | Read Google Analytics data for marketing reports (future) |

**Generating a refresh token with multiple scopes:**
```bash
# Use the OAuth Playground or a script to request these scopes together:
SCOPES="https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/analytics.readonly"
```

**Note:** A single `GOOGLE_REFRESH_TOKEN` can cover multiple scopes if generated with all required scopes during the OAuth consent flow. The same token works for both Gmail and Calendar integrations.

---

## Code Review Pipeline

When a task has a REPO field, `bridge-agent.js` runs a 3-phase pipeline via `lib/code-review-pipeline.js`:

**Phase 1 — Review (before executing)**
- Reads `CLAUDE.md` and `COMMANDMENTS.md` from the cloned repo
- Reads `package.json` for test scripts and dependencies
- Lists all JS files in the repo (excluding node_modules)
- Checks `git log --oneline -20` for recent changes
- Searches for relevant existing code by keyword to surface patterns
- Returns context object with all codebase information

**Phase 2 — Execute (enriched prompt)**
- `buildPrompt()` assembles the full prompt in this order:
  1. COMMANDMENTS.md content
  2. Agent system_prompt (personality)
  3. Production warning (if applicable)
  4. CLAUDE.md rules from cloned repo
  5. Memory context (task history)
  6. Bulletin context (recent agent bulletins)
  7. Repo structure (JS file list)
  8. Recent git history
  9. Relevant existing code snippets
  10. Skill template content (if SKILL: specified)
  11. Execution plan metadata
  12. Original task instructions
  13. Quality checklist (LOGIC CHANGE, npm test, no console.log, env var docs)
- Claude gets the FULL context, not just raw task instructions
- Falls back to basic prompt if pipeline throws

**Phase 3 — Validate (after executing, BEFORE the result is posted)**
- Runs the repo's test command in the cloned repo: the npm test script for a node repo; for
  a python repo (lib/dependency-install.js `detectEcosystem` says python) the venv's
  `.venv/bin/python -m pytest -p no:cacheprovider` with `PYTHONDONTWRITEBYTECODE=1`, so the
  run leaves the clone clean (`lib/python-test-command.js`, WORK-TODO #68, 2026-11-12).
  Either way the run is classified by `lib/test-verdict.js`, which reads jest, mocha,
  `node --test` and pytest summaries; a pytest that is not installed in the venv, or a clone
  with no venv, is `runner_absent`
- Checks changed files for LOGIC CHANGE comments
- Warns about `console.log` in non-test files
- Its verdict goes on the **task result card** (below). Separately, a gate that did not run
  or failed posts its output tail to `#sqtools-ops`, and advisory warnings are posted. The
  separate green "Code review passed" post was removed on 2026-11-12: the card says it

**The task result card (WORK-TODO #6, 2026-11-12).** Every task ending — completed, failed,
interrupted, stopped at max turns — is one record built by `lib/task-result.js`
`buildTaskResult`: the outcome, repo and requested branch, the branch and head the clone
ended on, commits added and files changed (`lib/task-work.js` `describeWork`), the Phase-3
test verdict (`validateOutput`'s `testRun`, never re-parsed), engine, elapsed time, the
source link and the output or error. `notifyOwner.taskCompleted`/`taskFailed` post it to
`#sqtools-ops` (since 2026-12-08, WORK-TODO #16, as a reply in the task's one thread there,
whose parent line is edited to the outcome; `lib/task-thread.js`). **Since 2026-12-10 a task with no `REPO:` also posts its output where it was asked for** (`lib/task-followups.js` `postResultInSource`): a reply to the source message, also shown in the channel when the bridge posted the task (the secretary's 07:00 briefing lands in `#secretary-inbox`); after #16 its only copy had been inside the ops thread. Its `task_completed` bulletin wakes no watcher, and a bulletin notice an agent answers with `NO_ACTION` posts nothing. Since 2026-12-08 (WORK-TODO #5) a code agent's task can also ask the owner a question in that thread and wait for his reply (`lib/task-question.js`, `scripts/ask-owner.js`) as a Block Kit card through `lib/slack-web.js` `postBlocks`, with a `text`
fallback carrying the same facts (`resultFacts()` feeds both renderers;
`tests/task-result.test.js` compares them). The interrupted notice is the same record as
text. The delivery verdict is known only after the post, so it goes on the queue row (as
before) and into one `[task-result] {...}` log line per task, which carries every fact and
never the output.

### Task Deduplication

`agents/shared/processed-tasks.json` (gitignored) stores processed Slack message timestamps.
- Loaded on every startup
- Checked before processing any TASK: or ASK: message
- Written for a `TASK:` after it is enqueued and **before** it runs, so a task killed
  mid-run is not re-read and re-run on the next poll (WORK-TODO #23, 2026-10-02;
  guard `tests/task-rerun-guard.test.js`); for an `ASK:`, after it is answered
- Entries older than 7 days cleaned up on startup
- Prevents re-processing old messages after container restarts

### Scratch Clone Lifecycle

Each repo task is executed in a fresh scratch clone under `WORK_DIR`
(`cloneRepo`, configured to push via the deploy key). `processTask`'s `finally`
block used to delete that clone unconditionally — so when a push never landed
(a READ-ONLY clone, or a failed push), the agent's commits lived only in the
clone and cleanup erased them. Three tasks were lost this way.

**Dependencies install before the LLM runs (`lib/dependency-install.js`, WORK-TODO
#61).** Right after `cloneRepo`, `processTask` calls `installDependencies(taskDir)`.
Without it, Phase-3's test command ran in a clone with no `node_modules`: `npm test`
exited 127 (`jest: not found`), `lib/test-verdict.js` scored it `runner_absent`, and the
gate could only ever report that — every repo dispatch's verification was vacuous. The
step detects the ecosystem (a `package.json` → `npm ci` with a lockfile, else
`npm install`, **both with `--ignore-scripts` since 2026-10-02**, so no lifecycle script
from the branch or its dependency tree runs at install time — the branch's own tests still
run in Phase 3 with full reach; a `requirements.txt`/`pyproject.toml`/`setup.py` →
`python3 -m pip`, which has no equivalent switch) and runs it. **The bridge's own tooling (node, npm, jest, the Claude CLI) is NOT installed
here** — the CLI is baked into the image (`Dockerfile`, since 2026-11-09) and the start
command runs the bridge's own `npm ci`; a *target* repo's
deps cannot be baked because the bridge dispatches to arbitrary repos, so they install
into the clone that owns them. **An install failure STOPS the dispatch before any code is
written**, reported as a HARNESS failure (`INSTALL_FAILED`/`INSTALLER_ABSENT`/`TIMED_OUT`)
distinct from a CODE failure (tests ran and failed) — an agent that cannot install can
still write a branch it cannot verify, which puts the owner back to merging on a claim. A
repo with no recognised manifest installs nothing and proceeds (research/audit tasks).
Bounded by `INSTALL_TIMEOUT_MS`, separate from `TASK_TIMEOUT_MS` so a hung install cannot
eat the turn allowance. **Python is detected and attempted, and this image cannot serve
it: `python3` is present but `pip` is absent** (operator-supplied, 2026-09-20 — see
"Supported toolchains" immediately below). Every python dispatch therefore fails as
`INSTALLER_ABSENT`, a clear refusal, never a silent skip. End-to-end python remains
UNVERIFIED: no python repo is cloned in any test here, and the deployed image is off-box.
**Since 2026-10-04 (B6, #68) a python clone installs into a venv inside the clone**
(`lib/python-venv.js`: `python3 -m venv .venv`, then `.venv/bin/python -m pip install …`;
`.venv/` goes in the clone's `.git/info/exclude` so the clone does not read as undelivered
work). PEP 668 is in force on the image, so a system-wide install would refuse even with
pip. On the pre-2026-11-09 image the venv step itself failed (no `ensurepip`) and was reported as
`INSTALLER_ABSENT`; the tracked `Dockerfile` (#70) adds `python3-venv`, which supplies
it, and has been the live image since 2026-11-09, so a venv can now be created. Since
2026-11-12 Phase 3 runs a python clone's tests with the venv's pytest and classifies them
like any other suite (`lib/python-test-command.js`); pytest itself is installed only when
the repo declares it.

#### Supported toolchains — a STATED list, because an unstated one drifts

**The bridge installs a scratch clone's dependencies with whatever is baked into the
`jt-agent` image, and that image serves exactly one ecosystem today.** The list is stated
rather than left implied because the failure it prevents is not "a dispatch refuses" — a
refusal is correct and loud — it is a toolchain that is *present but different from the
one the target repo runs on*, which produces a green here that is not a green on the box.
That is the same class as a Postgres-major mismatch.

| Ecosystem | Manifest (`detectEcosystem`) | Installer | Status in the `jt-agent` image |
|-----------|------------------------------|-----------|--------------------------------|
| **node** | `package.json`; a `package-lock.json` or `npm-shrinkwrap.json` selects `npm ci` over `npm install` | `npm` | **SUPPORTED.** node and npm *are* the image (the Dockerfile's node base) |
| **python** | `requirements.txt`, `pyproject.toml`, `setup.py` | `python3 -m venv .venv`, then the venv's `python -m pip` | **NOT SUPPORTED.** Since 2026-11-09 the image has `python3-venv`, so the per-clone venv and its pip can be created, and since 2026-11-12 Phase 3 runs the venv's pytest; no python repo has been dispatched to end to end and its pins are not named. WORK-TODO **#68** |
| **`none`** *(anything else)* | no recognised manifest | nothing is run | **NOT DETECTED.** Nothing is installed and the task proceeds — the research/audit and no-dependency case, not a refusal |

**The python row is operator-supplied and dated, not regenerable from a checkout.**
On 2026-09-20, on the NAS:

```bash
docker exec -i jt-agent sh -c 'python3 -m pip --version'
# /usr/bin/python3: No module named pip
```

Re-run that command to re-establish it; nothing in this repository can.

**Anything not on the list refuses loudly, and that is the design, not a gap.**
`lib/dependency-install.js` classifies an absent installer as `INSTALLER_ABSENT` — a
HARNESS failure that stops the dispatch **before** the LLM writes anything, distinct from
the repo's own tests failing. The table and the code agree by test, not by prose:
`tests/toolchain-support.test.js` reads `detectEcosystem`'s own source and fails when an
ecosystem name or a manifest filename appears there without a row here.

**Why "supported" is a stronger claim than "the binary is present".** The estate is three
repos — two node (`jtpets/slack-agent-bridge`, `jtpets/SquareDashboardTool`) and one
python (`jtpets/dayz-discord-bot`: pytest, `setup.py`, no lockfile). That python repo's
working test setup is **pytest-asyncio 0.21.2**, pinned in *prose only* — its `setup.py`
declares the dependency unpinned and 1.4.0 produces errors (operator-supplied 2026-09-20;
unverified here, and unverifiable — the bridge has no access to that repository, see
WORK-TODO #57). An image resolving a different version would install cleanly, run the
suite, and report a green that does not hold where the code actually runs. **Adding a
toolchain to this image is therefore adding a pin that can drift from the target repo's**,
and every row above owes that statement before it may say SUPPORTED.

**Cleanup now gates on delivery.** `detectUndeliveredWork(dir)` in
`lib/clone-lifecycle.js` (called from `processTask` in `bridge-agent.js`)
classifies the clone before `cleanupDir` runs:

- **Uncommitted changes** (`git status --porcelain` non-empty) → undelivered.
- **Local commits absent from the remote** → undelivered. Delivery is checked by
  matching local branch/HEAD tip SHAs against `git ls-remote origin`, *not*
  `git log --not --remotes`: scratch clones use `--single-branch`, whose fetch
  refspec never creates a local `origin/feature/*` tracking ref, so a pushed
  feature branch would otherwise look unpushed. ls-remote asks the remote directly.
- **Remote unreachable** (e.g. a READ-ONLY clone) → preserve if any local commits
  exist, else clean up. On any uncertainty the function errs toward preserving.

An undelivered clone is **kept** (not deleted) and an alert is posted to
`#sqtools-ops` with its path so the work can be recovered and pushed manually.
Since 2026-10-02 the alert (`lib/preserved-clone-alert.js`) also says the path is inside
the `jt-agent` container, gives the `docker exec -it jt-agent sh` that reaches it, and says
a `docker compose up -d --force-recreate` deletes the clone unless `WORK_DIR` is on a mount
(WORK-TODO #25).
Delivered clones (clean tree, tips on the remote — the normal success case, and
research/audit tasks that make no commits) are cleaned up as before.

### Channel Auto-Join

On every startup, `slackClient.joinAgentChannels(channelsToPoll)` is called to join all
agent channels before the poll loop starts. This ensures the bot is in all channels even
if channels were recreated while the bot was offline. Results are logged:
`[bridge-agent] Joined 5/5 agent channels` or `Joined 3/5 agent channels (2 failed - check scopes)`

Resolved channel IDs are cached in `agents/shared/channel-map.json` (gitignored) to reduce
API calls on subsequent startups.

### Socket Mode (commands, plus a wake-up) — additive, and NOT how messages are read

**LOGIC CHANGE 2026-09-14.** `lib/slack-socket.js` opens one Socket Mode WebSocket
(`@slack/socket-mode`). It exists to carry **slash commands**. It does not carry
messages, and the HTTP poll loop is unchanged: `poll()` on `POLL_INTERVAL_MS` remains
the only path a `TASK:`/`ASK:` message arrives on, with the same dedup, the same
`ALLOWED_USER_IDS` gate and the same `describeSkipReason` logging.

**LOGIC CHANGE 2026-11-08 (WORK-TODO #4) — message events as a WAKE-UP, not intake.** The
socket also subscribes to `message`. Its handler (`lib/poll-wake.js` `messageSignalHandler`)
acks and passes on the **channel id only**; `createPollWake` then starts one poll about
1.5 s later for a channel in the poll set, coalescing a burst into one. The poll reads the
message through the same path a tick does, so dedup, the allowlist and skip logging are
unchanged and a lost event costs only the old `POLL_INTERVAL_MS` wait.
`tests/slack-socket.test.js` pins that the handler reads nothing but `event.channel`.
**Inert until the owner enables it on the Slack app:** Features -> Event Subscriptions ->
turn on, then Subscribe to bot events -> add `message.channels`, save, and reinstall when
Slack asks. With Socket Mode on there is no Request URL. No new scope: `channels:history`
is already held.

**Why a socket at all — the transport loses fields the parser cannot recover.** A
dispatch is a Slack message whose first lines carry `TASK:`/`REPO:`/`BRANCH:`/`TURNS:`/
`INSTRUCTIONS:`. Flatten that block to one line and the labels stop being line-anchored,
so `REPO:` swallows the remainder and the task runs against no repository at half the
intended turn budget. `lib/task-parser.js` is right to refuse it — `FIELD_LABELS` are
uppercase and line-anchored by design (see "Field Label Rules"). The shape that cannot be
flattened is a **form**, a slash command is what opens a form, and a slash command needs a
socket. **`/dispatch` is that form, built 2026-09-15** — see "The `/dispatch` command"
below, and `docs/WIRING-AND-SEAMS.md` section 7.

**Why additive and not WORK-TODO #4's replacement.** #4 proposes swapping the poll loop
*for* Socket Mode. That is not this. The poll loop is how every task arrives, including
the task that would repair it, so it is not allowed to depend on a connection that is new,
unconfigured on the box today, and outside this repository's control. This change takes
none of that risk: the socket is started **after** `setInterval(poll, POLL_INTERVAL)` and
is **not awaited** (`tests/slack-socket.test.js` -> `describe('the wiring in
bridge-agent.js')` pins the ordering, because the ordering *is* the guarantee).

**Every failure is a report, never a throw.** `startSocketMode()` resolves to
`{ started, reason, detail }` in all cases — `not_configured` (no `SLACK_APP_TOKEN`),
`invalid_token_shape` (a `xoxb-` token in the app-token slot), `dependency_missing`
(`@slack/socket-mode` absent or unloadable — it is required *lazily* for exactly this
reason), `start_failed` (the handshake rejected). Each posts to `#sqtools-ops` and the
bridge keeps polling.

**A dead socket is not allowed to be quiet.** The library reconnects on its own; it does
not say when reconnecting has stopped working, and a silently dead connection is
indistinguishable from a quiet Slack. An outage lasting `SOCKET_MODE_DOWN_ALERT_MS`
(default 5 min) posts to `#sqtools-ops` via `notifyOps`, **re-posts once per interval**
while it persists, and posts a recovery line when it returns. A socket that starts but
never reaches `connected` counts as an outage. A deliberate `stop()` does not.

### The `/dispatch` command — a form the transport cannot flatten

**LOGIC CHANGE 2026-09-15.** `/dispatch` opens a modal with **five separate inputs** —
task, repository, branch, turn budget, instructions — and posts the composed task message
to the channel `/dispatch` was opened in, where `poll()` picks it up like any other message. Five inputs is the
whole point: nothing typed into one of them can merge two fields, which is exactly what a
flattened pasted block does.

| Piece | Module |
|-------|--------|
| The two handlers, the ack ordering, the authorisation gate, every failure path | `lib/dispatch-command.js` |
| The modal, reading a submission back, mapping a rejection to an input | `lib/dispatch-modal.js` |
| Composing the task message and proving it round-trips | `lib/dispatch-message.js` |

**It posts a message; it does not call the task path.** `processTask` is never invoked
from the form. One intake path, one owner of deduplication (`lib/bridge-state.js`, by
message `ts`), and a task that survives a restart because it exists as a message.

**LOGIC CHANGE 2026-10-04 — where it posts, and how soon it starts (WORK-TODO #46, #4).**
The post goes to the channel the form was **opened in**, when the poll loop watches that
channel (`channelsToPoll`, read at submit time), so the task runs as that channel's agent.
Opened anywhere else (a DM, `#store-tasks`, a planned agent's channel) it is **refused in the
form** with the reason, never redirected to `#claude-bridge` and never posted where nothing
reads it (`lib/dispatch-delivery.js` `resolveDispatchTarget`). After a successful post,
`onDispatched` starts one poll immediately (`pollNow`), so the task no longer waits up to
`POLL_INTERVAL_MS`. `poll()` now runs **one sweep at a time** (`pollInFlight`): before, an
interval tick during a long `ASK:` answer started a second concurrent sweep, which could
answer an `ASK:` twice or start a second task. An immediate poll that finds a sweep in flight
does nothing; that sweep or the next tick reads the message. Guards:
`tests/dispatch-routing.test.js`, `tests/poll-reentrancy.test.js`.

**Authorisation is the command's, not the poll loop's.** The poll loop's gate is
`!isUserAuthorized(msg.user) && !isBotMessage` — a message posted **as the bot** goes
through without an allowlist check, deliberately, so scheduled tasks are not dropped. **Since
2026-11-25 (WORK-TODO #81) a bot-authored `TASK:` runs only when the bridge posted it as a
task** through `lib/bot-task-ledger.js` `postBridgeTask` (the form's post does); a bot post
that merely relays text carrying a task block is not run, and is reported to `#sqtools-ops`. The
form's post *is* a bot post, so the `isUserAuthorized` call in the command handler is the
**only** gate. It is the same function the poll loop uses, injected, not a second check,
and it runs again on submission because a `view_submission` is its own envelope.

**The generator is pinned to the parser.** `buildDispatchMessage` emits UPPERCASE,
line-anchored labels with `INSTRUCTIONS:` last, and `assertRoundTrip` parses its own
output back and **throws** on any mismatch before it can be posted. The round trip is
asserted in `tests/integration.test.js` alongside the three other generators. A form that
emitted something the parser read differently would be this same defect from the other
direction.

**Rejected, never sanitised, and reported in the form.** `REPO:`/`BRANCH:` go through
`lib/git-identifiers.js`; `TURNS:` uses the parser's own `MIN_TURNS`/`TURNS_CEILING` (5-100).
Note the parser **clamps** an out-of-range turn budget and **ignores** a non-numeric one;
the form **refuses both**, because a silent downgrade is the class of failure this change
exists to remove. The emitted value is always in range, so the two never disagree on a
generated message. An instructions line beginning with a field label (in any case) is also
refused — `parseTask` searches the whole message, so such a line would become the repo
field, or refuse the entire task.

**Failure paths.** A rejected field acks with `response_action: 'errors'` keyed by
`block_id`: the modal **stays open**, the reason sits on the offending input, nothing
typed is lost. A `views.open` that fails after the ack reaches the operator by ephemeral
*and* `#sqtools-ops`. **If the socket is connected but the channel post fails**, the modal
stays open with the Slack error named and ops is told — nothing is silently dropped. If
the post outlives the ack window (`SUBMIT_POST_TIMEOUT_MS`, 2500 ms), the outcome is
reported as **UNKNOWN, never as failed**, and the operator is told to check the channel
before resubmitting: a confident "failed" would invite a second submission, and dedup is
by message `ts`, so two posts are two tasks.

**ACTION REQUIRED on the Slack app (the owner must do this; the bridge cannot).** None of
this is verifiable from a checkout — the app configuration is not in this repository.

1. **Settings -> Socket Mode** — turn Socket Mode **on**.
2. **Basic Information -> App-Level Tokens** — generate a token with the
   `connections:write` scope and add it to `.env` as `SLACK_APP_TOKEN`.
3. **Features -> Slash Commands -> Create New Command** — Command: **`/dispatch`**
   (exactly; it is `COMMAND_NAME` in `lib/dispatch-modal.js`). Short description:
   "Dispatch a task to the bridge". **No Request URL** — with Socket Mode on, Slack does
   not ask for one. Leave "Escape channels, users, and links" **off**.
4. **Features -> Interactivity & Shortcuts** — turn Interactivity **on**. This is
   separate from step 3 and is **required**: without it Slack never delivers the
   `view_submission`, so the modal opens, the operator fills it in, and submitting does
   nothing. Again no Request URL in Socket Mode.
5. **Reinstall the app to the workspace.** Creating a slash command adds the `commands`
   OAuth scope, which does not take effect until reinstall.
6. **Recreate the container** for the `.env` change:
   `docker compose up -d --force-recreate bridge` — a plain `restart` reuses the old
   environment. And merging deploys nothing on its own: see "Self-update — DESIGNED AND
   TESTED, NOT WIRED".

### Task Queue Coordination

`lib/task-queue.js` provides a persistent task queue that coordinates between `bridge-agent.js`
and `auto-update.js` to prevent task interruption during updates.

**Queue file:** `$WORK_DIR/task-queue.json` (default: `/tmp/bridge-agent/task-queue.json`)

**Task statuses:**
- `pending`: Task is queued, waiting to be processed
- `running`: Task is currently being executed
- `completed`: Task finished successfully
- `failed`: Task failed with an error
- `interrupted`: Task was interrupted — by a kill the bridge did not survive
  (recorded at the next startup by `recoverInterrupted()`), or by a child-process
  kill it did survive (recorded immediately by `interrupt()`)

**LOGIC CHANGE 2026-09-20: every terminal entry also carries a `delivery` verdict, and
that — not the status — is what "this task is finished" means.** `completed` used to mean
"`processTask` reached its end", which is a different fact from "the result reached a
human". `notifyOwner.taskCompleted()` returns a **boolean** and `notifyChannel()` returns
`false` on a Slack failure rather than throwing (`lib/notify-owner.js`); `processTask`
awaited it and **discarded the value**, then wrote `complete()` regardless. The task's
`output` is a local variable that is gone when the function returns and
`memory.completeTask` keeps only a 500-character truncation — so a task whose result
reached nobody was, in the only durable record there is, byte-identical to one the owner
read.

That matters on its own, and it is load-bearing for the drain-one update gate below:
applying an update **restarts the process**, so a gate keyed on "the process returned" or
"the lock released" is keyed on a signal that can lie. `complete()`, `fail()` and
`interrupt()` now each take the delivery verdict as a parameter and stamp it in the same
`_load()` → mutate → `_save()` block as the status, and `recoverInterrupted()` stamps an
explicit non-delivery. Three states are kept apart deliberately:

| `delivery` | Meaning |
|------------|---------|
| `{ delivered: true, detail, at }` | the post was accepted by Slack |
| `{ delivered: false, detail, at }` | it was attempted and failed — **a loss, recorded** |
| `null` | not yet recorded; the entry is in flight whatever its status says |
| *key absent* | the row predates this field and cannot block anything (`deliveryRecorded()`) |

A caller that passes no verdict gets `delivered: false` with `DELIVERY_NOT_RECORDED`,
never an optimistic default. A failed delivery is **surfaced twice** — an ops post and the
durable `delivered: false` — because the channel the result just failed to reach is also
the only place a notice about it could go. The guard is
`tests/task-delivery-signal.test.js`, which reads `processTask`'s own source to assert the
post precedes the terminal write and that the lock is released only after both; the
ordering held before that suite existed, but nothing asserted it, and an ordering that
holds by accident is not a guarantee.

**LOGIC CHANGE 2026-09-15: a terminal entry also carries `completionSeq`, and that — not
`completedAt` — is what orders `getRecentCompleted()`.** `completedAt` is an ISO string at
**millisecond** resolution, so two tasks finishing in the same millisecond compared equal;
`Array#sort` is stable, so the tie handed them back in *insertion* order, oldest first,
the opposite of what the method promises. That surfaced as `ASK: what's queued` showing
the owner the wrong order, and — the reason it was P-worthy — as
`tests/task-queue.test.js` going red at random: **25 of 40** isolated runs on the base
commit, at one assertion.

`completionSeq` is an integer assigned by `_nextCompletionSeq()` as `1 + max(seq already
in the file)`, inside the same synchronous load → mutate → save block every write already
uses. **It cannot tie:** it is derived to be strictly greater than every value present, so
uniqueness holds by induction over the file, and there is no clock involved and therefore
no resolution at which to collide. It is persisted on the entry rather than held in
memory, so it survives a container restart — which `process.hrtime.bigint()` would not,
its origin being per-process, so a post-restart completion would sort *before* a
pre-restart one.

All four terminal writers stamp it (`complete`, `fail`, `interrupt`, and each entry
`recoverInterrupted()` sweeps); `_startRunning()` clears it alongside `completedAt`, so a
re-attempt takes a fresh, higher seq. `completedAt` is still written exactly as before and
every other reader of it is untouched (`cleanup()`'s 24-hour retention,
`morning-digest.js`, `lib/watercooler.js`, `lib/memory-tiers.js`). Entries written before
the field existed carry no seq and sort *after* every entry that has one — correct rather
than a compromise, since a seq is stamped at the terminal transition, so a row lacking one
necessarily terminated before this code ran. Guard:
`tests/task-queue.test.js` → `describe('the ordering is total, not incidental')`, six
tests, all six red without the fix.

**LOGIC CHANGE 2026-09-14: `running` is a state the live path actually enters.** Until
now `dequeue()` was the *sole* writer of `running` and `startedAt`, and it had **zero
non-test callers**: the live path went `enqueue` → `complete`/`fail` with no transition
in between. Every completed entry therefore carried `startedAt: null`, and
`recoverInterrupted()` returned `0` at every startup, unconditionally — a task killed
mid-run was never marked interrupted, it stayed `pending` forever. `processTask` now
calls **`markRunning(queueId)`** beside `taskLock.acquire()`, so the lock and the queue
agree about what is running.

- **`markRunning(id)`, not `dequeue()`.** The bridge already holds the id it enqueued;
  `dequeue()` searches for "the first pending entry", which with two entries pending
  starts the wrong one and strands it `running` until the staleness rule ages it out.
  `dequeue()` remains as a queue-consumer API with no production caller, and delegates
  to the same transition so the two cannot disagree.
- **Status and `startedAt` are written together, never separately.** A `running` entry
  with a null `startedAt` is load-bearing damage, not untidiness: `checkTaskQueue()`
  treats an unparseable stamp as **live**, so such an entry would defer every future
  deploy; and `formatStatusResponse()` would render `new Date(null)` as 1970 and report
  the task as having started ~29 million minutes ago.

**Coordination flow.** Steps 3 and 4 are **not live** — they are auto-update's half of
the protocol, and `auto-update.js` is never started (see "Self-update — DESIGNED AND
TESTED, NOT WIRED"). Steps 1, 2, 5 and 6 run today, in `bridge-agent.js`. A manual
`docker compose restart` respects none of this and will kill a running task.

1. When a TASK: message is found, it's enqueued before processing **(live)**
2. `processTask` marks it `running` with a `startedAt` stamp as work begins **(live)**
3. *(not live)* Auto-update checks both the queue and the task lock **before** pulling anything
4. *(not live)* If tasks are active, auto-update **defers** — it pulls nothing and retries on the next `CHECK_INTERVAL_MS`
5. On startup, any tasks with status "running" are marked as "interrupted" **(live — and
   now reachable)**
6. Completed/failed tasks are cleaned up after 24 hours **(live)**

**An interrupted task is reported to `#sqtools-ops`.** When `recoverInterrupted()` returns
non-zero at startup, `bridge-agent.js` posts how many tasks were interrupted, each one's
description and repo, and a link to its source message, and says they were not retried.
(This paragraph said the opposite until 2026-10-02; the post landed in `8516b7d` on
2026-09-14 and is guarded by `tests/failure-visibility.test.js` → "an interrupted task found
at startup is posted, not only logged".)

**Bridge-agent startup:**
```javascript
// Recover any interrupted tasks
queue.recoverInterrupted();
// Clean up old entries
queue.cleanup();
```

**Auto-update coordination:**
```javascript
// Decide, don't wait. Returns { defer, reason, staleVerdicts, queue, lock }.
const deferral = deps.evaluateTaskDeferral();
if (deferral.defer) return;   // nothing pulled; next cycle retries
```

### Task lock and self-update deferral

> **Half of this is not live.** The deferral gate lives in `auto-update.js`, which is
> never started — so nothing currently defers a deploy for a running task, because
> nothing currently deploys. What *is* live is the lock itself: `bridge-agent.js`
> acquires and releases it, and clears a stale one on startup. Read the auto-update
> half as design. See "Self-update — DESIGNED AND TESTED, NOT WIRED".

**LOGIC CHANGE 2026-09-14.** The self-update cycle used to call
`waitForTaskCompletion()`: poll the lock every 30s, up to 10 times, then **restart
anyway**. `TASK_TIMEOUT_MS` defaults to 600000 (10 minutes) and a task that hits max
turns retries once with doubled turns, so a task is permitted to run several times
longer than auto-update was willing to wait. That was not a race that occasionally
bit a long task — a task running longer than 5 minutes was *certain* to be killed.

The lock is now owned by **`lib/task-lock.js`** and the wait is a **deferral**:

| | Before | After |
|---|---|---|
| Gate runs | after `reset --hard` + `pull` + `npm install` | **before** any git mutation |
| Task still running at the cap | restart anyway (task killed) | defer; pull nothing; retry next cycle |
| Lock left by a killed task | never cleaned up by anything | detected and released, with a posted verdict |

**Why a staleness rule is mandatory, not a nicety.** `processTask`'s `finally` cannot
run when the process is killed — and a self-update restart is exactly that kill — so a
lock left behind was previously cleaned up by nothing. Under the old 5-minute cap that
only cost a delay. Removing the cap without an expiry would turn a task-killer into a
permanent deploy freeze. Both halves ship together.

**The staleness threshold** defaults to `2 × TASK_TIMEOUT_MS + 10 min` (30 minutes at
defaults). The derivation: a task runs the LLM once and, on a max-turns hit, retries
once, each invocation bounded by `TASK_TIMEOUT_MS`; the grace window covers Phase-3
`npm test`, delivery detection and Slack posts. A lock older than that cannot belong to
a live task, because a task that age has already been hard-killed by its own timeout.
Override with `TASK_LOCK_STALE_MS`.

**Process liveness is deliberately not a release criterion.** bridge-agent and
auto-update are separate processes and this repo cannot prove they share a pid
namespace; a wrong liveness read would release a live task's lock and destroy its work —
the exact failure being fixed. The pid is recorded and reported for diagnosis only.

**Two independent stale-lock releases**, both logged *and* posted to `#sqtools-ops` —
there is no silent release:
- **bridge-agent startup** clears any lock on disk. Sound because bridge-agent is the
  lock's only writer and is single-instance here: if it is starting, no task of its own
  can be running. This complements `recoverInterrupted()`, which repairs the *queue*
  after a kill but never touched the *lock*.
- **auto-update** ages a lock out by the threshold above. This is the backstop for the
  case startup cannot see — a lock orphaned while the bridge keeps running.

**Orphaned queue entries.** `recoverInterrupted()` only rewrites `running` entries. Until
2026-09-14 *nothing* wrote `running`, so a task killed at any point stayed `pending`
forever and this age cutoff was carrying the whole weight. With `markRunning()` wired in,
the window in which a kill leaves a `pending` orphan is now just the gap between
`enqueue()` (poll loop) and `markRunning()` (top of `processTask`) — but the cutoff stays,
because that gap is real and one orphan would freeze deploys permanently. `checkTaskQueue()`
ignores entries older than the staleness threshold and reports how many. It does **not**
rewrite them — `task-queue.json` is bridge-agent's file and auto-update only reads it.

**How long can a deploy be deferred?** A deferral retries on the very next check interval;
nothing is persisted that suppresses the commit (`failedCommit` is untouched), so it is a
retry, not a skip. A **single** task can hold the lock for at most the staleness threshold
before it is released out from under it. A back-to-back **succession** of healthy tasks
can defer an update indefinitely — deliberately, because the alternative is killing live
work. That case is bounded by visibility, not by a timer: once one update has been
deferred continuously for `UPDATE_DEFER_ALERT_MS` (default 60 min), every subsequent cycle
escalates to `#sqtools-ops`. The update is never forced.

### DRAIN-ONE — the half that bounds the wait

> **The bridge half of this is live; the updater half is not.** The poll loop's refusal
> is live code on the path every task arrives on — it simply never fires, because
> nothing writes the marker: `auto-update.js` is started by nothing (WORK-TODO #17).
> Read everything about the updater as "would, once started".

**LOGIC CHANGE 2026-09-20.** Deferral alone stands aside for a running task, but its
wait is bounded by the **arrival rate of new dispatches**, not by one task: a
back-to-back succession of healthy tasks defers a deploy forever, and the paragraph
above accepts that explicitly. Drain-one adds the missing half.

1. An update becomes **PENDING** the moment the loop finds one — recorded in
   `$WORK_DIR/.update-pending` by `lib/update-drain.js`, **before** the deferral gate is
   evaluated and also on the path where nothing is running, because the apply phase
   (reset, pull, `npm install`, smoke test) is itself minutes in which the poll loop
   would start a task the imminent restart would kill.
2. While an update is pending, **new dispatches are REFUSED**, with the reason posted
   back to the channel the task was typed in. **That refusal is what bounds the wait** —
   without it the bridge waits on arrival rate.
3. The **current** task is allowed to finish. One task, not a queue to empty.
4. The update applies when that task is **confirmed finished**, which means
   **result delivered** — see the `delivery` verdict in "Task Queue Coordination" above.
   `evaluateTaskDeferral()` reads that verdict, not the process having returned and not the
   lock having been released.

   **Accuracy note, 2026-09-20 (WORK-TODO #74).** This step used to say the gate keys on the
   verdict *"not on the status"*. It reads the verdict — the code is there
   (`checkTaskQueue` in `lib/update-deferral.js`, `auto-update.js:298` before the 2026-11-11 split) — but at HEAD that branch **cannot fire**: all four terminal writers
   in `lib/task-queue.js` stamp a delivery object in the same block as the status (`:398/:401`,
   `:426/:429`, `:466/:469`, `:501/:510`), and `normalizeDelivery()` never returns `null`, so
   `isTerminal && !deliveryRecorded` is unreachable for any row this code writes. **A delivery
   that permanently fails is recorded as `delivered: false` and does NOT hold an update** —
   which is the intended behaviour, just not produced by the mechanism this paragraph credited.
   What protects the post window is that the result post precedes the terminal write, so the
   entry is still `running` during it. The verdict's working value is the durable record of a
   loss; the gate half is defence in depth against a future writer. Since 2026-10-02 that
   unreachability is an invariant, not an accident: `tests/task-queue-delivery-invariant.test.js`
   fails if any `TaskQueue` writer can leave a terminal row without a verdict (#74, closed).
5. **There is NO CEILING.** A pending update may wait indefinitely. It is never forced
   and no task is ever killed for it.

**Two shapes were considered and rejected:** plain deferral (starves — it is the state
this replaces) and queue-to-empty (still waits on arrival rate, one level up).

**A refused dispatch is never silent.** The reason goes to the source channel as a
thread reply and the message is marked processed so it is not re-refused every
`POLL_INTERVAL_MS`; a refusal that cannot be posted escalates to `#sqtools-ops` saying
the operator has *not* been told. This matches the shape of the 2026-09-20
unclaimed-body fix: refuse and name what was refused. A race is eventually noticed; a
disappearance is not. **The operator's task is not held anywhere — it must be
resubmitted**, and the refusal says so in those words.

**The marker's staleness rule is a heartbeat, not a deadline.** `since` (when the
update was first noticed) grows without limit; `lastSeenAt` is refreshed on every check
interval. `UPDATE_PENDING_STALE_MS` is measured on `lastSeenAt` only. A marker whose
heartbeat stopped belongs to a process that is gone, and honouring it would leave the
bridge **silently accepting no work at all** for an update that is never coming — the
worst failure this mechanism can produce. Such a marker is cleared and reported, by
whichever side sees it first, and the verdict says in those words that nothing was
cancelled, forced or hurried.

**The check degrades OPEN.** If reading the marker throws, dispatches are **accepted** —
the behaviour that existed before drain-one. Refusing every task forever because a file
could not be parsed is worse than the race being closed, and is indistinguishable from a
dead bridge. It is reported once per process.

**`ASK:` is covered since 2026-11-08 (WORK-TODO #71, closed).** The owner's rule: "let the
code finish its loop but halt new asks from starting." While the marker is set, a new
`ASK:` or natural message that needs a model is refused in its thread
(`lib/ask-drain.js`); built-in commands still answer, so `ASK: what's queued` and
`ASK: lock` work while an update waits. The answer already in progress is waited for:
self-deploy runs in the bridge process and treats the poll sweep, which holds every task
and answer, as busy.

Guards: `tests/update-drain.test.js` (the module, plus the real TASK: intake and
drain proving the poll loop actually refuses) and `tests/auto-update-defer.test.js` → the two `drain-one`
describes (the marker lifecycle, and that a `completed` entry whose delivery is not
recorded still defers).

### Task Decomposition

`lib/task-decomposer.js` provides automated analysis and decomposition of complex tasks into subtasks.

**Complexity Analysis:**
- Detects multi-task indicators: numbered lists, bullet points, "then/also/finally" keywords
- Counts task components and assigns complexity score
- Threshold: score >= 3 triggers potential decomposition

**Wired since 2026-12-06 (WORK-TODO #94, owner: "'clear backlog' is potentially 20 tasks... not 1 super task"):** `lib/task-split.js` runs in the TASK: hub before the workspace is prepared. A complex task a person typed becomes subtasks in the approval queue (source `decomposer`); nothing runs until `ASK: approve <id>` / `approve all`, and an approved subtask, being bot-posted, is never split again. Dependencies are listed ("after 1"), not enforced: approve in order.

**Decomposition Flow:**
1. `analyzeComplexity(text)` - heuristic analysis for fast detection
2. `decomposeTask(task)` - LLM-powered decomposition (uses Gemini for efficiency)
3. LLM returns structured JSON with subtasks, dependencies, and priorities
4. `findAgentForTask(repo, taskType)` - routes subtasks to appropriate agents

**Subtask Routing:**

| Task Type | Default Agent |
|-----------|---------------|
| Code (slack-agent-bridge) | code-bridge |
| Code (SquareDashboardTool) | code-sqtools |
| Code (other repos) | bridge |
| Security review | security |
| Email/inbox | email-monitor or secretary |
| Calendar/scheduling | secretary |
| Social media | social-media |
| Research/analysis | bridge with research skill |

**Subtask Status Flow:**
```
pending → running → completed
                 → failed
       → blocked (waiting for dependency)
       → skipped (dependency failed)
```

**Dependency Handling:**
- Subtasks can specify `dependsOn: [subtask-ids]`
- `getReadySubtasks()` returns subtasks with all dependencies satisfied
- Failed dependencies cascade to skip dependent subtasks
- Independent subtasks can run in parallel

**Key Functions:**
```javascript
// Analyze complexity heuristically
const { score, isComplex, indicators } = analyzeComplexity(task.instructions);

// Full decomposition with LLM
const { decomposed, subtasks, reason } = await decomposeTask(task);

// Check which subtasks are ready
const ready = getReadySubtasks(allSubtasks);

// Format for execution
const message = formatSubtaskAsMessage(subtask, { previousResults });

// Generate final summary
const summary = generateSummary(completedSubtasks);
```

---

## Task Message Format

```
TASK: Short description
REPO: jtpets/repo-name (or full GitHub URL)
BRANCH: main (optional, default: main)
TURNS: 50 (optional, default: 50, range: 5-100)
INSTRUCTIONS: What to do
```

### Field Reference
| Field | Required | Default | Description |
|-------|----------|---------|-------------|
| TASK | Yes | - | Short description of the task |
| REPO | No | - | GitHub repo (org/repo or full URL) |
| BRANCH | No | main | Branch to clone from |
| TURNS | No | 50 | Max LLM turns for this task (5-100) |
| INSTRUCTIONS | Yes | - | Detailed instructions (can be multiline) |

### Field Label Rules

**LOGIC CHANGE 2026-09-14.** A field label is recognised only when it is
**UPPERCASE** and at the **start of a line** (leading spaces or tabs are allowed).
`TASK:`, `REPO:`, `BRANCH:`, `TURNS:`, `SKILL:` and `INSTRUCTIONS:` all follow this
rule — the list lives in `FIELD_LABELS` in `lib/task-parser.js`.

This replaces the 2026-04-01 case-insensitive labels. The old patterns were
unanchored *and* case-insensitive, so prose matched: on 2026-09-13 the sentence
fragment "repo: runWithFallback had" inside an INSTRUCTIONS body produced
`git clone https://github.com/jtpets/runWithFallback had.git`.

A label written in a non-canonical form (`repo:`, `Repo:`) is **not silently
ignored** — it is reported and the whole task is refused, so a mis-typed label can
never quietly downgrade a task to "no repo".

**LOGIC CHANGE 2026-09-20: body text that no label claims is refused too.** Every
single-line field (`TASK:`, `REPO:`, `BRANCH:`, `TURNS:`, `SKILL:`) captures the
remainder of its **own line only**; `INSTRUCTIONS:` is the one label whose capture is
multiline (`[\s\S]+`, greedy to the end of the message). So a dispatch written as a
`TASK:` one-liner followed by paragraphs of body — with no `INSTRUCTIONS:` label
anywhere — parsed to `instructions: ''` and `errors: []`, and the prompt builders fell
back to `task.instructions || task.description` (`lib/review-prompt.js:110`, B37 moved it out of `lib/code-review-pipeline.js`;
`bridge-agent.js:684` and `:693-694`). **The executor received the one-line description
and nothing else.** Observed 2026-09-20: a 634-byte body delivered 70 bytes, no error
raised, and the executor correctly refused to fabricate a payload it had not been given.

`findUnclaimedLines()` now reports any non-blank line, **below the first field-label
line**, that no label claims, and `parseTask` records it in `task.errors` — so
`processTask` refuses the task and posts the reason to Slack. Three boundaries are
deliberate:

- **It does not promote the stray text to `instructions`.** Guessing which of an
  operator's paragraphs were meant as instructions is the "sanitise rather than reject"
  failure this parser refuses everywhere else. Every in-repo generator emits
  `INSTRUCTIONS:` unconditionally (`lib/agent-scheduler.js:91`,
  `lib/dispatch-message.js:220`, `lib/security-followup.js:210`,
  `lib/subtask-format.js:98`), so unclaimed content means a human wrote the message by
  hand and the label is missing.
- **A bare `TASK: do the thing` is unaffected.** It has no body to lose, so no error, and
  the description-fallback keeps working.
- **A banner ABOVE the header block is not reported.** `lib/security-followup.js:205`
  opens its remediation message with a `:warning:` line before `TASK:`; that is Slack
  presentation, not a dropped body. Scanning starts at the first field-label line.

The guard is `tests/dispatch-body-delivery.test.js`, which also spawns a real process to
prove a well-formed body reaches the CLI byte for byte.

### Field Value Rules

`REPO:` and `BRANCH:` reach `git` and are validated at the boundary by
`lib/git-identifiers.js`, then asserted again at the sink in `cloneRepo`. Values are
**rejected, never sanitised** — stripping characters out of `jtpets/my;repo` would
clone `jtpets/myrepo`, a different repository than was asked for, with nobody told.

| Field | Accepted shape |
|-------|----------------|
| `REPO` | `owner/name`. Owner: 1-39 chars of `[A-Za-z0-9-]`, first and last alphanumeric. Name: 1-100 chars of `[A-Za-z0-9._-]`, no `..` |
| `BRANCH` | 1-255 chars of `[A-Za-z0-9._/-]` starting alphanumeric, and git-ref-legal (no `..`, `//`, trailing `/` or `.`, no component starting `.` or ending `.lock`) |
| `SKILL` | A single path segment: 1-64 chars of `[a-z0-9._-]` starting alphanumeric, no `..` (it indexes `skills/<skill>/SKILL.md`) |

A rejected value is collected into `task.errors` by `parseTask`; `processTask`
throws on a non-empty `task.errors`, which posts the reason to Slack and marks the
message failed. No clone is attempted.

### TURNS Field
• Controls how many LLM turns (API round-trips) the agent will execute for this task.
• Default: 50. Minimum: 5. Maximum: 100.
• Non-numeric values are ignored (falls back to default).
• Use higher values for complex multi-step tasks. Use lower values for quick fixes.

### Auto-Retry on Max Turns
When a task hits its max turns limit, the agent automatically retries ONCE with doubled turns:
• First attempt runs with the specified TURNS value (or default 50)
• If max turns is hit and original turns < 100, the agent posts a message to #sqtools-ops and retries with turns × 2 (capped at 100)
• If the retry also hits max turns, the agent posts a warning and gives up
• No retry occurs if original turns was already 100
• Memory tracking records: `{ retried: true, originalTurns: N, retryTurns: N*2 }` when a retry occurred

### Branch Handling
• BRANCH in a task message specifies which branch to CLONE from, not which branch to CREATE.
• If a task needs to create a new branch, set BRANCH to main and include branch creation in the INSTRUCTIONS.
• The agent always clones the specified branch. If the branch does not exist on the remote, the clone fails.
• Example: To create feature/foo, use BRANCH: main and instruct CC to git checkout -b feature/foo

---

## Built-in Commands

The agent responds to these built-in commands without calling the LLM. Use them via `ASK: <command>`.

### Status Query
Check the task queue and recent history:
```
ASK: what's queued
ASK: queue status
ASK: task status
ASK: what are you working on
```
Returns: currently running task, queued tasks, and last 5 completed tasks. Since
2026-10-04 each recent repo task also shows the branch and short commit it ended on, how
many commits it added, and whether that commit is a branch tip on the remote
(`lib/task-work.js`, WORK-TODO #39). Since 2026-11-08 each of those rows also says
whether that commit has reached `main` (merged / not on main yet / unknown and why),
asked of the remote at the moment you ask (`lib/merge-state.js`). A squash or rebase merge
reads as not on main; this repository merges with merge commits.

### Task History
```
ASK: history          # last 10 finished tasks
ASK: history 30       # last 30 (max 50)
```
Newest first, with when each finished (Toronto time) and how: completed, failed with its
error, interrupted, or stopped at max turns. Read from `memory/history.json`, which keeps
every finished task, unlike `what's queued`, whose queue keeps 24 hours. Spelled `history`
and not `task history`, because a verb is the first word and `task` would capture
`ASK: task status`. `lib/task-history.js`, WORK-TODO #9.

### SqTools alerts — acknowledge
```
ASK: ack                     # the SqTools alerts waiting on you, with short ids
ASK: ack <id> silence        # this alert, for good
ASK: ack <id> nag            # re-post it on inbox checks (every SQTOOLS_ALERT_NAG_MS) until silenced or closed
ASK: ack <id> close          # done for today; a nagged alert resumes tomorrow
```
Typed in `#claude-bridge`; the alert post in the secretary's channel shows each id. An
alert nobody acknowledged is posted once and never reminded. **The post also carries
Silence / Nag me / Close today buttons** for each alert that needs the owner
(`lib/sqtools-alert-buttons.js`, 2026-11-07); a press records exactly what the verb records
and replaces that alert's buttons with the outcome. Buttons need Socket Mode
(`SLACK_APP_TOKEN`) and Interactivity on the Slack app, the same steps as `/dispatch`;
without them a press does nothing and the verb still works. **Acknowledgement is per
occurrence**, keyed by Gmail id: a new email with the same subject (the next backup
failure) is a new alert and is posted. `lib/sqtools-alert-ack.js`.

### Bot memory — remember, forget, look up
```
ASK: remember [topic:] <fact> [(replaces <id>)] [(until YYYY-MM-DD)]
ASK: forget <id>
ASK: memory                  # the map: topics, counts, hot words
ASK: memory <topic>          # that topic's current facts
ASK: memory find <words>     # the facts those words score highest
```
WORK-TODO #95, phase 1 (2026-12-06). Facts live in a Markdown vault (`BOT_MEMORY_DIR`) the
owner can open in Obsidian, one note per topic from a closed list (owner, store, vendors,
staff, marketing, sqtools, bridge, general; no topic means general). A fact repeating a
current one is refused and the existing one shown. `remember` and `forget` run in any bot
channel; every write is a git commit in the vault. Each answer and task gets the top 15
facts matching its words within the agent's `memory_topics:`, at most 8 KB.
`lib/memory-commands.js`, `lib/memory-vault.js`.

### Bulk mail — unsubscribe links and sender verdicts
```
ASK: unsubscribe [n]                  # your n noisiest undecided bulk senders (default 15, max 50), each with its unsubscribe link
ASK: sender <id> unsubscribed|keep    # what you did about one; it leaves the list
ASK: sender <id> unsubscribe          # send its one-click unsubscribe for you (once; one-click senders only)
```
WORK-TODO #88, phase 1 (2026-11-25). Every inbox check records bulk mail (a List-Unsubscribe
or List-Id header, `Precedence: bulk`, or Gmail's Promotions/Social/Forums label) by sender
in `agents/secretary/memory/mail-senders.json` (`lib/mail-senders.js`). `unsubscribe` is
read-only, so it also answers in the secretary's channel; `sender` runs in `#claude-bridge`.
**The bridge opens, fetches or clicks no link on its own**; the one exception (WORK-TODO #29, 2026-12-08) is `sender <id> unsubscribe`, which sends the RFC 8058 one-click POST to the sender's List-Unsubscribe header URL, once, only when the header offers One-Click, and marks the sender unsubscribed when it is accepted (`lib/one-click-unsubscribe.js`; footer links, `mailto:` and non-one-click links stay for the owner). Otherwise it shows each link with its host
(flagged when it is not the sender's domain) and how it was found, and the reply is posted
with link previews off because a preview is a GET. An unsubscribed sender still writing two
weeks later is listed again under its own heading. Learning from these verdicts (phase 2) and
a briefing that shows only what matters (phase 3) are not built.
`lib/mail-sender-commands.js`, `lib/integrations/bulk-mail.js`.

### Task lock — see it, clear it
```
ASK: lock          # what the task lock and the queue say is running
ASK: lock clear    # release a left-over lock and interrupt rows still marked running
```
Since 2026-11-08 (WORK-TODO #72) a task does not start unless the lock is free, no other
queue row is running, and its own lock is written; otherwise it is refused with the reason
(`lib/task-start-check.js`). An answer runs in the same sweep as tasks, so while `lock
clear` runs no task is running and whatever it releases is left over. `lib/lock-command.js`.

### Channels vs Agents
```
ASK: channels
```
Read-only. Every public channel the bot is in, each with its owner (an agent, or a
`*_CHANNEL_ID` variable) or **owned by nothing**; every agent channel the bot is not in; and
every agent whose declared channel name never resolved. Private channels need `groups:read`,
which the bot does not hold, and the report says so. `lib/channel-reconcile.js`,
WORK-TODO #52.

### A verb typed in an agent's channel
A bridge verb typed **on its own** in an agent's channel (`ASK: status`, `ASK: history 20`,
`ASK: status secretary`) never reaches that agent's model. Since 2026-11-09 (WORK-TODO #64,
owner's answer 2026-11-08) a **read-only** verb (`kind: 'report'` in the command table:
help, status, agents, holidays, history, channels, available) **runs there**, with that
channel's agent as the invoking agent. A verb that changes something or starts work
(`activate`, `create`, `lock`, `provider`, `ack`, `check-inbox`, `critique`, ...) is refused
with a pointer to `#claude-bridge` until approval rules for agent channels are defined.
Only the verb alone, or the verb plus one number or agent id, counts: `ASK: create a post
about the sale` is a request to the agent and still goes to it. `lib/agent-channel-verbs.js`.

### Natural conversation
With `NATURAL_CONVERSATION_MODE=true`, an allowlisted person's message with no prefix is
answered by the channel's agent **only when that agent's model run can write nothing**
(WORK-TODO #49, owner's answer 2026-11-08): no full tool set and only read tools, per
`lib/agent-tools.js`. Today that is every agent except bridge, code-bridge and
code-sqtools, which need `ASK:`/`TASK:`. A tool granted to an agent later (sending email,
say) takes its channel out of natural conversation the day it is granted. A skipped
message is logged with the reason. `lib/natural-conversation.js`.

### Create Channel
Create a Slack channel and invite the bot:
```
ASK: create channel #channel-name
ASK: create channel channel-name
```
- Channel names are auto-normalized (lowercase, spaces to hyphens, max 80 chars)
- Returns channel ID if successful
- If channel exists, joins it instead of failing
- Requires `channels:manage` scope

### Social media — on demand
```
ASK: social
```
Runs the social-media agent's daily job now (`social-daily`, `lib/social-daily.js`), posting in
its channel: the platform snapshot, a draft with **Publish / Edit / Reject** buttons for each new
Square item, and the weekly digest. **It publishes nothing**: a post goes live only when an
allowlisted person presses Publish (`lib/social-buttons.js`), and each platform's outcome is
written on the post. Platforms: Facebook, Instagram, Google Business Profile, Bluesky; one with no
credentials is skipped and named. Buttons need Socket Mode and Interactivity, the same as `/dispatch`.

### The nightly security review — on demand
```
ASK: audit
```
Runs the security agent's 01:00 task `nightly-audit` now (`lib/nightly-security-review.js`,
WORK-TODO #83): each `REPOS` repository's commits since the last reported review (since 2026-12-07 a repository whose HEAD has not changed is not reviewed again and the report says so; with no record, the last 24 hours), their diff
reviewed by one model turn with no tools, posted in the security agent's channel whoever
asked. CRITICAL/HIGH findings become remediation tasks in the approval queue (nothing runs
until `ASK: approve <id>`). Any failure goes to `#sqtools-ops`. Before 2026-11-25 the
scheduled audit was a prompt with no repository and no git, so it reviewed nothing.

### The Jester's weekly critique — on demand

```
ASK: critique
```
- Runs the **same operation** the Friday 18:00 cron tick runs. Not a second route: both
  reach `getDeterministicTask('weekly-critique').run()`, so a scheduled critique and an
  on-demand one cannot diverge. The verb is registered in `lib/command-router.js`; the
  work is `lib/weekly-critique.js`.
- **It posts in the jester's channel, not in the one you typed the command in.** The
  agent is resolved from the same declaration the cron registrar reads — the agent whose
  `schedule.task` is `weekly-critique` — so the critique runs with his persona, his
  provider and his metrics id whoever invoked it. The verdict names the channel it
  actually posted into.
- **It changes nothing.** The jester blocks, gates, approves and rejects nothing; the
  module writes no state at all. Enforced by
  `tests/weekly-critique-gating.test.js`, not by this paragraph.
- A week with nothing in it produces a short post saying so, and **calls no model at
  all** — see `docs/JESTER-DESIGN.md` §4.
- `#jester-agent` exists (created by the owner 2026-09-15) and the critique has posted
  there every Friday since. Nothing in this repository creates a Slack channel; see
  `docs/JESTER-DESIGN.md` §7.

### Agent Definition and Activation
Define an agent, then turn it on in this workspace. **Nothing here creates a Slack
channel** — that is an owner action.
```
ASK: available            # defined agents not activated here, and what each is waiting on
ASK: activate <id>        # resolve the declared channel, join it, poll it, register its schedule
ASK: deactivate <id>      # stop polling and scheduling; keep the resolved channel id
ASK: create <id> channel=<name> provider=<claude|gemini|ollama> [repo=<owner/name>] [name=<Display Name>]
```
- `activate`/`deactivate` write `agents/shared/agent-activation.json`, which is
  **gitignored** — the decision survives a restart AND a pull.
- **`activate` is a checklist session (since 2026-11-09, WORK-TODO #80).** With open steps
  in `agents/activation-checklists.json` it activates nothing and lists each step: an
  `Add <NAME> to .env` step is checked by the bridge (SET/EMPTY, never the value; add it to
  `.env` and recreate; since 2026-11-12 a SET one is also checked with one live read-only
  call where a read-only client exists, `lib/credential-probe.js`, and a credential that
  fails it blocks activation like EMPTY; one with no such client reads "SET (not probed)"),
  any other step is answered with `ASK: activate <id> done <n> ...`
  (`undo <n>` takes it back). Answers go in the gitignored
  `agents/shared/activation-answers.json`. When every step passes, the same command (or the
  last `done`) activates. `lib/activation-checklist.js`.
- `create` **pushes** `agents/<id>/agent.md` as a new branch of `BRIDGE_REPO`
  (`agent-def/create-<id>-<stamp>`) and writes nothing into the running checkout
  (WORK-TODO #51, owner's shape c, 2026-11-09). The owner merges it; the update gate
  deploys it. The reply gives the compare link and says nothing changed on the box yet.
  It used to write the file in place, where the next `git reset --hard` discarded it and
  an untracked copy would have blocked the self-deploy's fast-forward.
- A created definition is `planned`, with no schedule and no watches. Fields are
  **rejected, never sanitised**, and a refusal writes nothing.
- See [docs/AGENTS.md](docs/AGENTS.md) → "Activating an agent in this workspace".

### Provider switch
```
ASK: provider <claude|gemini|ollama>            # every defined agent
ASK: provider <claude|gemini|ollama> <id> ...   # only these
```
Edits each definition's `llm_provider:` line and pushes the result as one branch, the same
way as `create`, with a before/after line per agent and its source (WORK-TODO #47). An
agent pinned by its own `LLM_PROVIDER_<AGENTID>` is left alone and the variable is named;
an agent already on the target is unchanged; a code agent moved off claude is flagged,
because its tools exist only on the Claude CLI. Nothing changes until the branch is merged
and deployed. `lib/provider-switch.js`.

### Owner inbox — everything that needs you, as one DM
```
ASK: ping          # the bot DMs you once, so you can check your phone alerts for it
```
WORK-TODO #96, phase 1 (2026-12-09; the owner: "start pointing tasks into a single thread or
window for me"; the ping path he chose: a Slack DM from the bot). Every pending approval-queue
task and every HIGH owner notice becomes an item in `$WORK_DIR/owner-inbox.json`, and waiting
items reach the owner as ONE batch DM from the bot, which is the only ping: at most one per
4 hours, none between 21:00 and 07:00 Toronto (items wait and go together). Each item has
buttons (Approve / Reject; Done / Snooze 7 days); a press edits the DM, which notifies nobody.
`ASK: approve`/`reject` still work and close the card at the next sync. The same item is never
carded twice. Buttons need Socket Mode and Interactivity, like `/dispatch`. Security findings,
SqTools acks, task questions, drafts and reviewer notes are phases 2-4. `lib/owner-inbox.js`.

### Owner notices (HIGH) digest
`notifyOwner(…, PRIORITY.HIGH)` (today: the ACTION REQUIRED lines a task prints) is
recorded and, every `HIGH_DIGEST_INTERVAL_MS` when there are any, offered to the owner inbox
(since 2026-12-09, #96; posted to `#sqtools-ops` as a digest when the inbox is off or cannot be
written). The secretary then proposes at most three next steps, each queued in the approval
queue for `#claude-bridge` (source `high-digest`); nothing runs until `ASK: approve <id>`.
It used to log and report success while the owner received nothing (WORK-TODO #37).

### Channel Mapping
```
node scripts/channel-map.js              # read-only: declared name -> resolved id, per agent
node scripts/channel-map.js --from-git   # rebuild THIS workspace's ids from git history (no token)
node scripts/channel-map.js --resolve    # rebuild ANY workspace's by resolving names against Slack
```
`agents/shared/channel-map.json` is gitignored and is the only record of which Slack
channel an agent runs in. These are how it comes back. See
[docs/AGENTS.md](docs/AGENTS.md) → "The channel map: what it holds, who writes it, and
how it comes back".

### Owner Tasks
Check pending owner action items:
```
ASK: what do I need to do
ASK: my tasks
ASK: pending tasks
```
Returns: activation checklists and ACTION REQUIRED items from recent tasks.

### Staff Tasks
Manage daily store operations tasks (requires `STORE_TASKS_CHANNEL_ID`):
```
ASK: assign [task] to [name] by [time]
ASK: what tasks are overdue
ASK: store tasks today
```
- Tasks are posted to #store-tasks with priority emoji, assignee, and due time
- Staff members defined in `agents/shared/staff.json`
- Daily recurring tasks from `agents/shared/daily-tasks-template.json`
- Critical overdue tasks (high priority, 1+ hour late) escalate to owner via DM
- Morning digest includes staff task summary

### Bulletin Board
View recent inter-agent bulletins:
```
ASK: bulletins
ASK: what's new
ASK: show bulletins
```
- Returns recent bulletins from all agents (milestones, alerts, task completions, security findings)
- Bulletins automatically posted when: tasks complete, morning digest runs, security review finds issues
- Other agents see unread bulletins in their conversation context
- Old bulletins cleaned up daily (7 day retention)

### Approval Queue
Manage the manual approval queue for auto-generated tasks:
```
ASK: pending approvals
ASK: approval queue
ASK: awaiting approval
ASK: what's pending
```
- Returns list of auto-generated tasks awaiting owner approval
- Tasks queued from: security-followup, email-monitor, automated-scan
- Each task shows: ID, source, repo, file, severity, age

**Approve tasks:**
```
ASK: approve <task-id>
ASK: approve all
```
- Approving posts the task to its target agent channel for execution
- `approve all` approves all pending tasks at once

**Reject tasks:**
```
ASK: reject <task-id> [reason]
ASK: reject all [reason]
```
- Rejected tasks are removed from the queue without execution
- Optional reason is logged for audit purposes

**View task details:**
```
ASK: show task <task-id>
```
- Shows full task message content and metadata
- Useful for reviewing before approve/reject decision

**Why approval queue exists:**
- Prevents prompt injection attacks via malicious security findings
- Prevents automated systems from creating arbitrary code execution tasks
- All auto-generated tasks are queued, not executed directly
- Owner must explicitly approve before tasks run

### Team Standup
Trigger a multi-agent standup conversation:
```
ASK: team standup
ASK: standup
ASK: watercooler
ASK: kickoff standup
ASK: retro standup
```
- Each active agent shares an update in their personality voice
- Agents reference and respond to what previous agents said
- The Jester gets the final word and pokes holes in what others said
- Standup posts to #sqtools-ops channel
- Story Bot flags anything worth a LinkedIn post

**Two standup types:**

| Type | Schedule | Theme |
|------|----------|-------|
| Kickoff | Monday 8:30 AM | "What are we focused on this week? What opportunities do you see?" |
| Retro | Friday 5:00 PM | "What did we accomplish? What failed? What surprised us?" |

**Kickoff Standup (Monday 8:30 AM):**
- Secretary opens: calendar for the week, key dates, deadlines
- Marketing: campaigns or content due this week
- Social Media: content calendar for the week
- Story Bot: LinkedIn posts queued
- Security: overnight findings
- Code agents: what's in the pipeline
- Jester closes: challenges the weekly plan, picks one thing to kill

**Retro Standup (Friday 5:00 PM):**
- Secretary opens: week recap, tasks completed vs planned
- All agents: wins, losses, observations from their domain
- Story Bot: flags best moments for LinkedIn content
- Jester closes: grades the week A-F, names MVP agent, roasts weakest performer

**Schedules (in the bridge since 2026-12-06, WORK-TODO #92):** the bridge agent's
`schedules:` map in `agents/bridge/agent.md` registers the deterministic tasks
`watercooler-kickoff` (`30 8 * * 1`) and `watercooler-retro` (`0 17 * * 5`), Toronto time,
which call `runStandup` in-process and post to `#sqtools-ops`; a failed standup is escalated
there like any scheduled job. No host cron is needed. The host cron lines these replaced ran
on the Raspberry Pi and stopped when it died. `ASK: kickoff standup` / `ASK: retro standup`
run one now (until 2026-12-06 both ran a retro). `schedules:` (task name -> cron) is how an
agent declares more than one job; `schedule:` still declares one
(`lib/agent-task-catalogue.js` `scheduleEntries`).

Manual execution outside the bridge: `node scripts/watercooler.js [kickoff|retro]`

---

## Agent Activation

**Corrected 2026-10-04.** This section described the pre-2026-09-15 flow: editing
`agents/agents.json` (deleted by the markdown migration) and an `activateAgent` that
created the channel and rewrote the registry. Neither is true. To turn a `planned` agent on:

1. Create its declared channel (`channel_name` in `agents/<id>/agent.md`) with
   `ASK: create channel #<name>`. Activation never creates a channel.
2. `ASK: activate <id>`. `activateAgent(id, slackClient)` (`lib/agent-activation.js`)
   resolves the declared name, joins the channel and records the decision in
   `agents/shared/agent-activation.json` (gitignored, so it survives a restart and a pull).
   A channel that does not resolve is refused with nothing recorded. It returns
   `{ ok, agent, channelId, joined, reason?, note? }`.
3. Activation checks the agent's checklist first (WORK-TODO #80): `.env` steps are checked
   by the bridge, every other step is answered with `ASK: activate <id> done <n>`, and the
   agent is activated only when every step passes.

See "Agent Definition and Activation" under Built-in Commands, and
[docs/AGENTS.md](docs/AGENTS.md) → "Activating an agent in this workspace".

---

## Checklist for Changes

- [ ] No tokens or secrets in logs
- [ ] All errors posted to Slack
- [ ] Temp directories cleaned in finally blocks
- [ ] Using spawn(), not exec() or eval()
- [ ] LOGIC CHANGE comment added for logic changes
- [ ] Regression test added for bug fixes
- [ ] No new dependencies without npm install --save
