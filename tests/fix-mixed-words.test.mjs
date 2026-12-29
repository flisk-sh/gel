import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { run } from "../guards/mixed-words/index.mjs";
import { fixWords } from "../lib/fix-mixed-words.mjs";
import { FIXERS, outsideOf } from "../lib/fixers.mjs";
import { joinGlossaries, parseGlossary, readShared } from "../lib/glossary.mjs";
import { like } from "../lib/visible-words.mjs";

const GLOSSARY = "**Sign in**:\n_Avoid_: log on\n_Fix_: log in\n_Except_: GitHub login\n\n**Sign out**:\n_Fix_: log out\n";
const terms = parseGlossary(GLOSSARY);
const fix = (text, file = "src/a.js", more = {}) => fixWords(terms, { sources: new Map([[file, text]]), ...more });
const out = (text, file) => fix(text, file).texts.get(file ?? "src/a.js") ?? text;

test("a phrase to fix is one to avoid as well, and the shared glossary keeps it", () => {
  assert.deepEqual(terms.map((t) => [t.term, t.avoid, t.fix]), [["Sign in", ["log on", "log in"], ["log in"]], ["Sign out", ["log out"], ["log out"]]]);
  assert.deepEqual(joinGlossaries(terms, [])[1].fix, ["log out"]);
});

test("labels and the start of a sentence change, and keep their letter case", () => {
  assert.equal(out('b.textContent = "Log out";'), 'b.textContent = "Sign out";');
  assert.equal(out("<a href=\"/auth/logout\">Log Out</a>", "a.html"), "<a href=\"/auth/logout\">Sign Out</a>");
  assert.equal(out("const x = <button>log in</button>;", "a.jsx"), "const x = <button>sign in</button>;");
  assert.equal(out('say("No key? Log in with OpenRouter, free");'), 'say("No key? Sign in with OpenRouter, free");');
  assert.deepEqual([like("LOG OUT", "Sign out"), like("Log in", "Sign in")], ["SIGN OUT", "Sign in"]);
});

test("everything that is not such a text stays", () => {
  for (const t of [
    "const logOut = () => logout();", 'go("/log out");', "// Log out ends the session", 'say("See the log in Ship");', 'say("You are logged in");',
    'const words = ["log in", "sign in"];', 'say("Log in om dit uit te voeren");', 'const nl = {"Sign in": "Log in"};', 'say("Log in Tilt shows it");',
  ]) assert.equal(out(t), t);
  assert.equal(out('export default {login: "Log in"};', "src/i18n-nl.js"), 'export default {login: "Log in"};');
  assert.equal(out('<p title="x">A</p><script>const a = 1;</script>', "a.html"), '<p title="x">A</p><script>const a = 1;</script>');
});

test("a translation key, its use and the tests change together", () => {
  const res = fixWords(terms, {
    sources: new Map([["src/page.js", 't("Log in with OpenRouter, free")'], ["src/i18n-nl.js", '{"Log in with OpenRouter, free": "Log in met OpenRouter"}']]),
    tests: new Map([["test/a.test.js", 'getByRole("button", {name: "Log in with OpenRouter, free"}); test("log in works later");'], ["test/b.test.js", 'body: "Log in to my bank"']]),
  });
  assert.deepEqual([...res.texts], [
    ["src/page.js", 't("Sign in with OpenRouter, free")'],
    ["src/i18n-nl.js", '{"Sign in with OpenRouter, free": "Log in met OpenRouter"}'],
    ["test/a.test.js", 'getByRole("button", {name: "Sign in with OpenRouter, free"}); test("log in works later");'],
  ]);
  assert.deepEqual([res.fixed, res.unresolved], [2, []]);
});

test("a text that something else depends on stays everywhere, with the reason", () => {
  const compared = fix('b.textContent = "Log out";\nif (b.textContent === "Log out") go();');
  assert.deepEqual([compared.texts.size, compared.unresolved.length], [0, 2]);
  assert.match(compared.unresolved[0].why, /compares/);
  assert.match(fix('t("Log out")', "src/a.js", { data: ['{"Log out": "Uitloggen"}'] }).unresolved[0].why, /data file/);
  assert.match(fix('const nl = {"Log out": "Uitloggen", "Sign out": "Uitloggen"};').unresolved[0].why, /both texts/);
});

test("the guard finds what the fixer changes, and nothing after it", () => {
  const scan = (text) => run({ files: ["src/a.js"], read: () => text, ctx: { glossary: GLOSSARY } }).findings;
  const before = 'menu("Log out");\nmenu("Sign out");';
  assert.deepEqual(scan(before).map((f) => [f.line, f.message]), [[1, '"Log out" is a word the glossary avoids: it says Sign out']]);
  assert.deepEqual(scan(out(before)), []);
});

test("the shared glossary is read from GitHub only", async () => {
  assert.equal(await readShared("https://example.com/GLOSSARY.md"), null);
  assert.equal(await readShared(undefined), null);
});

test("the loop runs it, checks it and may only change pages, code and tests", () => {
  assert.deepEqual([FIXERS["mixed-words"].autoMerge, FIXERS["mixed-words"].checked, FIXERS["mixed-words"].inPr], [true, true, false]);
  assert.deepEqual(outsideOf("mixed-words", ["src/a.jsx", "index.html", "test/a.test.js", "docs/a.md", "package.json"]), ["docs/a.md", "package.json"]);
  assert.match(readFileSync(new URL("../.github/workflows/autofix.yml", import.meta.url), "utf8"), /fixer: \[[^\]]*\bmixed-words\b/);
});
