// `gel fix third-party-hosts`: runs the fixer of lib/fix-third-party-hosts.mjs on a checkout, with real downloads, and writes what it planned.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { execFileSync } from "node:child_process";
import { loadConfig } from "./config.mjs";
import { walk } from "./fs.mjs";
import { planThirdPartyHosts } from "./fix-third-party-hosts.mjs";
import { getAsset } from "./fetch-assets.mjs";

export async function fixThirdPartyHosts(root, findings, { get = getAsset } = {}) {
  if (!findings.length) return { files: [], fixed: 0, unresolved: [] };
  const files = walk(root);
  const read = (f) => { try { return readFileSync(join(root, f), "utf8"); } catch { return null; } };
  const plan = await planThirdPartyHosts({ files, read, get, own: loadConfig(root).own_hosts });
  for (const f of plan.files) {
    mkdirSync(dirname(join(root, f.path)), { recursive: true });
    writeFileSync(join(root, f.path), f.bytes ?? f.content);
  }
  // the guards read tracked files (git ls-files): a new file must be known to git before they judge the result
  try { if (plan.files.length) execFileSync("/usr/bin/git", ["add", "-N", "--", ...plan.files.map((f) => f.path)], { cwd: root, stdio: "ignore" }); } catch { /* not a git checkout */ }
  return { files: plan.files.map((f) => f.path), fixed: plan.notes.length, unresolved: plan.unresolved.map((u) => ({ file: u.file, line: u.line, why: u.why })) };
}
