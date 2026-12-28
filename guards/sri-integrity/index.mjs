// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
//
// Mirrors SonarCloud Web:S5725 (subresource integrity). A `<script src>` or `<link rel="stylesheet" href>` that loads
// from another host runs or styles the page with whatever that host serves today. An `integrity` hash makes the
// browser refuse a changed file. Fails when an .html/.htm file has such a tag with an absolute (`https://`, `http://`
// or `//host`) address and no `integrity` attribute. Same-origin and relative addresses are not counted.
// Hosts in "own_hosts" are ours and not counted (ADR 0111). Google Fonts CSS is skipped (it differs per browser, so no hash fits). Comment lines and NOSONAR lines are skipped.
export const name = "sri-integrity";

const isHtml = (f) => /\.html?$/i.test(f) && !/(^|\/)(node_modules|vendor|dist|build)\//.test(f);
const TAG = /<(script|link)\b[^>]*>/gi;
const REMOTE = /\b(?:src|href)\s*=\s*["']?(?:https?:)?\/\/[^\s"'>]+/i;
const HOST = /\b(?:src|href)\s*=\s*["']?(?:https?:)?\/\/([\w.-]+)(?=[/?#"'\s>]|:\d|$)/i;

/** The host of the address in a tag is one of ours, or below it: we change that file ourselves, and a hash would stop the page at our next deploy. */
const isOwn = (tag, own) => {
  const host = HOST.exec(tag)?.[1].toLowerCase();
  return own.some((h) => host === h || host?.endsWith(`.${h}`));
};

export function hitsFor(file, text, own = []) {
  if (!isHtml(file)) return [];
  const out = [];
  const lines = text.split("\n");
  for (const m of text.matchAll(TAG)) {
    const tag = m[0];
    if (/fonts\.googleapis\.com/i.test(tag)) continue; // its CSS changes per browser, no fixed hash exists
    if (/\bintegrity\s*=/i.test(tag) || !REMOTE.test(tag) || isOwn(tag, own)) continue;
    if (m[1].toLowerCase() === "link" && !/\brel\s*=\s*["']?stylesheet/i.test(tag)) continue;
    const line = text.slice(0, m.index).split("\n").length;
    if (/NOSONAR/.test(lines[line - 1])) continue;
    if (/^\s*(<!--|\/\/)/.test(lines[line - 1])) continue;
    out.push({ file, line, message: `<${m[1].toLowerCase()}> loads from another host with no integrity attribute (S5725)` });
  }
  return out;
}

export function run({ files, cfg, read }) {
  const findings = [];
  for (const f of files) {
    if (!isHtml(f)) continue;
    const text = read(f);
    if (text != null) findings.push(...hitsFor(f, text, cfg?.own_hosts));
  }
  return { pass: findings.length === 0, findings };
}
