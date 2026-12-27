// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
//
// A merge that kept git's conflict markers: `<<<<<<< <side>`, then `=======`, then `>>>>>>> <side>`, each at the start of a
// line, in that order. A marker line alone is not a conflict, and neither is the `<<<<<<< SEARCH` / `>>>>>>> REPLACE` edit
// format that model prompts use, nor markers inside a ``` fence in Markdown (a doc showing what a conflict looks like).
// One finding per conflict, at its `<<<<<<<` line. There is no baseline: a conflict marker is never meant to stay.
export const name = "conflict-markers";

const SKIP_DIR = /(^|\/)(node_modules|vendor|dist|build)\//;
const OPEN = /^<{7} (\S.*)$/, MID = /^={7}\s*$/, CLOSE = /^>{7} (\S.*)$/;

export function hitsFor(file, text) {
  if (SKIP_DIR.test(file) || text.includes("\0")) return [];
  const md = /\.(md|mdx|markdown)$/i.test(file);
  const out = [];
  let fence = false, open = null, mid = false;
  // Inside a conflict a fence line does not end it: both sides of a README conflict often hold a code block. Only our side counts
  // for whether the text after the conflict is in a fence.
  text.split("\n").forEach((raw, i) => {
    const line = raw.replace(/\r$/, "");
    if (md && /^\s*(```|~~~)/.test(line)) { if (!mid) fence = !fence; return; }
    if (fence && !open) return;
    const o = OPEN.exec(line);
    if (o) { open = o[1].trim() === "SEARCH" ? null : { line: i + 1, side: o[1].trim() }; mid = false; return; }
    if (open && MID.test(line)) { mid = true; return; }
    const c = CLOSE.exec(line);
    if (open && mid && c && c[1].trim() !== "REPLACE") out.push({ file, line: open.line, message: `merge conflict markers left in (<<<<<<< ${open.side} ... >>>>>>> ${c[1].trim()}): keep the right side and delete the markers` });
    if (c) { open = null; mid = false; }
  });
  return out;
}

export function run({ files, read }) {
  const findings = [];
  for (const f of files) {
    const text = read(f);
    if (text == null) continue;
    findings.push(...hitsFor(f, text));
  }
  return { pass: findings.length === 0, findings };
}
