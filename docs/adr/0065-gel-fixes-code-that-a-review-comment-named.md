# 0065. GEL fixes code that a review comment named, tests included

Date: 2026-12-26. Status: accepted. The owner asked for review comments to become GEL rules that fix themselves, and picked this one first.

## Context

A review of flisk-sh/founder#125 found `new URL("..", import.meta.url).pathname` used as a folder. A URL writes a space as `%20`, so
the test failed in a folder with a space. The author fixed that line. The same mistake stood in eleven other places in three repositories
and nothing would have found them: CI runs in folders without a space.

GEL's code-scanning fixers leave test files alone, because a string in a test can be a fixture (gel#303 rewrote some and broke them).
Eight of the eleven places are tests, and so was the reviewed line.

## Decision

- The guard `file-url-path` reports the call in code that imports a Node module. In browser code `.pathname` is right.
- `lib/js-code.mjs` blanks strings, templates, comments and regular expressions and keeps every index, so guard and fixer see code only.
  A fixture in a string is never a finding, and this fixer may therefore edit tests.
- The fixer writes `fileURLToPath(new URL(...))` and the import. Where the old code worked, both give the same string, so its pull
  requests merge themselves on green checks (ADR 0002).
- It leaves a `.pathname` with more code after it (that code repairs the URL path by hand and may do something else with a real one),
  an address that comes from a variable, and a line that works with other URLs, where the escaped form can be the right one.

## Alternatives

- A JavaScript parser: exact, but GEL has no dependencies.
- An ESLint rule: every repository would have to install it, and `eslint --fix` runs only where somebody runs it.
- Tell people in `AGENTS.md`: the comment would come back.

## Consequences

- A URL kept in a variable first is not seen.
- `lib/js-code.mjs` is there for the next rule about code.
