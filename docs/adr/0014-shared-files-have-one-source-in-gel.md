# 0014. A file shared between repos has one source in GEL

Date: 2026-12-21. Status: accepted.

## Context

MCP tool-call counting (flisk-sh/link-preview#23, then flisk-sh/maps#64 and flisk-sh/search#96) needs the same Durable Object
class in every MCP server. Each repo got a hand-pasted copy, and the owner's rule is that a file used by several repos is
imported, never pasted: copies drift (flisk.sh's `a.js` was already behind its source).

## Decision

The source lives in GEL, in `templates/shared/<name>`. A repo's copy is a file whose first line is `// gel:shared <name> <hash>`,
then the source unchanged. The `shared-files` guard (whole tree, `block`) fails a copy that was edited by hand, that is behind the
source, or that names no source. `gel fix shared-files` rewrites a copy, also inside a failing PR (`lib/fixers.mjs`). The hashes of
the sources are in `house/flisk/shared-files/manifest.mjs`, written by `scripts/sync-shared-files.mjs --write`; GEL's own tests fail
when it is out of date. A repo moves to a new source by bumping its GEL pin, and the `Bump GEL pins` job brings every marked copy to the target's source in the same commit (a copy keeps its source's file name, which is how the job finds it), so nobody has to act and the guard is never red on a bump PR.

## Alternatives

- Publish an npm package: a Worker repo with no install step would gain one, and a registry for one 50-line class is more than the problem.
- Import from another repo at build time: the build then needs the network and another repo's availability.
- A separate nightly job that opens refresh PRs: the bump already opens one PR per repo, and a second PR on the same files would race it.

## Consequences

- Changing the source means a GEL change, a pin bump and a refresh PR in each repo that has a copy.
- A TypeScript repo imports the `.js` copy (the same text), so it needs `allowJs` or a declaration file next to it.
- The guard judges only files that carry the marker; a repo that pasted the text without it is not found.
- The bump job finds copies by file name, so a renamed copy is still judged by the guard but is not refreshed by the bump; `gel fix shared-files` does it.
