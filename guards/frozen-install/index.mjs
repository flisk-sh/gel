// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.

export const name = "frozen-install";
// Pre-flight on CI config: CI installs exactly what the lockfile says. A plain `npm install` or `bun install`
// can resolve versions nobody committed, so CI goes green on code nobody reviewed, and a poisoned release lands unseen.
// Fails when:
//   - a workflow `run:` line installs with npm, bun, yarn, pnpm or pip and uses no frozen form
//     (`npm ci`, `--frozen-lockfile`, `--immutable`, `--require-hashes`)
//   - a package.json lists dependencies and no lockfile sits next to it, nor next to the workspace root that lists it as a member
//     (a workspace keeps one lockfile, at its root: 104 of the 111 findings in two repositories were members, flisk-sh/gel#596)
// Global installs (`-g`, `--global`) are skipped.

import { inWorkspace, workspacesOf } from "../../lib/dependabot-alerts.mjs";

const INSTALL = /\b(?:(?:npm|bun|yarn|pnpm)\s+(?:install|i|add)|pip3?\s+install)\b/;
const FROZEN = /--frozen-lockfile|--immutable|--require-hashes|--locked|\bnpm\s+ci\b/;
const GLOBAL = /\s(?:-g|--global)\b/;
const LOCKS = ["bun.lock", "bun.lockb", "package-lock.json", "npm-shrinkwrap.json", "yarn.lock", "pnpm-lock.yaml"];

/** The folder of the workspace root above `dir` that lists it as a member ("" is the repo's root), or null. */
function workspaceRoot(dir, read) {
  const parts = dir.split("/");
  for (let i = parts.length - 1; i >= 0; i--) {
    const up = parts.slice(0, i).join("/");
    const rel = parts.slice(i).join("/");
    let pkg;
    try { pkg = JSON.parse(read(up ? `${up}/package.json` : "package.json")); } catch { continue; }
    const globs = workspacesOf(pkg).filter((w) => typeof w === "string");
    const left = globs.filter((w) => w.startsWith("!")).map((w) => w.slice(1));
    if (globs.some((w) => inWorkspace(w, rel)) && !left.some((w) => inWorkspace(w, rel))) return up;
  }
  return null;
}

export function run({ files, read }) {
  const findings = [];
  for (const f of files.filter((x) => /^\.github\/workflows\/[^/]+\.ya?ml$/.test(x))) {
    const text = read(f);
    if (text === null) continue;
    text.split("\n").forEach((line, i) => {
      if (/^\s*#/.test(line)) return;
      const cmd = line.replace(/\s+#.*$/, "");
      if (!INSTALL.test(cmd) || FROZEN.test(cmd) || GLOBAL.test(cmd)) return;
      // a bare `npm install` or `pip install` with no package and no -r is still an install from the manifest
      findings.push({ file: f, line: i + 1, message: `installs without a frozen lockfile: ${cmd.trim().replace(/^-\s*(run:\s*)?|^run:\s*/, "").slice(0, 80)}` });
    });
  }
  const set = new Set(files);
  for (const f of files.filter((x) => /(^|\/)package\.json$/.test(x) && !/(^|\/)node_modules\//.test(x))) {
    const text = read(f);
    if (text === null) continue;
    let pkg;
    try { pkg = JSON.parse(text); } catch { continue; }
    const deps = Object.keys(pkg.dependencies ?? {}).length + Object.keys(pkg.devDependencies ?? {}).length;
    if (!deps) continue;
    const dir = f.includes("/") ? f.slice(0, f.lastIndexOf("/") + 1) : "";
    // on a pull request `files` holds only the changed files, so a lockfile the PR did not touch is looked up on disk
    const locked = (at) => LOCKS.some((l) => set.has(at + l) || read(at + l) !== null);
    const root = locked(dir) || !dir ? null : workspaceRoot(dir.slice(0, -1), read);
    if (!locked(dir) && (root === null || !locked(root && `${root}/`))) findings.push({ file: f, line: 1, message: "has dependencies and no lockfile next to it" });
  }
  return { pass: findings.length === 0, findings };
}
