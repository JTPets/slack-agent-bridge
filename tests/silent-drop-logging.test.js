/**
 * tests/silent-drop-logging.test.js
 *
 * Regression tests for the 2026-09-12 "silent noop" defect and its neighbours.
 *
 * What broke: a Slack message with no TASK:/ASK: prefix, arriving while
 * NATURAL_CONVERSATION_MODE was unset, fell through all three branches of the
 * poll loop and logged nothing at all. From outside, a message that is quietly
 * discarded and a bot that is down look identical - which is what turned a
 * one-line cause into an afternoon of diagnosis.
 *
 * These tests pin two things:
 *   1. describeSkipReason names a reason for every fall-through shape.
 *   2. The poll loop actually calls it - a helper nobody invokes is the same
 *      silent-discard defect wearing a function name.
 */

'use strict';

// LOGIC CHANGE 2026-12-06 (WORK-TODO #10): describeSkipReason moved out of bridge-agent.js
// into lib/skip-reason.js and is tested as the real module with real messages; the poll
// loop's call to it is lib/poll-sweep.js. Before the move this suite lifted the function
// out of bridge-agent.js by source text and ran it against stubbed predicates.
const { describeSkipReason: realDescribe } = require('../lib/skip-reason');
const { partSource } = require('./helpers/bridge-sources');

const source = partSource('poll-sweep');

/** describeSkipReason with the natural-conversation switch and processed set given. */
function loadDescribeSkipReason({ natural = false, processed = [] } = {}) {
    return (msg) => realDescribe(msg, { naturalMode: natural, isTaskProcessed: (ts) => processed.includes(ts) });
}

const DONE = [{ name: require('../lib/message-kind').EMOJI_DONE }];

describe('describeSkipReason', () => {
    test('names NATURAL_CONVERSATION_MODE for an unprefixed message when the mode is off', () => {
        // This is the exact case that produced zero log output before the fix.
        const describeSkipReason = loadDescribeSkipReason();
        expect(describeSkipReason({ ts: '1.1', text: 'hey can you check the inbox' }))
            .toBe('no TASK:/ASK: prefix and NATURAL_CONVERSATION_MODE is off');
    });

    test('names the rejecting predicate when natural mode is on', () => {
        const describeSkipReason = loadDescribeSkipReason({ natural: true });
        expect(describeSkipReason({ ts: '1.1', text: 'hello' }))
            .toBe('unprefixed message rejected by isNaturalConversationMessage');
    });

    test('names the reaction-based dedup for an already-handled TASK: message', () => {
        const describeSkipReason = loadDescribeSkipReason();
        expect(describeSkipReason({ ts: '1.1', text: 'TASK: do a thing', reactions: DONE }))
            .toBe('TASK: message already carries a done/failed reaction');
    });

    test('names the processed-tasks dedup for an already-answered ASK: message', () => {
        const describeSkipReason = loadDescribeSkipReason({ processed: ['1.1'] });
        expect(describeSkipReason({ ts: '1.1', text: 'ASK: bulletins' }))
            .toBe('ASK: message already recorded in processed-tasks.json');
    });

    test('names the subtype for a system message', () => {
        const describeSkipReason = loadDescribeSkipReason();
        expect(describeSkipReason({ ts: '1.1', subtype: 'channel_join' }))
            .toBe('message subtype "channel_join" is not actionable');
    });

    test('names empty text', () => {
        const describeSkipReason = loadDescribeSkipReason();
        expect(describeSkipReason({ ts: '1.1', text: '   ' })).toBe('message has no text');
    });

    test('never echoes the message body into the log line', () => {
        // Log lines go to container stdout. Message bodies can carry customer detail
        // and, in the email pipeline, untrusted external content.
        const describeSkipReason = loadDescribeSkipReason();
        const secret = 'xoxb-not-a-real-token-9999';
        expect(describeSkipReason({ ts: '1.1', text: secret })).not.toContain(secret);
    });
});

describe('poll loop wiring', () => {
    test('the poll loop logs the skip reason on the fall-through path', () => {
        expect(source).toMatch(
            /console\.log\(\s*`\[bridge-agent\] Skipped message in \$\{agentId\} channel \(\$\{channelId\}\) ts=\$\{msg\.ts\}: \$\{describeSkipReason\(msg, \{ naturalMode: deps\.naturalMode, isTaskProcessed: state\.isTaskProcessed \}\)\}`\s*\);/
        );
        // ...and only when no path took the message.
        expect(source).toMatch(/const taken = await handleMessage\(msg, channelInfo\);\s*if \(taken\) \{[\s\S]*?continue;\s*\}\s*console\.log\(\s*`\[bridge-agent\] Skipped message/);
    });

    test('the natural-conversation branch returns a taken verdict, so the skip log is not reached', () => {
        const naturalBranch = source.slice(
            source.indexOf('Natural conversation in ${agentId} channel'),
            source.indexOf('return null;')
        );
        expect(naturalBranch).toContain("return 'handled';");
    });
});
