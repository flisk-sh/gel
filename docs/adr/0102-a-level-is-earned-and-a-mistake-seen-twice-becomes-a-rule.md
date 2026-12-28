# 0102. A level is earned, and a mistake seen twice becomes a rule

Date: 2026-12-27. Status: accepted by the owner on 2026-12-28, with the recommended [choices](#choices). It was merged as 0097, a number another decision had already taken. Built: step 5, by [ADR 0103](0103-what-the-best-sites-have-goes-on-the-fix-list.md), step 1, by [ADR 0104](0104-gel-says-what-holds-up-and-analytics-works-out-the-level.md), step 3, by [ADR 0105](0105-a-fix-says-what-keeps-its-mistake-away.md) and [ADR 0106](0106-a-mistake-seen-twice-goes-on-the-fix-list.md), step 4, by [ADR 0107](0107-a-new-check-finds-the-mistake-it-was-made-for.md), step 6, by [ADR 0108](0108-gel-reads-the-size-of-a-change-from-its-diff.md) and [ADR 0112](0112-a-major-change-waits-for-the-owner.md), step 7, by [ADR 0109](0109-an-experiment-has-an-end-date.md), step 2, by [ADR 0110](0110-a-product-says-when-somebody-is-finished.md), and step 8, by [ADR 0111](0111-a-warning-ends-in-block-or-out.md). Builds on [ADR 0082](0082-guards-are-split-into-core-and-house.md), [0085](0085-a-value-that-several-repositories-share-is-checked-against-one-list.md) and [0086](0086-a-new-check-reports-until-somebody-asks-for-more.md).

## In short

The owner asked three things: how a mistake that was found once stops coming back, which of the 100 projects are gold, and how strict a patch, a minor and a major change should be.

1. **A model may find a mistake. Only a rule may remember it.** The second time a kind of mistake is seen, it becomes a check that runs on every pull request.
2. **A level is earned.** GEL works out gold, silver or experiment every night from use and health. Nobody types it in.
3. **GEL reads the size of a change from the diff**, and the size decides the gates.

## Context

### Fixes have tests, and the same places still break

Measured on 2026-12-27: the commits on the default branch of chat, flisk-cli, platform, fleet, pages, search and learn since 2026-12-13 whose title starts with "fix" and that change code.

| | Number |
| --- | --- |
| Fixes | 225 |
| that came with a test | 215 (96%) |
| that changed a file another fix had already changed in those two weeks | 169 (75%) |

So "test it" is done. The test holds one case in one repository, and the kind of mistake is written down nowhere. The 75% is an upper limit: a few large files, such as chat's `src/loop.js` with 20 fixes, are touched for many reasons.

### GEL already shows both ways it can go

![Two mistakes: one became a rule, one only had a warning](0102-two-mistakes.svg)

- [`unread-page`](../../guards/unread-page/check.json) came from one review comment. 17 hours later it had led to [chat#1221](https://github.com/flisk-sh/chat/pull/1221) and [flisk-cli#1412](https://github.com/flisk-sh/flisk-cli/pull/1412). Run on the code before those fixes it reports 1 and 3 places, and on the code after them none.
- `js-regex-backtracking` has existed since 2026-12-19. On 2026-12-24 and 25 five pull requests in chat fixed slow texts by hand (#1176, #1177, #1178, #1179, #1182). In four of them the rule had findings that the fix removed. It only warned.

**Only warning is the normal case.** [Cilytics](https://cilytics.flisk.si/data.json) shows 4,254 open findings in the public repositories, all at the level `report`. A guard moves to `block` after 5 judged findings, and [the file of judged findings](../gel-labels.json) has 15 lines for all guards together.

### Nothing says which project is which

- `status` in `docs/gel.json` is typed in by hand. Of 118 public repositories 64 say `active`, 15 `production`, 24 `experimental`, and 15 say nothing. No number stands behind the word.
- 21 repositories have a North Star. 11 meet it, 5 miss it and 5 have not measured it. **None of the 11 counts a person.** They count seconds, bytes, pixels, or defects caught. A product that nobody uses can meet its North Star.
- 31 of the 118 have a version tag. The others go live with every merge, so gates tied to a version number would miss most of them.

## Decision

### 1. Levels

![The levels and what moves a product between them](0102-levels.svg)

| Level | In plain words | GEL needs to see |
| --- | --- | --- |
| **Gold** | People use it every week, finish what they came for, and it holds up | 25 people a week from outside, four weeks in a row; finished jobs in each of those weeks; it holds up |
| **Silver** | It works, and some people use it | 10 people in 30 days, on at least 8 different days; it holds up |
| **Experiment** | We are trying it | An end date, at most 60 days away |
| **Retire** | It did not work out | The end date passed. GEL asks, and the owner decides |
| **Part** | Not a product: a library, template, example or internal tool | It holds up. It is not counted as a product |

**"It holds up"** means: the default branch is green, at most 10% of its commits had a red run in 30 days, the site watch found no fault, and no finding that blocks is open.

- **What GEL cannot measure is not proven.** A product without a visitor count is an experiment, however good its code is.
- **A level falls after two weeks below the line**, so one bad day changes nothing.
- **`status` stays, as what the owner wants.** Where it says `production` and the level is experiment, that difference is the finding.
- **Visitor numbers stay private**, and so do the levels until the owner publishes them.

### 2. The size of a change decides the gates

![Patch, minor and major, and the gates of each](0102-gates.svg)

| Size | GEL sees it by | Gates on top of "always" | Goes live |
| --- | --- | --- | --- |
| **Patch** | nothing below applies | none | by itself |
| **Minor** | a new route, page, command, button or dependency | opened on a phone and a desktop, each new button pressed, `/code-review high`; for gold an agent uses it first | by itself |
| **Major** | sign-in, money, personal data, a dropped table or column, a removed route, command or API field, a commit marked breaking | all of minor, a person tries it, the way back is tried first, a note for users | after the owner's yes |

- **Always, for every size:** no leaked key, tests pass, and a fix says what keeps the mistake from coming back.
- **The author can raise the size, never lower it.** A number chosen by the author would be "patch" every time.
- **An experiment skips the minor gates**, except where it touches sign-in, money or personal data: those are major everywhere. That is how it stays quick to try things.
- Repositories with version tags use the same size for the next version, as [`lib/auto-release.mjs`](../../lib/auto-release.mjs) does today for GEL.

**One difference from what the owner asked.** Patches get no extra gates, but they are not free of rules: the 225 fixes above are patches, and that is where the mistakes come back.

### 3. A mistake seen twice becomes a rule

![Before: a finding ends as one fix. After: it ends as a rule](0102-loop.svg)

A fix says in its pull request what keeps the mistake away:

```
Mistake: list-read-one-page
Keeps: rule unread-page
```

There are five ways to keep it away, from weak to strong. The second time a kind is seen, the fix has to go one step further down.

| Step | What | Example |
| --- | --- | --- |
| 1 | A test of this case | the certificate of one course shows no "undefined" |
| 2 | A test of all of its kind in the repository | no lab has a check that cannot fail ([learn#215](https://github.com/flisk-sh/learn/pull/215)) |
| 3 | A GEL check, in all repositories | `unread-page` |
| 4 | A GEL fixer: it repairs itself | `docker-hardening`, 33 merged in 30 days |
| 5 | It cannot happen: one shared source | `flisk-session.js` |

- **Twice in one repository asks for step 2, in two repositories for step 3.** The second is the rule ADR 0082 already has for a new check, so its limit of 100 checks holds.
- **Replay.** A new check has to find the mistake in the commit before the fix and say nothing on the commit after it. Both commits are named on its card, and `gel selftest` runs them.
- **A warning has an end date.** After 14 days as `report`, a check with 5 judged findings of which 95% were right blocks *new* findings; the old ones go into the baseline. With too few it stays for one more round, and then the monthly report ([ADR 0090](0090-a-monthly-report-names-the-checks-that-may-go.md)) proposes to remove it. Whoever wrote the check does not judge it ([ADR 0035](0035-what-gel-does-not-automate.md)).

**What agent testers are for.** Mara and Zeno, and every other model that looks once, find mistakes. Each complaint is written as a `Mistake:` like any other. Where no rule can judge, such as "this question is confusing", their judged examples are kept in the repository, and only text that changed is asked about again.

### 4. One question replaces the North Star of a product

> How many people finished what they came for this week?

Each product names one event in `docs/gel.json`: a page went live, a course was passed, a place was found. Analytics counts it. The numbers in seconds and bytes stay as tests of speed and stop being the headline. The [North Star of the organisation](https://github.com/flisk-sh/.github/blob/main/docs/NORTH_STAR.md) does not change: it already counts projects in use.

### 5. What GEL does alone

![What exists and what is new](0102-parts.svg)

| GEL does it alone | A model writes, GEL checks | The owner decides |
| --- | --- | --- |
| works out the level every night | the fix, with its test | what is retired |
| reads the size and sets the gates | a new check, proven by replay | a major change |
| counts how often a kind was seen | the test for all of its kind | the limits in this ADR |
| merges patch and minor on green | | going back from block to report |

No new cloud task: the one that repairs red branches also takes "seen twice" ([ADR 0040](0040-fewer-jobs-and-none-that-stops-unseen.md)).

## Order

One pull request each, and each is of use alone. Impact × confidence × ease, 1 to 10, all estimates.

| Step | Phase | I | C | E | ICE | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| 1. The level of every product, every night | P0 | 9 | 8 | 7 | 504 | [status is typed by hand](../../house/flisk/status-declared/index.mjs) |
| 2. One "finished" event for the products nearest to gold | P0 | 9 | 7 | 7 | 441 | [the headline numbers count no people](https://cilytics.flisk.si/data.json) |
| 3. `Mistake:` and `Keeps:` on a fix, and the record of kinds | P0 | 9 | 8 | 6 | 432 | 169 of 225 fixes |
| 4. Replay for a new check | P0 | 8 | 9 | 6 | 432 | tried by hand on `unread-page`, above |
| 5. The site watch opens pages at phone width too | P1 | 7 | 8 | 7 | 392 | [it looks at 1280 pixels only](../../lib/site-watch.mjs); 8 of the fixes in chat and fleet were about phones |
| 6. Size from the diff, first as a line in the report | P1 | 8 | 7 | 5 | 280 | [`nextVersion`](../../lib/auto-release.mjs) reads titles only |
| 7. End dates, and the question to retire | P1 | 7 | 7 | 5 | 245 | 24 experiments, none with an end date |
| 8. A warning ends in block or out | P1 | 8 | 7 | 4 | 224 | 4,254 open warnings, 15 judged |

## Choices

| Choice | Recommended | Instead |
| --- | --- | --- |
| The line for gold | 25 people a week for four weeks, and finished jobs | 100 a week: a stronger word, and further away |
| Names | Gold, silver, experiment, retire | Production, active, experimental, archived: the words of `status`, which already mean something typed by hand |
| Major changes | wait for the owner | an agent tries them: quicker, but sign-in and money are the owner's |
| Experiments | end after 60 days | no end date, as today |
| Who sees the levels | the owner only, until they say otherwise | a public page at once |

## Alternatives

- **More agent testers.** They find new kinds of mistakes, which rules cannot. But each run costs a model, gives another answer the next day, and remembers nothing.
- **A model as the judge on every pull request.** There were about 4,300 merges in one week. It would be slow and paid, and two runs can disagree.
- **Strict gates for everything.** Then experiments stop, and people learn to go around the gates.
- **Gates tied to the version tag.** 87 of 118 repositories have none.
- **A score from 0 to 100 for each project.** It looks exact and hides the reason. A level with "what is missing" says what to do next.

## Consequences

- No product has a counted "finished" event yet, so gold starts empty. Step 2 fills it.
- A fix costs its author two more lines, and the second one of a kind costs a real check.
- Some checks will be wrong at first. The baseline and the 95% line keep them from blocking old code.
- Visitor counts include robots that look like people. The rule "on 8 different days" removes the worst spikes, not all of them.
- To take it back: set the new checks to `off` in the house. Levels are only a page.
