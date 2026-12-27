#!/usr/bin/env node
// Writes fix-report.json and fix-report.md: what each GEL fixer found, proposed, merged, got right the first time and had reverted (lib/fix-report.mjs).
//   node scripts/fix-report.mjs [--org flisk-sh] [--days 30] [--previous fix-report.json] [--out .]
// Reads only. .github/workflows/fix-report.yml publishes both files on the `fix-report` branch.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { FIXER_NAMES } from "../lib/fixers.mjs";
import { REWORK_FIELDS, REWORK_PAGE, fromNode } from "../lib/first-try.mjs";
import { orgGh } from "../lib/org-pr.mjs";
import { addDay, daysAgo, findingsNow, markdown, rows } from "../lib/fix-report.mjs";

const { opt, gh, firstLine, org } = orgGh(process.argv.slice(2), () => Infinity);
const days = Number(opt("days") ?? 30), at = new Date().toISOString(), day = at.slice(0, 10);
const since = new Date(Date.parse(at) - days * 86_400_000).toISOString().slice(0, 10);
const query = (fields, size) => `query($q:String!,$endCursor:String){search(query:$q,type:ISSUE,first:${size},after:$endCursor){issueCount pageInfo{hasNextPage endCursor} nodes{... on PullRequest{number title state headRefName repository{nameWithOwner} ${fields}}}}}`;
// GitHub's search stops at 1,000 results: a longer window has to say so instead of counting short
const search = (q, fields = "", size = 100) => {
  const pages = gh("api", "graphql", "--paginate", "-f", `query=${query(fields, size)}`, "-f", `q=${q}`, "--jq", ".data.search | {n: .issueCount, prs: .nodes} | @json").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const prs = pages.flatMap((p) => p.prs);
  if ((pages[0]?.n ?? 0) > prs.length) throw new Error(`the search found ${pages[0].n} pull requests and returned ${prs.length}: use a smaller --days`);
  return prs;
};

const prs = search(`org:${org} is:pr head:gel/fix- created:>=${since}`, REWORK_FIELDS, REWORK_PAGE).map(fromNode);
const reverts = search(`org:${org} is:pr is:merged in:title Revert created:>=${since}`).map((r) => ({ repo: r.repository.nameWithOwner, title: r.title }));
const stuck = JSON.parse(gh("issue", "list", "-R", `${org}/gel`, "--state", "open", "--search", "GEL autofix stuck in:title", "--limit", "200", "--json", "title")).map((i) => i.title);
let data = null;
try { data = await (await fetch("https://cilytics.flisk.si/data.json", { signal: AbortSignal.timeout(30_000) })).json(); } catch (e) { console.error(`Cilytics could not be read, findings are left out: ${firstLine(e)}`); }
let history = [];
try { history = JSON.parse(readFileSync(opt("previous") ?? "", "utf8")).history ?? []; } catch { /* the first run has none */ }

const now = findingsNow(data, FIXER_NAMES);
const list = rows({ fixers: FIXER_NAMES, prs, reverts, stuck, now, before: daysAgo(history, day, 7) });
const out = opt("out") ?? ".";
writeFileSync(join(out, "fix-report.json"), `${JSON.stringify({ at, days, fixers: list, history: addDay(history, day, now) }, null, 2)}\n`);
writeFileSync(join(out, "fix-report.md"), markdown(list, { at, days }));
console.log(markdown(list, { at, days }));
