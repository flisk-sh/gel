export const name = "worker-date";

// worker-date (ADR 0085): a Worker behaves as the Workers runtime did on its compatibility_date, so repositories with different
// dates run the same code differently. This guard lists a wrangler config whose date is older than the floor that
// "worker_date_floor" sets (a house sets it for its repositories). Newer passes. With no floor there is nothing to compare with.
// Offline, reads the config only.

import { plainJson } from "../wrangler-observability/index.mjs";

const WRANGLER_FILE = /(?:^|\/)wrangler\.(?:toml|jsonc?)$/;
const SKIP_DIR = /(?:^|\/)(?:tests?|__tests__|fixtures|testdata)\//;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SET = /\bcompatibility_date["']?\s*[=:]\s*["'](\d{4}-\d{2}-\d{2})["']/g;

export function hitsFor(file, text, floor) {
  if (!DATE.test(floor ?? "")) return [];
  // comments go first: a date in a comment is not set
  // a "#" inside a string stays; the comment alternative starts at any other one
  const code = file.endsWith(".toml") ? text.replace(/("[^"\n]*"|'[^'\n]*')|#.*/g, (_, string) => string ?? "") : plainJson(text);
  return code.split("\n").flatMap((line, i) => [...line.matchAll(SET)].filter((m) => m[1] < floor)
    .map((m) => ({ file, line: i + 1, message: `compatibility_date ${m[1]} is older than ${floor}: move it up, then test the Worker` })));
}

export function run({ files = [], cfg = {}, read }) {
  const findings = [];
  for (const f of files) {
    if (!WRANGLER_FILE.test(f) || SKIP_DIR.test(f)) continue;
    const text = read?.(f);
    if (text != null) findings.push(...hitsFor(f, text, cfg.worker_date_floor));
  }
  return { pass: findings.length === 0, findings };
}
