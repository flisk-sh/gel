// The autofix's fixer for event-key: `e.key.length` becomes `e.key?.length`. With a key both read the same. Without one the rest of the
// expression is skipped and gives undefined, where it threw before. Only where undefined does no harm; the rest is for a person.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { bareKeys, hitsFor } from "../guards/event-key/index.mjs";
import { closing, codeOnly } from "./js-code.mjs";

const ANSWERS = /^(?:length|charCodeAt|codePointAt|indexOf|startsWith|endsWith|includes)$/;

/**
 * Pure: is `undefined` a harmless answer where this result goes? Yes when it is compared, asked about, or a number or a yes or no.
 * A text that goes into a variable or a call is not: the next line may call a method on it, and then it throws there, out of the guard's sight.
 */
function harmless(code, h) {
  let i = code.indexOf(".", h.dot), last = "";
  for (let m; (m = /^\s*\??\.\s*([\w$]+)/.exec(code.slice(i))); ) {
    last = m[1];
    i += m[0].length;
    const call = /^\s*\(/.exec(code.slice(i));
    if (call) { const end = closing(code, i + call[0].length - 1); if (end < 0) return false; i = end + 1; }
  }
  const before = code.slice(0, h.at), after = code.slice(i);
  return ANSWERS.test(last) || /^\s*[=!]==?/.test(after) || (/[=!]==?\s*$/.test(before) && !/^\s*[[(]/.test(after)) || (/\bswitch\s*\(\s*$/.test(before) && /^\s*\)/.test(after));
}

/** Pure: { text, done, left } for one file, given the 1-based lines the guard reported. `left` are the lines a person has to look at. */
export function askForKey(text, lines) {
  const code = codeOnly(text), left = [];
  let out = text, done = 0;
  for (const h of bareKeys(text).filter((x) => lines.includes(x.line)).reverse()) {
    if (!harmless(code, h)) { left.unshift({ line: h.line, why: "the result goes on to other code: leave the function first when there is no key" }); continue; }
    const dot = code.indexOf(".", h.dot);
    out = `${out.slice(0, dot)}?${out.slice(dot)}`;
    done++;
  }
  return { text: out, done, left };
}

export function fixEventKey(root, findings) {
  const files = [], unresolved = [], byFile = new Map();
  let fixed = 0;
  for (const f of findings) byFile.set(f.file, [...(byFile.get(f.file) ?? []), f.line]);
  for (const [file, lines] of byFile) {
    const path = join(root, file), res = askForKey(readFileSync(path, "utf8"), lines);
    unresolved.push(...res.left.map((u) => ({ file, ...u })));
    if (!res.done || hitsFor(file, res.text).length !== res.left.length) continue;
    writeFileSync(path, res.text);
    files.push(file);
    fixed += res.done;
  }
  return { files, fixed, unresolved };
}
