// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
//
// Mirrors SonarCloud shell:S6505. A dependency's install script runs with whatever the shell script can reach, so a
// script installs with `--ignore-scripts`. `install-ignore-scripts` reads workflows only; this one reads .sh and
// .bash files. Fails when a command runs `bun install|add|i`, `npm ci|install|i|add`, `pnpm install|add|i` or
// `yarn install|add` without the flag. Global installs, --help and --dry-run, comments, heredoc bodies, printed text
// (echo, printf, log, die) and NOSONAR lines are skipped; a `\` continuation is read as one command.
export const name = "shell-install-scripts";

const SKIP_DIR = /(^|\/)(node_modules|vendor|dist|build)\//;
const isShell = (f) => /\.(sh|bash)$/.test(f) && !SKIP_DIR.test(f);

const INSTALL = /(^|[\s;&|(`'"])(?:bun\s+(?:install|add|i)|npm\s+(?:ci|install|add|i)|pnpm\s+(?:install|add|i)|yarn\s+(?:install|add))(?=\s|$|[;&|)`'">])/;
const GLOBAL = /\s(?:-g|--global)(?=\s|$)/;
// A message is not a command: drop the text echo, printf or a log helper prints, but keep a `$( ... )` inside it.
const PRINTED = /(^|[\s;&|({])(echo|printf|log|info|warn|error|fail|die)\b((?:\s+-\w+)*(?:\s+(?:"(?:\\.|[^"\\])*"|'[^']*'))+)/g;
const printed = (_, before, word, args) => `${before}${word} ${(args.match(/\$\([^)]*\)/g) ?? []).join(" ")}`;
// asking for help or a dry run installs nothing
const NO_INSTALL_RUN = /\s--(?:help|dry-run)(?=\s|$|["'])/;
const HEREDOC = /(?<!<)<<-?\s*\\?(["']?)([A-Za-z_]\w*)\1/;

export function hitsFor(file, text) {
  if (!isShell(file)) return [];
  const out = [];
  const lines = text.split("\n");
  let end = null;
  for (let i = 0; i < lines.length; i++) {
    if (end != null) { if (lines[i].trim() === end) end = null; continue; }
    if (/^\s*#/.test(lines[i])) continue;
    const start = i;
    let cmd = lines[i];
    while (/\\$/.test(cmd) && i + 1 < lines.length) cmd = `${cmd.slice(0, -1)} ${lines[++i]}`;
    end = HEREDOC.exec(cmd)?.[2] ?? null;
    if (/NOSONAR/.test(cmd)) continue;
    const code = cmd.replace(/\s+#.*$/, "").replace(PRINTED, printed);
    // each command of a chain is judged alone, so a flag on one does not excuse the next
    const bad = code.split(/&&|\|\||;|\|/).find((c) => INSTALL.test(c) && !/--ignore-scripts/.test(c) && !GLOBAL.test(c) && !NO_INSTALL_RUN.test(c));
    if (bad) out.push({ file, line: start + 1, message: `install runs dependency scripts, add --ignore-scripts (S6505): ${bad.trim().slice(0, 80)}` });
  }
  return out;
}

export function run({ files, read }) {
  const findings = [];
  for (const f of files) {
    if (!isShell(f)) continue;
    const text = read(f);
    if (text != null) findings.push(...hitsFor(f, text));
  }
  return { pass: findings.length === 0, findings };
}
