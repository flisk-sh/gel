// The autofix's fixer for event-key: `e.key.length` becomes `e.key?.length`. With a key both read the same. Without one the rest of the
// expression is skipped and gives undefined, where it threw before.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { bareKeys, hitsFor } from "../guards/event-key/index.mjs";

/** Pure: { text, done } for one file, given the 1-based lines the guard reported. */
export function askForKey(text, lines) {
  let out = text, done = 0;
  for (const h of bareKeys(text).filter((x) => lines.includes(x.line)).reverse()) {
    const dot = out.indexOf(".", h.dot);
    out = `${out.slice(0, dot)}?${out.slice(dot)}`;
    done++;
  }
  return { text: out, done };
}

export function fixEventKey(root, findings) {
  const files = [], unresolved = [], byFile = new Map();
  let fixed = 0;
  for (const f of findings) byFile.set(f.file, [...(byFile.get(f.file) ?? []), f.line]);
  for (const [file, lines] of byFile) {
    const path = join(root, file), res = askForKey(readFileSync(path, "utf8"), lines);
    if (!res.done || hitsFor(file, res.text).length) { unresolved.push(...lines.map((line) => ({ file, line, why: "check by hand what happens without a key" }))); continue; }
    writeFileSync(path, res.text);
    files.push(file);
    fixed += res.done;
  }
  return { files, fixed, unresolved };
}
