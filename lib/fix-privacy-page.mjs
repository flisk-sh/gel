// The autofix's fixer for the privacy-page guard: write PRIVACY.md for a Worker repo from facts found in the repo, and only those facts.
//   tables and columns (migrations/*.sql), cookie names and lifetimes, hosts the code calls or loads, public wording, sign-in, an issues link.
// A section with no facts says "Not found in the code." A marker (`gel:privacy facts=<hash>`) records the facts the page was written from: the
// page is rewritten only when they change, so a second run changes nothing. A PRIVACY.md without the marker was written by a person and is never touched.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { walk } from "./fs.mjs";
import { collectFacts, factsHash, MARKER } from "../guards/privacy-page/index.mjs";

const NONE = "Not found in the code.";

export function render(facts, { repo, date } = {}) {
  const out = [];
  out.push("# Privacy", "", `<!-- gel:privacy facts=${factsHash(facts)} -->`, "",
    "This page says what this app stores and who it talks to. GEL wrote it from what the code does, so it only lists what the code shows.", "");
  out.push("## What is stored", "");
  const t = Object.entries(facts.tables);
  if (t.length) { out.push("The database holds these tables and fields:", ""); for (const [n, cols] of t) out.push(`- \`${n}\`: ${cols.join(", ")}`); }
  else out.push(NONE);
  out.push("", "## Cookies", "");
  if (facts.cookies.length) {
    out.push(`The app sets ${facts.cookies.length === 1 ? "this cookie" : "these cookies"}:`, "");
    for (const c of facts.cookies) out.push(`- \`${c}\`: ${Object.hasOwn(facts.lifetimes, c) ? `kept for ${facts.lifetimes[c].join(" or ")}` : "lifetime not found in the code"}`);
  } else out.push(NONE);
  out.push("", "## Other services", "");
  if (facts.thirdParty.length) {
    out.push("The code calls or loads these hosts:", "");
    for (const h of facts.thirdParty) out.push(`- ${h}${facts.scripts.some((s) => s.startsWith(h + "/")) ? ` (a script: ${facts.scripts.filter((s) => s.startsWith(h + "/")).join(", ")})` : ""}`);
  } else out.push(NONE);
  out.push("", "## Signing in", "");
  out.push(facts.signIn ? `Sign-in goes through ${facts.signIn.host}${facts.signIn.github ? " (GitHub)" : ""}.` : NONE);
  out.push("", "## What is public", "");
  if (facts.publicText.length) for (const s of facts.publicText) out.push(`- ${s}`); else out.push(NONE);
  out.push("", "## Contact", "");
  out.push(repo ? `Questions or a request to remove your data: open an issue at https://github.com/${repo}/issues.` : NONE);
  out.push("", `Last generated: ${date ?? new Date().toISOString().slice(0, 10)}`, "");
  return out.join("\n");
}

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
  writeFileSync(path, text);
  // the guards read tracked files (git ls-files), so a new file must be known to git before they judge the result
  try { execFileSync("/usr/bin/git", ["add", "-N", "--", "PRIVACY.md"], { cwd: root, stdio: "ignore" }); } catch { /* not a git checkout: the guards walk the folder */ }
  return { files: ["PRIVACY.md"], fixed: 1, unresolved: [] };
}
