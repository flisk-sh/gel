// The autofix's third fixer: close what the crawl-trap guard reports.
//   `Allow: /wiki/`  ->  `Disallow: /wiki/`
// A Worker that builds pages from another site's API and lets crawlers into them hands its daily request budget to the
// first crawler that comes (GPTBot, library.flisk.si, 2026-12-01). The guard names the file, the line and the prefix; this
// edits only that robots.txt line (a committed robots.txt, or the string a Worker serves) and leaves anything else alone.
// A prefix that is open on purpose belongs in docs/gel.json "crawl_trap": { "allow": [...] }: the PR says so.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// The prefix a finding is about: "robots.txt lets crawlers into /wiki/, and this Worker builds ..."
export const prefixOf = (message) => /lets crawlers into (\/\S*?),/.exec(message ?? "")?.[1] ?? null;

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// How far below a finding's line the Allow may sit: a Worker's robots text is one string that can span lines.
const WINDOW = 40;

// `Allow: <prefix>` on this line as a whole directive, or null (it is already Disallow, or something else).
export function disallowLine(line, prefix) {
  const re = new RegExp(`(^|[\\s'"\`;>]|\\\\n)(allow)(\\s*:\\s*)${esc(prefix)}(?=$|[\\s'"\`$*]|\\\\n)`, "i");
  const m = re.exec(line);
  if (!m) return null;
  const dis = m[2][0] === "A" ? "Disallow" : m[2][0] === "a" ? "disallow" : "DISALLOW";
  return line.slice(0, m.index) + m[1] + dis + m[3] + prefix + line.slice(m.index + m[0].length);
}

// findings: crawl-trap findings ({ file, line, message }). Returns { files, fixed, unresolved }.
export function fixCrawlTrap(root, findings) {
  const files = [], unresolved = [];
  let fixed = 0;
  const byFile = new Map();
  for (const f of findings) byFile.set(f.file, [...(byFile.get(f.file) ?? []), f]);
  for (const [file, list] of byFile) {
    const path = join(root, file);
    const text = readFileSync(path, "utf8").split("\n");
    let changed = false;
    for (const f of list) {
      const prefix = prefixOf(f.message);
      if (!prefix) { unresolved.push({ file, line: f.line, why: "no prefix in the finding" }); continue; }
      let done = false;
      for (let i = Math.max(0, f.line - 1); i < Math.min(text.length, f.line - 1 + WINDOW) && !done; i++) {
        const next = disallowLine(text[i], prefix);
        if (next != null && next !== text[i]) { text[i] = next; done = true; }
      }
      if (done) { changed = true; fixed++; } else unresolved.push({ file, line: f.line, why: `no "Allow: ${prefix}" line found near it` });
    }
    if (changed) { writeFileSync(path, text.join("\n")); files.push(file); }
  }
  return { files, fixed, unresolved };
}
