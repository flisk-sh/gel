#!/usr/bin/env node
// Builds gel.flisk.si: the home page from the guard list and the bench, and the fix score. No number on a page is typed by hand.
//   node site/build.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { GUARD_NAMES } from "../lib/guards.mjs";
import { DEFAULT_BLOCK } from "../lib/config.mjs";
import { homePage } from "./home.mjs";
import { scorePage } from "./score.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const read = (p) => JSON.parse(readFileSync(join(here, "..", p), "utf8"));

/** Everything the home page says, from the files of this repository. */
export const homeFacts = () => ({
  guardNames: GUARD_NAMES,
  blocks: DEFAULT_BLOCK,
  bench: read("docs/bench/results.json"),
  first: read("docs/bench/results-v1.0.json"),
  triage: read("docs/bench/triage.json"),
  ci: read("docs/bench/ci-times.json"),
  northStar: read("docs/north-star/result.json"),
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const write = (path, html) => {
    mkdirSync(dirname(join(here, "public", path)), { recursive: true });
    writeFileSync(join(here, "public", path), html);
    console.log(`site/public/${path}: ${html.length} bytes`);
  };
  write("index.html", homePage(homeFacts()));
  // How often the fixes were right the first time, from the snapshot in site/fix-score.json.
  write("score/index.html", scorePage(read("site/fix-score.json")));
}
