// The autofix's fixer for dependabot-lockfile: an npm entry becomes a bun entry where the only lockfile is bun.lock. One word per entry; the
// schedule, groups and ignores a person wrote stay. No model and no network. A shape it does not know is left for a person.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { bunOnly, foldersOf, run } from "../guards/dependabot-lockfile/index.mjs";
import { parseYaml } from "./yaml-lite.mjs";

const KEY = /^(\s*(?:-\s+)?package-ecosystem\s*:\s*)(["']?)npm\2(\s*(?:#.*)?)$/;

export function fixDependabotLockfile(root, findings, files) {
  const read = (f) => (existsSync(join(root, f)) ? readFileSync(join(root, f), "utf8") : null);
  const has = (f) => existsSync(join(root, f));
  const unresolved = [];
  const file = findings[0]?.file;
  if (!file) return { files: [], fixed: 0, unresolved };
  const lines = read(file).split("\n"), { updates } = parseYaml(read(file));
  let fixed = 0;
  for (const { line, entry, message } of findings) {
    const leave = (why) => unresolved.push({ file, line, why });
    const dirs = foldersOf(updates[entry]);
    if (!line || !KEY.test(lines[line - 1])) { leave(`the entry is written in a form GEL does not rewrite: ${message}`); continue; }
    if (!dirs.every((d) => !d.includes("*") && bunOnly(d, has))) { leave("the entry also reads folders without a bun.lock: split it in two"); continue; }
    // Dependabot refuses the whole file when two entries share an ecosystem and a folder
    if (updates.some((u, i) => i !== entry && u?.["package-ecosystem"] === "bun" && foldersOf(u).some((d) => dirs.includes(d)))) { leave("a bun entry reads this folder already: take the npm entry out"); continue; }
    lines[line - 1] = lines[line - 1].replace(KEY, "$1$2bun$2$3");
    updates[entry]["package-ecosystem"] = "bun";
    fixed++;
  }
  if (!fixed) return { files: [], fixed: 0, unresolved };
  const next = lines.join("\n");
  // proof before the write: the file still parses, and the guard has less to say
  if (run({ files, read: (f) => (f === file ? next : read(f)) }).findings.length !== findings.length - fixed) return { files: [], fixed: 0, unresolved: [...unresolved, { file, line: 0, why: "the changed entries did not satisfy the guard" }] };
  writeFileSync(join(root, file), next);
  return { files: [file], fixed, unresolved };
}
