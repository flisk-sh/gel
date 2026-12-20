// Plugin folders that a repo's own script writes from somewhere else. Editing the copies alone leaves the repo's
// "generated files are up to date" check red (flisk-sh/flisk-cli#1078), so: reword the source, then run the script.
// Only the nightly loop asks for this (`gel fix directory-policy --regenerate`): it runs the repo's code, which is
// fine on a default branch and not on a pull request head. The script gets no tokens.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { walk } from "./fs.mjs";
import { fixText } from "./fix-directory-policy.mjs";
import { run as scan } from "../guards/directory-policy/index.mjs";

export const GENERATORS = [{ script: "scripts/agent-plugin.mjs", sources: "cli/templates/agent-skills" }];

const generators = (root) => GENERATORS.filter((g) => existsSync(join(root, g.script)));
const generate = (root, g) => execFileSync(process.execPath, [g.script], { cwd: root, stdio: "pipe", env: { PATH: process.env.PATH, HOME: process.env.HOME } });

// Call before scoring the checkout: a copy edited by hand on the default branch is not what the script would ship,
// so the findings are counted on the regenerated files, and the PR puts the copies right.
export function syncGenerated(root) { for (const g of generators(root)) generate(root, g); }

// `res` is fixDirectoryPolicy's result; returns it with `files` set to what really differs from the checkout.
// A script may copy a source differently once it is reworded (flisk drops "(or tool `x`)" by its backticks), so a
// source edit is kept only when the findings do not go up after the script has run.
export function regenerate(root, res) {
  const used = generators(root);
  if (!used.length) return res;
  const read = (f) => { try { return readFileSync(join(root, f), "utf8"); } catch { return null; } };
  const count = () => scan({ files: walk(root), read, cfg: {} }).findings.length;
  for (const g of used) {
    const run = () => generate(root, g);
    run();
    let best = count();
    for (const f of walk(root).filter((n) => n.startsWith(`${g.sources}/`) && n.endsWith(".md"))) {
      const before = readFileSync(join(root, f), "utf8");
      const r = fixText(before);
      if (!r.fixed) continue;
      writeFileSync(join(root, f), r.text);
      run();
      const now = count();
      if (now > best) { writeFileSync(join(root, f), before); run(); } else best = now;
    }
  }
  const git = (...a) => execFileSync("git", ["-C", root, ...a], { encoding: "utf8" }).split("\n").filter(Boolean); // NOSONAR S4036: runs the git or gh the user has on PATH, like any CLI
  const files = [...git("diff", "--name-only"), ...git("ls-files", "--others", "--exclude-standard")];
  return { ...res, files };
}
