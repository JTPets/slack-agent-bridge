'use strict';

/**
 * lib/command-router.js
 *
 * THE table mapping a VERB to a handler. A command is an operation with known
 * parameters; it may or may not involve a model. A deterministic operation — the
 * inbox check is the live example — needs no model, no turn budget and no clone, so
 * calling it is a function call, not a dispatch.
 *
 * LOGIC CHANGE 2026-09-15: New file. WORK-TODO #45 records the rule this enforces:
 * **a command is a verb; an agent is addressed by its channel or a mention, never by
 * a command name.** A namespace holding both gives two similar-looking commands
 * completely different paths — one needs a persona, a provider and a turn budget,
 * the other needs none of them — and it cannot be documented or guarded as one thing.
 *
 * WHY THIS IS NOT A SECOND REGISTRY. `lib/agent-task-catalogue.js` already declares
 * what deterministic operations exist (`DETERMINISTIC_TASKS`), because a scheduled
 * job and an on-demand command are the same operation triggered differently. This
 * module does NOT redeclare them: a verb whose `kind` is `scheduled` carries the
 * catalogue's task name and delegates to `getDeterministicTask(name).run()`. The
 * catalogue stays the source of truth for the operation; the table below adds only
 * the verb spelling and who may run it. `tests/command-router.test.js` fails if a
 * catalogue entry is neither registered here nor explicitly declared not-a-command.
 *
 * WHAT IS DELIBERATELY NOT REGISTERED, and why — reported rather than assumed:
 *
 *   weather — `fetchWeather()` (lib/integrations/weather.js) is buildable; not registered yet.
 *
 *   morning-briefing / draft-weekly-posts / content-calendar / weekly-analytics — these are TASK_TEMPLATES, not deterministic handlers. They are
 *     LLM prompts, so invoking one is a dispatch, and a dispatch already has a command
 *     (`/dispatch`). Registering them here would put a verb and an addressee in one
 *     namespace, which is exactly what #45 forbids.
 *     (`weekly-critique` was in this list until 2026-09-16. It is no longer a template:
 *     it became a deterministic handler that computes its own material, so it is a verb
 *     now — `critique`. Same for `nightly-audit` on 2026-11-25 (#83): `audit`.)
 *
 * Handlers NEVER post. They return `{ ok, text }` and the caller posts, so every
 * handler is callable from a test with no Slack client.
 */

const { getDeterministicTask, DETERMINISTIC_TASKS } = require('./agent-task-catalogue');
// LOGIC CHANGE 2026-10-05 (WORK-TODO #10): the read-only report handlers moved to
// lib/command-renderers.js. The table below still registers every verb.
const {
    handleStatus, handleAgents, handleHolidays, handleChannels, renderHelp,
} = require('./command-renderers');

/**
 * Catalogue entries deliberately NOT exposed as commands, each with a reason. An entry
 * here is a decision; one in neither this nor COMMANDS is a gap the guard test catches.
 */
// #92: the standups run on demand as phrase built-ins (lib/conversation-builtins.js).
const NOT_COMMANDS = { 'watercooler-kickoff': '`ASK: kickoff standup`', 'watercooler-retro': '`ASK: retro standup`' };

/**
 * Render the whole table as help text. Built FROM the table, not written beside it:
 * a hand-maintained list drifts the first time someone adds a command.
 *
 * @returns {{ ok: boolean, text: string }}
 */
async function handleHelp() {
    // LOGIC CHANGE 2026-10-05 (WORK-TODO #10): the rendering moved to
    // lib/command-renderers.js renderHelp; it is still given this table and nothing else.
    return renderHelp(COMMANDS);
}

/**
 * Run a deterministic operation the task catalogue already declares.
 *
 * The handler posts nothing itself — the catalogue's `run` is responsible for its own
 * output and its own failure escalation, exactly as it is on a cron tick, so a verb
 * and its schedule cannot diverge. This returns the verdict, not the content.
 *
 * @param {object} ctx - { verb, slack, agent }
 * @returns {{ ok: boolean, text: string }}
 */
async function handleScheduledTask(ctx = {}) {
    const entry = COMMANDS[ctx.verb];
    const task = getDeterministicTask(entry.task);
    if (!task) {
        // Unreachable while the guard test is green; a loud failure beats a silent one.
        return { ok: false, text: `:x: \`${ctx.verb}\` maps to task \`${entry.task}\`, which the catalogue does not declare.` };
    }
    // LOGIC CHANGE 2026-09-16: no channel check for a handler that resolves its OWN destination
    // (critique, social); check-inbox posts into the agent it is handed, so it needs one.
    if (!entry.resolvesOwnChannel && (!ctx.agent || !ctx.agent.channel)) {
        return { ok: false, text: `:x: \`${ctx.verb}\` needs an agent with a channel to report into.` };
    }
    try {
        // LOGIC CHANGE 2026-10-02: `onDemand: true` - a person asked, so a handler
        // that is quiet on its cron tick (check-inbox) reports anyway.
        const verdict = await task.run({ slack: ctx.slack, agent: ctx.agent, onDemand: true });
        const ok = verdict?.ok !== false;
        // LOGIC CHANGE 2026-09-16: report the channel the HANDLER posted into, falling
        // back to the caller's agent. Naming ctx.agent.channel unconditionally would
        // send the operator to the wrong channel for a handler that posts elsewhere.
        const reported = verdict?.channel || (ctx.agent && ctx.agent.channel);
        return {
            ok,
            text: ok
                ? `:white_check_mark: Ran \`${ctx.verb}\` (${entry.task})${reported ? ` — it reports into <#${reported}>.` : '.'}`
                : `:x: \`${ctx.verb}\` reported failure: ${verdict?.error || verdict?.status || 'no reason given'}`,
        };
    } catch (err) {
        return { ok: false, text: `:x: \`${ctx.verb}\` threw: ${err.message}` };
    }
}
/**
 * THE TABLE. Verb -> handler. Everything else in this module exists to serve it.
 *
 * `kind`:
 *   'report'    — read-only; touches nothing, calls no model.
 *   'scheduled' — the same operation the cron registrar runs, named by `task` in
 *                 lib/agent-task-catalogue.js. Not redeclared here.
 *   'mutate'    — changes workspace state. The only kind that writes anything.
 */
const COMMANDS = {
    help: { summary: 'List every command in this table', kind: 'report', handler: handleHelp },
    status: { summary: 'Per-agent provider, model and adapter inputs, each with its source', kind: 'report', handler: handleStatus },
    agents: { summary: 'The agent surface: channel, join, poll, job, provider, reader', kind: 'report', handler: handleAgents },
    holidays: { summary: "Today's statutory holiday and pet awareness dates", kind: 'report', handler: handleHolidays },
    // LOGIC CHANGE 2026-12-06 (WORK-TODO #95): bot memory. The owner asked to save from any bot
    // channel, so remember/forget carry `anyChannel` (lib/agent-channel-verbs.js).
    remember: { summary: 'Save a fact to bot memory: `remember [topic:] <fact> [(replaces <id>)] [(until YYYY-MM-DD)]`', kind: 'mutate', anyChannel: true,
        bareArgs: /^[\s\S]+$/, handler: (ctx) => require('./memory-commands').handleRemember(ctx) },
    forget: { summary: 'Move a fact in bot memory to Past: `forget <id>`', kind: 'mutate', anyChannel: true,
        bareArgs: /^[mh]-[0-9a-z]+$/, handler: (ctx) => require('./memory-commands').handleForget(ctx) },
    memory: { summary: 'Bot memory: the map, `memory <topic>`, or `memory find <words>`', kind: 'report',
        bareArgs: /^([a-z]+|find\s+[\s\S]+)$/i, handler: (ctx) => require('./memory-commands').handleMemory(ctx) },
    // LOGIC CHANGE 2026-10-04 (WORK-TODO #9): the last n finished tasks, from the task
    // memory rather than the 24-hour queue. Spelled `history`, not `task history`: a
    // verb is the first word, and `task` would capture `ASK: task status`.
    history: {
        summary: 'The last n finished tasks (default 10, max 50) with when and how each ended',
        kind: 'report',
        handler: (ctx) => require('./task-history').handleHistory(ctx),
    },
    runs: { summary: 'Per agent over the last n days (default 7): runs, estimated cost, turns, p50/p95 duration, quiet gaps', kind: 'report', handler: (ctx) => require('./run-stats-report').handleRuns(ctx) }, // #86, 2026-11-25
    // LOGIC CHANGE 2026-10-04 (WORK-TODO #52): channels the bot is in vs channels an
    // agent or a *_CHANNEL_ID declares, both directions. One read-only Slack call.
    channels: {
        summary: 'Channels the bot is in vs channels agents declare, both directions',
        kind: 'report',
        handler: handleChannels,
    },
    // LOGIC CHANGE 2026-09-15: the activation verbs. Handlers live in
    // lib/agent-activation.js — this table registers verbs, it does not implement
    // them — and are required lazily so the router still loads in a test that wants
    // no registry. `available` lists what the markdown DEFINES; `activate` turns one
    // on and NEVER creates a Slack channel.
    available: {
        summary: 'List defined agents this workspace has not activated, and what each is waiting on',
        kind: 'report',
        handler: (ctx) => require('./agent-activation').handleAvailable(ctx),
    },
    activate: {
        summary: 'Activate a defined agent: resolve its channel, join, poll and schedule it',
        kind: 'mutate',
        handler: (ctx) => require('./agent-activation').handleActivate(ctx),
    },
    deactivate: {
        summary: 'Stop polling and scheduling an agent, keeping its resolved channel',
        kind: 'mutate',
        handler: (ctx) => require('./agent-activation').handleDeactivate(ctx),
    },
    // LOGIC CHANGE 2026-09-15: `create` makes a definition. Separate from
    // lib/agent-activation.js because it writes a TRACKED file the next pull discards,
    // not gitignored workspace state. It creates NO Slack channel and activates
    // nothing: the new definition is `planned`, with no schedule and no watches.
    create: {
        summary: 'Propose a new agent definition as a branch to merge (no Slack channel, not activated)',
        kind: 'mutate',
        handler: (ctx) => require('./agent-create').handleCreate(ctx),
    },
    ack: { summary: 'SqTools alerts waiting on you; `ack <id> silence|nag|close` acknowledges one', // #78, 2026-11-07
        kind: 'mutate', bareArgs: /^\S+\s+(silence|nag|close)$/i, handler: (ctx) => require('./sqtools-alert-ack').handleAck(ctx) },
    // LOGIC CHANGE 2026-11-25 (#88): the sender ledger. `unsubscribe` only reads, so it answers in the secretary's channel too.
    unsubscribe: { summary: 'Your noisiest bulk senders with their unsubscribe links (never opened by the bridge)', kind: 'report', handler: (ctx) => require('./mail-sender-commands').handleUnsubscribe(ctx) },
    // LOGIC CHANGE 2026-12-08 (#29): `sender <id> unsubscribe` sends the one-click request.
    sender: { summary: 'A bulk sender: `sender <id> unsubscribe` sends its one-click unsubscribe; `unsubscribed|keep` records what you did', kind: 'mutate',
        bareArgs: /^[0-9a-f]{3,8}\s+(unsubscribe|unsubscribed|keep)$/i, handler: (ctx) => require('./mail-sender-commands').handleSender(ctx) },
    'check-inbox': {
        summary: 'Run the deterministic inbox check now (same operation as the cron job)',
        kind: 'scheduled',
        task: 'check-inbox',
        handler: handleScheduledTask,
    },
    lock: { summary: 'The task lock and the queue; `lock clear` releases them when nothing is running', // #72, 2026-11-08
        kind: 'mutate', handler: (ctx) => require('./lock-command').handleLock(ctx) },
    provider: { summary: 'Switch agents to a provider as a branch to merge; lists every agent before and after', // #47, 2026-11-09
        kind: 'mutate', handler: (ctx) => require('./provider-switch').handleProvider(ctx) },
    'memory-review': { summary: 'Post the bot-memory facts not written or confirmed in 180 days, each with Still true / Forget (the monthly job, now)', kind: 'scheduled', task: 'memory-review', handler: handleScheduledTask }, // #95 phase 2, 2026-12-08
    audit: { summary: 'Run the nightly security review of the last 24 hours of commits now; posts in the security agent\'s channel', kind: 'scheduled', task: 'nightly-audit', resolvesOwnChannel: true, handler: handleScheduledTask }, // LOGIC CHANGE 2026-11-25 (#83)
    social: { summary: 'Run the social media daily now: snapshot, new-item drafts, weekly digest; publishes nothing', kind: 'scheduled', task: 'social-daily', resolvesOwnChannel: true, handler: handleScheduledTask }, // 2026-11-09
    ping: { summary: 'Send yourself the owner-inbox ping (a DM from the bot) to check your phone alerts for it', kind: 'mutate', // #96, 2026-12-09
        handler: (ctx) => require('./owner-inbox').handlePingTest(ctx) },
    // LOGIC CHANGE 2026-09-16: `critique`, on demand; the cron tick runs the same catalogue run().
    critique: {
        summary: "Run the jester's weekly critique now (same operation as the cron job)",
        kind: 'scheduled',
        task: 'weekly-critique',
        // It resolves the agent whose schedule declares this task, so the channel the
        // verb was typed in decides nothing about where the critique lands.
        resolvesOwnChannel: true,
        handler: handleScheduledTask,
    },
};

/**
 * Split an ASK body into a verb and the rest.
 *
 * Case-insensitive on the verb only, and anchored at the start: a verb is the FIRST
 * word or nothing. This deliberately does not search the body — the same misparse
 * `lib/task-parser.js` was fixed for, where an unanchored match found a label inside
 * prose, applies here.
 *
 * @param {string} text
 * @returns {{ verb: string|null, args: string }}
 */
function parseCommand(text) {
    const trimmed = typeof text === 'string' ? text.trim() : '';
    if (!trimmed) return { verb: null, args: '' };
    const [first, ...rest] = trimmed.split(/\s+/);
    // LOGIC CHANGE 2026-12-06 (WORK-TODO #95): `remember: <fact>` is how the owner types it,
    // so one trailing colon on the verb is ignored.
    const verb = first.toLowerCase().replace(/:$/, '');
    return Object.prototype.hasOwnProperty.call(COMMANDS, verb)
        ? { verb, args: rest.join(' ') }
        : { verb: null, args: '' };
}

/**
 * Is this ASK body a registered command?
 * @param {string} text
 * @returns {boolean}
 */
function isCommand(text) {
    return parseCommand(text).verb !== null;
}

/**
 * LOGIC CHANGE 2026-10-04 (WORK-TODO #64, the safe half): is this body a verb typed
 * on its own? bridge-agent.js uses it to REFUSE such a body in an agent channel instead
 * of letting a model answer it as conversation. Deliberately narrow: the verb alone, or
 * the verb and ONE argument that is a number or a known agent id (`history 20`,
 * `status secretary`). "create a post about the sale" and "help me" start with a verb
 * and are requests to the agent, so they are left to the agent.
 * @param {string} text
 * @param {string[]} [agentIds] - Ids that count as a verb argument.
 * @returns {boolean}
 */
function isBareCommand(text, agentIds = []) {
    const { verb, args } = parseCommand(text);
    if (!verb) return false;
    const arg = args.trim();
    // LOGIC CHANGE 2026-11-07 (#78), generalised 2026-11-25 (#88): an entry's `bareArgs` (`ack <id> nag`) is a command, never a request.
    if (COMMANDS[verb].bareArgs && COMMANDS[verb].bareArgs.test(arg)) return true;
    return arg === '' || /^\d+$/.test(arg) || agentIds.includes(arg);
}

/**
 * Run a command. Returns a verdict; it never throws and never posts.
 *
 * @param {string} text - The ASK body.
 * @param {object} [ctx] - { slack, agent, channelId, userId }
 * @returns {Promise<{ handled: boolean, ok?: boolean, text?: string, verb?: string }>}
 */
async function runCommand(text, ctx = {}) {
    const { verb, args } = parseCommand(text);
    if (!verb) return { handled: false };
    try {
        const result = await COMMANDS[verb].handler({ ...ctx, verb, args });
        return { handled: true, verb, ok: result.ok, text: result.text };
    } catch (err) {
        // A handler that throws is a defect, not a user error — say so rather than
        // falling through to the LLM, which would answer a question about the system
        // by guessing.
        return { handled: true, verb, ok: false, text: `:x: \`${verb}\` failed: ${err.message}` };
    }
}

/** Every verb in the table. Used by the guard test and by help. @returns {string[]} */
function listVerbs() {
    return Object.keys(COMMANDS).sort();
}

module.exports = {
    COMMANDS,
    NOT_COMMANDS,
    DETERMINISTIC_TASKS,
    parseCommand,
    isCommand,
    isBareCommand,
    runCommand,
    listVerbs,
};
