# 0105. A fix says what keeps its mistake away

Date: 2026-12-28. Status: accepted, as the first half of step 3 of [ADR 0102](0102-a-level-is-earned-and-a-mistake-seen-twice-becomes-a-rule.md). The owner asked for all of its steps.

## Context

In two weeks seven repositories got 225 fixes. 96% brought a test, and up to 75% changed a file that another fix had just changed. A test holds one case. Nothing says what kind of mistake it was, so nobody can see that a kind came back, or that it came back in another repository.

## Decision

The description of a fix has two lines:

```
Mistake: list-read-one-page
Keeps: rule unread-page
```

- **`Mistake:`** is the kind, in words with dashes, not the place. The same kind has the same words everywhere.
- **`Keeps:`** is one of five steps, from weak to strong: `test`, `test of its kind`, `rule <GEL check>`, `fixer <name>`, `shared <file>`. The second time a kind is seen, the fix goes a step further down.
- The check `mistake-kept` asks for them on a pull request that fixes product code. It belongs to the Flisk house: a stranger did not agree to these lines. It reports, as every new check ([ADR 0086](0086-a-new-check-reports-until-somebody-asks-for-more.md)).
- The block of principles in `AGENTS.md` of every repository tells it to the agents, who write most fixes.

The second half comes next: GEL counts the kinds over all repositories and puts one seen twice on the fix list. It needs some lines to count first.

## Alternatives

- **A label on the pull request.** It needs a right to write labels in each repository, and a list of labels that somebody keeps.
- **A model that reads each fix and names its kind.** Paid on every fix, and two runs give two names.
- **A file with the kinds in each repository.** Every fix would conflict with the next.

## Consequences

- Two lines more for each fix. A wrong kind is not caught here; it shows when the kinds are counted.
- GEL's own fixes are left out: a rule already made them.
