// No node imports here: this file also runs in a browser. Flags an npm entry in .github/dependabot.yml for a folder whose only
// lockfile is bun.lock. Dependabot's npm updater cannot write that file: its run fails, or it raises package.json alone and
// every frozen install stops. The `bun` updater writes it.
import { parseYaml } from "../../lib/yaml-lite.mjs";

export const name = "dependabot-lockfile";
const CONFIG = /^\.github\/dependabot\.ya?ml$/;
const NPM_LOCK = ["package-lock.json", "npm-shrinkwrap.json", "yarn.lock", "pnpm-lock.yaml"];
export const folderOf = (d) => String(d).split("/").filter((x) => x && x !== ".").join("/");
const at = (dir, f) => (dir ? `${dir}/${f}` : f);

/** Pure: does this folder have a bun.lock and no lockfile the npm updater writes? */
export const bunOnly = (dir, has) => has(at(dir, "bun.lock")) && !NPM_LOCK.some((f) => has(at(dir, f)));

/** The folders an `updates` entry names. */
export const foldersOf = (u) => [u?.directory, ...(Array.isArray(u?.directories) ? u.directories : [])].filter((d) => typeof d === "string").map(folderOf);

export function run({ files, read }) {
  const file = files.find((f) => CONFIG.test(f));
  const text = file ? read(file) : null;
  let updates;
  try { updates = text == null ? null : parseYaml(text)?.updates; } catch { /* not YAML we read: skip rather than guess */ }
  if (!Array.isArray(updates)) return { pass: true, findings: [] };
  // on a pull request `files` holds only what changed, so a lockfile is looked up on disk too
  const has = (f) => files.includes(f) || read(f) !== null;
  const lines = text.split("\n").flatMap((l, i) => (/^\s*(?:-\s+)?package-ecosystem\s*:/.test(l) ? [i + 1] : []));
  const findings = [];
  for (const [n, u] of updates.entries()) {
    if (u?.["package-ecosystem"] !== "npm") continue;
    const bad = foldersOf(u).filter((d) => !d.includes("*") && bunOnly(d, has));
    if (bad.length) findings.push({ file, line: lines.length === updates.length ? lines[n] : 0, entry: n, message: `npm updates read ${bad.map((d) => `/${d}`).join(", ")}, where the only lockfile is bun.lock, which the npm updater cannot write: use package-ecosystem: "bun"` });
  }
  return { pass: findings.length === 0, findings };
}
