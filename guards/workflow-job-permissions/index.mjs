// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
//
// Mirrors SonarCloud githubactions:S8233: a `write` scope granted to the whole workflow reaches every job, also the ones
// that do not need it. `gel fix workflow-job-permissions` moves the block to each job that has none.
// Existing hits are frozen in docs/gel.json as "workflow_job_permissions": {"baseline": {"<file>": <count>}}.
export const name = "workflow-job-permissions";

const isWorkflow = (f) => /^\.github\/workflows\/[^/]+\.ya?ml$/.test(f);

export function hitsFor(file, text) {
  if (!isWorkflow(file)) return [];
  const lines = text.split("\n");
  const i = lines.findIndex((l) => /^permissions\s*:/.test(l));
  if (i < 0) return [];
  const inline = lines[i].replace(/^permissions\s*:/, "").replace(/\s#.*$/, "").trim();
  const msg = (scope) => `workflow-level ${scope} reaches every job: grant it on the job that needs it (S8233)`;
  if (inline === "write-all") return [{ file, line: i + 1, message: msg("write-all") }];
  if (inline.startsWith("{")) return [...inline.matchAll(/([\w-]+)\s*:\s*write\b/g)].map((m) => ({ file, line: i + 1, message: msg(`${m[1]}: write`) }));
  const out = [];
  for (let j = i + 1; j < lines.length && (/^\s/.test(lines[j]) || lines[j].trim() === ""); j++) {
    const m = /^\s+([\w-]+)\s*:\s*write\b/.exec(lines[j]);
    if (m) out.push({ file, line: j + 1, message: msg(`${m[1]}: write`) });
  }
  return out;
}

export function run({ files, cfg, read }) {
  const baseline = cfg?.workflow_job_permissions?.baseline ?? {};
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
