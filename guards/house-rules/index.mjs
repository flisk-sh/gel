// house-rules: what a repository's own docs/house.json asks for: a file that must be there, a text that must or must not be in files (ADR 0091).
// The text is plain text, not a pattern: a pattern from a file could take for ever to run. No node imports: this also runs in a browser.
import { matchAny } from "../../lib/glob.mjs";
import { HOUSE_FILE, parseHouse } from "../../lib/own-house.mjs";

export const name = "house-rules";
const PER_RULE = 20;

export function run({ files, read, readBase }) {
  const findings = [];
  const add = (file, line, message) => findings.push({ file, line, message });
  const here = files.includes(HOUSE_FILE) ? read(HOUSE_FILE) : null;
  // the rules of the base branch judge a pull request; a house that is new here is judged by itself
  const source = readBase?.(HOUSE_FILE) ?? here;
  if (here != null) for (const p of parseHouse(here).problems) add(HOUSE_FILE, 1, p);
  if (source == null) return { pass: findings.length === 0, findings };
  const tracked = files.filter((f) => f !== HOUSE_FILE);
  for (const rule of parseHouse(source).house.rules) {
    const why = rule.why ? `: ${rule.why}` : "";
    if (rule.exists) {
      if (!tracked.some((f) => matchAny([rule.exists], f))) add(HOUSE_FILE, 1, `no file ${rule.exists}${why}`);
      continue;
    }
    let left = PER_RULE;
    for (const f of tracked.filter((x) => matchAny([rule.files], x))) {
      const body = read(f);
      if (body == null || left <= 0) continue;
      if (rule.must && !body.includes(rule.must)) { add(f, 1, `does not have "${rule.must}"${why}`); left--; }
      if (rule.mustNot) {
        const at = body.indexOf(rule.mustNot);
        if (at >= 0) { add(f, body.slice(0, at).split("\n").length, `has "${rule.mustNot}"${why}`); left--; }
      }
    }
  }
  return { pass: findings.length === 0, findings };
}
