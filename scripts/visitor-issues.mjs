#!/usr/bin/env node
// Prints visitor-issues.json: what visitors of our sites ran into and where each fix stands (lib/visitor-issues.mjs, docs/adr/0064). The hourly
// "Red default branches" workflow publishes it on the red-defaults branch. Prints nothing when analytics does not answer, so the file
// of the hour before stays: an empty list would say that all is well.
import { LOOKS, URL_ISSUES, branchOf, listOf } from "../lib/visitor-issues.mjs";
import { TASKS, isLate, lastRunOf } from "../lib/cloud-tasks.mjs";
import { orgGh } from "../lib/org-pr.mjs";

if (["1", "true", "on", "yes"].includes(String(process.env.GEL_PAUSE ?? "").toLowerCase())) { console.error("GEL_PAUSE is set: nothing to do"); process.exit(0); }
const { gh, api, firstLine, notFound, org } = orgGh(process.argv.slice(2), () => Infinity);
let json = null;
try {
  const res = await fetch(URL_ISSUES, { headers: { "user-agent": "gel-visitor-issues/1.0 (+https://github.com/flisk-sh/gel)" }, signal: AbortSignal.timeout(20_000) });
  if (res.ok) json = await res.json(); else console.error(`analytics answered ${res.status}`);
} catch (e) { console.error(`analytics did not answer: ${firstLine(e)}`); }
const names = json ? gh("api", "--paginate", `orgs/${org}/repos?per_page=100&type=public`, "--jq", ".[]|select(.archived==false and .fork==false)|.name").split("\n").filter(Boolean) : [];
// Asked for by its branch: an issue stays 30 days, and a busy repository has more than 100 newer pull requests by then.
const pullsOf = (repo, id) => api(`repos/${org}/${repo}/pulls?state=all&head=${org}:${branchOf(repo, id)}&per_page=100`).filter((p) => p.head?.repo?.full_name === `${org}/${repo}`).map((p) => ({ state: p.state, merged_at: p.merged_at, html_url: p.html_url, ref: p.head.ref }));
const lookOf = (id) => { try { return JSON.parse(Buffer.from(api(`repos/${org}/gel/contents/${id}.json?ref=${LOOKS}`).content, "base64").toString("utf8")); } catch { return null; } };
// Whether the task that fixes these still runs, for the card in analytics (docs/adr/0069). When GitHub cannot say, the list goes out without it.
const fixerOf = () => {
  const task = TASKS.find((t) => t.name === "fix-red-main");
  try { const last = lastRunOf(task.name, { api, home: `${org}/gel`, notFound }); return { last, late: isLate(task, last) }; }
  catch (e) { console.error(`the last run of the fixer is not known: ${firstLine(e)}`); return undefined; }
};
const list = listOf(json, { org, names, pullsOf, lookOf, fixer: json ? fixerOf() : undefined });
if (list) { console.log(JSON.stringify(list, null, 2)); console.error(`${list.issues.length} visitor issue(s), ${list.issues.filter((i) => i.status === "waiting").length} waiting`); }
