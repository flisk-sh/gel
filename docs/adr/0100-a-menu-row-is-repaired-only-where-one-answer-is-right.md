# 0100. A menu row is repaired only where one answer is right, and a new menu is compared with the old one

Date: 2026-12-27. Status: accepted by the owner on 2026-12-27 as steps 4 and 5 of [ADR 0097](0097-a-menu-is-judged-by-its-rows-and-by-its-states.md). This records how they are built.

## Context

[ADR 0097](0097-a-menu-is-judged-by-its-rows-and-by-its-states.md) lets GEL repair a side menu on two sites and stop a change to the shared menu that breaks one. It left two questions open: which rows may be changed without a person, and what counts as broken on a site whose menu has a fault already.

## Decision

1. **Five faults are repaired**, because the house or the file itself has the only answer: the picture of the site next to its name, another picture on a word that has its own ("Deploy" has the boat), no picture on such a word, another name for the link to learn.flisk.si, and a missing link to the terms or the privacy page.
2. **Everything else stays a finding** and is listed in the pull request. A row such as "Name requests" needs a picture that somebody chooses.
3. **The repair and its test come in one commit.** The producer `menu` is in `ADDS_BEHAVIOUR` of the guard `tests-with-change`, so a repair without a test is red ([ADR 0037](0037-a-change-to-what-a-visitor-gets-brings-its-test.md)). A portal without a test to write beside is left alone, and the pull request says so.
4. **Trends and Ship come first.** Another site is added to the list after its result was looked at in a browser.
5. **A new shared menu is compared with the copy that the site has**, row by row and in each state (`--new-only --fail` of `scripts/menu-watch.mjs`). A fault that was there before does not hold back a change that has nothing to do with it. The daily `Menu watch` still reports it.

## Alternatives

- **Let a model choose the missing pictures.** The answer would differ from run to run, and nobody would see why.
- **Repair all seven sites at once.** A wrong repair would be on every site before anyone had looked at one.
- **Turn red on every fault.** One old fault on one site would block every change to the shared menu.

## Consequences

- A site that wants another picture on purpose writes `gel:menu-ok <reason>` in the file.
- The list of sites is in code (`FIRST` in `lib/batch/menu.mjs`), so adding one is a pull request.
- Comparing takes two builds of each site, so the check on a change to the shared menu takes about twice as long as the daily look.
