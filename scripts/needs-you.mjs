#!/usr/bin/env node
// Writes the one issue that lists what waits for the owner across the public repositories (lib/needs-you.mjs, ADR 0034).
//   node scripts/needs-you.mjs [--org flisk-sh] [--apply]     without --apply it prints the list and writes nothing
import { orgGh } from "../lib/org-pr.mjs";
import { body, isEmpty, sections, TITLE } from "../lib/needs-you.mjs";
import { retry } from "../lib/open-issues.mjs";
import { raise, resolve } from "../lib/stuck.mjs";
import { judgePulls, NOBODY } from "../lib/ethics-gate.mjs";
import { isRules } from "../templates/shared/ethics/ethics.js";

const g = orgGh(process.argv.slice(2).filter((a) => a !== "--apply"), () => Infinity);
const { opt, org } = g;
const gh = (...a) => retry(() => g.gh(...a));
const home = `${org}/gel`, at = new Date().toISOString();
const COMMON = "number title url createdAt labels(first:20){nodes{name}}";
const PRS = `pullRequests(states:OPEN,first:100){totalCount nodes{${COMMON} isDraft isCrossRepository mergeable reviewDecision commits(last:1){nodes{commit{statusCheckRollup{state}}}}}}`;
const LABELLED = `issues(states:OPEN,first:50,labels:["ready-for-human","needs: owner decision"]){totalCount nodes{${COMMON}}}`;
const graphql = (query, jq, ...vars) => gh("api", "graphql", "--paginate", "-f", `query=${query}`, ...vars, "--jq", `${jq} | @json`).trim().split("\n").filter(Boolean).flatMap((l) => JSON.parse(l));

// Each repository's own lists, not GitHub's search: on a runner the search for open pull requests answered with 1,748 results,
// the number of open issues, and stopped at 908 (2026-12-23).
const repos = graphql(`query($org:String!,$endCursor:String){organization(login:$org){repositories(first:20,after:$endCursor,privacy:PUBLIC,isArchived:false){pageInfo{hasNextPage endCursor} nodes{nameWithOwner ${PRS} ${LABELLED}}}}}`, ".data.organization.repositories.nodes", "-f", `org=${org}`);
if (!repos.some((r) => r.nameWithOwner === home)) throw new Error(`${home} is not in the list of repositories GitHub returned`);
const own = graphql("query($o:String!,$n:String!,$endCursor:String){repository(owner:$o,name:$n){issues(states:OPEN,first:100,after:$endCursor){pageInfo{hasNextPage endCursor} nodes{" + COMMON + "}}}}", ".data.repository.issues.nodes", "-f", `o=${org}`, "-f", "n=gel");
const all = (repo, list) => {
  // a short answer would read as "nothing waits for you"
  if (list.nodes.length < list.totalCount) throw new Error(`${repo} has ${list.totalCount} and GitHub returned ${list.nodes.length}`);
  return list.nodes.map((n) => plain(repo, n));
};
const plain = (repo, n) => ({
  repo, number: n.number, title: n.title, url: n.url, createdAt: n.createdAt, labels: n.labels.nodes.map((l) => l.name),
  draft: n.isDraft, fork: n.isCrossRepository, mergeable: n.mergeable, review: n.reviewDecision, checks: n.commits?.nodes[0]?.commit.statusCheckRollup?.state ?? null,
});
const prs = repos.flatMap((r) => all(r.nameWithOwner, r.pullRequests));
const labelled = repos.flatMap((r) => all(r.nameWithOwner, r.issues));
const issues = [...new Map([...labelled, ...own.map((n) => plain(home, n))].map((i) => [i.url, i])).values()];
console.error(`${repos.length} repositories, ${prs.length} open pull requests, ${labelled.length} labelled issues, ${own.length} open issues in ${home}`);
const s = sections({ prs, issues, home });
// What the ethics gate would say about pull requests from outside (ADR 0120). A fault here must not cost the owner the morning list.
const rest = (path) => JSON.parse(gh("api", path));
const readRules = () => {
  try { const r = JSON.parse(Buffer.from(rest(`repos/${org}/connectors/contents/ethics/rules.json`).content, "base64").toString()); if (isRules(r)) return r; } catch { /* below */ }
  console.error("the trust list could not be read: nobody is trusted");
  return NOBODY;
};
const judged = [];
const outside = prs.filter((p) => p.fork && !p.draft);
if (outside.length) {
  const read = outside.flatMap((pr) => {
    try {
      const p = rest(`repos/${pr.repo}/pulls/${pr.number}`);
      return [{ pr, repo: pr.repo, author: p.user?.login ?? "", title: p.title, body: p.body ?? "", files: rest(`repos/${pr.repo}/pulls/${pr.number}/files?per_page=100`), changed: p.changed_files }];
    } catch { console.error(`${pr.url} could not be read, so it is not judged`); return []; }
  });
  judged.push(...judgePulls(read, readRules()));
}
const text = body(s, { at, judged });
console.log(text);
// the signs, for somebody at a terminal: the log of a public repository's workflow is public too
if (process.argv.includes("--why") && !process.env.CI) for (const j of judged) console.log(`${j.answer.padEnd(8)} ${j.pr.url} ${j.why.join("; ")}`);
if (process.argv.includes("--apply")) {
  const write = (a) => g.gh(...a);
  if (isEmpty(s)) console.log(resolve(write, home, TITLE, "Nothing waits for you.") ? "closed" : "nothing to write");
  else console.log(raise(write, home, TITLE, text));
}
