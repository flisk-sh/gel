#!/usr/bin/env node
// Adds what Ranker found to the awesome lists (docs/adr/0132): one PR per list on gel/found, merged by the merge-green job,
// and one draft on gel/found-ask for what a person should look at. Runs only GEL's code, never a list's. Dry run unless --apply.
import { orgGh } from "../lib/org-pr.mjs";
import { parseMax } from "../lib/bump-pin.mjs";
import { ALL_LISTS, LISTS, BRANCH, ASK_BRANCH, DRY, PER_DAY, CATALOG, TITLE, reposIn, candidates, factsHold, promptOf, readVerdict, entryOf, judge, bodyOf } from "../lib/found.mjs";

const { gh, api, post, read, notFound, firstLine, apply, signoff, org } = orgGh(process.argv.slice(2), parseMax);
if (!process.env.FLISK_INFERENCE_KEY) { console.log("stop  no FLISK_INFERENCE_KEY: nothing is added"); process.exit(1); }

const res = await fetch(CATALOG, { signal: AbortSignal.timeout(30_000) });
if (!res.ok) throw new Error(`Ranker's catalog answered ${res.status}`);
const catalog = await res.json();

// in any list, or ever proposed (also merged and removed since, or closed)
const seen = new Set();
for (const name of ALL_LISTS) for (const r of reposIn(read(`${org}/${name}`, "README.md", "HEAD") ?? "")) seen.add(r);
const open = new Map();
for (const list of LISTS) {
  const repo = `${org}/${list.repo}`;
  for (const branch of [BRANCH, ASK_BRANCH]) {
    for (const pr of api(`repos/${repo}/pulls?state=all&per_page=100&head=${org}:${branch}`)) {
      if (pr.state === "open") open.set(`${repo} ${branch}`, pr);
      for (const f of api(`repos/${repo}/pulls/${pr.number}/files?per_page=100`)) {
        const m = /"repo": "([^"]+)"/.exec(f.patch ?? "");
        if (m) seen.add(m[1].toLowerCase());
      }
    }
  }
}

let failed = 0, read_ok = 0, unread = 0;
for (const list of LISTS) {
  const repo = `${org}/${list.repo}`;
  try {
    const base = api(`repos/${repo}`).default_branch;
    const rules = /## What we accept\n([\s\S]*?)(?=\n## |$)/.exec(read(repo, "CONTRIBUTING.md", base) ?? "")?.[1];
    if (!rules) throw new Error("CONTRIBUTING.md has no \"What we accept\"");
    const files = api(`repos/${repo}/contents/docs/${list.id}?ref=${base}`);
    const taken = new Set(files.map((f) => f.name.replace(/\.json$/, "")));
    for (const f of files) {
      const text = read(repo, f.path, base) ?? "";
      for (const r of reposIn(text)) seen.add(r);
      const m = /"repo": "([^"]+)"/.exec(text);
      if (m) seen.add(m[1].toLowerCase());
    }
    for (const d of JSON.parse(read(repo, "docs/declined.json", base) ?? "[]")) seen.add(String(d.repo).toLowerCase());

    const added = [], asked = [], declined = [];
    let judged = 0;
    for (const item of candidates(catalog, list, seen)) {
      if (judged >= PER_DAY) break;
      let facts;
      try { facts = api(`repos/${item.repo}`); } catch (e) { if (notFound(e)) continue; throw e; }
      if (factsHold(facts)) continue;
      let readme;
      try { readme = Buffer.from(api(`repos/${item.repo}/readme`).content, "base64").toString("utf8"); }
      catch (e) { if (notFound(e)) continue; throw e; }
      judged++;
      seen.add(item.repo.toLowerCase());
      try {
        const v = readVerdict(await judge(promptOf(list, rules, item, readme)), list);
        read_ok++;
        console.log(`${v.verdict.padEnd(6)} ${list.repo} ${item.repo}: ${v.why}`);
        if (v.verdict === "no") { declined.push({ repo: item.repo, why: v.why }); continue; }
        const file = entryOf(list, item, v, taken);
        taken.add(file.id);
        (v.verdict === "yes" ? added : asked).push({ repo: item.repo, why: v.why, ...file });
      } catch (e) { // nothing is added; it is asked again next run
        const down = /^inference returned|fetch failed|timeout|aborted/i.test(e.message);
        if (down) failed++; else unread++;
        console.log(`${down ? "FAIL" : "skip"}  ${list.repo} ${item.repo} ${firstLine(e)}`);
      }
    }
    if (!apply) continue;

    for (const [branch, entries, noes, ask] of [[BRANCH, added, declined, false], [ASK_BRANCH, asked, [], true]]) {
      if (!entries.length && !noes.length) continue;
      const pr = open.get(`${repo} ${branch}`);
      // on the open pull request's head, so that what it holds stays; else on the base, on a fresh branch
      const head = pr ? pr.head.sha : api(`repos/${repo}/git/ref/heads/${base}`).object.sha;
      const tree = entries.map((e) => ({ path: e.path, mode: "100644", type: "blob", content: e.content }));
      if (noes.length) {
        const before = JSON.parse(read(repo, "docs/declined.json", head) ?? "[]");
        tree.push({ path: "docs/declined.json", mode: "100644", type: "blob", content: `${JSON.stringify([...before, ...noes], null, 1)}\n` });
      }
      const made = post(`repos/${repo}/git/trees`, { base_tree: api(`repos/${repo}/git/commits/${head}`).tree.sha, tree }).sha;
      const commit = post(`repos/${repo}/git/commits`, { message: `${TITLE}\n\n${signoff}`, tree: made, parents: [head] }).sha;
      if (pr) post(`repos/${repo}/git/refs/heads/${branch}`, { sha: commit }, "PATCH");
      else {
        try { gh("api", "-X", "DELETE", `repos/${repo}/git/refs/heads/${branch}`); } catch { /* there was none */ }
        post(`repos/${repo}/git/refs`, { ref: `refs/heads/${branch}`, sha: commit });
      }
      const body = bodyOf(entries, noes, ask);
      if (pr) { post(`repos/${repo}/pulls/${pr.number}`, { body: `${pr.body ?? ""}\n\n---\n\n${body}` }, "PATCH"); console.log(`moved ${pr.html_url}`); continue; }
      const url = post(`repos/${repo}/pulls`, { title: TITLE, head: branch, base, body, draft: ask || DRY }).html_url;
      console.log(`pr    ${url}`);
    }
  } catch (e) { failed++; console.log(`FAIL  ${repo} ${firstLine(e)}`); }
}
// one odd answer from a small model is expected; a run where not one could be read is a fault
if (failed || (unread && !read_ok)) process.exit(1);
