// node scripts/sync-shared-files.mjs [--write|--check]: keep house/flisk/shared-files/manifest.mjs in step with templates/shared.
// A repo's copy is then brought over with `gel fix shared-files` (the guard says when it must be).
import { readFileSync, writeFileSync } from "node:fs";
import { manifest } from "../lib/shared-files.mjs";

const file = new URL("../house/flisk/shared-files/manifest.mjs", import.meta.url);
const want = manifest();
if (process.argv.includes("--write")) { writeFileSync(file, want); console.log("manifest.mjs written"); }
else if (readFileSync(file, "utf8") !== want) { console.error("house/flisk/shared-files/manifest.mjs is out of date: run node scripts/sync-shared-files.mjs --write"); process.exit(1); }
else console.log("manifest.mjs is current");
