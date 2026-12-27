// The menu producer: a row of the side menu with one right answer is repaired and brings its test; anything else stays a finding.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import producer, { FIRST } from "../lib/batch/menu.mjs";
import { planMenu } from "../lib/fix-menu-rows.mjs";
import { run } from "../house/flisk/menu-rows/index.mjs";
import { HOUSES } from "../lib/houses.mjs";

const menu = HOUSES.flisk.settings.site_menu;
const CONFIG = `export default definePortal({
  name: 'Flisk Trends',
  slug: 'trends',
  menu: [{ title: 'Work', items: [
    { label: 'Home', to: '/', icon: HomeIcon, picture: 'stack' },
    { label: 'Deploy', to: '/', icon: ShipIcon },
    { label: 'Orders', to: '/', icon: BoxIcon },
  ] }],
  screens: [{ path: '/' }],
  links: [
    { label: 'Help', href: 'https://learn.flisk.si/', icon: BookIcon },
  ],
});
`;
const site = (over = {}) => ({ "kit/KIT": "1\n", "portal.config.tsx": CONFIG, "test/a.test.ts": "import { test } from 'node:test';\n", ...over });
const plan = (files) => planMenu((p) => files[p] ?? null, Object.keys(files), menu);
const after = (files, out) => ({ ...files, ...Object.fromEntries(out.files.map((f) => [f.path, f.content])) });

test("every fault with one right answer is repaired, and the check has only the choice left", () => {
  const files = site(), out = plan(files), now = after(files, out);
  assert.match(now["portal.config.tsx"], /slug: 'trends',\n {2}picture: 'trends',\n/);
  assert.match(now["portal.config.tsx"], /label: 'Home', to: '\/', icon: HomeIcon, picture: 'websites'/);
  assert.match(now["portal.config.tsx"], /label: 'Deploy', picture: 'ship', to: '\/'/);
  assert.match(now["portal.config.tsx"], /label: 'Learn', href: 'https:\/\/learn\.flisk\.si\/', icon: BookIcon \}, \{ label: 'Privacy', href: 'https:\/\/flisk\.si\/privacy\/', icon: BookIcon \}/);
  const left = run({ files: Object.keys(now), read: (p) => now[p], cfg: { site_menu: menu } }).findings;
  assert.equal(left.length, 1);
  assert.match(left[0].message, /"Orders" has no color picture/);
  assert.equal(out.left.length, 1);
  assert.match(plan(now).skip, /no row/);
});

test("the test it writes passes on the repaired site and fails when a row goes back", () => {
  const files = site({ "test/a.test.mjs": "import { test } from 'node:test';\n" });
  delete files["test/a.test.ts"];
  const now = after(files, plan(files)), dir = mkdtempSync(join(tmpdir(), "gel-menu-fix-"));
  const write = () => { for (const [p, t] of Object.entries(now)) { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), t); } };
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT; // a run inside a run reports to the outer one
  const passes = () => spawnSync(process.execPath, ["--test", join(dir, "test/menu-rows.test.mjs")], { env }).status === 0;
  try {
    write();
    assert.equal(passes(), true);
    now["portal.config.tsx"] = CONFIG;
    write();
    assert.equal(passes(), false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("a site that says why it is different, a site without a test and a file somebody else wrote are left alone", () => {
  assert.match(plan(site({ "portal.config.tsx": `// gel:menu-ok the owner wants line icons\n${CONFIG}` })).skip, /no row/);
  const bare = site();
  delete bare["test/a.test.ts"];
  assert.match(plan(bare).skip, /no test/);
  assert.match(plan(site({ "test/menu-rows.test.ts": "// mine\n" })).skip, /not GEL's/);
});

test("of two sites in one repository, the one without a test does not hold back the other", () => {
  const files = { "web/kit/KIT": "1", "web/portal.config.tsx": CONFIG, "web/test/a.test.ts": site()["test/a.test.ts"], "zoo/kit/KIT": "1", "zoo/portal.config.tsx": CONFIG };
  const out = plan(files);
  assert.deepEqual(out.files.map((f) => f.path), ["web/portal.config.tsx", "web/test/menu-rows.test.ts"]);
  assert.ok(out.left.some((l) => /no test in zoo/.test(l)));
  assert.ok(out.notes.every((n) => n.startsWith("`web/")));
});

test("a second repair keeps the lines the test had, and replaces the one it changed", () => {
  const now = after(site(), plan(site()));
  now["portal.config.tsx"] = now["portal.config.tsx"].replace("picture: 'websites'", "picture: 'doc'");
  const out = after(now, plan(now))["test/menu-rows.test.ts"];
  assert.equal(out.match(/'Home'/g).length, 1);
  assert.match(out, /picture: 'websites'/);
  assert.match(out, /picture: 'trends'/);
});

test("only the first two sites are touched", () => {
  const files = site(), ctx = { read: (p) => files[p] ?? null, tree: () => ({ tree: Object.keys(files).map((path) => ({ path, type: "blob" })) }) };
  assert.equal(FIRST.length, 2);
  assert.match(producer.plan({ ...ctx, repo: "flisk-sh/platform" }).skip, /first two/);
  const out = producer.plan({ ...ctx, repo: FIRST[0] });
  assert.match(out.body, /a person has to choose/);
  assert.ok(out.files.some((f) => f.path === "test/menu-rows.test.ts"));
});
