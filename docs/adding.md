# Adding things to GEL

This page lists the files. Which piece a mistake needs, and how to prove it, is in [teaching.md](teaching.md).

Run tests with real Node (`node --version`; the `node` on PATH may be Bun): `npm test`.

## A guard

A new or stricter check is its own check in a guard, and it reports until a repository names it ([ADR 0089](adr/0089-a-guards-name-stands-for-its-checks.md)). It needs a reason and room ([ADR 0082](adr/0082-guards-are-split-into-core-and-house.md), part 4): Core has at most 100 checks, a house 20, and `gel selftest` says how many are left.

Would a stranger thank us for the finding? Then it is Core, in `guards/<name>/`. Does it only make sense if you know Flisk? Then it is in `house/flisk/<name>/`. A generic check with a value of ours stays in Core and reads the value from `cfg`; ours is under `settings` in `house/flisk/house.json`.

1. `guards/<name>/index.mjs`: export `name`, `run({ files, cfg, read })` and, so a fixer and the parity job can use it, `hitsFor(file, text)`. No `node:` imports (ADR-0004).
2. `guards/<name>/cases.json`: at least 2 good and 2 bad cases. A baseline case too, if it takes a baseline.
3. `guards/<name>/check.json`: its card. `kinds` from the closed list in `lib/kinds.mjs` (`pull-request` next to another means both), `settings` for the `docs/gel.json` keys that make it apply, and `optIn` when nothing else does. `set` and `guard` say where it belongs. `what` is one line for the README and the site, `rule` the exact rule for [guards.md](guards.md). `level` is `"report"` ([ADR 0086](adr/0086-a-new-check-reports-until-somebody-asks-for-more.md)). `because` is the reason: `{"seen": [<address>, <address>]}` with the same mistake in two repositories, or `{"risk": "key"|"access"|"data", "how": "..."}`. `replay` names a fix of that mistake with the commits before and after it, and `gel replay` tries the check on both ([ADR 0107](adr/0107-a-new-check-finds-the-mistake-it-was-made-for.md)).
4. `lib/guards.mjs`: add to `GUARD_NAMES`, and to `WHOLE_TREE` if it judges the whole repo.
5. `lib/config.mjs`: add any new `gel.json` key to `CONFIG_KEYS`. Add to `DEFAULT_BLOCK` only if it must block with no config.
6. `node scripts/cards.mjs --write`: writes the lists in `README.md`, `docs/guards.md` and the site from the cards. A new guard (not a new check in one) is a line in `lib/families.mjs`.
7. `node bin/gel.mjs selftest --json > scores.json` (`scores-sync` test).

## A fixer

Read ADR-0002 first.

1. `lib/fix-<name>.mjs`: return `{ files, fixed, unresolved }`.
2. `lib/fixers.mjs`: `allowed` (the only files it may change), `autoMerge`, `inPr` (false if it needs the network or a model).
3. `bin/gel.mjs`: dispatch it in `fix()`. A fixer that takes `(root, findings, files)` is one line in `CONFIG_FIXERS` (`lib/fix-config.mjs`) instead.
4. `scripts/autofix.mjs`: PR title and body.
5. `.github/workflows/autofix.yml`: a name in the matrix of `code-scanning`, or a job with `permissions: { contents: read, issues: write }` and `ISSUES_TOKEN`.
6. `tests/fix-<name>.test.mjs`, including what it refuses; update the fixer list in `tests/fixers.test.mjs`, and in `tests/self-check.test.mjs` when it is `checked`.
7. `docs/loops.md`: a paragraph.

`gel-fix.yml` (failing pull requests) picks up every `inPr` fixer from `lib/fixers.mjs`.

## A known mistake in Traces

A line in `lib/trace-known.mjs`, a row under "Known mistakes" in `docs/trace-groups.md` and a case in `tests/trace-known.test.mjs`. A person merges it.

## A scheduled job

A script in `scripts/` with its logic exported for tests, and a workflow in `.github/workflows/` with actions pinned to SHAs, `permissions` on the job and a `timeout-minutes`. Alarms go to issues through `lib/stuck.mjs`.

## An ADR

`docs/adr/NNNN-<slug>.md` with the sections Context, Decision, Alternatives, Consequences. Write one when the choice is hard to reverse, surprising without context and had a real alternative. The `adr-required` guard asks for one on a change to `lib/fixers.mjs` or `lib/config.mjs`.

## Merging

The "GEL required" ruleset holds every pull request to main until `gel / GEL guards` and `selftest` pass, admins included (only a deploy key bypasses it). `gh pr merge --squash --auto` waits for them.
