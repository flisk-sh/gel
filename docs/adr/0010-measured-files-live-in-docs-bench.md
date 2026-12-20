# 0010. Measured result files live in docs/bench/, not in a root bench/ folder

Date: 2026-12-20. Status: accepted.

## Context

GEL's guards and fixers read and write measured result files (`mcp-probe.json`, `worker-usage.json`, `five-second.json`,
`site-hygiene.json`, `input-viewport.json`, `perf-baseline.json`, `north-star.json`) in a `bench/` folder at the repo
root. Every MCP repo, every Worker and gel itself got one more top-level folder that holds data no visitor or new
contributor needs first (flisk-sh/flisk-cli#1140 adds `bench/mcp-probe.json` to a root that is already crowded). The
repos already keep `docs/gel.json` and the ADRs under `docs/`.

## Decision

Every default result path moves to `docs/bench/<name>.json`. gel's own bench (`run.mjs`, `check.mjs`, `corpus.json`,
`results.json` and the rest) moves to `docs/bench/` too. No repo that runs GEL has a `bench/` folder at the root.

A guard that finds only the old `bench/<name>` file reads it (`lib/bench-dir.mjs`), so moving the guards first turns
no repo red. The mcp-server fixer writes the new path and removes the old file. `scripts/bench-move.mjs` (workflow
`Move bench files into docs`) opens one self-merging PR per repo that moves the folder and rewrites the references to it.
A `result` or `baseline` a repo sets itself in `docs/gel.json` is left as the repo wrote it, unless the move rewrites it.

## Alternatives

- Keep `bench/` and tell repos to ignore it: the root stays crowded, and each new MCP repo adds a folder.
- Hide the files in a dot folder (`.gel/`): they are committed evidence a reviewer should find next to the other docs.
- Break the old path at once: every repo with a committed probe would go red until its move merged.

## Consequences

Repos that name a path in `docs/gel.json` keep working through the fallback only while that path is `docs/bench/...`
in the config and `bench/...` on disk; the mover rewrites both. A repo whose `bench/` holds scripts with `..` paths or
`import.meta` is not moved by the job (it would break them): the job lists it and a person moves it. The fallback
and the job can go after the last repo has moved.
