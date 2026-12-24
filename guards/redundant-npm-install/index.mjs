// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
//
// A release job that installs its own npm "for trusted publishing" although the npm inside its Node can already do that. npm bundles
// its dependencies, so an alert on one of them (promzard, tar) cannot be fixed by the repo that pins npm: it waits for an npm release.
// Without the extra copy there is nothing to pin. It reports only where the job does the same with the npm Node ships:
//   - setup-node, before it in the same job, names Node 24.5.0 or newer, or a bare major from 24 on (npm 11.5.1, the first with
//     trusted publishing, came with Node 24.5.0; no Node 22 or 23 has it)
//   - the step does nothing else, and it says it is there for trusted publishing (its name or a comment on it)
//   - every npm command written in the job is one both npm 11 and 12 run alike: no --json (npm 12 changed it), no dist-tag
import { parseYaml } from "../../lib/yaml-lite.mjs";

export const name = "redundant-npm-install";
const isWorkflow = (f) => /^\.github\/workflows\/[^/]+\.ya?ml$/.test(f);
const LITERAL = /^npm\s+(?:install|i|add)\s+(?=.*(?:-g|--global)\b)(?:-g\s+|--global\s+|--ignore-scripts\s+)*["']?npm@[\w.^~-]+["']?(?:\s+(?:-g|--global|--ignore-scripts))*$/;
// the version read from a package.json that only holds the pin: <installer> "npm@$(node -p "require('./DIR/package.json').dependencies.npm")"
const PINNED = /^(?:npm\s+(?:install|i|add)(?:\s+(?:-g|--global|--ignore-scripts))+|node\s+[\w./-]*install-global\.mjs)\s+"npm@\$\(node -p "require\('\.\/([\w./-]+)\/package\.json'\)\.dependencies\.npm"\)"$/;
const SAME = new Set(["ci", "run", "test", "pack", "publish", "view"]);
// every other npm command and alias: a word that is none ("npm and GitHub" in a message) is prose, not a command
const OTHER = new Set("access add adduser approve-scripts audit bugs c cache cit completion config create dedupe deny-scripts deprecate diff dist-tag dist-tags docs doctor edit exec explain explore find-dupes fund get help i info init install install-ci-test install-scripts install-test it link list ll ln login logout ls org outdated owner patch ping pkg prefix profile prune query rebuild remove repo restart rm root run-script sbom search set show shrinkwrap stage star stars start stop t team token trust tst un undeprecate uninstall unpublish unstar up update upgrade v version whoami x".split(" "));
const PURPOSE = /trusted[- ]publish/i;

/** Pure: does the Node setup-node installs for this `node-version` ship npm 11.5.1 or newer? */
export function nodeHasOidcNpm(version) {
  const m = /^v?(\d+)(?:\.x|\.(\d+)\.(\d+))?$/.exec(String(version ?? "").trim());
  if (!m) return false;
  return Number(m[1]) > 24 || (Number(m[1]) === 24 && (m[2] === undefined || Number(m[2]) >= 5));
}

/** Pure: what the npm commands of a script need that npm 11 and 12 do not do alike, or null. */
export function npmDiffers(script) {
  const lines = script.replace(/\\\n/g, " ").split("\n").filter((l) => !/^\s*#/.test(l));
  for (const l of lines) for (const m of l.matchAll(/(?:^|[\s;&|("'`!])npm[ \t]+["']?([^\s;&|)"'`]+)([^;&|)]*)/g)) {
    if (/^\s*(?:echo|printf)\b/.test(l)) continue;
    if (!SAME.has(m[1])) {
      if (OTHER.has(m[1]) || /^[-$]/.test(m[1])) return `npm ${m[1]}`;
      continue;
    }
    if (/--json\b/.test(m[2])) return `npm ${m[1]} --json`;
  }
  return null;
}

/** The lines of the step that runs `run`: [first, last] 0-based, with the comments right above it that are about npm. */
export function stepLines(lines, run) {
  const at = lines.flatMap((l, i) => (/^\s*(?:- )?run:/.test(l) && l.includes(run) ? [i] : []));
  if (at.length !== 1) return null;
  let first = at[0];
  while (first > 0 && !/^\s*- /.test(lines[first])) first--;
  const ind = lines[first].match(/^ */)[0].length;
  let last = at[0];
  while (last + 1 < lines.length && /\S/.test(lines[last + 1]) && lines[last + 1].match(/^ */)[0].length > ind) last++;
  let top = first;
  while (top > 0 && /^\s*#/.test(lines[top - 1]) && lines[top - 1].match(/^ */)[0].length === ind) top--;
  if (/npm/i.test(lines.slice(top, first).join("\n"))) first = top;
  return [first, last];
}

/** Every step to drop in one workflow: { line, job, step, first, last, dir } (dir: the folder that holds only the pin, or null). */
export function hitsFor(file, text) {
  if (!isWorkflow(file) || !/npm@/.test(text) || !PURPOSE.test(text)) return [];
  let doc;
  try { doc = parseYaml(text); } catch { return []; } // unreadable: skip rather than guess
  const lines = text.split("\n"), out = [];
  for (const [job, j] of Object.entries(doc?.jobs ?? {})) {
    const steps = Array.isArray(j?.steps) ? j.steps : [];
    let node = null;
    for (const [i, s] of steps.entries()) {
      if (/^actions\/setup-node@/.test(String(s?.uses ?? ""))) { node = s.with?.["node-version"]; continue; }
      const run = String(s?.run ?? "").trim();
      const pin = PINNED.exec(run);
      if (!pin && !LITERAL.test(run)) continue;
      if (Object.keys(s).some((k) => k !== "name" && k !== "run") || !nodeHasOidcNpm(node)) continue;
      const span = stepLines(lines, run);
      if (!span) continue;
      const said = lines.slice(span[0], span[1] + 1).join("\n");
      if (!PURPOSE.test(said) || /dist-tag/i.test(said)) continue;
      if (npmDiffers(steps.filter((_, k) => k !== i).map((x) => String(x?.run ?? "")).join("\n"))) continue;
      out.push({ line: lines.findIndex((l, k) => k >= span[0] && l.includes(run)) + 1, job, step: i, first: span[0], last: span[1], dir: pin?.[1] ?? null, node: String(node) });
    }
  }
  return out;
}

export function run({ files, read }) {
  const findings = [];
  for (const f of files.filter(isWorkflow)) {
    const text = read(f);
    if (text == null) continue;
    for (const h of hitsFor(f, text)) findings.push({ file: f, line: h.line, message: `job "${h.job}" installs its own npm for trusted publishing, but Node ${h.node} already ships one that can (11.5.1 or newer): drop the step${h.dir ? ` and the pin in ${h.dir}` : ""}, so alerts on what npm bundles do not wait here for an npm release` });
  }
  return { pass: findings.length === 0, findings };
}
