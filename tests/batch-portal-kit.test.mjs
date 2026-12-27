// The portal-kit producer: kit/ of flisk-sh/portal-template reaches every portal, and nothing else in a portal moves.
import { test } from "node:test";
import assert from "node:assert/strict";
import producer, { SOURCE, kitChanges, portalsIn } from "../lib/batch/portal-kit.mjs";
import { comparedPaths, finalFiles, planRepo, sameFiles } from "../lib/batch/plan.mjs";

const SHARED = "// gel:shared flisk-session/flisk-session.js 1234\n";
const KIT = { "kit/KIT": "new\n", "kit/Portal.tsx": "portal 2", "kit/show.css": "a{}", "kit/server/flisk-session.js": `${SHARED}template` };
const blob = (path, text) => ({ path, type: "blob", sha: `sha:${text}` });
const listing = (files) => ({ tree: [...Object.entries(files).map(([p, t]) => blob(p, t)), { path: "kit", type: "tree", sha: "t" }] });
const b64 = (s) => Buffer.from(s).toString("base64");
const asked = [];
const api = (kit = KIT) => (path) => {
  asked.push(path);
  if (path === `repos/${SOURCE}/commits/HEAD`) return { sha: "c0ffee1234" };
  if (path === `repos/${SOURCE}/git/trees/c0ffee1234?recursive=1`) return listing({ ...kit, "src/main.tsx": "example" });
  if (path.startsWith(`repos/${SOURCE}/git/blobs/sha:`)) return { content: `${b64(path.split("sha:")[1])}\n` };
  throw new Error(path);
};
const SCRIPT = `const SOURCE = 'https://github.com/${SOURCE}.git';`;
const portal = (root = "", over = {}) => Object.fromEntries(Object.entries({ "scripts/kit.ts": SCRIPT, "kit/KIT": "old\n", "kit/Portal.tsx": "portal 1", "kit/Old.tsx": "old", "kit/server/flisk-session.js": `${SHARED}newer`, "src/main.tsx": "mine", ...over }).map(([p, t]) => [root + p, t]));
const plan = (repo, files, tree = listing(files)) => { const a = api(); return producer.plan({ repo, api: a, state: producer.setup({ api: a }), read: (p) => files[p] ?? null, tree: () => tree }); };

test("a portal gets the changed and new files, loses the ones the template dropped, and keeps the rest", () => {
  const out = plan("flisk-sh/business", portal());
  assert.deepEqual(out.files.map((f) => [f.path, f.content]), [["kit/KIT", "new\n"], ["kit/Portal.tsx", "portal 2"], ["kit/show.css", "a{}"], ["kit/Old.tsx", null]]);
  assert.equal(out.files[1].base64, b64("portal 2"));
  assert.match(out.body, /3 files written, 1 removed/);
  assert.match(out.body, /c0ffee1/);
});

test("a portal in a folder of its own is found, also next to another one", () => {
  const out = plan("flisk-sh/ship", { ...portal("web/"), ...portal("admin/", { "kit/Portal.tsx": "portal 2" }) });
  assert.ok(out.files.every((f) => /^(web|admin)\/kit\//.test(f.path)));
  assert.deepEqual(out.files.filter((f) => f.path.endsWith("Portal.tsx")).map((f) => f.path), ["web/kit/Portal.tsx"]);
});

test("a file GEL renews is brought when it is missing, and neither replaced nor removed when it is there", () => {
  const files = portal();
  delete files["kit/server/flisk-session.js"];
  assert.ok(plan("flisk-sh/business", files).files.some((f) => f.path === "kit/server/flisk-session.js"));
  const own = plan("flisk-sh/business", portal("", { "kit/server/own.js": `${SHARED}x` })).files.map((f) => f.path);
  assert.ok(!own.some((p) => p.startsWith("kit/server/")));
});

test("the template, a repo without a kit, a kit of something else and a current one get nothing", () => {
  assert.match(plan(SOURCE, portal()).skip, /source/);
  assert.match(plan("flisk-sh/grow", { "src/a.js": "" }).skip, /no portal/);
  assert.match(plan("flisk-sh/grow", portal("", { "scripts/kit.ts": "another tool" })).skip, /no portal/);
  assert.deepEqual(portalsIn(["node_modules/x/kit/KIT", "toolkit/KIT"], () => SCRIPT), []);
  const current = { "scripts/kit.ts": SCRIPT, ...KIT, "kit/server/flisk-session.js": `${SHARED}newer` };
  assert.match(plan("flisk-sh/ads", current).skip, /current/);
});

test("a template without its kit stops the producer, and a file list GitHub cut short is an error", () => {
  assert.throws(() => producer.setup({ api: api({ "kit/KIT": "x" }) }), /has no kit/);
  assert.throws(() => plan("flisk-sh/business", portal(), { truncated: true, tree: [] }), /too long/);
});

test("each file of the template is read once for all portals", () => {
  asked.length = 0;
  const a = api(), state = producer.setup({ api: a });
  for (const repo of ["flisk-sh/business", "flisk-sh/platform"]) producer.plan({ repo, api: a, state, read: (p) => portal()[p] ?? null, tree: () => listing(portal()) });
  const read = asked.filter((p) => p.includes("/git/blobs/"));
  assert.equal(new Set(read).size, read.length);
});

test("the batch writes the deletion too", async () => {
  const a = api(), files = portal();
  const { planned, failed } = await planRepo([producer], { repo: "flisk-sh/business", api: a, states: new Map([["portal-kit", producer.setup({ api: a })]]), read: (p) => files[p] ?? null, tree: () => listing(files) });
  assert.deepEqual(failed, []);
  assert.equal(planned[0].files.find((f) => f.path === "kit/Old.tsx").content, null);
  assert.deepEqual(kitChanges(new Map([["kit/a", "1"]]), new Map([["kit/a", "1"], ["src/b", "2"]]), ""), { write: [], remove: [] });
});

test("a kit file that was renamed does not make each run push the same branch again", () => {
  const out = plan("flisk-sh/business", portal());
  const final = finalFiles([{ files: out.files }]);
  const onBranch = comparedPaths([{ filename: "kit/KIT", status: "modified" }, { filename: "kit/Portal.tsx", status: "modified" }, { filename: "kit/show.css", previous_filename: "kit/Old.tsx", status: "renamed" }]);
  assert.equal(sameFiles(final, onBranch, (p) => final.get(p) ?? null), true);
});
