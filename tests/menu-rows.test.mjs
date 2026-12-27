import { test } from "node:test";
import assert from "node:assert/strict";
import { fields, mask, menuFaults, menuFiles, menuRoots, readRows, run, unread } from "../house/flisk/menu-rows/index.mjs";
import { HOUSES } from "../lib/houses.mjs";

const cfg = { site_menu: HOUSES.flisk.settings.site_menu };
const judge = (files, c = cfg) => run({ files: Object.keys(files), read: (f) => files[f] ?? null, cfg: c }).findings;
const config = (menu, more = "") => `export default definePortal({name: 'Shop', slug: 'shop', picture: 'ship', menu: [${menu}], screens: [{path: '/'}, {path: '/p/:id'}, {path: '/p/:id/deploy'}, {path: '/deploy'}]${more}});\n`;

test("every picture in the word list is one flisk.si has", () => {
  const { words, pictures } = cfg.site_menu;
  assert.deepEqual(Object.values(words).filter((p) => !pictures.includes(p)), []);
});

test("brackets, quotes and commas inside strings and comments are not code", () => {
  const text = "a = {label: 'x}, {', // don't }\n to: \"it's\", /* { */ picture: `b`}";
  const code = mask(text);
  assert.equal(code.length, text.length);
  const f = fields(text, code, 4);
  assert.deepEqual([f.label.value, f.to.value, f.picture.text], ["x}, {", "it's", "`b`"]);
});

test("an apostrophe in the words of a page does not hide the rows after it", () => {
  assert.equal(readRows("const p = <p>It isn't here</p>;\nconst rows = [{label: 'Home', to: '/', icon: X}];").rows.length, 1);
});

test("search results, buttons and the row that makes something are not rows of the menu", () => {
  const text = "const a = {create: {label: 'New', to: '/new'}, find: [{id: 'x', label: 'A', group: 'G', to: '/a', icon: I}, found('Plans')({label: p.name, to: '/p', icon: I})], do: [{label: 'Out', onClick: go, icon: I}]};";
  assert.deepEqual(readRows(text).rows, []);
});

test("a row inside another row may have a line icon only", () => {
  const files = { "kit/KIT": "1", "portal.config.tsx": config("{title: 'Work', items: [{label: 'Home', to: '/', picture: 'websites', icon: A, items: [{label: 'Deploy', to: '/deploy', icon: B}]}]}") };
  assert.deepEqual(judge(files), []);
});

test("a name only the running site knows is counted as not read, and not called wrong for its name", () => {
  const files = { "kit/KIT": "1", "portal.config.tsx": config("{items: [{label: t('home'), to: '/', picture: 'stack', icon: A}]}") };
  assert.deepEqual(judge(files), []);
  assert.equal(unread(menuFiles(Object.keys(files), (f) => files[f], "")), 1);
});

test("the parts of a project need a screen each, with and without a project", () => {
  const things = (parts) => `export const live = defineThings({base: '/p', screens: [${parts}]});`;
  const files = (parts) => ({ "web/kit/KIT": "1", "web/portal.config.tsx": config(""), "web/src/live.ts": things(parts) });
  const row = (part, name) => `{part: '${part}', label: '${name}', picture: 'ship', icon: A}`;
  assert.deepEqual(judge(files(`${row("", "Overview")}, ${row("deploy", "Deploy")}`)), []);
  const out = judge(files(row("logs", "Logs")));
  assert.equal(out.length, 2);
  assert.match(out[0].message, /\/p\/:id\/logs, and no screen/);
  assert.equal(out[0].file, "web/src/live.ts");
});

test("a menu nobody can read at a glance is reported: too many rows, too long a name", () => {
  const rows = Array.from({ length: 9 }, (_, i) => `{label: 'Row ${i}', to: '/', picture: 'ship', icon: A}`).join(", ");
  const long = "{label: 'Everything that you ever made', to: '/', picture: 'ship', icon: A}";
  const kinds = (menu) => menuFaults([{ file: "portal.config.tsx", text: config(menu) }], cfg.site_menu).map((f) => f.kind);
  assert.deepEqual(kinds(`{items: [${rows}]}`), ["many-rows"]);
  assert.deepEqual(kinds(`{items: [${long}]}`), ["long-name"]);
});

test("a picture flisk.si does not have, and a link to Learn under another name", () => {
  const out = judge({ "kit/KIT": "1", "portal.config.tsx": config("{items: [{label: 'Ads', to: '/', picture: 'ads', icon: A}]}", ", links: [{label: 'Help', href: 'https://learn.flisk.si/'}, {label: 'Privacy', href: 'https://flisk.si/privacy/'}, {label: 'Terms', href: 'https://flisk.si/terms/'}]") });
  assert.equal(out.length, 2);
  assert.match(out[0].message, /no picture "ads"/);
  assert.match(out[1].message, /"Help" here and "Learn"/);
});

test("the kit itself, tests and installed packages are not read, and two sites in one repository are judged apart", () => {
  const bad = config("{items: [{label: 'Home', to: '/', icon: A}]}");
  assert.deepEqual(judge({ "kit/KIT": "1", "portal.config.tsx": config(""), "kit/portal.config.tsx": bad, "test/portal.config.tsx": bad, "node_modules/x/kit/KIT": "1", "node_modules/x/portal.config.tsx": bad }), []);
  assert.deepEqual(menuRoots(["web/kit/KIT", "admin/kit/KIT", "toolkit/KIT", "node_modules/x/kit/KIT"]), ["web/", "admin/"]);
  assert.deepEqual(judge({ "web/kit/KIT": "1", "web/portal.config.tsx": bad, "admin/kit/KIT": "1", "admin/portal.config.tsx": config("") }).map((f) => f.file), ["web/portal.config.tsx"]);
});

test("the order of the fields and a regular expression before them hide nothing", () => {
  assert.equal(readRows("const m = /^https?:\\/\\/['\"(]/; const rows = [{icon: A, to: '/', label: 'Home'}];").rows.length, 1);
  const files = { "kit/KIT": "1", "portal.config.tsx": config("", ", links: [{href: 'https://flisk.si/privacy/', label: 'Privacy'}, {href: 'https://flisk.si/terms/', label: 'Terms'}]") };
  assert.deepEqual(judge(files), []);
});

test("links that come from elsewhere are not called missing", () => {
  assert.deepEqual(judge({ "kit/KIT": "1", "portal.config.tsx": config("", ", links: [...LEGAL, {label: 'GitHub', href: 'https://github.com/x/y'}]") }), []);
  assert.deepEqual(judge({ "kit/KIT": "1", "portal.config.tsx": config("", ", links: [{label: 'Privacy', href: PRIVACY}]") }), []);
});

test("a link in a constant of the same file is read", () => {
  const out = judge({ "kit/KIT": "1", "portal.config.tsx": `const SOURCE = 'https://github.com/x/y';\n${config("", ", links: [{label: 'GitHub', href: SOURCE}]")}` });
  assert.match(out[0].message, /no link to Privacy .* and Terms/);
});

test("a site at the root does not answer for one in a folder", () => {
  const bad = config("{items: [{label: 'Home', to: '/', icon: A}]}");
  assert.deepEqual(judge({ "kit/KIT": "1", "portal.config.tsx": config(""), "apps/a/kit/KIT": "1", "apps/a/portal.config.tsx": bad }).map((f) => f.file), ["apps/a/portal.config.tsx"]);
});

test("rows that were not read are said, never passed over in silence", () => {
  const files = { "kit/KIT": "1", "portal.config.tsx": config("{items: [{label: t('home'), to: '/', picture: 'stack', icon: A}]}") };
  assert.match(run({ files: Object.keys(files), read: (f) => files[f], cfg }).unread, /^1 menu row not read/);
});

test("the script menu: its rows are judged, public pages and other uses of the name are not", () => {
  const page = (rows) => ({ "public/index.html": `<p>It's</p><script>if (me) { window.fliskMenu = { rows: ${rows} }; }</script>` });
  assert.deepEqual(judge(page("[{ label: 'Keys', href: '/keys', picture: 'code' }]")), []);
  assert.match(judge(page("[{ label: 'Deploy', href: '/d', picture: 'stack' }]"))[0].message, /"stack" here and "ship"/);
  assert.deepEqual(judge({ "public/index.html": "<aside>About us</aside>", "src/x.js": "if (window.fliskMenu == null) go();" }), []);
});
