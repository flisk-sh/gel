// 2026-12-24, 23:50 UTC: a run after a dogfood run cancelled the waiting full merge run, then stayed for gel alone (docs/adr/0031).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { mergeStay } from "../lib/heartbeat.mjs";

test("a run after dogfood that pushed the full run out of the queue does the full run's work", () => {
  // 2026-12-24: the beat's run of 23:47 waited behind the one of 23:21, and a dogfood run cancelled it at 23:50
  const at = new Date("2026-12-24T23:50:33Z");
  const queue = [
    { event: "workflow_run", conclusion: null, created_at: "2026-12-24T23:50:33Z" },
    { event: "workflow_dispatch", conclusion: "cancelled", created_at: "2026-12-24T23:47:47Z" },
    { event: "workflow_dispatch", conclusion: "success", created_at: "2026-12-24T23:21:42Z" },
  ];
  assert.deepEqual(mergeStay("workflow_run", queue, at), { wait: 30, waitFor: "" });
  assert.deepEqual(mergeStay("workflow_run", [{ event: "schedule", conclusion: "success", created_at: "2026-12-24T23:45:00Z" }], at), { wait: 15, waitFor: "gel" });
  for (const event of ["schedule", "workflow_dispatch"]) assert.deepEqual(mergeStay(event, [], at), { wait: 30, waitFor: "" });
  assert.deepEqual(mergeStay("workflow_run", [], at), { wait: 30, waitFor: "" }, "an unread list proves no full run");
});

// The script with a gh that answers with `runs`, or fails.
const stay = (event, runs) => {
  const dir = mkdtempSync(join(tmpdir(), "merge-stay-"));
  try {
    const gh = join(dir, "gh");
    writeFileSync(gh, `#!${process.execPath}\n${runs ? `console.log(${JSON.stringify(JSON.stringify(runs))})` : "process.exit(1)"};\n`);
    chmodSync(gh, 0o755);
    const script = fileURLToPath(new URL("../scripts/merge-stay.mjs", import.meta.url));
    return execFileSync(process.execPath, [script], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], env: { ...process.env, PATH: `${dir}${delimiter}${process.env.PATH}`, GITHUB_REPOSITORY: "o/gel", GITHUB_EVENT_NAME: event } });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

test("the script prints the answer as step outputs, and a full run when the list cannot be read", () => {
  const full = [{ event: "workflow_dispatch", conclusion: null, created_at: new Date().toISOString() }];
  assert.equal(stay("workflow_run", full), "wait=15\nwait_for=gel\n");
  assert.equal(stay("workflow_run", [{ ...full[0], conclusion: "cancelled" }]), "wait=30\nwait_for=\n");
  assert.equal(stay("workflow_run", null), "wait=30\nwait_for=\n");
  assert.equal(stay("schedule", null), "wait=30\nwait_for=\n");
});
