// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
//
// Mirrors three CodeQL JavaScript alerts, line by line (a heuristic, not CodeQL's data flow):
//   js/incomplete-sanitization                  `.replace(/\|/g, "\\|")` escapes a character with a backslash but the line never
//                                               escapes the backslash itself first, so `\|` in the input comes out as `\\|`
//   js/incomplete-url-substring-sanitization    `.startsWith("https://host.example")` with no `/` or port after the host also
//                                               accepts https://host.example.evil.com; `.includes`/`.endsWith`/`.indexOf` likewise
//   js/incomplete-multi-character-sanitization  `.replace(/<[^>]*>/g, "")` once: `<scr<b>ipt>` comes out as `<script>`
// Files: .js .mjs .cjs .jsx .ts .tsx (tests included, CodeQL scans them), outside node_modules, vendor, dist and build.
// Existing hits are frozen in docs/gel.json as "js_sanitization": {"baseline": {"<file>": <count>}}.
export const name = "js-sanitization";

const isSource = (f) => /\.(?:[cm]?js|jsx|tsx?)$/.test(f) && !/\.d\.ts$/.test(f) && !/(^|\/)(node_modules|vendor|dist|build)\//.test(f) && !/\.min\.js$/.test(f);
// `.replace(/X/g, "\\X")`: a regex literal, then a replacement string that starts with an escaped backslash
export const ESCAPE = /\.replace(?:All)?\(\s*\/((?:\\.|\[(?:\\.|[^\]\\])*\]|[^\\/\n[])+)\/[a-z]*\s*,\s*(["'`])\\\\(\$&|\\?[^\\"'`])\2\s*\)/;
// The escape CodeQL means: backslash + what the regex matched (`$&`, or the one literal character), never `\\u003c` or `\\n`.
export function backslashEscape(m) {
  if (!m) return false;
  const re = m[1];
  // the regex must match a set of characters that leaves the backslash out: one literal, or a positive class with no
  // backslash and no `\W` `\S` `\D` (those match a backslash, so `.replace(/\W/g, "\\$&")` already escapes it)
  const one = re.length === 1 ? re : re.length === 2 && re[0] === "\\" && !/[a-z0-9]/i.test(re[1]) ? re[1] : null;
  const cls = /^\[(?!\^)((?:\\.|[^\]\\])*)\]$/.exec(re);
  if (cls && (/\\\\|\\[WSD]/.test(cls[1]))) return false;
  if (!one && !cls) return false;
  if (m[3] === "$&") return true;
  const lit = m[3].length === 2 ? m[3][1] : m[3];
  return one != null && !/[a-z0-9]/i.test(one) && lit === one;
}
// a replace on the same line whose regex matches a backslash: `/\\/g`, `/[\\"]/g`
const ESCAPES_BACKSLASH = /\.replace(?:All)?\(\s*\/(?:[^/\n]*\\\\[^/\n]*)\/[a-z]*\s*,/;
// the CodeQL target shape: an http(s) URL of a host and an optional port, nothing after it
export const URL_CHECK = /\.(startsWith|endsWith|includes|indexOf)\(\s*(["'`])(https?:\/\/(?:[a-z0-9-]+\.)+[a-z]+)\2\s*\)/i;
export const TAG_STRIP = /\.replace(?:All)?\(\s*\/<\[\^>\]\s*[*+]\??>\/[a-z]*\s*,\s*(["'`])\1\s*\)/;

export function hitsFor(file, text) {
  if (!isSource(file)) return [];
  const out = [];
  text.split("\n").forEach((line, i) => {
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
    const e = ESCAPE.exec(line);
    if (backslashEscape(e) && !ESCAPES_BACKSLASH.test(line)) out.push({ file, line: i + 1, message: "escapes with a backslash but not the backslash itself (js/incomplete-sanitization)" });
    const u = URL_CHECK.exec(line);
    if (u) out.push({ file, line: i + 1, message: `'${u[3]}' may be followed or preceded by another host name (js/incomplete-url-substring-sanitization)` });
    if (TAG_STRIP.test(line)) out.push({ file, line: i + 1, message: "strips tags once, `<scr<b>ipt>` becomes `<script>` (js/incomplete-multi-character-sanitization)" });
  });
  return out;
}

export function run({ files, cfg, read }) {
  const baseline = cfg?.js_sanitization?.baseline ?? {};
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
