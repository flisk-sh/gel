// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
//
// Mirrors CodeQL js/bad-tag-filter, js/incomplete-multi-character-sanitization and
// js/incomplete-url-substring-sanitization: a regex that filters HTML tags, a one-pass tag strip that a nested tag
// survives, an escape that skips the backslash (js/incomplete-sanitization), and a host checked with includes() or a startsWith() with no `/` after it. A line heuristic.
// Existing hits are frozen in docs/gel.json as "html_sanitization": {"baseline": {"<file>": <count>}}.
export const name = "html-sanitization";

const SKIP_DIR = /(^|\/)(node_modules|vendor|dist|build|public\/_app)\//;
const BUILT_FILE = /\.(min|generated)\.[cm]?js$/;
const isCode = (f) => /\.[cm]?[jt]sx?$/.test(f) && !/\.d\.ts$/.test(f) && !SKIP_DIR.test(f) && !BUILT_FILE.test(f);
const TAG_FILTER = /\/<(?:script|style)\b[^\n]*<\\\/(?:script|style)(?!\\b\[\^>\]\*>)/;
// every end tag on the line written as `<\/script\b[^>]*>`, which matches what a browser ends the element at
const LOOSE_END = /\/<(?:script|style)\b[^\n]*<\\\/(?:script|style)\\b\[\^>\]\*>/;
const ONE_PASS = /\.replace(?:All)?\(\s*\/(?:<!--|<\[\^>\]|<\(?(?:script|style))/;
const URL_PART = /\.(?:includes|startsWith|indexOf)\(\s*(['"`])(?:https?:\/\/[\w.-]+\.[a-z]{2,}|(?:[\w-]+\.)+(?:com|org|io|dev|net|sh|si|ai))\1/i;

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
const REPLACE_RE = /\.replace(?:All)?\(\s*\/([^/\n]*)\/[a-z]*\s*,/g;
const escapesBackslash = (line) => [...line.matchAll(REPLACE_RE)].some((m) => m[1].includes("\\\\"));
export function hitsFor(file, text) {
  if (!isCode(file)) return [];
  const out = [];
  text.split("\n").forEach((line, i) => {
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
    if (TAG_FILTER.test(line)) out.push({ file, line: i + 1, message: "a regex that filters script/style tags misses variants like `</script >`: parse the HTML (js/bad-tag-filter)" });
    else if (ONE_PASS.test(line) && !LOOSE_END.test(line)) out.push({ file, line: i + 1, message: "one-pass tag strip leaves nested tags: repeat until nothing changes, or escape instead (js/incomplete-multi-character-sanitization)" });
    if (backslashEscape(ESCAPE.exec(line)) && !escapesBackslash(line)) out.push({ file, line: i + 1, message: "escapes with a backslash but not the backslash itself (js/incomplete-sanitization)" });
    if (URL_PART.test(line)) out.push({ file, line: i + 1, message: "a URL checked by substring also matches other hosts: compare new URL(u).hostname (js/incomplete-url-substring-sanitization)" });
  });
  return out;
}

export function run({ files, cfg, read }) {
  const baseline = cfg?.html_sanitization?.baseline ?? {};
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
