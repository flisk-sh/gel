// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
//
// Mirrors SonarCloud githubactions:S6505 and S8543 where install-ignore-scripts skips: global installs without
// --ignore-scripts, global installs at @latest or no version, and `bun x` of an unpinned package.
// Existing hits are frozen in docs/gel.json as "workflow_global_install": {"baseline": {"<file>": <count>}}.
import { commandLines } from "../../lib/command-lines.mjs";

export const name = "workflow-global-install";

const isWorkflow = (f) => /^\.github\/workflows\/[^/]+\.ya?ml$/.test(f) || /^\.github\/actions\/.+\/action\.ya?ml$/.test(f);
const GLOBAL_INSTALL = /(?:^|[\s;&|(`'"])(?:npm|pnpm|bun|yarn\s+global)\s+(?:install|add|i)\s+([^;&|)`]*)/;
const BUNX = /(?:^|[\s;&|(`'"])bun\s+x\s+((?:-[\w-]+\s+)*)([^\s;&|)`'"-][^\s;&|)`'"]*)/;

export function hitsFor(file, text) {
  if (!isWorkflow(file)) return [];
  const out = [];
  commandLines(text).forEach(({ text: own, whole: line }, i) => {
    const g = GLOBAL_INSTALL.test(own) ? GLOBAL_INSTALL.exec(line) : null;
    if (g && /(^|\s)(-g|--global)(\s|$)/.test(g[1])) {
      if (!/--ignore-scripts/.test(line)) out.push({ file, line: i + 1, message: "global install runs package scripts, add --ignore-scripts (S6505)" });
      const pkgs = g[1].trim().split(/\s+/).filter((w) => !w.startsWith("-")).map((w) => w.replace(/["']/g, ""));
      for (const p of pkgs) if (!p.includes("$") && (p.endsWith("@latest") || !p.replace(/^@/, "").includes("@"))) out.push({ file, line: i + 1, message: `global install of "${p}" has no fixed version (S8543)` });
    }
    const b = BUNX.exec(own);
    if (b && !/--no-install/.test(b[1]) && !b[2].replace(/^@/, "").includes("@") && !b[2].includes("$")) out.push({ file, line: i + 1, message: `bun x runs unpinned "${b[2]}": pin it or add --no-install (S8543)` });
  });
  return out;
}

export function run({ files, cfg, read }) {
  const baseline = cfg?.workflow_global_install?.baseline ?? {};
  const findings = [];
  for (const f of files) {
    if (!isWorkflow(f)) continue;
    const text = read(f);
    if (text == null) continue;
    const hits = hitsFor(f, text);
    if (hits.length > Number(baseline[f] ?? 0)) findings.push(...hits);
  }
  return { pass: findings.length === 0, findings };
}
