// Every fixer's findings are cleared by something, and the status page knows by what (docs/adr/0046).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CHANGES } from "../lib/jobs.mjs";
import { PRODUCERS } from "../lib/batch/index.mjs";
import { changeRows, markdown } from "../lib/status.mjs";

test("every fixer has a job in the loop, is a producer, or names the producer that delivers it", () => {
  const loop = readFileSync(new URL("../.github/workflows/autofix.yml", import.meta.url), "utf8");
  const matrix = /^ +fixer: \[(.+)\]$/m.exec(loop)[1].split(", ");
  const inLoop = (name) => matrix.includes(name) || new RegExp(`--fixer ${name}(?= |$)`, "m").test(loop) || new RegExp(`^  ${name}:$`, "m").test(loop);
  for (const c of CHANGES.filter((x) => x.fixer)) {
    if (c.deliveredBy) assert.ok(PRODUCERS.some((p) => p.name === c.deliveredBy) && !inLoop(c.name), `${c.name}: ${c.deliveredBy}`);
    else assert.ok(inLoop(c.name), `${c.name} has findings nothing clears: no job in autofix.yml runs it`);
  }
});

test("shared-files waits for the pin, and is red when the pin merges nothing", () => {
  const at = "2026-12-24T17:00:00Z", when = "2026-12-24T14:00:00Z";
  const changes = CHANGES.filter((c) => ["pin", "shared-files"].includes(c.name));
  const batch = (state, headline = "chore(gel): bump pin to a0afca3") => ({ repo: "site", private: false, number: 1, url: "https://github.com/flisk-sh/site/pull/1", head: "gel/batch", state, createdAt: when, mergedAt: state === "MERGED" ? when : null, conflict: false, headlines: [headline] });
  const rows = (prs, left = 4) => changeRows({ changes, prs, findings: { "shared-files": left }, workflows: { "batch.yml": { state: "works" } }, at });
  const state = (...a) => rows(...a).find((r) => r.name === "shared-files").state;
  assert.equal(state([batch("MERGED")]), "waits for the batch");
  assert.equal(state([batch("MERGED")], 0), "nothing to do");
  assert.equal(state([]), "delivers nothing");
  assert.equal(state([batch("CLOSED")]), "delivers nothing");
  assert.equal(state([batch("MERGED", "chore: icons")]), "delivers nothing");
  const md = markdown({ at, days: 7, batch: { prs: 1, single: 1 }, changes: rows([batch("MERGED")]), jobs: [] });
  assert.match(md, /\| `shared-files` \| 🟢 waits for the batch \| GEL \| 4 \|/);
  assert.match(md, /\*\*0 things need a fix/);
});
