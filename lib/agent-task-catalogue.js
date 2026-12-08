/**
 * lib/agent-task-catalogue.js
 *
 * WHAT scheduled tasks exist. `lib/agent-scheduler.js` owns WHEN and HOW they fire.
 *
 * LOGIC CHANGE 2026-09-15: Extracted verbatim from `lib/agent-scheduler.js` (WORK-TODO
 * #10). The concern boundary is catalogue vs. registrar: everything here is a
 * declaration of a task that can be scheduled — an LLM prompt template, or a
 * deterministic handler — and none of it knows anything about cron, channels or Slack.
 * The registrar it came from does nothing else but that.
 *
 * Nothing was renamed and no behaviour changed: `TASK_TEMPLATES`, `DETERMINISTIC_TASKS`,
 * `getTaskTemplate` and `getDeterministicTask` are re-exported from
 * `lib/agent-scheduler.js`, so every existing caller keeps working against the same
 * names. This repository cannot prove a pure move is behaviour-preserving — see the
 * commit body for what smoke actually covers here, which is nothing.
 */

'use strict';

// Task templates for scheduled jobs
const TASK_TEMPLATES = {
    'morning-briefing': {
        description: 'Morning briefing',
        // LOGIC CHANGE 2026-11-25 (WORK-TODO #85): written from the facts the bridge
        // injects, which now include the weather and holidays. The old text asked a
        // no-tools run to find the weather and read overnight email; on bad mornings it
        // deliberated for 13-15 minutes and was twice refused by the model's safeguards.
        // LOGIC CHANGE 2026-12-07: the facts now carry every owner task, so the briefing
        // itself keeps to the top 5 (it was the context that was cut before).
        instructions: `Write the morning briefing for John from the facts given above this message. You have no tools and cannot look anything up, so do not try.
Cover, in this order:
1. Today's calendar
2. Weather
3. SqTools alerts and anything else that needs John today
4. Pending owner tasks: how many, and the top 5 by priority (the full list above is for when John asks about them)
5. Holidays or pet awareness dates
If the facts above say a section is unavailable or empty, say so in one line. Keep it short and reply with the briefing text only.`,
    },
    // LOGIC CHANGE 2026-11-25 (WORK-TODO #83): `nightly-audit` moved to DETERMINISTIC_TASKS.
    // As a template it asked a model with no clone and no git to review 24 hours of
    // commits, and every night's report said it could not.
    'draft-weekly-posts': {
        description: 'Draft weekly LinkedIn posts',
        instructions: `Draft LinkedIn content for the coming week. Create:
1. One founder journey post (lessons learned, challenges faced)
2. One technical/building-in-public post (AI, automation, Raspberry Pi)
3. One pet industry insight or tip
4. One engagement post (question or conversation starter)

For each post:
- Hook in first line
- Story or insight
- Clear takeaway
- No buzzwords, ADHD-friendly short paragraphs

Post drafts for John's review and approval.`,
    },
    'content-calendar': {
        description: 'Social media content planning',
        instructions: `Update the content calendar and prepare posts. Tasks:
1. Review engagement metrics from recent posts
2. Plan content for the next week
3. Draft 2-3 posts for immediate scheduling
4. Suggest content themes based on upcoming pet awareness dates
5. Note any trending topics in the pet community

Keep content authentic, avoid corporate-speak. Post calendar and drafts for review.`,
    },
    'weekly-analytics': {
        description: 'Weekly marketing analytics review',
        instructions: `Compile the weekly marketing analytics report. Include:
1. Google Business Profile metrics (views, calls, directions)
2. Website traffic and conversion trends
3. Review/reputation monitoring summary
4. Competitor activity notes
5. ROI analysis of any paid campaigns
6. Recommended actions with expected impact

Post the analytics summary with actionable insights.`,
    },
};

// LOGIC CHANGE 2026-09-14: Deterministic scheduled tasks.
//
// A task name here runs CODE on its cron tick instead of posting a TASK: message
// for an LLM to interpret. `check-inbox` was the first: its template told a model
// to "check the email inbox and triage messages", and the model it reached had no
// mailbox access of any kind - lib/integrations/gmail.js had exactly one caller in
// the whole repository (morning-digest.js) and this was not it. Every 30 minutes
// between 09:00 and 21:00 the bridge asked an LLM to read an inbox it could not
// see, and whatever came back was posted as an inbox summary.
//
// Handlers are required to return a verdict object and to escalate their own
// failures; the scheduler only logs. See lib/email-check.js.
/** A standup as a deterministic task: runStandup's result as a scheduler verdict. */
function standupTask(type) {
    return {
        description: `The ${type} standup in #sqtools-ops`,
        run: async ({ slack }) => {
            const { runStandup } = require('./watercooler');
            const result = await runStandup(slack, process.env.OPS_CHANNEL_ID, type);
            return {
                ok: Boolean(result && result.success),
                channel: process.env.OPS_CHANNEL_ID || null,
                error: result && result.errors && result.errors.length ? result.errors.join('; ') : null,
            };
        },
    };
}

const DETERMINISTIC_TASKS = {
    'check-inbox': {
        description: 'Check and triage email inbox',
        // LOGIC CHANGE 2026-10-02: `onDemand` is set by lib/command-router.js when a
        // person runs the verb; the cron tick leaves it unset, so a scheduled check
        // stays quiet unless something needs attention (lib/email-check-report.js).
        run: async ({ slack, agent, onDemand = false }) => {
            // Required lazily: this module is loaded by tests that do not want
            // gmail/googleapis pulled in, and by bridge-agent at startup.
            const { runInboxCheck } = require('./email-check');
            // LOGIC CHANGE 2026-11-02: SqTools alerts in this check go to the secretary's
            // channel when she is active and resolved (lib/sqtools-alert-intake.js).
            const secretary = require('./agent-registry').getAgent('secretary');
            const secretaryChannelId = secretary && secretary.status !== 'planned' ? secretary.channel : null;
            return runInboxCheck({ slack, channelId: agent.channel, onDemand, secretaryChannelId });
        },
    },
    // LOGIC CHANGE 2026-11-09: the social media agent's daily run (lib/social-daily.js):
    // platform snapshot, new-item drafts with Publish/Edit/Reject buttons, and the
    // Monday digest. It resolves the social-media agent itself, so `ASK: social` typed
    // anywhere posts in that agent's channel. Nothing it does publishes a post.
    'social-daily': {
        description: 'Social media snapshot, new-item drafts and the weekly digest',
        run: async ({ slack, agent, onDemand = false }) => {
            const { runSocialDaily } = require('./social-daily');
            const own = agent && agent.id === 'social-media' ? agent : require('./agent-registry').getAgent('social-media');
            const { notifyOps } = require('./notify-owner');
            const verdict = await runSocialDaily({ slack, agent: own, onDemand, notify: (t) => notifyOps(t) });
            return { ok: verdict.ok, channel: own && own.channel, error: verdict.ok ? null : verdict.text };
        },
    },
    // LOGIC CHANGE 2026-11-25 (WORK-TODO #83): the nightly security review, in-process.
    // Code clones each REPOS entry with a day of history and reads the 24-hour diff; the
    // model reviews it with no tools in an empty temp dir (lib/nightly-security-review.js).
    // It resolves the security agent itself, so `ASK: audit` posts in that agent's channel.
    'nightly-audit': {
        description: 'Nightly security review of the last 24 hours of commits',
        run: async ({ slack, agent }) => {
            const { runNightlyReview } = require('./nightly-security-review');
            return runNightlyReview({ slack, agent });
        },
    },
    // LOGIC CHANGE 2026-12-06 (WORK-TODO #92): the Monday kickoff and Friday retro
    // standups, in-process. They were started by host cron on the Raspberry Pi
    // (scripts/watercooler.js), which died, so neither had run on its own since. Both post
    // to #sqtools-ops, as `ASK: standup` and the script always did. Scheduled from the
    // bridge agent's `schedules:` map (scheduleEntries below).
    'watercooler-kickoff': standupTask('kickoff'),
    'watercooler-retro': standupTask('retro'),
    // LOGIC CHANGE 2026-12-08 (WORK-TODO #95 phase 2): the monthly "still true?" post of
    // bot-memory facts nobody wrote or confirmed in 180 days (lib/memory-review.js).
    'memory-review': {
        description: 'Monthly still-true post of old bot-memory facts',
        run: async ({ slack, agent, onDemand = false }) => require('./memory-review').runMemoryReview({ slack, agent, onDemand }),
    },
    // LOGIC CHANGE 2026-09-16: `weekly-critique` MOVED here from TASK_TEMPLATES
    // (WORK-TODO #53, docs/JESTER-DESIGN.md). As a template it posted the prose
    // "Review the week's activities and provide contrarian takes" as a TASK: message,
    // with NO material attached: an agent's task cannot read Slack history (not even
    // its own channel) and its scratch clone is `--depth 1`, so the model was asked to
    // review a week it had never been shown. It would have written something that read
    // like a review. Same defect as `check-inbox` before 2026-09-14, same fix — code
    // gathers the facts, the model is given them.
    //
    // The handler still calls a model, which `check-inbox` does not. "Deterministic"
    // here means the MATERIAL is computed and the DESTINATION is decided by code; the
    // critique itself is a judgement and is the one part a model is for.
    'weekly-critique': {
        description: 'Weekly critique of the computed digest, in the jester\'s voice',
        run: async ({ slack, agent }) => {
            // Lazily required for the same reason as above: this module is loaded at
            // startup and by tests that want neither an LLM client nor a git subprocess.
            const { runWeeklyCritique } = require('./weekly-critique');
            return runWeeklyCritique({ slack, agent });
        },
    },
};

/**
 * Get the deterministic handler for a scheduled task, if there is one.
 *
 * @param {string} taskName - Name of the scheduled task
 * @returns {{ description: string, run: Function } | null}
 */
function getDeterministicTask(taskName) {
    return DETERMINISTIC_TASKS[taskName] || null;
}

/**
 * Get the task template for a scheduled task.
 *
 * @param {string} taskName - Name of the scheduled task
 * @returns {{ description: string, instructions: string } | null}
 */
function getTaskTemplate(taskName) {
    return TASK_TEMPLATES[taskName] || null;
}

/**
 * Every scheduled job an agent declares: its one `schedule: { cron, task }` and, since
 * 2026-12-06 (WORK-TODO #92), any entries of a `schedules:` map of task name -> cron, for
 * an agent with more than one job (the bridge's two standups). The frontmatter codec
 * holds one level of nested map and no list of maps, which is why it is keyed by task.
 *
 * @param {object} agent
 * @returns {Array<{ cron: string|undefined, task: string|undefined }>}
 */
function scheduleEntries(agent) {
    const entries = [];
    if (agent && agent.schedule) entries.push({ cron: agent.schedule.cron, task: agent.schedule.task });
    const more = agent && agent.schedules;
    if (more && typeof more === 'object') {
        for (const [task, cron] of Object.entries(more)) entries.push({ cron, task });
    }
    return entries;
}

module.exports = {
    TASK_TEMPLATES,
    scheduleEntries,
    DETERMINISTIC_TASKS,
    getTaskTemplate,
    getDeterministicTask,
};
