# Work Backlog

**Format this file declares for itself, and is now in.** One `###` heading per **open**
item. Stable numeric IDs, never reused and never renumbered — order *within* a tier is the
rank, the number is only an address for cross-references. **The one exception, and its
rule:** when two branches allocate the same number, the side already on `main` keeps it and
the unmerged side is renumbered before it lands, because the merged addresses are the ones
already cited elsewhere. An ID that has ever been on `main` is never renumbered. That has
happened once — `#57`–`#61` on 2026-09-20, now `#62`–`#66`; **#67** is the class.
**Closed items are purged, not struck through:** the git history and the `Closes <ID>` commit body are the record, and a
file that keeps its own dead entries stops being readable as a list of work. The purge goes
in the same commit as the `Closes` line, and that is checked:
`node scripts/close-reconcile.js` exits 1 when a `Closes #N` reachable from `HEAD` leaves #N
here under the same title, and 2 (never 0) on a shallow clone. A reused number (#67) is
reported, not flagged. The index
below is **regenerated from the headings**, never appended to.

**Ranking axis:** blast radius on the live single-container deployment first — can the item
brick the bridge, silently corrupt its state, or does it unblock the hardening that
prevents those — then leverage per unit of effort.

Priority tiers: **P1** = can brick or silently degrade the running bridge, or unblocks
something that can — **or is a defect in the apparatus that tests other work** | **P2** =
real gap, no risk to the live process | **P3** = nice to have / uncertain ROI.

**The apparatus rule (from the closed #54, 2026-09-15; written here 2026-10-04 so it
outlives the item).** Before assigning a tier, ask whether the defect is in the system under
test or in the apparatus that tests it. A defect in the apparatus — a flaky suite, a gate
that cannot start, a gate red for a non-code reason, a suite that mutates what it measures —
is **P1 regardless of its symptom**, because every judgement made while it is open is
unverified. Two defects were ranked by their visible symptom and deferred on scope grounds
when they sat under verification: the `getRecentCompleted` ordering (P2, "cosmetic"; it made
`tests/task-queue.test.js` red in 25 of 40 runs, closed `3d7ad70`) and the suite writing
invented ids into the live `agents/shared/channel-map.json` (#50/#24, "latent"). The rule
is applied at filing time; it is not a mandate to re-rank the file.

**Every figure in this file carries the command that regenerates it.** A number with no
command was removed. A figure only regenerable off-repo (on the NAS, or from the live
container) says so and names the command anyway; it is an unverified lead from a checkout,
not a repo fact.

## Every item carries a filed date, and age is therefore computable

**As of the 2026-09-16 audit pass, no open item is undated.** Seventeen were — sixteen
with no date at all, plus **#4b**, whose date sat in its heading where the check below does
not see it. That is a third of the list, so every age-based figure was a floor rather than a fact — and age is
the sharpest signal `lib/critique-digest.js` has. The command that proves it:

```bash
# must print nothing: every open item carries a Filed date
node -e "
const fs=require('fs');const lines=fs.readFileSync('WORK-TODO.md','utf8').split('\n');
let id=null,buf=[];const out=[];
const flush=()=>{if(id===null)return;const t=buf.join('\n');
  if(!/\*\*Filed\s+\d{4}-\d{2}-\d{2}/i.test(t))out.push(id);};
for(const l of lines){const h=l.match(/^### ([0-9]+[a-z]?)\. /);
  if(h){flush();id=h[1];buf=[l];}else if(id!==null)buf.push(l);}
flush();out.forEach(i=>console.log('UNDATED #'+i));"
```

**How the seventeen dates were derived, and what they do and do not mean.** Each is the
commit that introduced the item's heading into this file, found with
`git log -S'<heading or distinctive phrase>' --reverse -- WORK-TODO.md`. The derivation
command is recorded on the item itself, so the date is checkable rather than asserted.
Thirteen resolve to `20dc049` (2026-09-13, "re-derive backlog from the system as it
actually runs"), one to `e2a19e2` (2026-09-13), one to `3dacba8` (2026-09-14), one to
`20dc049` under an earlier unnumbered heading, and #4b to `9d951f3` (2026-09-14).

**The caveat that matters more than the dates.** A filed date is when the item entered
*this file in its current form*, not when the problem started. Eleven items — **#4, #5,
#6, #7, #8, #9, #13, #14, #15, #16, #35** — have an ancestor heading in the 2026-04-05
seed `4b6ee4a`, so their substance has been open about **five and a half months**, not
three days. Each says so on its own entry. Reading `Filed 2026-09-13` as the age of those
eleven understates it by that whole interval; any age report over this file should use the
seed date for them, and the two facts are recorded separately rather than averaged into
one misleading number. Regenerate the ancestor list with
`git show 4b6ee4a:WORK-TODO.md | grep -nE '^### '`.

**Not derivable, and not invented:** nothing. All seventeen resolved to a commit. Had one
not, it would say so here rather than carry a guess.

## Counts — as commands, not figures

```bash
# total open items
grep -cE '^### [0-9]+[a-z]?\. ' WORK-TODO.md
# per tier
awk '/^## P1/{t="P1"} /^## P2/{t="P2"} /^## P3/{t="P3"} /^### [0-9]/{print t}' WORK-TODO.md | sort | uniq -c
# the index below must match the headings
grep -E '^### [0-9]+[a-z]?\. ' WORK-TODO.md | sed 's/^### //'
# no duplicate IDs (must print nothing)
grep -oE '^### [0-9]+[a-z]?\.' WORK-TODO.md | sort | uniq -d
```

On **2026-12-27** filing **#98** (every place the bridge acts on unchecked text, list only) those print **18** open items — **3** P1, **12** P2, **3** P3 — and no duplicate ID.

On **2026-12-09** filing **#96** (one owner inbox; phase 1 built) those print **17** open items — **3** P1, **11** P2, **3** P3 — and no duplicate ID.

On **2026-12-09** filing **#97** (what the 2026-12-09 security-review fixes left open) those print **16** open items — **3** P1, **10** P2, **3** P3 — and no duplicate ID.

On **2026-12-08** closing **#27** (hardening seen on the box and a real task run after it) and **#43** (the first `/dispatch` submission ran) those print **15** open items — **3** P1, **9** P2, **3** P3 — and no duplicate ID.

On **2026-12-08** building and closing **#5** (a running task asks the owner in its thread) those print **17** open items — **4** P1, **10** P2, **3** P3 — and no duplicate ID.

On **2026-12-08** building and closing **#16** (one thread per task in `#sqtools-ops`) those print **18** open items — **4** P1, **11** P2, **3** P3 — and no duplicate ID.

On **2026-12-08** building and closing **#29** (the one-click unsubscribe the owner approves per sender) those print **19** open items — **4** P1, **11** P2, **4** P3 — and no duplicate ID.

On **2026-12-07** closing **#86** on the owner's paste of the first weekly run-cost line from the box (posted Monday 2026-12-07, 33 runs over 2026-12-01..07), and recording that line on **#59**, those print **20** open items — **4** P1, **11** P2, **5** P3 — and no duplicate ID.

On **2026-12-06** building and closing **#94** (a complex TASK: split into approved subtasks) those print **21** open items — **4** P1, **11** P2, **6** P3 — and no duplicate ID.

On **2026-12-06** recording the owner's answers (closing **#41** on his word, filing **#94** and **#95**) those print **22** open items — **4** P1, **12** P2, **6** P3 — and no duplicate ID.

On **2026-12-06** building and closing **#92** (the standups scheduled in the bridge) those print **21** open items — **5** P1, **11** P2, **5** P3 — and no duplicate ID.

On **2026-12-06** building and closing **#91** (the nightly review in per-file parts, code first, coverage by code) those print **22** open items — **5** P1, **12** P2, **5** P3 — and no duplicate ID.

On **2026-12-06** closing **#47** and **#51** on the first branch pushed from the box (dd64126), those print **23** open items — **5** P1, **13** P2, **5** P3 — and no duplicate ID.

On **2026-12-06** closing **#78** on the owner's first button press and filing its remainder as **#93**, those print **25** open items — **5** P1, **15** P2, **5** P3 — and no duplicate ID.

On **2026-12-06** building and closing **#89** (prompt times in Toronto time) and **#90** (a deadline kill is a named failed stop) those print **25** open items — **5** P1, **15** P2, **5** P3 — and no duplicate ID.

On **2026-12-06** (close sweep at `7ea8afa`) closing **#81**, **#82**, **#83** and **#85** on box evidence read from `#sqtools-ops`, `#sqtools-alerts` and `#secretary-inbox`, and filing **#89**, **#90**, **#91** and **#92** from the same reading, those print **27** open items — **5** P1, **16** P2, **6** P3 — and no duplicate ID.

On **2026-11-25** filing **#88** (the secretary cannot tell important mail from junk; phase 1,
the unsubscribe list and sender ledger, built) those print **27** open items — **8** P1,
**14** P2, **5** P3 — and no duplicate ID.

On **2026-11-25** filing **#85** (the secretary's briefing ran silent for 15 minutes and was refused; built, closes after a week of observed briefings) and **#86** (per-agent run cost is summed nowhere; P3), on top of B32 (`1d70fe8`), those print **26** open items — **8** P1, **13** P2, **5** P3 — and no duplicate ID.

On **2026-11-25**, after rebasing B32 onto B33 (`bb7d35e`): closing **#17** and **#6** and filing
**#81** and **#82** on top of B33's **#83**, those print **24** open items — **8** P1, **12** P2,
**4** P3 — and no duplicate ID.

On **2026-11-25** closing **#17** (the self-deploy was observed: `#sqtools-ops` 2026-11-12 17:28-17:36
EST, `Update gate GREEN for 6a0d37d: 3519 passed, 0 skipped`, then `Bridge started on 6a0d37d`) and
**#6** (result cards in `#sqtools-ops` from 2026-11-13, block fields `*Task*` / `*Engine*` /
`*Elapsed*`, not the text fallback), and filing **#81** and **#82** (B32), those print **23** open
items — **7** P1, **12** P2, **4** P3 — and no duplicate ID.

On **2026-11-25** filing **#83** (B33: the nightly security audit reviewed no commits; built,
closes on the first nightly report that reviews commits) and filing and closing **#84** (B33:
`ENOENT` in a passing run's output scored it runner_absent) those print **24** open items —
**7** P1, **13** P2, **4** P3 — and no duplicate ID.

On **2026-11-09** closing **#70** (B26: the image is built and running on the box; the Claude
CLI installs `latest`) those print **23** open items — **6** P1, **13** P2, **4** P3 — and no
duplicate ID.

On **2026-11-09** filing **#80** (B25, the activation checklist session) those print **24**
open items — **6** P1, **14** P2, **4** P3 — and no duplicate ID.

On **2026-11-09** closing **#49**, **#64** and **#65** (B24: read-only verbs in any channel,
natural conversation only where the agent can write nothing, the provider-override harm
closed by per-agent tools) those print **23** open items — **6** P1, **13** P2, **4** P3 — and
no duplicate ID.

On **2026-11-08** closing **#71** and **#72** (B23: deploy on green, new asks halted while an
update waits, a task refused while the lock and the queue disagree) those print **26** open
items — **6** P1, **16** P2, **4** P3 — and no duplicate ID.

On **2026-11-08** closing **#39** (B20: merge state on `what's queued`) those print **28** open items —
**6** P1, **18** P2, **4** P3 — and no duplicate ID.

On **2026-11-08** closing **#67** (B19: the pre-push id check) those print **29** open items —
**6** P1, **19** P2, **4** P3 — and no duplicate ID.

On **2026-11-07** closing **#76** (calendar and holiday days in Toronto time) those print **30** open
items — **6** P1, **20** P2, **4** P3 — and no duplicate ID.

On **2026-11-07** closing **#79** (fixed in the same batch that filed it; the commit body lists the
checks) those print **31** open items — **6** P1, **20** P2, **5** P3 — and no duplicate ID.

On **2026-11-07** filing **#79** (the Gemini 402 reported as a rate limit) those print **32** open items —
**6** P1, **21** P2, **5** P3 — and no duplicate ID.

On **2026-11-07** closing **#77** (the owner-pasted boot log of the 2026-11-02 deploy of `c7aacfa` shows
`ClaudeOK:` in the banner and `[claude-auth] Claude CLI check PASSED`, the item's own close condition) those
print **31** open items — **6** P1, **20** P2, **5** P3 — and no duplicate ID.

On **2026-11-02** filing **#78** (and building its intake half) those print **32** open items —
**7** P1, **20** P2, **5** P3 — and no duplicate ID.

On **2026-11-01** filing **#77** (and building its repository half) those print **31** open items —
**7** P1, **19** P2, **5** P3 — and no duplicate ID.

After the same day's **B17 closes** (#15, #25, #40, #73, #75, each settled by owner-run output from the
NAS on 2026-10-10) those print **30** open items — **6** P1, **19** P2, **5** P3 — and no duplicate ID.

After the same day's **#8 and #44 closes** (#8 re-checked for duplicate runs; #44 decided by the
owner: one function per file) those print **35** open items — **8** P1, **21** P2, **6** P3 — and no
duplicate ID.

After the same day's **#52 close** (the owner ran `ASK: channels` on production) those print **37** open
items — **8** P1, **23** P2, **6** P3 — and no duplicate ID. The index list also lost five stale
entries (#3, #26, #53, #55, #66) that the B16 purge left behind.

After the same day's **#60 move** those print **38** open items — **8** P1, **24** P2, **6** P3 — and
**no duplicate ID**; #60's text now lives in `docs/CAPABILITY-AND-ISOLATION-DESIGN.md` §9.

At the **2026-10-10 B16 pass** those print **39** open items — **8** P1, **24** P2, **7** P3 —
and **no duplicate ID**. That pass closed and purged **#3, #26, #53, #55 and #66** on live
evidence read from `#sqtools-ops` and `#jester-agent` (the commit body lists each), filed
nothing, and moved #55's off-box map export into #42.

At the **2026-10-05 B14 pass** those print **44** open items — **10** P1, **27** P2, **7** P3 —
and **no duplicate ID**. That pass filed **#76** and closed nothing (#10 stays open).

At the **2026-10-04 B8 pass** those print **43** open items — **10** P1, **27** P2, **6** P3 —
and **no duplicate ID**. That pass closed **#62** (`data/*` with `!data/.gitkeep`) and did
the repository half of **#75** (the compose comment; drop-the-mount as a PROPOSED block).
No runtime code changed.

At the **2026-10-04 B7 pass** those print **44** open items — **10** P1, **28** P2, **6** P3 —
and **no duplicate ID**. That pass closed nothing and filed nothing: it did the recording
half of **#39** (branch, head commit and remote refs on each repo task's queue row); the
merge-state half stays open.

At the **2026-10-04 B6 pass** those print **44** open items — **10** P1, **28** P2, **6** P3 —
and **no duplicate ID**. That pass closed nothing and filed nothing: it did the repository
halves of **#70, #73, #42 and #68** (each body says what is left on the box), and skipped
**#59** and **#17**, which wait on the owner.

At the **2026-10-04 B5 pass** those print **44** open items — **10** P1, **28** P2, **6** P3 —
and **no duplicate ID**. That pass closed and purged **#46 and #9** (the commit body lists
each close with the checks that ran), filed nothing, did the repo halves of **#4, #49, #52,
#64 and #66** (each body says what is left and whose it is), and moved **#39** to its own
batch, B7.

At the **2026-10-04 B4 pass** those print **46** open items — **10** P1, **30** P2, **6** P3 —
and **no duplicate ID**. That pass closed and purged **#34, #20, #63, #35 and #48** (the
commit body lists each close with the checks that ran), filed nothing, refreshed #10's table
and the figures in #44, narrowed #4b to its owner decisions, corrected #57's push claim, and
added re-checked citations to #3, #25, #40, #46, #64, #65 and #66.

At the **2026-10-04 B3 pass** those print **51** open items — **10** P1, **34** P2, **7** P3 —
and **no duplicate ID**. That pass closed and purged **#30, #31, #32, #33, #24, #7, #21 and
#58** (the commit body lists each close with the checks that ran), filed nothing, and removed their
index rows; the index still equals its regeneration.

At the **2026-09-20 `/repo` mount pass** those print **66** open items — **10** P1,
**46** P2, **10** P3 — and **no duplicate ID**. That pass closed nothing and filed **#75**
(`:ro` stops a write and not a read). It also **corrected three existing items rather than
filing around them**: **#73**'s `WORK_DIR` durability table and **#25**'s durability half
(an operator `docker inspect` on 2026-09-20 reports `/tmp/bridge-agent` as a bind mount,
which this repository's compose copy does not declare — neither source is assumed and the
commands that settle it are on #73), and **#27**'s asymmetry paragraph, which asserted
`:ro` as containment without saying which half it contains. The index was **REGENERATED,
not appended to**, and reproduced every existing row byte for byte apart from the one added.

At the **2026-09-20 blocker re-verification pass** those print **65** open items — **10** P1,
**45** P2, **10** P3 — and **no duplicate ID**. That pass closed nothing and filed **#73** (the
deploy step in use kills a running task without ever signalling the bridge) and **#74** (the
update gate's delivery branch cannot fire). **The index was REGENERATED, not appended to, and
that moved a row:** #23 had been sitting after #72 in the index while its heading sits between
#22 and #71 in the body — hand-appended when #71/#72 were filed by the pass recorded in the
next paragraph, which is exactly what this file's index note warns against. The index now
equals its own regeneration.

At the **2026-09-20 drain-one pass** those print **63** open items — **9** P1, **44** P2,
**10** P3 — and **no duplicate ID**. That pass filed **#71** (`ASK:` is invisible to every
update gate) and **#72** (two answers to "is a task running?"), closed nothing, and added
their two index rows; re-run the index command above if it has drifted. Both were found by
the task-0 trace the dispatch required before the drain was built, not by looking for
backlog items — which is the argument for that step.

At the **2026-09-20 close-reconciliation pass** those print **61** open items — **9** P1,
**42** P2, 10 P3 — and **no duplicate ID**. That pass **purged #61**, filed **#69** and
**#70**, and regenerated the index from the headings. #61 had been closed by `723dfed`
(merged `5749d08`) four days earlier and left in the file: `git show 723dfed --stat --
WORK-TODO.md` prints nothing. **So the two figures below are wrong by one in the direction
nobody could see** — both passes counted #61 as open when its closing commit had already
landed, which is the whole of **#69** (closed 2026-10-04: `node scripts/close-reconcile.js`, also in `npm run validate`, now fails on exactly this). They are left as written rather than corrected,
because each is a dated observation of what the commands printed at the time, and
overwriting them would erase the evidence for the item they produced.

At the **2026-09-20 image-toolchain pass** those print **60** open items — 10 P1, **40** P2,
10 P3 — and **no duplicate ID**. That pass filed one item (**#68**, the bridge image's
node-only toolchain), closed nothing, and added its index row by hand at the head of the
P2 list; re-run the index command above if it has drifted.

At the **2026-09-20 rebase/renumber pass** those print **59** open items — 10 P1, **39** P2,
10 P3 — and **no duplicate ID**. That pass closed nothing and filed one item (**#67**, the
ID-collision class). It landed the five persistence/capability findings below as **#62**–**#66**
(filed on their branch as #57–#61, renumbered because `main` had taken those numbers first),
and regenerated the index from the headings.

At the **2026-09-20 bridge-findings pass** those print **52** open items — 9 P1, **33** P2,
**10** P3 — and **no duplicate ID**. That pass filed **#57**–**#60**, closed nothing, and
regenerated the index from the headings.

At the **2026-09-16 persistence-design pass** those printed **53** open items — 9 P1, **36** P2,
8 P3 — and no duplicate ID, measured on that branch before it was rebased onto `main`. It filed
five findings and closed nothing: a design pass that changed no code. **They were filed as
#57–#61 and are #62–#66 here** — `main` had already taken 57–61, and the rebase renumbered
them (see the collision entry below). Two of the five (**#65**, **#66**) are reported
deliberately unfixed, and **#65**'s instance is not verifiable from a checkout at all.
Earlier the same day, at the **2026-09-16 audit pass**, those printed **48** open items — 9 P1, **31** P2, 8 P3 — and
**no duplicate ID**. That pass purged **#45** (closed: the decision is recorded outside this
file and the name half it said nothing enforced is enforced by
`tests/command-router.test.js`), filed nothing, and gave every remaining item a filed date.
Earlier the same day the jester pass printed **49** — 9 P1, 32 P2, 8 P3 (#56 filed; nothing
closed). At the 2026-09-15 agent-wiring pass
they printed **48** — 8 P1, 32 P2, 8 P3. (Earlier the same day: the agent-identity pass printed 44 — 7/29/8;
the command-router pass 45; the size-gate pass 40 — 7/26/7.) That pass purged **#50**
(closed: the suite is green in a fresh clone and no longer writes live configuration) and
filed **#51**–**#55**.

**Do not read those numbers.** Run the four commands above — they are the count, and this
paragraph is a dated observation of what they printed.

**The `### 43.` collision is resolved, by closure rather than by renumbering.** Two items
shared that number: the P1 "A flattened dispatch loses its fields" and the P2
"`getRecentCompleted` sorts by a millisecond timestamp". The second is now closed and
purged, so one `### 43.` remains and the duplicate-ID command prints nothing. Renumbering
was never done — an ID is an address, and the P1 #43 keeps the one it has. **The cause is
not fixed:** "the next ID" is still read by eye rather than by the command in this block,
which is how the collision happened twice. The duplicate-ID check above is the guard; run
it before filing, not after.

**It has since happened a third time, across five numbers, and the class is now filed as
#67.** `#57`–`#61` were allocated independently by two branches cut from the same base and
were resolved by renumbering the unmerged side to `#62`–`#66` — the opposite disposition to
`#43`'s, and #67 records why neither disposition is a fix. Note what the sentence above got
right and what it missed: reading the next ID by eye *is* the mechanism, but running the
duplicate-ID command before filing would not have caught either case, because the colliding
side was not in the tree yet.

The index anchors follow GitHub's slugger: lowercase, drop punctuation **except**
hyphen and underscore, spaces to hyphens. Four entries (#5, #20, #21, #34) previously
dropped the underscore too and were therefore broken links; regenerating fixed them.

## Closes to addresses, 1 : 5.7 — and the cause is mostly reachability

**Measured 2026-09-16 over the week ending at `92744dc`.** Every figure here regenerates:

```bash
BASE=92744dc          # the audited head; drop it to measure the current week
git log $BASE --since='7 days ago' --oneline | wc -l
git log $BASE --since='7 days ago' --format='%B' | grep -ciE '^Closes +(WORK-TODO +)?(P[0-9] +)?#[0-9]+'
git log $BASE --since='7 days ago' --format='%B' | grep -ciE '^Addresses +(WORK-TODO +)?(P[0-9] +)?#[0-9]+'
# which items, ranked
git log $BASE --since='7 days ago' --format='%B' \
  | grep -oiE '^Addresses +(WORK-TODO +)?(P[0-9] +)?#[0-9]+' \
  | grep -oE '#[0-9]+' | sort | uniq -c | sort -rn
# how much partial-credit work went to items no branch can finish
BLOCKED=$(awk '/^### ([0-9]+[a-z]?)\. /{split($2,a,".");id=a[1]} /^\*\*BLOCKED — OWNER/{print id}' \
            WORK-TODO.md | sort -u | paste -sd'|')
git log $BASE --since='7 days ago' --format='%B' \
  | grep -oiE '^Addresses +(WORK-TODO +)?(P[0-9] +)?#[0-9]+' \
  | grep -oE '#[0-9]+' | grep -cE "^#($BLOCKED)$"
```

**107 commits, 7 `Closes`, 40 `Addresses` — 1 close per 5.7 addresses.** (Anchored to the
line start and to an item number, so prose like "Addresses the dispatch" is excluded; one
line naming `#4, #43, #44` counts once.)

### The pattern is close conditions that no branch can reach — not items being hard

This was worth testing rather than assuming, and the evidence is one-sided.

**Every item closed this week had a close condition that was a claim about code in this
repository.** The seven lines are `#18`, `#19`, `#28`, `#38`, `#43` (the P2 item that
shared that number) and `#50` twice: a queue state machine, a path override, a sort order,
which agent a task executes as, a suite writing live configuration. Each is settled by
reading the repository and running a test.

**The most-addressed item is #3, at seven, and it cannot be closed by a branch at all.**
Its namesake is "CONFIRMED FIRING LIVE" — a claim about what the *running container*
registers at startup. All three of its fix parts landed on `main`; the seventh commit that
addressed it restated the close condition rather than meeting it, because meeting it needs
a `docker compose restart bridge`. Seven rounds of honest partial credit against a target
that is off-repo by construction.

**16 of the 40 `Addresses` lines — 40% — name one of the twelve items now marked
BLOCKED — OWNER.** Of the six most-addressed items, three (#3 ×7, #53 ×4, #17 ×3) have
close conditions that are claims about the deployment, the Slack workspace or an owner's
decision; that is 14 of those 26 lines.

**The honest exception, so this is not read as a blanket excuse:** **#10** (×5) is
genuinely hard and is filed that way — *Effort: High, incremental*, 29 source modules to
split one seam at a time. **#11** (×3; closed 2026-10-04, its remainder carried by #30 and #33) and **#24** (×2) are
likewise real remaining work. Repeated partial credit is the correct shape for those three. It is not the correct shape
for #3.

**What follows from it.** Two different things were being counted as one. An item whose
close condition is a claim about the running deployment is not slow progress; it is
**finished as far as a branch is concerned and waiting on a person**, and a ratio that
mixes the two makes the repository look stalled while it is in fact blocked. The twelve
markers above are the fix: subtract them before reading this ratio as a measure of
engineering throughput. On the 36 items a branch can actually move, the same week's
figure is 7 closes to 24 addresses — 1 : 3.4.

**Not claimed:** that any of the 40 addresses was dishonest. Each named what it did and
what remained, which is the contract working. The defect is in how the items were written,
not in how they were worked.

## Batched triage — 2026-10-02, at `71d2112`

**Filed 2026-10-02.** Every open item was re-checked against the code at `71d2112` and
given one batch. This section is the plan, not a status change: **no item body, tier,
marker or index row was edited by this pass**, so a branch already in flight that edits
those regions cannot collide with it. Corrections it found are listed under "Stale claims"
below and are assigned to the batch that will make them.

**Baseline the verdicts were taken against:** `npm ci` then `npx jest`, twice, in a fresh
clone on Node 22.22.0: **80 of 80 suites, 2507 tests, 0 skipped, both runs**. The #56
intermittent did not appear. Node 22 is not the image's `node:20`; say so if you compare.

**Every item is in exactly one row of the table below.** Regenerate the check:

```bash
# every open ID appears in the triage table exactly once (must print nothing)
diff <(grep -oE '^### [0-9]+[a-z]?\.' WORK-TODO.md | grep -oE '[0-9]+[a-z]?' | sort) \
     <(awk '/^## Batched triage/{f=1} /^## Twelve of the/{f=0} f' WORK-TODO.md \
         | grep -oE '^\| #[0-9]+[a-z]? ' | grep -oE '[0-9]+[a-z]?' | sort)
```

### The three "known blocker" claims re-checked again — still stale

| Claim | At `71d2112` |
|---|---|
| `spawn E2BIG`, prompt in argv | Fixed. Prompt goes over stdin, `lib/llm-adapter-claude.js:122` (`child.stdin.end(promptText)`) |
| `REPO:`/`BRANCH:` reach a shell string | Fixed. `execFileSync('git', args)`, `lib/clone-lifecycle.js:134`; guard `tests/no-shell-execution.test.js` |
| 5-minute self-update ignores the task lock | Fixed and not running. Gate at `auto-update.js:643` precedes `gitResetHard()` at `:708`; `package.json` scripts are `test`, `test:smoke`, `validate` only |

`docs/EXECUTOR-CONTRACT.md` §7.1 already says this. A dispatch that still lists them is
quoting an old note.

### In flight — do not re-plan

A dispatch drafted 2026-10-01 (install scripts off in scratch clones, `.gitignore` gap,
lockfile advisory, `DEFAULT_REPOS`) touches the bodies of **#27, #57, #62, #68, #75**; a
records dispatch after it closes **#75**. Those five rows say "in flight" and their
remainder is what is left **after** those two land. No batch below edits their bodies.

### Batches, in recommended order

The bridge runs one code dispatch at a time (`docs/DISPATCH-AND-BATCH-MODEL.md`), so the
order is the schedule. Batches that share a file are never meant to run side by side.

| Batch | Theme | Items | Main files | Why this position |
|---|---|---|---|---|
| **B1** | A running task is not lost, re-run or misreported | #25, #23, #72, #74, #17 (boot-commit half), #22 (purge) | `bridge-agent.js`, `lib/task-queue.js`, `lib/task-lock.js`, `auto-update.js` (comments), `tests/` | **First.** The deploy step in use kills a running task (#73); B1 makes what happens next honest and stops the re-run. #17's boot report answers "is main deployed?", which is how deploys were found forgotten. No file in common with the in-flight dispatch |
| **B2** | The test apparatus | #56, #36 (closed 2026-10-04), #69 (closed 2026-10-04), #54 (closed 2026-10-04), #11 (closed 2026-10-04) | `tests/staff-tasks.test.js`, `tests/architecture-tree.test.js`, `lib/file-size-gate.js`, `lib/repo-history.js`, `lib/backlog-report.js`, `WORK-TODO.md` tier header | P1 under the apparatus rule (tier definition, top of this file). Could run beside B1 (no shared code file) but both purge from this file, so sequence them |
| **B3** | What reaches Slack is redacted and true; one helper per shared behaviour | #30, #31, #32, #33, #24, #7, #21, #58 (all closed 2026-10-04) | `lib/notify-owner.js`, `morning-digest.js`, `lib/llm-runner.js`, `lib/bulletin-board.js`, `lib/staff-tasks.js`, `lib/agent-context.js`, `lib/slack-client.js` | After B1: #30 removes `bridge-agent.js` / `auto-update.js` post helpers that B1 also edits |
| **B4** | Records: config surface and docs that state what is no longer true | #34, #20, #63, #35, #48 (all closed 2026-10-04); #4b narrowed to owner decisions (now OD); #10 table refreshed; stale-claim sweep done | `CLAUDE.md`, `README.md`, `.env.example`, `docs/AGENTS.md`, `WORK-TODO.md` | After the in-flight records dispatch, which owns the same docs this week. Verifiable by reading |
| **B5** | Commands and routing | #46, #9 (closed 2026-10-04); #4 cheap half, #49 (Q1-3 + bot path), #52 and #66 (repo halves), #64 (refusal half) done; #39 moved to B7 | `bridge-agent.js`, `lib/command-router.js`, `lib/dispatch-command.js`, `lib/dispatch-delivery.js`, `lib/task-history.js`, `lib/channel-reconcile.js`, `lib/main-watch.js` | After B1 and B3 (shared `bridge-agent.js`) |
| **B6** | Deployment shape — repo halves of owner-side work | Done 2026-10-04: #70 (Dockerfile), #73 (compose proposals), #42 (c), #68 (venv half). Skipped: #59 (its own text sequences it after #17/#73), #17 (deploy shape is the owner's choice) | `Dockerfile`, `.dockerignore`, `docker-compose.example.yml`, `lib/python-venv.js`, `lib/backup-watch.js`, `scripts/backup-status.sh`, `docs/CONFIG-SURFACE-AND-REBUILD.md` | Each repo half is inert until the owner applies it on the NAS |
| **B17** | Same-day fixes from the backlog pass | Done 2026-10-10: the Claude CLI's stdout reason on a failed exit and usage-limit fallback (608c515); the run watch for #59, report-only; #67 stopgap in the executor contract; #25, #40, #73, #75 closed from box output | `lib/llm-errors.js`, `lib/llm-adapter-claude.js`, `lib/claude-stream-watch.js`, `lib/llm-defaults.js`, `lib/deadline-warning.js`, `bridge-agent.js` (one option), `docker-compose.example.yml`, docs | Runtime code: the adapter now reads stream-json |
| **B18** | Gemini error label, and code-only items riding along | Done 2026-11-07: #79 (filed and closed), #76 (closed), #78 `ack` verb, #14 retro highlights to story-bot, #10 Wave T `tests/llm-runner.test.js` split | `lib/llm-*.js`, `lib/time-format.js`, `lib/integrations/`, `lib/sqtools-alert-*.js`, `lib/command-router.js`, `lib/watercooler.js`, `lib/agent-context-voices.js`, `tests/` | Disjoint file sets; one commit per item, each with its own checks |
| **B19-B22** | Four no-input batches, one commit each | Done 2026-11-08: #67 pre-push id check (closed, B19); #39 merge state on `what's queued` (closed, B20); #4 message events wake the poll (B21, Slack app step left); #10 Wave T finished: the holidays and owner-tasks suites split (B22) | `lib/backlog-id-check.js`, `scripts/backlog-id-check.js`, `lib/merge-state.js`, `lib/poll-wake.js`, `lib/slack-socket.js`, `bridge-agent.js` (status reply, socket seam), `tests/` | Disjoint files apart from `bridge-agent.js` (two separate regions) and `WORK-TODO.md` |
| **B23** | Deploy on green, on the owner's answers of 2026-11-08 | Done 2026-11-08: #17 built (gate + in-process self-deploy; closes on the first observed self-deploy); #71 closed (new asks halted while an update waits); #72 closed (a task refused while the lock and the queue disagree; `ASK: lock` / `lock clear`) | `lib/update-gate.js`, `lib/self-deploy.js`, `lib/ask-drain.js`, `lib/task-start-check.js`, `lib/lock-command.js`, `auto-update.js`, `bridge-agent.js`, `lib/command-router.js`, `tests/` | One batch: the three meet in the update cycle and the poll loop |
| **B24** | Owner answers of 2026-11-08, second half | Done 2026-11-09: #64 closed (read-only verbs run in any channel, the rest refused); #49 closed (natural conversation only where the agent can write nothing); #65 closed (the tool harm is closed by per-agent tools; owner); #37 built (HIGH digest + secretary proposals into the approval queue); #51 built (tracked-file changes pushed as a branch); #47 built (`ASK: provider`) | `lib/agent-channel-verbs.js`, `lib/natural-conversation.js`, `lib/high-notices.js`, `lib/high-digest.js`, `lib/definition-branch.js`, `lib/provider-switch.js`, `lib/agent-create.js`, `lib/notify-owner.js`, `lib/command-router.js`, `bridge-agent.js`, `tests/` | One batch: shared `bridge-agent.js` and command table |
| **B26** | The #70 image on the box | Done 2026-11-09: #70 closed (owner built `jt-agent:local` with `DOCKER_CONFIG=… docker build`, compose switched, `CLAUDE_BIN=/usr/local/bin/claude`); the Claude CLI installs `latest`, not a pin | `Dockerfile`, `docker-compose.example.yml`, `CLAUDE.md`, `docs/CONFIG-SURFACE-AND-REBUILD.md` | No code change |
| **B25** | Activation checklist session (owner 2026-11-09) | Done 2026-11-09: #80 filed and built (`activate <id>` checks `.env` steps itself and asks the rest; activates only when all pass) | `lib/activation-checklist.js`, `lib/agent-activation.js`, `lib/owner-tasks-store.js`, `lib/bridge-state*.js`, `tests/` | No `bridge-agent.js` change |
| **B27** | Split the self-update cycle | Done 2026-11-11: #10 Wave 4's `auto-update.js` split (#10 stays open for the rest); #17 `gatedCommit` read back (closes on the first observed self-deploy, as before) | `auto-update.js`, `lib/update-*.js`, `tests/update-state.test.js`, `tests/module-splits.test.js`, `tests/auto-update-gate.test.js` | Unblocked by #17 being live |
| **OA** | Owner action only, nothing left in the repo | #41, #43 (#70 closed 2026-11-09 on the owner's build paste; #25, #40, #73 closed 2026-10-10 from box output; #3, #26, #53, #55, #66 closed 2026-10-10 on live evidence; #52 closed 2026-10-10 on the `ASK: channels` output) | — | Each needs a restart, a NAS command, a Slack app setting or a channel |
| **B7** | Landed vs completed | Done 2026-10-04: #39 recording half (`work` on the queue row, shown in `what's queued`). Left: merge state | `lib/task-queue.js`, `bridge-agent.js` (`processTask` finally), `lib/task-work.js` | `recordWork` writes no status and no verdict, so the #74 invariant holds unchanged (its suite passes untouched) |
| **B8** | Small repo halves left after B7 | Done 2026-10-04: #62 (closed), #75 repo half. B9 (same day): `lib/repo-history.js` reads `Closes #N. Addresses #M` on one line as two claims, not two closes | `.gitignore`, `tests/gitignore-publishable.test.js`, `docker-compose.example.yml` | No runtime code |
| **B10** | #10 file splits, by the boundaries its table names | Done 2026-10-05: `lib/integrations/gmail.js`, `lib/watercooler.js`, `lib/memory-tiers.js`, `lib/approval-queue.js` | the split modules, `lib/validate-exceptions.json`, `tests/module-splits.test.js`, `tests/smoke.test.js` | Pure moves; facades keep every caller unchanged. `bridge-agent.js` stays excluded |
| **B11** | #10 file splits, continued | Done 2026-10-05: `lib/staff-tasks.js`, `lib/security-followup.js`, `memory/memory-manager.js` | the split modules, `lib/validate-exceptions.json`, `tests/module-splits.test.js`, `tests/smoke.test.js` | Pure moves; facades keep every caller unchanged |
| **B12** | #10 wave plan, and its Wave 1 | Done 2026-10-05: the six-wave plan in #10; `lib/agent-context.js`, `bots/storefront.js`, `lib/bridge-state.js` | the split modules, `lib/validate-exceptions.json`, `tests/module-splits.test.js`, `tests/smoke.test.js` | Pure moves, except that the storefront routes read the catalog flag through an accessor. Next is Wave 2 (command-router, morning-digest) |
| **B13** | #10 Wave 2 | Done 2026-10-05: `lib/command-router.js` (renderers out, guard reads both files), `morning-digest.js` (characterised, then `lib/digest-sections.js` and `lib/integrations/weather.js` out) | the split modules, `tests/command-router.test.js`, `tests/command-renderers.test.js`, `tests/digest-sections.test.js`, `lib/validate-exceptions.json`, `tests/module-splits.test.js`, `tests/smoke.test.js` | Pure moves, except `buildDigest` takes its memory dir as an option (default unchanged). Next is Wave 3 (security-review and google-calendar de-duplication), which changes behaviour and is reviewed one file at a time |
| **B14** | Dependabot #13/#14, then #10 Wave 3 | Done 2026-10-05: `@slack/web-api` 8, `@slack/socket-mode` 3.1, `googleapis` 178.0 with a Node 20 engines guard (Dependabot PRs closed, Node-22-only googleapis ignored); `security-review.js` (git reads to `lib/security-review-git.js`), `lib/integrations/google-calendar.js` (collapsed; reads `GOOGLE_REFRESH_TOKEN`) | `package.json`, `package-lock.json`, `.github/dependabot.yml`, `tests/dependency-upgrade.test.js`, the split modules, `tests/security-review-git.test.js`, `tests/google-calendar.test.js`, `lib/validate-exceptions.json`, `tests/smoke.test.js` | Runtime code. The calendar now accepts `GOOGLE_REFRESH_TOKEN`, so on a box with only that name set it starts fetching events. Next is Wave 4, owner-gated |
| **B15** | #10 Wave 4, the two splits with no open question | Done 2026-10-05: `lib/llm-runner.js` (seven parts; `runLLM` to `lib/llm-dispatch.js` so the fallback chain needs no cycle), `lib/integrations/holidays.js` (three parts) | the split modules, `tests/integration.test.js`, `lib/validate-exceptions.json`, `tests/module-splits.test.js`, `tests/smoke.test.js`, docs line citations | Pure moves; every export is the same object through the facades. `tests/llm-runner.test.js` is not split (Wave T, after #44). The rest of Wave 4 is owner-gated |
| **B16** | Close what live evidence already proves; two fixes found on the way | Done 2026-10-10: #3, #26, #53, #55, #66 closed; the jester's digest reports the boot commit (`lib/boot-record.js`) instead of "nothing records it"; `proxy-addr` 2.0.7 -> 2.0.8 (GHSA-jqcg-44mw-7w3h) | `lib/boot-record.js`, `lib/critique-digest.js`, `bridge-agent.js` (one line), `tests/critique-digest.test.js`, `package-lock.json`, docs | Runtime code: the digest change and a production dependency patch |
| **OD** | Owner decision first | #4b, #27 (#37, #47, #51 built and #49, #64, #65 closed 2026-11-09, B24; #71 and #72 closed 2026-11-08; #75 closed 2026-10-10; #29 and #67 moved to work; #60 moved to the capability design §9 and closed 2026-10-10) | — | Small code once chosen; listed so nobody dispatches them undecided |
| **SEED** | 2026-04 seed ideas — features to build, not drop (owner 2026-10-10) | #5, #6, #13 (later), #14, #16 (#8 closed; #15 folded into #59) | — | Owner: unbuilt features stay in the backlog to be built |

### Every item

Verdicts: **OPEN** (repo work remains), **REPO DONE** (only owner-side remains), **CLOSED**
(met — purge), **STALE** (the entry's premise is wrong at HEAD). Effort S/M/L.

| ID | Tier | Verdict at `71d2112` | Batch | Effort | Evidence, and what is left |
|---|---|---|---|---|---|
| #55 | P1 | **CLOSED 2026-10-10** (B16, purged) | B16 | — | Live resolution ran at every boot since: the bridge joined all its agent channels on `546c3d6` (2026-10-05), and jester's channel resolved. Off-box export of the resolved map moved to #42 as a backup item |
| #56 | P1 | OPEN, instrumented 2026-11-12 (B31); waits for a captured record | B2 | S | A hook failure now writes `.jest-global-hook-failures.jsonl`. Two concurrent runs sharing one snapshot file reproduced the same stack and is fixed (per-pid snapshot). The 2026-09-16 pair is still unexplained |
| #42 | P1 | PARKED 2026-11-08: the bridge monitors no other system (owner); (c) stays inert in the repo | OA | S/M | `scripts/backup-status.sh` + `lib/backup-watch.js` kept for the future all-systems monitor. SqTools (a)/(b) are SqTools BACKLOG-508 |
| #41 | P1 | **CLOSED 2026-12-06** (owner's word, purged) | OA | — | Owner: "we've hardened the nas for sqtools, its accessible through our tailnet or cloudflare tunnel" (2026-12-06), recorded dated in `docs/CONFIG-SURFACE-AND-REBUILD.md` Step 7. Supremo stays unverified there |
| #17 | P1 | **CLOSED 2026-11-25** (B32, purged) | B23 | — | First self-deploy observed in `#sqtools-ops` 2026-11-12 17:28-17:36 EST: `Update gate GREEN for 6a0d37d: 3519 passed, 0 skipped`, then `Bridge started on 6a0d37d`; the same for 148c758 and d9b61ee |
| #73 | P1 | **CLOSED 2026-10-10** (purged) | OA | — | Owner applied block (1) on the box and recreated: process 1 is `/sbin/docker-init`, node runs as its own process (pid 7) with no `sh` in between, boot healthy at 546c3d6. The next deploy's log should show "Received SIGTERM" |
| #25 | P1 | **CLOSED 2026-10-10** (purged) | OA | — | The live compose (owner-supplied 2026-10-10) mounts `/share/CACHEDEV1_DATA/jt-agent/work:/tmp/bridge-agent`, so a recreate keeps preserved clones; `docker-compose.example.yml` now matches |
| #3 | P1 | **CLOSED 2026-10-10** (B16, purged) | B16 | — | Observed live in `#sqtools-ops`: every boot since 2026-10-01 posts "Scheduler refused 2 job(s)" for the planned `social-media` and `marketing`, and story-bot's scheduled job runs in its joined channel (Friday 18:00 posts) |
| #4 | P1 | Cheap half DONE in B5 (immediate poll after `/dispatch`, one sweep at a time); socket intake parked | B5 | S/M | Namesake (message intake on the socket) is parked by its own text. Suggest P3: latency, not a defect |
| #43 | P1 | **CLOSED 2026-12-08** (purged) | OA | — | The owner registered `/dispatch`; his "Hardening Check" submission (2026-12-08 11:56 Toronto) was posted by the form in `#claude-bridge` and ran to a result card |
| #68 | P2 | Venv half DONE in B6; image adopted 2026-11-09; Phase-3 pytest DONE in B29 (2026-11-12) | OA | M | `lib/python-venv.js`, `lib/python-test-command.js`; `python3 -m venv` works in the live image. Left: name the pins, a real python dispatch (needs #57) |
| #4b | P2 | OWNER DECISIONS ONLY (B4) | OD | — | Repo halves done in B4: all 59 `process.env` reads are in `.env.example` and `CLAUDE.md`, guarded. Left: the infra-repo/secrets-store decision and cleaning unread keys out of the live `.env` |
| #30 | P2 | **CLOSED 2026-10-04** (B3, purged) | B3 | M | Every client is built by `lib/slack-web.js` `createWebClient()`, which redacts every `chat.*` post; the six helper copies delegate to `postText`/`sendDM`. Guard `tests/slack-redaction.test.js` |
| #31 | P2 | **CLOSED 2026-10-04** (B3, purged) | B3 | S | `lib/digest-failures.js` uses llm-runner `isRateLimitError`; no line promises a retry or re-queue. Guard `tests/digest-failures.test.js` |
| #26 | P2 | **CLOSED 2026-10-10** (B16, purged) | B16 | — | Production booted on `546c3d6` (boot post 2026-10-05 16:17 EDT), whose `.gitignore:108` ignores `docker-compose.yml`, so `git check-ignore` matches in the deploy tree |
| #27 | P2 | **CLOSED 2026-12-08** (purged) | OD | — | Cheap hardening live: `docker inspect` showed `[no-new-privileges:true] [ALL] 4294967296 1024`, and a real task after the recreate ran as uid 1000 with CapEff 0, NoNewPrivs 1. The rest was accepted by the owner; the second-uid / child-container fix rides with #57 |
| #75 | P2 | **CLOSED 2026-10-10** (purged) | OD | — | The live compose (owner-supplied 2026-10-10) has no `/repo` mount, so the exposure does not exist on the box; `docker-compose.example.yml` now matches |
| #81 | P1 | **CLOSED 2026-12-06** (close sweep, purged) | B32 | — | Every scheduled bot-posted `TASK:` ran after the ledger deployed (`7419c29`, 2026-11-25 07:34): the 07:00 morning briefing every day 2026-11-26 to 12-06, story-bot's draft 2026-12-04 18:00 |
| #82 | P1 | **CLOSED 2026-12-06** (close sweep, purged) | B32 | — | The 2026-11-26 01:00 audit and every one after it reports on `jtpets/slack-agent-bridge` commits, not on the `update-gate` checkout |
| #83 | P1 | **CLOSED 2026-12-06** (close sweep, purged) | B33 | — | `#sqtools-alerts` 2026-11-26 01:00: "jtpets/slack-agent-bridge (14 commits)"; 11-27 to 12-05 "No commits in the last 24 hours"; 12-06 "(3 commits)". The 50 KB diff cut it reported is #91 |
| #84 | P1 | **CLOSED 2026-11-25** (B33, filed and fixed, purged) | B33 | S | `lib/test-verdict.js` scored any output containing `ENOENT` as runner_absent even after every test passed; an absence word now counts only when no test count was parsed. Guard `tests/test-verdict-counted-run.test.js` |
| #87 | P2 | **CLOSED 2026-11-25** (B39, filed and fixed, purged) | B39 | S | The public storefront API (`bots/storefront*.js`, from the security agent's 2026-11-24/25 reports): no rate limit on `POST /api/chat` or `/api/delivery-quote`, customer text posted to `#store-inbox` as Slack markup, the delivery-quote log line printed the raw business name, CORS allowed `*` with credentials. Fixed in `bots/storefront-guards.js` and `lib/untrusted-text.js`; guards `tests/storefront-hardening.test.js` (12 of 14 fail on the old code) and `tests/storefront-guards.test.js`. P2: the storefront is a planned agent and no compose service starts it |
| #85 | P2 | **CLOSED 2026-12-06** (close sweep, purged) | — | — | Eleven 07:00 briefings 2026-11-26 to 12-06 in `#sqtools-ops`, every one "Task completed" in 9-11 s, none silent |
| #89 | P2 | **CLOSED 2026-12-06** (built, purged) | — | — | `lib/time-format.js` `formatPromptTime`; task history, active tasks and the jester's digest window render `Nov 27, 6:05 PM Toronto time`. Guard `tests/prompt-timestamps.test.js` |
| #90 | P3 | **CLOSED 2026-12-06** (built, purged) | — | — | A deadline kill rejects as `deadlineStopError` ("Stopped at its 300s deadline ..."), whether the child dies by the signal or exits 143; owner chose interrupted (2026-12-06): the task path ends it interrupted with the deadline named, the warning says so. Guards `tests/llm-runner-deadline.test.js`, `tests/deadline-interrupted.test.js` |
| #91 | P2 | **CLOSED 2026-12-06** | — | S/M | `lib/diff-parts.js`: per-file parts, code first, one turn per part, coverage and deterministic checks written by code; `tests/diff-parts.test.js` runs the real reviewRepo on a repo where the old slice held no code |
| #92 | P2 | **CLOSED 2026-12-06** | — | S | deterministic tasks `watercooler-kickoff`/`watercooler-retro` scheduled from the bridge agent's `schedules:` map; `ASK: kickoff standup` now runs a kickoff; `tests/standup-schedule.test.js` |
| #78 | P2 | **CLOSED 2026-12-06** (owner's press, purged) | — | — | The owner pressed Close today on `1a24ba` in `#secretary-inbox` ("Closed for today by @John - JT Pets at Dec 6, 2:47 PM", on `7ea8afa`); what was left moved to #93 |
| #94 | P2 | **CLOSED 2026-12-06** | — | M | `lib/task-split.js`: a complex TASK: a person typed is decomposed (no tools, temp cwd) and its subtasks queued for approval (source `decomposer`), listed in its thread; a bot-posted task is never split again; a failed or one-part split runs whole; a repo split ends with an integration-coordinator subtask that merges the subtask branches into one final branch (owner, 2026-12-06). `tests/task-split.test.js` |
| #95 | P3 | Phases 1-2 built (2026-12-06, 2026-12-08); attachments open | — | S | Bot memory vault, suggested saves (Save/Skip), bare `remember:`, Remember emails and the monthly still-true post built; attachments wait on the `files:read` scope |
| #97 | P2 | OPEN, filed 2026-12-09 | — | S | The review's fixes are built; left: SqTools sender authentication (needs one real alert's Authentication-Results), suggestion provenance, old captures in the vault history, the review post's channel |
| #93 | P2 | OPEN, filed 2026-12-06; parts 1-2 built 2026-12-08 | — | S | #78's remainder: ambiguous short ids, daily reports Unrecognised, "orders not sent" (SqTools), staff visibility |
| #88 | P2 | Phase 1 BUILT 2026-11-25 | — | M | Bulk senders recorded per inbox check with their unsubscribe links (`ASK: unsubscribe`, `ASK: sender <id> unsubscribed|keep`); the learning loop and the filtered briefing wait for the owner's design answer |
| #79 | P2 | **CLOSED 2026-11-07** (B18, filed and fixed, purged) | B18 | S | A Gemini 402 "prepayment credits are depleted" was reported as a rate limit; `lib/llm-http-failure.js` classifies billing first and every Gemini failure is tagged. Guard `tests/llm-http-failure.test.js` |
| #76 | P3 | **CLOSED 2026-11-07** (B18, purged) | B18 | S | Calendar, holiday, standup and staff-clock days in Toronto time (`lib/time-format.js` zoned helpers); `tests/timezone-explicit.test.js` now fails on a local-field Date read |
| #62 | P2 | **CLOSED 2026-10-04** (B8, purged) | B8 | S | `data/*` with `!data/.gitkeep`; guard `tests/gitignore-publishable.test.js` |
| #24 | P2 | **CLOSED 2026-10-04** (B3, purged) | B3 | S | `init({ bulletinFile })` and `init({ stateFile })`; the bulletin suite runs on a temp file |
| #20 | P2 | **CLOSED 2026-10-04** (B4, purged) | B4 | S | `TURNS_CEILING`, `conversationTurns()`, `CRITIQUE_TURNS`; the `MAX_TURNS` env var is no longer read. Guard `tests/turn-budgets.test.js` |
| #33 | P2 | **CLOSED 2026-10-04** (B3, purged) | B3 | S/M | `lib/time-format.js` `dayKey(date, zone)`; guard `tests/time-format.test.js` |
| #32 | P2 | **CLOSED 2026-10-04** (B3, purged) | B3 | S | `lib/time-format.js` `formatTimestamp`, all four sites; guard `tests/time-format.test.js` |
| #34 | P2 | **CLOSED 2026-10-04** (B4, purged) | B4 | S | Documented in `CLAUDE.md`, `README.md`, `.env.example`; guard `tests/env-documented.test.js` |
| #35 | P2 | **CLOSED 2026-10-04** (B4, purged) | B4 | S | Dissolved: recorded in `docs/STATE-AND-MEMORY-DESIGN.md` §4.2 (a cap belongs on what reaches a prompt) |
| #63 | P2 | **CLOSED 2026-10-04** (B4, purged) | B4 | S | Banner on `docs/AGENTS.md` → Memory Tiers, including the one-time legacy import; the writer question is `docs/STATE-AND-MEMORY-DESIGN.md` §4.2 |
| #10 | P2 | OPEN, B10-B15 splitting; wave plan in the item | — | L | 55 over (41 suites / 14 modules) after B15, all declared; the record is regenerated from the measurement and `lib/task-queue.js`'s false justification corrected in the table and in `lib/validate-exceptions.json` |
| #44 | P2 | **CLOSED 2026-10-10** (owner decided, purged) | OD | — | The rule is one function per file, not a raw line count. A suite for one subject stays one file at any length; a suite spanning several modules splits so each set runs on its own. Applied in #10 Wave T and `lib/validate-exceptions.json` |
| #5 | P2 | **CLOSED 2026-12-08** (purged) | — | — | Built as the owner approved 2026-12-06, after #16: a code agent's task asks in its thread (scripts/ask-owner.js, lib/task-question.js) |
| #6 | P2 | **CLOSED 2026-11-25** (B32, purged) | SEED | — | Result cards (block fields `*Task*` / `*Engine*` / `*Elapsed*`) post in `#sqtools-ops` from 2026-11-13 |
| #7 | P2 | **CLOSED 2026-10-04** (B3, purged) | B3 | S | `onDeadlineWarning` at 80% posts `lib/deadline-warning.js` to ops; `tests/llm-runner-deadline.test.js`, `tests/deadline-warning.test.js` |
| #8 | P2 | **CLOSED 2026-10-10** (purged) | SEED | — | Re-checked for duplicate runs: two dedup layers (done/failed reaction, `processed-tasks.json` by `ts`), a `TASK:` marked processed before it runs (`tests/task-rerun-guard.test.js`), one poll sweep at a time (`tests/poll-reentrancy.test.js`), and every re-read skip logged (`describeSkipReason`). A resubmission is a new message and runs, as intended |
| #39 | P2 | **CLOSED 2026-11-08** (B20, purged) | B20 | M | Recording half B7 (`lib/task-work.js`); merge half `lib/merge-state.js`: each status query fetches the target repo's `main` into a bare cache under `$WORK_DIR/merge-check/` and asks `merge-base --is-ancestor` of each recent row's head. `what's queued` says merged / not on main yet / unknown. Guard `tests/merge-state.test.js` (real bare origin). A squash merge reads as not on main; nothing polls it yet (the loop, `docs/AUTONOMOUS-LOOP-DESIGN.md` part five) |
| #40 | P2 | **CLOSED 2026-10-10** (purged) | OA | — | Owner ran `git status --short --untracked-files=no` in `/bridge` on 2026-10-10: no output, so no tracked file is modified |
| #37 | P2 | Built B24 | — | S | Closes on the first HIGH digest seen in `#sqtools-ops` |
| #47 | P2 | **CLOSED 2026-12-06** | — | S | `ASK: provider gemini marketing` on the box pushed `agent-def/provider-gemini-20261206195025` (dd64126, one line in agents/marketing/agent.md, on 7ea8afa); the pinned secretary left alone the same day |
| #66 | P2 | **CLOSED 2026-10-10** (B16, purged) | B16 | — | Observed live: `lib/main-watch.js` posted "`main` differs from the running bridge" once per new `main` sha (2026-10-05 08:25 and 17:17, 2026-10-06 08:17 EDT) |
| #80 | P2 | Built B25 | B25 | S | `activate` is a checklist session; closes on the first activation through it on the box |
| #51 | P2 | **CLOSED 2026-12-06** | — | S | the same push (dd64126) from the box with the deploy key, confirmed by GitHub's compare; never merged |
| #52 | P2 | **CLOSED 2026-10-10** (purged) | OA | — | Owner ran `ASK: channels` on production 2026-10-10: 8 owned channels, 0 agent channels the bot is missing, 1 unowned (`#bot-memory`, put to the owner as a decision), 2 planned agents unresolved (storefront, marketing) |
| #53 | P2 | **CLOSED 2026-10-10** (B16, purged) | B16 | — | `#jester-agent` was created 2026-09-15 and the critique has posted there every Friday since (latest 2026-10-09 18:00 EDT) |
| #57 | P2 | PARKED 2026-11-08: eventually push to all repos; revisit once this repo is private (owner) | OD | S | Constraint 1 says "the bridge pushes nothing". At HEAD `cloneRepo` points `origin` at SSH and sets `core.sshCommand` to the bridge's own deploy key (`lib/clone-lifecycle.js:173-190`), so the executor pushes with the bridge's key |
| #59 | P2 | Report phase BUILT 2026-10-10; enforcement waits on data | B17 | M | `lib/claude-stream-watch.js` reports stalls and loops to `#sqtools-ops` and logs `[run-stats]` per run; nothing is stopped (owner: monitor first). Left: set thresholds from real runs, then `enforce` and remove turns (#15 folded in) |
| #67 | P2 | **CLOSED 2026-11-08** (B19, purged) | B19 | S | `node scripts/backlog-id-check.js` (`lib/backlog-id-check.js`) fetches `origin main` before a push and exits 1 when a number the branch files is already on `main` under another title, or was used there and purged; the executor contract requires it. Guard `tests/backlog-id-check.test.js`. Not taken: either scheme change (allocate-at-merge, collision-proof keys); the window left is a push followed by `main` moving before the merge |
| #58 | P3 | **CLOSED 2026-10-04** (B3, purged) | B3 | S | The adapter owns its deadline; timers cleared on `error`. `tests/llm-runner-deadline.test.js` |
| #60 | P3 | **CLOSED 2026-10-10** (moved, purged) | OD | — | Text moved to `docs/CAPABILITY-AND-ISOLATION-DESIGN.md` §9, so the shape survives the purge |
| #48 | P3 | **CLOSED 2026-10-04** (B4, purged) | B4 | S | Rule moved to `CLAUDE.md` → Local LLM (Ollama) provider |
| #21 | P3 | **CLOSED 2026-10-04** (B3, purged) | B3 | S | A logger that drops only `already_in_channel`, in `createWebClient()` |
| #29 | P3 | **CLOSED 2026-12-08** (purged) | — | — | Built as the owner decided 2026-12-06: `ASK: sender <id> unsubscribe` sends the RFC 8058 one-click POST to the List-Unsubscribe header URL, once, only for a sender offering One-Click (lib/one-click-unsubscribe.js) |
| #13 | P3 | **KEPT, not now** (owner 2026-10-10) | SEED | L | Wanted eventually so agents can interact with the server; not needed today. Build it after #27 |
| #14 | P3 | idea, bigger than written | SEED | M | Retro content is not persisted anywhere to draft from. Side finding: story-bot and social-media both declare `channel_name: social-media` |
| #15 | P3 | **CLOSED 2026-10-10** (folded into #59, purged) | SEED | — | Owner: turns should go away, replaced by an auto-scaling limiter. That is #59 |
| #16 | P3 | **CLOSED 2026-12-08** (purged) | — | — | Built as the owner decided 2026-12-06: one thread per task in `#sqtools-ops`, the parent edited to the outcome (lib/task-thread.js); the fewer-alerts rule moved to CLAUDE.md → Error Handling |

### Stale claims found — corrected in B4 (2026-10-04)

**Done.** Each bullet below was corrected on its item in B4 (citations re-checked with a regeneration grep, `--report` replaced by the default no-flag run, #10/#44 figures regenerated, #57 corrected, `CLAUDE.md` "Agent Activation" rewritten). #4b's superseded bullets are marked on the item. #31 was purged in B3. Kept as the list of what was checked:

- **#3, #20, #25, #30, #40, #46, #64, #65, #66** — cited line numbers drifted; actuals are in the table above or on the agents' notes.
- **#52, #55** — `scripts/channel-map.js --report` is not a flag.
- **#10, #44** — the size table and figures (72 over, 42 suites / 30 modules); `lib/owner-tasks-view.js` does not exist.
- **#4b** — two superseded bullets.
- **#31** — "only unclassified tasks fail to retry" understates it: nothing retries.
- **#57** — Constraint 1 (in flight; for the records dispatch, not B4).
- **`CLAUDE.md`** — `:1304` "An interrupted task is not reported to a human" (false since `8516b7d`, purge with #22 in B1); "Agent Activation" tells you to edit `agents/agents.json`, which no longer exists.

### Not tracked anywhere

**Dependabot PRs #13 and #14 — done on the triage branch 2026-10-05 (B14), PRs to be closed.**
`@slack/web-api` 7 → 8.2 (with `@slack/socket-mode` 3.1, which requires it) and `googleapis`
171 → 178.0, made with the lockfile and the suite rather than merged from branches 189
commits behind. Two findings: **googleapis 178.1.1 and every release from 180 require Node
22**, and the image is Node 20, so the range is `~178.0.0` and
`tests/dependency-upgrade.test.js` fails on any production package whose `engines` excludes
the Node the Dockerfile pins (the suite runs on the developer's Node, so nothing else would
notice). And web-api 8 kept `err.data.error`, which a dozen sites read; the same suite proves
it, and the redaction, against the real client over an injected fetch. The #21 logger is
passed explicitly, so v8's default does not reach it. **`dotenv` 17 → 18: Dependabot opened PR #65 (18.0.5) later
the same day, checked 2026-10-05 and recommended for merge.** Same maintainer; parse output
identical to 17.4.2 on a fixture with quotes, `#`, multiline and `export` lines; the load
line moves to stderr and the advert 17.4.2 printed is gone; it bundles a `dotenv run` CLI
nothing here invokes; the full suite passes on the PR branch on Node 20 and Node 22. It rides
the next gate.

**Secretary email intake — filed 2026-11-02 as #78, intake built.** Kept as the record of the owner's requirements. Per the owner (2026-10-02), email is
the bridge's inbound data path: SqTools and other systems send the 6 am min/max audit,
error logs and orders to the inbox. **Decided by the owner 2026-10-02:** the bridge builds
the secretary intake tooling, and SqTools gets email changes as needed.

Requirements as stated by the owner:

- **SqTools alert emails outrank all other intake.** First uses: orders not sent, and
  cycle-count variance. They are the owner's alarm.
- **Each alert needs an owner acknowledgement in Slack, with three actions:** silence it,
  nag (re-alert until acted on), or close it for the day.
- **Later, staff see these reports in Slack**, in a controlled way.

What the code at `71d2112` means for it:

- The fetch cannot be scoped by label or sender query (`q = 'in:inbox'`,
  `lib/integrations/gmail.js:345`; `users.labels.list` is called nowhere —
  `docs/CAPABILITY-AND-ISOLATION-DESIGN.md` §2.4). Picking out SqTools alerts needs that
  option first. The scheduled check is `lib/email-check.js` against
  `agents/email-monitor/memory/rules.json`.
- "Close for the day" needs a store-day key in America/Toronto. Today's day keys are UTC
  (#33), so #33's helper is a prerequisite and moves with this work. **Done 2026-10-04 (B3):**
  `lib/time-format.js` `dayKey(date, STORE_TIME_ZONE)` exists.
- The three actions are Slack buttons, so they need interactivity. The Socket Mode
  connection exists (`lib/slack-socket.js`), but Interactivity is the same owner-side Slack
  app step #43 is waiting on.
- An acknowledgement and a nag schedule are durable state that must survive a restart.
  Nothing holds per-alert state today; where it lives is `docs/STATE-AND-MEMORY-DESIGN.md`'s
  question (declared vs learned), and it must not be a tracked file (#51).
- Alert content reaches Slack, so B3's redaction (#30) should land first or with it. **Done
  2026-10-04:** every Slack client redacts every post (`lib/slack-web.js`).
- Staff visibility is a capability question: no production code reads an agent's
  `permissions`/`denied` today (#64, #65). That later phase waits on that design.
- The design rule in the capability document holds: no agent holds both a mail
  credential and a production data path. SqTools emailing into the inbox keeps to it; an
  intake agent that could also query SqTools would not.

**Position against the batches:** after B1, ahead of B2. File it as its own batch
when filed (intake fetch option, #33's day key, the acknowledgement state and buttons, the
SqTools alert rule set), with #30's redaction either already merged or carried in. Related:
#29.

## Twelve of the 48 are not engineering backlog

**Filed 2026-09-16 by the audit pass.** A quarter of this file is work no branch can do.
Mixed in with the rest it reads as a queue somebody could pick up, which is how #43 sat at
P1 for a day after the command it asks for was already built and green.

Two states, marked on the item itself so they are countable rather than remembered:

- **BLOCKED — OWNER ACTION (off-repo)** — the remainder cannot be done from a branch **at
  all**: it is a command on the NAS, a Slack app setting, or a Slack channel. Seven items:
  **#3, #26, #40, #41, #43, #53, #55**. In every one the repository's half is landed and
  verified; what is left is off-repo by construction.
- **BLOCKED — OWNER DECISION** — the remainder is a choice, and the code is small once it
  is made. **Five items as of the 2026-09-20 close-reconciliation pass: #27, #29, #37,
  #44, #51.** Three of them say so in their own words (#29 "decision, not work"; #44 "not
  to be decided by an executor"; #51 "no shape chosen").
  **#68 was on this list and has been UNMARKED**, not closed: the probe recorded on it
  established that PEP 668 forces a per-clone venv, which is repo-side work reachable from
  a branch, and the rule stated two paragraphs below — that marking an item with an
  owner-side half *and* available repo-side work "would hide real work behind an owner's
  name" — then applies to it. **#70, filed by the same pass, is deliberately not marked**
  for the same reason: a tracked `Dockerfile` and a `build:` key are commits, even though
  the rebuild is not. Run the commands below rather than reading any of these figures.

```bash
# how many, and which
grep -cE '^\*\*BLOCKED — OWNER' WORK-TODO.md
awk '/^### [0-9]+[a-z]?\. /{id=$2}
     /^\*\*BLOCKED — OWNER ACTION/{print "#"id" OWNER ACTION (off-repo)"}
     /^\*\*BLOCKED — OWNER DECISION/{print "#"id" OWNER DECISION"}' WORK-TODO.md
# split by kind
grep -cE '^\*\*BLOCKED — OWNER ACTION' WORK-TODO.md
grep -cE '^\*\*BLOCKED — OWNER DECISION' WORK-TODO.md
```

**What this does NOT mean.** A marked item is still open and still real; the marker says
who can move it, not that it stopped mattering. #3 and #55 are P1 precisely because the
thing that would settle them is a restart nobody has done.

**Deliberately not marked, though it is tempting:** #17, #25, #42, #49 and #52 each
have an owner-side half **and** repo-side work still available — #25's alert text and its
regression test, #42's age alert (the item says "(c) is buildable here"), #17's
report-the-running-commit requirement, #52's computable direction, #49's answerable questions. Marking those would hide real
work behind an owner's name, which is the opposite of the point.

## Index

*Regenerated from the headings. Do not append to it by hand; re-run the command above.*

**P1 — protects or unblocks the live deployment** (3)

- **#56** — [`npm test` fails intermittently inside jest's globalSetup — twice, unreproduced](#56-npm-test-fails-intermittently-inside-jests-globalsetup--twice-unreproduced)
- **#42** — [Every backup this system has lives on the box it backs up, and their liveness is checked by nothing](#42-every-backup-this-system-has-lives-on-the-box-it-backs-up-and-their-liveness-is-checked-by-nothing)
- **#4** — [Replace HTTP polling with Slack Socket Mode (event triggers)](#4-replace-http-polling-with-slack-socket-mode-event-triggers)

**P2 — real gaps, no risk to the running process** (12)

- **#96** — [One owner inbox: everything that needs the owner in one place, formulated by the bots and cross-checked by another agent](#96-one-owner-inbox-everything-that-needs-the-owner-in-one-place-formulated-by-the-bots-and-cross-checked-by-another-agent)
- **#68** — [The bridge image serves node only, for an estate that is one-third python — and it is not a config edit](#68-the-bridge-image-serves-node-only-for-an-estate-that-is-one-third-python--and-it-is-not-a-config-edit)
- **#4b** — [Config surface is undocumented and cross-stack infra is unowned — INVENTORY FILED 2026-09-14](#4b-config-surface-is-undocumented-and-cross-stack-infra-is-unowned--inventory-filed-2026-09-14)
- **#10** — [Split the god-files that break the repo's own 300-line rule](#10-split-the-god-files-that-break-the-repos-own-300-line-rule)
- **#37** — [`notifyOwner(msg, PRIORITY.HIGH)` goes nowhere and returns success](#37-notifyownermsg-priorityhigh-goes-nowhere-and-returns-success)
- **#57** — [Before the bridge is given a private-repo credential — the constraints, not the plan](#57-before-the-bridge-is-given-a-private-repo-credential--the-constraints-not-the-plan)
- **#59** — [The turn cap does two unrelated jobs — replace the cost half with stall detection and a wall-clock bound](#59-the-turn-cap-does-two-unrelated-jobs--replace-the-cost-half-with-stall-detection-and-a-wall-clock-bound)
- **#80** — [Activating an agent ignores its checklist, and a checklist tick proves nothing](#80-activating-an-agent-ignores-its-checklist-and-a-checklist-tick-proves-nothing)
- **#88** — [The secretary cannot tell the owner's important mail from the junk, and finds him no way out of it](#88-the-secretary-cannot-tell-the-owners-important-mail-from-the-junk-and-finds-him-no-way-out-of-it)
- **#93** — [SqTools alerts: the typed id is ambiguous, daily reports arrive as Unrecognised, and two of the owner's asks are still unbuilt](#93-sqtools-alerts-the-typed-id-is-ambiguous-daily-reports-arrive-as-unrecognised-and-two-of-the-owners-asks-are-still-unbuilt)
- **#97** — [Nightly security review 2026-12-09: what the fix branch did not close, and why](#97-nightly-security-review-2026-12-09-what-the-fix-branch-did-not-close-and-why)
- **#98** — [Text the bridge acts on without a shape check: the full list, before a validation gate is chosen](#98-text-the-bridge-acts-on-without-a-shape-check-the-full-list-before-a-validation-gate-is-chosen)

**P3 — nice to have / uncertain ROI** (3)

- **#13** — [MCP server wrapper](#13-mcp-server-wrapper)
- **#14** — [Watercooler retro → LinkedIn draft](#14-watercooler-retro--linkedin-draft)
- **#95** — [Bot memory every agent can read: phase 2 (suggested saves, email capture, attachments)](#95-bot-memory-every-agent-can-read-phase-2-suggested-saves-email-capture-attachments)

## P1 — Protects or unblocks the live deployment

### 56. `npm test` fails intermittently inside jest's globalSetup — twice, unreproduced
**Filed 2026-09-16, second occurrence the same day.**

> **A DIFFERENT intermittent was captured 2026-09-20, with its message, and it is NOT this
> one.** Recorded here so the two are not conflated and so nobody reads it as this item
> explained. Signature: a *suite* fails (not `globalSetup`), with
> `ENOENT: no such file or directory, scandir '<repo>/test-data-staff-tasks'` thrown from
> `lib/file-size-gate.js:57` inside `tests/file-size-gate.test.js`. **Diagnosed, unlike this
> item.** `tests/staff-tasks.test.js:28` puts its temp directory at
> `path.join(__dirname, '..', 'test-data-staff-tasks')` — **inside the repository root** —
> creating it at `:36` and removing it at `:45`. `measure()` in `lib/file-size-gate.js:54-71`
> walks that same root recursively: it sees `test-data-staff-tasks` in one `readdirSync`, and
> by the time it recurses into it the other jest worker has removed it. A parallel-worker
> race, not a cold cache. Observed once in 3 full runs that session; the two full runs
> immediately after were green (80 suites, 2507 tests, 0 skipped, exit 0, twice — the
> two-consecutive-greens bar), and the two racing suites run together passed 8 of 8.
> **The fix is not in the walker**: no test-scoped directory should be created inside the
> tree five separate guards enumerate — `os.tmpdir()`, which
> `tests/helpers/workspace-fixture.js` already uses. **Fixed 2026-10-04 on both sides:**
> `0773821` removed the in-tree directory (nothing read it), and #36 (closed) replaced the
> walkers with one, `lib/source-walk.js`, that skips a directory removed mid-walk; the
> regression test is `tests/source-walk.test.js`. Not fixed in the pass that found it: that
> dispatch was read-only plus record correction. **Two observations, message
captured neither time — filed because of the apparatus rule (tier definition at the top of this file; it was #54), not despite it.**

**What was seen, twice, with the same signature.** A full `npx jest` run failed *before
any suite ran*, with the stack ending in
`runGlobalHook` -> `ScriptTransformer.requireAndTranspileModule`. That is the
`globalSetup` module (`tests/helpers/live-state-setup.js`) failing to load, not a suite
failing. Both times the very next run, same working tree, was green.

**Frequency, as far as it is measured:** 2 failures across the full-suite runs of one
session — of the order of 35 runs, not precisely counted, so treat it as *"a few percent"*
rather than a rate.

**What was done, and what none of it established.** After the first: five warm runs,
then `npx jest --clearCache` and three more — eight green. After the second: twelve
consecutive isolated runs with the exit code checked and the full output redirected to a
file, then four more reproducing the exact compound shell shape both failures occurred
in (`git fetch && git log && git diff && npx jest`). All sixteen green. Disk was checked
during the second hunt: 30 GB free, so it is not the fixed-allowance exhaustion that
environment is prone to. **No cause is known and the cold-cache hypothesis is not
supported.**

**The instrumentation mistake, made TWICE, which is why there is still no message.** Both
times the command piped jest through `tail`, so the actual error was discarded and only
the stack frames survived. The capture that works, and that found nothing to capture on
sixteen subsequent runs:
```bash
npx jest --silent > /tmp/jest-out.txt 2>&1; echo "exit=$?"; head -40 /tmp/jest-out.txt
```
**Never react to a failing gate through `tail`.** Next steps if it recurs: the full
stderr from the above, and `--runInBand` to rule out a worker interaction.

**Why this is filed at P1 with one data point.** The apparatus rule in this file's tier definition (it was #54) says: *a defect in the
apparatus that tests other work is P1 regardless of its symptom, because everything
downstream of it is unverified while it is open.* `globalSetup` is the guard that stops
a test run writing the configuration the deployment reads (`live-state-teardown.js`).
A run where it fails to load is a run where that guard did not run. The symptom was one
red run; the blast radius is every judgement made on a run that failed the same way and
was re-run without anyone noticing — which is precisely how the `getRecentCompleted`
flake survived, at 25 of 40.

**What would make this actionable, and the mistake that stopped it being actionable
now.** The output was piped through `tail`, so the actual error message was discarded
and only the stack survived. **Capture the whole output of a failing gate before
reacting to it.** Next steps if it recurs: the full stderr, and `--runInBand` to rule
out a worker interaction.

**Not claimed:** that this is a real defect rather than an environment hiccup, or that it
is related to the change that was in flight when it appeared (four new `lib/` modules and
five new suites, none of which `globalSetup` imports — and the second occurrence came
*after* that work was committed and green, which weakens the connection further).
**2026-09-16 audit pass: three more runs, all green, still unreproduced.** Run with the
capture that works, on a fresh `npm ci` in a clean container:
`npx jest --silent > out.txt 2>&1; echo "exit=$?"` -> `exit=0` three times, 74 suites /
2391 tests / 0 skipped each time. That is 19 consecutive green runs since the second
observation. **This is not evidence the defect is absent** — a few-percent intermittent
needs far more runs than this to rule out, and the item's own framing ("treat it as a few
percent") already says so. Recorded as three more data points, not as progress.

**Note for whoever picks this up:** the runner was **absent** in that container until
`npm ci` was run (`ls node_modules/.bin/jest` -> no such file). Under the apparatus rule that is
the same class as this item — a gate that cannot start. It is an environment condition, not
a defect here, but a hunt for this flake that begins without confirming the runner is
installed will misread `jest: not found` as the very failure it is hunting.

**2026-10-04 (B2): the adjacent race is gone, the globalSetup signature is not explained.**
`0773821` removed `<repo>/test-data-staff-tasks` (nothing read it) and `8bc987d` put every
tree walk behind `lib/source-walk.js`, which skips a directory removed mid-walk
(`tests/source-walk.test.js` fails against the old loop). The same pass found the
globalSetup guard itself was half-blind: it watched `agents/shared/staff-tasks-state.json`,
where nothing writes, while `tests/staff-tasks.test.js` deleted the live
`data/staff-tasks-state.json` on every run; both fixed in `0773821`, with a negative control
that turns the run red. Three full runs with the capture above, on `e7edded`:
`exit=0` each time, 90 suites / 2620 tests / 0 skipped. Three more data points, not a
running total: runs between 2026-09-16 and now were not all counted. None of this touches what this item records (`globalSetup` failing to
*load*), so it stays open.
**2026-11-12 (B31): instrumented, the signature re-read, and one real cause of this exact
stack found and fixed. The 2026-09-16 failures themselves are still not explained.**

- **The signature does not mean "failed to load".** jest 30 runs a global hook *inside*
  `ScriptTransformer.requireAndTranspileModule` (`node_modules/@jest/core/build/index.js`
  `runGlobalHook`, the hook is the callback at `@jest/transform/build/index.js:628`). A throw
  from the hook's **body** prints `... requireAndTranspileModule -> async runGlobalHook`, the
  stack recorded on 2026-09-16. A real load/transform failure prints a different stack: node's
  10-frame limit cuts it inside the module loader (`pirates`, `Module.require`) and it never
  reaches `runGlobalHook`. Both pinned by real jest runs in `tests/global-hook-capture.test.js`.
  So the likelier reading of 2026-09-16 is "a hook threw", not "the transform broke".
- **Ruled IN, reproduced, fixed: two jest runs at once shared one snapshot file.**
  `live-state-setup.js` wrote `<tmpdir>/bridge-live-state-snapshot.json`, one fixed path for
  every run on the machine, and the teardown deleted it. Two `npx jest` started a second apart
  in this checkout: the second to finish went RED with `Got error running globalTeardown ...
  the pre-run snapshot is unreadable (ENOENT ...)`, stack ending
  `requireAndTranspileModule -> runGlobalHook`. On the box this pairs the update gate's
  `npm test` (`lib/update-gate.js` `scrubbedEnv` sets HOME and WORK_DIR, **not TMPDIR**, so
  `/tmp`) with any Phase-3 `npm test` of a bridge dispatch in the same container: a good commit
  gated red that way is recorded in `failedCommit` and never re-gated. The snapshot is now
  per jest process (`snapshotFileFor(pid)`; setup and teardown run in the same parent
  process). Test: "a run that finishes first leaves the other run its snapshot" fails
  against the old fixed path (run 2026-11-12). **Not shown** to be the 2026-09-16 cause: that
  session's runs were not recorded as concurrent, and that report said globalSetup.
- **Ruled OUT: a half-written cache entry.** Transform results are written with
  `write-file-atomic` (rename) and read back only when a sha1 checksum matches
  (`@jest/transform/build/index.js:703-790`, jest 30.5.2); a torn entry is a cache miss, not
  bad code. What can still throw is a cache file vanishing between `existsSync` and
  `readFileSync` (`jest: failed to read cache file`, Linux only) or a failed write (`jest:
  failed to cache transform results`), e.g. under a concurrent `--clearCache`. Neither is
  shown to have happened; the global hooks no longer pass through that code at all.
- **Ruled OUT: a jest version change between runs.** The lockfile pinned jest 30.5.1 from
  `e215f31` (2026-09-13) through 2026-09-17 (`git log -- package-lock.json`); the hooks were
  added the day before (`0698602`). Transform cache keys include the transformer's version.
- **Shared cache directory, ruled in as possible, harmless by design.** The default cache is
  `<tmpdir>/jest_<uid base36>` (`jest-config` `getCacheDirectory`; `/tmp/jest_0` here), so the
  gate and every other jest in the jt-agent container share it. jest takes no lock; the
  atomic-write and checksum rules above are what make that safe.
- **Instrumented, independent of the transform.** `tests/helpers/global-hook-capture.js`
  wraps both hooks: any throw is appended to the gitignored `.jest-global-hook-failures.jsonl`
  in the repo root (message, stack, jest and node versions, cache directory, other jest
  processes alive with pid/uid/cwd) and printed to stderr, then rethrown. The hooks and the
  capture module are in package.json `transformIgnorePatterns`, so node's own loader reads
  them: before, the hooks' babel output sat in the transform cache
  (`livestatesetup_*` under `jest-transform-cache-*`); after, none. A project whose transform
  throws on every file still records its hook's message (test), and a hook left transformed
  dies in the transform with nothing recorded (negative control).
- **Stress command:** `node scripts/jest-stress.js --runs N [-- <jest args>]` (each run's
  output to its own file, never a pipe: over pipes, failing runs' output was seen ending
  mid-line). B31 counts, 2026-11-12, this container, PG not involved: 10 sequential runs,
  10 green (153 suites, 3472 tests, 0 skipped each, 0 records); two 5-run loops started 3 s
  apart, 10 of 10 green. **Control** with the old hooks, two 3-run loops at once: 1 of 6 red
  at `globalTeardown ... snapshot is unreadable` with every suite passing (152/152, 3460/3460).
- **Seen on the way, not this item's to fix:** `lib/test-verdict.js` classed that red run
  as `runner_absent` ("zero assertions executed ... run npm ci") because the output contains
  `ENOENT` (its `ABSENT_PATTERNS`), though 3460 tests had passed. A gate red for this reason
  would be reported on the box as a missing runner.

**Next if it recurs:** read `.jest-global-hook-failures.jsonl`; `otherJestProcesses` says
whether another jest was running.
**Priority:** P1 by the apparatus rule | **Effort:** Low to instrument, unknown to fix
**Risk:** Unknown — a gate that can fail to start is the shape the apparatus rule is about
**Status:** open, instrumented 2026-11-12 — one concurrent-run cause of the same stack fixed;
the two 2026-09-16 failures still unexplained; waiting for a captured record

---

### 42. Every backup this system has lives on the box it backs up, and their liveness is checked by nothing
**Filed 2026-09-15,** from the NAS hardening pass
([`docs/CONFIG-SURFACE-AND-REBUILD.md`](docs/CONFIG-SURFACE-AND-REBUILD.md) → Step 7.3 and
7.4). **Placed at the top of P1 deliberately:** the existing P1s are about the bridge
failing to deploy or to run. This one is about there being nothing to restore from when
the box is gone. If the ranking is wrong, move it — but state the axis.

**Owner-supplied, not repository-verified** (the NAS is not reachable from a checkout):
nightly `pg_dump` at 02:15 → `/share/CACHEDEV1_DATA/sqtools/backups/`, 14-day retention;
DayZ mirror at 02:45, 8-day retention. Both write to the **same appliance** that runs the
thing they back up.

**Problem, in two independent halves.**

1. **No off-box copy.** A backup on the box it backs up survives exactly one failure —
   someone dropping a table. It survives neither of the two failures that actually take a
   NAS out: ransomware encrypts the backup directory in the same pass as the data, and a
   failed disk or controller takes both. QNAP appliances are a *specific* ransomware
   target with a campaign history (Qlocker, DeadBolt, eCh0raix), which is what moves this
   from prudent to overdue. **The test for "off-box" is: could it be restored if the NAS
   were powered off and gone?** A second share on the same appliance fails that test; so
   does a permanently-mounted USB disk, against ransomware. A snapshot fails it too — a
   snapshot is fast recovery, on the same volume, and dies with it.
2. **Silent stoppage, already observed.** A firmware update wipes `/etc/config/crontab`.
   Both jobs stop and **nothing reports it** — the job that would complain is the job that
   no longer runs. Same class as #17: a scheduled thing nobody is told has stopped.

**The check is the artifact's freshness, never the cron entry.** `crontab -l` showing the
entry proves nothing about last night.
```bash
# On the NAS — this is the check.
find /share/CACHEDEV1_DATA/sqtools/backups/ -name '*.sql*' -mtime -1 | wc -l   # 0 = last night did not run
ls -lt /share/CACHEDEV1_DATA/sqtools/backups/ | head -5
crontab -l    # second, only to explain a 0 above
```

**Fix, in order.** (a) One off-box copy, **pulled** by the other side rather than pushed —
a push credential stored on the NAS is a credential an attacker on the NAS holds; the
direction of the pull is the control. (b) A restore actually performed — a `pg_restore` of
the newest dump into a scratch database with a row count against live, dated and written
down. A backup nobody has restored is a hypothesis. (c) An age alert, not a habit:
"newest dump older than 26 hours" posted to `#sqtools-ops`. This repository already owns
that path — `notifyOps` in `lib/notify-owner.js`, which every other operational failure in
the bridge uses. A reminder to run the command has the same failure mode as the cron entry.

**Repo-side half available today:** (c) is buildable here. (a) and (b) are on the box.

**Priority:** P1 | **Effort:** Medium for (a); Low for (b) and (c).
**Risk:** None to the running process — everything here is additive or read-only.
**Status:** open — needs the NAS


**B6, 2026-10-04 — (c) is built, without mounting the backups into the bridge.** The dumps
hold customer data and the bridge runs LLM-authored code, so the container is given file
names and ages only: `scripts/backup-status.sh` runs on the HOST from cron and writes a
status file into the jt-agent share; `lib/backup-watch.js` reads it hourly when
`BACKUP_STATUS_FILE` is set and posts to `#sqtools-ops` when a backup is older than
`BACKUP_MAX_AGE_HOURS` (26) — **or when the status file itself is**, which is how a
firmware-wiped crontab (the silent stoppage in half 2) gets reported. Guard
`tests/backup-watch.test.js`, which runs the real script. **Remaining (owner):** install the
host cron line and set `BACKUP_STATUS_FILE` (commands in the B6 reply); (a) the pulled
off-box copy; (b) a restore actually performed.
**Status:** open — (c) REPO DONE; (a), (b) and the cron line are on the box.

**Added 2026-10-10 from #55 (closed).** `agents/shared/channel-map.json` and
`agents/shared/agent-activation.json` are workspace state that lives only on the box. They
are small and hold no secret, so they belong in whatever off-box copy (a) produces.
`node scripts/channel-map.js --resolve` rebuilds the map from Slack if they are lost, so
this is a convenience, not a recovery path.

**Owner decision 2026-11-08: the bridge does not monitor other systems.** "Today the bridge
bot doesn't need to monitor dayz or sqtools directly - we will make a system for monitoring
all other systems eventually." So the host cron line and `BACKUP_STATUS_FILE` are **not**
installed. `scripts/backup-status.sh` and `lib/backup-watch.js` stay in the repository,
inert while `BACKUP_STATUS_FILE` is unset (confirmed EMPTY in both the container and
`.env` on 2026-11-08, with `SLACK_BOT_TOKEN` as the SET control), for that future monitor
to reuse; 3d285bf taught the script that a dated folder (`dayz-backup/2026-11-08/`) is a
backup. Observed the same day, point-in-time from the owner's paste: the SqTools dump ran
at 02:15 (8.8 MB) and the crontab was intact. The SqTools off-box copy and restore, (a) and
(b), are SqTools' (BACKLOG-508 there). What stays here is the bridge's own workspace state
in an off-box copy, above.
**Status:** parked — monitoring belongs to the future all-systems monitor (owner, 2026-11-08).
---

### 4. Replace HTTP polling with Slack Socket Mode (event triggers)
**Filed 2026-09-13** (derived: `20dc049`). **Substance is older:** its ancestor heading
"Replace HTTP polling with Slack Socket Mode" is in the 2026-04-05 seed `4b6ee4a`, so the
idea has been open ~5.5 months and the re-derivation date understates it.
**Source:** tomeraitz/claude-slack-bridge
**Problem:** The bridge still polls: `setInterval(poll, POLL_INTERVAL)` at
`bridge-agent.js:2353` (cited `:2038` when filed; re-checked 2026-09-16), default
`POLL_INTERVAL_MS=30000`. No `@slack/socket-mode`
dependency exists (`grep -c socket-mode package.json` → 0). Up to 30s latency, steady
API pressure, and — the reason this is *more* valuable than when it was first listed —
the poll loop's per-message skip path was the surface where messages were silently
dropped (now mitigated by `describeSkipReason`, `bridge-agent.js:1589`/`:1767`, but the
polling model is still the thing generating skip decisions on every tick).
[Owner direction — stated in the 2026-09-12/13 context, not verifiable from the repo — is
event triggers over polling.]
**Fix:** swap the poll loop for a `SocketModeClient` (`@slack/socket-mode`). One
persistent WebSocket, near-instant delivery, no per-tick skip sweep. Requires a
`SLACK_APP_TOKEN` (`xapp-`) and Socket Mode enabled in the app config.
**Effort:** Medium. Replaces the message-detection half of the poll loop; the
per-message processing path (`processTask`/`processConversation`) is unchanged.
**Risk:** Medium — changes how every message arrives. Keep the dedup
(`processed-tasks.json`) and channel-join startup logic intact; they are not
polling-specific.

**Priority:** P1 | **Effort:** Medium | **Status:** open — but the premise moved on 2026-09-14.
`@slack/socket-mode` is now a dependency and `lib/slack-socket.js` runs a live Socket Mode
connection, so the "no dependency exists" evidence above is stale (`grep -c socket-mode package.json`
-> 1 now, not 0). What landed is **additive and carries slash commands only**; the poll loop is
untouched and is still the sole message path, deliberately — see #43 and
[`docs/WIRING-AND-SEAMS.md` section 7](docs/WIRING-AND-SEAMS.md). This item is what remains: moving
**message intake** off polling. It is now cheaper (the connection, the token, the reconnect
reporting and the app configuration all exist) and should stay parked until the connection has been
boring for a while, because the poll loop is how the task that would repair it gets dispatched.

**Amended 2026-09-15 — this item is the largest of THREE ways to cut the same latency, and
was the only one written down.** The latency an operator feels between submitting a task
and it starting is `POLL_INTERVAL_MS` (default `30000`, `lib/config.js`), and `/dispatch`
pays it in full because it posts a message and lets `poll()` find it. Recorded together so
the expensive one is not chosen by default:

| Option | Change | Cost |
|---|---|---|
| **Lower the interval** | One env var. `POLL_INTERVAL_MS=10000` → 10s worst case. Needs `docker compose up -d --force-recreate bridge`, not `restart`. | Steady Slack API pressure across every polled channel, all day, for a latency win only on the minority of ticks that have a message. Nothing in code changes, so nothing can regress. |
| **Poll immediately after a command posts** | Call `poll()` once, right after `handleViewSubmission`'s `chat.postMessage` resolves. Small and additive. | Preserves every property the poll loop owns — one intake path, dedup by message `ts` in `lib/bridge-state.js`, the allowlist gate, `describeSkipReason` logging — because it triggers the *existing* path rather than adding one. Needs re-entrancy care: `poll()` must not run twice concurrently, and a failed immediate poll must be a no-op, not an error the operator sees. |
| **Move message intake to the socket** | This item. | Changes how *every* message arrives, including the task that would repair it. Largest blast radius of the three. |

The middle row is the one this repository can take today at near-zero risk, and it was
missing from the record: the choice as filed read "30 seconds or rewrite intake". It is not
done here — it touches the live intake path and belongs in its own change with its own
regression test.


**B5, 2026-10-04 — the middle row of the table above is done.** A successful `/dispatch`
post now triggers one immediate poll (`onDispatched` → `pollNow`, `bridge-agent.js`), and
`poll()` runs one sweep at a time (`pollInFlight`) — which also fixed a defect found on the
way: an interval tick during a long `ASK:` answer used to start a second concurrent sweep
(guards `tests/dispatch-routing.test.js`, `tests/poll-reentrancy.test.js`). A typed
`TASK:` still waits for the next tick. What remains is this item's namesake, moving message
intake to the socket, which stays parked for the reason above. **Triage suggestion stands:
P3** — what is left is latency, not a defect; owner's call.

**B21, 2026-11-08 — event triggers built, as a wake-up rather than a second intake.** The
socket now subscribes to `message`; the handler acks and passes on the channel id only
(`lib/poll-wake.js` `messageSignalHandler`), and `createPollWake` starts one coalesced
`pollNow` ~1.5 s later for a channel in the poll set. So a typed `TASK:`/`ASK:` starts
within seconds while `poll()` stays the one reader, with its dedup, allowlist and skip
logging, and the parked risk above (the task that repairs intake arriving through the new
path) does not arise: a dead socket costs the old 30 s, nothing more. Guards
`tests/poll-wake.test.js`, and `tests/slack-socket.test.js`, whose "no message event" guard
was **widened to admit `message`** with a replacement check that the handler reads nothing
but `event.channel`. **Remaining (owner):** Slack app -> Event Subscriptions on, bot event
`message.channels`, save/reinstall; deploy; then a typed `TASK:` whose "Task found" log line
comes within a few seconds of its message closes this. Polling is not removed: it is the
fallback that makes the event path safe to have.
---

## P2 — Real gaps, no risk to the running process

### 96. One owner inbox: everything that needs the owner in one place, formulated by the bots and cross-checked by another agent
**Filed 2026-12-09,** from the owner (2026-12-09): "we need to start pointing tasks into a
single thread or window for me - today everything is scattered around to rooms i rarely
read - the goal is the bots formulate my tasks and check each others work where
appropriate (ie jester critiques others)". With #16's rule (2026-12-06): minimal noise,
"my slack notifications are noise i ignore". **Phase 1 BUILT 2026-12-09 (owner approved
"Build phase 1"):** `lib/owner-inbox.js` and its store, cards and buttons; every pending
approval and every HIGH notice reaches the owner as one batch DM from the bot, at most one
per 4 h, none 21:00-07:00 Toronto; `ASK: ping` sends one test DM. Phases 2-4 and decisions
(b)-(d) below are still open; the item closes when phase 4 lands.

**The problem, read from code at `2e0cdf8`.** What needs the owner lands in at least six
places, and some of it lands nowhere:
- `#sqtools-ops`: the task threads (#16), the HIGH digest and its proposals (#37,
  `lib/high-digest.js`), every `notifyOps` failure, standups, the weekly runs line, and a
  running task's question with an @-mention (#5, `lib/task-question.js`).
- `#secretary-inbox`: SqTools alerts with Silence / Nag / Close (`lib/sqtools-alert-intake.js`),
  CRITICAL owner notices (`lib/notify-owner-core.js`), Remember-email suggestions.
- `#sqtools-alerts`: the nightly security report (`lib/nightly-security-review.js`).
- `#jester-agent`: the weekly critique. The social agent's channel: drafts with Publish.
  `#claude-bridge`: the monthly memory review.
- **Nowhere:** the approval queue. `queueTask` is called by `lib/security-followup.js`,
  `lib/high-digest.js` and `lib/task-split.js`, and nothing announces a queued item; the
  owner sees it only by typing `ASK: pending approvals`
  (`grep -rn "queueTask(" lib | grep -v approval-queue` regenerates the list).

**Proposal.**

1. **Where: the owner's DM with the bot, one card per item; and ONE ping on a path that
   really reaches him.** Revised 2026-12-09 on the owner's word: "i thnk we researched dm's
   and i cant get notifed for them - dm's are fine i think but we need 1 alert somewhere
   that i need to be pinged". So the cards go to the DM (`lib/slack-web.js` `sendDM`), each
   item ONE card with buttons; acting on it edits the card to a one-line outcome, so the DM
   reads top to bottom as "what is still open". A Slack DM does not notify him, so **the
   ping does not use Slack**:
   - **When:** a new card is waiting and no ping was sent in the last 4 hours; never between
     21:00 and 07:00 Toronto (held to 07:00); one line, "N items waiting in your bot DM".
     A CRITICAL card skips the 4-hour wait, not the night hours.
   - **How (owner's choice; revised 2026-12-09 after he said the bot has no text plan):**
     (o) **A Slack DM from the bot.** The owner (2026-12-09) thought the bot's DMs "come
     from me". In code they cannot: the bridge has ONE Slack client, built from
     `SLACK_BOT_TOKEN` (`bridge-agent.js:96`); no user token (`xoxp`) is read anywhere, and
     `lib/slack-web.js` `sendDM` opens the DM with `conversations.open` as the bot. A
     message that shows as from himself was posted with HIS token, e.g. by a Claude
     connector acting as him, which Slack never notifies. So a bot DM is a free ping path if
     his phone alerts for it; phase 1 adds `ASK: ping`, which sends one ping on the
     chosen path, to prove it before relying on it.
     (i) **a push app (ntfy)**, free, no account or credential: the bridge
     POSTs one line to a private topic over HTTPS and the phone app alerts with its own
     sound, so the one sound that means "the bots need you" is this one; it can later be
     self-hosted on the NAS. (ii) Email: the current Google token is read-only, so it needs a
     new token with `gmail.send`, and a message from his own account to itself does not
     notify in the Gmail app, so it would need a second address. (iii) A text through his
     own phone's plan (httpSMS, an app on his Android phone): free, but the text comes from
     his own number to his own number, which may not alert. **Ruled out:** Twilio (a paid
     number); carrier email-to-text gateways (Bell and Rogers retired theirs; their
     community forums and Bell's "Text via Email service end of life" FAQ, checked
     2026-12-09).
   - **Can the bot text him today? No.** `lib/integrations/httpsms.js` has a `sendSMS`,
     but nothing requires that module (`grep -rn "require(.*httpsms" --include=*.js .`
     prints nothing outside node_modules), there is no Twilio code at all, and so no SMS has
     ever been sent. Its variables (`HTTPSMS_API_KEY`, `HTTPSMS_PHONE_NUMBER`, `TWILIO_*`)
     are commented out in `.env.example`; whether the box sets them is unverified here.
   - The ping is its own module (`lib/owner-ping.js`) behind one function, so the path can
     change without touching the inbox. A ping that fails is posted to `#sqtools-ops`.
   - **Slack scope:** reading his reply to a task question (#5) in a DM thread needs
     `im:history`, not held today (`channels:history` only); added with phase 3.
2. **What goes there: only what needs the owner's decision or hands.**
   | Card | Buttons | Today |
   |------|---------|-------|
   | Approval-queue item (decomposer subtask, HIGH-digest proposal, security fix task) | Approve / Reject | silent, `ASK: pending approvals` only |
   | Security finding CRITICAL/HIGH | Fix / Accept risk / Dismiss | report in `#sqtools-alerts`, task queued silently |
   | Security MEDIUM/LOW | one weekly card listing them, each with Fix / Dismiss | MEDIUM/LOW never become tasks |
   | ACTION REQUIRED / HIGH notice (owner's own to-dos, e.g. "add X to .env") | Done / Snooze 7d | hourly digest in `#sqtools-ops` |
   | SqTools alert needing ack | Silence / Nag me / Close today (unchanged handler) | `#secretary-inbox` |
   | Task question from a running task (#5) | reply in the card's thread | @-mention in the ops task thread |
   | Social draft, memory suggestion | Publish / Edit / Reject; Save / Skip (unchanged handlers) | agent channels |
   | Fix ready (a code task finished on a branch) | compare link, "merge: <branch>" stays the owner's | result card in the ops thread |

   **Stays out:** task progress and result threads (#16 stays in `#sqtools-ops` as the log;
   the inbox card only links to it), run-watch alerts, boot lines, `notifyOps` failures,
   standups, inbox-check heartbeats, the security report itself, the jester's weekly post.
   Those are records, not asks. A failure becomes a card only when it needs the owner to act
   (it then says what to do), decided per call site, not by moving all of ops.
3. **How it builds on #16 and #5 (merged in PR #136, `073d7e2`): builds on, revises one
   thing.** The per-task thread in `#sqtools-ops` is kept unchanged. #5's question moves: it
   is posted as an inbox card (with a link to the task thread), and the answer is read from
   the card's thread replies instead of the ops thread; the @-mention goes, since the daily
   DM replaces it. Same 3-question limit, same `scripts/ask-owner.js`.
4. **Cross-check: a reviewer is declared, attached, and gates nothing.** A producing agent's
   definition may declare `reviewed_by: <agent>`. Before its item's card is posted, the
   reviewer gets ONE turn, no tools, an empty temp cwd (the shape `lib/weekly-critique.js`
   and `lib/high-digest.js` already use), and its verdict is one line on the card:
   ":performing_arts: jester: agrees" or "... concern: <one sentence>". The card is posted
   whether or not the review succeeds (a failed review says so on the card); the reviewer
   never blocks, approves or edits, which keeps `docs/JESTER-DESIGN.md`'s rule that the
   jester gates nothing. Proposed pairings:
   - **jester reviews proposals**: HIGH-digest next steps (secretary), decomposer subtasks,
     social drafts. "Is this worth John's time, and what is it missing?"
   - **security reviews fixes**: when a Fix task finishes on its branch, the security agent
     reviews that branch's diff (the nightly per-file path, `lib/diff-parts.js`) and the
     card says whether the finding is resolved before the owner merges.
   - **code-bridge reviews security findings** before a Fix card is offered: "real, or a
     false positive?" (the 2026-12-08 "memory poisoning" HIGH was already mitigated).
   Cost: one extra turn per card, bounded by the batching below.
5. **Security findings, end to end (the owner's earlier idea, folded in).** Fix = approve:
   it queues a code task for the repo's code agent on branch `security-fix/<finding key>`,
   never merged by the bot; when it ends the card becomes "Fix ready" with the compare
   link and security's re-check. Accept risk records the owner's choice and suppresses that
   finding for 90 days, then it is offered again. Dismiss suppresses it for good (a false
   positive). LOW/MEDIUM collect into one Monday card. This replaces the in-process 24-hour
   dedup (`lib/security-followup-dedup.js`, forgotten on restart) with the durable store.
6. **Dedup and batching.** Every card has a stable key (approval id, Gmail id, finding key
   = repo + file + severity + normalised issue words, notice text hash, draft id). The
   store `$WORK_DIR/owner-inbox.json` maps key -> card ts and state. A repeat of an open
   item EDITS its card ("seen 3 times, last <time>") instead of posting; a decided key is
   not re-posted (except Accept risk after 90 days). At most 10 new cards a day per
   source; the overflow is one "and N more" card. The HIGH digest stops posting to ops once
   its notices are cards.
7. **Modules (no duplication: the inbox is a store, a renderer and a router; every
   decision still runs through the handler that owns it today).**
   `lib/owner-inbox-store.js` (keys, states, suppression, temp-then-rename),
   `lib/owner-inbox-cards.js` (Block Kit per card kind, pure),
   `lib/owner-inbox.js` (post or edit a card, the daily DM; never throws),
   `lib/owner-inbox-review.js` (the reviewer turn), and routing in `lib/socket-routing.js`
   to the existing handlers (`approval-queue` approve/reject, `sqtools-alert-buttons`,
   `social-buttons`, `memory-buttons`). Cards go to `ALLOWED_USER_IDS`' owner; the ping's settings unset = no ping, reported once at boot.

**Phases (each its own branch, full suite 0 skipped, owner merges):**
1. Store, cards in the DM, the ping; approval-queue items and HIGH notices as cards.
2. Security findings: Fix / Accept risk / Dismiss, weekly LOW/MEDIUM card, Fix-ready re-check.
3. Move SqTools acks, task questions (#5), social drafts and memory suggestions into the inbox.
4. Reviewers (`reviewed_by:`), jester on proposals, code-bridge on findings.

**Owner decisions needed:** (a) ~~the ping path~~ **DECIDED 2026-12-09: a Slack DM from the bot** (owner's choice on the card), proved with `ASK: ping`, ntfy the fallback if it does not alert; (b) SqTools alerts MOVE to the inbox (proposed) or are mirrored;
(c) the reviewer pairings in 4; (d) Accept risk expiring after 90 days.

**Closes when** phases 1-4 are on main and the owner has acted on a card of each kind in
his bot DM on the box, and a ping reached his phone.

### 68. The bridge image serves node only, for an estate that is one-third python — and it is not a config edit
**Filed 2026-09-20,** by the dispatch sent to add python and pip to the image; it stopped
at the image boundary rather than inventing one. **P2 because nothing running is
degraded** — the refusal is correct, loud and pre-LLM — but one of the three repositories
in the estate cannot be dispatched to at all.

**NO LONGER BLOCKED — OWNER DECISION, as of the 2026-09-20 probe.** It carried that marker
on the strength of "the repository half is done": the toolchain list was stated in three
places and guarded by a test, and all that remained was an image shape and a rebuild,
neither reachable from a branch. **The probe moved repo-side work back into scope** — PEP
668 means `lib/dependency-install.js` must create a per-clone venv, and that is a commit.
The marker is removed rather than kept alongside a caveat, because this file's own rule is
that marking an item with an owner-side half *and* available repo-side work "would hide
real work behind an owner's name". The image half is still an owner action (#70, #26, #17)
and the DoD still cannot be met without it.

**The finding.** `lib/dependency-install.js` (merged 2026-09-20, `723dfed`) detects a
python repo from `requirements.txt`/`pyproject.toml`/`setup.py` and runs
`python3 -m pip`. The `jt-agent` image has `python3` and no `pip`. Operator-supplied, on
the NAS, 2026-09-20 — **not regenerable from a checkout**:

```bash
docker exec -i jt-agent sh -c 'python3 -m pip --version'
# -> /usr/bin/python3: No module named pip
```

`ABSENT_PATTERNS` in `lib/dependency-install.js` matches `No module named pip`
specifically, so the outcome is `INSTALLER_ABSENT` — a HARNESS failure that stops the
dispatch before the LLM writes anything — and not `INSTALL_FAILED`, which would have read
as "the repo's requirements are broken". **That behaviour is correct and is not the
defect.** The defect is that the image is incomplete for the estate it serves: two of the
estate's repositories are node (`REPOS`' default named both until 2026-10-02 and now names
only this one, since the bridge cannot clone SquareDashboardTool — #57), and the third,
`jtpets/dayz-discord-bot` (pytest, `setup.py`, no lockfile), is python.

**Why it is not a config edit.** Three facts from `docker-compose.example.yml` at
`5749d08`, all regenerable:

```bash
grep -n "image:\|user:\|command:\|build:" docker-compose.example.yml
git log --all --oneline --diff-filter=A --name-only | grep -i dockerfile   # prints nothing
```

- **There is no image build step at all.** `image: node:20` is a stock upstream tag, there
  is no `build:` key, and no `Dockerfile` has ever existed in this repository or its
  history. There is nowhere for a `RUN apt-get install` to go.
- **The only install step is the compose `command:`**, which runs at every container
  *start*: `sh -c "npm ci && npm install -g @anthropic-ai/claude-code && node bridge-agent.js"`.
- **It runs as `user: "1000:100"`, not root.** `npm install -g` works there only because
  `NPM_CONFIG_PREFIX` redirects npm's global prefix into the writable bind mount. `apt` has
  no equivalent, so appending `apt-get install python3-pip` would fail on permissions at
  every start, inside a `restart: unless-stopped` service — a restart loop with no shell.

**THE PROBE HAS BEEN RUN, AND IT SETTLES BOTH QUESTIONS AGAINST THE CURRENT APPROACH.**
**Operator-supplied, on the NAS, from the running `jt-agent` container, 2026-09-20 — not
regenerable from a checkout, and not verified here.** Four facts:

| Probe | Output |
|-------|--------|
| `python3 -m ensurepip --version` | `No module named ensurepip` |
| `cat /etc/os-release` | Debian GNU/Linux 12 (bookworm) |
| `python3 -V` | Python 3.11.2 |
| `ls /usr/lib/python3*/EXTERNALLY-MANAGED` | the file **EXISTS** |

Re-run them with the command in the section below; nothing in this repository can.

**What each one breaks.**

1. **`ensurepip` is absent, so pip cannot be bootstrapped from what is installed.** Debian
   splits `ensurepip` out of `python3` into `python3-venv`/`python3-pip`, and this image
   does not carry it. `apt-get install python3-pip` needs root; the compose `command:`
   runs as `user: "1000:100"` and there is no build step to run it in (#70). So the
   cheapest shape does not exist: there is nothing already on the box to bootstrap from.
2. **PEP 668 is in force.** `EXTERNALLY-MANAGED` is present on a bookworm `python3`, so a
   system-wide install refuses. `python3 -m pip install -r requirements.txt` — the **exact**
   command `detectEcosystem` emits (`lib/dependency-install.js`) — would fail **even with
   pip installed**. Adding pip to the image is therefore necessary and **not sufficient**.

**So the shape of this item has changed: python support is a CODE change as well as an
image change.** The per-clone virtualenv this item raised as a contingency under its PEP
668 question is no longer a contingency — it is the required shape.
`lib/dependency-install.js` must create a venv inside the scratch clone and install into
it, rather than emitting a system-wide `python3 -m pip install`.

**A consequence that follows from fact 1 and needs its own probe before a shape is
chosen — UNVERIFIED, stated as a derivation, not as a fact about the box.** `python3 -m
venv` uses `ensurepip` to place pip inside the new environment, so with `ensurepip` absent
`python3 -m venv <dir>` is expected to fail unless `--without-pip` is passed — which
produces an environment that cannot install anything. **If that holds, the venv does not
replace the image change; it stacks a code change on top of one.** The image would still
have to supply a pip source (`python3-venv`/`python3-pip`, or a vendored `virtualenv`/`uv`),
and only then can the venv step do its job. Confirm on the box before choosing:

```bash
docker exec -i jt-agent sh -c 'python3 -m venv /tmp/probe-venv && /tmp/probe-venv/bin/pip --version'
```

**Does `python3` being present mean pip can be added alone? No — ANSWERED 2026-09-20
by the probe above.** The *interpreter* does not need installing, so this is narrower than
"install python". It is nonetheless not a one-liner, and the two reasons this item said
must be checked on the box have now both been checked and both came back against the
cheap shapes. The command that produced them, kept so the finding is re-establishable:

```bash
# On the NAS. What the image actually is, and what the two blockers below actually do.
docker exec -i jt-agent sh -c 'cat /etc/os-release | head -2; python3 -V; \
  python3 -m ensurepip --version; ls /usr/lib/python3*/EXTERNALLY-MANAGED'
```

1. **ensurepip — ABSENT.** Debian splits `ensurepip` out of `python3`, and this image does
   not have it: `python3 -m ensurepip --version` -> `No module named ensurepip`. So pip
   cannot be bootstrapped from what is already installed. **The cheapest shape does not
   exist**, and shape (c) below is eliminated rather than merely weakest.
2. **PEP 668 — IN FORCE.** `/usr/lib/python3*/EXTERNALLY-MANAGED` exists on this
   Debian 12 (bookworm) / Python 3.11.2 image, so a system-wide `pip install` refuses.
   `python3 -m pip install -r requirements.txt` — the exact command `detectEcosystem`
   returns — would fail **even with pip installed**. The fix is a per-clone virtualenv,
   which makes this item **a code change in `lib/dependency-install.js` as well as an
   image change**. That is precisely why the probe ran before a shape was picked, and it
   is the reason this item is no longer purely an owner decision.

**The shapes, with their costs. None is chosen here — but the probe has cut the list from
four to two, and put a code change under both survivors.** (a) and (b) are the only shapes
left standing, and **neither is sufficient on its own**: PEP 668 means whichever one
supplies pip, `lib/dependency-install.js` still has to stop emitting a system-wide
`python3 -m pip install` and create a per-clone venv instead.

| Shape | What changes | What it costs |
|-------|--------------|---------------|
| (a) `Dockerfile` + `build:` | A new tracked `Dockerfile` (`FROM node:20`, a root `RUN` installing pip), a `build:` key in compose, `docker compose build` in the rebuild path. | A build artifact and a build step this deployment has never had; the image stops being a stock upstream tag, so it is now something to keep patched. Deploy becomes build-then-restart. |
| (b) A base image carrying both runtimes | One line: `image:` points at a tag that already has node and pip. | Pins node and python *together*, to someone else's pairing; upgrading either means re-choosing the image. Still an image change the operator must make. |
| (c) Unprivileged pip bootstrap in the `command:` | No root, no Dockerfile — a `get-pip.py` or `ensurepip` step writing into the bind mount. | **ELIMINATED by the 2026-09-20 probe, on both halves.** `ensurepip` is absent, so there is nothing on the box to bootstrap *from* — it would have to be `get-pip.py`, downloaded at every container start, making the bridge's own startup depend on a third-party download. And PEP 668 is in force, so the pip it produced would refuse the install anyway. |
| (d) Run the container as root | Makes `apt-get` work in the `command:`. | **Rejected.** It widens exactly the blast radius #27 records, to buy a package install. |

**The constraint that outlives whichever shape is chosen — and the reason this item exists
rather than a quick fix.** A toolchain baked into this image is a version resolution the
target repository does not control. `jtpets/dayz-discord-bot`'s working test setup is
`pytest-asyncio` **0.21.2**; its `setup.py` declares the dependency unpinned, and 1.4.0
produces errors (operator-supplied 2026-09-20 — unverified and *unverifiable* from here,
because the bridge has no access to that repository, #57). An image resolving a different
version installs cleanly, runs the suite, and reports a green that does not hold where the
code actually runs. That is the same class as a Postgres-major mismatch, and it is worse
than the current refusal: a loud `INSTALLER_ABSENT` costs a dispatch, a wrong green costs
a merge. **So the supported toolchains are a STATED LIST, and anything not on it refuses
loudly** — which is what `lib/dependency-install.js` already does. The list is in
`CLAUDE.md` → Scratch Clone Lifecycle → "Supported toolchains",
`docs/CONFIG-SURFACE-AND-REBUILD.md` → Step 9, and the header of
`docker-compose.example.yml`; `tests/toolchain-support.test.js` fails when the code learns
an ecosystem the list does not declare.

**Definition of done.**
1. ~~The probe is run on the NAS and its output recorded here.~~ **DONE 2026-09-20** —
   operator-supplied, recorded above. It decided both questions: shape (c) is out, and
   `lib/dependency-install.js` does need a virtualenv step.
2. **`lib/dependency-install.js` installs a python clone's dependencies into a per-clone
   venv** rather than system-wide, with the venv's own failure modes mapped onto the
   existing three outcomes (a venv that cannot be created is `INSTALLER_ABSENT`, not
   `INSTALL_FAILED`). **This half is repo-side work, reachable from a branch** — it is
   testable through the injected runner `tests/dependency-install.test.js` already uses —
   though it cannot be proved end to end until the image carries pip.
3. A shape ((a) or (b)) is chosen and the image carries pip.
4. The python row in all three statements of the list moves to SUPPORTED **with its pin
   named** — which version of pip, and what stops it drifting from what
   `dayz-discord-bot` runs on.
5. **The closing evidence is a dispatch, not a checkout.** A TASK: against a python repo
   installs its dependencies and Phase 3 reports a real assertion count, the same bar #61
   was closed against (#61 is closed and purged — `723dfed`, `git log -S'### 61. ' -- WORK-TODO.md`). That needs the repo reachable (#57) as well as the image rebuilt.

**Phase 3 runs the python suite — DONE 2026-11-12 (B29).** Phase 3 used to run only the npm
test script, so a python clone with a working venv scored `runner_absent` every time, and
`lib/test-verdict.js` could not read a pytest summary at all. Now `lib/python-test-command.js`
gives Phase 3 `.venv/bin/python -m pytest -p no:cacheprovider` with
`PYTHONDONTWRITEBYTECODE=1` for a python clone (no cache or bytecode left to make a delivered
clone look undelivered), and the classifier reads pytest's summary under the same rules: a
pass needs exit 0 and a positive count, only skips or only xfails or nothing collected is
not a pass, an error counts as failed, and `No module named pytest` is `runner_absent`.
Node repos are unchanged. Proved with a real venv and real pytest installed by the real
install step (`tests/python-phase3.test.js`). pytest is installed only when the repo
declares it. **DoD items 3 to 5 above are untouched by this:** the pins are still unnamed
and no python repo has been dispatched to (#57).

**Related:** **#70 — the architectural finding this is one symptom of: there is no build
step at all, which is why there is nowhere for a root `RUN` to go. #70 ranks above this
item.** #61 (the install step this depends on; closed and purged by `723dfed`), #57 (the
bridge cannot reach `dayz-discord-bot` at all — a prerequisite for the DoD above), #27
(why shape (d) is rejected), #26 and #17 (why an image change is an owner action: the live
compose is off-repo and nothing here deploys).

### 4b. Config surface is undocumented and cross-stack infra is unowned — INVENTORY FILED 2026-09-14
**Filed 2026-09-14** (derived: `git log -S'### 4b. ' --reverse -- WORK-TODO.md`). The date
was previously only in the heading, where the file's own undated-item check does not see it.
**Source:** Pi→NAS migration; config-surface inventory task.
**Evidence:** [`docs/CONFIG-SURFACE-AND-REBUILD.md`](docs/CONFIG-SURFACE-AND-REBUILD.md) —
full env-var inventory (56 code-read keys + 1 dynamic pattern vs 33 in `.env.example` vs
31 in the live `/bridge/.env`), classification, defaults comparison, a rebuild draft, and
the list of what remains unreachable. Regenerate the figure with the grep in Step 2.
**Findings needing a decision (John):**
- **25 keys the code reads that `.env.example` never documents** (List A), several of
  them credentials. A rebuilder working from the example alone misses them. → update
  `.env.example`.
- **`MAX_TURNS` names two different quantities** — a *default* (50, `config.js:34` /
  `llm-runner.js:172`) and a *ceiling* (100, `task-parser.js:56`). Confirmed. Not a value
  conflict, but a name footgun → rename the parser constant to `TURNS_CEILING`.
  **Superseded 2026-09-14 by item #20:** it is four quantities, not two, and the
  `MAX_TURNS` env var turns out to be unreachable on every non-test path. Act on #20.
- **Live `/bridge/.env` carries 7 keys no bridge code reads** (`PM2_PROCESS_NAME` +
  six `*_CHANNEL_ID`), documented by no repo file. `PM2_PROCESS_NAME` contradicts the
  code's "PM2 is gone" invariant.
- **CLAUDE.md is stale:** the live compose already runs `npm ci` (the doc's "ACTION
  REQUIRED" is done); `auto-update.js` is not started by the `jt-agent` service (self-update
  wiring undetermined); compose `TZ` is `America/New_York`, docs say `America/Toronto`.
  **Escalated 2026-09-14 to P1 #17:** the self-update wiring is no longer "undetermined" —
  nothing starts it, and merged code demonstrably did not reach the running process.
- **Cross-stack infra (3 compose files, host crontab, Tailscale, 3 deploy keys) is owned
  by no app repo.** Proposal: a dedicated infra repo owns the runbook; an encrypted
  off-box secrets store (`sops`/`age` or a hosted manager) holds credentials. **Decisions
  deferred to John — not executed by this task.**
**Effort:** Low for the doc fixes; Medium for standing up the infra repo + secrets store.
**Risk:** None to the running process (documentation + read-only inventory only).
**B4, 2026-10-04 — the repository halves are done; what is left is the owner's.**
- *The 25 keys:* done. Every `process.env` read in production code (59 at B4) has a line in
  `.env.example` and a row in `CLAUDE.md`, and `tests/env-documented.test.js` fails when
  one does not. (The B4 set of 25 was not the filed set of 25; the guard makes the figure moot.)
- *`MAX_TURNS`:* closed as #20. The env var is no longer read, so a `MAX_TURNS=200` line in
  the live `.env` is ignored and can be deleted.
- *"CLAUDE.md is stale":* superseded. `CLAUDE.md` now records `npm ci`, the compose `TZ`
  and that nothing starts `auto-update.js` (#17).
- **Left, owner decisions:** (1) delete the unread keys from the live `/bridge/.env`
  (`PM2_PROCESS_NAME`, the six `*_CHANNEL_ID` keys no code reads, and now `MAX_TURNS`);
  (2) whether a dedicated infra repo owns the cross-stack runbook, and which off-box secrets
  store holds credentials. Neither is a change this repository can make.
**Priority:** P2 | **Effort:** Low (docs) / Medium (infra repo) | **Status:** open


**B6, 2026-10-04 — the repository half is done; the rebuild is the owner's.** A tracked
`Dockerfile` exists: `FROM node:20.20.2-bookworm`, `@anthropic-ai/claude-code@2.1.289`,
`python3-venv`, nothing copied in, and `.dockerignore` excludes the whole context so `.env`
and `.deploy_key` never reach a build. The `build:` key is in `docker-compose.example.yml` as
PROPOSED block (2), with the PATH/`NPM_CONFIG_PREFIX` change that must go with it, and
`docs/CONFIG-SURFACE-AND-REBUILD.md` Step 12.1 puts the build in the rebuild path.
**Unverified:** the build was not run (no container daemon where it was written), and the
base tag was not checked against the registry. **New finding: Node 20 is end of life
(April 2026)**; the pin is its last release, and moving to 22 is a separate decision.
**Remaining (owner):** apply block (2) on the NAS, `docker compose build bridge`, restart,
confirm `docker exec jt-agent claude --version` prints the pin.
**Status:** REPO DONE — owner action.

**B6, 2026-10-04 — DoD item 2 is done.** A python clone installs into `.venv/` inside the
clone (`lib/python-venv.js`): `python3 -m venv .venv`, then `.venv/bin/python -m pip install`.
`/.venv/` goes in the clone's `.git/info/exclude` first, or `detectUndeliveredWork` would
preserve every python clone as uncommitted work. A venv that cannot be created (the live
image has no `ensurepip`) is `INSTALLER_ABSENT`; a pip failure inside a created venv is
still `INSTALL_FAILED`. Guard `tests/python-venv.test.js`, including a real venv install.
The tracked `Dockerfile` (#70) adds `python3-venv`, which is DoD item 3's shape (a) —
**adopted 2026-11-09** (owner paste: `docker run --rm jt-agent:local sh -c 'python3 -m venv /tmp/v'`
→ exit 0; the live container runs `jt-agent:local`). **Two things this does not do, stated:** Phase 3 runs only `npm test`, so a python
repo's tests are never run by the bridge; and the repo is unreachable anyway (#57).
**Remaining:** items 4-5 (name the pins, a real python dispatch).
---

### 10. Split the god-files that break the repo's own 300-line rule
**Filed 2026-09-13** (derived: `20dc049`).
**Problem:** The repo enforces a 300-line-per-file rule (`lib/validate.js`, `MAX_LINES = 300`)
and **53** `.js` files exceed it (2026-11-12, after B28: 9 source modules, 44 test suites; it was 57 after B27; regenerate with the command below). Until 2026-09-15 the gate was **unconditionally red**, so a
new violation could not be told apart from the standing ones without diffing path lists by
hand — that happened twice in the week of 2026-09-08. The exceptions had never been examined.

**The gate is declaration-driven as of 2026-09-15.** `lib/file-size-gate.js` +
`lib/validate-exceptions.json` hold one recorded justification per over-limit file, guarded by
`tests/file-size-gate.test.js`; an undeclared violation fails, and a declared entry whose file
is gone or is back under the limit also fails, so the list cannot rot. This record was
committed before any file was touched, on purpose: it is what that list was built from and what
a later run resumes from instead of re-deriving.

**CORRECTION 2026-09-16 — the regeneration command in this item was a FALSE NEGATIVE, and
every figure below was stale because of it.** `npm run validate 2>&1 | grep -cE '^  - '`
printed **0**, which reads as "no violations". It is not: the declaration-driven gate only
prints a `  - ` list when it FAILS, and since 2026-09-15 it passes, so the command returns 0
whether the true number is 0 or 69. A figure whose command silently returns the wrong answer
is worse than a figure with no command — this file's own rule ("every figure carries the
command that regenerates it") was satisfied in form and broken in fact for a day. Ask the
gate for the measurement instead of parsing its failure output:

```bash
# over-limit files, and the tests/source split — THE working command
node -e "const g=require('./lib/file-size-gate');const m=g.measure().filter(f=>f.lines>300);
  console.log(m.length+' over limit | '+m.filter(f=>f.path.startsWith('tests/')).length+' test suites | '
    +m.filter(f=>!f.path.startsWith('tests/')).length+' source modules');"
# the list itself
node -e "const g=require('./lib/file-size-gate');g.measure().filter(f=>f.lines>300)
  .sort((a,b)=>b.lines-a.lines).forEach(f=>console.log(f.lines, f.path));"
# the gate's own verdict (green = every one of them is declared)
npm run validate 2>&1 | grep 'declared exceptions'
# lines vs. non-comment non-blank code, per over-limit file
node -e "
const fs=require('fs'),path=require('path');
const walk=(d,a=[])=>{for(const e of fs.readdirSync(d,{withFileTypes:true})){
  if(e.name==='node_modules'||e.name.startsWith('.'))continue;const f=path.join(d,e.name);
  e.isDirectory()?walk(f,a):e.name.endsWith('.js')&&a.push(f);}return a;};
for(const f of walk(process.cwd())){const L=fs.readFileSync(f,'utf8').split('\n');
  if(L.length<=300)continue;let c=0,b=0,blk=false;
  for(const l of L){const t=l.trim();if(!t){b++;continue;}
    if(blk){c++;if(t.includes('*/'))blk=false;continue;}
    if(t.startsWith('/*')){c++;if(!t.includes('*/'))blk=true;continue;}
    if(t.startsWith('//'))c++;}
  console.log(path.relative(process.cwd(),f),L.length,'comment='+c,'code='+(L.length-c-b));}"
```
The rule counts `split('\n').length`, which reads one higher than `wc -l` on a
newline-terminated file — that is why these numbers and `wc -l` disagree by one.

**Refreshed 2026-10-04 on the B4 branch (base `7bb315f`), from the working command above: 71 over the limit — 41 test suites, 30 source modules — every one declared, so the gate is green.** The tables below are regenerated from that measurement; earlier figures (58 → 72) and the per-revision history are in git. Since the last table: `lib/agent-scheduler.js` and `lib/owner-tasks.js` were split and are back under the limit (the owner-tasks split moved the **store** out to `lib/owner-tasks-store.js`; the old row named a `lib/owner-tasks-view.js` that never existed), `tests/test-gate-honesty.test.js` came back under in B2, and `lib/update-drain.js`, `lib/bridge-state.js` and `lib/command-router.js` went over and carry entries in `lib/validate-exceptions.json` that had no row here.

**The largest file was `bridge-agent.js` at 2735 lines** (285 since 2026-12-06, see the dated
note at the end of this item). Its seams are declared in
[`docs/WIRING-AND-SEAMS.md`](docs/WIRING-AND-SEAMS.md) §6 (all landed by 2026-12-06).
It is **excluded from splitting during size-limit work**: cutting the monolith inside a
gate-cleanup produces a diff nobody can review.

**Third category is empty.** Every over-limit file is a source module or a test suite. Whether
the rule was meant to cover tests is a question about the rule, filed as **#44**, not a
property of any individual file.

**The measurement that reframes 18 of the 30 source modules.** The rule counts raw lines, and
this repository's own contract *requires* per-change prose (`LOGIC CHANGE` comments, module
headers that state why a guard exists). These are over 300 **lines** while under 300 lines of
**code** (comment/code): `lib/task-parser.js` (301/263), `lib/integrations/email-categorizer.js` (180/270), `lib/code-review-pipeline.js` (133/293), `lib/agent-context.js` (118/297), `lib/bulletin-board.js` (151/258), `lib/integrations/email-sanitizer.js` (130/282), `lib/slack-client.js` (131/250), `security-review.js` (92/268), `lib/notify-owner.js` (180/173), `morning-digest.js` (85/270), `memory/memory-manager.js` (93/255), `lib/email-rate-limiter.js` (111/231), `lib/integrations/holidays.js` (103/229), `lib/bridge-state.js` (158/185), `lib/update-drain.js` (161/181), `lib/command-router.js` (170/180), `lib/integrations/google-calendar.js` (99/225), `lib/clone-lifecycle.js` (170/158). `lib/task-queue.js` is **no longer** in this
list (357 code lines), which falsified its old justification; its row is corrected below.
Splitting a file that is mostly prose moves prose between files and changes no
responsibility. This is the second axis of **#44**.

---

#### The record — every over-limit file, with category, disposition and reason

Category: **src** = source module, **test** = test suite. Disposition: **split (deferred)** — a
real seam or concern boundary exists and is named, work tracked here — or **justify** — the
file should not be split and the reason is stated. `code` is non-comment, non-blank lines.
Done splits leave the table: `lib/agent-scheduler.js` (catalogue moved to
`lib/agent-task-catalogue.js`), `lib/owner-tasks.js` (store moved to
`lib/owner-tasks-store.js`), and in B10 (2026-10-05) `lib/integrations/gmail.js` (598 -> 299:
auth to `gmail-auth.js`, MIME decoding and sanitisation to `gmail-message.js`) and
`lib/watercooler.js` (754 -> 273: `watercooler-catalogue.js`, `watercooler-context.js`,
`watercooler-prompt.js`), `lib/memory-tiers.js` (570 -> 17: `memory-tiers-store.js`, `memory-tiers-entries.js`,
`memory-tiers-maintenance.js`) and `lib/approval-queue.js` (598 -> 56: `approval-queue-store.js`,
`approval-queue-decisions.js`, `approval-queue-view.js`); in B11 (2026-10-05) `lib/staff-tasks.js` (741 -> 83:
`staff-tasks-store.js`, `staff-tasks-time.js`, `staff-tasks-slack.js`, `staff-tasks-commands.js`),
`lib/security-followup.js` (547 -> 285: `security-findings.js`, `security-followup-dedup.js`) and
`memory/memory-manager.js` (400 -> 137: `memory-store.js`, `memory-context.js`); in B12 (2026-10-05), Wave 1 of the plan below:
`lib/agent-context.js` (472 -> 143: `agent-context-sources.js`, `agent-context-ops.js`, `agent-context-voices.js`),
`bots/storefront.js` (519 -> 288: `storefront-session.js`, `storefront-records.js`, `storefront-prompt.js`) and
`lib/bridge-state.js` (374 -> 100: `bridge-state-poll.js`, `bridge-state-workspace.js`); in B13 (2026-10-05), Wave 2:
`lib/command-router.js` (420 -> 298: the four report handlers and the help renderer to `command-renderers.js`) and
`morning-digest.js` (406 -> 120: `lib/digest-sections.js`, `lib/integrations/weather.js`; it has no exports, so it is
pinned by `tests/digest-sections.test.js`, not by the facade check); in B14 (2026-10-05), Wave 3: `security-review.js` (422 -> 286:
the clone and git reads to `lib/security-review-git.js`) and `lib/integrations/google-calendar.js` (367 -> 252, not split:
three copies collapsed into one); in B15 (2026-10-05), Wave 4: `lib/llm-runner.js` (1183 -> 93: `llm-errors.js`,
`llm-defaults.js`, `llm-dispatch.js`, `llm-adapter-claude.js`, `llm-adapter-gemini.js`, `llm-adapter-ollama.js`,
`llm-fallback.js`) and `lib/integrations/holidays.js` (387 -> 61: `holidays-public.js`, `pet-awareness.js`,
`local-date.js`); in B27 (2026-11-11), Wave 4's `auto-update.js` (1073 -> 294: `lib/update-config.js`,
`update-git.js`, `update-state.js`, `update-deferral.js`, `update-apply.js`, `update-daemon.js`; its
340-line `checkForUpdates` is now 120, the deferral bookkeeping and the apply half moved unchanged into
`holdUpdate` and `applyUpdate`); in B28 (2026-11-12), the last of Wave 4's guard-redesign cut and Wave 5:
`lib/task-queue.js` (790 -> 586, still declared: `task-queue-status.js`, `task-queue-delivery.js`, `task-queue-view.js`;
see its row), `lib/integrations/email-categorizer.js` (498 -> 225: `email-categorizer-rules.js`,
`email-categorizer-push.js`), `lib/integrations/email-sanitizer.js` (470 -> 58: `email-injection-patterns.js`,
`email-content-sanitize.js`, `email-prompt-wrap.js`), `lib/bulletin-board.js` (470 -> 76: `bulletin-board-store.js`,
`bulletin-board-format.js`) and `lib/clone-lifecycle.js` (347 -> 165: `clone-target.js`, `clone-delivery.js`). Each split file stays as a facade re-exporting every name it had;
`tests/module-splits.test.js` fails if a facade drops a name or holds a copy instead of the moved function.

**Source modules (9)** (2026-11-12, after B28; the four rows B28 split are gone and four rows carry its verdict)

| lines | code | file | disposition | reason |
|------:|-----:|------|-------------|--------|
| 2735 | 1571 | `bridge-agent.js` | split (deferred) | The monolith. Seams C (`lib/ask-commands.js`), D (rate-limit state), E (poll loop) are declared in WIRING-AND-SEAMS §6. Deferred **by this task's own terms**: not cut during a size-limit exercise. |
| 586 | 269 | `lib/task-queue.js` | justify (split done, B28) | **Split 2026-11-12 (B28) and kept over the limit on purpose.** Everything that is not a writer moved out: `STATUS` to `task-queue-status.js`, the verdict helpers to `task-queue-delivery.js`, the seven readers to `task-queue-view.js` (installed on the prototype). What stays is one job, the writers of the queue state machine, so every terminal status write sits beside its `normalizeDelivery()` call. `getQueueStatus` stayed too (it needs the module's singleton, and moving it would make the view require the facade back). The two source-reading guards now enumerate every file the class is built from (`tests/helpers/task-queue-sources.js`), each with a negative control. |
| 614 | 263 | `lib/task-parser.js` | **done (B37, 2026-11-25)** | Split; see the Wave 4 table and the B37 paragraph below. |
| 579 | 398 | `lib/task-decomposer.js` | **done (B37, 2026-11-25)** | Split; see the Wave 4 table and the B37 paragraph below. |
| 476 | 293 | `lib/code-review-pipeline.js` | **done (B37, 2026-11-25)** | Split; see the Wave 4 table and the B37 paragraph below. |
| 427 | 250 | `lib/slack-client.js` | justify (B28 verdict: one job) | Channel management through one client: every function is a method of the object `createSlackClient` returns, plus the channel-map cache it reads. A cut would split one object's methods across files. **Finding (B28, not fixed):** `inviteBotToChannel` calls `auth.test` and never uses the result, one wasted Slack call per invite. |
| 406 | 173 | `lib/notify-owner.js` | justify | More comment (176) than code (192). It was the **canonical destination** named by CANONICAL-HELPERS §1/§2. **2026-10-04:** #30 put the canonical post in `lib/slack-web.js` instead (it must be reachable by scripts that never call `notifyOwner.init`), and `notifyChannel` now delegates to it. |
| 397 | 231 | `lib/email-rate-limiter.js` | justify (B28 verdict: one job) | One sliding-window limiter with cooldown over one shared state, applied to three buckets. **Finding (B28, not fixed):** the three `canProcess…`/`record…` pairs are near-copies; a bucket-parameterised pair would shorten the file without splitting it. |
| 373 | 181 | `lib/update-drain.js` | justify (B28 verdict: one job) | 62% comment over one small marker codec that mirrors `lib/task-lock.js`; the comments are the drain-one reasoning (no ceiling, heartbeat not deadline). Full reason in `lib/validate-exceptions.json`. |

**Test suites (41)**

All 41 carry the same disposition — **justify, provisional** — for the same reason: a test
suite's length is its **assertion count**, not its responsibility count, and whether the
300-line rule was ever meant to reach `tests/` is filed undecided as **#44**. Each entry's
recorded reason names the subject it covers, so the exception is per-file rather than a
blanket rule. One has a boundary worth naming now:

| lines | file | note |
|------:|------|------|
| 1864 | `tests/llm-runner.test.js` | Largest suite in the repo. Its module split in B15 (2026-10-05) into one module per adapter plus the chain, and the suite passed unchanged through the facade, so it no longer has to move with the module. One suite per new module is the natural cut if #44 keeps `tests/` in scope. |

The remaining 40, each justified as the suite for the subject named:
`tests/task-parser.test.js` (860), `tests/task-queue.test.js` (704), `tests/retry-logic.test.js` (685), `tests/security-followup.test.js` (643), `tests/approval-queue.test.js` (638), `tests/integration.test.js` (638), `tests/auto-update-restart.test.js` (613), `tests/task-decomposer.test.js` (610), `tests/email-categorizer.test.js` (603), `tests/slack-client.test.js` (598), `tests/notify-owner.test.js` (596), `tests/email-sanitizer.test.js` (582), `tests/memory-tiers.test.js` (579), `tests/slack-socket.test.js` (565), `tests/holidays.test.js` (564), `tests/watercooler.test.js` (549), `tests/auto-update-defer.test.js` (544), `tests/config.test.js` (539), `tests/gmail.test.js` (512), `tests/agent-registry.test.js` (504), `tests/smoke.test.js` (498), `tests/storefront.test.js` (479), `tests/bulletin-board.test.js` (453), `tests/owner-tasks.test.js` (451), `tests/bug-fixes.test.js` (448), `tests/email-rate-limiter.test.js` (445), `tests/agent-context.test.js` (439), `tests/clone-lifecycle.test.js` (429), `tests/agent-scheduler.test.js` (408), `tests/code-review-pipeline.test.js` (400), `tests/update-drain.test.js` (393), `tests/task-delivery-signal.test.js` (389), `tests/staff-tasks.test.js` (363), `tests/agent-activation.test.js` (361), `tests/multi-channel-routing.test.js` (359), `tests/dispatch-modal.test.js` (339), `tests/message-detection.test.js` (319), `tests/task-agent-identity.test.js` (308), `tests/undelivered-work.test.js` (304), `tests/dispatch-message.test.js` (301).

#### The wave plan — every remaining source module, grouped so a wave runs as one batch

**Written 2026-10-05 (B12), from the measurement above at `5cd6fb9`.** It gives each remaining
over-limit source module its seams, its target files, what the front file (facade) keeps, who
depends on it, and the risk. The files are then grouped into waves. The line ranges come from a
top-level parse of each file. Regenerate them with the `node -e` list command above and
`grep -n '^function\|^async function\|^class' <file>`.

**Why the waves are one branch each, and not parallel branches.** Every split edits the same
five bookkeeping files: `lib/validate-exceptions.json`, `tests/module-splits.test.js` (SPLITS),
`tests/smoke.test.js`, the CLAUDE.md tree and this item. Two branches that each split a
different file would still conflict in all five. So:
- Inside a wave, the source files are separate and each facade keeps its consumers unchanged, so
  each file can be cut by its own worker at the same time.
- The bookkeeping is applied once, at the end, on one branch.
- The waves themselves run one after another.

**What makes a file harder.** A file is harder when a guard reads its source text, because that
guard has to follow the moved code in the same change, together with its negative control. The
"guards" column below names each case. A file no guard reads only needs the facade identity
check (`tests/module-splits.test.js`) and the suites that call it.

**Wave 1 — clean seams, no source-reading guard, no owner decision (DONE in B12, 2026-10-05; kept here as the worked example)**

| file | lines | targets (seam) | facade keeps | dependents | guards | risk |
|------|------:|----------------|--------------|------------|--------|------|
| `lib/agent-context.js` | 472 | `agent-context-sources.js` (the three degraded-mode requires, `ANTI_HALLUCINATION_RULE`, `formatEventsForPrompt`); `agent-context-ops.js` (secretary, security and code-agent builders); `agent-context-voices.js` (jester, story-bot and generic builders) | `buildAgentDataContext`, `buildEnrichedPrompt`, all 10 exports | `bridge-agent.js`, `lib/weekly-critique.js` | none (timezone guard scans every file anyway) | Low. The degraded-mode fallback must stay in one place, and the suite's `jest.mock` calls are registry-wide, so they reach the new files. |
| `bots/storefront.js` | 519 | `storefront-session.js` (session map, the unref'd cleanup timer, `getOrCreateSession`, `sanitizeInput`); `storefront-records.js` (Slack logging, the delivery-quotes file); `storefront-prompt.js` (catalog init, `STOREFRONT_AGENT_CONFIG`, `buildPrompt`) | Express app, routes, `listen`, the dotenv-first line, all 13 exports | none in production (an entry point) | smoke checks dotenv first | Low-medium. It is the public HTTP entry point. `sessions` must stay the same Map, and the routes' read of `catalogInitialized` goes through an accessor. |
| `lib/bridge-state.js` | 374 | `bridge-state-poll.js` (poll cursors, dedup, legacy migration); `bridge-state-workspace.js` (channel map, activation, the shared JSON codec) | `init()`, which forwards the path overrides to both parts and returns the facade; all 20 exports | 6 production modules plus `tests/helpers/workspace-fixture.js` | none | Low. `init` is the only shared entry. |

**Wave 2 — one guard to extend, or a test to write first (DONE in B13, 2026-10-05)**

As planned, with three differences. `renderHelp` moved to the renderers as well, because the router was still 314 lines without it; `handleHelp` stays in the router and passes it the table. `morning-digest.js` did **not** get a `require.main` guard: the characterisation test targets `lib/digest-sections.js` directly, so the entry script's behaviour is untouched (it still exits 1 with no token and runs `main()` when executed). And the test was run against the pre-split `buildDigest` (a scratch copy with `main()` removed) and passed before the cut, so it pins the old text, not the new. The router guard's second-file read is proven by `tests/command-renderers.test.js`, which carries the negative controls; `tests/command-router.test.js` had two lines of headroom under the limit and took only the read.

| file | lines | targets (seam) | facade keeps | guards | risk |
|------|------:|----------------|--------------|--------|------|
| `lib/command-router.js` | 420 | `command-renderers.js` (`handleStatus`, `handleAgents`, `handleHolidays`, `handleChannels`) | the `COMMANDS` table, `handleHelp` (it renders the table), `handleScheduledTask`, parse, run, list | `tests/command-router.test.js` enumerates `async function handle*` in the router's own source, so it must enumerate router plus renderers. `tests/weekly-critique-gating.test.js` requires that only the router and the catalogue name the task, so `handleScheduledTask` stays. | Medium, because of the guard change. Needs a negative control: a renderer the table cannot reach must still fail. |
| `morning-digest.js` | 406 | `lib/integrations/weather.js` (`WEATHER_API_URL`, `decodeWeatherCode`, `fetchWeather`, which also unblocks a `weather` verb); `lib/digest-sections.js` (event formatting, `loadJsonFile`, `isWithinLast24Hours`, and the sections of the 158-line `buildDigest`) | `main()`, the dotenv-first line | none. It has **no exports and no tests**, and it calls `main()` when required. | Medium. Cutting `buildDigest` into sections is a refactor, not a move. First guard `main()` with `require.main === module`, then write a characterisation test of the digest text, then cut. |

**Wave 3 — de-duplication; behaviour-touching, so review each one (DONE in B14, 2026-10-05)**

Two differences from the plan. **`security-review.js` was a move, not a de-duplication.** The plan said to use `lib/clone-lifecycle.js`; its `cloneRepo` is the wrong tool here: it clones `--depth 1` and configures the deploy key for pushing, while the review needs `--depth 100` of history to read the last 24 hours and never pushes. So the five git helpers moved unchanged to `lib/security-review-git.js`, which already used `spawn` with argv arrays and validated the repo first, and gained their first tests (`tests/security-review-git.test.js`, real temporary repositories). **`google-calendar.js` changed one behaviour on purpose:** its OAuth path read only `GOOGLE_CALENDAR_REFRESH_TOKEN`, while CLAUDE.md, `.env.example` and Gmail treat `GOOGLE_REFRESH_TOKEN` as the primary name. It now reads through `lib/config.js` `getGoogleRefreshToken`, so a `.env` holding only `GOOGLE_REFRESH_TOKEN` gets a calendar where it got none. The collapse itself is behaviour-preserving: `tests/google-calendar.test.js` passed 18 of 18 against the three-copy code before the cut, and its 19th test (the token name) fails against it. The day range's dependence on the process timezone is kept and filed as **#76**.

| file | lines | change | risk |
|------|------:|--------|------|
| `security-review.js` | 422 | Replace the private `cloneRepo`/`execCommand` with `lib/clone-lifecycle.js` and an argv-array helper (CANONICAL-HELPERS §1/§2, the #30 class). That is a size fix, not a split. | Medium. A cron script that the suite only smoke-loads. |
| `lib/integrations/google-calendar.js` | 367 | Collapse the three range builders and six fetchers into one range-parameterised pair, keeping the nine exported names as thin wrappers. The file gets shorter; it is not split. | Low-medium. Covered by `tests/agent-context.test.js` and `tests/integration.test.js` through the mocked client only. |

**Wave 4 — each waits on an owner decision or a guard redesign; do them one at a time (two DONE in B15, 2026-10-05)**

`lib/llm-runner.js` went ahead on the owner's "continue splitting" (2026-10-05). It differs from
the plan in two ways. **`runLLM` moved too**, to `lib/llm-dispatch.js`: `runWithFallback` calls it,
and a fallback module that required the facade back would be a cycle. And the configuration
became its own module, `lib/llm-defaults.js`, because every adapter reads it. Every export of
the facade is the same object as in its part (`tests/module-splits.test.js`), the function
sources are byte-identical to the original, and `tests/integration.test.js` now reads
`lib/llm-fallback.js` for the `runWithFallback` wiring and asserts the facade exports that same
function. Who is on the fallback chain (WIRING-AND-SEAMS §4) is unchanged. **The suite did not
move with it**: `tests/llm-runner.test.js` (1864) tests the module through the facade and passes
unchanged, so cutting it is Wave T's question, which waited on #44 (#44 closed; the suite was split 2026-11-07, one per module). `lib/integrations/holidays.js`
differs in one way: **`parseDate`/`formatDate` did not go to `lib/time-format.js`.** They read
and write the process-local date, and every helper there names its zone, so moving them means
choosing a zone, which is a behaviour change. They moved unchanged to `local-date.js`, and #76
now covers them too.

| file | lines | targets (seam) | what it waits on |
|------|------:|----------------|------------------|
| `lib/task-parser.js` | 620 | **DONE in B37, 2026-11-25.** Five parts: `task-message.js` (`parseTask` as a hub, `findUnclaimedLines`, `FIELD_LABELS`), `task-fields.js` (one rule per field), `task-turns.js`, `message-kind.js`, and `ask-commands.js` (the recognisers; their handlers had already moved to `lib/conversation-builtins.js` in B35). The docstring guard in `tests/task-parser.test.js` now reads `lib/task-message.js`. | — |
| `auto-update.js` | 995 | **DONE in B27, 2026-11-11.** #17 made the cycle live (in-process, `lib/self-deploy.js`), which was the wait. As planned plus three: `lib/update-config.js` (the env-derived paths every part reads, so no part requires the facade back), `lib/update-apply.js` (`applyUpdate`, `abortUpdate`, `revertTo`, `flushAndExit`) and `lib/update-daemon.js` (`main`, `validateConfig`, `logStartupConfig`). The facade keeps `checkForUpdates`, `DEFAULT_DEPS` and `gatedDeps`. The suites that inject a dependency bag (defer, restart, gate, self-deploy) passed unchanged; the one source match on `LOCAL_REPO_DIR`'s default became a behavioural check. The split found a defect, fixed in the same batch: #17's `gatedCommit` was never read back. | — |
| `lib/task-decomposer.js` | 579 | **Split in B37, 2026-11-25** (the round-3 plan asked for it): `decomposeTask` stays as the hub over `task-complexity.js`, `subtask-routing.js`, `subtask-graph.js`, `subtask-format.js` and `decomposition-prompt.js`. The split found a defect, fixed with a regression test: a subtask's `dependsOn` never matched a subtask id, so a dependent subtask stayed blocked forever. | Still the owner's delete-or-wire decision; it still has zero production callers. |
| `lib/task-queue.js` | 790 | **DONE in B28, 2026-11-12** (see its row in the table above). As planned: `task-queue-delivery.js` (`normalizeDelivery`, `deliveryRecorded`); the readers (`getRecentCompleted`, `getStatus`, the module-level `getQueueStatus`) go to `task-queue-view.js` as a prototype mixin. All terminal writers stay in `task-queue.js`. | A guard redesign. `tests/task-queue-delivery-invariant.test.js` and `tests/task-queue-lifecycle.test.js` walk this file's source. Splitting a class this way is the least mechanical cut on the list. |
| `bridge-agent.js` | 2868 | Seams C, D and E (WIRING-AND-SEAMS §6) | Its own exclusion. Seam C pairs with `lib/task-parser.js` above. |

**Wave 5 — the files under 300 lines of code; judged one function per file (#44, decided 2026-10-10)**

**B28 verdicts (2026-11-12), each file read in full.** Split, because each did more than one
job: `lib/integrations/email-categorizer.js` (the rules / the bulletin side effect / the walk),
`lib/integrations/email-sanitizer.js` (what an injection is / how a field is made safe / how
it is placed in a prompt), `lib/bulletin-board.js` (the store / rendering; `isBulletinQuery`
stays in the facade) and `lib/clone-lifecycle.js` (making a clone / judging delivery; the
shared path check is its own file). Kept whole, one job each, reason in
`lib/validate-exceptions.json`: `lib/slack-client.js`, `lib/email-rate-limiter.js`,
`lib/update-drain.js`. Every moved function's source is byte-identical to the parent commit
(checked with `Function.prototype.toString` against the original file); facades re-export
every old name as the same object (`tests/module-splits.test.js`, whose table moved to
`tests/helpers/module-splits-table.js`). `tests/undelivered-work.test.js` now lifts
`detectUndeliveredWork` from `lib/clone-delivery.js`; `tests/clone-lifecycle.test.js` still
reads `cloneRepo` in `lib/clone-lifecycle.js`, and `tests/no-shell-execution.test.js` scans
every file, so all three stay pointed at the code they guard.

**B37 (2026-11-25):** `lib/task-parser.js`, `lib/task-decomposer.js` and `lib/code-review-pipeline.js` are facades (rows above, and `tests/helpers/module-splits-table.js`). The pipeline is one part per phase: `review-context.js` (Phase 1, `reviewTask` a hub over its reads), `review-prompt.js` (Phase 2), `review-validate.js` (Phase 3, `validateOutput` a hub over `runTestGate`, `changedFilesOf`, `checkChangedFile`) and `pipeline-command.js` (`runCommand`, shared). Guard change, disclosed: `tests/test-gate-honesty.test.js` counts a split facade declared in the splits table as the part it re-exports (still one hop; negative control included); the suite crossed 300 lines and is declared. All three exceptions left `lib/validate-exceptions.json`.

**Still open in #10 after B28:** `lib/code-review-pipeline.js` and `lib/notify-owner.js` (Wave 5,
owned by B29, which edits them for other reasons), `lib/task-parser.js` and
`lib/task-decomposer.js` (Wave 4, waiting as stated in its table), and `bridge-agent.js` (its
own exclusion).

**B38 (2026-11-25), under the owner's code rule of 2026-11-25** (no mixed concerns, no
duplication; 300 lines is a tripwire, not a cap). Split, each part tested on its own in
`tests/notify-rate-drain-parts.test.js`, each hub re-exporting every old name as the same
object (`tests/helpers/module-splits-table.js`), and their three `lib/validate-exceptions.json`
entries removed because all three are now under the limit:
- `lib/notify-owner.js` (450 -> 56): routing and state in `lib/notify-owner-core.js`; task
  notices, ACTION REQUIRED and rate-limit notices each in a `lib/notify-owner-*.js` spoke. The
  two copies of the 3500-character middle cut are one helper, `truncateMiddle`.
- `lib/email-rate-limiter.js` (396 -> 114): B28's duplication finding fixed rather than
  recorded. The three check-the-bucket copies are one `checkBucket` over a `BUCKETS` table in
  `lib/email-rate-window.js` (only the email bucket starts the cooldown, as before); the
  suppressed tally and its summary are `lib/email-rate-suppressed.js`.
- `lib/update-drain.js` (372 -> 117): the hub keeps the drain-one reasoning and
  `clearIfStale`; the marker file is `lib/update-drain-marker.js` and every message
  (including the two orphaned-marker verdicts that were inline) is `lib/update-drain-messages.js`.

**Not split: `lib/task-queue.js` (585).** Read in full for B38. What is left after B28 is one
concern, the writers of one state machine. The one duplication left, `complete`/`fail`/
`interrupt` each writing `task.status = STATUS.X` beside `normalizeDelivery()`, is what
`tests/task-queue-delivery-invariant.test.js` reads: a shared helper taking the status as a
variable would hide every terminal write from that guard, which is a guard loosened in
silence. Kept, reason unchanged in `lib/validate-exceptions.json`.

`lib/integrations/email-categorizer.js`, `lib/code-review-pipeline.js`,
`lib/bulletin-board.js`, `lib/integrations/email-sanitizer.js`, `lib/slack-client.js`,
`lib/notify-owner.js`, `lib/email-rate-limiter.js`, `lib/update-drain.js` and
`lib/clone-lifecycle.js`.
- If #44 decides to count code lines, these leave the list with no split.
- If #44 keeps raw lines, each is cut on the boundary its row in the table above names. Two of
  those cuts are guarded by source reads:
  - `lib/code-review-pipeline.js`: `tests/code-review-pipeline.test.js` and
    `tests/test-gate-honesty.test.js`.
  - `lib/clone-lifecycle.js`: `tests/clone-lifecycle.test.js`, `tests/undelivered-work.test.js`
    and `tests/no-shell-execution.test.js`.

**Wave T — test suites, decided 2026-10-10 (#44, owner).** The rule is one function per
file. A suite that covers one subject stays one file whatever its length; its exception
names the subject. A suite that covers several modules splits so each set can be run on
its own. That leaves three splits:
- `tests/llm-runner.test.js`: one suite per part of the B15 split (errors, defaults,
  dispatch, the three adapters, fallback). **DONE 2026-11-07:** seven suites, the shared
  setup in `tests/helpers/llm-runner-harness.js`; the 124 test titles are identical before
  and after (compared from `jest --json`), and four of the seven are declared one-subject
  exceptions in `lib/validate-exceptions.json`.
- `tests/holidays.test.js`: one per part (public holidays, pet awareness, local date).
  **DONE 2026-11-08 (B22):** `tests/holidays-public.test.js`, `tests/pet-awareness.test.js`,
  `tests/local-date.test.js`, and the facade's own `tests/holidays.test.js`.
- `tests/owner-tasks.test.js`: the store and the view.
  **DONE 2026-11-08 (B22):** `tests/owner-tasks-store.test.js` and `tests/owner-tasks.test.js` (the
  view). For both splits the 80 test titles are identical before and after (compared from
  `jest --json`); `holidays-public` and `owner-tasks-store` are declared one-subject exceptions.
  **Wave T is finished.**

`tests/integration.test.js`, `tests/bug-fixes.test.js` and `tests/smoke.test.js` reach many
modules by design, but each has one job (wiring, the regression catalogue, the load gate),
so they stay whole.

**Wave 5 uses the same test.** A source file over 300 lines splits when it does more than one
job, not because comments push it past the count.

**Fix:** work the source-module table top-down, cheapest first, each extraction on the named
boundary and each keeping `node -e "require('./bridge-agent.js')"` green (the CLAUDE.md
refactor rule) and `tests/bridge-agent-scope.test.js` passing. A file that splits loses its
entry in `lib/validate-exceptions.json` in the same commit; the gate fails if it does not.
**Effort:** High, incremental.
**Risk:** Medium per extraction — and this repository cannot prove a pure move is
behaviour-preserving: `node --check` plus the smoke suite catch load failures and export
surface, nothing more. State the smoke coverage of every moved function, and report its
absence as a finding rather than folding it into a green.
**B34, 2026-11-25 — the rule, restated by the owner, and the first split under it.** "300 lines per
function, but that rule is to avoid mixed projects, a single function can be over 300 lines ...
it's about keeping code organized and readable ... a monolith is useless ... testable code, fixable code ... i am trying to avoid duplication and code rot ... i want something
anyone can fix when compute costs skyrocket someday with minimal issue." So length is a guide,
not a trigger: a split is owed where a function or file mixes concerns or is a monolith nobody can
read in one pass, and it is cut by concern. Recorded in `CLAUDE.md` -> Code Rules ("Organization") with the shape the owner named,
"helpers, middleware, hubs and spokes" (Code Rules -> "Organization: helpers, middleware, hubs and spokes").
Then: "the 300 rule seems to be a good limit to making this happen organically." So 300 stays
as the trigger: `tests/function-size.test.js` fails on a function past 300 lines unless it is
declared `single-concern` (its one job stated) or `split-owed` (its concerns and the batch named).
Functions over 300 lines at `1d70fe8` (measured with @babel/parser): `processTask` 957 and
`processConversation` 572 in `bridge-agent.js`, `createSlackClient` 360 in `lib/slack-client.js`.
- `createSlackClient`, split here: eight methods as closures in one 360-line function. Now the pure
  name rules are `lib/slack-channel-names.js` (no client), the single Slack calls are
  `lib/slack-channel-ops.js`, and the composed ones (ensure with the channel-map cache, the startup
  join) are `lib/slack-channel-ensure.js`; each takes the client first and the facade binds them, so
  callers are unchanged. The `missing_scope` report, written out four times in the closures, is one
  helper (`throwIfMissingScope`). Each part is tested on its own with a fake client
  (`tests/slack-channel-parts.test.js`). This reverses the B28 "keep as one" verdict on the owner's no-monolith rule.
- `processConversation` (B35): two concerns. About a dozen built-in commands (status, owner tasks,
  create channel, staff tasks, bulletins, standup, approvals approve/reject/show) are matched inline,
  a second command table beside `lib/command-router.js`; then the model answer. Split: the built-ins
  join the one command table (a spoke per verb), leaving a hub that routes, then answers.
- `processTask` (B36): one task, several concerns in one body: the start checks and lock/queue
  state; the workspace (clone, install, scratch cwd); the prompt; the model run with its max-turns
  retry; Phase 3 and the result post; cleanup. Split: `processTask` becomes the hub naming those
  steps in order, each step a spoke module; the lock/queue writes and the ops notices become one
  middleware step around the run instead of five inline best-effort blocks. The order the
  source-reading suites pin is kept, and those suites move to the spokes.
Both waited for the secretary-briefing branch, which also edited `bridge-agent.js`, and ran one
after the other (both done, below).

**B35, 2026-11-25 — `processConversation`'s built-ins are spokes.** The ten phrase-matched
built-ins moved to `lib/conversation-builtins.js`: one spoke per command and `answerBuiltin`, the
hub `processConversation` calls before any model; every reply goes through one `ctx.reply`
instead of ten copies of the thread-reply post. Same matchers, same order, same channel rule.
They were **not** merged into `lib/command-router.js`'s table as planned above: that table runs
only in `#claude-bridge` and has its own agent-channel rule (`lib/agent-channel-verbs.js`), so
moving them would change where staff, bulletin, standup and approval commands answer. That is a
behaviour decision, left to the owner. `processConversation` is now under 300 lines; the
function-size declaration for it is removed, leaving `processTask` (B36). Tests:
`tests/conversation-builtins.test.js`.

**B36, 2026-11-25 — `processTask` is a hub over seven spokes.** The 957-line function is now a
~95-line hub in `bridge-agent.js` that reads as its steps: may it start, where it runs, what it
is told, the run, verify and deliver, the follow-ups, clean up. The steps are
`lib/task-state-gate.js` (the middleware: start check, lock, `running` row, the ONE terminal
queue write and the lock release), `lib/task-workspace.js` (temp dir or clone and install, made
and removed in one module), `lib/task-prompt.js`, `lib/task-llm-run.js`, `lib/task-outcome.js`
(each ending posts first, then writes its row), `lib/task-followups.js` and
`lib/task-memory-record.js`. Duplication removed: the three terminal queue writes (one `endTask`),
five memory try/catch blocks (one guard), the `'npm test'` default (validateOutput already owns
it), the second `resolveLlmProvider` call, and the readers of COMMANDMENTS.md and the skill file.
Behaviour is unchanged; every source-reading suite (delivery signal, lifecycle, lock refusal,
identity, divergence, undelivered work, scratch cwd, deadline warning, result delivery, scope)
now reads the spoke that holds its step through `tests/helpers/task-path-sources.js`, and
`tests/task-hub.test.js` tests each spoke on its own. No function in the repository is over 300
lines now; `tests/function-size.test.js` declares none. Found and left as it was: the pipeline's
"already implemented" path (`reportAlreadyDone`) returns without a terminal queue row, so the row
would stay `running`; it cannot fire today because `alreadyDoneEvidence` is never set
(`lib/code-review-pipeline.js`).

**2026-12-06 — `bridge-agent.js` is a composition root (285 lines, no file-size exception).**
Everything it held moved to lib parts, behaviour unchanged except one fix below: the two hubs
(`lib/process-task.js`, `lib/conversation.js` with `lib/conversation-commands.js` and
`lib/conversation-answer.js`), the poll loop (`lib/poll-loop.js`, `lib/poll-sweep.js`,
`lib/poll-task-intake.js`, `lib/bot-task-check.js`, `lib/skip-reason.js`), DRAIN-ONE's refusals
(`lib/dispatch-drain.js`), the rate-limit pause (`lib/rate-limit-pause.js`), the status reply
(`lib/status-response.js`), and startup and shutdown (`lib/channel-startup.js`,
`lib/startup-recovery.js`, `lib/background-watches.js`, `lib/socket-routing.js`,
`lib/graceful-shutdown.js`), plus `lib/text-truncate.js` and `messageLink` in `lib/slack-web.js`.
Each part is built once by the root with what it needs. Duplication removed: four copies of the
"first tick after a delay, then every interval, unref'd, rejection logged" timer
(`startPeriodic`). The 35 suites that read `bridge-agent.js`'s source now read the part holding
their rule (`tests/helpers/bridge-sources.js`); where a part became requireable the guard now
drives the real module instead (the drain refusal, the poll re-entrancy, the skip reason, the
bot-task check, the status reply, graceful shutdown, ASK failure reporting). Guard for the split:
`tests/bridge-parts.test.js`. **Fixed:** `reportAlreadyDone` now writes its terminal queue row
with the delivery verdict (regression test in `tests/task-spokes.test.js`, red without the fix).
**Owner decision, taken 2026-12-06 ("yes wire it in"):** the rate-limit pause is wired. A
task whose Claude run hits the usage or rate limit (`isUsageLimitFailure` in
`lib/rate-limit-pause.js`: the adapter's RateLimitError, alone or behind a failed fallback;
never billing) is delivered as failed, then `lib/process-task.js` starts the pause; the poll
sweep starts no task until it ends and re-runs the stopped task through the intake (new queue
row, same channel and agent). Guard: `tests/rate-limit-pause-wiring.test.js` (4 of 9 red with
the wiring reverted). **Still open on this item:** `lib/task-queue.js` (586
lines, declared) is the one source module over the limit (46 over: 45 test suites, 1 source
module, from the working command above), and the decomposer/bridge-agent question (Q22).

**Owner 2026-12-06 on Q22:** wire the decomposer in (filed as #94); the bridge-agent split is
done (PR #119).
**Priority:** P2 | **Effort:** High, incremental | **Status:** open

---

### The argument for scoping the rule to source files (suites governed differently, or not at all)

- The rule's stated purpose — responsibility count — does not transfer to a file whose
  responsibility is fixed by what it tests.
- It removes 36 of the 65 exceptions. An exceptions list that is 55% one blanket category is a
  rubber stamp, and the cost of an exception is supposed to be writing down *why*.
- The pressure it creates on a suite is downward on coverage. Nothing else in this repository
  pushes that direction; `tests/test-gate-honesty.test.js` exists precisely to stop a suite
  reporting a pass it did not earn.
- A suite already has a better-fitted guard available: **one suite per module under test**, an
  enumerating rule this repo knows how to write (`tests/architecture-tree.test.js` is the
  pattern) and which catches the real drift — a suite covering three modules, or a module with
  none.

### The argument for keeping one rule over both

- **An unreadable suite is a real defect, not a hypothetical one.** At 1837 lines nobody knows
  what `tests/llm-runner.test.js` asserts without reading it end to end, so the practical
  question "is this behaviour covered?" is answered by grep and hope. That is the same
  can't-hold-it-in-one-read failure the rule was written for, in a different file.
- **A suite that grows without bound hides duplication and dead assertions** the same way a
  module hides re-derived behaviour — `tests/task-parser.test.js` at 860 lines is where a
  redundant case goes unnoticed.
- **Two rules are two things to keep honest.** The single rule is enforced by one check with
  one number; splitting it invites a second threshold that drifts, and a file that is neither
  clearly source nor clearly test (a fixture, a helper under `tests/`) lands in the gap.
  #36 (closed 2026-10-04) found eight copies of the tree walker and `tests/` subdirectories
  enumerated by no guard; the walker is now `lib/source-walk.js`, production code that the
  test guards share — the seam between "source" and "test" is not as crisp in this repo as
  the argument above assumes.
- **The exceptions list makes the cost small.** With a recorded reason per file, a long suite
  is already visible and deliberate. Scoping the rule away removes that visibility entirely.

### A second axis the owner may want separated from the first

The rule counts `split('\n').length` — **every** line, including the prose this repository's
own contract requires (`LOGIC CHANGE` comments, module headers stating why a guard exists,
the evidence behind a decision). **Sixteen of the 29 over-limit source modules are under 300
lines of code**, `lib/clone-lifecycle.js` at 49% comment (170 comment / 158 code) and
`lib/notify-owner.js` at 176 comment / 192 code. Re-checked 2026-09-16: still 29 source
modules, so this half of the argument is unmoved by the four files added since. Regenerate with the `node -e` snippet in
**#10**.

So the rule currently penalises a module for documenting itself, and the cheapest compliance
path for those sixteen is **to delete comments**. That is the same shape as the test argument
above — a rule whose easiest satisfaction is the behaviour you did not want — and it is a
separate decision from the tests question: counting code lines instead of raw lines would
change 16 source files and 0 test suites, while scoping tests out would change 36 test suites
and 0 source files. They can be decided independently and should not be bundled.

**Amended 2026-09-15 — a third consequence of counting raw lines: where a comment is allowed
to live.** This repository requires per-change prose in the file itself — a dated
`LOGIC CHANGE` comment on every logic change (`CLAUDE.md`, "Logic Change Comments"). A rule
that counts raw lines taxes exactly that prose, and the two cheapest ways to comply are both
wrong:

- **Moving a comment that documents a line into a document.** A comment explaining *why this
  line is what it is* — why `--single-branch` forces the ls-remote delivery check, why the
  ollama adapter is on `/api/chat` and not the compat path — belongs **on that line**. Move
  it into `docs/` and the line and its reason drift apart at the next edit, with nothing that
  fails when they do. That trades a measurable problem (a long file) for an unmeasurable one
  (doc drift), and doc-vs-reality drift is the class this repository already treats as
  ranking above its apparent severity.
- **Deleting it.** Already filed above as the suites case: the cheapest compliance path
  should never be less documentation.

**The distinction that does hold:** a comment establishing a *convention* — one that governs
future changes rather than explaining the line under it — belongs in
`docs/EXECUTOR-CONTRACT.md`, with the code pointing at it. "Argv arrays defeat a shell, not
git's option parser" is a convention and is in the contract; "this `--` is here because
`git log` reads it as a pathspec" is a line comment and stays on the line. A convention
stated in eleven files is eleven things to keep in sync; a line's reason stated in a
document is a reason nobody will find.

**Not decided here, and not to be decided by an executor:** changing `MAX_LINES` semantics or
its scope changes what every future change is measured against. It is the owner's call.
Whichever way it goes, the change is small — `lib/file-size-gate.js` owns the enumeration and
the rule in one place, and `tests/file-size-gate.test.js` has the negative controls.
**Priority:** P2 | **Effort:** Low (the decision is the work) | **Status:** open

---

### 37. `notifyOwner(msg, PRIORITY.HIGH)` goes nowhere and returns success
**Decided 2026-11-08 (owner):** "build the digest and it should be pushed to slack and we can
have one of our agents read and diagnose next steps for approval." **Built 2026-11-09 (B24)**,
see the update at the end.
**Filed 2026-09-14,** from the failure-path enumeration
([`docs/AUTONOMOUS-LOOP-DESIGN.md`](docs/AUTONOMOUS-LOOP-DESIGN.md) section 5).

**Verified at HEAD:** `grep -n "PRIORITY.HIGH" -A 4 lib/notify-owner.js` — the HIGH branch
logs `[notify-owner] High priority (for digest):` and `return true`. No digest consumes
it: `grep -rn "digest" lib/notify-owner.js morning-digest.js | grep -i "notify-owner"`
finds no reader.

So a caller asking for a HIGH notification receives a **success return value** and the
owner receives nothing. That is worse than an unimplemented feature — it is a reporting
path that silently does not report while telling its caller it did, which is the same
class as the test gate returning green with no assertions (closed in the part-three
change).

**Not fixed in the part-four change, deliberately:** the fix is either to build the digest
or to collapse HIGH into a `notifyOps()` post, and that is a decision about how much
traffic the owner wants in `#sqtools-ops`, not a bug fix an executor should make alone.
Whichever is chosen, `PRIORITY.HIGH` must stop returning `true` for a message it dropped.

**B24, 2026-11-09 — built.** A HIGH notice is recorded in `$WORK_DIR/high-notices.json`
(`lib/high-notices.js`); `lib/high-digest.js` posts the undigested ones to `#sqtools-ops`
every `HIGH_DIGEST_INTERVAL_MS` (1 h; only when there are any), marks them only after the post
landed, then asks the secretary (one turn, no tools; not asked if her run could write) for at
most three next steps, each composed through `lib/dispatch-message.js` and placed in the
approval queue for `#claude-bridge` (source `high-digest`). A notice that cannot be recorded
is posted to ops at once, so HIGH no longer returns `true` for a dropped message. Guard:
`tests/high-digest.test.js`. **Close condition:** one digest observed in `#sqtools-ops` on the
box (today the only HIGH caller is the ACTION REQUIRED line a task prints).
**Priority:** P2 | **Effort:** Low | **Status:** built (B24); closes on the first digest observed in #sqtools-ops

---

### 57. Before the bridge is given a private-repo credential — the constraints, not the plan

**Filed 2026-09-20** (this working session; no prior heading — `git log -S'Before the bridge is given a private-repo credential' -- WORK-TODO.md` returns only the commit that adds this item).

**2026-12-08: #27 closed into this item.** The owner accepted the rest of #27's risk; the real fix, running a task as a second uid or in a child container so it cannot read the deploy tree's `.env` and keys, is built with this item, because both come down to which keys a task can reach.

**Priority:** P2 | **Effort:** design record now; the work is gated on a decision that has not been taken | **Status:** OPEN — owner decided 2026-12-06 (any assigned repo); design recorded at the end, awaiting approval; no key exists

**The bridge has never had access to `JTPets/SquareDashboardTool`, and that is deliberate.**
Every bridge task to date has been on the bridge itself. A dispatch on 2026-09-20 confirmed
the boundary holds: `git clone --depth 1 --branch main -- https://github.com/JTPets/SquareDashboardTool.git`
failed in 0s with `fatal: could not read Username for 'https://github.com': No such device
or address`. Nothing broke — the clone failed closed, with no credential to leak. **This item
is about what must be true before that boundary is extended, not about extending it.**

The clone path at HEAD is `cloneRepo` in `lib/clone-lifecycle.js:139` (and its `main`
fallback at `:147`), using `execFileSync` with an argv array.

**Constraint 1 — READ-ONLY deploy key, never a PAT with write scope.** The bridge pushes
nothing; Claude Code inside the task does the pushing, with its own credential. A write-scoped
token on the bridge would grant every branch it ever clones the ability to write to SqTools.
**Correction 2026-10-04 (B4):** "the bridge pushes nothing" is not true at HEAD. `cloneRepo` re-points `origin` at SSH and sets `core.sshCommand` to the bridge's own deploy key (`DEPLOY_KEY_PATH`, `lib/clone-lifecycle.js:173-190`), so the executor in the task pushes **with the bridge's key**. A SqTools key handled the same way would give every task against SqTools push access. The constraint therefore needs a per-repository key whose push is gated, or a read-only key and no push, not "the bridge holds no write credential". `DEPLOY_KEY_PATH` is documented since B4 (#34 closed).

**Constraint 2 — the credential must never be reachable from a container that runs branch
code.** `npm ci` executed install scripts from whatever branch was cloned (scratch-clone
installs run `--ignore-scripts` since 2026-10-02, #75 point 3 — but the branch's own tests
still run, and pip has no such switch), so "clone the
branch, then run the install" and "hold a credential in that process's environment or
filesystem" cannot both be true. SqTools **BACKLOG-402** is the precedent for this
separation — **cited as prior art from the other repository, not as something this repo
owns or can verify**. Related here: **#27** (a task already has write access to the entire
live deployment, including every credential) — that item is the reason this constraint is
not merely theoretical.

**Constraint 3 — `--depth 1` breaks anything that reads git history, and fails QUIETLY.**
A shallow clone does not error when asked for history; it returns a truncated, wrong answer.
Observed consequence in the other repository: a SqTools backlog reconciler reported
"0 IDs with Closes" rather than erroring. **This repository already got this right and the
pattern is worth copying rather than re-deriving:** `lib/repo-history.js:104` returns
`{ available: false, reason: 'the checkout is a shallow clone — history is truncated and any
count from it would be wrong' }` — an explicit unavailable, never a count of zero. Anything
given a shallow SqTools clone must do the same.

**What is NOT decided here:** whether the bridge gets SqTools access at all, by what
mechanism, or when. No credential, mount, or compose change is proposed by this item.

**Owner decision 2026-11-08:** "it should be able to push to all our repos eventually, but
not today - the code is still public repo - this is a revisit after its private." So the
direction is decided (the bridge will work on every JT Pets repository) and the timing is
gated on this repository going private.
**Status:** parked — revisit when `jtpets/slack-agent-bridge` is private.

**Owner 2026-12-06: "the bot should be able to work on any ASSIGNED repo".** The gate is now
assignment, not this repository going private. **Design, nothing built, no key created:**
1. **Assignment is a declaration and an allowlist.** Today only the absence of a credential
   keeps a repo out (§7 of the executor contract). `REPOS` becomes the assignment list, each
   entry `owner/name` (read) or `owner/name:write`, and `cloneRepo` refuses an unassigned
   repo before git runs, the same way `assertValidRepo` refuses a bad name.
2. **One deploy key per repository, read-only by default.** A GitHub deploy key is scoped to
   one repo already; "Allow write access" is ticked only for a `:write` repo. A read key
   clones a private repo and can push nothing.
3. **No key reachable from the executor** (constraint 2). At HEAD the bridge writes
   `core.sshCommand` with `DEPLOY_KEY_PATH` into the clone's own config, so the executor in
   the task pushes with the bridge's key, and the key file is readable by anything running
   in the container, including the branch's tests. The shape: the bridge passes the key per
   git command (`-c core.sshCommand=...`, never stored in the clone), the executor runs as a
   different user or in a sibling container with no key mounted, and after the run THE
   BRIDGE pushes the clone's new commits to a new `claude/*` branch, never `main`, only for a
   `:write` repo.
4. **History:** a clone that reads history is `--depth 100` or unshallowed and reports
   `available: false` when shallow (constraint 3, `lib/repo-history.js`).
**Stop point:** no key, mount or compose change until the owner approves this shape. The
first buildable step needs no new key: the allowlist (1) and moving the push into the bridge
(3) for the bridge's own repo, which also removes the executor's push credential (#27).

### 59. The turn cap does two unrelated jobs — replace the cost half with stall detection and a wall-clock bound

**Filed 2026-09-20** (this working session; decision taken by the owner in that session).

**Priority:** P2 | **Effort:** medium | **Status:** OPEN — decision taken, **sequenced behind the deploy path (see below)**

**Confirmed from code at HEAD:** `DEFAULT_TURNS = 50`, `MIN_TURNS = 5`, `MAX_TURNS = 100`
(`lib/task-parser.js:81-83`); an out-of-range `TURNS:` is clamped at `:201`. On a max-turns
hit the task retries once with doubled turns, capped at 100.

**The cap is doing two jobs, and is only good at one.**

1. **Preventing an infinite loop — still essential.** An agent that never terminates must be
   stopped by something.
2. **Bounding cost — a poor proxy.** A "turn" is a one-line `grep` or a full suite run. The
   two differ by orders of magnitude in time and tokens, so a turn count bounds neither.

**DECISION TAKEN (owner, 2026-09-20):** replace the hard turn ceiling with

- a **stall detector** — abort when N consecutive turns add no new checkpoint, which targets
  the actual failure the cap was protecting against (a loop), and
- a **wall-clock ceiling** as the outer bound, because wall-clock is what matters for an
  overnight run.

**SEQUENCING — this does not land first.** It is gated on the deploy path being settled
(**#17**: nothing starts `auto-update.js`, so merged code does not reach the running
process). Raising or removing the ceiling before a restart can no longer land mid-task means
longer runs with *more* chances to be interrupted in flight, not fewer. Land the deploy-path
work, then this.

**The gate is #17 AND #73, corrected 2026-09-20.** Naming #17 alone would let this land the
moment the daemon is wired, while the restart that actually lands mid-task today — a manual
`docker compose restart` — remains unguarded and, per #73, does not even deliver SIGTERM, so
a longer run is exposed for longer to a kill that skips `gracefulShutdown()`'s 60-second
wait entirely. The rationale above is strengthened by that finding, not weakened; only the
named precondition was incomplete.

**2026-11-25 — both gates have landed.** #73 closed 2026-10-10 (the live compose delivers
SIGTERM and waits 90 s) and #17 closed 2026-11-25 (deploy on green observed 2026-11-12). So
the sequencing above no longer blocks this item. The owner's rule still holds: monitor first,
set thresholds from sampled runs. Sampled since: the run watch posts `Task may be stalled:
"Morning briefing (scheduled by secretary)" ... no output for 10 min` on most mornings
(2026-11-13, 15, 18, 20, 21, 24 in `#sqtools-ops`), and that briefing failed on 11-20 (917 s)
and 11-21. The `[run-stats]` lines on the box are the next input.

**2026-11-25 (B40):** each run's stats are now kept (`lib/run-stats-store.js`), and
`ASK: runs [days]` gives per agent the p50/p95 duration, the longest and p95 quiet gap and
the longest repeat. That replaces the log paste below as the regeneration command for
setting N and the wall-clock bound; nothing is set from it yet.

**2026-12-07 — the first weekly line from the box** (owner paste, point-in-time; regenerate with `ASK: runs 7`): 33 runs over 2026-12-01..07, all from agents with no tools: security 15 (p95 1.5 min, longest quiet gap 20.7 s), secretary 9 (p95 8.5 s), story-bot 8, jester 1; longest repeat 0 everywhere, no stall or loop alert. **No TASK: run by a tool-holding agent (bridge, code-bridge, code-sqtools) is in the week**, and those are the runs the turn cap governs, so this week sets no threshold for them. It does show the run watch's defaults are far from tripping on the no-tools runs: the longest quiet gap seen is 20.7 s against `TASK_STALL_MS` 10 min. Still open: the stall N and the wall-clock bound, set from code-agent runs once some appear in `ASK: runs`.

**Related, not duplicated:** **#20** records that `MAX_TURNS` names four different quantities
and that the env var is dead config. That is a naming/wiring defect; this item is about what
the ceiling should *be*. Both touch `lib/task-parser.js`; neither subsumes the other.

**Not decided here:** the value of N, the wall-clock bound, or what counts as a "checkpoint".

**Observed 2026-11-08 (owner paste from the NAS, point-in-time; regenerate with `docker logs --since 168h jt-agent 2>&1 | grep "\[run-stats\]" | tail -40`):** 8 runs since the 2026-11-07 recreate (secretary 3, security 2, story-bot 2, bridge 1). Seven finished in 6-25 s with a longest quiet gap of 9.1 s or less. One secretary run was quiet for 810,827 ms (about 13.5 min) with 0 tool calls and 2 turns, raised the stall alert, and still exited 0 after 834.9 s: a 10-minute stall cut-off in enforce mode would have killed a run that succeeded. No loop: the longest repeat of one tool call was 1. Total cost about $0.49. No long code task is in the sample, so `TASK_LIMITER_MODE` stays `report` and no threshold is set from this; re-sample after a week that includes one.


**2026-12-08, from #27.** The owner accepted #27's remaining exposure for now and put its real
fix here: when the per-repo key design is built, a task runs as a second uid or in a child
container that can read only the key for its assigned repo, never `/bridge/.env`, the bridge's
own deploy key or `$WORK_DIR/bot-task-posts.json`.
---

### 80. Activating an agent ignores its checklist, and a checklist tick proves nothing
**Filed 2026-11-09.** Owner, 2026-11-09: "activation checklist should be a ask and answer
session in the bot itself once its able to activate". Until then `ASK: activate <id>`
(`lib/agent-activation.js`) never read `agents/activation-checklists.json`, so an agent
could be activated with its credentials missing; a step was done only because someone
typed `completed: true` into a tracked file, which a tick written on the box loses on the
next deploy; and the secretary's "what do I need to do" listed every unticked step,
including ones already done.

**B25, 2026-11-09 — built.** `lib/activation-checklist.js`. `ASK: activate <id>` shows the
checklist with each step's state and activates only when every step passes:
- an `Add <NAME> to .env` step is checked by the bridge (SET when its process environment
  holds a non-blank value, never the value) and cannot be ticked by hand;
- every other step is answered with `ASK: activate <id> done <n> ...` (`undo <n>` takes it
  back), stored in the gitignored `agents/shared/activation-answers.json` keyed by the
  step's text; a step already ticked in the tracked file counts;
- a refused answer (an env step, an unknown number) writes nothing;
- `getPendingTasks` (the "what do I need to do" list) drops a step that passes.
Guard: `tests/activation-checklist.test.js` (5 of its 10 tests fail against the
pre-change `handleActivate`).

**B30, 2026-11-12 — live probes built.** `lib/credential-probe.js`. When `activate` is
asked, a SET env step is probed with one read-only call and passes only when it works, or
when no probe exists ("SET (not probed)", stated); a failing probe blocks like EMPTY, with
the reason (redacted, never the value). Every env step in `agents/activation-checklists.json`
at 698d5ec and its probe:
- facebook (`readFacebook`): META_PAGE_ACCESS_TOKEN, META_PAGE_ID;
- instagram (`readInstagram`): INSTAGRAM_BUSINESS_ID;
- gbp (`readGbp`, token exchange + reviews): GBP_REFRESH_TOKEN, GBP_ACCOUNT_ID, GBP_LOCATION_ID;
- bluesky (`readBluesky`, public profile): BLUESKY_HANDLE;
- square (one page of GET /v2/catalog/list): SQUARE_ACCESS_TOKEN (storefront and social-media);
- none (no read-only client exists): BLUESKY_APP_PASSWORD (only `createSession`, inline in
  `publishBluesky`), LINKEDIN_ACCESS_TOKEN/PERSON_URN/ORG_URN/CLIENT_ID/CLIENT_SECRET,
  YELP_API_KEY, GA_PROPERTY_ID, GOOGLE_MERCHANT_CENTER_ID, GOOGLE_BUSINESS_PROFILE_ACCOUNT_ID,
  and the already-ticked ALLOWED_USER_IDS and GOOGLE_CALENDAR_IDS (not credentials).
A Gmail probe (GOOGLE_REFRESH_TOKEN, `users.getProfile`) exists but no checklist step names
that variable. Regenerate the step list:
`node -e 'const ck=require("./lib/activation-checklist");for(const[id,a]of Object.entries(require("./agents/activation-checklists.json")))for(const t of a.tasks||[]){const k=ck.stepKind(t.description);if(k.kind==="env")console.log(id,k.name)}'`.
Guard: `tests/credential-probe.test.js` (the blocking test fails against the pre-B30 gate).

**Left:** probes for the "none" rows need a read-only client first (LinkedIn, Yelp, GA,
Merchant Center, a Bluesky session check). Unverified: any probe against the real
platforms; every test injects its client or fetch.
**2026-12-06, on the box:** `ASK: activate social-media` ran the session: 2 of 15 pass, nine `.env`
steps EMPTY (no probe ran, a probe needs a SET value), four answer steps open, not activated.
That proves the session and the SET/EMPTY check live; it is not the close, and the probes stay
unverified against real platforms until a credential is set.
**Close condition:** one planned agent activated through the session on the box.
**Priority:** P2 | **Effort:** S | **Status:** built (B25, probes B30); closes on the first activation through the session

---

### 88. The secretary cannot tell the owner's important mail from the junk, and finds him no way out of it
**Filed 2026-11-25. Priority: P2. Status: phase 1 BUILT (2026-11-25); phases 2 and 3 not built,
phase 2's design waits for the owner.**

The owner, 2026-11-25: "i think a good job for secretary is finding me unsubscribe links" and
"i get a lot of junk, i need her to start to learn how to filter out the noise and read the
important stuff". Today the inbox check reads every new email every 30 minutes, sorts it by
keyword rules (`agents/email-monitor/memory/rules.json`) and keeps nothing about senders; the
secretary is told only when the inbox was last read and the SqTools alerts
(`lib/agent-context-ops.js` `buildSqToolsAlertLines`). Nothing records who sends bulk mail,
how often, or how to leave it, and nothing remembers what the owner thinks of a sender.

**Phase 1 — BUILT 2026-11-25.** `lib/integrations/bulk-mail.js` reads each fetched message
for its sender, its bulk signals (List-Unsubscribe, List-Id, `Precedence: bulk|list|junk`,
Gmail's Promotions/Social/Forums labels) and its unsubscribe link (the header first, a body
footer link only when the header has none; https/http/mailto only, re-serialised by the URL
parser). `lib/integrations/gmail.js` attaches it as `bulk`. `lib/mail-senders.js` keeps one
entry per bulk sender in `agents/secretary/memory/mail-senders.json` (gitignored), recorded
by `lib/email-check.js` on every successful check. `ASK: unsubscribe [n]` (read-only, so it
answers in the secretary's channel too) lists the noisiest undecided senders with their
links; `ASK: sender <id> unsubscribed|keep` records a verdict, and an unsubscribed sender
still writing two weeks later is listed again. **The bridge never opens a link**: it shows
each with its host (flagged when not the sender's domain), and verb replies post with
previews off. Guards: `tests/bulk-mail.test.js`, `tests/mail-senders.test.js`.
**Left in phase 1:** unverified on the box; the ledger fills only from mail that arrives
after the deploy (the check reads new mail, not the backlog in the inbox).

**Phase 2 — the learning loop, design to be agreed with the owner before it is built.**
The proposal: the owner's verdict per sender (`important` / `noise` / `unsubscribed` /
`keep`, given by buttons on a weekly sender digest as well as the verb) is the only teacher.
A sender with a verdict is classified by it; a sender without one is classified from its
signals and the owner's verdicts on similar senders (same domain, same ESP host), always
shown as a suggestion with the reason, never acted on. Nothing is archived, labelled or
unsubscribed in the mailbox (the token is `gmail.readonly`; #29 stays a decision).
**Phase 3 — the briefing shows only what matters.** The secretary is given the day's mail
from `important` senders and personal mail (no bulk signal) as facts, with noise reduced to
a count. Email content stays untrusted data: subjects and senders only, sanitised, and never
a path to a task (#81).

**Close condition:** all three phases built, and the owner's first briefing after phase 3
names only mail he agrees mattered. Phase 1 alone does not close it.
**Priority:** P2 | **Effort:** M | **Status:** phase 1 built; phase 2 design to the owner

---

### 93. SqTools alerts: the typed id is ambiguous, daily reports arrive as Unrecognised, and two of the owner's asks are still unbuilt
**Filed 2026-12-06,** carrying what was left of #78 when it closed (the acknowledgement it was
for works: the owner pressed **Close today** on alert `1a24ba` in `#secretary-inbox`, "Closed for
today by @John - JT Pets at Dec 6, 2:47 PM", on `7ea8afa`).

1. **The short id shown on the post is often ambiguous.** `shortId` is the first 6 characters
   of the Gmail id (`lib/sqtools-alert-ack.js:38`), and SqTools sends its nightly mails within
   seconds of each other, so they share the prefix: 2026-12-06 09:00 shows `1a2496` on two
   different alerts, 2026-11-26 shows `1a215e` on three. `ASK: ack 1a2496 close` is refused as
   ambiguous, so the typed fallback the post advertises fails for exactly the alerts that arrive
   together. The buttons carry the full id and are unaffected. Fix shape: show the shortest
   prefix that is unique among the open alerts.
2. **SqTools subjects the catalogue does not know arrive every day as "need you".** "Daily
   report — JT Pets: Min Stock Auto-Adjustment: N reduced, M increased", "Daily report:
   Loyalty: N new item(s) not in any offer" and "<item> went below zero (-N)" are posted as
   `Unrecognised SqTools alert` (orange, needs the owner) on most days. Unrecognised is the
   designed fallback; the work is adding those subjects to `lib/sqtools-alerts.js` with a
   severity (the Min Stock report was routine in #78's 2026-11-02 reading). Regenerate: read
   `#secretary-inbox` for `Unrecognised SqTools alert`.
3. **"Orders not sent" does not exist as a SqTools email** (owner's ask of 2026-10-02). No
   `sendAlert(` call site in SqTools at `0eef658` is about unsent purchase orders. It is a
   SqTools change (a new MERCHANT alert), for SqTools' BACKLOG, not yet filed there; once it
   exists it arrives here as `unrecognised` until catalogued.
4. **Staff visibility** of the alerts, later, waits on the capability design
   (`docs/CAPABILITY-AND-ISOLATION-DESIGN.md`).

**Unverified (from #78):** that the stripped body of a real Cycle Count Report carries the
`Discrepancies Found: N` text the classifier reads; an unreadable body stays at `review`.

**Parts 1 and 2 BUILT 2026-12-08.** (1) The post, the buttons and `ASK: ack` show each alert's
shortest Gmail-id prefix (6 or more) unique among the recorded alerts (`lib/sqtools-alert-ack.js`
`shortId(id, ids)`); a prefix made shared by a later alert resolves to the one still waiting.
(2) A `Daily report — <merchant>: ` or `Daily report: ` prefix is removed before the catalogue
is matched, so the Min Stock report is `info` and the Loyalty gap `review`, as catalogued; "<item>
went below zero (-N)" is a new kind, `below_zero`, **INFO** (posted, no acknowledgement; the
owner's fewer-alerts rule of 2026-12-06 — make it `review` if he wants to ack each). The catalogue
moved to `lib/sqtools-alert-catalogue.js`. Guard: `tests/sqtools-alert-ids.test.js`. **Not seen
on the box yet:** the exact subject text was taken from this item, not from a real email; an
alert still shown as Unrecognised after deploy means the wording differs. What remains here is 3
(a SqTools change) and 4 (a design).

**Priority:** P2 | **Effort:** 3 is SqTools; 4 waits on a design | **Status:** parts 1-2 built 2026-12-08; 3 and 4 open

---

---

### 97. Nightly security review 2026-12-09: what the fix branch did not close, and why
**Filed 2026-12-09,** from the owner's paste of the 4-part Daily Security Review of the six
commits shipped 2026-12-08. The branch that files this item fixed the rest: the one-click
unsubscribe connects only to the address it checked (DNS rebinding) and refuses every
non-global range (`lib/ip-ranges.js`), one request in flight per sender; Remember emails need
Gmail's authentication (SENT, or DMARC / aligned DKIM pass) and `MEMORY_EMAIL_SENDERS` has no
default; no raw email text is kept with a suggestion; every bot-memory write needs the memory
owner (`MEMORY_OWNER_IDS`, else the first allowlisted id); memory refuses codes, long numbers
and credentials; the `ack` prefix fallback names the alert it chose and will not silence
through it; SqTools alert subjects are escaped in Slack; no test carries the owner's address.
The compose finding (LOW) was already met: the box showed uid 1000, CapEff 0, NoNewPrivs 1 on
2026-12-08 (#27 closed on that evidence, 84626f8). **Left, each with its reason:**
- **SqTools alert senders are matched by From only.** The subject is now escaped and the
  buttons need the allowlist, so a spoof can only post a false alert. Requiring Gmail's
  verdict (`lib/mail-auth.js`) is one line, but not before one real SqTools alert is seen to
  carry `dmarc=pass`: if SqTools' mail does not pass, the change would drop every real alert.
  **Owner step:** open one SqTools alert in Gmail, Show original, and paste the
  `Authentication-Results` line (the DMARC/DKIM words only).
- **Provenance of a suggested save.** An agent's `REMEMBER?` line can carry text an email or
  web page put in front of it. Save is now the owner's alone and refuses secrets, so nothing
  lands unseen; recording which untrusted source fed the answer is a design change to the
  suggestion record, not a patch.
- **Raw email text already in the vault's history.** Rows written before the fix carried a
  `capture` field; `save()` drops it on the next write, but the vault's local git history keeps
  old versions. Not rewritten (a history rewrite of the only memory copy for a few lines is
  worse than the exposure, which is local to the NAS). If any Remember email was captured
  before deploy, the owner can say so and the vault history can be squashed deliberately.
- **The monthly still-true post goes to `#claude-bridge`,** readable by every member. Its
  buttons are owner-only now; whether facts belong in a channel others read is the owner's
  call.
- **A one-click unsubscribe tells the sender the address is live.** Inherent to RFC 8058; the
  control is that the owner approves each sender. Accepted, not a defect.
- **#27's accepted exposure** (a task can reach the live deployment) stays on #57, where its
  fix was moved on 2026-12-08.

### 98. Text the bridge acts on without a shape check: the full list, before a validation gate is chosen
**Filed 2026-12-27,** at `de62948`, from the owner's ask (through his own agent, allowed by him):
"list every place in the bridge that acts on unchecked text". **List only: nothing here is
built.** The owner's idea is one validation gate (Pydantic-style; the bridge is Node, so Zod or
a hand-written schema module is a suggestion, not a decision). Read for this item: every
`lib/` site where model output, Slack text, email or a state file decides what the bridge does.
Line numbers are at `de62948`.

**The Dec 11 false alarm is one of these, confirmed in code.** `lib/task-followups.js:85` runs
`/\[([a-f0-9]{7,40})\]|commit\s+([a-f0-9]{7,40})/i` over a finished task's whole output and
stamps the first match on the `task_completed` bulletin as `commitHash`, with
`branch: task.branch || 'main'` (`:90`). The secretary's no-repo briefing quoted SqTools hashes
from alert emails (`ee1ecf1`, `90ef8eb`; neither exists in this repo), so her bulletins read as
"a commit on main". The fix that stops it for no-repo tasks is written but **not on main**:
`claude/project-thread-w5iaxa` `50bba25` (`git merge-base --is-ancestor 50bba25 origin/main`
fails). Even merged, a repo task's hash still comes from its prose, not from git: the clone's
real head is already recorded by `lib/task-work.js` `describeWork`.

**A. Agent output the bridge acts on (agent to action).** The model's text decides a record or
a next step, with at most a regex in between.
1. **`commitHash` and `branch` on the completion bulletin**, above. Fix shape: take them from
   `describeWork`, never from output.
2. **`ACTION REQUIRED:` in any task output** (`lib/owner-tasks.js:39`, case-insensitive, first
   match, called from `lib/task-followups.js:126`) becomes an owner checklist entry and a HIGH
   notice, which the secretary then turns into up to 3 proposed tasks (`lib/high-digest.js`). A
   briefing that quotes an email saying "action required: ..." files it as the owner's task.
3. **Security findings** (`lib/security-findings.js:47`): one regex per line of the model's
   review; `file`, `issue` and `fix` are interpolated unvalidated into a `TASK:` message
   (`:139-163`) that is queued for approval and, once approved, runs with the full tool set. The
   review reads diffs anyone with a PR can write. Not round-tripped through `parseTask` before
   queueing (the `/dispatch` form's `assertRoundTrip` is the model to copy).
4. **Bulletins fan out as bot `ASK:` messages** (`lib/bulletin-watcher.js:112`, `:171`): the
   summary is the poster's `description` (model or email text, cut to 150 chars) and the poll
   loop answers a bot `ASK:` with a model (`lib/poll-sweep.js:55-56`). One agent's text becomes
   another agent's question; that is the Dec 10 bulletin noise.
5. **Bulletin payloads in every agent's prompt** (`lib/bulletin-board-format.js:93`, every
   scalar field up to 200 chars), and the retro's `highlights` (`lib/watercooler.js:227`) in
   story-bot's. Model text reaches other models with no untrusted-block wrapping.
6. **Partly checked:** the decomposer's JSON (`lib/decomposition-prompt.js:68`) checks only
   `shouldDecompose` and that `subtasks` is a non-empty array; each subtask is then
   `parseTask`-ed before it is queued (`lib/task-split.js:97`), so REPO/BRANCH are validated but
   the other fields are not. The secretary's proposals (`lib/high-digest.js:69`) check two string
   fields and are then composed by `lib/dispatch-message.js` (validated). `REMEMBER?` lines
   (`lib/memory-capture.js:36`) and social drafts (`lib/social-drafts.js:81`) need a person's
   button press before anything is written or published.
7. **Test summaries printed by the code under test** decide Phase 3 and the update gate
   (`lib/test-verdict.js:194`): a branch can print a passing jest summary and exit 0. Inherent
   to running a branch's own tests; stated so a gate design does not count it as covered.

**B. Slack text into the bridge (Slack to agent).**
8. **`TURNS:` is clamped and a non-number is ignored, silently** (`lib/task-fields.js:125`):
   `TURNS: 1000` runs at 100, `TURNS: 50abc` at 50, `TURNS: lots` at the default, with no error.
   The `/dispatch` form refuses all three, so the two paths disagree.
9. **`create channel` sanitises instead of refusing** (`lib/slack-channel-names.js:28`): invalid
   characters are stripped, so the channel made can differ from the one typed.
10. **Already checked, and the model for the rest:** `REPO:`, `BRANCH:`, `SKILL:`
    (`lib/git-identifiers.js`, `lib/task-fields.js`), unclaimed body lines and lowercase labels
    (`lib/task-message.js`), the `/dispatch` form (`lib/dispatch-message.js`, round-trip
    asserted), `ack`/`sender`/`approve`/`activate ... done` ids (looked up, refused when absent),
    `create` and `provider` fields, `remember` (owner-only, refuses secrets), and every button
    press (allowlist, then a stored record by id). Staff `assign` is a regex whose name is a bare
    `\w+` (`lib/staff-tasks-commands.js:52`).

**C. Outside text posted to Slack or into a prompt.**
11. **A model's reply is posted as Slack markup** (`lib/conversation-answer.js:93`, and the task
    result's output): only secrets are redacted (`lib/slack-web.js`), so an email the model
    quotes can carry `<!channel>` or a disguised `<url|text>` link into a post. Escaping is used
    in 9 files, one of them the helper itself (`grep -rln "escapeSlackText\|quoteForSlack" lib bots`), not here.
12. **The inbox check posts subjects and senders raw** (`lib/email-check-report.js:129`): the
    email sanitiser escapes `` ` $ { } `` only (`lib/integrations/email-content-sanitize.js:20`),
    not `< > &`. SqTools alert subjects are escaped (#97); these are not.
13. **Senders are trusted by the From line** for the generic rules
    (`lib/integrations/email-categorizer-rules.js:150`) and SqTools alerts
    (`lib/sqtools-alerts.js:84`; the latter is already on #97, waiting on one real
    Authentication-Results header). `lib/mail-auth.js` is used only by Remember emails.
14. **Prompt-injection screening of email is a pattern list** (`lib/integrations/email-injection-patterns.js`):
    a detector, not a schema; it marks text, it does not decide what the text may do.

**D. State files read back with no shape check.** `JSON.parse` appears at 64 production sites
(`grep -rn "JSON.parse" --include=*.js lib bots memory scripts *.js | grep -v tests/ | wc -l`).
Most are tolerant loads of the bridge's own files, which is the boring reading; three are written
or edited by something other than the bridge: `agents/email-monitor/memory/rules.json` (owner),
the `scripts/ask-owner.js` question file (the model, via its shell, read by
`lib/task-question.js:39`), and the Claude CLI's stream-json (`lib/claude-stream-watch.js`).
Agent definitions are already checked (`lib/agent-frontmatter.js` throws on anything outside its
subset).

**What a gate would change.** Items 1-5, 8 and 11-12 are where a schema (or a refusal) would
change behaviour; 6, 7, 9, 10, 13 and 14 are context for its design. A shared module would
follow the repo's rule that a rejection is generated from the same rule list
(`lib/git-identifiers.js` `describeCharset`). Zod would be a new production dependency: owner's
call. **Done when:** each of items 1-5, 8, 11 and 12 is either checked by the gate with a test
that fails on the old code, or closed by an owner decision recorded here.

## P3 — Nice to have / uncertain ROI

### 13. MCP server wrapper
**Filed 2026-09-13** (derived: `20dc049`). **Substance is older:** ancestor heading in the
2026-04-05 seed `4b6ee4a`.
**Source:** tomeraitz/claude-slack-bridge
**Idea:** expose bridge capabilities (post to Slack, read the queue, query memory) as MCP
tools so Claude Code sessions call them directly.
**Dependency (now explicit):** only meaningful while Claude Code is the executor (see
item 5) and mostly only worth it alongside the mid-task ask capability.
**Effort:** High. **ROI:** unclear.
**Owner, 2026-10-10:** keep it. MCP is how agents would interact with the server as needed; it is not needed today.
**Priority:** P3 | **Effort:** High | **Status:** open, not now

---

### 14. Watercooler retro → LinkedIn draft
**Filed 2026-09-13** (derived: `20dc049`). **Substance is older:** ancestor heading
"Watercooler summary to LinkedIn draft" in the 2026-04-05 seed `4b6ee4a`.
**Idea:** after the Friday retro, aggregate the week's highlights into a LinkedIn draft
for review.
**UNBLOCKED 2026-09-15.** This read "Blocked by: `story-bot` is `status: "planned"`
(see item 3); its `draft-weekly-posts` template exists but the agent is not active.
Activate story-bot first." story-bot is now activated (`default_status: active` in
`agents/story-bot/agent.md`), joined, polled, its Friday job registers, and since #38
closed the task executes as story-bot rather than as the bridge. The template lives at
`lib/agent-task-catalogue.js` now, not `lib/agent-scheduler.js:56` — it moved in the
2026-09-15 catalogue extraction and that citation was stale.
**What remains, which is the actual work of this item:** nothing aggregates the retro's
output into the draft. `lib/watercooler.js` posts a `milestone` bulletin when a standup
completes, story-bot `watches` `milestone`, and `lib/bulletin-watcher.js` would fan out
to it — but a watcher receives a 150-character SUMMARY LINE, not the record, so the
draft would be written from a truncated notification. Either the watcher carries more,
or `draft-weekly-posts` reads the stream itself. Note also that `milestone` reached no
watcher at all while story-bot was the only agent watching it and was not activated;
that is no longer true, so this path is live and untested.
**2026-11-07 — the aggregation is BUILT (Addresses #14).** The shape taken of the two above:
the retro's milestone bulletin now carries `highlights`, what each agent said (600 characters
each, `lib/watercooler.js` `HIGHLIGHT_CHARS`), and story-bot's data context
(`lib/agent-context-voices.js` `buildStoryBotContext`, injected on the TASK: path) renders the
latest retro's highlights as "THIS WEEK'S RETRO". The watcher's 150-character summary is
unchanged and not relied on. Guard: `tests/retro-highlights.test.js` (real watercooler and
bulletin board on a temp file). **Left, and why not Closes:** a real Friday, the 17:00 retro
followed by the 18:00 `draft-weekly-posts` in story-bot's channel, with the draft drawing on the
retro. Observable in Slack after deploy; close on that.

**Close sweep 2026-12-06: this cannot close as written, because the retro does not run.** The
Friday 17:00 retro (and the Monday 08:30 kickoff) are started only by the host cron lines in
`scripts/watercooler.js` (`node scripts/watercooler.js retro`), whose host was the Raspberry
Pi. Nothing in the bridge schedules them: the bridge agent's `watercooler: cron` key is read
by no code (`grep -rn "\.watercooler\b" --include=*.js lib bridge-agent.js` finds nothing
outside `lib/watercooler*.js`), and `#sqtools-ops` 2026-11-22 to 12-06 holds no standup post.
story-bot's 2026-12-04 18:00 draft therefore had no retro to draw on. Filed as **#92**; this
item closes on the first Friday draft after #92 lands. **#92 built and closed 2026-12-06**
(the retro is the bridge's `watercooler-retro` job, Fri 17:00); the first Friday after it
deploys is the observation.

**Priority:** P3 | **Effort:** Low-Medium | **Status:** aggregation built 2026-11-07; close on the first Friday draft that uses it

---

### 95. Bot memory every agent can read: phase 2 (suggested saves, email capture, attachments)
**Filed 2026-12-06,** from the owner's answer to Q26 (`#bot-memory`): "all agents should be
able to read bot memory, and I dont know if a channel is the right format, or a file, or a
db". **Proposal, nothing built:**
- **Not a channel.** The bot cannot read channel history it was not polling, Slack retention
  can drop it, and "every agent can read it" would mean re-reading the channel into every
  prompt. A channel can MIRROR new memories so the owner sees them; it cannot be the store.
- **Not a database yet.** `docs/STATE-AND-MEMORY-DESIGN.md` puts a store behind a database
  when there are concurrent writers or queries across windows; memory today has one writer
  (the bridge process) and is read whole.
- **Recommended: a folder of topic files, not one dump** (revised 2026-12-06 after the owner
  asked how it avoids being a massive dump). `$WORK_DIR/bot-memory/` (bind-mounted, so it
  survives a recreate; gitignored; on the NAS backup path, #42) holds one file per TOPIC:
  `store-hours.jsonl`, `vendors.jsonl`, `staff.jsonl`, `sqtools.jsonl`, `owner-preferences.jsonl`
  and so on. The topic list is a closed vocabulary in code (a new topic is a reviewed change),
  so facts cannot sprawl into ad-hoc buckets.
  - **Each fact is one line**: an id, the topic, the fact (one sentence, capped at 300
    characters), when it was written, its source (the owner, or an agent plus the message link
    it came from), an optional expiry date, and the id it supersedes.
  - **Agents load only their topics.** Each agent definition declares `memory_topics:` (the
    secretary: owner-preferences, staff, vendors, store-hours; code agents: sqtools,
    owner-preferences). The bridge injects only those topics' CURRENT facts into the agent's
    context, the way it injects bulletins, so an agent with no tools still sees them and no
    agent reads everything. A task can name extra topics.
  - **Size cap:** 8 KB injected per agent per run; a topic over 500 current facts is listed for review.
  - **Pruning:** a superseded fact stops being current the moment its replacement is written; an
    expired fact (store hours for a holiday week) drops out on its date; a write whose text
    matches a current fact in the same topic is refused as a duplicate; a fact nobody has
    confirmed in 180 days is listed in a monthly "still true?" post in the bridge's thread
    (#16: one thread, not an alert per fact). Old lines stay in the file as history and are
    compacted yearly, so the file is the audit trail and the injected view stays small.
  - **Massive store, cheap lookup** (owner, 2026-12-06: "make context massive but look ups
    cheap"). Three derived files, rebuilt from the topic files on every write, never edited:
    (1) **the map**, `index.json`: per topic, a one-line summary, fact count and last write;
    every agent gets the map (a few hundred bytes) instead of the facts. (2) **the word index**,
    `words.json`: each normalised word (lower-cased, stop words dropped) -> the fact ids that
    contain it, with a count, which is the "heat map": hot words show what memory is mostly
    about, and a lookup is a dictionary read, not a scan. (3) **the dedup key** per fact: the
    topic plus the sorted set of its normalised words; a write whose key matches, or overlaps a
    current fact by 80% or more, is refused as a duplicate and shown the existing fact so the
    owner can supersede it instead.
    At the start of a task or answer, the bridge scores facts by how many of the task text's
    words hit them in the word index (rarer words weigh more), within the agent's
    `memory_topics`, and injects the top 15 plus the map. The 8 KB-per-agent cap then bounds
    the injection, not the store: the store can grow to thousands of facts and a lookup costs
    the same. Embeddings (meaning, not just words) are a later step only if word lookup misses
    in practice; it needs no model call and no new service.
  - **Writes:** `ASK: remember <topic>: <fact>` and `ASK: forget <id>` by the owner; an agent
    PROPOSES a memory into the approval queue, never writes it. `ASK: memory [topic]` lists the
    current facts, by topic. The record shape is the design doc's `event`/`rule` record, so the
    store can move into a database later without changing what agents see.
- **Capture without note-taking** (owner, 2026-12-06: "i am not a good note taker"; "suggestion
  saves for sure!"). DECIDED: agents SUGGEST saves. When a conversation or task states a durable
  fact (a vendor contact, changed hours, a decision), the agent's reply carries a suggested memory
  with **Save** / **Skip** buttons (Socket Mode, like the SqTools alert buttons, #78); Save writes
  it, Skip records nothing. Also asked for, from a phone: `remember: <fact>` typed in any bot
  channel, and an email the owner sends or forwards to himself with "Remember" in the subject,
  read by the existing inbox check (sender must be the owner; the body is untrusted text and
  still goes through Save/Skip). Pull: `ASK: memory [topic]`, and the agents' own lookups.
- **Attachments** (owner asked whether documents and pictures can be kept). A Markdown vault holds
  any file next to the notes and Obsidian shows images and PDFs inline. A Slack file or email
  attachment the owner saves goes into the topic's `attachments/` folder with a note line linking
  it. What agents are GIVEN stays text: the note line (and, for a document, extracted text, capped),
  never the raw file. Slack files need the `files:read` scope, which the bot does not hold today
  (an owner step on the Slack app).
- **Format:** the owner is choosing between a Markdown vault he can open in Obsidian (free for
  business use) and machine-only JSON files; the index, word index and dedup rules are the same
  under either.
- **Vault layout, if the Markdown vault is chosen** (from the "AI second brain" practice the owner
  sent, 2026-12-06): `inbox/` holds raw captures (a saved Slack message, a forwarded email, an
  attachment) exactly as they arrived; `topics/<topic>.md` holds only reviewed facts, each a bullet
  with its date, its source and a `[[inbox/...]]` link back to the raw capture; `index.md` is the
  generated map; `RULES.md` is the filing rules every agent is given (one fact per bullet, which
  topic, never edit a bullet, supersede it). Nothing moves from inbox to a topic without the
  owner's Save, which also keeps what the owner said apart from what an agent wrote (the source on
  every bullet). The vault is its own local git repository on the NAS, committed by the bridge on
  every write, so a bad edit is one revert and the history is the audit log; no remote is needed.
  Agents read it through the bridge, not through an MCP server, so no agent holds a write path.
- `#bot-memory` (unowned, #52): the mirror above, or the bot leaves it.
- **Phase 2 BUILT 2026-12-08, except attachments.** An agent answering a PERSON's `ASK:` may end
  with up to 3 `REMEMBER? <topic>: <fact>` lines; they are taken out of the reply and offered in
  its thread with **Save** / **Skip** (`lib/memory-capture.js`, `lib/memory-buttons.js`); Save writes
  through `remember()` (a duplicate or refused fact is reported on the post), Skip writes nothing,
  a second press does nothing. Suggestions are stored in the vault's `inbox/suggestions.json`
  (`lib/memory-suggestions.js`). A bot's post never gets the prompt. Task results do not suggest
  saves (ASK answers only). Bare `remember: <fact>` from a person works in any bot channel. An
  email from `MEMORY_EMAIL_SENDERS` (default the owner) with "Remember" in the subject is offered
  with Save / Skip in the secretary's channel by the inbox check. The monthly still-true post is the
  bridge's deterministic task `memory-review` (1st of the month 09:00, `ASK: memory-review`): one
  post listing facts not written or confirmed in 180 days, each with **Still true** / **Forget**;
  quiet when nothing is stale (`lib/memory-review.js`). Guard: `tests/memory-phase2.test.js`.
  **Open:** attachments (Slack `files:read` scope, an owner step), and Save/Skip needs Socket
  Mode and Interactivity on (already on for #78).
- **Phase 1 BUILT 2026-12-06** (owner chose the Markdown vault): `lib/memory-vault.js` (vault at
  `BOT_MEMORY_DIR`, default `$WORK_DIR/bot-memory`: `topics/<topic>.md` with `## Current` and
  `## Past`, `inbox/`, generated `index.md`, `words.json`, `RULES.md`, a local git commit per
  write), `lib/memory-vault-note.js` (closed topics owner/store/vendors/staff/marketing/sqtools/
  bridge/general, the bullet format), `lib/memory-vault-words.js` (word index, the 80% duplicate
  rule, rarity scoring), `lib/memory-commands.js` (`ASK: remember [topic:] fact [(replaces id)]
  [(until date)]`, `forget <id>`, `memory [topic | find words]`; remember/forget run in any bot
  channel) and `lib/memory-vault-context.js` (top 15 facts within the agent's `memory_topics:`,
  8 KB cap, injected into ASK: answers and TASK: prompts). A bullet written by hand in Obsidian
  is read as a fact. Guard: `tests/memory-vault.test.js`.
- **Phase 2, open:** Save/Skip suggested saves from agent replies; bare `remember:` without
  `ASK:`; email capture ("Remember" subject from the owner); attachments (needs `files:read`);
  the monthly "still true?" post.
**Priority:** P3 | **Effort:** M | **Status:** phase 1 built 2026-12-06; phase 2 open

---

## Revision trail

*Updated 2026-09-20 (blocker re-verification pass, at `f13e012`; docs and register only —
no behaviour change, nothing closed). The pass re-checked four standing "known blocker"
claims that were being trusted because nobody had re-checked them. Two were stale, one was
stale in both halves, and one held. **The verdicts, with their evidence, now live in
`docs/EXECUTOR-CONTRACT.md` §7 → "The four standing 'known blocker' claims"**, because that
file is what every dispatched executor reads first and is therefore where a stale standing
rule does its damage. Summary: (1) *no access to the SqTools repo* — **TRUE**, but enforced
only by the absence of a credential, not by any allowlist, and `jtpets/SquareDashboardTool`
is in `DEFAULT_REPOS` so the `/dispatch` form actively offers it (#57). (2) *`spawn E2BIG`,
prompt passed as argv* — **STALE**, fixed on 2026-09-20; the prompt goes over stdin
(`lib/llm-adapter-claude.js:122`) and no path passes a prompt in argv. (3) *`REPO:`/`BRANCH:` reach a
shell string* — **STALE**, fixed 2026-09-14; and the fix is to the class, not to two labels
(`tests/no-shell-execution.test.js`). (4) *the self-update loop runs every 5 minutes and does
not honour the task lock* — **STALE IN BOTH HALVES**; it has honoured the lock since
2026-09-14 and it does not run at all (#17).*

*Two items filed by that pass, and one earlier judgement reversed.* **#73** *records that the
deploy step actually in use — `docker compose restart bridge` — kills a running task
without ever delivering SIGTERM to it, because PID 1 is the compose `command:`'s `sh` and
nothing forwards signals, so `gracefulShutdown()`'s 60-second wait never runs. The
2026-09-20 bridge-findings pass considered this and deliberately did not file it ("filing a
second item would have split #17"); that is reversed here on the SIGTERM evidence, which was
not available then.* **#74** *answers the open question about a permanently failed delivery:
it does NOT hold a pending update, because the branch that would make it do so is
unreachable from production code — all four terminal writers stamp a delivery object, so
`isTerminal && !deliveryRecorded` cannot be true for any row this code writes. The guard for
it (`tests/auto-update-defer.test.js:483`) is green against a hand-written state.*

*Three existing items amended rather than duplicated:* **#17** *gains layers 2 and 3 — the
`process.exit(0)` restart works only for PID 1, and PID 1 is `sh` — so a future pass that
fixes layer 1 alone would produce a self-update that reports success and deploys nothing;*
**#72** *gains a second divergence direction (a terminal queue write that throws leaves the
entry `running` while `poll()` accepts new work);* **#59**'s *sequencing gate is corrected
from "#17" to "#17 and #73".* **#10**'s *figures were re-run (72 over the limit, 42 suites /
30 modules; `auto-update.js` is 985 lines, not 879). Counts and index regenerated from the
headings — which moved #23 back to its heading position after a hand-append.*

*Updated 2026-09-20 (close-reconciliation pass, docs only — no code, no image change):*
*(1) **#61 purged.** It was closed by `723dfed` ("Closes WORK-TODO #61", merged `5749d08`)
on 2026-09-20 and the closing commit never touched this file — `git show 723dfed --stat --
WORK-TODO.md` prints nothing. Its body lists the DoD checks that ran; per this file's own
convention that body and the git history are the record.*
*(2) **#69 filed** — the class the above exposes: a `Closes #N` commit that leaves #N in
the file is byte-identical to no close at all, so nothing can detect it. Suggested shape
recorded, not implemented; the shallow-clone trap is recorded with it.*
*(3) **#70 filed and ranked above #68** — this service has no build step; #68 is one
symptom of that. Cites SqTools' merge-gate runner as prior art **from the operator's
account only** (this repository cannot read that repo, #57), and states why the runner's
container is not reusable here: it deliberately holds no credential and this service holds
several.*
*(4) **#68 updated** with four operator-supplied probe facts from the running container
(no `ensurepip`; Debian 12 bookworm; Python 3.11.2; `EXTERNALLY-MANAGED` present). Both of
its open questions are answered and both answers break the current approach: shape (c) is
eliminated and python support is now a code change in `lib/dependency-install.js` as well
as an image change. Its **BLOCKED — OWNER DECISION** marker was removed on the strength of
that repo-side half.*
*(5) **Index regenerated from the headings** and verified identical to its own
regeneration; counts re-run: **61** open — **9** P1, **42** P2, **10** P3, no duplicate ID.*

*Updated 2026-09-20 (bridge-findings pass, from a working session): four items filed —
**#57** (the constraints that must hold before the bridge is given a private-repo
credential), **#59** (turn cap vs stall detection — owner decision taken, sequenced behind
**#17**), **#58** (a spawn that fails with `error` never clears Node's `timeout`
kill-timer — pre-existing, found while fixing the E2BIG defect) and **#60** (an allowlisted
command set rather than a shell, if the bridge is ever to act on the NAS — DEFERRED).*

*Three candidates from that session were **checked against HEAD and deliberately NOT
filed**, because each was already recorded or already closed. Recording the check rather
than duplicating the item:*

- *"The self-update loop does not honour the task lock." **Not true at HEAD.**
  `auto-update.js:563` calls `evaluateTaskDeferral()` (defined `:312`), which consults
  `taskLock.inspect()` and `taskLock.releaseIfStale()` (`:315`, `:325`) **before** any git
  mutation; the deferral gate is documented in `CLAUDE.md` → "Task lock and self-update
  deferral". The stated **consequence** — that multi-turn work cannot be dispatched safely —
  is real, but for a different reason, and it is **already filed as #17**: nothing starts
  `auto-update.js` (`node -e "console.log(Object.keys(require('./package.json').scripts))"`
  → `[ 'test', 'test:smoke', 'validate' ]`), so the 5-minute loop
  (`CHECK_INTERVAL_MS`, `auto-update.js:41`, `setInterval` at `:852`) **is not running at
  all**. What can still kill a task mid-flight is a manual `docker compose restart`, which
  respects none of the protocol. Filing a second item would have split #17.*

- *"`REPO:` and `BRANCH:` are untrusted Slack input reaching a shell string." **Already
  closed at HEAD.** The shape asked for — validate against a character class first, then
  pass as an argv slot, never interpolated — is what the code does:
  `git(['clone', '--depth', '1', '--branch', branch, '--', url, targetDir])` via
  `execFileSync` (`lib/clone-lifecycle.js:139`, fallback `:147`, `execFileSync` at `:134`),
  with values rejected — never sanitised — by `lib/git-identifiers.js`. The class is
  enumerated repo-wide by `tests/no-shell-execution.test.js`. The 2026-09-20 clone failure
  quoted `... --branch main -- https://github.com/...`, which shows the `--` separator
  already in place.*

- *"The `/repo` read-only mount is a real boundary, never to be made writable." **Already
  recorded, in two places**, so no new item: `docs/CONFIG-SURFACE-AND-REBUILD.md:154` ("`/repo`
  is read-only, and that is a real boundary", with the mount at `:30`/`:51` and the
  asymmetry with `/bridge` at `:187`), and `docs/EXECUTOR-CONTRACT.md` §7, which states
  "Never propose making it writable" as a standing rule on every dispatched executor.*

*The **E2BIG dispatch failure** found and fixed in that session is **not** carried as an
item here, because this file purges closed items — the commit body and the git history are
the record. The durable facts it produced (the measured 131071-byte single-argv ceiling, the
command that regenerates it, why `buildPrompt` reached it, and the standing "unbounded values
go over stdin, never argv" rule) are in `CLAUDE.md` → "An argv array is not a place to put a
prompt — MAX_ARG_STRLEN", and the guard is `tests/llm-runner-prompt-size.test.js`.*


The per-revision "what changed since last time" narrative that used to live here has been
removed. It had grown to ~190 lines that restated items already stated above, recorded
closures whose real record is the commit that closed them, and carried figures (`59 files`,
`bridge-agent.js 2210`) that were stale and in one case never correct. Closed items are
purged; `git log --follow WORK-TODO.md` and each closing commit's `Closes <ID>` body are
the trail.

What survives from it, because it is not recoverable from a commit message:

- **Item numbers 1, 2, 12, 18, 19 and the 2026-04-05 list are retired, not free.** Numbers
  are never reused. `git log -S'### 19.' -- WORK-TODO.md` finds any of them.
- **The list was re-derived on 2026-09-13** from the system as it actually runs; it had been
  seeded from [tomeraitz/claude-slack-bridge](https://github.com/tomeraitz/claude-slack-bridge),
  several of whose assumptions (PM2, a Raspberry Pi host, HTTP-polling-is-fine) were already
  false. Items #4, #5, #6, #13, #15, #16 still carry that origin.
- **Off-repo facts stay labelled.** The compose `command:` line, the live `.env` contents,
  container uptime, the `Joined 5/5 agent channels` and `not_in_channel` startup lines, and
  the ~1-in-6 flake rate once reported for the retired #19 are owner-supplied and not
  checkable from a clone. Each is named at its item with the command that regenerates it on
  the box.

*Updated 2026-09-14: five items filed (#36-#40) from the autonomous-loop design work —
#38 (`TASK:` always runs as the bridge agent), #39 (the queue cannot tell completed from
landed), #40 (uncommitted edits in the live deployment tree — owner-verifiable only),
#37 (`PRIORITY.HIGH` drops the message and returns success) and #36 (three guards, three
copies of the source walker). The claim that nothing can answer which commit the running
process is on was checked against HEAD and is **already filed**, inside #17 — recorded
here as checked, not duplicated as a new item. Index regenerated from the headings, which
also repaired four anchors that had dropped an underscore.*

*Updated 2026-09-15 (command-router pass): five items filed — #45 (commands are verbs,
names are channels), #46 (`/dispatch` posts to a fixed channel; invoking-channel routing
needs #38 and an unwatched-channel refusal), #47 (a global provider switch must report its
before/after and must not flatten per-agent pins), #48 (a model list is ground truth for
ollama and a guess for a hosted provider) and #49 (`NATURAL_CONVERSATION_MODE` is off and
its on-behaviour is unestablished). Three items amended rather than duplicated: **#4** now
records all three ways to cut submit-to-start latency with their costs, not only the
largest; **#43 (P1)** had a stale status — `/dispatch` was built on 2026-09-15 and only the
owner-side Slack app configuration remains; **#44** gains the comment-placement consequence
of counting raw lines. Two candidates were checked and **not** filed because they were
already recorded: the "deleting documentation is the cheapest compliance path" argument
(inside #44) and the per-agent provider override surviving `git reset --hard` (inside
`lib/config.js`'s `resolveLlmProvider` header and CLAUDE.md). The duplicate `### 43.` is
left as it stands — renumbering an address is the owner's call. Index and counts
regenerated from the headings with this file's own commands.*

*Last reconciled 2026-09-14: six closed entries purged (#1, #2, #12, #19, the 2026-09-13
scratch-clone entry, and the retired-#18 references), the two unnumbered items given stable
IDs (#34, #35), eight items filed (#28-#35), item #10's figures corrected against
`npm run validate`, items #3 and #4 re-cited at HEAD, and the revision-trail section
replaced by this note. Index regenerated from the headings.*
