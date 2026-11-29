// grasp: a newcomer can read a text once and repeat its core back.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { check, core, score, firstParagraph, run } from "../guards/grasp/index.mjs";

const judge = (files, cfg = {}) => run({ cfg, files: Object.keys(files), read: (f) => files[f] ?? null });
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("the guard file has no node import, so it can run in a browser", () => {
  assert.doesNotMatch(read("guards/grasp/index.mjs"), /^\s*import\b/m);
});
test("core is the first sentence", () => {
  assert.equal(core("Run a pod. It costs little. More."), "Run a pod.");
  assert.equal(core("No full stop here"), "No full stop here");
});
test("a short plain description passes and scores 100", () => {
  assert.deepEqual(check("Stop a pod. The provider bills while it runs."), []);
  assert.equal(score("Stop a pod. The provider bills while it runs."), 100);
});
test("banned words block, whole words only", () => {
  assert.match(check("A seamless way to run pods.")[0], /banned word: seamless/);
  assert.match(check("Seamlessly robust pods.")[0], /seamlessly/);
  assert.deepEqual(check("A robustness test."), []);
});
test("a long first sentence, a long description and an empty text block; a long doc paragraph does not", () => {
  assert.match(check(`${Array(30).fill("word").join(" ")}.`).join(), /core too long/);
  const long = "Short core. " + "More detail here. ".repeat(20);
  assert.match(check(long).join(), /too long: \d+ characters, limit 240/);
  assert.deepEqual(check(long, { kind: "doc" }), []);
  assert.match(check("")[0], /empty/);
  assert.match(check("x ".repeat(150), { kind: "ui", checkCore: false })[0], /limit 280/);
});
test("firstParagraph skips the title, badges, tables and front matter", () => {
  assert.equal(firstParagraph("---\na: b\n---\n# T\n\n![b](x)\n\nReal text.\n\nSecond."), "Real text.");
});
test("defaults: package.json description and README first paragraph", () => {
  const r = judge({ "package.json": JSON.stringify({ description: "A robust pod runner." }), "README.md": "# X\n\nRun pods.\n" });
  assert.equal(r.pass, false);
  assert.equal(r.findings[0].file, "package.json");
  assert.equal(r.info.checked, 2);
  assert.match(r.note, /reported only/);
});
test("the score never fails a text that passes the hard rules", () => {
  const r = judge({ "package.json": JSON.stringify({ description: Array(22).fill("word").join(" ") + "." }) });
  assert.equal(r.pass, true);
  assert.ok(r.info.score < 100);
});
test("sources are configurable: docs glob, json paths, switches", () => {
  const files = { "package.json": JSON.stringify({ description: "seamless" }), "docs/a.md": "# A\n\nA powerful tool.\n", "docs/b.txt": "x", "s.json": JSON.stringify({ en: { ok: "Save", bad: "Revolutionary save" }, fr: { x: "Enregistrer" } }) };
  const cfg = { grasp: { package_json: false, readme: false, docs: ["docs/*.md"], json: [{ file: "s.json", path: "en.*", kind: "ui" }] } };
  const r = judge(files, cfg);
  assert.deepEqual(r.findings.map((f) => f.message.split(": ").slice(1, 2)[0]).sort(), ["docs/a.md first paragraph", "s.json.en.bad"]);
  assert.equal(r.info.checked, 3);
});
test("limits and extra banned words come from the config", () => {
  assert.equal(judge({ "package.json": JSON.stringify({ description: "One two three four." }) }, { grasp: { core_words: 3 } }).pass, false);
  assert.equal(judge({ "package.json": JSON.stringify({ description: "We synergize." }) }, { grasp: { banned_extra: ["synergize"] } }).pass, false);
});
test("a repo with no sources passes", () => assert.equal(judge({ "a.js": "1" }).pass, true));
test("the guard is registered as whole-tree, in the template, docs and README", () => {
  assert.match(read("lib/guards.mjs"), /"grasp"\]\);/);
  assert.match(read("lib/guards.mjs"), /"grasp"\];/);
  assert.match(read("templates/gel.json"), /"grasp": "report"/);
  assert.match(read("docs/guards.md"), /`grasp`/);
  assert.match(read("README.md"), /`grasp`/);
});
