# Agents working in flisk-sh/gel

## Do not bump GEL pins by hand

Every flisk-sh repo pins GEL to a commit SHA in `.github/workflows/gel.yml`. The `Bump GEL pins` workflow (`.github/workflows/bump-pins.yml`, `scripts/bump-pins.mjs`) moves them for you:

- It runs on every push to `main` (and daily as a backstop). It waits for gel's own `selftest` and `GEL guards` checks on the new commit, then opens or updates one PR per repo on the branch `gel/bump-pin`.
- Each PR has squash auto-merge switched on, so it lands once that repo's required checks pass. If a repo has "Allow auto-merge" off, the script turns the setting on for it and retries. A repo where GitHub still refuses (a private repo on a plan without the feature) is logged as `manual` in the run summary.
- Every run also heals the open bump PRs: it turns on auto-merge on any that lack it and re-runs checks that were cancelled (a busy org cancels queued runs, and a cancelled required check blocks auto-merge for good). A check that failed is left alone: it is a real finding in that repo.
- One run opens or moves at most 25 PRs (`--max N`, `--max all` for no cap); the daily run and the next push continue where it left off. A repo whose bump PR is already on the target with auto-merge on is skipped and does not count against the cap.
- Where auto-merge cannot be turned on even after the setting retry, the script merges the bump PR directly once every check on its head commit is green and it has no conflict. The run summary lists those repos under "Merged directly where auto-merge is unavailable".
- In a repo with `"mode": "block"`, guards new to it are listed in `docs/gel.json` as `"report"`, so a bump does not turn CI red by itself. The same holds when `mode` comes from the caller's `with:` inputs.

To bump now, dispatch the workflow instead of opening PRs yourself:

```bash
gh workflow run "Bump GEL pins" -R flisk-sh/gel                    # every repo
gh workflow run "Bump GEL pins" -R flisk-sh/gel -f only=flisk-cli  # some repos
gh workflow run "Bump GEL pins" -R flisk-sh/gel -f dry_run=true    # report only
```

Local fallback when the workflow does not start (the org queue is busy, or a newer push replaced the waiting run): run the script by hand with a `gh` that is logged in with access to the org. Without `--apply` it only reports.

```bash
node scripts/bump-pins.mjs --only flisk-cli          # dry run
node scripts/bump-pins.mjs --apply --wait            # every repo, up to --max PRs
node scripts/bump-pins.mjs --apply --max all
```

Set the repository variable `GEL_PAUSE` to `1` to stop it.

## Do not commit MCP bench files by hand

`bench/mcp-probe.json` and `bench/worker-usage.json` in a repo with an MCP server go stale after 7 days. The `Refresh MCP bench files` workflow (`.github/workflows/bench-refresh.yml`, `scripts/bench-refresh.mjs`) measures every repo whose `docs/gel.json` names `"mcp_server": {"url"}` each Monday and Thursday, and opens one self-merging PR per repo on the branch `gel/bench-refresh`. A new MCP repo needs only that `mcp_server.url`; if its `/mcp` needs a key, add the server to `mcpProbeKeys` in flisk-sh/secrets.

## Default levels

With no `mode` in `docs/gel.json`, `secret-scan`, `public-env-secrets`, `pinned-actions`, `workflow-permissions` and `legal-pages` block (`DEFAULT_BLOCK` in `lib/config.mjs`). Every other guard reports. A repo opts out per guard with `"report"` or `"off"`.

## Adding a guard

A guard is `guards/<name>/index.mjs` (no node imports, takes `{ files, read, cfg }`) and `guards/<name>/cases.json` (at least 2 good and 2 bad). Then add the name to `GUARD_NAMES` in `lib/guards.mjs` (and to `WHOLE_TREE` if it judges the whole repo), a row to `README.md` and `docs/guards.md`, an entry in `templates/gel.json`, and regenerate the scores:

```bash
node bin/gel.mjs selftest --json > scores.json
```

`scores.json` must match `gel selftest` or the `scores-sync` test fails.

## Running tests

Run the tests with real Node and check `node --version` first: in some environments the `node` on PATH is Bun.
