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
| #41 | P1 | REPO DONE | OA | — | All remaining work is on the appliance |
| #17 | P1 | **CLOSED 2026-11-25** (B32, purged) | B23 | — | First self-deploy observed in `#sqtools-ops` 2026-11-12 17:28-17:36 EST: `Update gate GREEN for 6a0d37d: 3519 passed, 0 skipped`, then `Bridge started on 6a0d37d`; the same for 148c758 and d9b61ee |
| #73 | P1 | **CLOSED 2026-10-10** (purged) | OA | — | Owner applied block (1) on the box and recreated: process 1 is `/sbin/docker-init`, node runs as its own process (pid 7) with no `sh` in between, boot healthy at 546c3d6. The next deploy's log should show "Received SIGTERM" |
| #25 | P1 | **CLOSED 2026-10-10** (purged) | OA | — | The live compose (owner-supplied 2026-10-10) mounts `/share/CACHEDEV1_DATA/jt-agent/work:/tmp/bridge-agent`, so a recreate keeps preserved clones; `docker-compose.example.yml` now matches |
| #3 | P1 | **CLOSED 2026-10-10** (B16, purged) | B16 | — | Observed live in `#sqtools-ops`: every boot since 2026-10-01 posts "Scheduler refused 2 job(s)" for the planned `social-media` and `marketing`, and story-bot's scheduled job runs in its joined channel (Friday 18:00 posts) |
| #4 | P1 | Cheap half DONE in B5 (immediate poll after `/dispatch`, one sweep at a time); socket intake parked | B5 | S/M | Namesake (message intake on the socket) is parked by its own text. Suggest P3: latency, not a defect |
| #43 | P1 | REPO DONE | OA | — | `/dispatch` built and wired (`bridge-agent.js:2588`); Slack app steps remain. Suggest P2 |
| #68 | P2 | Venv half DONE in B6; image adopted 2026-11-09; Phase-3 pytest DONE in B29 (2026-11-12) | OA | M | `lib/python-venv.js`, `lib/python-test-command.js`; `python3 -m venv` works in the live image. Left: name the pins, a real python dispatch (needs #57) |
| #4b | P2 | OWNER DECISIONS ONLY (B4) | OD | — | Repo halves done in B4: all 59 `process.env` reads are in `.env.example` and `CLAUDE.md`, guarded. Left: the infra-repo/secrets-store decision and cleaning unread keys out of the live `.env` |
| #30 | P2 | **CLOSED 2026-10-04** (B3, purged) | B3 | M | Every client is built by `lib/slack-web.js` `createWebClient()`, which redacts every `chat.*` post; the six helper copies delegate to `postText`/`sendDM`. Guard `tests/slack-redaction.test.js` |
| #31 | P2 | **CLOSED 2026-10-04** (B3, purged) | B3 | S | `lib/digest-failures.js` uses llm-runner `isRateLimitError`; no line promises a retry or re-queue. Guard `tests/digest-failures.test.js` |
| #26 | P2 | **CLOSED 2026-10-10** (B16, purged) | B16 | — | Production booted on `546c3d6` (boot post 2026-10-05 16:17 EDT), whose `.gitignore:108` ignores `docker-compose.yml`, so `git check-ignore` matches in the deploy tree |
| #27 | P2 | in flight (records), then decision | OD | — | Shapes recorded in `docs/CONFIG-SURFACE-AND-REBUILD.md` §7.7 |
| #75 | P2 | **CLOSED 2026-10-10** (purged) | OD | — | The live compose (owner-supplied 2026-10-10) has no `/repo` mount, so the exposure does not exist on the box; `docker-compose.example.yml` now matches |
| #83 | P1 | BUILT 2026-11-25 (B33) | B33 | M | `nightly-audit` is a deterministic in-process review of the 24-hour diff (`lib/nightly-security-review.js`). Closes on the first nightly report that reviews commits |
| #84 | P1 | **CLOSED 2026-11-25** (B33, filed and fixed, purged) | B33 | S | `lib/test-verdict.js` scored any output containing `ENOENT` as runner_absent even after every test passed; an absence word now counts only when no test count was parsed. Guard `tests/test-verdict-counted-run.test.js` |
| #87 | P2 | **CLOSED 2026-11-25** (B39, filed and fixed, purged) | B39 | S | The public storefront API (`bots/storefront*.js`, from the security agent's 2026-11-24/25 reports): no rate limit on `POST /api/chat` or `/api/delivery-quote`, customer text posted to `#store-inbox` as Slack markup, the delivery-quote log line printed the raw business name, CORS allowed `*` with credentials. Fixed in `bots/storefront-guards.js` and `lib/untrusted-text.js`; guards `tests/storefront-hardening.test.js` (12 of 14 fail on the old code) and `tests/storefront-guards.test.js`. P2: the storefront is a planned agent and no compose service starts it |
| #85 | P2 | BUILT 2026-11-25 | — | S | The 07:00 briefing is given the weather and holidays it was asked for, the template asks only for supplied facts, and a no-tools Claude run is capped at `NO_TOOLS_TIMEOUT_MS`. Closes after a week of briefings with no silent 15-minute run |
| #86 | P3 | OPEN | — | S | Per-agent daily rollup of the CLI's estimated run cost and turns, which is logged once per run and kept nowhere |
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
| #5 | P2 | OPEN, speculative | SEED | L | Nothing built. Changes the execution model — park |
| #6 | P2 | **CLOSED 2026-11-25** (B32, purged) | SEED | — | Result cards (block fields `*Task*` / `*Engine*` / `*Elapsed*`) post in `#sqtools-ops` from 2026-11-13 |
| #7 | P2 | **CLOSED 2026-10-04** (B3, purged) | B3 | S | `onDeadlineWarning` at 80% posts `lib/deadline-warning.js` to ops; `tests/llm-runner-deadline.test.js`, `tests/deadline-warning.test.js` |
| #8 | P2 | **CLOSED 2026-10-10** (purged) | SEED | — | Re-checked for duplicate runs: two dedup layers (done/failed reaction, `processed-tasks.json` by `ts`), a `TASK:` marked processed before it runs (`tests/task-rerun-guard.test.js`), one poll sweep at a time (`tests/poll-reentrancy.test.js`), and every re-read skip logged (`describeSkipReason`). A resubmission is a new message and runs, as intended |
| #39 | P2 | **CLOSED 2026-11-08** (B20, purged) | B20 | M | Recording half B7 (`lib/task-work.js`); merge half `lib/merge-state.js`: each status query fetches the target repo's `main` into a bare cache under `$WORK_DIR/merge-check/` and asks `merge-base --is-ancestor` of each recent row's head. `what's queued` says merged / not on main yet / unknown. Guard `tests/merge-state.test.js` (real bare origin). A squash merge reads as not on main; nothing polls it yet (the loop, `docs/AUTONOMOUS-LOOP-DESIGN.md` part five) |
| #40 | P2 | **CLOSED 2026-10-10** (purged) | OA | — | Owner ran `git status --short --untracked-files=no` in `/bridge` on 2026-10-10: no output, so no tracked file is modified |
| #37 | P2 | Built B24 | — | S | Closes on the first HIGH digest seen in `#sqtools-ops` |
| #47 | P2 | Built B24 | — | S | `ASK: provider`; closes on the first branch pushed from the box |
| #66 | P2 | **CLOSED 2026-10-10** (B16, purged) | B16 | — | Observed live: `lib/main-watch.js` posted "`main` differs from the running bridge" once per new `main` sha (2026-10-05 08:25 and 17:17, 2026-10-06 08:17 EDT) |
| #80 | P2 | Built B25 | B25 | S | `activate` is a checklist session; closes on the first activation through it on the box |
| #51 | P2 | Built B24 for tracked files | — | S | `create` and `provider` push a branch; closes on the first branch pushed from the box |
| #52 | P2 | **CLOSED 2026-10-10** (purged) | OA | — | Owner ran `ASK: channels` on production 2026-10-10: 8 owned channels, 0 agent channels the bot is missing, 1 unowned (`#bot-memory`, put to the owner as a decision), 2 planned agents unresolved (storefront, marketing) |
| #53 | P2 | **CLOSED 2026-10-10** (B16, purged) | B16 | — | `#jester-agent` was created 2026-09-15 and the critique has posted there every Friday since (latest 2026-10-09 18:00 EDT) |
| #57 | P2 | PARKED 2026-11-08: eventually push to all repos; revisit once this repo is private (owner) | OD | S | Constraint 1 says "the bridge pushes nothing". At HEAD `cloneRepo` points `origin` at SSH and sets `core.sshCommand` to the bridge's own deploy key (`lib/clone-lifecycle.js:173-190`), so the executor pushes with the bridge's key |
| #59 | P2 | Report phase BUILT 2026-10-10; enforcement waits on data | B17 | M | `lib/claude-stream-watch.js` reports stalls and loops to `#sqtools-ops` and logs `[run-stats]` per run; nothing is stopped (owner: monitor first). Left: set thresholds from real runs, then `enforce` and remove turns (#15 folded in) |
| #67 | P2 | **CLOSED 2026-11-08** (B19, purged) | B19 | S | `node scripts/backlog-id-check.js` (`lib/backlog-id-check.js`) fetches `origin main` before a push and exits 1 when a number the branch files is already on `main` under another title, or was used there and purged; the executor contract requires it. Guard `tests/backlog-id-check.test.js`. Not taken: either scheme change (allocate-at-merge, collision-proof keys); the window left is a push followed by `main` moving before the merge |
| #58 | P3 | **CLOSED 2026-10-04** (B3, purged) | B3 | S | The adapter owns its deadline; timers cleared on `error`. `tests/llm-runner-deadline.test.js` |
| #60 | P3 | **CLOSED 2026-10-10** (moved, purged) | OD | — | Text moved to `docs/CAPABILITY-AND-ISOLATION-DESIGN.md` §9, so the shape survives the purge |
| #48 | P3 | **CLOSED 2026-10-04** (B4, purged) | B4 | S | Rule moved to `CLAUDE.md` → Local LLM (Ollama) provider |
| #21 | P3 | **CLOSED 2026-10-04** (B3, purged) | B3 | S | A logger that drops only `already_in_channel`, in `createWebClient()` |
| #29 | P3 | Feature, shape proposed 2026-10-10 | — | M | Owner wants it. Read-only scope already sees `List-Unsubscribe`; proposed: header-declared one-click links on rule-marked newsletters only, listed in `#email-monitor-agent`, sent only after the owner approves |
| #13 | P3 | **KEPT, not now** (owner 2026-10-10) | SEED | L | Wanted eventually so agents can interact with the server; not needed today. Build it after #27 |
| #14 | P3 | idea, bigger than written | SEED | M | Retro content is not persisted anywhere to draft from. Side finding: story-bot and social-media both declare `channel_name: social-media` |
| #15 | P3 | **CLOSED 2026-10-10** (folded into #59, purged) | SEED | — | Owner: turns should go away, replaced by an auto-scaling limiter. That is #59 |
| #16 | P3 | Feature, awaiting threads-or-channels | SEED | M/L | Owner asked for details 2026-10-10. Options put: one thread per task in the agent channel (recommended), or a channel per task (needs a narrow exception to never creating channels) |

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

**P1 — protects or unblocks the live deployment** (8)

- **#81** — [A bot post that quotes a task block runs as a task, with the allowlist skipped](#81-a-bot-post-that-quotes-a-task-block-runs-as-a-task-with-the-allowlist-skipped)
- **#82** — [A task with no repository, and every ASK: answer, runs inside the bridge's work folder](#82-a-task-with-no-repository-and-every-ask-answer-runs-inside-the-bridges-work-folder)
- **#83** — [The nightly security audit reviews no commits](#83-the-nightly-security-audit-reviews-no-commits)
- **#56** — [`npm test` fails intermittently inside jest's globalSetup — twice, unreproduced](#56-npm-test-fails-intermittently-inside-jests-globalsetup--twice-unreproduced)
- **#42** — [Every backup this system has lives on the box it backs up, and their liveness is checked by nothing](#42-every-backup-this-system-has-lives-on-the-box-it-backs-up-and-their-liveness-is-checked-by-nothing)
- **#41** — [The NAS is the single point of failure for every stack and every credential, and its exposure has never been established](#41-the-nas-is-the-single-point-of-failure-for-every-stack-and-every-credential-and-its-exposure-has-never-been-established)
- **#4** — [Replace HTTP polling with Slack Socket Mode (event triggers)](#4-replace-http-polling-with-slack-socket-mode-event-triggers)
- **#43** — [A flattened dispatch loses its fields — the connection for the fix exists, the command does not](#43-a-flattened-dispatch-loses-its-fields--the-connection-for-the-fix-exists-the-command-does-not)

**P2 — real gaps, no risk to the running process** (14)

- **#85** — [The secretary's morning briefing deliberates silently for 15 minutes and is refused by the model's safeguards](#85-the-secretarys-morning-briefing-deliberates-silently-for-15-minutes-and-is-refused-by-the-models-safeguards)
- **#78** — [SqTools alerts reach the secretary, but the owner cannot acknowledge, silence or be nagged about one](#78-sqtools-alerts-reach-the-secretary-but-the-owner-cannot-acknowledge-silence-or-be-nagged-about-one)
- **#68** — [The bridge image serves node only, for an estate that is one-third python — and it is not a config edit](#68-the-bridge-image-serves-node-only-for-an-estate-that-is-one-third-python--and-it-is-not-a-config-edit)
- **#4b** — [Config surface is undocumented and cross-stack infra is unowned — INVENTORY FILED 2026-09-14](#4b-config-surface-is-undocumented-and-cross-stack-infra-is-unowned--inventory-filed-2026-09-14)
- **#27** — [A task has write access to the entire live deployment, including every credential — recorded, undecided](#27-a-task-has-write-access-to-the-entire-live-deployment-including-every-credential--recorded-undecided)
- **#10** — [Split the god-files that break the repo's own 300-line rule](#10-split-the-god-files-that-break-the-repos-own-300-line-rule)
- **#5** — [Mid-task `ask_on_slack` capability](#5-mid-task-ask_on_slack-capability)
- **#37** — [`notifyOwner(msg, PRIORITY.HIGH)` goes nowhere and returns success](#37-notifyownermsg-priorityhigh-goes-nowhere-and-returns-success)
- **#47** — [A global provider switch must say what it changed, and must not flatten per-agent settings](#47-a-global-provider-switch-must-say-what-it-changed-and-must-not-flatten-per-agent-settings)
- **#51** — [A command that writes a tracked file is destroyed by the next pull, and every configuration-writing command shares it](#51-a-command-that-writes-a-tracked-file-is-destroyed-by-the-next-pull-and-every-configuration-writing-command-shares-it)
- **#57** — [Before the bridge is given a private-repo credential — the constraints, not the plan](#57-before-the-bridge-is-given-a-private-repo-credential--the-constraints-not-the-plan)
- **#59** — [The turn cap does two unrelated jobs — replace the cost half with stall detection and a wall-clock bound](#59-the-turn-cap-does-two-unrelated-jobs--replace-the-cost-half-with-stall-detection-and-a-wall-clock-bound)
- **#80** — [Activating an agent ignores its checklist, and a checklist tick proves nothing](#80-activating-an-agent-ignores-its-checklist-and-a-checklist-tick-proves-nothing)
- **#88** — [The secretary cannot tell the owner's important mail from the junk, and finds him no way out of it](#88-the-secretary-cannot-tell-the-owners-important-mail-from-the-junk-and-finds-him-no-way-out-of-it)

**P3 — nice to have / uncertain ROI** (5)

- **#86** — [What each agent's runs would cost is logged once per run and summed nowhere](#86-what-each-agents-runs-would-cost-is-logged-once-per-run-and-summed-nowhere)
- **#29** — [`gmail-unsubscribe` is a declared agent permission that no code implements](#29-gmail-unsubscribe-is-a-declared-agent-permission-that-no-code-implements)
- **#13** — [MCP server wrapper](#13-mcp-server-wrapper)
- **#14** — [Watercooler retro → LinkedIn draft](#14-watercooler-retro--linkedin-draft)
- **#16** — [Channel-per-task archive mode](#16-channel-per-task-archive-mode)

## P1 — Protects or unblocks the live deployment

### 81. A bot post that quotes a task block runs as a task, with the allowlist skipped
**Filed 2026-11-25,** from the security agent's own nightly reports (2026-11-12 to 11-25,
`#sqtools-ops`: "HIGH-1: Messages the bot posts itself can be run as tasks"), verified in
code at `d9b61ee`.
**Problem:** the poll loop lets a message posted by the bot skip `ALLOWED_USER_IDS`
(`bridge-agent.js:2360`, LOGIC CHANGE 2026-04-01, so scheduled tasks are not dropped), and
`isTaskMessage` matches `TASK:` anywhere in a message, in any case (`lib/task-parser.js:351`).
But the bot also posts text it did not write: email subjects and SqTools alerts in agent
channels, a task's output, a model's answer. A bot post carrying a line-anchored task block
would have run as that channel's agent. **Boring reading first:** no such run has been seen,
and most relayed text fails `parseTask`'s line-anchored labels, so the realistic outcome was a
refused task and a confusing error post; the class is still a full-tool task from outside
text in `#claude-bridge`, which is why it is P1.

**B32, 2026-11-25 — built.** `lib/bot-task-ledger.js`: every place that posts a task message
on purpose (the scheduler, `approve <id>` / `approve all`, `/dispatch`, the security
follow-up's skip-approval path) posts through `postBridgeTask`, which records the channel and
the ts Slack returned in `$WORK_DIR/bot-task-posts.json` (14-day retention; channel and ts
only, no text). The poll loop runs a bot-authored `TASK:` only when it is recorded
(`isBridgePostedTask`); it waits for posts still being recorded first, so the poll cannot read
one before its poster has written it. A refused bot post that parses as a real task is posted
to `#sqtools-ops` once; one that only mentions `task:` is logged. A bot `ASK:` still reaches
the conversation path. An unreadable ledger refuses every bot task and is reported once per
process (fail closed, loudly). A post that landed but could not be recorded is reported at
once. Guard: `tests/bot-task-ledger.test.js` (10 of its 18 tests fail against `d9b61ee`), whose
disk walk fails on any production `chat.postMessage` whose text is a task message
(`taskMessage`, `buildTaskMessage`, `composed.message`) outside the ledger, with a negative
control; it found the security follow-up site this item did not list.
**Left:** the guard sees task text only by those names; a new generator under another name is
caught only by its first scheduled run being refused and reported. Closes on the first
scheduled task observed running on the box after the deploy. **Corrected 2026-11-25:** that is the
07:00 `morning-briefing`, not the 01:00 audit, which since #83 runs in-process and posts no task
message, so it never meets the ledger. **Close sweep 2026-11-25** (box: self-deployed `7419c29` at 07:34 Toronto, `#sqtools-ops` "Update gate GREEN for 7419c29: 3659 passed, 0 skipped"; owner boot log: Joined 7/7, 5 scheduler jobs, Socket Mode started, Claude CLI check PASSED). Today's 07:00 briefing ran on `d9b61ee`, before the
ledger was deployed (the bridge started on `bb7d35e` at 07:10), so it does not count. Next: 2026-11-26 07:00.

**Priority:** P1 | **Effort:** Low | **Status:** built 2026-11-25 (B32); closes on the first scheduled task run after deploy

---

### 82. A task with no repository, and every ASK: answer, runs inside the bridge's work folder
**Filed 2026-11-25,** from the nightly audits of 2026-11-13 to 11-25, which report on
"`update-gate` (slack-agent-bridge), HEAD `d9b61ee` (detached)" and say the working copy may be
13 days old. Verified at `d9b61ee`: `processTask` starts with `let cwd = WORK_DIR`
(`bridge-agent.js:744`) and keeps it when there is no `REPO:`; `processConversation` passes
`cwd: WORK_DIR` (`:2162`). `WORK_DIR` holds every scratch and preserved clone, the update-gate
checkout, `task-queue.json`, `high-notices.json` and the merge-check cache, and a read-only
agent's file tools are confined to its cwd (`lib/agent-tools.js`), so that tree is what the
security, secretary and story agents could read. Not credentials: `.env` and the deploy key
are in `/bridge`, not `WORK_DIR`.

**B32, 2026-11-25 — built.** A no-repo task runs in its own `mkdtemp` directory, removed in
`processTask`'s finally; an answer runs in its own, removed in a finally around the call.
Guard: `tests/llm-scratch-cwd.test.js`, whose disk walk fails on any production `runLLM` /
`runWithFallback` call passing `cwd: WORK_DIR`, with a negative control.
**Left:** the nightly audit's own fix is **#83** (B33, merged in `bb7d35e`); this item covers the
cwd of no-repo tasks and answers. Closes on the first nightly audit after deploy that no longer reports on
the `update-gate` checkout.
**Close sweep 2026-11-25** (box: self-deployed `7419c29` at 07:34 Toronto, `#sqtools-ops` "Update gate GREEN for 7419c29: 3659 passed, 0 skipped"; owner boot log: Joined 7/7, 5 scheduler jobs, Socket Mode started, Claude CLI check PASSED). The 2026-11-25 01:01 audit still reported on `/tmp/bridge-agent/update-gate` (`d9b61ee`),
but it ran on `d9b61ee`, before this code. Next: 2026-11-26 01:00.

**Priority:** P1 | **Effort:** Low | **Status:** built 2026-11-25 (B32); closes on the first audit after deploy

---

### 83. The nightly security audit reviews no commits
**Filed 2026-11-25 (B33). Priority: P1. Status: BUILT on this branch; closes on the first
nightly report in the security agent's channel that reviews a repository's commits.**

**The defect.** The security agent's 01:00 job, `nightly-audit`, was a `TASK_TEMPLATES`
entry: a prose instruction ("Review all commits to monitored repos from the last 24 hours")
posted as a `TASK:` with no `REPO:`. The model got no clone and no git (since 2026-11-07 its
only tools were Read/Glob/Grep in its cwd), so every night's report said it could not review
the last 24 hours, or audited whatever happened to be in its cwd (the update-gate checkout, the cwd defect
#82). The code that CAN do it, `security-review.js` (a `--depth 100` clone and the 24-hour
diff via `lib/security-review-git.js`), was a host cron script whose runner died with the
Raspberry Pi; nothing has started it since. Evidence: the security agent's nightly posts,
read 2026-11-12 to 2026-11-25 (planning file `reports/backlog-batches-2026-11-25.md`;
point-in-time, Slack is not regenerable from a checkout).

**The fix (B33).** `nightly-audit` is now a `DETERMINISTIC_TASKS` entry
(`lib/agent-task-catalogue.js`) running `lib/nightly-security-review.js` in-process: code
clones each `REPOS` entry and reads the window's commits and diff; the model is given them
in the prompt and runs ONE turn with NO tools (an agent record with no permissions) in an
EMPTY temp cwd, both temp dirs removed in `finally`; `runLLM`, never `runWithFallback`. The
report posts in the security agent's channel; the `security_finding` bulletin and the
security-followup pipeline (CRITICAL/HIGH -> approval queue) are kept; every failure goes
to `#sqtools-ops`. `ASK: audit` runs it on demand. `security-review.js` shares the module
and stays as the manual entry point (owner DM + ops). Guard:
`tests/nightly-security-review.test.js` (real temp repository).

**Left, and why this is not `Closes`:** the box. Whether the security agent's clone of
each `REPOS` entry succeeds from the container (anonymous HTTPS for a public repo) and the
first 01:00 report's content are observable only after deploy. Check: the next morning's
post in the security agent's channel names a repository and its commit count, or says
"No commits in the last 24 hours".
**Close sweep 2026-11-25** (box: self-deployed `7419c29` at 07:34 Toronto, `#sqtools-ops` "Update gate GREEN for 7419c29: 3659 passed, 0 skipped"; owner boot log: Joined 7/7, 5 scheduler jobs, Socket Mode started, Claude CLI check PASSED). The 2026-11-25 01:01 audit was the old LLM template on `d9b61ee` ("I couldn't read the
commit history"); it predates this code. Next: 2026-11-26 01:00.

---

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

### 41. The NAS is the single point of failure for every stack and every credential, and its exposure has never been established
**BLOCKED — OWNER ACTION (off-repo).** The repo-side half landed 2026-09-15 (Step 7.9).
Everything remaining is on the appliance: the four exposure questions, then the Step 7
hardening order. Remainder for a branch: none.
**Filed 2026-09-15,** from the NAS hardening pass
([`docs/CONFIG-SURFACE-AND-REBUILD.md`](docs/CONFIG-SURFACE-AND-REBUILD.md) → Step 7,
which carries the full ordered procedure, the commands, and the per-item labels).

**The shape, in one sentence:** one QNAP TS-264 is simultaneously the production host
(SqTools — money and customer PII), the credential store (the `jt-agent` `env_file`'s 9
credential keys per Step 3, plus the repository deploy key and the Claude CLI's live OAuth
credential), and the backup target (#42). A compromise of the appliance is a compromise of
all three at once.

**The undone thing is a check, not a change.** Step 6 of the same document already
recorded that the host level is **owned by no repository**. Nobody has established whether
anything on this box is reachable from the internet — and that answer decides how much of
the rest matters. Four questions, in order, with the commands in Step 7.2: the router's
port-forward table; QTS **UPnP / myQNAPcloud Auto Router Configuration** (which punches
forwards on your behalf — a forward you never made is the one you never audit);
myQNAPcloud Link / DDNS (a relay is an inbound path no router table shows); and an
**off-LAN probe** from a phone on cellular against 8080/443/22/5001. Tailscale needs none
of them — it is outbound-only.

**Write the answers down, dated, in Step 7.** A "no" nobody recorded gets re-asked every
six months and eventually gets guessed at.

**Then the rest of Step 7, in its stated order:** accounts (disable the built-in `admin`
after a named administrator works, 2FA, IP Access Protection) → service surface
(Telnet off, SMB1 off, every unused service off) → Malware Remover and Security Counselor,
whose report against the *actual* firmware is worth more than any convention list → locked
snapshots as the fast-recovery layer. Two things in that pass are compromise checks rather
than hardening and should be done first: **unknown users, shares or scheduled tasks**, and
Malware Remover. Either coming back positive changes the task from hardening to incident
response.

**Also unowned: Supremo.** It is a remote-desktop path into the LAN that does not go
through Tailscale, so "access is via Tailscale" does not cover it. **Unverified:** whether
it starts automatically, whether access is fixed-password or one-time, and who else holds
that credential.

**Every QNAP menu path in Step 7 is an unverified lead** — menus move between QTS
releases. Confirm on the appliance, the same way `docs/EXECUTOR-CONTRACT.md` §2 treats a
supplied file:line.

**Repo-side half, landed 2026-09-15** (Step 7.9): the deployment definition now has an
off-box copy (`docker-compose.example.yml`) and the live file is gitignored so
`git clean -fd` cannot delete it (#26). The container-level narrowing shapes are written
out against the captured compose, commented, in that file — they belong to #27, not here.

**Priority:** P1 | **Effort:** Low to establish exposure; Low-to-Medium per hardening item.
**Risk:** Changing appliance settings is Medium — removing a forward or disabling a
service stops whatever used it, and locking yourself out of a NAS reached only over
Tailscale is a physical-access problem. Establish what uses a thing before removing it,
and verify the replacement administrator logs in before disabling `admin`.
**Status:** open — needs the NAS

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

### 43. A flattened dispatch loses its fields — the connection for the fix exists, the command does not
**BLOCKED — OWNER ACTION (off-repo).** The command exists — `/dispatch` was built
2026-09-15 and its four suites are green. Remainder is entirely Slack app configuration,
which lives in no repository: Socket Mode on, an app-level token with `connections:write`
in `.env` as `SLACK_APP_TOKEN`, the `/dispatch` command registered, Interactivity on, the
app reinstalled, then `docker compose up -d --force-recreate bridge`. Remainder for a
branch: none.
**Filed 2026-09-14** (derived: `git log -S'A flattened dispatch loses its fields' --reverse -- WORK-TODO.md` -> `3dacba8`).
Note this is the P1 `### 43.`; the P2 item that briefly shared the number was filed `d5b0c13`
and is closed and purged.
**Source:** three tasks on 2026-09-14 that ran with no repository and the default turn
budget, worked for ten to fifteen minutes each, and failed.
**Problem:** a dispatch is a Slack **message** whose first lines carry `TASK:`/`REPO:`/
`BRANCH:`/`TURNS:`/`INSTRUCTIONS:`. Slack flattens some pasted multi-line input onto one
line; the labels are then no longer at the start of a line, `REPO:` absorbs the rest of the
message, and the task clones nothing. `lib/task-parser.js` is not at fault — `FIELD_LABELS`
are uppercase and line-anchored by design, and refusing a non-canonical label rather than
silently downgrading the task is the correct behaviour. The loss happens in the
**transport**, before the parser sees anything, and no parser change can recover a field
the transport merged away.
**What already exists (2026-09-14):** `lib/slack-socket.js` — an additive Socket Mode
connection carrying slash commands, started after the poll loop is armed and never awaited,
with `SLACK_APP_TOKEN` documented and its absence handled as a normal state. It registers
**no command**; the seam is marked `THE COMMAND SEAM` in that file.
**Fix:** register a `/task` slash command (no Request URL needed in Socket Mode), attach
`onSlashCommand`, and open a modal with **separate** inputs for task / repo / branch /
turns / instructions. Five inputs cannot be flattened into one. On submission, build the
message the way `parseTask` reads it back — that generator→parser round trip is already
pinned in `tests/integration.test.js` and the new generator belongs in that pin — and reuse
`lib/git-identifiers.js`, `isUserAuthorized` and `lib/bridge-state.js` dedup rather than
re-deriving them. Step 6 of `docs/WIRING-AND-SEAMS.md` section 7 names the one open design
decision: post the assembled message to `#claude-bridge` and let `poll()` take it (one
intake path, one dedup owner, up to `POLL_INTERVAL_MS` of latency) versus calling
`processTask` directly (faster, second intake path).
**Blocked on an owner action the repo cannot take:** Socket Mode enabled in the Slack app,
an app-level token with `connections:write`, and `SLACK_APP_TOKEN` in `.env` (which needs
`docker compose up -d --force-recreate bridge`, not `restart`). Until then the connection
reports itself unconfigured on every boot and nothing else happens.
**Risk:** Low to the running bridge — the poll loop is not touched either way.

**Amended 2026-09-15 — the command exists; this status was stale.** `/dispatch` was built
on 2026-09-15 as three modules — `lib/dispatch-command.js` (handlers, ack ordering,
authorisation), `lib/dispatch-modal.js` (the five-input modal) and `lib/dispatch-message.js`
(the generator and its `assertRoundTrip`) — and the generator→parser round trip is pinned in
`tests/integration.test.js`. The name is `/dispatch`, not the `/task` proposed above. Step
6's open design decision was **decided**: it posts to `#claude-bridge` and `poll()` takes
it, one intake path and one dedup owner. Routing to the *invoking* channel instead is now
its own item, **#46**, with the two dependencies it turns out to have. What remains here is
only the owner action below.
**Regenerate:** `ls lib/dispatch-*.js && npx jest tests/dispatch-message.test.js tests/dispatch-modal.test.js tests/dispatch-command.test.js tests/dispatch-failure-paths.test.js`

**Re-checked 2026-11-07 — two of the owner steps are now observed done.** The owner-pasted boot logs of
2026-11-01 (`6e92313`) and 2026-11-02 (`c7aacfa`) both end with `[slack-socket] Socket Mode started (commands
only; the poll loop is unchanged).`, which `lib/slack-socket.js` prints only after a handshake with a
well-shaped `SLACK_APP_TOKEN`. So Socket Mode is on and the app-level token is in `.env`. **Not observed:**
the `/dispatch` registration, Interactivity, and the reinstall. A Slack search on 2026-11-07 for `dispatch`
found no message posted by the form, so there is no evidence the command has ever been used. Close on one
`/dispatch` submission that lands in `#claude-bridge` and runs.

**Priority:** P1 | **Effort:** Medium | **Status:** open ONLY on the owner action — connection landed 2026-09-14, command built 2026-09-15; Socket Mode, the app-level token, the `/dispatch` registration and Interactivity are still owner-side (CLAUDE.md, "ACTION REQUIRED on the Slack app")

---

## P2 — Real gaps, no risk to the running process

### 85. The secretary's morning briefing deliberates silently for 15 minutes and is refused by the model's safeguards
**Filed 2026-11-25. Priority: P2. Status: BUILT on this branch; closes after a week of 07:00
briefings in which none runs silent past the cap (or one is cut at the cap and reported).**

**The evidence (operator-supplied, 2026-11-25: `docker logs jt-agent` for both windows, and
the failure cards in `#sqtools-ops`).** On 2026-11-20 and 11-21 the `morning-briefing` run
(secretary, `tools: secretary: no tools`, prompt 2985 and 3186 bytes on stdin) was silent for
907 s and 805 s (`maxQuietMs`), took 3 turns, cost $2.65 and $2.63, and exited 1 with
"API Error: Opus 5.5's safeguards flagged this message ... Details: `[reasoning_extraction]`"
(request ids `req_011ChEAQ5xhpMRPyx1a2mNRt`, `req_011ChG45VYpA2HAcmmcbiLAX`). 11-24 went
silent the same way (835 s, stall alert at 07:10) and finished. A normal run is about 20 s,
1 turn, $0.06 (11-22, 11-23, 11-25). The coordinator's read of the task history puts the slow
runs at roughly every other day since 11-07 (11-08, 11-11 failed, 11-13, 11-15, 11-18, 11-20,
11-21, 11-24).

**What it does not track.** The SqTools alert subjects in the prompt for those mornings
(`agents/secretary/memory/sqtools-alerts.json`, pasted the same day) are ordinary: the bad
and good mornings carry the same kinds (automation digest, min-stock, logged errors; 11-22,
a fast morning, carried four "Database Connection Lost"). No email body reaches the prompt,
only SqTools subjects. The prompt itself is not recorded, so the trigger word, if there is
one, is unverified. The boring reading: the same kind of prompt, deliberated at length
nondeterministically.

**Why the prompt invites it.** The template asked for the weather, "any urgent emails or
messages from overnight" and holidays. The secretary's context (`buildSecretaryContext`)
carried none of them, and since 2026-11-07 her run has no tools. Nothing bounded the run: the
box's task deadline let it reach 917 s.

**The fix.**
1. `buildSecretaryContext` adds the weather and today's holidays and pet awareness dates
   (`buildDayFactsLines`, the same sources the morning digest uses), each bounded at 8 s and
   stated as unavailable when it fails.
2. The `morning-briefing` template asks only for those facts, says she has no tools, and
   says to name an empty section in one line.
3. `lib/agent-tools.js` `runDeadline`: a Claude run whose agent resolves to no tools has its
   deadline capped at `NO_TOOLS_TIMEOUT_MS` (default 5 min, `0` off), enforced in the
   adapter, so every no-tools caller (briefing, no-tools ASK answers, the nightly audit at
   about 93 s) is covered. A run with any tool keeps its caller's deadline. This is the
   wall-clock half of #59 for the runs where a tool loop cannot be the cause.
4. The model. The Claude adapter ignored `options.model`, so a definition's `llm_model`
   never reached the CLI and every claude agent ran on the CLI default (the refusal names
   it). The adapter now passes `--model` (`claudeModelArgs`, refusing a value not shaped
   like a model id), and the secretary declares `llm_model: claude-sonnet-5-5` (owner's
   question 2026-11-25: "do we need opus for our secretary?"). Every other agent declares
   no model and is unchanged.

Guard: `tests/morning-briefing.test.js` (the pre-#85 template is its negative control; the
cap is proven on the real adapter with a stub).

**Left:** observing the briefings on the box after deploy. **Close sweep 2026-11-25** (box: self-deployed `7419c29` at 07:34 Toronto, `#sqtools-ops` "Update gate GREEN for 7419c29: 3659 passed, 0 skipped"; owner boot log: Joined 7/7, 5 scheduler jobs, Socket Mode started, Claude CLI check PASSED). The 2026-11-25 07:00 briefing
(20 s, weather still "couldn't get a live forecast") ran on `d9b61ee`, before #85 (`d83f029`,
PR #109) was deployed at 07:19, so the week starts 2026-11-26.

### 78. SqTools alerts reach the secretary, but the owner cannot acknowledge, silence or be nagged about one
**Filed 2026-11-02,** by the change that built the intake (owner request 2026-11-02; the
requirements are the owner's of 2026-10-02, recorded under "Secretary email intake" in the
triage section above).

**Built in this item's commit (Addresses #78):** `lib/sqtools-alerts.js` recognises SqTools
mail (sender in `SQTOOLS_ALERT_SENDERS` and a `[SqTools]` subject) and classifies it from a
catalogue copied from SqTools' own subject templates (JTPets/SquareDashboardTool `0eef658`,
`utils/email-notifier.js` and its `sendAlert(` call sites). `lib/sqtools-alert-intake.js`,
run by `lib/email-check.js` on every successful fetch, takes those emails out of the generic
rules, records each once by Gmail id in `agents/secretary/memory/sqtools-alerts.json`, posts
new ones to the secretary's channel with what to do next, and reports a SqTools heartbeat
older than 26 h. The secretary's briefing context now carries the last day of alerts and
when the inbox was last read.

**What the generic rules were doing, observed in `#email-monitor-agent` 2026-10-13 to
2026-11-02:** every "Min Stock Auto-Adjustment" was flagged `urgent/high`, and every "Expiry
Discount Report" and "Job OK: …" was flagged `vendor_deal/high`, because the keywords
`urgent`, `discount` and `promo` occur in them. A routine report was the morning's only
"urgent" item.

**Remaining, in this order:**

1. **The three acknowledgements**, as buttons on the alert post: *silence* (this alert,
   for good), *nag* (re-post until acted on, on a schedule), *close for the day* (store-day
   key: `lib/time-format.js` `dayKey(date, STORE_TIME_ZONE)`). Every `action`/`review`
   record already carries `ack: null` for this. Buttons need Slack Interactivity, the same
   owner-side app step as #43; an `ASK: ack <id> silence|nag|close` verb in the command table
   does not, and could come first.
2. **"Orders not sent" does not exist as a SqTools email.** No `sendAlert(` call site in
   SqTools at `0eef658` is about unsent purchase orders, so there is nothing for the
   secretary to read. It is a SqTools change (a new MERCHANT alert), for SqTools' BACKLOG; not yet filed there.
   When it exists it arrives as `unrecognised` (surfaced for review, never dropped) until
   it is added to the catalogue. Cycle-count variance does exist: a "Cycle Count Report"
   with "Discrepancies Found" above 0 is classified `action`.
3. **Staff visibility**, later, waits on the capability design (#64, #65).

**2026-11-07 — item 1's verb half is BUILT (Addresses #78).** `ASK: ack` in `#claude-bridge`
lists the alerts waiting on the owner; `ASK: ack <id> silence|nag|close` records the decision
on the alert's `ack` field (`lib/sqtools-alert-ack.js`). `nag` re-posts the alert on inbox
checks at most every `SQTOOLS_ALERT_NAG_MS` (default 2 h) until silenced or closed; `close`
stops it for the Toronto day and a nagged alert resumes the next day. **Reading taken where the
requirement was silent, for the owner to confirm or change:** an alert nobody acknowledged is
posted once and never reminded (only `nag` reminds). The alert post now shows each alert's
short id and the verb. Guard: `tests/sqtools-alert-ack.test.js`. **Left in item 1:** the
buttons on the post (Slack Interactivity, owner-side, as #43), which would call the same
`applyAck`. **Unverified until deployed:** a real alert acknowledged from Slack.

**2026-11-07 — item 1's button half is BUILT (Addresses #78).** Each alert post carries a
row of Silence / Nag me / Close today buttons per alert that needs the owner
(`lib/sqtools-alert-buttons.js`), routed from the Socket Mode `interactive` seam by
`bridge-agent.js`, allowlist-gated, and recorded through the verb's own `handleAck`, so the two
cannot differ. The pressed row is replaced on the post by the outcome. **The owner settled the
open reading (2026-11-07):** an acknowledged alert is never re-sent, and acknowledgement is per
occurrence: a new email, or the next backup failure, alerts again even if an identical earlier
one was acknowledged. The key is the Gmail message id (`seen` and each record's `ack`); nothing
is keyed by subject or kind. Guard: `tests/sqtools-alert-buttons.test.js`. **Item 1 closes on
a real press:** buttons need Socket Mode and Interactivity on the Slack app (owner-side, the
same steps as `/dispatch`, #43), and no press has been observed. Items 2 and 3 remain.

**Unverified:** that the stripped body of a real Cycle Count Report carries the
`Discrepancies Found: N` text the classifier reads (the test body is synthetic, built from
SqTools' template). An unreadable body stays at `review`, never at "no discrepancies".

Regenerate the observed misfiling: search `#email-monitor-agent` for `[SqTools]`.

**Priority:** P2 | **Effort:** M | **Status:** intake built; acknowledgement verb and buttons built 2026-11-07, a real button press not yet observed

---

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

### 27. A task has write access to the entire live deployment, including every credential — recorded, undecided
**BLOCKED — OWNER DECISION.** The shapes are written out against the captured compose
(`docs/CONFIG-SURFACE-AND-REBUILD.md` Step 7.7) and the cheap ones are commented into
`docker-compose.example.yml`. **Accepting the risk explicitly is a valid outcome and closes
this item.** Until a shape is chosen there is nothing for a branch to build.
**Filed 2026-09-14,** from the deployment-topology capture
([`docs/CONFIG-SURFACE-AND-REBUILD.md`](docs/CONFIG-SURFACE-AND-REBUILD.md) → Step 0,
consequence 3, which carries the full list).

**Not a new exposure and not a regression** — this has been true since the container was
built. It is filed because it was the blast radius of every task this system runs and it
was written down nowhere, so no one was weighing it when deciding what a task may do.

**The asymmetry — CORRECTED 2026-09-20, see #75.** `/repo` (SqTools — PRODUCTION, money
and customer PII) is mounted read-only. That is a real containment boundary against
*writes* and the reason a bridge-side compromise, a prompt injection, or a plainly wrong
task cannot **damage** that system. **It must never be made read-write.** What the
sentence above originally implied and does not follow from `:ro` is that the tree is out
of reach: **`:ro` does not stop a read**, and the SqTools tree carries its own `.env` and
deploy key. The read direction is filed separately as **#75**; this item stays about the
write access to `/bridge`. `/bridge` has no equivalent: it is read-write, tasks run through the
Claude Code CLI with `--dangerously-skip-permissions` (a shell) as the mount's owner
(`uid 1000:100`), so a task can write `/bridge/.env` (the Slack token, the Gemini key, the
Google OAuth trio and refresh token, the Square access token, the httpSMS key),
`/bridge/.deploy_key`, `/bridge/docker-compose.yml` (including the `:ro` flag on `/repo`),
`/bridge/agents/agents.json`, `/bridge/CLAUDE.md`, `/bridge/COMMANDMENTS.md`,
`/bridge/.git` and `/bridge/.claude-home/` (the CLI's live OAuth credential).

**What exists today is an authorisation boundary and a convention, not containment:**
`ALLOWED_USER_IDS` on who may submit a task, the approval queue for anything
auto-generated, the turn cap and `TASK_TIMEOUT_MS`, branch protection on `main`, and the
executor-contract rule that work happens in a scratch clone. The first group decides *who*
may start a task; none of it constrains what a started task can reach.

**Stated where both audiences look (done 2026-09-14):** `docs/EXECUTOR-CONTRACT.md` §7
now says plainly that an executor is not sandboxed out of `/bridge`, only asked to stay
out, and lists what is writable; Step 0 consequence 3 carries the reviewer-facing version
and the reason the approval queue is load-bearing rather than procedural.

**Open — the owner's decision, not this file's.** Narrowing it is a deployment change and
the compose file belongs to no repository today (item #4b, Step 6). The shapes, unranked:
run tasks as a second uid that does not own the deploy directory; mount `/bridge`
read-only with a writable sub-path for state and `WORK_DIR` (interacts with item #25);
run tasks in a child container. Each costs something and one of them may be the right
answer; **accepting the risk explicitly is also a valid outcome** and is better than the
current state, which is that it was never considered.

**Regenerate** (on the NAS — not reachable from a checkout):
```bash
grep -n "volumes\|user\|working_dir" -A 3 /share/CACHEDEV1_DATA/jt-agent/docker-compose.yml
docker exec -u 1000:100 jt-agent sh -c 'ls -la /bridge/.env /bridge/.deploy_key; touch /repo/.wtest 2>&1'
```
The second confirms both halves at once: readable/writable on the left, permission denied
on the right.

**The shapes are now written out, 2026-09-15**, so the decision is a review rather than a
design exercise: `docs/CONFIG-SURFACE-AND-REBUILD.md` → Step 7.7 tables each one against
the captured compose with its verification and its honest cost, and
`docker-compose.example.yml` carries the cheap ones as **commented** blocks with a
`docker inspect` check each — log limits, `mem_limit`/`cpus`/`pids_limit`,
`no-new-privileges` + `cap_drop: ALL`. **None has been tested against the live bridge.**
Those three bound the damage; they do not close this item. The two shapes that would —
read-only `/bridge` with a writable sub-path, and a second uid or child container for task
execution — are recorded there as explicitly **not** one-line changes: the start command
runs `npm ci` into `/bridge/node_modules` and installs the CLI into `/bridge/.npm-global`,
so a read-only mount needs those and `WORK_DIR` moved first, which interacts with #25.

**The children that inherit every credential, recorded 2026-10-02.** Four sites pass the
whole process environment — the Slack token, the Gemini key, the Google OAuth trio, the
Square token, the httpSMS key — to a child that runs branch-influenced code:

| Site | Child |
|---|---|
| `lib/dependency-install.js:175` | the scratch clone's `npm ci`/`npm install` (scripts off since 2026-10-02, so no third-party code runs *at install*) or `python3 -m pip` |
| `lib/llm-adapter-claude.js:87` | the Claude CLI with `--dangerously-skip-permissions`, `cwd` = the clone |
| `lib/update-verifier.js:165` | the smoke suite (auto-update; not started, #17) |
| `lib/clone-lifecycle.js:249` | `git` in the clone |

Regenerate: `grep -rnE "env:\s*\{?\s*\.\.\.process\.env|env:\s*process\.env" --include=*.js . | grep -v node_modules | grep -v '/tests/'`.
That grep is a floor, not the set: a `spawn`/`spawnSync`/`execFileSync` with **no** `env`
option inherits the whole environment too, and there are 14 child-process call sites
(`grep -rnE "\b(spawn|spawnSync|execFileSync|execFile)\(" --include=*.js . | grep -v node_modules | grep -v '/tests/' | wc -l`).
Trimming any of them is this item's decision, not a side change — and trimming alone buys
little while the same process can read `/bridge/.env` from disk.

**Priority:** P2 | **Effort:** Low to accept and record; Medium to narrow.
**Risk:** Changing it is Medium — every narrowing shape can break task execution or the
push path; none of it should be attempted without a way to verify the bridge still runs.

**Status:** open (re-verified 2026-09-14; narrowing shapes written out 2026-09-15)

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
unchanged, so cutting it is Wave T's question, which waits on #44. `lib/integrations/holidays.js`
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

### 5. Mid-task `ask_on_slack` capability
**Filed 2026-09-13** (derived: `20dc049`). **Substance is older:** ancestor heading in the
2026-04-05 seed `4b6ee4a`.
**Source:** tomeraitz/claude-slack-bridge
**Problem:** Tasks run fully autonomously. If the model needs a decision mid-run it
guesses or aborts.
**Fix:** inject a tool into the task prompt that posts a question to the originating
thread and blocks on the reply; the bridge listens for the thread reply and resumes.
**Dependency (now explicit):** this assumes Claude Code is the executor — true again as
of 2026-09-13, since `processTask` runs through `runWithFallback` with `claude` as the
default provider for the bridge/code agents (`bridge-agent.js:741`, `agents.json`
`llm_provider: "claude"`). If those agents move to Gemini/Ollama (single-shot adapters,
no tool loop) this capability does not apply to them.
**Effort:** High — thread-reply listener, tool injection, per-task session state.
**Risk:** Medium — changes the execution model; must not break fire-and-forget.
**Priority:** P2 | **Effort:** High | **Status:** open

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

### 47. A global provider switch must say what it changed, and must not flatten per-agent settings
**Filed 2026-09-15,** from the provider-resolution pass. **Recorded before the feature is
built, because the failure is in the shape, not the code.**
**Problem:** `LLM_PROVIDER` is the global default, fourth in precedence behind the per-agent
env override and the registry (`resolveLlmProvider`, `lib/config.js:165`; the full
precedence and its provenance are now in `resolveAgentLlm`, `lib/agent-llm-resolver.js`).
Any future command that sets it — "put everything on ollama" — has two ways to be wrong:
1. **It reports nothing.** Eleven agents change behaviour and the operator has no record of
   what each one was on. Reverting needs the previous state, and the previous state was
   never captured.
2. **It flattens per-agent settings.** An agent pinned by `LLM_PROVIDER_<AGENTID>` or by its
   registry `llm_provider` must *keep* that pin: a global default is a default, and an agent
   that was explicitly set is not expressing a preference for "whatever the default is".
   Silently overriding it is the same defect as a clamped turn budget — a downgrade nobody
   was told about.
**Requirement, not a fix:** a global switch returns a per-agent before/after table with the
**source** of each value, and touches only agents whose resolved source is the global
default or the hard fallback. `resolveAgentLlm` already returns `provider_source` per agent
for exactly this; `ASK: agent status` renders it today.

**B24, 2026-11-09 — built (owner: "16: sure").** `ASK: provider <p> [id ...]`
(`lib/provider-switch.js`). Every definition now declares its own `llm_provider`, so the
global `LLM_PROVIDER` reaches no agent and switching it would change nothing; the verb edits
each definition's one `llm_provider:` line instead and pushes the result as a branch
(`lib/definition-branch.js`, #51). The reply lists every agent before and after with its
source; an agent pinned by `LLM_PROVIDER_<AGENTID>` is left alone and the variable named; an
agent already on the target is unchanged; a code agent moved off claude is flagged. Guard:
`tests/definition-branch.test.js`. **Close condition:** one switch branch observed pushed to
GitHub from the box (the push with the deploy key is proven only against a local bare repo).
**Priority:** P2 | **Effort:** Low, if built on the resolver | **Status:** built (B24); closes on the first branch observed pushed from the box

---

### 51. A command that writes a tracked file is destroyed by the next pull, and every configuration-writing command shares it
**Decided 2026-11-08 (owner): shape (a)/(c) as a branch** — "let it push a code fix to the
github? Which then can handle the deploy after it passes green?" Built 2026-11-09 (B24), see
the update at the end.
**Filed 2026-09-15.** **This is a class, filed after its third instance.** A built-in
command that changes configuration has exactly two places to write: a tracked file, which
`auto-update.js`'s `git reset --hard HEAD` discards on the next pull, or a gitignored
file, which no other workspace and no reviewer ever sees. Every such command has to choose,
and none of them has solved it — three have picked a side ad hoc and one of those three
was wrong.

| Command / writer | Writes | Survives a pull? | Visible in review? |
|---|---|---|---|
| `activate` / `deactivate` (`lib/agent-activation.js`) | `agents/shared/agent-activation.json` | **yes** (gitignored) | **no** |
| `ASK: create channel` → `ensureChannel()` | `agents/shared/channel-map.json` | **yes** (gitignored) | **no** |
| the removed `activateAgent()` in `lib/agent-registry.js` | `agents/agents.json` | **NO** | yes |
| a per-agent provider change | nothing — it is `LLM_PROVIDER_<AGENTID>` in `.env`, by hand | yes | **no** |
| `create` (part four, 2026-09-15) | `agents/<id>/agent.md` | **NO** | yes |

**Observed damage, not hypothesised.** `lib/agent-registry.js`'s own removal comment
records the tracked-file variant as having been destroyed twice. `docs/AGENTS.md` records
the same shape destroying a scheduled job's interval. `CLAUDE.md` records that
`docker-compose.yml` was one `git clean -fd` away from being deleted and is now gitignored
for exactly this reason (#26).

**The uncomfortable half:** the two that "survive" survive by being invisible. A workspace
whose agent set differs from its repository's, with the difference recorded nowhere a
reviewer reads, is the same defect as a lost write with the sign flipped — it is how the
running system and the tracked declaration drift without anyone being told.

**Shapes, none chosen:**
- *(a)* A command that writes a tracked file also commits and pushes it. Needs a git
  identity and a push credential in the bridge process, and makes `ASK:` a thing that can
  change `main` — a much larger blast radius than any command has today.
- *(b)* A command that writes a tracked file returns the **diff** and asks a human to
  commit it. Honest, cheap, and the only one that works with the deploy path as it is.
  `create` does this today by saying plainly that the file will be discarded.
- *(c)* Move every runtime-decidable field out of tracked files entirely, so the tracked
  file is a declaration and the local store is the whole state. This is the direction
  2026-09-15 already went (`default_status` + `agent-activation.json`), and (b) is the
  gap-filler for the fields that cannot move — a role, a system prompt, a `target_repo`.

**Do not fix this by adding a fourth store.** The cost of the current mess is three
mechanisms; a fix that adds a fourth is not one.
**Priority:** P2 | **Effort:** Low for (b) per command; High for (a)
**Risk:** (a) is the only one that can push to `main` and should not be attempted before #17
**Status:** built for tracked files (B24); closes on the first branch observed pushed from the box

**B24, 2026-11-09 — built for tracked files.** `lib/definition-branch.js` clones `main`,
writes the changed files (only under `agents/`), commits, pushes a NEW branch (never `main`,
never forced) and confirms it with `ls-remote`. `create` (and #47's `provider`) use it and
write nothing into the running checkout. That also removes a defect found while building it:
an untracked `agents/<id>/agent.md` left in the deploy tree would make the self-deploy's
`git merge --ff-only` refuse the commit that adds the same file. The owner merges the branch
and the update gate deploys it, so this is (a) without `main`: no command can change `main`.
The gitignored writers (`activate`, the channel map) are unchanged and remain invisible to
review; that half is the state design's (STATE-AND-MEMORY-DESIGN.md). **Close condition:** a
branch observed pushed from the box with the deploy key.

---

### 57. Before the bridge is given a private-repo credential — the constraints, not the plan

**Filed 2026-09-20** (this working session; no prior heading — `git log -S'Before the bridge is given a private-repo credential' -- WORK-TODO.md` returns only the commit that adds this item).

**Priority:** P2 | **Effort:** design record now; the work is gated on a decision that has not been taken | **Status:** OPEN — constraints recorded, nothing proposed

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

**Related, not duplicated:** **#20** records that `MAX_TURNS` names four different quantities
and that the env var is dead config. That is a naming/wiring defect; this item is about what
the ceiling should *be*. Both touch `lib/task-parser.js`; neither subsumes the other.

**Not decided here:** the value of N, the wall-clock bound, or what counts as a "checkpoint".

**Observed 2026-11-08 (owner paste from the NAS, point-in-time; regenerate with `docker logs --since 168h jt-agent 2>&1 | grep "\[run-stats\]" | tail -40`):** 8 runs since the 2026-11-07 recreate (secretary 3, security 2, story-bot 2, bridge 1). Seven finished in 6-25 s with a longest quiet gap of 9.1 s or less. One secretary run was quiet for 810,827 ms (about 13.5 min) with 0 tool calls and 2 turns, raised the stall alert, and still exited 0 after 834.9 s: a 10-minute stall cut-off in enforce mode would have killed a run that succeeded. No loop: the longest repeat of one tool call was 1. Total cost about $0.49. No long code task is in the sample, so `TASK_LIMITER_MODE` stays `report` and no threshold is set from this; re-sample after a week that includes one.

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

## P3 — Nice to have / uncertain ROI

### 86. What each agent's runs would cost is logged once per run and summed nowhere
**Filed 2026-11-25. Priority: P3 (owner: "worth tracking ... but not a priority").
Status: BUILT (B40, 2026-11-25); closes when `ASK: runs` on the box shows runs recorded after the deploy.**

**B40, 2026-11-25 — built.** `lib/run-stats-store.js` keeps one record per Claude run
(`$WORK_DIR/run-stats.json`, 30 days, 5000 runs) from the one write site in
`lib/llm-adapter-claude.js`; the `[run-stats]` log line is unchanged. `ASK: runs [days]`
(`lib/run-stats-report.js`, default 7, max 30) reports per agent: runs, failed runs,
estimated cost, turns, p50/p95 duration, longest and p95 quiet gap, longest repeat, stall
and loop alerts, then cost per Toronto day, and says the cost is an API-price estimate.
Per-run records, not `lib/llm-metrics.js` day sums, because a p95 needs each run. Guard:
`tests/run-stats.test.js` (the real adapter with a stub binary writes the record).
**Left:** the optional weekly line; runs before the deploy exist only in the container log.

**2026-12-06 — the weekly line is built.** `lib/run-stats-weekly.js`, checked by
`lib/background-watches.js` every `RUN_STATS_WEEKLY_CHECK_MS` (default 1 h, `0` off): on
Monday from 08:00 Toronto the 7-day `runs` report is posted to `#sqtools-ops`, once a week
(the week recorded in `$WORK_DIR/run-stats-weekly.json` only after the post landed, so a
restart does not post twice and a failed post is retried). Guard:
`tests/run-stats-weekly.test.js`. Nothing is left to build; the close is the box observation.

Every Claude run logs `[run-stats]` with `costUsd` (the CLI's `total_cost_usd`, an
API-price estimate; billing is subscription usage through `CLAUDE_CODE_OAUTH_TOKEN`, so it
is not an invoice) and `numTurns` (`lib/claude-stream-watch.js`). Nothing keeps it: it lives
only in the container log. #85 is how it was noticed: two failed briefings logged about $2.63
each against a normal $0.06.

**Wanted:** a per-agent, per-day rollup of estimated cost, turns and wall time, kept the way
`lib/llm-metrics.js` keeps verdicts (day buckets, retention), readable by a command and
optionally a weekly line. Say plainly that it is an estimate. Grep first: `lib/llm-metrics.js`
already buckets per agent per day and is the likely owner.

### 29. `gmail-unsubscribe` is a declared agent permission that no code implements
**BLOCKED — OWNER DECISION.** Drop the permission and the three rules-file keys as
aspirational, or implement it — which means a write scope, a consent flow and an
irreversible outbound action on a keyword match. The item says so itself: *decision, not
work*. Until it is made there is nothing for a branch to build.
**Filed 2026-09-14,** from the same trace as #28.

The email-monitor agent declares `permissions: ["gmail-read", "gmail-unsubscribe"]` and a
note reading "Can click unsubscribe links in emails marked as ignore/newsletter"
(`agents/agents.json`). Its retired prose task template told the model to "Process any
safe unsubscribe requests" (`lib/agent-scheduler.js`, `check-inbox`, removed 2026-09-14).
`agents/email-monitor/memory/rules.json` carries `auto_unsubscribe`,
`auto_unsubscribe_list` and `unsubscribe_log` keys.

**Nothing implements any of it.** Regenerate:
```bash
grep -rn "unsubscribe" --include='*.js' . | grep -v node_modules | grep -v '/tests/'
# -> only the rules-file keys, keyword lists, and one task-decomposer regex. No action.
grep -rn "gmail\..*\(send\|modify\|trash\|delete\)\|messages\.\(send\|modify\|trash\|delete\)" \
  --include='*.js' lib/ *.js | grep -v node_modules   # -> nothing
```
The only OAuth scope requested anywhere is `gmail.readonly`
(`lib/integrations/gmail.js:83`), so even if a caller existed the token could not do it.

This is a **capability claimed in the registry that the system does not have** — the same
class as CLAUDE.md overselling task decomposition (`docs/WIRING-AND-SEAMS.md` §3). It is
filed rather than fixed because the resolution is a choice: drop the permission and the
three rules-file keys as aspirational, or implement it — which means a write scope, a
consent flow, and an irreversible outbound action taken on the strength of a keyword
match. The second is a much larger decision than it looks.

**Related, and deliberately not merged into this item:** the `denied` list on the same
agent (`gmail-send`, `gmail-delete`, `gmail-archive`) is likewise enforced by nothing —
no code reads `permissions` or `denied` at all
(`grep -rn "\.permissions\|\.denied" --include='*.js' . | grep -v node_modules | grep -v '/tests/'`
-> nothing). That is a broader finding about the
registry's permission model and belongs in its own item if it is ever acted on.
**Priority:** P3 | **Effort:** Low to remove; High to implement | **Status:** open — decision, not work

---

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

**Priority:** P3 | **Effort:** Low-Medium | **Status:** aggregation built 2026-11-07; close on the first Friday draft that uses it

---

### 16. Channel-per-task archive mode
**Filed 2026-09-13** (derived: `20dc049`). **Substance is older:** ancestor heading in the
2026-04-05 seed `4b6ee4a`.
**Idea:** for long-running/high-value tasks, auto-create a dedicated channel, post all
I/O there, archive on completion.
**Effort:** High. **ROI:** probably only audit/compliance.

**Priority:** P3 | **Effort:** High | **Status:** open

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
