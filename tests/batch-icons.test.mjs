// The icons producer of the batch branch: files built in flisk-sh/flisk-emoji, delivered by blob id.
import { test } from "node:test";
import assert from "node:assert/strict";
import icons, { SOURCE, staleIcons } from "../lib/batch/icons.mjs";
import { planRepo } from "../lib/batch/plan.mjs";

const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0xff, 0xfe, 0x00, 0x80]);
const deliver = { ship: { "public/icon.svg": { from: "apps/ship.svg", sha: "s1" }, "public/touch.png": { from: "out/ship.touch.png", sha: "p1" } } };
const calls = [];
const api = (tree) => (path) => {
  calls.push(path);
  if (path === `repos/${SOURCE}/contents/out/deliver.json`) return { content: Buffer.from(JSON.stringify(deliver)).toString("base64") };
  if (path.includes("/git/trees/")) return tree;
  if (path.endsWith("/git/blobs/s1")) return { content: Buffer.from("<svg/>").toString("base64") };
  if (path.endsWith("/git/blobs/p1")) return { content: `${png.toString("base64").slice(0, 6)}\n${png.toString("base64").slice(6)}\n` };
  throw new Error(path);
};
const plan = (repo, tree) => { const a = api(tree); return icons.plan({ repo, base: "main", api: a, state: icons.setup({ api: a }) }); };

test("a file is stale when it is missing or its blob id differs", () => {
  assert.deepEqual(staleIcons(deliver.ship, new Map([["public/icon.svg", "s1"]])), [{ path: "public/touch.png", from: "out/ship.touch.png", sha: "p1" }]);
  assert.deepEqual(staleIcons(deliver.ship, new Map([["public/icon.svg", "s1"], ["public/touch.png", "p1"]])), []);
});

test("a repo that is not a consumer, or is current, gets nothing", () => {
  assert.match(plan("flisk-sh/grow", {}).skip, /not in flisk-emoji/);
  assert.match(plan("flisk-sh/ship", { tree: [{ path: "public/icon.svg", sha: "s1" }, { path: "public/touch.png", sha: "p1" }] }).skip, /current/);
});

test("an image keeps its bytes, and a list GitHub cut short is an error", () => {
  const out = plan("flisk-sh/ship", { tree: [{ path: "public/icon.svg", sha: "old" }] });
  assert.equal(out.files.length, 2);
  assert.equal(out.files[0].content, "<svg/>");
  assert.deepEqual(Buffer.from(out.files[1].base64, "base64"), png);
  assert.match(out.body, /`public\/touch\.png` from `out\/ship\.touch\.png`/);
  assert.throws(() => plan("flisk-sh/ship", { truncated: true, tree: [] }), /too long/);
});

test("an image that is already the same on the branch below is not planned twice", async () => {
  const a = api({ tree: [] });
  const states = new Map([["icons", icons.setup({ api: a })]]);
  const { planned } = await planRepo([icons], { repo: "flisk-sh/ship", base: "main", api: a, states, read: (p) => (p === "public/touch.png" ? png.toString("utf8") : null) });
  assert.deepEqual(planned[0].files.map((f) => f.path), ["public/icon.svg"]);
});
