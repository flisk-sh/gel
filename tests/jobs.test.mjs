// Nothing GEL runs may be missing from the status page (docs/adr/0039).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { CHANGES, WORKFLOWS, onBranch } from "../lib/jobs.mjs";
import { PRODUCERS } from "../lib/batch/index.mjs";
import { FIXERS } from "../lib/fixers.mjs";
import { ORG_JOBS } from "../lib/merge-green.mjs";

const root = new URL("../", import.meta.url);
const names = (route) => CHANGES.filter((c) => c.route === route).map((c) => c.name);

test("every workflow is in the register, and the register names no other", () => {
  const files = readdirSync(new URL(".github/workflows/", root)).filter((f) => /\.ya?ml$/.test(f)).sort();
  assert.deepEqual(Object.keys(WORKFLOWS).sort(), files);
});

test("every batch producer and every fixer is a change with a route", () => {
  assert.deepEqual(names("batch"), PRODUCERS.map((p) => p.name));
  for (const f of Object.keys(FIXERS)) assert.ok(CHANGES.some((c) => c.name === f), f);
  assert.equal(new Set(CHANGES.map((c) => c.name)).size, CHANGES.length, "a name is there twice");
  for (const c of CHANGES) assert.ok(WORKFLOWS[c.workflow] && (!c.fallback || WORKFLOWS[c.fallback]), c.name);
});

test("every fixer has a job in the loop, is a producer, or names the producer that delivers it", () => {
  const loop = readFileSync(new URL(".github/workflows/autofix.yml", root), "utf8");
  const matrix = /^ +fixer: \[(.+)\]$/m.exec(loop)[1].split(", ");
  const inLoop = (name) => matrix.includes(name) || new RegExp(`--fixer ${name}(?= |$)`, "m").test(loop) || new RegExp(`^  ${name}:$`, "m").test(loop);
  for (const c of CHANGES.filter((x) => x.fixer)) {
    if (c.deliveredBy) assert.ok(PRODUCERS.some((p) => p.name === c.deliveredBy) && !inLoop(c.name), `${c.name}: ${c.deliveredBy}`);
    else assert.ok(inLoop(c.name), `${c.name} has findings nothing clears: no job in autofix.yml runs it`);
  }
});

test("every org branch the merge job knows, and every branch a script opens, belongs to a change", () => {
  const known = (b) => b === "gel/batch" || CHANGES.some((c) => onBranch(c.branch, b));
  for (const b of ORG_JOBS) assert.ok(known(b), b);
  // rollout.mjs is started by hand to add new guards
  for (const f of readdirSync(new URL("scripts/", root)).filter((n) => n !== "rollout.mjs")) {
    const branch = /^(?:export )?const BRANCH = "(gel\/[\w-]+)"/m.exec(readFileSync(new URL(`scripts/${f}`, root), "utf8"))?.[1];
    if (branch) assert.ok(known(branch), `${f}: ${branch}`);
  }
});

test("ADR 0039 names every change it decided on", () => {
  const adr = new URL("docs/adr/0039-what-goes-in-the-batch-and-one-page-that-shows-every-job.md", root);
  assert.ok(existsSync(adr));
  const text = readFileSync(adr, "utf8");
  for (const c of CHANGES.filter((x) => !x.fixer)) assert.ok(text.includes(`\`${c.name.split(",")[0]}\``), `${c.name} has no line in the ADR: say whether it goes in the batch`);
});
