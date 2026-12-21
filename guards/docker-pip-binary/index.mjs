// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
//
// Mirrors SonarCloud docker:S8541. `pip install` can build a source package, and building runs its setup script as the
// build user. `--only-binary :all:` (or `--only-binary=:all:`) refuses source packages. Fails when a Dockerfile RUN line
// calls `pip install`, `pip3 install` or `python -m pip install` with no `--only-binary` option. Line continuations are
// joined first, `pip install --help`-style lines and comments are skipped, and a NOSONAR line is skipped.
export const name = "docker-pip-binary";

const isDockerfile = (f) => /(^|\/)(Dockerfile|Containerfile)(\.[\w.-]+)?$|\.(dockerfile|containerfile)$/i.test(f) && !/(^|\/)node_modules\//.test(f);
const PIP_INSTALL = /^\s*(?:RUN\s+(?:--\S+\s+)*)?(?:sudo\s+)?(?:pip3?(?:\.\d+)?|python3?(?:\.\d+)?\s+-m\s+pip)\s+(?:--?\w[\w-]*(?:=\S+| [^\s-]\S*)?\s+)*install\b/;

export function hitsFor(file, text) {
  if (!isDockerfile(file)) return [];
  const out = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const start = i;
    let cmd = lines[i];
    // Join `\` continuations, dropping comment lines inside the instruction.
    while (/\\\s*$/.test(cmd) && i + 1 < lines.length) {
      i++;
      cmd = cmd.replace(/\\\s*$/, " ") + (/^\s*#/.test(lines[i]) ? "" : lines[i]);
    }
    if (!/^\s*RUN\s/i.test(cmd) || /NOSONAR/.test(cmd)) continue;
    // One finding per pip call: split the instruction at `&&`, `;` and `||`.
    for (const part of cmd.split(/&&|\|\||;/)) {
      if (PIP_INSTALL.test(part) && !/--only-binary\b/.test(part)) {
        out.push({ file, line: start + 1, message: "pip install without `--only-binary :all:` can run a package's setup script during the build (S8541)" });
        break;
      }
    }
  }
  return out;
}

export function run({ files, read }) {
  const findings = [];
  for (const f of files) {
    if (!isDockerfile(f)) continue;
    const text = read(f);
    if (text != null) findings.push(...hitsFor(f, text));
  }
  return { pass: findings.length === 0, findings };
}
