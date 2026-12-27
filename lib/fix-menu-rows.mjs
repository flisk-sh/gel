// Repairs the faults of a side menu that have one right answer (ADR 0097, part 3), from the list the check menu-rows makes, and writes
// the test that keeps them. Pure: lib/batch/menu.mjs reads the repository. A fault that needs a choice stays a finding.
import { posix } from "node:path";
import { LEARN, menuFaults, menuFiles, menuRoots } from "../house/flisk/menu-rows/index.mjs";
import { nearestTest } from "./site-chrome-test.mjs";

const MARK = "// Written by GEL (flisk-sh/gel ADR 0097)";
const lineOf = (text, at) => text.slice(text.lastIndexOf("\n", at - 1) + 1, text.indexOf("\n", at) < 0 ? undefined : text.indexOf("\n", at)).trim();

/** The edit for one fault: { at, end, put, note, want }, or null when it needs a person. want: what the line says afterwards. */
function editFor(fault, text, pictures) {
  const { kind, portal, row, link, word } = fault;
  if (kind === "site-picture") {
    const slug = portal.slug?.value;
    if (!slug || !pictures.includes(slug)) return null;
    const own = text.slice(text.lastIndexOf("\n", portal.slug.key) + 1, portal.slug.key);
    const gap = /^\s*$/.test(own) ? `\n${own}` : " ";
    return { at: portal.slug.end, end: portal.slug.end, put: `,${gap}picture: '${slug}'`, note: `the site has its picture \`${slug}\` next to its name` };
  }
  if (kind === "word-picture") return { at: row.picture.at, end: row.picture.end, put: `'${word}'`, note: `"${row.label.value}" has the picture \`${word}\`, as on the other sites` };
  if (kind === "row-picture" && word) return { at: row.label.end, end: row.label.end, put: `, picture: '${word}'`, note: `"${row.label.value}" has the picture \`${word}\`` };
  if (kind === "learn-name") return { at: link.label.at, end: link.label.end, put: `'${LEARN.label}'`, note: `the link to ${LEARN.url} is called ${LEARN.label}` };
  if (kind === "legal-links") {
    const inside = text.slice(fault.list.open + 1, fault.list.close).trimEnd(), at = fault.list.open + 1 + inside.length;
    const icon = fault.links.at(-1)?.icon?.text; // the kit wants one for every link, and only an icon the file has can be named
    if (!icon) return null;
    const put = fault.lacks.map((l) => `{ label: '${l.label}', href: '${l.href}', icon: ${icon} }`).join(", ");
    return { at, end: at, put: `${!inside.trim() || inside.endsWith(",") ? "" : ","}${inside.trim() ? " " : ""}${put}`, note: `the account menu links ${fault.lacks.map((l) => l.label).join(" and ")}` };
  }
  return null;
}

const list = (text) => { try { return JSON.parse(/^const LINES[^=]*= (\[[^]*?\n\]);$/m.exec(text ?? "")?.[1] ?? "[]"); } catch { return []; } };
function testFor({ runner, ext }, lines) {
  const node = runner === "node:test", type = /ts$/.test(ext) ? ": [file: string, line: string][]" : "";
  return `${MARK}. These rows of the menu are the same on every Flisk site. Changed one on purpose? Change or
// remove its line here, and write \`gel:menu-ok <reason>\` in the file, or GEL puts it back.
import { readFileSync } from "node:fs";
import { join } from "node:path";
${node ? 'import { test } from "node:test";\nimport assert from "node:assert/strict";' : `import { expect, test } from "${runner}";`}

const LINES${type} = [
${lines.map((l) => `  ${JSON.stringify(l)}`).join(",\n")}
];

test("the rows of the menu that every Flisk site shares are as everywhere", () => {
  const missing = LINES.filter(([file, line]) => !readFileSync(join(import.meta.dirname, file), "utf8").includes(line));
  ${node ? "assert.deepEqual(missing, []);" : "expect(missing).toEqual([]);"}
});
`;
}

/** { files, notes, left } for one repository, or { skip }. files: [{ path, content }], left: the findings that need a person. */
export function planMenu(read, files, { words = {}, pictures = [] } = {}) {
  const out = [], notes = [], left = [], skips = [];
  for (const root of menuRoots(files)) {
    const site = menuFiles(files, read, root), edits = new Map();
    for (const fault of menuFaults(site, { words, pictures })) {
      const text = site.find((s) => s.file === fault.file).text, edit = editFor(fault, text, pictures);
      if (!edit) { left.push(`${fault.file}:${fault.line} ${fault.message}`); continue; }
      edits.set(fault.file, [...(edits.get(fault.file) ?? []), edit]);
    }
    if (!edits.size) continue;
    const near = nearestTest(`${root}portal.config.tsx`, files.filter((f) => f.startsWith(root)), read);
    // a change to what a visitor gets brings its test (ADR 0037): without one it stays a finding
    if (!near) { skips.push(`no test in ${root || "the repository"} GEL can write beside`); continue; }
    const path = posix.join(near.dir, `menu-rows${near.ext}`), old = read(path);
    if (old != null && !old.startsWith(MARK)) { skips.push(`${path} is not GEL's`); continue; }
    const lines = new Map(list(old).map((l) => [JSON.stringify(l), l]));
    for (const [file, own] of edits) {
      notes.push(...own.map((e) => `\`${file}\`: ${e.note}`));
      const text = site.find((s) => s.file === file).text;
      let next = text, moved = 0;
      const spots = [];
      for (const e of own.sort((a, b) => a.at - b.at)) {
        next = next.slice(0, e.at + moved) + e.put + next.slice(e.end + moved);
        spots.push(e.at + moved + e.put.length - 1);
        moved += e.put.length - (e.end - e.at);
      }
      out.push({ path: file, content: next });
      // a line that was in the test and was repaired again is replaced by the new one
      for (const [k, l] of lines) if (l[0] === posix.relative(near.dir, file) && !next.includes(l[1])) lines.delete(k);
      for (const at of spots) { const l = [posix.relative(near.dir, file), lineOf(next, at)]; lines.set(JSON.stringify(l), l); }
    }
    out.push({ path, content: testFor(near, [...lines.values()]) });
  }
  if (!out.length) return { skip: skips.join(", ") || "no row of the menu to repair" };
  return { files: out, notes, left: [...left, ...skips] };
}
