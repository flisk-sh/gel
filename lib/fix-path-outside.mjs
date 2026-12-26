// The fixer for path-outside: `rel.startsWith("..")` becomes `rel === ".." || rel.startsWith(`..${sep}`)`. The one difference: a
// first folder or file whose name only begins with two dots now counts as inside. That is a change in what a path check lets
// through, so a person merges its pull requests (ADR 0066).
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { dotDots, hitsFor } from "../guards/path-outside/index.mjs";
import { codeOnly, importsOf, withImport } from "./js-code.mjs";

/** Pure: { text, done, left } for one file, given the 1-based lines the guard reported. */
export function namesSeparator(text, lines) {
  const code = codeOnly(text), left = [];
  let out = text, done = 0, wantsSep = false;
  for (const h of dotDots(text).filter((x) => lines.includes(x.line)).reverse()) {
    if (!h.sep) { left.unshift({ line: h.line, why: "the path is changed after relative(): check which separator it has here" }); continue; }
    const named = h.sep === "native" && !h.mod;
    if (named && withImport(text, "sep", pathModules(text)) == null) { left.unshift({ line: h.line, why: "`sep` is already something else in this file" }); continue; }
    wantsSep ||= named;
    const { name: x, quote: q } = h;
    const climbs = `${x}.startsWith(${h.sep === "/" ? `${q}../${q}` : `\`..\${${h.mod ? `${h.mod}.` : ""}sep}\``})`;
    const before = code.slice(0, h.at).trimEnd(), not = before.endsWith("!") && !before.endsWith("!!"), at = not ? before.length - 1 : h.at;
    // the check for `..` itself may stand beside it already
    const line = text.slice(text.lastIndexOf("\n", h.at) + 1, (text.indexOf("\n", h.end) + 1 || text.length + 1) - 1);
    const has = [`${x} ${not ? "!==" : "==="} ".."`, `${x} ${not ? "!==" : "==="} '..'`].some((s) => line.includes(s));
    const next = has ? `${not ? "!" : ""}${climbs}` : not ? `${x} !== ${q}..${q} && !${climbs}` : `${x} === ${q}..${q} || ${climbs}`;
    // brackets, unless both neighbours bind no tighter than the new operator
    const l = code.slice(0, at).trimEnd(), r = code.slice(h.end).trimStart(), op = not ? /(?:&&|\|\||[(=?:,;{]|=>|\breturn)$/ : /(?:\|\||[(=:,;{]|=>|\breturn)$/;
    const loose = has || (op.test(l) && !/[=!<>]==?$/.test(l) && (not ? /^(?:&&|\|\||[)?:,;}])/ : /^(?:\|\||[)?:,;}])/).test(r));
    out = `${out.slice(0, at)}${loose ? next : `(${next})`}${out.slice(h.end)}`;
    done++;
  }
  if (wantsSep) out = withImport(out, "sep", pathModules(text), text);
  return { text: out, done, left };
}

/** Pure: the path module this file already takes names from comes first, so `sep` joins that import. */
const pathModules = (text) => [...new Set([...importsOf(text).map((m) => m.from).filter((f) => f === "path" || f === "node:path"), "node:path"])];

export function fixPathOutside(root, findings) {
  const files = [], unresolved = [], byFile = new Map();
  let fixed = 0;
  for (const f of findings) byFile.set(f.file, [...(byFile.get(f.file) ?? []), f.line]);
  for (const [file, lines] of byFile) {
    const path = join(root, file), res = namesSeparator(readFileSync(path, "utf8"), lines);
    unresolved.push(...res.left.map((u) => ({ file, ...u })));
    if (!res.done || hitsFor(file, res.text).length !== res.left.length) continue;
    writeFileSync(path, res.text);
    files.push(file);
    fixed += res.done;
  }
  return { files, fixed, unresolved };
}
