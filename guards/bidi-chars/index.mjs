// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
//
// Mirrors SonarCloud text:S6389: a bidirectional control character makes source read differently from how it runs
// ("Trojan Source"). Write it as a \uXXXX escape.
// Existing hits are frozen in docs/gel.json as "bidi_chars": {"baseline": {"<file>": <count>}}.
export const name = "bidi-chars";

const BIDI = /[\u202A-\u202E\u2066-\u2069]/;
const isSource = (f) => !/(^|\/)(node_modules|vendor|dist|build)\//.test(f) && /\.([cm]?[jt]sx?|py|rb|go|rs|java|swift|kt|c|h|cs|sh|bash|ya?ml|toml|json|html|css)$/.test(f);

export function hitsFor(file, text) {
  if (!isSource(file)) return [];
  const out = [];
  text.split("\n").forEach((line, i) => {
    const m = BIDI.exec(line);
    if (m) out.push({ file, line: i + 1, message: `bidirectional control character U+${m[0].codePointAt(0).toString(16).toUpperCase()}: write it as an escape (S6389)` });
  });
  return out;
}

export function run({ files, cfg, read }) {
  const baseline = cfg?.bidi_chars?.baseline ?? {};
  const findings = [];
  for (const f of files) {
    if (!isSource(f)) continue;
    const text = read(f);
    if (text == null) continue;
    const hits = hitsFor(f, text);
    if (hits.length > Number(baseline[f] ?? 0)) findings.push(...hits);
  }
  return { pass: findings.length === 0, findings };
}
