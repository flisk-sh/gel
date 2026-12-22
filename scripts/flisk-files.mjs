#!/usr/bin/env node
// Opens one PR per example repo with its generated Dockerfiles as the current Flisk release writes them, on the branch
// gel/flisk-files. Reads the results of scripts/flisk-files-collect.mjs from --from <dir> (one <repo>.json each) and trusts
// only what lib/flisk-files.mjs readResult lets through. GEL's merge job merges a PR once every check on it passed: the
// repo's own smoke test builds and starts the services. Dry run unless --apply. --only a,b limits the repos.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseMax } from "../lib/bump-pin.mjs";
import { orgGh, makeSettle, heldByHand } from "../lib/org-pr.mjs";
import { TITLE, titleFor, readResult } from "../lib/flisk-files.mjs";

const { opt, gh, api, post, firstLine, apply, me, signoff, org, only, max } = orgGh(process.argv.slice(2), parseMax);
const BRANCH = "gel/flisk-files";
const body = (n, version) => `Writes the ${n} generated Docker files in this repository that changed again with Flisk ${version}. Nobody edits these files: \`flisk up\` writes them, and the committed copies were from an older release.\n\nOpened by \`scripts/flisk-files.mjs\` (the Regenerate Flisk Dockerfiles workflow in flisk-sh/gel); a later run moves this PR forward instead of opening another.`;

const tally = { pr: 0, moved: 0, none: 0, waiting: 0, left: 0, capped: 0, fail: 0 };
const settle = makeSettle({ gh, tally });
const from = opt("from");
if (!from) { console.error("--from <dir> is required"); process.exit(2); }
let touched = 0;

for (const name of readdirSync(from).filter((f) => f.endsWith(".json")).sort()) {
  try {
    const result = readResult(readFileSync(join(from, name), "utf8"));
    if (only && !only.includes(result.repo)) continue;
    const { head, version, files } = result;
    const repo = `${org}/${result.repo}`;
    if (!files.length) { console.log(`none  ${repo} is up to date with flisk ${version}`); tally.none++; continue; }
    if (touched >= max) { tally.capped++; continue; }
    if (!apply) { console.log(`would ${repo} write ${files.length} files with flisk ${version}`); touched++; continue; }

    const base = api(`repos/${repo}`).default_branch;
    const [pr] = JSON.parse(gh("pr", "list", "-R", repo, "--head", BRANCH, "--state", "open", "--json", "url,headRefOid"));
    if (pr && heldByHand(api, repo, pr.url, me.login, TITLE)) { console.log(`left  ${repo} ${pr.url} has commits this job did not make, not overwritten`); tally.left++; continue; }
    const title = titleFor(version);
    // on the commit the files were made from, so git reports a conflict if the base changed one of them since
    const baseTree = api(`repos/${repo}/git/commits/${head}`).tree.sha;
    const tree = post(`repos/${repo}/git/trees`, { base_tree: baseTree, tree: files.map((f) => ({ path: f.path, mode: "100644", type: "blob", content: f.content })) }).sha;
    // the open PR already holds exactly this: a new commit would only run its checks again
    if (pr && api(`repos/${repo}/git/commits/${pr.headRefOid}`).tree.sha === tree) { settle(repo, base, pr.url); continue; }
    const commit = post(`repos/${repo}/git/commits`, { message: `${title}\n\n${signoff}`, tree, parents: [head] }).sha;
    touched++;
    try { post(`repos/${repo}/git/refs`, { ref: `refs/heads/${BRANCH}`, sha: commit }); }
    catch { post(`repos/${repo}/git/refs/heads/${BRANCH}`, { sha: commit, force: true }, "PATCH"); }
    let url;
    if (pr) { gh("pr", "edit", pr.url, "--title", title, "--body", body(files.length, version)); url = pr.url; tally.moved++; console.log(`moved ${repo} ${url}`); }
    else { url = gh("pr", "create", "-R", repo, "--base", base, "--head", BRANCH, "--title", title, "--body", body(files.length, version)).trim(); tally.pr++; console.log(`pr    ${repo} ${url}`); }
    settle(repo, base, url);
  } catch (e) { tally.fail++; console.log(`FAIL  ${name} ${firstLine(e)}`); }
}

console.log(`\nflisk files: ${tally.pr} opened, ${tally.moved} moved, ${tally.none} up to date, ${tally.waiting} left to the merge job, ${tally.left} held by hand, ${tally.capped} capped, ${tally.fail} failed${apply ? "" : " (dry run, pass --apply)"}`);
if (tally.fail) process.exit(1);
