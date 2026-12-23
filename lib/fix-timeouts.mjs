// The autofix's fixer for workflow-timeouts: give a job that has no `timeout-minutes` one. A job that already has one is
// never touched. The proof is in the file itself: read as YAML, the result is the same workflow plus that one key per job.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { parseYaml } from "./yaml-lite.mjs";
import { run } from "../guards/workflow-timeouts/index.mjs";

// GitHub's default is 360. On 2026-12-23 the longest finished run of any org job without a limit took 21 minutes, so an
// hour stops a hang and no job that works today.
export const DEFAULT_MINUTES = 60;

const indentOf = (l) => l.match(/^ */)[0].length;
const blank = (l) => /^\s*(#.*)?$/.test(l);

/** Pure: why this job gets no default, or null when it may. */
export function whyNot(job) {
  if (!job || typeof job !== "object" || !Array.isArray(job.steps)) return "the job has no list of steps GEL can read";
  if (/self-hosted/i.test(JSON.stringify(job["runs-on"] ?? ""))) return "it runs on a self-hosted runner, where long jobs can be on purpose";
  if (job.steps.some((s) => { const t = s?.["timeout-minutes"]; return t !== undefined && !(typeof t === "number" && t < DEFAULT_MINUTES); })) return `a step sets a limit of its own that is not under ${DEFAULT_MINUTES} minutes`;
  return null;
}

/** Pure: { text, done, left } for one workflow, given the 1-based lines of the jobs the guard reported. */
export function addTimeouts(text, jobLines) {
  const all = (why) => ({ text, done: 0, left: jobLines.map((line) => ({ line, why })) });
  let doc;
  try { doc = parseYaml(text); } catch { return all("the workflow is not YAML GEL can read"); }
  if (/\t|\r/.test(text)) return all("the file has tabs or Windows line ends");
  const lines = text.split("\n"), left = [], at = [];
  const want = structuredClone(doc);
  for (const line of jobLines) {
    const id = /^\s*["']?([\w-]+)["']?\s*:\s*(#.*)?$/.exec(lines[line - 1] ?? "")?.[1];
    if (!id || !doc.jobs?.[id]) { left.push({ line, why: "the job is written inline" }); continue; }
    const why = whyNot(doc.jobs[id]);
    if (why) { left.push({ line, why }); continue; }
    const jobInd = indentOf(lines[line - 1]);
    const first = lines.findIndex((l, i) => i >= line && !blank(l));
    const ind = indentOf(lines[first]);
    // next to a one-line runs-on, where people write it; else before the first key
    let pos = first;
    for (let i = first; i < lines.length && (blank(lines[i]) || indentOf(lines[i]) > jobInd); i++) if (indentOf(lines[i]) === ind && /^ *runs-on\s*:\s*[^\s#[{|>&*]/.test(lines[i])) { pos = i + 1; break; }
    at.push([pos, `${" ".repeat(ind)}timeout-minutes: ${DEFAULT_MINUTES}`]);
    want.jobs[id]["timeout-minutes"] = DEFAULT_MINUTES;
  }
  if (!at.length) return { text, done: 0, left };
  for (const [pos, l] of at.sort((a, b) => b[0] - a[0])) lines.splice(pos, 0, l);
  const out = lines.join("\n");
  let got = null;
  try { got = parseYaml(out); } catch { /* handled below */ }
  if (!isDeepStrictEqual(got, want)) return all("the edit would change more than the limit");
  return { text: out, done: at.length, left };
}

export function fixTimeouts(root, findings) {
  const files = [], unresolved = [], byFile = new Map();
  let fixed = 0;
  for (const f of findings) byFile.set(f.file, [...(byFile.get(f.file) ?? []), f.line]);
  for (const [file, jobLines] of byFile) {
    const path = join(root, file);
    const res = addTimeouts(readFileSync(path, "utf8"), jobLines);
    unresolved.push(...res.left.map((u) => ({ file, ...u })));
    if (!res.done || run({ files: [file], read: () => res.text }).findings.length !== res.left.length) continue;
    writeFileSync(path, res.text);
    files.push(file);
    fixed += res.done;
  }
  return { files, fixed, unresolved };
}
