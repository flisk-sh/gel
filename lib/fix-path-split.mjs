// The autofix's fixer for path-split: `.split("/")` on a file path becomes `.split(/[\\/]/)`. On Linux and macOS both give the same
// parts (a file name with a `\` in it aside); on Windows the second gives the parts and the first gave the whole path.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { hitsFor, splits } from "../guards/path-split/index.mjs";

const EITHER = String.raw`/[\\/]/`;

/** Pure: { text, done, left } for one file, given the 1-based lines the guard reported. */
export function splitEither(text, lines) {
  let out = text, done = 0;
  for (const h of splits(text).filter((x) => lines.includes(x.line)).reverse()) {
    out = `${out.slice(0, h.at)}${EITHER}${out.slice(h.end)}`;
    done++;
  }
  return { text: out, done, left: [] };
}

export function fixPathSplit(root, findings) {
  const files = [], byFile = new Map();
  let fixed = 0;
  for (const f of findings) byFile.set(f.file, [...(byFile.get(f.file) ?? []), f.line]);
  for (const [file, lines] of byFile) {
    const path = join(root, file), res = splitEither(readFileSync(path, "utf8"), lines);
    if (!res.done || hitsFor(file, res.text).length) continue;
    writeFileSync(path, res.text);
    files.push(file);
    fixed += res.done;
  }
  return { files, fixed, unresolved: [] };
}
