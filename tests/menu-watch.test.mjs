import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { answer, byRepo, judge, keepUnseen, orderFaults, readResult, runsOf, siteFaults, SITES, STATES } from "../lib/menu-watch.mjs";
import { fileAt, respond } from "../scripts/menu-watch.mjs";
import { press } from "../lib/menu-watch-page.mjs";

const row = (over = {}) => ({ text: "Home", name: "Home", path: "/", x: 8, w: 256, h: 36, textX: 48, pictureX: 8, picture: "ok", level: 1, ...over });
const menu = (rows, over = {}) => ({ menu: { w: 272, h: 800 }, path: "/", rows, ...over });
const keys = (shot, run = { shape: "wide" }, site) => judge(shot, run, site).map((f) => f.key);

test("a menu that is right has no fault, in every shape", () => {
  const good = menu([row({ current: true }), row({ text: "Deploy", name: "Deploy", path: "/deploy" })]);
  assert.deepEqual(keys(good), []);
  assert.deepEqual(keys(menu([row({ h: 44 })], { escapeCloses: true }), { shape: "phone" }), []);
});

test("no menu is a fault, except where there must be none", () => {
  assert.deepEqual(keys({ menu: null, rows: [] }), ["no-menu"]);
  assert.deepEqual(keys({ menu: null, rows: [] }, { shape: "wide", noMenu: true }), []);
  assert.deepEqual(keys(menu([row()]), { shape: "wide", noMenu: true }), ["public-menu"]);
});

test("each fault a person can see is named", () => {
  const two = [row({ current: true }), row({ text: "B", path: "/b", current: true })];
  assert.deepEqual(keys(menu(two)), ["two-lit"]);
  assert.deepEqual(keys(menu([row({ path: "/b", current: true })])), ["wrong-lit"]);
  assert.deepEqual(keys(menu([row({ picture: "broken" })])), ["picture"]);
  assert.deepEqual(keys(menu([row()], { missing: ["/assets/icons/gone.svg"] })), ["picture"]);
  assert.deepEqual(keys(menu([row({ text: "", name: "" })])), ["no-name"]);
  assert.deepEqual(keys(menu([row({ out: true })])), ["sticks-out"]);
  assert.deepEqual(keys(menu([row({ cut: true })])), ["cut"]);
  assert.deepEqual(keys(menu([row({ isButton: true, w: 20, h: 20 })])), ["small-button"]);
  assert.deepEqual(keys(menu([row({ h: 36 })], { escapeCloses: false }), { shape: "phone" }), ["touch", "escape"]);
  assert.deepEqual(keys(menu([row()], { page: { covered: ["Save"], wider: true } })), ["covers", "wider"]);
});

test("words that do not start in one line are found; a button with its words in the middle is not one of them", () => {
  const other = row({ text: "Add a site", textX: 40, picture: "drawing" });
  assert.match(judge(menu([row(), row({ text: "B" }), other]), { shape: "wide" })[0].text, /48 px, but 40 px at "Add a site"/);
  assert.deepEqual(keys(menu([row(), row({ text: "Search", textX: 94, pictureX: 76, picture: "drawing" })])), []);
  assert.deepEqual(keys(menu([row(), other]), { shape: "folded" }), []);
});

test("the script menu has to be called by the name of its site", () => {
  assert.deepEqual(keys(menu([row({ text: "API keys" })]), { shape: "wide" }, { name: "Fleet" }), ["site-name"]);
  assert.deepEqual(keys(menu([row({ text: "Flisk Fleet" })]), { shape: "wide" }, { name: "Fleet" }), []);
});

test("rows that change places between two states are found, a row that is only there in one is not", () => {
  const run = (state, names) => ({ state, shape: "wide", shot: menu(names.map((n) => row({ text: n, path: `/${n}` }))) });
  assert.deepEqual(orderFaults([run("empty", ["A", "B"]), run("one project", ["X", "A", "B"])]), []);
  assert.match(orderFaults([run("empty", ["A", "B"]), run("one project", ["B", "A"])])[0].text, /"B" is above "A" \(one project\), and below it \(empty\)/);
});

test("the same fault in several states is said once, with where it was", () => {
  const bad = { shot: menu([row({ picture: "broken" })]) };
  const out = siteFaults([{ ...bad, shape: "wide", state: "empty" }, { ...bad, shape: "folded", state: "empty" }]);
  assert.equal(out.length, 1);
  assert.match(out[0].text, /\(wide, empty and 1 more\)$/);
});

test("after a change only what got worse counts, row by row and state by state", () => {
  const run = (rows, state = "empty") => ({ state, shape: "wide", shot: menu(rows) });
  const a = row({ text: "A", picture: "broken" }), b = row({ text: "B", picture: "broken" }), good = row({ text: "B" });
  assert.deepEqual(siteFaults([run([a, good])], {}, [run([a, good])]), []);
  assert.deepEqual(siteFaults([run([row(), good])], {}, [run([a, good])]), []);
  assert.equal(siteFaults([run([a, b])], {}, [run([a, good])]).length, 1);
  assert.equal(siteFaults([run([a]), run([a], "x")], {}, [run([a]), run([row()], "x")])[0].text, 'a picture does not load: "A" (wide, x)');
});

test("a fault of every site of the kit is the template's, one of some sites is theirs", () => {
  const result = (repo, ...found) => ({ repo, checked: 5, faults: found.map((key) => ({ key, text: key })) });
  const out = byRepo([result("platform", "touch"), result("business", "touch", "cut"), result("trends", "touch"), result("host", "touch"), { repo: "ship", checked: 0, faults: [] }]);
  assert.deepEqual(Object.keys(out).sort(), ["flisk-sh/business", "flisk-sh/host", "flisk-sh/portal-template"]);
  assert.deepEqual(out["flisk-sh/portal-template"], ["Live sites made from kit/, all 3 of them, side menu: touch"]);
  assert.deepEqual(out["flisk-sh/business"], ["Live site https://business.flisk.si/ side menu: cut"]);
  const cabinets = byRepo([result("host", "touch", "site-name"), result("fleet", "touch"), result("flisk-inference", "touch")]);
  assert.deepEqual(Object.keys(cabinets).sort(), ["flisk-sh/flisk.si", "flisk-sh/host"]);
});

test("a site that could not be built keeps the faults it had, one that was seen does not", () => {
  const before = { "flisk-sh/host": ["old"], "flisk-sh/fleet": ["old"], "flisk-sh/portal-template": ["old"] };
  assert.deepEqual(keepUnseen({}, before, [{ repo: "fleet", checked: 3, faults: [] }]), { "flisk-sh/host": ["old"] });
});

test("a result from a job that ran a site's code is read with care", () => {
  const read = (over) => readResult(JSON.stringify({ repo: "platform", checked: 7, faults: [], ...over }));
  assert.throws(() => read({ repo: "../x" }), /does not have/);
  assert.throws(() => read({ faults: "x" }), /not a result/);
  const { faults } = read({ faults: [{ key: "touch", text: "a\n`run` <b>it</b> $(x)" + "y".repeat(900) }, { key: "new", text: "z" }] });
  assert.equal(faults.length, 1);
  assert.doesNotMatch(faults[0].text, /[\n`<>$]/);
  assert.ok(faults[0].text.length <= 300);
});

test("answers are made up, and a person who is not signed in gets none", () => {
  const kit = SITES.find((s) => s.kit), page = SITES.find((s) => s.page);
  assert.deepEqual(answer("/api/me", STATES["signed out"], kit), { status: 200, json: { login: null } });
  assert.equal(answer("/api/me", STATES["signed out"], page).status, 401);
  assert.equal(answer("/api/projects", STATES["signed out"], kit).status, 401);
  assert.equal(answer("/api/projects", STATES["twelve projects"], kit).json.projects.length, 12);
  assert.equal(STATES["twelve projects"].things[0].name.length, 52);
});

test("a request reaches only the build, the made-up answers and the files of flisk.si; anything else fails", () => {
  const dir = mkdtempSync(join(tmpdir(), "gel-menus-"));
  try {
    writeFileSync(join(dir, "a.js"), "1");
    const args = { site: { host: "a.flisk.si", kit: true, base: "/_x" }, built: { dir, page: "<p>app</p>" }, state: STATES.empty, assets: dir, bar: "bar" };
    const text = (url, more) => respond(url, { ...args, ...more })?.body?.toString() ?? null;
    assert.equal(text("https://a.flisk.si/_x/a.js"), "1");
    assert.equal(text("https://a.flisk.si/p/t1"), "<p>app</p>");
    assert.equal(text("https://flisk.si/a.js"), "1");
    assert.equal(text("https://flisk.si/assets/bar.js"), null);
    assert.equal(text("https://flisk.si/assets/bar.js", { site: {} }), "bar");
    assert.equal(text("https://example.com/"), null);
    assert.equal(fileAt(dir, "/../../etc/passwd"), null);
    assert.equal(fileAt(dir, "/%2e%2e/%2e%2e/etc/passwd"), null);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("every state is opened, and the script menu also where it must not be", () => {
  const runs = (repo) => runsOf(SITES.find((s) => s.repo === repo));
  assert.equal(runs("platform").length, Object.keys(STATES).length + 2);
  assert.ok(runs("trends").every((r) => r.state !== "one project"));
  assert.deepEqual(runs("flisk-inference").filter((r) => r.noMenu).map((r) => r.state), ["signed out"]);
});

test("the workflow opens every site of the list, and only the job without site code has a token", () => {
  const yml = readFileSync(new URL("../.github/workflows/menu-watch.yml", import.meta.url), "utf8");
  assert.deepEqual(/repo: \[(.*)\]/.exec(yml)[1].split(", "), SITES.map((s) => s.repo));
  const look = yml.slice(yml.indexOf("\n  look:"), yml.indexOf("\n  publish:"));
  assert.doesNotMatch(look, /github\.token|secrets\.|: write/);
  assert.doesNotMatch(yml.slice(yml.indexOf("\n  publish:")), /repository: flisk-sh|setup-bun/);
});

// A cabinet lights the row of the page it shows, so it is opened at that page's own address: at "/" every one of them looked wrong.
test("a cabinet is opened at the address of the page it shows, not at the front one", () => {
  for (const s of SITES.filter((x) => !x.kit)) assert.ok(s.start?.length > 1, `${s.repo} has no start`);
});

test("the button of the script menu on a phone is found by its name", () => {
  let pressed = 0;
  const button = { getAttribute: () => "Open Flisk menu", getBoundingClientRect: () => ({ width: 44 }), click: () => pressed++ };
  const before = globalThis.document;
  globalThis.document = { querySelectorAll: () => [], querySelector: () => ({ shadowRoot: { querySelectorAll: () => [button] } }) };
  try { assert.equal(press("open"), true); } finally { globalThis.document = before; }
  assert.equal(pressed, 1);
});
