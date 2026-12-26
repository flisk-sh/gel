#!/usr/bin/env node
// Cuts the next flisk-sh/gel release by itself: takes the newest main commit whose selftest and GEL checks passed, and when it
// is ahead of the latest release, publishes vX.Y.Z there with GitHub's generated notes (feat → minor, anything else → patch).
// Publishing fires move-v1.yml, so `@v1` follows. A breaking change stops the run: a major release is cut by hand.
// Usage: node scripts/auto-release.mjs [--wait] [--apply]   (without --apply it only reports what it would release)
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readCheckRuns } from "../lib/check-runs.mjs";
import { gateVerdict, nextVersion, tagCommit } from "../lib/auto-release.mjs";

const argv = process.argv.slice(2);
const apply = argv.includes("--apply");
const wait = argv.includes("--wait");
const REPO = process.env.GITHUB_REPOSITORY || "flisk-sh/gel";
const GH = process.env.GH_BIN || ["/usr/bin/gh", "/usr/local/bin/gh", "/opt/homebrew/bin/gh"].find((p) => existsSync(p));
if (!GH) { console.log("stop  gh not found in /usr/bin, /usr/local/bin or /opt/homebrew/bin (set GH_BIN)"); process.exit(1); }
const api = (path) => JSON.parse(execFileSync(GH, ["api", path], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26 }) || "null");
const post = (path, body) => JSON.parse(execFileSync(GH, ["api", "-X", "POST", path, "--input", "-"], { input: JSON.stringify(body), encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }));

if (["1", "true", "on", "yes"].includes(String(process.env.GEL_PAUSE ?? "").toLowerCase())) { console.log("GEL_PAUSE is set: nothing to do"); process.exit(0); }

const verdict = (sha) => gateVerdict(readCheckRuns(api, REPO, sha));
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
if (wait) {
  const head = api(`repos/${REPO}/commits/main`).sha;
  for (let i = 0; i < 40 && verdict(head) === "pending"; i++) { if (!i) console.log(`wait  ${head.slice(0, 7)} checks are still running`); sleep(30_000); }
}
let target;
for (const c of api(`repos/${REPO}/commits?sha=main&per_page=20`)) {
  const v = verdict(c.sha);
  if (v === "green") { target = c.sha; break; }
  console.log(`pass over ${c.sha.slice(0, 7)}: ${v}`);
}
if (!target) { console.log("stop  none of the last 20 main commits is green"); process.exit(0); }

const latest = api(`repos/${REPO}/releases?per_page=30`).find((r) => !r.draft && !r.prerelease)?.tag_name;
// the last release must have moved `@v1` (move-v1.yml): exit red so the alarm job opens an issue, rather than releasing on top
if (latest?.startsWith("v1.")) {
  const [rel, v1] = [tagCommit(api, REPO, latest), tagCommit(api, REPO, "v1")];
  if (rel !== v1) { console.log(`alarm @v1 is at ${v1?.slice(0, 7) ?? "(missing)"}, not at ${latest} (${rel?.slice(0, 7)}): move-v1.yml did not run or failed`); process.exit(1); }
}
const cmp = latest ? api(`repos/${REPO}/compare/${latest}...${target}`) : null;
if (cmp && cmp.status !== "ahead") { console.log(`done  ${target.slice(0, 7)} is already in ${latest} (${cmp.status})`); process.exit(0); }
const next = nextVersion(latest, (cmp?.commits ?? []).map((c) => c.commit.message));
if (next.stop) { console.log(`stop  ${next.stop}`); process.exit(0); }

console.log(`${apply ? "cut " : "would cut"} ${next.tag} at ${target.slice(0, 7)} (${cmp.ahead_by} commits since ${latest})`);
if (!apply) process.exit(0);
const rel = post(`repos/${REPO}/releases`, { tag_name: next.tag, target_commitish: target, name: next.tag, generate_release_notes: true, make_latest: "true" });
console.log(`released ${rel.html_url}`);
