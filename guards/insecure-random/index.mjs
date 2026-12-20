// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
//
// Mirrors SonarCloud javascript:S2245 and typescript:S2245. `Math.random()` is a pseudorandom generator that anyone can
// predict from a few outputs, so a token, an id or a password made from it can be guessed. Fails when a non-test
// JS/TS file calls it. Use `crypto.getRandomValues()` or `crypto.randomUUID()`. Test files, built output, comment
// lines and NOSONAR lines are skipped.
export const name = "insecure-random";

const SKIP_DIR = /(^|\/)(node_modules|vendor|dist|build|tests?|Tests|__tests__|__mocks__|fixtures|e2e)\//;
const TEST_FILE = /(\.(test|spec)\.[cm]?[jt]sx?|\.d\.ts|\.min\.[cm]?js)$/;
const isCode = (f) => /\.[cm]?[jt]sx?$/.test(f) && !TEST_FILE.test(f) && !SKIP_DIR.test(f);

const RANDOM = /(?<![\w$.])Math\s*\.\s*random\s*\(/;

export function hitsFor(file, text) {
  if (!isCode(file)) return [];
  const out = [];
  text.split("\n").forEach((line, i) => {
    if (/^\s*(\/\/|\/\*|\*)/.test(line) || /NOSONAR/.test(line)) return;
    if (RANDOM.test(line)) out.push({ file, line: i + 1, message: "Math.random() is predictable, use crypto.getRandomValues() or crypto.randomUUID() (S2245)" });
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
