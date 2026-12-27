// The autofix's fixer for file-url-path: `new URL(X, import.meta.url).pathname` becomes `fileURLToPath(new URL(X, import.meta.url))`.
// Where the folder has no character a URL escapes, both give the same string. Tests are fixed too: the guard reads code
// only, so a fixture in a string is never a finding.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { hitsFor, pathnames } from "../guards/file-url-path/index.mjs";
import { withImport } from "./js-code.mjs";

/** Whether the path at `at` goes into a variable that builds a `file:` address elsewhere. That needs the escaped form: a `#` in a folder's name would end it. */
function buildsUrl(text, at) {
  const name = /(?<![\w$.])(?:const|let|var)\s+([\w$]+)\s*(?::[^=\n]*)?=\s*$/.exec(text.slice(0, at))?.[1];
  if (!name) return false;
  const used = `${name.replace(/\$/g, "\\$&")}(?![\\w$])`;
  return new RegExp(`file:/*(?:\\$\\{\\s*|["'\`]\\s*\\+\\s*)${used}`).test(text);
}

/** Pure: { text, done, left } for one file, given the 1-based lines the guard reported. */
export function useFilePath(text, lines) {
  const left = [];
  let out = text, done = 0;
  const hits = pathnames(text);
  for (const h of hits.filter((x) => lines.includes(x.line)).reverse()) {
    if (hits.some((x) => x !== h && x.at < h.close && h.at < x.close)) { left.unshift({ line: h.line, why: "one URL is built inside another: rewrite it by hand" }); continue; }
    if (!h.relative) { left.unshift({ line: h.line, why: "the address comes from a variable: check that it is always a file" }); continue; }
    if (h.beside) { left.unshift({ line: h.line, why: "the same line works with other URLs: check which form each one needs" }); continue; }
    // `.replace(/^\/([A-Za-z]:)/, "$1")` and the like repair the URL path by hand: with a real path they may do something else
    if (h.chained) { left.unshift({ line: h.line, why: "the code goes on to change the path: check that part by hand" }); continue; }
    if (buildsUrl(text, h.at)) { left.unshift({ line: h.line, why: "a `file:` address is built from it: give that place the URL itself" }); continue; }
    // the file itself needs no URL object around it
    const url = h.self ? "import.meta.url" : text.slice(h.at, h.close + 1);
    out = `${out.slice(0, h.at)}fileURLToPath(${url})${out.slice(h.end)}`;
    done++;
  }
  if (!done) return { text, done, left };
  const withName = withImport(out, "fileURLToPath", ["node:url", "url"], text);
  if (withName == null) return { text, done: 0, left: lines.map((line) => ({ line, why: "`fileURLToPath` is already something else in this file" })) };
  return { text: withName, done, left };
}

export function fixFileUrlPath(root, findings) {
  const files = [], unresolved = [], byFile = new Map();
  let fixed = 0;
  for (const f of findings) byFile.set(f.file, [...(byFile.get(f.file) ?? []), f.line]);
  for (const [file, lines] of byFile) {
    const path = join(root, file), res = useFilePath(readFileSync(path, "utf8"), lines);
    unresolved.push(...res.left.map((u) => ({ file, ...u })));
    if (!res.done || hitsFor(file, res.text).length !== res.left.length) continue;
    writeFileSync(path, res.text);
    files.push(file);
    fixed += res.done;
  }
  return { files, fixed, unresolved };
}
