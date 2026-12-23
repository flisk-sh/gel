// The autofix's fixer for package-metadata: write the `license` the LICENSE file already states and the `repository` the
// package lives in. Both are facts of the repo. `engines` and `description` are somebody's choice and stay a finding.
// The proof is in the file itself: read as JSON, the result is the same package.json plus those keys (ADR 0033).
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";

const LICENSE = /^(?:licen[cs]e|copying|unlicense)(?:[.-][\w.-]+)?$/i;
// Files a user's own project is made from, and code that is not ours or not a package: a licence there would be a false claim.
const NOT_OURS = /(^|\/)(node_modules|vendor|third_party|templates?|starters?|scaffolds?|examples?|fixtures?|testdata|tests?|__tests__|e2e)\//i;
const dirOf = (f) => (f.includes("/") ? f.slice(0, f.lastIndexOf("/")) : "");

/** Pure: the SPDX id a licence file states in its title. Stricter than the guard: a notice further down names other licences. */
export function licenseOf(text) {
  const head = String(text ?? "").split("\n").map((l) => l.replace(/[#*]/g, "").trim()).filter(Boolean).slice(0, 2).join(" ");
  if (/^(?:The )?MIT License\b/i.test(head)) return "MIT";
  if (/^Apache License,? Version 2\.0\b/i.test(head)) return "Apache-2.0";
  if (/^ISC License\b/i.test(head)) return "ISC";
  if (/^BSD 3-Clause\b/i.test(head)) return "BSD-3-Clause";
  if (/^BSD 2-Clause\b/i.test(head)) return "BSD-2-Clause";
  return null; // the GNU licences do not say "only" or "or later" in the title: a person does
}

/** Pure: package.json text with `add` as new top-level keys after its first ones, or null when the edit cannot be proved. */
export function addKeys(text, add) {
  let pkg;
  try { pkg = JSON.parse(text); } catch { return null; }
  if (!pkg || typeof pkg !== "object" || Array.isArray(pkg) || Object.keys(add).some((k) => Object.hasOwn(pkg, k))) return null;
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(eol);
  const ind = /^\{\s*$/.test(lines[0]) ? /^(\s+)"/.exec(lines[1] ?? "")?.[1] : null;
  if (!ind) return null;
  // the last of these that is a one-line string; a nested key of the same name sits deeper than `ind`
  let at = -1;
  for (const k of ["name", "version", "description"]) {
    const i = lines.findIndex((l) => l.startsWith(`${ind}"${k}":`));
    if (i > at && /^\s*"\w+":\s*"(?:[^"\\]|\\.)*",?\s*$/.test(lines[i])) at = i;
  }
  if (at < 0) return null;
  const last = !lines[at].trimEnd().endsWith(",");
  const body = JSON.stringify(add, null, ind).split("\n").slice(1, -1);
  if (last) lines[at] = `${lines[at].trimEnd()},`;
  else body[body.length - 1] += ",";
  lines.splice(at + 1, 0, ...body);
  const out = lines.join(eol);
  try { return isDeepStrictEqual(JSON.parse(out), { ...pkg, ...add }) ? out : null; } catch { return null; }
}

export function fixPackageMetadata(root, findings, tree, repo = process.env.GITHUB_REPOSITORY) {
  const files = [], unresolved = [], byFile = new Map();
  let fixed = 0;
  for (const f of findings) byFile.set(f.file, [...(byFile.get(f.file) ?? []), f]);
  const licences = tree.filter((f) => LICENSE.test(f.slice(f.lastIndexOf("/") + 1)));
  const rootLicences = licences.filter((f) => !f.includes("/"));
  const spdx = rootLicences.length === 1 ? licenseOf(readFileSync(join(root, rootLicences[0]), "utf8")) : null;
  for (const [file, list] of byFile) {
    const leave = (f, why) => unresolved.push({ file, line: f.line, why: `${f.message}: ${why}` });
    if (NOT_OURS.test(file)) { for (const f of list) leave(f, "a template, example, test or vendored package"); continue; }
    const dir = dirOf(file), add = {}, done = [];
    for (const f of list) {
      if (f.message.startsWith('missing required "license"')) {
        if (licences.some((l) => l.includes("/") && (dir === dirOf(l) || dir.startsWith(`${dirOf(l)}/`)))) leave(f, "a licence file closer to it may say something else");
        else if (!spdx) leave(f, "the root has no single licence file whose title GEL knows");
        else { add.license = spdx; done.push(f); }
      } else if (f.message.startsWith('missing required "repository"')) {
        // people copy a template repository whole, with this field in it
        if (!/^[\w.-]+\/[\w.-]+$/.test(repo ?? "") || /template|starter|example/i.test(repo)) leave(f, "a template, starter or example repository is copied, so its address would be wrong in the copy");
        else { add.repository = { type: "git", url: `git+https://github.com/${repo}.git`, ...(dir ? { directory: dir } : {}) }; done.push(f); }
      } else leave(f, "only a person can say");
    }
    if (!done.length) continue;
    const path = join(root, file);
    const out = addKeys(readFileSync(path, "utf8"), add);
    if (out === null) { for (const f of done) leave(f, "the file is not laid out as GEL can edit safely"); continue; }
    writeFileSync(path, out);
    files.push(file);
    fixed += done.length;
  }
  return { files, fixed, unresolved };
}
