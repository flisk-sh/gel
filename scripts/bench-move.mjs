#!/usr/bin/env node
// ADR-0010: no repo keeps a bench/ folder at its root. For every non-archived repo of --org (default flisk-sh) whose default
// branch has one, opens a PR on the branch gel/bench-move that moves every file to docs/bench/ and rewrites what points
// at it (docs/gel.json "result" and "baseline" paths, README links, workflow and package.json commands). One commit, one PR per
// repo; GEL's merge job merges it once every check passed. A repo that already has docs/bench/, or whose bench/ scripts find
// their own place by a relative path, is listed and left to a person. Dry run unless --apply. --only a,b limits the repos.
// --max N (default 25, "all" for no cap) limits the PRs one run opens or moves.
import { parseMax } from "../lib/bump-pin.mjs";
import { fleetGh, makeSettle, heldByHand } from "../lib/fleet-pr.mjs";
import { planMove, rewriteRefs, scannable, rewriteOnMove, MAX_TEXT_BYTES } from "../lib/bench-move.mjs";

const { gh, api, post, firstLine, apply, me, signoff, org, only, max } = fleetGh(process.argv.slice(2), parseMax);
const BRANCH = "gel/bench-move";
const title = "chore(gel): move bench/ into docs/bench/";
const body = (n, edited) => `Moves the root \`bench/\` folder into \`docs/bench/\` (${n} files) and rewrites ${edited.length ? edited.map((f) => `\`${f}\``).join(", ") : "nothing else"} to point there, so the repository root holds no measurement folder. GEL's guards read \`docs/bench/<name>\` and still read the old path until this lands ([ADR-0010](https://github.com/flisk-sh/gel/blob/main/docs/adr/0010-measured-files-live-in-docs-bench.md)).\n\nFiles moved by hash, not rewritten; only text that named \`bench/\` changed. Opened by \`scripts/bench-move.mjs\` (the Move bench files into docs workflow in flisk-sh/gel); a later run moves this PR forward instead of opening another.`;

const tally = { pr: 0, moved: 0, none: 0, byHand: 0, waiting: 0, left: 0, capped: 0, fail: 0 };
const byHand = [];
const settle = makeSettle({ gh, tally });
const blob = (repo, sha) => Buffer.from(api(`repos/${repo}/git/blobs/${sha}`).content, "base64").toString("utf8");

const repos = JSON.parse(gh("repo", "list", org, "--limit", "400", "--no-archived", "--json", "name,defaultBranchRef"))
  .filter((r) => r.defaultBranchRef?.name && (!only || only.includes(r.name)));
let touched = 0;

for (const r of repos) {
  const repo = `${org}/${r.name}`, base = r.defaultBranchRef.name;
  if (touched >= max) { tally.capped++; continue; }
  try {
    const head = api(`repos/${repo}/git/ref/heads/${base}`).object.sha;
    const baseCommit = api(`repos/${repo}/git/commits/${head}`);
    const t = api(`repos/${repo}/git/trees/${baseCommit.tree.sha}?recursive=1`);
    if (t.truncated) { console.log(`skip  ${repo} (tree too large to list)`); tally.byHand++; byHand.push(`${r.name}: tree too large`); continue; }
    if (!t.tree.some((e) => e.path.startsWith("bench/"))) { tally.none++; continue; }
    const plan = planMove(t.tree, (path) => blob(repo, t.tree.find((e) => e.path === path).sha));
    if (!plan.ok) { console.log(`hand  ${repo} ${plan.why}`); tally.byHand++; byHand.push(`${r.name}: ${plan.why}`); continue; }

    const entries = [];
    const edited = [];
    for (const m of plan.moves) {
      entries.push({ path: m.from, mode: m.mode, type: "blob", sha: null }); // delete the old path
      entries.push({ path: m.to, mode: m.mode, type: "blob", sha: m.sha });
    }
    for (const e of t.tree) {
      const moved = e.path.startsWith("bench/") ? plan.moves.find((m) => m.from === e.path) : null;
      if (e.type !== "blob" || e.mode === "120000" || (e.size ?? 0) > MAX_TEXT_BYTES) continue;
      if (moved ? !rewriteOnMove(e.path) : !scannable(e.path)) continue;
      const text = blob(repo, e.sha), next = rewriteRefs(text);
      if (next === text) continue;
      const to = moved ? moved.to : e.path;
      const i = entries.findIndex((x) => x.path === to && x.sha);
      if (i >= 0) entries.splice(i, 1);
      entries.push({ path: to, mode: e.mode, type: "blob", content: next });
      if (!moved) edited.push(e.path);
    }
    const [pr] = apply ? JSON.parse(gh("pr", "list", "-R", repo, "--head", BRANCH, "--state", "open", "--json", "url")) : [];
    if (pr && heldByHand(api, repo, pr.url, me.login, title)) { console.log(`left  ${repo} ${pr.url} has commits this job did not make, not overwritten`); tally.left++; continue; }
    if (!apply) { console.log(`would ${repo} move ${plan.moves.length} files, rewrite ${edited.join(", ") || "nothing else"}`); touched++; continue; }

    const tree = post(`repos/${repo}/git/trees`, { base_tree: baseCommit.tree.sha, tree: entries }).sha;
    const commit = post(`repos/${repo}/git/commits`, { message: `${title}\n\nADR-0010 in flisk-sh/gel: measured files live in docs/bench/.\n\n${signoff}`, tree, parents: [head] }).sha;
    touched++;
    try { post(`repos/${repo}/git/refs`, { ref: `refs/heads/${BRANCH}`, sha: commit }); }
    catch { post(`repos/${repo}/git/refs/heads/${BRANCH}`, { sha: commit, force: true }, "PATCH"); }
    let url;
    if (pr) { gh("pr", "edit", pr.url, "--title", title, "--body", body(plan.moves.length, edited)); url = pr.url; tally.moved++; console.log(`moved ${repo} ${url}`); }
    else { url = gh("pr", "create", "-R", repo, "--base", base, "--head", BRANCH, "--title", title, "--body", body(plan.moves.length, edited)).trim(); tally.pr++; console.log(`pr    ${repo} ${url}`); }
    settle(repo, base, url);
  } catch (e) { tally.fail++; console.log(`FAIL  ${repo} ${firstLine(e)}`); }
}

if (byHand.length) console.log(`\nLeft to a person (${byHand.length}):\n${byHand.map((x) => `  ${x}`).join("\n")}`);
if (tally.capped) console.log(`\n--max ${max} reached: ${tally.capped} repos left for the next run`);
console.log(`\nbench move: ${tally.pr} opened, ${tally.moved} moved, ${tally.none} with no bench/, ${tally.waiting} left to the merge job, ${tally.byHand} for a person, ${tally.left} held by hand, ${tally.capped} capped, ${tally.fail} failed${apply ? "" : " (dry run, pass --apply)"}`);
if (tally.fail) process.exit(1);
