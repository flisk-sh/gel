// gel init: put GEL in a repo in one step. Writes the pinned caller workflow and docs/gel.json, then scans the tree so the
// first run already shows what it finds. A house repository starts in "block", any other in "report" (ADR 0095).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { GUARD_NAMES } from "./guards.mjs";
import { houseFor, houseOf, repoName } from "./houses.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const template = (f) => readFileSync(join(here, "..", "templates", f), "utf8");

// The caller workflow. A house repository gets the pinned template, which the house's own pin bumps keep fresh. Nobody
// bumps the pin of any other repository, so it follows the moving v1 tag instead of starting old.
export function callerFor(house) {
  const pinned = template("caller.yml");
  if (house) return pinned;
  return pinned.replace(/(gel\.yml@|gel_ref: )[0-9a-f]{40}( # v[0-9.]+)?/g, "$1v1").replace("branches: [main]", "branches: [main, master]");
}

// Guards that need a live URL or a browser, or a declared metric the repo does not have yet, cannot judge a bare
// checkout. They stay in the config as "report" so the repo can promote them once it has declared what they check.
export const NEEDS_DECLARATION = ["five-second-test", "click-map", "input-in-viewport", "north-star", "product-brief", "ice-score", "endowment"];

export function initConfig({ mode, strict = false, house = null } = {}) {
  const level = (mode ?? (house || strict ? "block" : "report")) === "report" ? "report" : "block";
  // Outside a house, report mode lists only the guards that cannot judge yet: changing "mode" to "block" is then enough.
  if (level === "report" && !house) return { mode: level, guards: Object.fromEntries(NEEDS_DECLARATION.filter((g) => houseOf(g) === null).map((g) => [g, "report"])) };
  const guards = Object.fromEntries(GUARD_NAMES.filter((g) => houseOf(g) === null || houseOf(g) === house).map((g) => [g, !strict && NEEDS_DECLARATION.includes(g) ? "report" : level]));
  return { mode: level, guards };
}

// Returns the files init would write, and which already exist (those are kept unless force).
export function plan(root, opts = {}) {
  const house = houseFor(undefined, repoName(root))?.name ?? null; // a stranger's file does not name the checks of a house
  const files = [
    { path: ".github/workflows/gel.yml", body: callerFor(house) },
    { path: "docs/gel.json", body: JSON.stringify(initConfig({ house, ...opts }), null, 2) + "\n" },
  ];
  return files.map((f) => ({ ...f, exists: existsSync(join(root, f.path)) }));
}

export function apply(root, files, { force = false } = {}) {
  const done = [];
  for (const f of files) {
    if (f.exists && !force) { done.push({ path: f.path, action: "kept" }); continue; }
    mkdirSync(dirname(join(root, f.path)), { recursive: true });
    writeFileSync(join(root, f.path), f.body);
    done.push({ path: f.path, action: f.exists ? "replaced" : "created" });
  }
  return done;
}
