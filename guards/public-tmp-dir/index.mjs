// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
//
// Mirrors SonarCloud S5443 (a publicly writable directory). Any local user can create or swap files in /tmp, so a
// fixed path there can be read, replaced or pre-created by someone else. Fails when a non-test JS/TS or Python file
// names /tmp, /var/tmp or /dev/shm in a string, or asks for the shared temp directory (`os.tmpdir()`,
// `tempfile.gettempdir()`). Make a private directory instead (`fs.mkdtemp`, `tempfile.mkdtemp`). Test files, built
// output, a line that already calls mkdtemp, comment lines and NOSONAR lines are skipped.
export const name = "public-tmp-dir";

const SKIP_DIR = /(^|\/)(node_modules|vendor|dist|build|tests?|Tests|__tests__|__mocks__|fixtures|e2e)\//;
const TEST_FILE = /(\.(test|spec)\.[cm]?[jt]sx?|\.d\.ts|\.min\.[cm]?js|_test\.py|(^|\/)test_[^/]*\.py|(^|\/)conftest\.py)$/;
const isCode = (f) => /\.([cm]?[jt]sx?|py)$/.test(f) && !TEST_FILE.test(f) && !SKIP_DIR.test(f);

const LITERAL = /["'`](?:\/tmp|\/var\/tmp|\/dev\/shm)(?:\/[^"'`]*)?["'`]/;
const CALL = /\b(?:os\s*\.\s*tmpdir|tmpdir|tempfile\s*\.\s*gettempdir|gettempdir)\s*\(\s*\)/;

export function hitsFor(file, text) {
  if (!isCode(file)) return [];
  const out = [];
  text.split("\n").forEach((line, i) => {
    if (/^\s*(\/\/|\/\*|\*|#)/.test(line) || /NOSONAR/.test(line)) return;
    if (/mkdtemp/i.test(line)) return;
    if (LITERAL.test(line) || CALL.test(line)) out.push({ file, line: i + 1, message: "shared temp directory is writable by every local user, make a private one with mkdtemp (S5443)" });
  });
  return out;
}

export function run({ files, read }) {
  const findings = [];
  for (const f of files) {
    if (!isCode(f)) continue;
    const text = read(f);
    if (text != null) findings.push(...hitsFor(f, text));
  }
  return { pass: findings.length === 0, findings };
}
