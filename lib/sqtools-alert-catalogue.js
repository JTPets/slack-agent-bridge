/**
 * lib/sqtools-alert-catalogue.js
 *
 * THE catalogue of SqTools alert subjects: which kind each is, its severity, its plain
 * title and what to do next. A copy of SqTools' own subject templates
 * (JTPets/SquareDashboardTool at 0eef658), read by lib/sqtools-alerts.js classify().
 *
 * LOGIC CHANGE 2026-12-08 (WORK-TODO #93 part 2): moved out of lib/sqtools-alerts.js,
 * which keeps the recognition and classification, so the list can grow without the
 * logic file crossing 300 lines; and three daily subjects that arrived every day as
 * "Unrecognised SqTools alert" are catalogued (see DAILY_REPORT and below_zero).
 *
 * Pure data and one pattern.
 */

'use strict';

const SEVERITY = Object.freeze({ ACTION: 'action', REVIEW: 'review', INFO: 'info', OK: 'ok' });

// Severities that wait for the owner, acknowledged with `ASK: ack <id> silence|nag|close`
// (lib/sqtools-alert-ack.js, 2026-11-07). The buttons are the rest of WORK-TODO #78.
const NEEDS_ACK = new Set([SEVERITY.ACTION, SEVERITY.REVIEW]);

/**
 * The catalogue. `match` runs against the subject with the `[SqTools] ALERT: ` or
 * `[SqTools] CRITICAL: ` prefix removed. First match wins, so specific entries
 * come before general ones. `source` is the SqTools file that sends it.
 */
const KINDS = [
    // ---- action ----
    { kind: 'square_connection', match: /^Square connection needs attention/i, severity: SEVERITY.ACTION,
        title: 'Square connection needs attention', source: 'utils/square-token.js',
        next: 'SqTools cannot renew the Square token, so syncs and price pushes stop. Reconnect Square in SqTools settings.' },
    { kind: 'price_not_saved', match: /price\(s\) LIVE in Square but NOT saved in SqTools/i, severity: SEVERITY.ACTION,
        title: 'Prices live in Square but not saved in SqTools', source: 'services/square/square-pricing.js',
        next: 'Square and SqTools disagree on these prices. Re-save them in SqTools before the next sync overwrites one side.' },
    { kind: 'webhook_dead', match: /^Webhook dead:/i, severity: SEVERITY.ACTION,
        title: 'Square webhook permanently failed', source: 'utils/webhook-retry.js',
        next: 'A Square event was dropped after every retry. The change it carried is missing until a full sync.' },
    { kind: 'clearance_restocked', match: /Clearance Items? Restocked/i, severity: SEVERITY.ACTION,
        title: 'Clearance item restocked: enter new expiry date', source: 'services/webhook-handlers/inventory-restock-guard.js',
        next: 'Enter the expiry date on the new stock in SqTools Expiry Discounts, or it keeps clearance pricing.' },
    { kind: 'restocked_from_zero', match: /Restocked From Zero/i, severity: SEVERITY.ACTION,
        title: 'Restocked from zero: enter new expiry date', source: 'services/webhook-handlers/inventory-restock-guard.js',
        next: 'Enter the expiry date on the new stock in SqTools Expiry Discounts.' },
    { kind: 'seniors_failed', match: /^Seniors Discount Failed/i, severity: SEVERITY.ACTION,
        title: 'Seniors discount failed', source: 'jobs/seniors-day-job.js',
        next: 'The seniors pricing rule was not applied or removed. Check it in Square before the till opens.' },
    { kind: 'min_max_sync_failed', match: /^Auto Min\/Max Square Sync Failed/i, severity: SEVERITY.ACTION,
        title: 'Auto min/max could not sync to Square', source: 'jobs/auto-min-max-job.js',
        next: 'New minimums were computed but not written to Square, so stock alerts use the old ones.' },
    { kind: 'min_max_aborted', match: /^Auto Min\/Max Aborted/i, severity: SEVERITY.ACTION,
        title: 'Auto min/max stopped itself', source: 'services/inventory/auto-min-max-service.js',
        next: 'A guardrail stopped the adjustment (stale sales data or too many changes). Review the min/max history page.' },
    { kind: 'promo_revert_failed', match: /^Promo Revert Failed|revert error\(s\)/i, severity: SEVERITY.ACTION,
        title: 'Subscriber promo revert failed', source: 'jobs/promo-expiry-job.js',
        next: 'A subscriber is still on promo pricing. Revert it by hand.' },
    { kind: 'sync_failed', match: /Sync Partial Failure/i, severity: SEVERITY.ACTION,
        title: 'Sync partly failed', source: 'jobs/sync-job.js, server.js',
        next: 'Some SqTools data is out of date with Square (or Google Merchant Center) until the next good sync.' },
    { kind: 'loyalty_refund_failed', match: /^Loyalty refund reversal failed/i, severity: SEVERITY.ACTION,
        title: 'Loyalty refund reversal failed', source: 'services/webhook-handlers/order-handler/index.js',
        next: 'A refunded order kept its loyalty credit. Reverse it by hand.' },
    { kind: 'subscription_lookup_failed', match: /^Subscription plan lookup failed/i, severity: SEVERITY.ACTION,
        title: 'Subscription plan lookup failed', source: 'utils/subscription-handler.js',
        next: 'A subscriber sign-up was stopped to avoid wrong billing.' },
    { kind: 'account_locked', match: /^Account locked/i, severity: SEVERITY.ACTION,
        title: 'SqTools account locked', source: 'services/auth/sign-in-session.js',
        next: 'Repeated failed sign-ins locked an account. If it was not you or staff, treat it as an attack.' },
    { kind: 'webhook_signature_abuse', match: /^Webhook signature failures/i, severity: SEVERITY.ACTION,
        title: 'Forged webhook attempts', source: 'services/webhook-handlers/webhook-signature.js',
        next: 'Something is sending SqTools fake Square webhooks.' },
    { kind: 'alert_undeliverable', match: /^Merchant alert undeliverable/i, severity: SEVERITY.ACTION,
        title: 'A SqTools alert had no recipient', source: 'utils/email-notifier.js',
        next: 'A store alert was not sent at all. Add a recipient for that merchant.' },
    { kind: 'job_failed', match: /^Job (FAILED|WARN):/i, severity: SEVERITY.ACTION,
        title: 'Scheduled job reported a problem', source: 'utils/job-status.js',
        next: 'A SqTools scheduled job failed or warned. The email names the job and the failure.' },
    { kind: 'automation_digest_problems', match: /^Automation digest: \d+ problem/i, severity: SEVERITY.ACTION,
        title: 'Automation digest found problems', source: 'utils/automation-digest.js',
        next: 'The daily digest lists the jobs that are not OK.' },
    { kind: 'logged_error', match: /^Logged error:/i, severity: SEVERITY.ACTION,
        title: 'SqTools logged an error', source: 'utils/error-log-alert.js',
        next: 'An error reached the SqTools error log.' },
    // ---- review ----
    // Cycle count severity depends on the body (discrepancies); see classify().
    { kind: 'cycle_count', match: /^Cycle Count Report/i, severity: SEVERITY.REVIEW,
        title: 'Cycle count report', source: 'services/inventory/cycle-count-service.js',
        next: 'Review the counted items that did not match what SqTools expected.' },
    { kind: 'loyalty_review', match: /^Loyalty credit to review/i, severity: SEVERITY.REVIEW,
        title: 'Loyalty credit to review', source: 'services/loyalty-admin/attribution-review-service.js',
        next: 'A delivered order needs a decision on who gets the loyalty credit.' },
    { kind: 'loyalty_coverage_gap', match: /^Loyalty: \d+ new item\(s\) not in any offer/i, severity: SEVERITY.REVIEW,
        title: 'New items not in any loyalty offer', source: 'jobs/loyalty-coverage-gap-job.js',
        next: 'Add them to an offer or confirm they are excluded.' },
    { kind: 'trial_expiry', match: /^Trial Expiry Report/i, severity: SEVERITY.REVIEW,
        title: 'Subscriber trial expiry report', source: 'jobs/trial-expiry-job.js',
        next: null },
    // ---- info ----
    // LOGIC CHANGE 2026-12-08 (WORK-TODO #93 part 2): "<item> went below zero (-N)" arrived
    // most days as Unrecognised (orange, "need you"). Recorded as INFO, not REVIEW, on the
    // owner's rule of 2026-12-06 (fewer alerts that reach him): it is posted and kept for
    // the secretary, and needs no acknowledgement. Not anchored: the item name leads.
    { kind: 'below_zero', match: /went below zero\s*\(-?\d+(?:\.\d+)?\)/i, severity: SEVERITY.INFO,
        title: 'Item stock went below zero', source: 'SqTools (subject observed 2026-12-06; sender file not read)',
        next: 'Square sold more than SqTools had on hand. Recount the item when convenient.' },
    { kind: 'min_stock_adjusted', match: /^Min Stock Auto-Adjustment/i, severity: SEVERITY.INFO,
        title: 'Minimum stock levels adjusted', source: 'services/inventory/auto-min-max-summary.js',
        next: null },
    { kind: 'expiry_discount_report', match: /^Expiry Discount (Report|Automation Report)/i, severity: SEVERITY.INFO,
        title: 'Expiry discounts changed', source: 'jobs/expiry-discount-job.js, routes/expiry-discounts.js',
        next: null },
    { kind: 'loyalty_merged', match: /^Loyalty: \d+ customer\(s\) merged/i, severity: SEVERITY.INFO,
        title: 'Loyalty customers merged', source: 'jobs/loyalty-merge-sweep-job.js',
        next: null },
    { kind: 'promo_expiry_report', match: /^Promo Expiry Report/i, severity: SEVERITY.INFO,
        title: 'Subscriber promos reverted', source: 'jobs/promo-expiry-job.js',
        next: null },
    // ---- ok ----
    { kind: 'job_ok', match: /^Job OK:/i, severity: SEVERITY.OK,
        title: 'Scheduled job OK', source: 'utils/job-status.js', next: null },
    { kind: 'automation_digest_ok', match: /^Automation digest: all jobs OK/i, severity: SEVERITY.OK,
        title: 'Automation digest: all OK', source: 'utils/automation-digest.js', next: null },
];

// LOGIC CHANGE 2026-12-08 (WORK-TODO #93 part 2): SqTools now prefixes its daily
// summaries "Daily report — <merchant>: " or "Daily report: " ahead of a subject the
// catalogue already knows ("Daily report — JT Pets: Min Stock Auto-Adjustment: 3 reduced,
// 1 increased", "Daily report: Loyalty: 2 new item(s) not in any offer"). The prefix is
// removed before KINDS is matched, with or without an ALERT: marker in front of it.
const DAILY_REPORT = /^Daily report(?:\s*[\u2014\u2013-]\s*[^:]+)?:\s*/i;

// Subjects that carry no ALERT:/CRITICAL: marker.
const HEARTBEAT = { kind: 'heartbeat', severity: SEVERITY.OK, title: 'SqTools daily heartbeat', source: 'utils/email-notifier.js', next: null };
const TEST_EMAIL = { kind: 'test_email', severity: SEVERITY.OK, title: 'SqTools test email', source: 'utils/email-notifier.js', next: null };
const CRITICAL = { kind: 'critical', severity: SEVERITY.ACTION, title: 'SqTools critical error', source: 'utils/email-notifier.js',
    next: 'SqTools hit an error it could not handle (the email carries the stack trace). Check the app is up.' };
const UNRECOGNISED = { kind: 'unrecognised', severity: SEVERITY.REVIEW, title: 'Unrecognised SqTools alert', source: null,
    next: 'SqTools sent an alert this bridge has no entry for. Read it, then add it to lib/sqtools-alerts.js.' };

module.exports = { SEVERITY, NEEDS_ACK, KINDS, DAILY_REPORT, HEARTBEAT, TEST_EMAIL, CRITICAL, UNRECOGNISED };
