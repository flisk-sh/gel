#!/usr/bin/env node
// Turns the endowment check on in each pilot repo of docs/endowment/pilots.json: one PR per repo on the branch gel/endowment
// with the "endowment" block in docs/gel.json (guard on "report") and the weekly .github/workflows/endowment.yml. A repo
// that is not ready is left for a later run (lib/endowment-rollout.mjs). One PR per repo, ever: an open, merged or closed
// one means nothing to do. Dry run unless --apply. --only a,b limits the repos (names without the owner).
// Each PR is merged by GEL's merge job once every check passed (lib/fleet-pr.mjs).
import { readFileSync } from "node:fs";
import { planPilot, readPilots } from "../lib/endowment-rollout.mjs";
import { parseMax } from "../lib/bump-pin.mjs";
import { fleetGh, makeSettle, handMade } from "../lib/fleet-pr.mjs";

const { gh, api, post, firstLine, notFound, read, apply, me, signoff, only } = fleetGh(process.argv.slice(2), parseMax);
const BRANCH = "gel/endowment";
const title = "ci(gel): measure the endowment weekly";

const bodyFor = (pilot, sha) => `Turns on GEL's endowment check: after first use, does the visitor own something of their own, and do they keep it? ([how it is measured](https://github.com/flisk-sh/gel/blob/main/docs/endowment/README.md))

- \`docs/gel.json\`: the \`endowment\` block. Owned: ${pilot.endowment.owned}. Given: ${pilot.endowment.given_at}. The guard is on \`"report"\`, so it cannot turn CI red.
- \`.github/workflows/endowment.yml\`: measures every Monday with gel at \`${sha.slice(0, 7)}\` and pushes the number to the \`endowment\` branch.

Opened by \`scripts/endowment-rollout.mjs\` (the Ensure endowment workflow in flisk-sh/gel). Close it to keep this repo out: the job does not open it again.`;

let releases;
const versions = new Map();
const io = {
  info: (repo) => { const r = api(`repos/${repo}`); return { base: r.default_branch, archived: r.archived }; },
  read,
  prs: (repo) => JSON.parse(gh("pr", "list", "-R", repo, "--head", BRANCH, "--state", "all", "--json", "url,state")),
  tree: (repo, ref) => api(`repos/${repo}/git/trees/${ref}?recursive=1`).tree.filter((f) => f.type === "blob"),
  commitBefore: (repo, branch, date) => api(`repos/${repo}/commits?sha=${branch}&until=${date}&per_page=1`)[0]?.sha ?? null,
  // a token that may not list secrets gets 403: then the run is not held back, only a sure "not found" is
  hasSecret: (repo, name) => {
    try { api(`repos/${repo}/actions/secrets/${name}`); return true; } catch (e) { return notFound(e) ? false : null; }
  },
  // Flisk Analytics lists its routes in a public openapi.json: the measure would fail on every run before the route is live
  endpointLive: async (url) => {
    const u = new URL(url);
    if (u.hostname !== "analytics.flisk.si") return true;
    const res = await fetch(`${u.origin}/openapi.json`, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`${u.origin}/openapi.json answered ${res.status}`);
    return Boolean((await res.json()).paths?.[u.pathname]);
  },
  // the newest release the commit contains, for the `# vN` comment next to the pin, as the pin bump writes it
  version: (sha) => {
    if (!versions.has(sha)) {
      releases ??= api("repos/flisk-sh/gel/releases?per_page=30").filter((r) => !r.draft && !r.prerelease);
      versions.set(sha, releases.find((r) => ["ahead", "identical"].includes(api(`repos/flisk-sh/gel/compare/${r.tag_name}...${sha}`).status))?.tag_name);
    }
    return versions.get(sha);
  },
};

const tally = { pr: 0, done: 0, waiting: 0, notReady: 0, left: 0, fail: 0 };
const settle = makeSettle({ gh, tally });
const pilots = readPilots(readFileSync(new URL("../docs/endowment/pilots.json", import.meta.url), "utf8"));

for (const pilot of pilots.filter((p) => !only || only.includes(p.repo.split("/")[1]))) {
  const { repo } = pilot;
  try {
    const plan = await planPilot(pilot, io);
    if (plan.state === "done") { tally.done++; console.log(`skip  ${repo} ${plan.why}`); continue; }
    if (plan.state === "wait") { tally.notReady++; console.log(`later ${repo} ${plan.why}`); continue; }
    if (plan.state === "left") { tally.left++; console.log(`left  ${repo} ${plan.why}`); continue; }
    if (!apply) { console.log(`would ${repo} ${plan.why}`); continue; }

    const { base, files, sha } = plan;
    const head = api(`repos/${repo}/git/ref/heads/${base}`).object.sha;
    const baseTree = api(`repos/${repo}/git/commits/${head}`).tree.sha;
    const tree = post(`repos/${repo}/git/trees`, { base_tree: baseTree, tree: files.map((f) => ({ path: f.path, mode: "100644", type: "blob", content: f.content })) }).sha;
    const commit = post(`repos/${repo}/git/commits`, { message: `${title}\n\n${signoff}`, tree, parents: [head] }).sha;
    try { post(`repos/${repo}/git/refs`, { ref: `refs/heads/${BRANCH}`, sha: commit }); }
    catch {
      // a run that stopped before it opened the PR left the branch behind: take it over unless someone else committed to it
      if (handMade(api(`repos/${repo}/compare/${base}...${BRANCH}`).commits, me.login, title)) { tally.left++; console.log(`left  ${repo} ${BRANCH} has commits this job did not make, not overwritten`); continue; }
      post(`repos/${repo}/git/refs/heads/${BRANCH}`, { sha: commit, force: true }, "PATCH");
    }
    const url = gh("pr", "create", "-R", repo, "--base", base, "--head", BRANCH, "--title", title, "--body", bodyFor(pilot, sha)).trim();
    tally.pr++; console.log(`pr    ${repo} ${url}`);
    settle(repo, base, url);
  } catch (e) { tally.fail++; console.log(`FAIL  ${repo} ${firstLine(e)}`); }
}

console.log(`\nendowment: ${tally.pr} opened, ${tally.done} already done, ${tally.notReady} not ready yet, ${tally.left} left alone, ${tally.fail} failed${apply ? "" : " (dry run, pass --apply)"}`);
if (tally.fail) process.exit(1);
