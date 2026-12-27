// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
//
// Mirrors SonarCloud docker:S6472. A secret set with `ENV` or `ARG` is stored in the image layers and shows up in
// `docker history`, so anyone who can pull the image can read it. Fails when a Dockerfile `ENV` or `ARG` line names a
// variable that looks like a secret (PASSWORD, SECRET, TOKEN, API_KEY, PRIVATE_KEY, CREDENTIAL). Names that end in
// `_FILE` or `_PATH` hold a location, not a secret, and are skipped. Use a BuildKit secret mount or pass it at run time.
// Comment lines and NOSONAR lines are skipped.
export const name = "docker-env-secret";

const isDockerfile = (f) => /(^|\/)(Dockerfile|Containerfile)(\.[\w.-]+)?$|\.(dockerfile|containerfile)$/i.test(f) && !/(^|\/)node_modules\//.test(f);
const SECRETISH = /PASSWORD|PASSWD|SECRET|TOKEN|API[_-]?KEY|PRIVATE[_-]?KEY|CREDENTIAL/i;
const PATHISH = /(_FILE|_PATH|_DIR|_URL|_NAME|_ID)$/i;
const INSTR = /^\s*(ENV|ARG)\s+(\S.*)$/i;

export function hitsFor(file, text) {
  if (!isDockerfile(file)) return [];
  const out = [];
  let open = null; // the instruction a `\` at the end of the line before carries on
  text.split("\n").forEach((line, i) => {
    if (/^\s*#/.test(line)) return;
    const carried = open !== null;
    const m = carried ? [line, open, line.trim()] : INSTR.exec(line);
    open = m && line.trimEnd().endsWith("\\") ? m[1] : null;
    if (!m || /NOSONAR/.test(line)) return;
    // `ENV A=1 B=2` and the old `ENV A 1` form: the names are the words before each `=`, or the first word.
    // Text in quotes is a value.
    const words = m[2].replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, '""');
    const names = words.includes("=") ? [...words.matchAll(/(?:^|\s)([A-Za-z_][\w.-]*)=/g)].map((x) => x[1]) : carried ? [] : [words.trim().split(/\s+/)[0]];
    const bad = names.find((n) => SECRETISH.test(n) && !PATHISH.test(n));
    if (bad) out.push({ file, line: i + 1, message: `${m[1].toUpperCase()} ${bad} puts a secret in the image layers, use a BuildKit secret mount or set it at run time (S6472)` });
  });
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
