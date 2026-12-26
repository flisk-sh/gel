#!/usr/bin/env node
// ADR-0010: no repo keeps a bench/ folder at its root. For every non-archived repo of --org (default flisk-sh) whose default
// branch has one, opens a PR on the branch gel/bench-move that moves every file to docs/bench/ and rewrites what points
// at it (docs/gel.json "result" and "baseline" paths, README links, imports, workflow and package.json commands). One commit,
// one PR per repo; GEL's merge job merges it once every check passed. A repo that already has docs/bench/, or whose bench/
// scripts cannot be proven safe after the move, is listed: the claude.ai cloud task "Flisk: finish bench moves" takes those
// and any move PR whose checks fail. Dry run unless --apply. --only a,b limits the repos. --max N (default 25, "all" for no
// cap) limits the PRs one run opens or moves. --report <file> writes { left, red } for the cloud fixer task.
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { readCheckRuns } from "../lib/check-runs.mjs";
import { parseMax } from "../lib/bump-pin.mjs";
import { orgGh, makeSettle, heldByHand } from "../lib/org-pr.mjs";
import { planMove, rewriteText, scannable, failedChecks, MAX_TEXT_BYTES } from "../lib/bench-move.mjs";

const { opt, gh, api, post, firstLine, apply, me, signoff, org, only, max } = orgGh(process.argv.slice(2), parseMax);
const BRANCH = "gel/bench-move";
const title = "chore(gel): move bench/ into docs/bench/";
const body = (n, edited) => `Moves the root \`bench/\` folder into \`docs/bench/\` (${n} files) and rewrites ${edited.length ? edited.map((f) => `\`${f}\``).join(", ") : "nothing else"} so every path still points at the same file, and the repository root holds no measurement folder. GEL's guards read \`docs/bench/<name>\` and still read the old path until this lands ([ADR-0010](https://github.com/flisk-sh/gel/blob/main/docs/adr/0010-measured-files-live-in-docs-bench.md)).\n\nOpened by \`scripts/bench-move.mjs\` (the Move bench files into docs workflow in flisk-sh/gel); a later run moves this PR forward instead of opening another.`;

const tally = { pr: 0, moved: 0, none: 0, byHand: 0, waiting: 0, left: 0, capped: 0, fail: 0 };
const byHand = [];
const red = [];
const left = (r, why) => { console.log(`hand  ${org}/${r.name} ${why}`); tally.byHand++; byHand.push({ repo: r.name, why }); };
const settle = makeSettle({ gh, tally });
const blob = (repo, sha) => Buffer.from(api(`repos/${repo}/git/blobs/${sha}`).content, "base64").toString("utf8");

// One tarball per repo instead of one API call per file, so a repo of any size is read; the folder is removed after.
const GH = process.env.GH_BIN || ["/usr/bin/gh", "/usr/local/bin/gh", "/opt/homebrew/bin/gh"].find((p) => existsSync(p));
const fetchTree = (repo, ref) => {
  const dir = mkdtempSync(join(tmpdir(), "gel-bench-move-"));
  const tgz = execFileSync(GH, ["api", `repos/${repo}/tarball/${ref}`], { maxBuffer: 1 << 30 });
  execFileSync("/usr/bin/tar", ["-xz", "-C", dir, "--strip-components=1"], { input: tgz, maxBuffer: 1 << 26 });
  return dir;
};
const walk = (root, dir = root) => readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
  const full = join(dir, d.name);
  if (d.isDirectory()) return d.name === "node_modules" ? [] : walk(root, full);
  return d.isFile() ? [relative(root, full)] : [];
});
const subtree = (repo, entries, name) => {
  const e = entries.find((x) => x.path === name && x.type === "tree");
  return e ? api(`repos/${repo}/git/trees/${e.sha}`).tree : [];
};

const repos = JSON.parse(gh("repo", "list", org, "--limit", "400", "--no-archived", "--json", "name,defaultBranchRef"))
  .filter((r) => r.defaultBranchRef?.name && (!only || only.includes(r.name)));
let touched = 0;

for (const r of repos) {
  const repo = `${org}/${r.name}`, base = r.defaultBranchRef.name;
  let dir;
  try {
    const head = api(`repos/${repo}/git/ref/heads/${base}`).object.sha;
    const baseTree = api(`repos/${repo}/git/commits/${head}`).tree.sha;
    const top = api(`repos/${repo}/git/trees/${baseTree}`).tree;
    const bench = top.find((e) => e.path === "bench" && e.type === "tree");
    const [pr] = JSON.parse(gh("pr", "list", "-R", repo, "--head", BRANCH, "--state", "open", "--json", "url,headRefOid"));
    if (!bench) { tally.none++; continue; }
    if (pr) {
      const failing = failedChecks(readCheckRuns(api, repo, pr.headRefOid));
      if (failing.length) red.push({ repo: r.name, pr: pr.url, failing });
    }
    // hand commits first: the fixer's fix on a red move PR must not be rebuilt over
    if (apply && pr && heldByHand(api, repo, pr.url, me.login, title)) { console.log(`left  ${repo} ${pr.url} has commits this job did not make, not overwritten`); tally.left++; continue; }
    const listed = api(`repos/${repo}/git/trees/${bench.sha}?recursive=1`);
    if (listed.truncated) { left(r, "bench/ is too large to list"); continue; }
    const files = listed.tree.filter((e) => e.type !== "tree").map((e) => ({ path: `bench/${e.path}`, mode: e.mode, sha: e.sha }));

    dir = fetchTree(repo, head);
    const local = (path) => readFileSync(join(dir, path), "utf8");
    // a file .gitattributes leaves out of tarballs is read by its hash
    const benchText = (path) => (existsSync(join(dir, path)) ? local(path) : blob(repo, files.find((e) => e.path === path).sha));
    const docsBench = subtree(repo, subtree(repo, top, "docs"), "bench").map((e) => `docs/bench/${e.path}`);
    const plan = planMove(files, benchText, { existing: docsBench });
    if (!plan.ok) { left(r, plan.why); continue; }
    if (touched >= max) { tally.capped++; continue; }

    const entries = [];
    const edited = [];
    for (const m of plan.moves) {
      entries.push({ path: m.from, mode: m.mode, type: "blob", sha: null }); // delete the old path
      if (m.drop) continue;
      entries.push(m.content != null ? { path: m.to, mode: m.mode, type: "blob", content: m.content } : { path: m.to, mode: m.mode, type: "blob", sha: m.sha });
    }
    for (const path of walk(dir)) {
      if (!scannable(path)) continue;
      const stat = lstatSync(join(dir, path));
      if (stat.size > MAX_TEXT_BYTES) continue;
      const text = local(path), next = rewriteText(path, text);
      if (next === text) continue;
      entries.push({ path, mode: stat.mode & 0o111 ? "100755" : "100644", type: "blob", content: next });
      edited.push(path);
    }
    if (!apply) { console.log(`would ${repo} move ${plan.moves.length} files, rewrite ${edited.join(", ") || "nothing else"}`); touched++; continue; }

    const tree = post(`repos/${repo}/git/trees`, { base_tree: baseTree, tree: entries }).sha;
    const commit = post(`repos/${repo}/git/commits`, { message: `${title}\n\nADR-0010 in flisk-sh/gel: measured files live in docs/bench/.\n\n${signoff}`, tree, parents: [head] }).sha;
    // the open PR already holds exactly this: a new commit would only run its checks again
    if (pr && api(`repos/${repo}/git/commits/${pr.headRefOid}`).tree.sha === tree) { settle(repo, base, pr.url); continue; }
    touched++;
    try { post(`repos/${repo}/git/refs`, { ref: `refs/heads/${BRANCH}`, sha: commit }); }
    catch { post(`repos/${repo}/git/refs/heads/${BRANCH}`, { sha: commit, force: true }, "PATCH"); }
    let url;
    if (pr) { gh("pr", "edit", pr.url, "--title", title, "--body", body(plan.moves.length, edited)); url = pr.url; tally.moved++; console.log(`moved ${repo} ${url}`); }
    else { url = gh("pr", "create", "-R", repo, "--base", base, "--head", BRANCH, "--title", title, "--body", body(plan.moves.length, edited)).trim(); tally.pr++; console.log(`pr    ${repo} ${url}`); }
    settle(repo, base, url);
  } catch (e) { tally.fail++; console.log(`FAIL  ${repo} ${firstLine(e)}`); }
  finally { if (dir) rmSync(dir, { recursive: true, force: true }); }
}

if (opt("report")) writeFileSync(opt("report"), `${JSON.stringify({ left: byHand, red }, null, 1)}\n`);
if (byHand.length) console.log(`\nLeft to the cloud fixer task (${byHand.length}):\n${byHand.map((x) => `  ${x.repo}: ${x.why}`).join("\n")}`);
if (red.length) console.log(`\nMove PRs with failed checks (${red.length}):\n${red.map((x) => `  ${x.pr} ${x.failing.join(", ")}`).join("\n")}`);
if (tally.capped) console.log(`\n--max ${max} reached: ${tally.capped} repos left for the next run`);
console.log(`\nbench move: ${tally.pr} opened, ${tally.moved} moved, ${tally.none} with no bench/, ${tally.waiting} left to the merge job, ${tally.byHand} for the fixer task, ${tally.left} held by the fixer, ${tally.capped} capped, ${tally.fail} failed${apply ? "" : " (dry run, pass --apply)"}`);
if (tally.fail) process.exit(1);
