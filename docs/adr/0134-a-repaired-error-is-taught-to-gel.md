# 0134. A repaired error is taught to GEL

Status: proposed, 2026-12-30. The owner asked that GEL repairs the errors in Traces by itself, that what was repaired by hand is taught to it, and that this is written down. Extends [ADR 0048](0048-a-bug-travels-from-traces-to-a-merged-fix-by-itself.md), [ADR 0081](0081-an-error-from-traces-is-settled-only-when-it-stays-away.md) and [ADR 0126](0126-gel-repairs-what-was-repaired-by-hand.md).

## Context

On 2026-12-30 four error groups waited in Traces. The scheduled task that repairs them had not run since 2026-12-28, so they were repaired by hand:

| Repository | Cause | Repair |
| --- | --- | --- |
| Ranker | a view that had not changed was parsed again and again, over the CPU limit | [awesome-github-repos#215](https://github.com/flisk-sh/awesome-github-repos/pull/215) |
| Voto | the model's answer had no room, or was empty | [voto#63](https://github.com/flisk-sh/voto/pull/63) |
| Chat | a key event without a `key` | [chat#1272](https://github.com/flisk-sh/chat/pull/1272) |
| Translate | no bug: a daily limit that Traces took for one | [traces#119](https://github.com/flisk-sh/traces/pull/119) |

Three things stood out:

- **The fix list says nothing about what is known.** Each error starts from zero, also when the same words had a known cause before.
- **A fix in a renamed repository was not seen.** Traces still says `flisk-sh/ranker`, GitHub says `flisk-sh/awesome-github-repos`, and Trace watch compared the two names. It would have sent the fixer after a repaired error again.
- **How to teach GEL was in ten ADRs and nowhere as one way.** `docs/adding.md` lists the files, not when a lesson is a test, a check, a fixer or a line in a guide.

## Decision

1. **A line of the fix list names a known mistake.** `lib/trace-known.mjs` has fixed patterns for the words of JavaScript, Cloudflare and our own apps. Only the name is published. The row with that name in [docs/trace-groups.md](../trace-groups.md) has the usual cause and repair. It is a hint: the task still has to see the mistake itself.
2. **`event-key` is a new check with a fixer.** `e.key.length` becomes `e.key?.length` in a function that handles keys. It was in two repositories, and the repair changes nothing for an event that has a key, so it merges on green. A text that goes into a variable or a call is left for a person: without a key it would throw there, where the check no longer looks.
3. **A fix counts when its branch is in the repository that it asks to change**, whatever that is called now. A fork still does not count.
4. **[docs/teaching.md](../teaching.md) is the one way from a mistake to a lesson**, and it says what to teach before a provider is added.

## Alternatives

- **A model in GEL that reads each error.** Rejected: GEL calls no model, and the text of an error is partly a stranger's.
- **A fixer for each of the four.** Rejected: where to keep a parsed copy, or how long an answer may be, is different in each app. A rule would guess. Those two are rows in the guide.
- **Send the pattern's match along with the name.** Rejected: it would publish an error's text.
- **Correct the repository's name in Traces only.** It helps until the next rename.

## Consequences

- GEL does not repair every error alone. A mistake with one right repair is repaired by rule, before it is an error. The rest needs the scheduled task, which reads the guide. When that task does not run, those errors wait, as they did for two days.
- What is a choice about money, a limit or a promise still goes to the owner.
- A name can be wrong: other causes use the same words. The guide says so.
- `event-key` does not see `const { key } = e` or a script inside an HTML file.
- Core has 98 of its 100 checks.
