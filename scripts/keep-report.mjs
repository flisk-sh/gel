#!/usr/bin/env node
// Writes keep-report.json and keep-report.md: which checks ran where, what they found, and which may go (lib/keep-report.mjs, ADR 0090).
//   node scripts/keep-report.mjs [--org flisk-sh] [--days 30] [--runs 10] [--previous keep-report.json] [--out .]
// Reads only: the gel-record artifacts of each repository. .github/workflows/keep-report.yml publishes both files on the `keep-report` branch.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CARDS } from "../lib/guards.mjs";
import { addMonth, markdown, tally } from "../lib/keep-report.mjs";
import { ghBin, orgGh } from "../lib/org-pr.mjs";

const { opt, api, firstLine, org } = orgGh(process.argv.slice(2), () => Infinity);
const days = Number(opt("days") ?? 30), perRepo = Number(opt("runs") ?? 10), day = new Date().toISOString().slice(0, 10);
const since = Date.parse(day) - days * 86_400_000;
const dir = mkdtempSync(join(tmpdir(), "gel-keep-"));

function repos() {
  const out = [];
  for (let page = 1; ; page++) {
    const list = api(`orgs/${org}/repos?per_page=100&page=${page}`);
    out.push(...list.filter((r) => !r.archived && !r.fork).map((r) => r.full_name));
    if (list.length < 100) return out;
  }
}

// the last line of gel-record.jsonl in one artifact
function record(repo, id) {
  const zip = join(dir, "record.zip");
  writeFileSync(zip, execFileSync(ghBin(), ["api", `repos/${repo}/actions/artifacts/${id}/zip`], { maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "pipe"], timeout: 60_000 }));
  const text = execFileSync("/usr/bin/unzip", ["-p", zip, "gel-record.jsonl"], { encoding: "utf8", maxBuffer: 1 << 26 });
  return JSON.parse(text.trim().split("\n").at(-1));
}

const runs = [], seen = new Set();
let unread = 0, failed = 0;
for (const repo of repos()) {
  let list;
  try { list = api(`repos/${repo}/actions/artifacts?name=gel-record&per_page=100`).artifacts ?? []; }
  catch (e) { failed++; console.error(`records of a repository could not be listed: ${firstLine(e).replaceAll(repo, "it")}`); continue; }
  // newest first, spread over the window, so that one busy day does not stand for the month
  const recent = list.filter((a) => !a.expired && Date.parse(a.created_at) >= since);
  const step = Math.max(1, Math.floor(recent.length / perRepo));
  for (const a of recent.filter((_, i) => i % step === 0).slice(0, perRepo)) {
    try { runs.push({ repo, record: record(repo, a.id) }); seen.add(repo); } catch { unread++; }
  }
}
rmSync(dir, { recursive: true, force: true });
if (!runs.length) { console.error("no run record could be read: nothing is written, so that an empty look does not count as quiet"); process.exit(1); }

let history = [], labels = [];
try { history = JSON.parse(readFileSync(opt("previous") ?? "", "utf8")).history ?? []; } catch { /* the first run has none */ }
try { labels = JSON.parse(readFileSync(new URL("../docs/gel-labels.json", import.meta.url), "utf8")); } catch { /* nothing judged */ }
history = addMonth(history, day, tally(runs));
const text = markdown(history, Object.values(CARDS), labels, { day, repos: seen.size, unread: unread + failed });
const out = opt("out") ?? ".";
writeFileSync(join(out, "keep-report.json"), `${JSON.stringify({ at: new Date().toISOString(), history }, null, 2)}\n`);
writeFileSync(join(out, "keep-report.md"), text);
console.log(text);
