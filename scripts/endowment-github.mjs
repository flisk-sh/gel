#!/usr/bin/env node
// GEL's own endowment measure (docs/gel.json "endowment.measure"): counts from GitHub how many outside repos use GEL,
// how many got their own docs/gel.json and how many kept it (lib/endowment-github.mjs). It writes the result file and,
// next to it, the record of first-seen dates. `gel endowment --measure` runs it; .github/workflows/endowment-measure.yml
// runs that every week.
//   node scripts/endowment-github.mjs [--root .]                    measure; needs GITHUB_TOKEN (or GH_TOKEN)
//   node scripts/endowment-github.mjs --publish-record [--root .]   push the record to the endowment branch
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { loadConfig } from "../lib/config.mjs";
import { limits } from "../guards/endowment/index.mjs";
import { measureGel, parseRecord, publishRecord, readRecord, recordPath } from "../lib/endowment-github.mjs";

const args = process.argv.slice(2);
const i = args.indexOf("--root");
const root = resolve(i >= 0 && args[i + 1] ? args[i + 1] : ".");
const lim = limits(loadConfig(root));
const path = recordPath(lim.resultFile);
const write = (file, doc) => {
  const full = resolve(root, file);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, JSON.stringify(doc, null, 1) + "\n");
};

try {
  if (args.includes("--publish-record")) {
    // no file means the measure failed before it counted anything: there is nothing to keep
    if (!existsSync(resolve(root, path))) console.log("endowment: no record to publish");
    else {
      const text = readFileSync(resolve(root, path), "utf8");
      parseRecord(text);
      console.log(`endowment: record published ${publishRecord(root, path, text).commit.slice(0, 12)}`);
    }
  } else {
    const now = Date.now();
    const { entry, record } = await measureGel({ token: process.env.GITHUB_TOKEN || process.env.GH_TOKEN, record: parseRecord(readRecord(root, path)), now, keptAfterDays: lim.keptAfterDays });
    write(path, record);
    write(lim.resultFile, { measuredAt: new Date(now).toISOString(), entries: [entry] });
    console.log(`endowment: ${entry.endowed} of ${entry.visitors} outside repos have their own docs/gel.json, ${entry.kept} of ${entry.owned_aged} older than ${lim.keptAfterDays} days kept it`);
  }
} catch (err) {
  console.error(`endowment: ${err.message}`);
  process.exit(1);
}
