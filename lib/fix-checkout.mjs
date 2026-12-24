// The autofix's fixer for workflow-checkout-safety (SonarCloud S7631): a checkout in a workflow_run / pull_request_target
// workflow, which runs with secrets and a write token. Two rewrites, each only where it keeps what the workflow does:
//   no `persist-credentials: false`  ->  add it, unless a later step of the job runs git push / pull / fetch / submodule
//                                        (those need the token the checkout leaves in .git/config), or runs a script of the
//                                        repository that pushes (flisk-sh/pages#359 broke every publish for three days)
//   `ref: ${{ github.event.workflow_run.head_sha }}` (alone or `|| github.sha`) in a job whose `if:` already demands
//   `github.event.workflow_run.event == 'push'`  ->  drop the ref, so the checkout takes github.sha (the default branch's
//                                        last commit), and add to the job's `if:` that it is the commit the run tested. A newer
//                                        push skips this run; that push's own run takes over. Same commit, no head ref.
// A pull request's own code (pull_request_target, or workflow_run without the push gate) is never rewritten: what a
// privileged job should do with it is a design question, so it stays a finding and stays in `unresolved`.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const indentOf = (l) => l.match(/^(\s*)/)[1].length;
const blank = (l) => l.trim() === "" || /^\s*#/.test(l);
const PUSH_GATE = /github\.event\.workflow_run\.event\s*==\s*['"]push['"]/;
const HEAD_SHA_REF = /^(\s*)(?:-\s*)?ref\s*:\s*["']?\$\{\{\s*github\.event\.workflow_run\.head_sha(?:\s*\|\|\s*github\.sha)?\s*\}\}["']?\s*(#.*)?$/;
const GIT_NEEDS_TOKEN = /\bgit\s+(?:-C\s+\S+\s+)?(?:push|pull|fetch|submodule)\b/;

// A script that pushes with git: `git push` in a shell script, or "push" as an argument in a file that starts git itself. One that
// brings its own login (gh auth setup-git, a credential helper, a token in the address) does not need the checkout's.
const PUSHES = /\bgit\s+(?:-C\s+\S+\s+)?push\b|["'`]push["'`]/;
const OWN_LOGIN = /auth["',\s]+setup-git|credential\.helper|x-access-token:|extraheader/i;
const SCRIPT = /(?:^|[\s"'=])((?:\.{0,2}\/)?[\w@.\/-]+\.(?:[cm]?[jt]s|sh|bash|py))(?=$|[\s"';|&)])/g;

/** Every file of the repository, without node_modules and .git. */
export function repoFiles(root, dir = "") {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const path = dir ? `${dir}/${e.name}` : e.name;
    if (e.isDirectory()) return e.name === "node_modules" || e.name === ".git" ? [] : repoFiles(root, path);
    return e.isFile() ? [path] : [];
  });
}

/**
 * The script a later step runs that pushes with the checkout's token, or null. A working-directory can be set in several places, so
 * a script is found by the end of its path: a script of that name that pushes anywhere is reason enough to leave the finding.
 */
export function pushingScript(text, files, read) {
  for (const [, named] of text.matchAll(SCRIPT)) {
    const tail = named.replace(/^(?:\.{0,2}\/)+/, "");
    for (const f of files.filter((x) => x === tail || x.endsWith(`/${tail}`))) {
      const body = read(f) ?? "";
      if (/\bgit\b/.test(body) && PUSHES.test(body) && !OWN_LOGIN.test(body)) return f;
    }
  }
  return null;
}

// The step around line i: [start, end) from its `- ` line to the next line at that indent or less.
function stepAt(lines, i) {
  let start = i;
  while (start > 0 && !/^\s*-\s/.test(lines[start])) start--;
  const ind = indentOf(lines[start]);
  let end = i + 1;
  while (end < lines.length && (blank(lines[end]) || indentOf(lines[end]) > ind)) end++;
  return { start, end, ind };
}

// The job holding line i: its key line (at the indent of the first key under `jobs:`) and the line its block ends at.
function jobAt(lines, i) {
  const jobs = lines.findIndex((l) => /^jobs\s*:/.test(l));
  if (jobs < 0 || jobs > i) return null;
  const first = lines.findIndex((l, k) => k > jobs && !blank(l));
  if (first < 0 || first > i) return null;
  const ind = indentOf(lines[first]);
  let key = i;
  while (key > jobs && !(indentOf(lines[key]) === ind && !blank(lines[key]))) key--;
  if (key <= jobs) return null;
  let end = key + 1;
  while (end < lines.length && (blank(lines[end]) || indentOf(lines[end]) > ind)) end++;
  return { key, end, ind };
}

// Add `persist-credentials: false` to the checkout step at line i. Returns the new lines or a reason it was left.
export function addPersistFalse(lines, i, { files = [], read = () => null } = {}) {
  const step = stepAt(lines, i);
  const job = jobAt(lines, i);
  if (!job) return "no job found around the checkout";
  if (lines.slice(step.end, job.end).some((l) => !blank(l) && GIT_NEEDS_TOKEN.test(l))) return "a later step runs git push/pull/fetch with the checkout's token";
  const rest = lines.slice(step.end, job.end).filter((l) => !blank(l)).join("\n");
  const script = OWN_LOGIN.test(rest) ? null : pushingScript(rest, files, read);
  if (script) return `a later step runs ${script}, which pushes with the checkout's token: let it sign in by itself first`;
  const keyInd = step.ind + 2;
  const withIdx = lines.slice(step.start, step.end).findIndex((l, k) => (k === 0 ? /^\s*-\s+with\s*:\s*$/.test(l) : indentOf(l) === keyInd && /^\s*with\s*:\s*(#.*)?$/.test(l)));
  const out = [...lines];
  if (withIdx >= 0) {
    const w = step.start + withIdx;
    const childInd = lines.slice(w + 1, step.end).find((l) => !blank(l))?.match(/^(\s*)/)[1].length ?? keyInd + 2;
    out.splice(w + 1, 0, `${" ".repeat(childInd)}persist-credentials: false`);
  } else if (lines.slice(step.start, step.end).some((l) => /^\s*(?:-\s*)?with\s*:/.test(l))) {
    return "the step's `with:` is written inline";
  } else {
    out.splice(step.end - (step.end > step.start + 1 && blank(lines[step.end - 1]) ? 1 : 0), 0, `${" ".repeat(keyInd)}with:`, `${" ".repeat(keyInd + 2)}persist-credentials: false`);
  }
  return out;
}

// Drop a workflow_run head_sha ref behind a push gate and pin the job to the commit its run tested.
export function dropHeadRef(lines, i) {
  const step = stepAt(lines, i);
  const job = jobAt(lines, i);
  if (!job) return "no job found around the checkout";
  const refIdx = lines.slice(step.start, step.end).findIndex((l) => HEAD_SHA_REF.test(l));
  if (refIdx < 0) return "the ref is not github.event.workflow_run.head_sha";
  const ifIdx = lines.slice(job.key + 1, job.end).findIndex((l) => indentOf(l) === job.ind + 2 && /^\s*if\s*:/.test(l));
  if (ifIdx < 0) return "the job has no `if:` that keeps it to pushes";
  const ifLine = job.key + 1 + ifIdx;
  const m = /^(\s*)if\s*:\s*(.*?)\s*(#.*)?$/.exec(lines[ifLine]);
  let cond = m[2];
  if (!cond || /^[>|]/.test(cond)) return "the job's `if:` spans lines";
  cond = cond.replace(/^\$\{\{\s*([\s\S]*?)\s*\}\}$/, "$1").replace(/^(["'])([\s\S]*)\1$/, "$2");
  // the gate must hold for every workflow_run run: `push` in the condition, and no `||` branch that skips it except
  // `github.event_name == 'workflow_dispatch'`, which checks out github.sha anyway
  if (!PUSH_GATE.test(cond)) return "the job does not require github.event.workflow_run.event == 'push', so the head may be a pull request's code";
  const ors = cond.replace(/\([^()]*\)/g, (p) => (PUSH_GATE.test(p) ? "GATE" : p)).split("||").map((s) => s.trim());
  if (!ors.every((s) => s.includes("GATE") || PUSH_GATE.test(s) || /^github\.event_name\s*==\s*['"]workflow_dispatch['"]$/.test(s))) return "a branch of the job's `if:` skips the push gate";
  const out = [...lines];
  out[ifLine] = `${m[1]}if: (${cond}) && (github.event_name != 'workflow_run' || github.event.workflow_run.head_sha == github.sha)${m[3] ? ` ${m[3]}` : ""}`;
  const ref = step.start + refIdx;
  out.splice(ref, 1);
  // a `with:` left with nothing under it goes too
  const w = ref - 1;
  if (/^\s*with\s*:\s*$/.test(out[w]) && (ref >= out.length || blank(out[ref]) || indentOf(out[ref]) <= indentOf(out[w]))) out.splice(w, 1);
  return out;
}

// findings: workflow-checkout-safety findings ({ file, line, message }). Returns what changed and what was left.
export function fixCheckout(root, findings) {
  const byFile = new Map();
  for (const f of findings) byFile.set(f.file, [...(byFile.get(f.file) ?? []), f]);
  const files = [], unresolved = [];
  let fixed = 0, listed = null;
  const repo = { get files() { return (listed ??= repoFiles(root)); }, read: (f) => (existsSync(join(root, f)) ? readFileSync(join(root, f), "utf8") : null) };
  for (const [file, list] of byFile) {
    const path = join(root, file);
    let lines = readFileSync(path, "utf8").split("\n");
    let changed = false;
    // bottom up, so an insert does not move the lines of the findings still to do; per line, the ref first
    const order = [...list].sort((a, b) => b.line - a.line || (a.message.includes("own code") ? -1 : 1));
    for (const f of order) {
      const res = f.message.includes("own code") ? dropHeadRef(lines, f.line - 1) : f.message.includes("persist-credentials") ? addPersistFalse(lines, f.line - 1, repo) : "not a checkout finding";
      if (typeof res === "string") { unresolved.push({ file, line: f.line, why: res }); continue; }
      lines = res; changed = true; fixed++;
    }
    if (changed) { writeFileSync(path, lines.join("\n")); files.push(file); }
  }
  return { files, fixed, unresolved };
}
