// The autofix's fixer for the privacy-page guard: write PRIVACY.md for a Worker repo from facts found in the repo, and only those facts.
//   tables and columns (any .sql file, CREATE TABLE in code), wrangler bindings, browser storage keys, cookie names and lifetimes, hosts the code calls or loads, public wording, sign-in, an issues link.
// The page is rewritten only when its words would change (ADR 0088). A section with no facts says that GEL could not read it, never that nothing is stored. A marker (`gel:privacy facts=<hash>`) records the facts the page was written from, so a second run changes nothing. A PRIVACY.md without the marker was written by a person and is never touched.
// A person may also add words to a page with the marker. `keepWords` carries them into the new page: only the lines GEL wrote itself are replaced (videos#69 and bot#101 lost such words).
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { execFileSync } from "node:child_process";
import { walk } from "./fs.mjs";
import { collectFacts, factsHash, MARKER } from "../house/flisk/privacy-page/index.mjs";
import { render, keepWords, saysTheSame, signed, WROTE } from "../house/flisk/privacy-page/words.mjs";

export { render, keepWords };

// findings: privacy-page findings (from the guard). Returns { files, fixed, unresolved }.
export function fixPrivacyPage(root, findings, { repo = process.env.GITHUB_REPOSITORY, date } = {}) {
  if (!findings.length) return { files: [], fixed: 0, unresolved: [] };
  const files = walk(root);
  const read = (f) => { try { return readFileSync(join(root, f), "utf8"); } catch { return null; } };
  const facts = collectFacts(files, read);
  const path = join(root, "PRIVACY.md");
  const stale = findings.find((f) => /stale/.test(f.message))?.file;
  if (stale && stale !== "PRIVACY.md") return { files: [], fixed: 0, unresolved: [{ file: stale, line: 1, why: "the privacy page is not at the repo root; regenerate it by hand" }] };
  if (existsSync(path) && !MARKER.test(read("PRIVACY.md") ?? "")) return { files: [], fixed: 0, unresolved: [{ file: "PRIVACY.md", line: 1, why: "written by a person, not touched" }] };
  const text = render(facts, { repo, date });
  const had = read("PRIVACY.md");
  if (had !== null && factsHash(facts) === MARKER.exec(had)?.[1]) return { files: [], fixed: 0, unresolved: [] };
  // a PRIVACY.md pull request asks the owner to approve new words (ADR 0058): with none to approve, there is none (ADR 0088)
  if (had !== null && saysTheSame(had, keepWords(had, text))) return { files: [], fixed: 0, unresolved: [] };
  // the hashes are of GEL's own lines only, so that the person's words stay the person's at the next change too
  const wrote = WROTE.exec(signed(text))[0];
  writeFileSync(path, had === null ? signed(text) : `${keepWords(had, text).trimEnd()}\n\n${wrote}\n`);
  // the guards read tracked files (git ls-files), so a new file must be known to git before they judge the result
  try { execFileSync("/usr/bin/git", ["add", "-N", "--", "PRIVACY.md"], { cwd: root, stdio: "ignore" }); } catch { /* not a git checkout: the guards walk the folder */ }
  return { files: ["PRIVACY.md"], fixed: 1, unresolved: [] };
}
