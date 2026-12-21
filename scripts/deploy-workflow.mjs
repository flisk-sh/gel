#!/usr/bin/env node
// Gives every Worker repository in --org (default flisk-sh) that has no deploy the shared one, so a merge goes live by
// itself. One PR per repo on the branch gel/deploy-workflow. flisk-sh/secrets then finds the workflow and supplies the
// token (its ADR-0026). Dry run unless --apply. --only a,b limits the repos. --max N (default 5, "all" for no cap)
// limits the PRs one run opens or moves: each one is a first automatic release.
// The rules are lib/deploy-workflow.mjs. Each PR is merged by GEL's merge job (lib/org-pr.mjs).
import { OFF, deploysAlready, migration, skipReason, workflow } from "../lib/deploy-workflow.mjs";
import { parseYaml } from "../lib/yaml-lite.mjs";
import { siteUrl } from "../lib/safe-deploy.mjs";
import { parseMax } from "../lib/bump-pin.mjs";
import { orgGh, makeSettle, heldByHand, batchCarrying } from "../lib/org-pr.mjs";
import { TITLE_RE, refused } from "../lib/batch/deploy-workflow.mjs";

const argv = process.argv.slice(2);
const { gh, api, post, firstLine, notFound, read, apply, me, signoff, org, only, max } = orgGh(argv.includes("--max") ? argv : [...argv, "--max", "5"], parseMax);
const BRANCH = "gel/deploy-workflow";
const PATH = ".github/workflows/deploy.yml";
// These hand out keys or change CI in every repository, and are not sites.
const NEVER = [".github", "gel", "secrets"];

const writers = (repo) => api(`repos/${repo}/collaborators?affiliation=all&per_page=100`).filter((c) => c.permissions?.push).map((c) => c.login.toLowerCase());
const answers = async (url) => {
  try {
    const res = await fetch(url, { redirect: "manual", headers: { "user-agent": "flisk-deploy-workflow" }, signal: AbortSignal.timeout(20_000) });
    return res.status === 200 && !res.headers.get("cf-mitigated") ? "" : `${url} answers ${res.status}`;
  } catch (e) { return `${url} does not answer (${String(e.message).replace(/[\r\n]+/g, " ")})`; }
};

const title = "ci(gel): deploy by itself after every merge";
const migTitle = "ci(gel): deploy through the shared deploy workflow";
const migBody = (url, path, notes) => `${path} deploys this Worker by its own steps. flisk-sh/gel's shared-ci guard fails that (ADR-0009), and a repository that fails it is held back from new gel pins. It now calls flisk-sh/.github \`deploy-worker.yml\`, which adds the live check, the rollback and the commit as the Worker version tag.

What changes at ${url.replace("https://", "")}:
${notes.map((n) => `- ${n}`).join("\n")}

Triggers, the \`if\` condition, the live address and the token are the same. Close this pull request to keep the old workflow; it is not opened again.`;
const bodyFor = (url) => `This Worker had no deploy workflow, so a merge did not go live until someone ran \`wrangler deploy\`. It now deploys through flisk-sh/.github \`deploy-worker.yml\`: \`bun test\`, the database, deploy, a check of ${url}, and a rollback if the deploy broke it ([ADR-0002](https://github.com/flisk-sh/.github/blob/main/docs/adr/0002-worker-deploys.md)).\n\nflisk-sh/secrets finds this workflow, adds \`CLOUDFLARE_API_TOKEN\` within three hours and starts the deploy. The first run on the default branch is red until then.\n\nTo keep deploying by hand, close this and add the file \`.github/no-auto-deploy\`.\n\nOpened by \`scripts/deploy-workflow.mjs\` (the Ensure deploy workflow in flisk-sh/gel), which runs daily on every repo.`;

const tally = { batch: 0, pr: 0, moved: 0, done: 0, left: 0, waiting: 0, capped: 0, fail: 0 };
const settle = makeSettle({ gh, tally });

const repos = JSON.parse(gh("repo", "list", org, "--visibility", "public", "--limit", "400", "--no-archived", "--json", "name,defaultBranchRef,isFork"))
  .filter((r) => r.defaultBranchRef?.name && !r.isFork && !NEVER.includes(r.name) && (!only || only.includes(r.name)));
const trusted = new Set(writers(`${org}/gel`));
let touched = 0;

for (const r of repos) {
  const repo = `${org}/${r.name}`;
  const base = r.defaultBranchRef.name;
  try {
    let wrangler = null;
    for (const name of ["wrangler.toml", "wrangler.jsonc", "wrangler.json"]) if ((wrangler = read(repo, name, base)) != null) break;
    if (wrangler == null) continue;
    // the batch job (scripts/batch.mjs) carries this change on gel/batch: this job leaves the repo to it. Its own PR is not
    // closed: a closed gel/deploy-workflow PR means "no".
    if (batchCarrying(gh, api, repo, TITLE_RE)) { tally.batch++; continue; }
    // a person closed the batch PR that carried it: that is a "no" too
    if (apply && refused(api, repo, me.login, (cs) => cs.some((c) => TITLE_RE.test(c.commit.message.split("\n")[0])))) { tally.left++; continue; }
    const paths = api(`repos/${repo}/git/trees/${base}?recursive=1`).tree.filter((t) => t.type === "blob").map((t) => t.path);
    const workflows = paths.filter((p) => /^\.github\/workflows\/[^/]+\.ya?ml$/.test(p)).map((p) => read(repo, p, base) ?? "");
    let PATH = ".github/workflows/deploy.yml", content = null, ttl = title, notes = [], url = null, migrating = false;
    if (deploysAlready(workflows)) {
      // A repository that deploys by its own safe-deploy step is moved to the shared deploy, when every step is understood.
      let mig = null;
      for (const p of paths.filter((x) => /^\.github\/workflows\/[^/]+\.ya?ml$/.test(x))) if ((mig = migration(read(repo, p, base) ?? "", parseYaml))) { PATH = p; break; }
      if (!mig) { tally.done++; continue; }
      if (paths.includes(OFF)) { console.log(`left  ${repo} opted out by ${OFF}`); tally.left++; continue; }
      if (mig.reason) { console.log(`left  ${repo} ${PATH}: ${mig.reason}`); tally.left++; continue; }
      ({ text: content, url, notes } = mig);
      ttl = migTitle; migrating = true;
    } else url = siteUrl(wrangler);
    const pkg = paths.includes("package.json") ? JSON.parse(read(repo, "package.json", base)) : null;
    const schema = paths.includes("schema.sql") ? read(repo, "schema.sql", base) : null;
    const outsiders = writers(repo).filter((login) => !trusted.has(login));
    // A repository that already deploys keeps its tests, packages and database as they are: only who can write here and the address matter.
    const why = (migrating ? (outsiders.length ? `${outsiders.length} people who cannot push to flisk-sh/gel can write here` : "") : skipReason({ paths, pkg, outsiders, url, wrangler, schema })) || (await answers(url));
    if (why) { console.log(`left  ${repo} ${why}`); tally.left++; continue; }
    if (touched >= max) { tally.capped++; continue; }

    const [pr] = apply ? JSON.parse(gh("pr", "list", "-R", repo, "--head", BRANCH, "--state", "open", "--json", "url")) : [];
    content ??= workflow(url);
    const body = migrating ? migBody(url, PATH, notes) : bodyFor(url);
    if (pr && read(repo, PATH, BRANCH) === content) { console.log(`have  ${repo} ${pr.url}`); settle(repo, base, pr.url); continue; }
    // A closed PR is an answer: it is not opened again.
    if (apply && !pr && JSON.parse(gh("pr", "list", "-R", repo, "--head", BRANCH, "--state", "closed", "--json", "url")).length) { console.log(`left  ${repo} its pull request was closed`); tally.left++; continue; }
    if (pr && heldByHand(api, repo, pr.url, me.login, ttl)) { console.log(`left  ${repo} ${pr.url} has commits this job did not make, not overwritten`); tally.left++; continue; }
    touched++;
    if (!apply) { console.log(`would ${repo} ${PATH} → ${url}`); continue; }

    const head = api(`repos/${repo}/git/ref/heads/${base}`).object.sha;
    const baseTree = api(`repos/${repo}/git/commits/${head}`).tree.sha;
    const tree = post(`repos/${repo}/git/trees`, { base_tree: baseTree, tree: [{ path: PATH, mode: "100644", type: "blob", content }] }).sha;
    const commit = post(`repos/${repo}/git/commits`, { message: `${ttl}\n\n${signoff}`, tree, parents: [head] }).sha;
    try { post(`repos/${repo}/git/refs`, { ref: `refs/heads/${BRANCH}`, sha: commit }); }
    catch { post(`repos/${repo}/git/refs/heads/${BRANCH}`, { sha: commit, force: true }, "PATCH"); }
    let prUrl;
    if (pr) { gh("pr", "edit", pr.url, "--title", ttl, "--body", body); prUrl = pr.url; tally.moved++; console.log(`moved ${repo} ${prUrl}`); }
    else { prUrl = gh("pr", "create", "-R", repo, "--base", base, "--head", BRANCH, "--title", ttl, "--body", body).trim(); tally.pr++; console.log(`pr    ${repo} ${prUrl}`); }
    settle(repo, base, prUrl);
  } catch (e) { if (!notFound(e)) { tally.fail++; console.log(`FAIL  ${repo} ${firstLine(e)}`); } }
}

if (tally.capped) console.log(`\n--max ${max} reached: ${tally.capped} repos left for the next run`);
console.log(`\ndeploy workflow: ${tally.batch} left to gel/batch, ${tally.pr} opened, ${tally.moved} moved, ${tally.done} already deploy, ${tally.left} left alone, ${tally.waiting} left to the merge job, ${tally.capped} capped, ${tally.fail} failed${apply ? "" : " (dry run, pass --apply)"}`);
if (tally.fail) process.exit(1);
