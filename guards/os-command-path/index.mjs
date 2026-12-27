// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
//
// Mirrors SonarCloud S4036 (OS commands should not rely on PATH resolution). A child process started by bare name,
// `execFileSync("bunx", ...)`, runs whatever comes first on PATH, so a writable PATH entry can swap the binary.
// Flags a non-test .ts/.js/.mjs/.cjs file that uses node:child_process and calls exec, execSync, execFile,
// execFileSync, spawn or spawnSync with a string literal command that has no slash (for exec/execSync:
// the first word of the command line). `process.execPath`, a variable or a path (`/usr/bin/git`, `./run.sh`) passes, except
// `process.execPath, ["x", ...]` (bun's `bun x`) in a file whose shebang runs node, where it would run `node x`.
// A call split over lines counts too. A text heuristic, so it reports by default. Existing hits are frozen in docs/gel.json as
// "os_command_path": {"baseline": {"<file>": <count>}}: a file may only get cleaner.
export const name = "os-command-path";

const SKIP_DIR = /(?:(^|\/)(node_modules|vendor|dist|build|public\/_app)\/)|(?:\.(min|generated)\.[cm]?js$)/;
const isCode = (f) => /\.[cm]?[jt]sx?$/.test(f) && !/\.d\.ts$/.test(f) && !/\.(test|spec)\.[cm]?[jt]sx?$/.test(f) && !/(^|\/)(__tests__|tests?)\//.test(f) && !SKIP_DIR.test(f);
const USES_CP = /\b(?:from|require\()\s*["'](?:node:)?child_process["']/;
// The call: a bare function name or one reached through a child_process namespace (`cp.spawn`, `childProcess.exec`).
// A `.exec(` on anything else (a RegExp) is not a process.
const CALL = /(?:^|[^\w$.]|\b(?:cp|childProcess|child_process|child)\.)(execFileSync|execFile|execSync|exec|spawnSync|spawn)\s*\(\s*(["'`])([^"'`$\\]*)\2/g;

export function hitsFor(file, text) {
  if (!isCode(file) || !USES_CP.test(text)) return [];
  const out = [];
  const nodeBang = /^#!.*\bnode\b/.test(text.split("\n")[0]);
  const lines = text.split("\n");
  const isComment = (line) => /^\s*(\/\/|\*|\/\*)/.test(line);
  lines.forEach((line, i) => {
    if (!isComment(line) && nodeBang && /\bprocess\.execPath\s*,\s*\[\s*["'`]x["'`]/.test(line)) out.push({ file, line: i + 1, message: "`process.execPath` with `x` is `bun x`, but the shebang runs node: make it `#!/usr/bin/env bun` (S4036)" });
  });
  // Matched over the whole text, not line by line: a formatter often puts the command on the line after the call,
  // `execFileSync(\n  "docker",`. The hit is on the command's line, where SonarCloud reports it.
  const lineAt = (at) => text.slice(0, at).split("\n").length;
  for (const m of text.matchAll(CALL)) {
    const callAt = m.index + m[0].indexOf(m[1]);
    if (isComment(lines[lineAt(callAt) - 1])) continue;
    const cmd = /^(?:exec|execSync)$/.test(m[1]) ? m[3].trim().split(/\s+/)[0] : m[3];
    if (!cmd || cmd.includes("/")) continue; // a command with a slash (`./run.sh`) is opened where it says, never looked up on PATH
    out.push({ file, line: lineAt(m.index + m[0].length - m[3].length - 1), message: `\`${m[1]}("${cmd}", ...)\` finds "${cmd}" through PATH: give an absolute path, or process.execPath for node/bun (S4036)` });
  }
  return out.sort((a, b) => a.line - b.line);
}

export function run({ files, cfg, read }) {
  const baseline = cfg?.os_command_path?.baseline ?? {};
  const findings = [];
  for (const f of files) {
    if (!isCode(f)) continue;
    const text = read(f);
    if (text == null) continue;
    const hits = hitsFor(f, text);
    if (hits.length > Number(baseline[f] ?? 0)) findings.push(...hits);
  }
  return { pass: findings.length === 0, findings };
}
