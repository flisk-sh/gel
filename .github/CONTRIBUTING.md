# Contributing to GEL

Thanks for helping. GEL is plain Node with no dependencies, so a checkout runs as it is (Node 20 or newer).

## Before you open a pull request

Run the same checks CI runs:

```bash
npm test
```

`npm test` runs the guard selftests (every labelled bad case must be caught and every good case must pass), the eval and meta selftests, and the test suite in `tests/`. A pull request that leaves any of them red will not merge.

## Adding or changing a guard

- A guard is `guards/<name>/index.mjs` exporting `name` and `run({ files, read, ctx, cfg })`. It imports nothing from Node, because it also runs in the browser on the GEL site.
- Its `guards/<name>/cases.json` needs at least two labelled `good` and two labelled `bad` cases. A false alarm found in the wild becomes a case first, then a fix.
- Register the guard in `lib/guards.mjs` (`GUARD_NAMES`, plus `WHOLE_TREE` when it needs the whole tree), and add its row to `README.md` and `docs/guards.md`.
- Guard levels live in `docs/gel.json`. Moving a guard to `block` is a person's call (lane C), supported by its `gel metrics` record.

## Scope

GEL checks repository and pull request facts that scanners, dependency review and test suites do not look at. It does not run your code and cannot judge whether a change is correct in general.
