// The principles producer of the batch branch: one block in AGENTS.md, and never a word of anyone else's text lost.
import { test } from "node:test";
import assert from "node:assert/strict";
import { planRepo } from "../lib/batch/plan.mjs";
import { waitsFor } from "../ledger/chats.mjs";
import principles, { BLOCK, DOCS, HOME, isCopied, withBlock } from "../lib/batch/principles.mjs";

const plan = (files, over = {}) => principles.plan({ repo: "flisk-sh/maps", fork: false, isPrivate: false, tree: () => ({ tree: [{ path: "AGENTS.md", mode: "100644" }] }), read: (p) => ({ ".github/workflows/gel.yml": "x", ...files })[p] ?? null, ...over });

test("a repo without AGENTS.md gets one, and a second run changes nothing", () => {
  const { files, notes } = plan({});
  assert.deepEqual(files, [{ path: "AGENTS.md", content: `# AGENTS.md\n\n${BLOCK}\n` }]);
  assert.match(notes[0], /new file/);
  assert.match(plan({ "AGENTS.md": files[0].content }).skip, /current/);
});

test("the text people wrote stays, before and after the block, and an old block is replaced", () => {
  const added = withBlock("# Maps\n\nRun `bun test`.\n");
  assert.ok(added.startsWith("# Maps\n\nRun `bun test`.\n\n<!-- gel:principles:start -->"));
  const old = `${added.replace("## Flisk principles", "## Old title")}\n## After\n\nKeep $& and $1.\n`;
  const next = withBlock(old);
  assert.equal(next, `${added}\n## After\n\nKeep $& and $1.\n`);
  assert.equal(withBlock(next), null);
});

// flisk-cli fails its CI on a path in AGENTS.md that is not in the repository, and this block goes into every repository.
test("the block names no file as if it were in the repository that gets it", () => {
  assert.deepEqual([...BLOCK.matchAll(/`([^`]+)`/g)].map((m) => m[1]).filter((s) => /\.\w+$/.test(s)), []);
  for (const [, to] of BLOCK.matchAll(/\]\(([^)]+)\)/g)) assert.match(to, /^https:/);
});

// the line that the block teaches is the line that the ledger reads (docs/adr/0060)
test("the ledger reads the line that the block shows", () => {
  const shown = BLOCK.match(/`(Waits for: [^`]+)`/)[1];
  assert.equal(waitsFor(shown).what, "the owner, to say if it goes live");
  assert.deepEqual(waitsFor(BLOCK), {}, "a file that quotes the block does not wait for anything");
});

test("a marker without the other is an error, so nothing is cut", () => {
  assert.throws(() => withBlock("a\n<!-- gel:principles:start -->\nb\n"), /without the other/);
  assert.throws(() => withBlock("a\n<!-- gel:principles:end -->\nb\n"), /without the other/);
});

test("repos people copy, private repos, forks, archived ones and repos without GEL are left alone", () => {
  for (const n of ["flisk-template-vue", "portal-template", "flisk-cli-starter", "flisk-example", "flisk-restaurant-example", "demos", "flisk-labs"]) assert.ok(isCopied(n), n);
  for (const n of ["maps", "flisk-cli", "platform", "templater"]) assert.ok(!isCopied(n), n);
  assert.match(plan({}, { repo: "flisk-sh/flisk-example" }).skip, /copy/);
  assert.match(plan({}, { isPrivate: true }).skip, /private/);
  assert.match(plan({}, { fork: true }).skip, /fork/);
  assert.match(plan({ ".github/workflows/gel.yml": null }).skip, /GEL/);
  assert.equal(plan({ "AGENTS.md": "# Rules\n" }).files.length, 1);
  assert.match(plan({ "docs/gel.json": '{"status":"archived"}' }).skip, /archived/);
  assert.match(plan({ "AGENTS.md": "# Rules\n" }, { tree: () => ({ tree: [{ path: "AGENTS.md", mode: "120000" }] }) }).skip, /link/);
});

test("it stays out of the run while a document it links is missing", () => {
  const asked = [];
  principles.setup({ api: (p) => asked.push(p) });
  assert.deepEqual(asked, DOCS.map((d) => `repos/${HOME}/contents/${d}`));
  assert.throws(() => principles.setup({ api: () => { throw new Error("404"); } }), /404/);
});

test("it lands through the batch like the others", async () => {
  const { planned } = await planRepo([principles], { repo: "flisk-sh/maps", read: (p) => (p.endsWith("gel.yml") ? "x" : null) });
  assert.equal(planned[0].label, "principles");
});

test("the block asks for one main way in for a program", () => {
  assert.match(BLOCK, /one main way in/);
});
