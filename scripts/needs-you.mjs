#!/usr/bin/env node
// Writes the one issue that lists what waits for the owner across the public repositories (lib/needs-you.mjs, ADR 0034).
//   node scripts/needs-you.mjs [--org flisk-sh] [--apply]     without --apply it prints the list and writes nothing
import { orgGh } from "../lib/org-pr.mjs";
import { body, isEmpty, sections, TITLE } from "../lib/needs-you.mjs";
import { retry } from "../lib/open-issues.mjs";
import { raise, resolve } from "../lib/stuck.mjs";

const g = orgGh(process.argv.slice(2).filter((a) => a !== "--apply"), () => Infinity);
const { opt, org } = g;
const gh = (...a) => retry(() => g.gh(...a));
const home = `${org}/gel`, at = new Date().toISOString();
const COMMON = "number title url createdAt repository{nameWithOwner} labels(first:20){nodes{name}}";
const QUERY = `query($q:String!,$endCursor:String){search(query:$q,type:ISSUE,first:50,after:$endCursor){issueCount pageInfo{hasNextPage endCursor} nodes{... on Issue{${COMMON}} ... on PullRequest{${COMMON} isDraft isCrossRepository mergeable reviewDecision commits(last:1){nodes{commit{statusCheckRollup{state}}}}}}}}`;
// GitHub reads org: and repo: together as "either", so a search has one of them
const search = (q, scope = `org:${org}`) => {
  const pages = gh("api", "graphql", "--paginate", "-f", `query=${QUERY}`, "-f", `q=${scope} is:public archived:false is:open ${q}`, "--jq", ".data.search | @json").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const nodes = pages.flatMap((p) => p.nodes);
  // a short answer would read as "nothing waits for you"
  if (nodes.length < (pages[0]?.issueCount ?? 0)) throw new Error(`GitHub found ${pages[0].issueCount} for "${q}" and returned ${nodes.length}`);
  return nodes.map((n) => ({
    repo: n.repository.nameWithOwner, number: n.number, title: n.title, url: n.url, createdAt: n.createdAt, labels: n.labels.nodes.map((l) => l.name),
    draft: n.isDraft, fork: n.isCrossRepository, mergeable: n.mergeable, review: n.reviewDecision, checks: n.commits?.nodes[0]?.commit.statusCheckRollup?.state ?? null,
  }));
};

const prs = search("is:pr");
const labelled = search('is:issue label:"ready-for-human","needs: owner decision"');
const own = search("is:issue", `repo:${home}`);
const issues = [...new Map([...labelled, ...own].map((i) => [i.url, i])).values()];
const s = sections({ prs, issues, home });
const text = body(s, { at });
console.log(text);
if (process.argv.includes("--apply")) {
  const write = (a) => g.gh(...a);
  if (isEmpty(s)) console.log(resolve(write, home, TITLE, "Nothing waits for you.") ? "closed" : "nothing to write");
  else console.log(raise(write, home, TITLE, text));
}
