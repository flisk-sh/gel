// The autofix's fixer for workflow-job-permissions (SonarCloud S8233): move a workflow-level `permissions:` block to
// every job that has none, and leave `permissions: {}` at the top. Each job ends with exactly the scopes it had: a job
// with its own block already ignored the workflow's. Only the block form is moved; `write-all` and flow maps are left.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const indentOf = (l) => l.match(/^(\s*)/)[1].length;
const blank = (l) => l.trim() === "" || /^\s*#/.test(l);

export function movePermissions(lines) {
  const top = lines.findIndex((l) => /^permissions\s*:\s*(#.*)?$/.test(l));
  if (top < 0) return "the workflow-level permissions are written inline";
  let end = top + 1;
  while (end < lines.length && (/^\s/.test(lines[end]) || lines[end].trim() === "")) end++;
  while (end > top + 1 && lines[end - 1].trim() === "") end--;
  const scopes = lines.slice(top + 1, end);
  const scopeInd = Math.min(...scopes.filter((l) => !blank(l)).map(indentOf));
  const jobs = lines.findIndex((l) => /^jobs\s*:\s*(#.*)?$/.test(l));
  if (jobs < 0) return "no jobs: block";
  const first = lines.findIndex((l, i) => i > jobs && !blank(l));
  if (first < 0) return "no jobs";
  const jobInd = indentOf(lines[first]);
  const inserts = [];
  for (let k = first; k < lines.length; k++) {
    if (blank(lines[k]) || indentOf(lines[k]) !== jobInd) { if (!blank(lines[k]) && indentOf(lines[k]) < jobInd) break; continue; }
    if (!/^\s*[\w-]+\s*:\s*(#.*)?$/.test(lines[k])) return "a job is written inline";
    const body = [];
    for (let j = k + 1; j < lines.length && (blank(lines[j]) || indentOf(lines[j]) > jobInd); j++) body.push(lines[j]);
    const keyInd = indentOf(body.find((l) => !blank(l)) ?? "    ");
    if (body.some((l) => indentOf(l) === keyInd && /^\s*permissions\s*:/.test(l))) continue;
    inserts.push([k + 1, [`${" ".repeat(keyInd)}permissions:`, ...scopes.map((s) => (blank(s) ? s : `${" ".repeat(keyInd + 2)}${s.slice(scopeInd)}`))]]);
  }
  const out = [...lines];
  for (const [at, block] of inserts.reverse()) out.splice(at, 0, ...block);
  out.splice(top, end - top, "permissions: {}");
  return out;
}

export function fixPermissions(root, findings) {
  const files = [], unresolved = [];
  let fixed = 0;
  const byFile = new Map();
  for (const f of findings) byFile.set(f.file, [...(byFile.get(f.file) ?? []), f]);
  for (const [file, list] of byFile) {
    const path = join(root, file);
    const res = movePermissions(readFileSync(path, "utf8").split("\n"));
    if (typeof res === "string") { unresolved.push(...list.map((f) => ({ file, line: f.line, why: res }))); continue; }
    writeFileSync(path, res.join("\n"));
    files.push(file);
    fixed += list.length;
  }
  return { files, fixed, unresolved };
}
