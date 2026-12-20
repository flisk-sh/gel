// A rule can make a line too long for the repo's formatter, which turns its CI red. Run that formatter (biome only) on the
// fixed files, at the version the nearest package.json asks for, with no token in its environment.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";

const SOURCE = /\.(?:[cm]?[jt]sx?)$/;

/** [{ cwd, version, files }] for the fixed files that sit under a biome config. */
export function biomeRuns(root, files) {
  const runs = new Map();
  for (const f of files.filter((x) => SOURCE.test(x))) {
    let config = null, version = null;
    for (let d = dirname(f); ; d = dirname(d)) {
      const at = join(root, d);
      if (!config && (existsSync(join(at, "biome.json")) || existsSync(join(at, "biome.jsonc")))) config = d;
      if (!version) {
        try {
          const p = JSON.parse(readFileSync(join(at, "package.json"), "utf8"));
          version = /^[~^]?(\d+\.\d+\.\d+)$/.exec({ ...p.dependencies, ...p.devDependencies }["@biomejs/biome"] ?? "")?.[1] ?? null;
        } catch { /* no package.json here */ }
      }
      if (d === "." || d === dirname(d)) break;
    }
    if (config == null || !version) continue;
    const run = runs.get(config) ?? { cwd: join(root, config), version, files: [] };
    run.files.push(relative(run.cwd, join(root, f)));
    runs.set(config, run);
  }
  return [...runs.values()];
}
