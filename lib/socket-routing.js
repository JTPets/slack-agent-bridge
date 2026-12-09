'use strict';

/**
 * The three seams the Socket Mode connection calls, routed to their handlers.
 *
 * LOGIC CHANGE 2026-12-06 (WORK-TODO #10): moved unchanged out of bridge-agent.js's
 * startSocketMode call. lib/slack-socket.js is the connection; this is what each kind of
 * envelope reaches. Every handler resolves and never rejects, so nothing here can delay
 * or kill the poll loop. History moved with each seam:
 *
 * - onSlashCommand (2026-09-15): /dispatch opens its form. Authorisation is
 *   isUserAuthorized, the SAME allowlist the poll loop applies, and it has to be applied
 *   here: the form's post is a BOT post, which the poll loop lets through.
 * - onInteractive: a social post draft's buttons and Edit form first (2026-11-09; THE
 *   ONLY path from a draft to a live post), then a SqTools alert button (2026-11-07,
 *   #78), then everything else, the /dispatch form's view_submission. The form posts
 *   through the bot-task ledger (2026-11-25, #81) to a channel in the poll set, read at
 *   submit time (2026-10-04, #46), and starts a poll at once (2026-10-04, #4). githubOrg
 *   is deliberately not passed: lib/dispatch-message.js then uses the parser's own
 *   default, so the generator and the parser cannot disagree about a bare repo name.
 * - onMessageSignal (2026-11-08, #4): THE WAKE SEAM. A channel id, nothing else.
 * - owner-inbox buttons (2026-12-09, #96): Approve / Reject / Done / Snooze on the owner's
 *   batch DM, routed first in onInteractive (lib/owner-inbox-buttons.js).
 */

const { handleSlashCommand, handleViewSubmission } = require('./dispatch-command');
const botTaskLedger = require('./bot-task-ledger');
const sqtoolsAlertButtons = require('./sqtools-alert-buttons');
const socialButtons = require('./social-buttons');
const memoryButtons = require('./memory-buttons');
const inboxButtons = require('./owner-inbox-buttons');

/**
 * @param {object} deps - { slack, isUserAuthorized, postToOps, watchedChannels, pollNow, pollWake }
 * @returns {{ onSlashCommand, onInteractive, onMessageSignal }}
 */
function buildSocketHandlers({ slack, isUserAuthorized, postToOps, watchedChannels, pollNow, pollWake }) {
  const updateMessage = (args) => slack.chat.update(args);
  const postEphemeral = (args) => slack.chat.postEphemeral(args);
  const openView = (args) => slack.views.open(args);

  return {
    onSlashCommand: (envelope) =>
      handleSlashCommand(envelope, {
        openView, postEphemeral, isAuthorized: isUserAuthorized, notify: postToOps,
      }),

    onInteractive: (envelope) => (inboxButtons.isInboxAction(envelope && envelope.body)
      ? inboxButtons.handleInboxAction(envelope, {
        isAuthorized: isUserAuthorized, slack, postEphemeral, notify: postToOps,
      })
      : socialButtons.isSocialInteraction(envelope && envelope.body)
      ? socialButtons.handleSocialInteraction(envelope, {
        isAuthorized: isUserAuthorized, updateMessage, postEphemeral, openView, notify: postToOps,
      })
      // LOGIC CHANGE 2026-12-08 (WORK-TODO #95 phase 2): bot-memory Save/Skip and Still true/Forget.
      : memoryButtons.isMemoryAction(envelope && envelope.body)
      ? memoryButtons.handleMemoryAction(envelope, {
        isAuthorized: isUserAuthorized, updateMessage, postEphemeral, notify: postToOps,
      })
      : sqtoolsAlertButtons.isAckAction(envelope && envelope.body)
      ? sqtoolsAlertButtons.handleAckAction(envelope, {
        isAuthorized: isUserAuthorized, updateMessage, postEphemeral, notify: postToOps,
      })
      : handleViewSubmission(envelope, {
        postMessage: (args) => botTaskLedger.postBridgeTask(slack, { ...args, unfurl_links: false }, { onUnrecorded: postToOps }),
        isAuthorized: isUserAuthorized,
        watchedChannels,
        onDispatched: () => pollNow('dispatch'),
        notify: postToOps,
      })),

    onMessageSignal: (channel) => pollWake.wake(channel),
  };
}

module.exports = { buildSocketHandlers };
