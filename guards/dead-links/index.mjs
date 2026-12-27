import { existsSync, realpathSync } from "node:fs";
import { dirname, join, normalize, relative } from "node:path";
import { readText, isTestPath } from "../../lib/fs.mjs";

export const name = "dead-links";
// Offline and fast: only links to files inside the repo. Web links need the network and are not a guard.
const MD = /\[[^\]\n]*\]\(\s*<?([^)\s>]+)>?(?:\s+(?:"[^"]*"|'[^']*'))?\)/g;
const DOMAIN = /^(?:www\.)?[a-z0-9-]+\.(?:com|org|net|io|dev|sh|ai|co|app|me)\//i;
const HTML = /\b(?:href|src)=["']([^"']+)["']/g;

const blank = (s) => s.replace(/[^\n]/g, " ");
const FENCE = /^(?:[-*+]\s+|\d+[.)]\s+)?(`{3,}|~{3,})/;
// The text without its `<!-- ... -->` parts. An open one runs to the end.
function withoutHtmlComments(text) {
  let out = "", from = 0;
  for (let at = text.indexOf("<!--"); at >= 0; at = text.indexOf("<!--", from)) {
    const close = text.indexOf("-->", at + 4);
    const end = close < 0 ? text.length : close + 3;
    out += text.slice(from, at) + blank(text.slice(at, end));
    from = end;
  }
  return out + text.slice(from);
}
// `code` in a line: from a run of backticks to the next run of the same length
function withoutInlineCode(line) {
  const parts = line.split(/(`+)/); // text at the even places, backticks at the odd ones
  for (let i = 1; i < parts.length; i += 2) {
    const end = parts.findIndex((p, k) => k > i && k % 2 === 1 && p === parts[i]);
    if (end < 0) continue;
    for (let k = i; k <= end; k++) parts[k] = blank(parts[k]);
    i = end;
  }
  return parts.join("");
}
// Markdown without what a reader never sees as a link: code blocks (``` or ~~~), code in a line and HTML comments. Line breaks stay.
function prose(text) {
  let fence = null;
  const lines = text.split("\n").map((line) => {
    const inner = line.slice(Math.max(0, line.search(/[^\s>]/))).trimEnd();
    if (fence) {
      if (inner.length >= fence.length && inner === fence[0].repeat(inner.length)) fence = null;
      return blank(line);
    }
    const mark = FENCE.exec(inner);
    // "```x``` text" on one line is code in a line, not a block
    if (!mark || (mark[1][0] === "`" && inner.slice(mark[0].length).includes("`"))) return withoutInlineCode(line);
    fence = mark[1];
    return blank(line);
  });
  return withoutHtmlComments(lines.join("\n"));
}

export function run({ root, files }) {
  const findings = [];
  for (const f of files.filter((x) => /\.(md|mdx|html?)$/.test(x))) {
    if (isTestPath(f) || /(^|\/)(templates?|_site|build|out)\//.test(f) || /(^|\/)assets\/.*\.html?$/.test(f)) continue; // generated or vendored pages // templates are copied elsewhere, their links resolve there
    const text = readText(root, f);
    if (text === null) continue;
    const isMd = /\.mdx?$/.test(f);
    let dir = dirname(f); // a symlinked README resolves its links from where it really lives
    try { dir = relative(realpathSync(root), dirname(realpathSync(join(root, f)))) || "."; } catch { /* keep the link's own folder */ }
    const stripped = isMd ? prose(text) : withoutHtmlComments(text);
    const re = isMd ? MD : HTML;
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(stripped))) {
      let target = m[1];
      if (/^(?:[a-z][a-z0-9+.-]*:|\/|#)/i.test(target)) continue; // web, mailto, anchor, and /site-root paths that only a server can resolve
      if (/[${}<>]|%\w+%/.test(m[1]) || !/[./]/.test(m[1])) continue; // placeholder like URL, ${x} or %BASE_URL% (Vite), not a path
      if (/:\/\/|^[(@]|^\.+$/.test(target) || DOMAIN.test(target)) continue; // a web address without its scheme, or "..."
      target = target.split("#")[0].split("?")[0];
      try { target = decodeURIComponent(target); } catch { /* keep it as written */ }
      if (!target || target.endsWith("/")) continue; // a folder link is a site route; folders on GitHub are rarely linked this way
      const base = join(root, dir, target);
      if (!normalize(base).startsWith(normalize(root))) continue;
      // Doc sites (VitePress, Docusaurus) drop the .md; Vite serves index.html assets from public/.
      const tries = [base, `${base}.md`, `${base}.mdx`, `${base}.html`, join(base, "index.md"), join(base, "README.md"), join(root, dir, "public", target)];
      if (!tries.some((p) => existsSync(p))) {
        const line = stripped.slice(0, m.index).split("\n").length;
        findings.push({ file: f, line, message: `link to ${m[1]} does not exist` });
      }
    }
  }
  return { pass: findings.length === 0, findings };
}
