#!/usr/bin/env node
// Gives every public, non-archived repo in --org (default flisk-sh) that is no fork what it needs to be found and used
// (docs/adr/0127): a LICENSE, topics, a description and the link to its site. Dry run unless --apply. --only a,b limits the repos, --max N (default
// 25, "all" for no cap) the repos one run changes. The rules are lib/open-source.mjs.
// - Topics and description are written straight away, and only where GitHub has none. That needs the App's Administration right.
// - The repo's link goes in the Website field where that is empty, and at the end of a description that does not end with one. A
//   Website that is there already is taken as it is; any other address has to answer first.
// - A missing LICENSE is a PR on gel/licence with the text of GEL's own LICENSE. Where package.json already says that licence
//   the merge job lands it. Where nothing says it, the PR carries "hold": taking the label off is the owner's yes, and a PR
//   that was closed is a no, so it is not opened again.
import { readFileSync } from "node:fs";
import { aboutPlan, isLive, licencePlan, linkPlan, siteOf, tidy } from "../lib/open-source.mjs";
import { parseMax } from "../lib/bump-pin.mjs";
import { orgGh, makeSettle, heldByHand } from "../lib/org-pr.mjs";
import { HOLD_LABEL } from "../lib/merge-green.mjs";

const { gh, api, post, firstLine, notFound, read, apply, me, signoff, org, only, max } = orgGh(process.argv.slice(2), parseMax);
const BRANCH = "gel/licence";
const TITLE = "docs: add the MIT licence (GEL)";
const licence = readFileSync(new URL("../LICENSE", import.meta.url), "utf8");
const known = JSON.parse(readFileSync(new URL("../house/flisk/topics.json", import.meta.url), "utf8"));
const bodyFor = (files, ask) => `This public repository has no licence file, so nobody may reuse its code. This adds the MIT licence, the same text as in flisk-sh/gel${files.length > 1 ? ", and names it in \`package.json\`" : ""}.\n\n${ask
  ? `**Nothing in this repository said MIT before, so it waits for the owner.** A licence cannot be taken back from people who already use the code.\n\n- Yes: take the label \`${HOLD_LABEL}\` off. The merge job merges it once every check passed.\n- No: close this pull request. GEL does not open it again.`
  : "\`package.json\` already says MIT. The merge job merges this once every check passed."}\n\nOpened by \`scripts/open-source.mjs\` (the Open source basics workflow in flisk-sh/gel, [ADR 0127](https://github.com/flisk-sh/gel/blob/main/docs/adr/0127-gel-adds-what-an-open-source-repository-needs.md)).`;

const tally = { about: 0, pr: 0, have: 0, no: 0, left: 0, done: 0, capped: 0, waiting: 0, fail: 0 };
const settle = makeSettle({ gh, tally });
const ask = async (url) => {
  try { const r = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { "user-agent": "flisk-gel-open-source" } }); return { status: r.status, mitigated: r.headers.has("cf-mitigated") }; }
  catch { return { status: 0 }; }
};
const list = (repo, dir, ref) => { try { return api(`repos/${repo}/contents/${dir}?ref=${ref}`).filter((f) => f.type !== "dir").map((f) => f.name); } catch (e) { if (notFound(e)) return []; throw e; } };

const repos = JSON.parse(gh("repo", "list", org, "--limit", "400", "--no-archived", "--source", "--visibility", "public", "--json", "name,defaultBranchRef,description,homepageUrl,repositoryTopics,licenseInfo"))
  // the list can name a repo twice when one changes while it is read
  .filter((r, i, all) => all.findIndex((x) => x.name === r.name) === i)
  .filter((r) => r.defaultBranchRef?.name && (!only || only.includes(r.name)));
let touched = 0;

for (const r of repos) {
  const repo = `${org}/${r.name}`, base = r.defaultBranchRef.name;
  const topics = r.repositoryTopics ?? [];
  const complete = r.licenseInfo && topics.length && r.description?.trim();
  // the Website field is there: what is left to know about the links needs no file
  const enough = () => { const l = linkPlan({ site: siteOf({ name: r.name, homepage: r.homepageUrl, known }), homepage: r.homepageUrl, description: r.description }); return r.homepageUrl && !Object.keys(l).length; };
  if (complete && enough()) { tally.done++; continue; }
  if (touched >= max) { tally.capped++; continue; }
  try {
    const root = list(repo, "", base);
    if (!root.length) { console.log(`skip  ${repo} is empty`); continue; }
    const file = (name) => (root.includes(name) ? read(repo, name, base) : null);
    const pkg = file("package.json");
    const readme = r.description?.trim() ? null : file(root.find((f) => /^readme\.md$/i.test(f)));

    const about = aboutPlan({ name: r.name, topics, description: r.description, root, pkg, readme, known });
    const site = siteOf({ name: r.name, homepage: r.homepageUrl, wrangler: r.homepageUrl ? null : file("wrangler.toml"), known });
    const links = linkPlan({ site, homepage: r.homepageUrl, description: about.description ?? r.description });
    if (Object.keys(links).length) {
      const answer = links.homepage ? await ask(site) : { status: 200 };
      if (isLive(site, answer)) Object.assign(about, links);
      else console.log(`note  ${repo} ${site} answers ${answer.status || "nothing"}, so it is not linked`);
    }
    const words = [about.topics && `topics ${about.topics.join(", ")}`, about.description && `description ${JSON.stringify(about.description)}`, about.homepage && `website ${about.homepage}`].filter(Boolean).join("; ");
    if (words) {
      if (apply) {
        if (about.topics) post(`repos/${repo}/topics`, { names: about.topics }, "PUT");
        const { topics: _, ...fields } = about;
        if (Object.keys(fields).length) post(`repos/${repo}`, fields, "PATCH");
      }
      console.log(`${apply ? "about" : "would"} ${repo} ${words}`); tally.about++;
    }
    if (!site) console.log(`note  ${repo} has no site to link: add "site" to house/flisk/topics.json`);
    if (!topics.length && !about.topics) console.log(`note  ${repo} has no topics and its files name none: add it to house/flisk/topics.json`);

    const plan = r.licenseInfo ? { skip: "has a licence" } : licencePlan({ root, pkg, gelJson: read(repo, "docs/gel.json", base), licence });
    if (plan.skip) { if (!r.licenseInfo) console.log(`skip  ${repo} licence: ${plan.skip}`); if (words) touched++; continue; }
    if (licenceRequest(repo, base, plan) || words) touched++;
  } catch (e) { tally.fail++; console.log(`FAIL  ${repo} ${firstLine(e)}`); }
}

/** Opens the licence PR, unless one is there or was refused. Returns true when it changed something. */
function licenceRequest(repo, base, { files, ask }) {
  const prs = JSON.parse(gh("pr", "list", "-R", repo, "--head", BRANCH, "--state", "all", "--json", "url,state"));
  const open = prs.find((p) => p.state === "OPEN");
  if (open) {
    if (heldByHand(api, repo, open.url, me?.login, TITLE)) { console.log(`left  ${repo} ${open.url} has commits this job did not make`); tally.left++; return false; }
    console.log(`have  ${repo} ${open.url}`); tally.have++;
    if (apply) settle(repo, base, open.url);
    return false;
  }
  if (prs.some((p) => p.state === "CLOSED")) { console.log(`no    ${repo} the licence was refused: ${prs.find((p) => p.state === "CLOSED").url}`); tally.no++; return false; }
  if (!apply) { console.log(`would ${repo} ${files.map((f) => f.path).join(", ")}${ask ? ` (labelled ${HOLD_LABEL}, waits for the owner)` : ""}`); return true; }

  const parent = api(`repos/${repo}/git/ref/heads/${base}`).object.sha;
  const tree = post(`repos/${repo}/git/trees`, { base_tree: api(`repos/${repo}/git/commits/${parent}`).tree.sha, tree: files.map((f) => ({ path: f.path, mode: "100644", type: "blob", content: f.content })) }).sha;
  const sha = post(`repos/${repo}/git/commits`, { message: `${TITLE}\n\n${signoff}`, tree, parents: [parent] }).sha;
  // no open PR uses the branch, so what an earlier run left there is only this job's
  try { api("-X", "DELETE", `repos/${repo}/git/refs/heads/${BRANCH}`); } catch { /* not there */ }
  post(`repos/${repo}/git/refs`, { ref: `refs/heads/${BRANCH}`, sha });
  // a draft until the label is on it, so the merge job never sees one that has to wait without its label
  const url = gh("pr", "create", "-R", repo, "--base", base, "--head", BRANCH, "--title", TITLE, "--body", bodyFor(files, ask), ...(ask ? ["--draft"] : [])).trim();
  if (ask) { post(`repos/${repo}/issues/${url.split("/").pop()}/labels`, { labels: [HOLD_LABEL] }); gh("pr", "ready", url); }
  console.log(`pr    ${repo} ${url}${ask ? ` (labelled ${HOLD_LABEL}, waits for the owner)` : ""}`); tally.pr++;
  settle(repo, base, url);
  return true;
}

if (tally.capped) console.log(`\n--max ${max} reached: ${tally.capped} repos left for the next run`);
console.log(`\nopen source basics: ${tally.about} About boxes, ${tally.pr} licence PRs opened, ${tally.have} already open, ${tally.no} refused, ${tally.left} left to a person, ${tally.done} complete, ${tally.capped} capped, ${tally.fail} failed${apply ? "" : " (dry run, pass --apply)"}`);
if (tally.fail) process.exit(1);
