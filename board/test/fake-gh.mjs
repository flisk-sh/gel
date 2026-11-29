#!/usr/bin/env node
// Stands in for `gh` in the eval: dispatching a workflow records the request, the first `run list` says in progress,
// the next says completed, and `run download` writes a result built by the real actions-result.mjs.
// A body containing [leak] gives a record in which secret-scan failed.
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { result } from "../actions-result.mjs";

const DIR = process.env.BOARD_FAKE_GH_DIR;
mkdirSync(DIR, { recursive: true });
const a = process.argv.slice(2);
const field = (k) => a.map((x, i) => (a[i - 1] === "-f" && x.startsWith(k + "=") ? x.slice(k.length + 1) : null)).find((x) => x !== null);

if (a[0] === "workflow" && a[1] === "run") {
  const request = field("request_id");
  writeFileSync(join(DIR, `${request}.json`), JSON.stringify({ id: field("issue_id"), body: field("body") ?? "", calls: 0 }));
} else if (a[0] === "run" && a[1] === "list") {
  const rows = readdirSync(DIR).filter((f) => f.endsWith(".json")).map((f) => {
    const p = join(DIR, f), d = JSON.parse(readFileSync(p, "utf8")), request = f.replace(".json", "");
    d.calls++; writeFileSync(p, JSON.stringify(d));
    return { databaseId: 1000 + d.calls, displayTitle: `board ${d.id} ${request}`, status: d.calls < 2 ? "in_progress" : "completed", conclusion: d.calls < 2 ? "" : "success", url: `https://example.invalid/runs/${request}` };
  });
  console.log(JSON.stringify(rows));
} else if (a[0] === "run" && a[1] === "download") {
  const request = a[a.indexOf("-n") + 1].replace("board-result-", "");
  const d = JSON.parse(readFileSync(join(DIR, `${request}.json`), "utf8"));
  const leak = d.body.includes("[leak]");
  const record = JSON.stringify({ results: [{ guard: "secret-scan", pass: !leak, top: [] }, { guard: "pinned-actions", pass: true, top: [] }] });
  writeFileSync(join(a[a.indexOf("-D") + 1], "result.json"), JSON.stringify({ ...result(record, 1), prUrl: `https://example.invalid/pull/${request}` }));
} else if (a[0] === "run" && a[1] === "cancel") {
  // nothing to stop
} else {
  console.error("fake gh: unsupported", a.join(" "));
  process.exit(1);
}
