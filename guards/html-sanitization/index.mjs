// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
//
// Mirrors CodeQL js/bad-tag-filter, js/incomplete-multi-character-sanitization and
// js/incomplete-url-substring-sanitization: a regex that filters HTML tags, a one-pass tag strip that a nested tag
// survives, and a host checked with includes() or a startsWith() with no `/` after it. A line heuristic.
// Existing hits are frozen in docs/gel.json as "html_sanitization": {"baseline": {"<file>": <count>}}.
export const name = "html-sanitization";

const isCode = (f) => /\.[cm]?[jt]sx?$/.test(f) && !/\.d\.ts$/.test(f) && !/(^|\/)(node_modules|vendor|dist|build|public\/_app)\/|\.(min|generated)\.[cm]?js$/.test(f);
const TAG_FILTER = /\/<(?:script|style)\b[^\n]*<\\\/(?:script|style)/;
const ONE_PASS = /\.replace(?:All)?\(\s*\/(?:<!--|<\[\^>\]|<\(?(?:script|style))/;
const URL_PART = /\.(?:includes|startsWith|indexOf)\(\s*(['"`])(?:https?:\/\/[\w.-]+\.[a-z]{2,}|(?:[\w-]+\.)+(?:com|org|io|dev|net|sh|si|ai))\1/i;

export function hitsFor(file, text) {
  if (!isCode(file)) return [];
  const out = [];
  text.split("\n").forEach((line, i) => {
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
    if (TAG_FILTER.test(line)) out.push({ file, line: i + 1, message: "a regex that filters script/style tags misses variants like `</script >`: parse the HTML (js/bad-tag-filter)" });
    else if (ONE_PASS.test(line)) out.push({ file, line: i + 1, message: "one-pass tag strip leaves nested tags: repeat until nothing changes, or escape instead (js/incomplete-multi-character-sanitization)" });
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
