// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
//
// Mirrors SonarCloud githubactions:S8482 (executing a downloaded artifact without verifying it). A workflow step that
// pipes `curl` or `wget` into a shell or an interpreter runs whatever the server sends, with the job's token and
// secrets, and nothing checks it first. Fails when a workflow or composite action line pipes curl/wget output into
// sh, bash, zsh, dash, node, python, perl, ruby, bun or deno (`sudo` in front counts too), or runs it as
// `bash <(curl ...)` or `sh -c "$(curl ...)"`. Download to a file, check its checksum or signature, then run it, or use a
// pinned action. `\` continuations are joined; comment lines and NOSONAR lines are skipped.
export const name = "workflow-pipe-to-shell";

const isWorkflow = (f) => /^\.github\/workflows\/[^/]+\.ya?ml$/.test(f) || /^\.github\/actions\/.+\/action\.ya?ml$/.test(f);
const RUNNERS = "(?:sh|bash|zsh|dash|node|python[0-9.]*|perl|ruby|bun|deno)";
const PIPED = new RegExp(`\\b(?:curl|wget)\\b[^|]*\\|\\s*(?:sudo\\s+(?:-\\S+\\s+)*)?(?:env\\s+(?:\\w+=\\S*\\s+)*)?${RUNNERS}(?=\\s|$|["'\`;)])`);
const SUBST = new RegExp(`\\b${RUNNERS}\\s+(?:-\\w+\\s+)*(?:<\\(|["']?\\$\\()\\s*(?:curl|wget)\\b`);

export function hitsFor(file, text) {
  if (!isWorkflow(file)) return [];
  const out = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const start = i;
    let cmd = lines[i];
    // a `\` at the end of the line continues the command (no regex: `\\\s*$` backtracks)
    while (cmd.trimEnd().endsWith("\\") && i + 1 < lines.length) cmd = cmd.trimEnd().slice(0, -1) + " " + lines[++i];
    if (/^\s*(?:#|(?:-\s+)?name\s*:)/.test(cmd) || /NOSONAR/.test(cmd)) continue;
    const hash = cmd.search(/\s#/);
    const line = hash < 0 ? cmd : cmd.slice(0, hash);
    if (PIPED.test(line) || SUBST.test(line)) out.push({ file, line: start + 1, message: "a downloaded script runs without a check: download it to a file, verify its checksum or signature, then run it (S8482)" });
  }
  return out;
}

export function run({ files, read }) {
  const findings = [];
  for (const f of files) {
    if (!isWorkflow(f)) continue;
    const text = read(f);
    if (text != null) findings.push(...hitsFor(f, text));
  }
  return { pass: findings.length === 0, findings };
}
