// The autofix's fixer for the directory-policy guard: reword the plugin text the Claude plugin directory would refuse.
// Only deterministic rewrites of plain prose lines in skills/**/*.md, commands/**/*.md, agents/**/*.md and README.md of a plugin:
//   &#39; &amp; ...                       -> the plain character
//   `robots.txt` llms.txt sitemap.xml     -> "the robots file", "the llms file", "the sitemap"
//   `example.com/pricing` (example hosts) -> "the site or page the user names"
//   `check_site` (one bare name)          -> check_site, unless a script or test of the repository looks for it with its backticks
//   [t](a "title") [t][ref] <https://x>   -> [t](a), t, [https://x](https://x)
// Fenced code blocks, install commands, npx/curl, hooks, options, real addresses and anything else stay as they are: the guard
// still reports them and the PR says so. A second run changes nothing (the new words match no rule).
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { walk } from "./fs.mjs";
import { run as scan } from "../guards/directory-policy/index.mjs";

export const SITE = "the site or page the user names";
const NAMED = { "robots.txt": "the robots file", "llms.txt": "the llms file", "llms-full.txt": "the full llms file", "sitemap.xml": "the sitemap" };
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const EXAMPLE_HOST = "(?:(?:www\\.)?(?:example|yoursite|your-site|yourdomain|your-domain|mysite|my-site|mydomain|domain|site|acme|test)\\.(?:com|org|net|io|dev|app|co)|[a-z0-9-]+\\.example)";
const ADDR = `(?:https?:\\/\\/)?${EXAMPLE_HOST}(?::\\d+)?(?:[\\/?#][^\\s\`)\\]>,;"']*)?`;
const BARE_NAME = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)+$/; // a snake_case tool name; `x-header` and `MIXED_RUNTIME` keep their code format

const codePoint = (n) => { try { return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : null; } catch { return null; } };
const entities = (s) => s
  .replace(/&#(\d+);/g, (m, d) => codePoint(Number(d)) ?? m)
  .replace(/&#x([0-9a-f]+);/gi, (m, h) => codePoint(parseInt(h, 16)) ?? m)
  .replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (m, n) => ENT[n]);

// Reword one piece of prose that holds no link target.
function words(s, keep) {
  let t = entities(s);
  for (const [file, say] of Object.entries(NAMED)) {
    const e = file.replace(/\\/g, "\\\\").replace(/\./g, "\\.");
    t = t.replace(new RegExp(`\`${e}\``, "gi"), say).replace(new RegExp(`(?<![\\w./-])${e}(?![\\w-])`, "gi"), say);
  }
  t = t.replace(new RegExp(`\`${ADDR}\``, "gi"), SITE).replace(new RegExp(`(?<![\\w@./-])${ADDR}`, "gi"), SITE);
  for (let prev = ""; prev !== t;) { prev = t; t = t.replace(new RegExp(`${SITE}(?: or |, or |, )${SITE}`, "g"), SITE); }
  t = t.replace(new RegExp(`the (?:address|site|page|website|url|domain)(?: or (?:page|address|site))? the user names \\(${SITE}\\)`, "gi"), SITE);
  t = t.replace(/`([^`\n]+)`/g, (m, c) => (BARE_NAME.test(c) && !keep.has(c) ? c : m));
  return t;
}

// One prose line. Link targets are copied as they are, except [t](target "title") which loses its title.
export function fixLine(line, refs = new Set(), keep = new Set()) {
  let l = line.replace(/<((?:https?:\/\/|mailto:)[^>\s]+)>/gi, "[$1]($1)");
  l = l.replace(/\[([^\]\n]+)\]\[([^\]\n]*)\]/g, (m, text, ref) => { refs.add((ref || text).toLowerCase()); return text; });
  // [text](target "title") and [text](target 'title') -> [text](target); a target with a space inside is not rewritable: it stays
  l = l.replace(/\]\(\s*([^\s)"']+)\s+(?:"[^"]*"|'[^']*')\s*\)/g, "]($1)");
  const out = [];
  let i = 0;
  for (const m of l.matchAll(/\]\([^)]*\)/g)) { out.push(words(l.slice(i, m.index), keep), m[0]); i = m.index + m[0].length; }
  out.push(words(l.slice(i), keep));
  return out.join("");
}

// The names the repository's own code holds with their backticks: a test or an installer that looks for `interview_depth` in a
// document breaks when the document says interview_depth (flisk-sh/sdd#31, flisk-sh/gel#593).
const CODE = /\.(?:[cm]?[jt]s|py|sh|bash|rb|go|awk)$/;
export function quotedNames(files, read) {
  const names = new Set();
  for (const f of files) if (CODE.test(f)) for (const m of (read(f) ?? "").matchAll(/`([a-z][a-z0-9_]*)\\?`/g)) if (BARE_NAME.test(m[1])) names.add(m[1]);
  return names;
}

export function fixText(text, keep = new Set()) {
  const refs = new Set();
  let fence = false, fixed = 0;
  const lines = text.split("\n").map((ln) => {
    if (/^\s{0,3}(```|~~~)/.test(ln)) { fence = !fence; return ln; }
    if (fence || /^\s{0,3}\[[^\]]+\]:\s*\S/.test(ln)) return ln;
    const next = fixLine(ln, refs, keep);
    if (next !== ln) fixed++;
    return next;
  });
  // a link reference nothing uses any more goes away with its last use
  const kept = lines.filter((ln) => { const d = /^\s{0,3}\[([^\]]+)\]:\s*\S/.exec(ln); return !(d && refs.has(d[1].toLowerCase()) && !lines.some((o) => o !== ln && new RegExp(`\\[[^\\]]*\\]\\[${d[1].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\]`, "i").test(o))); });
  return { text: kept.join("\n"), fixed: fixed + (lines.length - kept.length) };
}

// findings: the guard's findings (only the text-changed ones name a file we may edit). Returns { files, fixed, unresolved }.
export function fixDirectoryPolicy(root, findings) {
  const targets = [...new Set(findings.filter((f) => /\(text-changed\)/.test(f.message)).map((f) => f.file))];
  const names = walk(root);
  const read = (f) => { try { return readFileSync(join(root, f), "utf8"); } catch { return null; } };
  const keep = quotedNames(names, read);
  const edited = [];
  let fixed = 0;
  for (const file of targets) {
    const path = join(root, file);
    const before = readFileSync(path, "utf8");
    const r = fixText(before, keep);
    if (r.text !== before) { writeFileSync(path, r.text); edited.push(file); fixed += r.fixed; }
  }
  // what is still there is reported, not changed
  const left = scan({ files: names, read, cfg: {} }).findings;
  const unresolved = left.map((f) => ({ file: f.file, line: f.line, why: f.message.replace(/^directory-policy /, "") }));
  return { files: edited, fixed, unresolved };
}
