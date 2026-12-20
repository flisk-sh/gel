// A lockfile behind package.json is the repo's own bug, and a frozen install only shows it: the install fixers skip the freeze
// (repoLocks in lib/fix-codescan.mjs), so their finding never cleared (flisk-sh/flisk-template-launch#58; readme-score#137 had
// its bun.lock synced by hand). `gel fix` runs this first: it regenerates each drifted lockfile from package.json, with no
// install and no scripts, so the fixer can freeze the line and the PR carries the lockfile. ADR-0010.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { lockInSync } from "./fix-codescan.mjs";

const LOCKS = { bun: ["bun.lock", "bun.lockb"], npm: ["package-lock.json"] };
const SYNC = { bun: ["bun", ["install", "--lockfile-only", "--ignore-scripts"]], npm: ["npm", ["install", "--package-lock-only", "--ignore-scripts", "--no-audit", "--no-fund"]] };

export function syncLock(dir, tool, run = spawnSync) {
  const c = SYNC[tool];
  if (!c) return false;
  const r = run(c[0], c[1], { cwd: dir, encoding: "utf8", timeout: 300_000, env: { PATH: process.env.PATH, HOME: process.env.HOME } });
  return !r.error && r.status === 0;
}

// Returns [path, bytes before] for each lockfile it synced. One the sync cannot fix is put back as it was.
export function syncDriftedLocks(root, files = [], { verify = lockInSync, sync = syncLock } = {}) {
  const dirs = new Set(["", ...files.filter((f) => /(^|\/)package\.json$/.test(f)).map((f) => (f.includes("/") ? dirname(f) + "/" : ""))]);
  const synced = [];
  for (const d of dirs) for (const [tool, names] of Object.entries(LOCKS)) {
    const present = names.filter((n) => existsSync(join(root, d + n)));
    if (!present.length || verify(join(root, d), tool)) continue;
    const saved = present.map((n) => [d + n, readFileSync(join(root, d + n))]);
    if (sync(join(root, d), tool) && verify(join(root, d), tool)) synced.push(...saved);
    else for (const [f, bytes] of saved) writeFileSync(join(root, f), bytes);
  }
  return synced;
}

// After the fixer: keep a synced lockfile only if a line was frozen with it; otherwise put it back.
export function keepSynced(root, synced, fixed) {
  const kept = [];
  for (const [f, bytes] of synced) {
    if (fixed && !readFileSync(join(root, f)).equals(bytes)) kept.push(f);
    else writeFileSync(join(root, f), bytes);
  }
  return kept;
}
