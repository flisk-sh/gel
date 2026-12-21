// The visit itself, in a real headless Chrome against a local site: a page that saves what is typed, one that forgets it
// and one with nothing to type into. Then the command: where it writes, and what it publishes to the endowment branch.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { countUnits, measure, needle } from "../lib/endowment.mjs";
import { findChrome } from "../lib/input-viewport.mjs";
import { GUARD_NAMES } from "../lib/guards.mjs";

const gel = join(import.meta.dirname, "..", "bin", "gel.mjs");
const skip = findChrome() ? false : "no Chrome on this machine";
const box = (save) => `<!doctype html><input id=i type=text><script>i.addEventListener("keydown",e=>{if(e.key==="Enter"){${save}}})</script>`;
const PAGES = {
  "/keeps": box(`localStorage.setItem("mine",i.value)`),
  "/forgets": box(`document.body.append("thanks")`),
  "/asks-who": `<!doctype html><input type=email><input type=password><button>Sign in</button>`,
};
let server, origin;
const made = [];
const temp = () => { const dir = mkdtempSync(join(tmpdir(), "endow-")); made.push(dir); return dir; };
before(async () => {
  server = createServer((q, r) => r.writeHead(200, { "content-type": "text/html" }).end(PAGES[q.url] ?? ""));
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  origin = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); made.forEach((dir) => rmSync(dir, { recursive: true, force: true })); });

// async: the pages are served by this process, so it must not block while gel runs
const env = { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" };
const gelRun = (args, cwd) => new Promise((ok) => execFile(process.execPath, [gel, ...args], { cwd, env, encoding: "utf8" }, (e, stdout, stderr) => ok({ status: e?.code ?? 0, stdout, stderr })));
const git = (cwd, ...a) => execFileSync("git", a, { cwd, encoding: "utf8", env });

test("kept, forgotten and nothing to type into", { skip }, async () => {
  const keeps = await measure({ url: `${origin}/keeps`, waitMs: 300 });
  assert.deepEqual([keeps.box, keeps.kept], [true, "saved in the browser"]);
  const forgets = await measure({ url: `${origin}/forgets`, waitMs: 300 });
  assert.deepEqual([forgets.box, forgets.kept], [true, null]);
  assert.deepEqual(await measure({ url: `${origin}/asks-who`, waitMs: 300 }), { page: `${origin}/asks-who`, box: false, kept: null });
});

test("an address is looked for without its scheme, and only a web page is opened", async () => {
  assert.equal(needle("https://example.com/a/"), "example.com/a");
  await assert.rejects(measure({ url: "javascript:alert(1)" }), /give a page to open/);
});

test("a relative --write lands under --root; --publish puts the visit where gel run reads it", { skip }, async () => {
  const root = temp(), elsewhere = temp();
  const d = join(root, "work");
  execFileSync("git", ["init", "-q", "--bare", join(root, "origin.git")]);
  execFileSync("git", ["clone", "-q", join(root, "origin.git"), d], { stdio: "ignore" });
  mkdirSync(join(d, "docs"));
  writeFileSync(join(d, "docs", "gel.json"), JSON.stringify({ mode: "block", guards: { ...Object.fromEntries(GUARD_NAMES.map((g) => [g, "off"])), endowment: "block" }, endowment: { url: `${origin}/keeps` } }));
  git(d, "add", "-A"); git(d, "commit", "-qm", "init"); git(d, "push", "-q", "origin", "HEAD");
  assert.equal((await gelRun(["run", "--root", d])).status, 1, "never visited");

  const written = await gelRun(["endowment", "--root", d, "--write", "docs/endowment.json"], elsewhere);
  assert.equal(written.status, 0, written.stderr);
  assert.equal(existsSync(join(elsewhere, "docs")), false);
  assert.equal(JSON.parse(readFileSync(join(d, "docs", "endowment.json"), "utf8")).entries[0].box, true);
  git(d, "clean", "-qfdx", "-e", "gel.json");

  const published = await gelRun(["endowment", "--root", d, "--publish"]);
  assert.equal(published.status, 0, published.stderr);
  git(d, "clean", "-qfd");
  assert.equal((await gelRun(["run", "--root", d])).status, 0);

  const lost = await gelRun(["endowment", "--root", d, "--url", `${origin}/forgets`, "--publish"]);
  assert.equal(lost.status, 0, "a visit that kept nothing is published, and warns: a red run would turn the default branch red");
  assert.match(lost.stderr, /::warning::endowment: /);
  assert.match(git(d, "show", "origin/endowment:docs/endowment.json"), /"kept": null/);
});

test("--publish needs the endowment key, and a url is needed without one", async () => {
  const root = temp();
  assert.equal((await gelRun(["endowment", "--root", root, "--url", "https://example.com/", "--publish"])).status, 2);
  assert.equal((await gelRun(["endowment", "--root", root])).status, 2);
});

test("a count comes from a command of the repo, or from a link that gets the key", async () => {
  const root = temp();
  writeFileSync(join(root, "count.mjs"), `console.log("fetching"); console.log(JSON.stringify({ made: 92, kept: 7 }));`);
  assert.deepEqual(await countUnits({ unit: "pages", source: "node count.mjs", root }), { unit: "pages", made: 92, kept: 7 });
  const asked = [];
  const fetchImpl = async (url, { headers }) => { asked.push(headers.authorization); return new Response(JSON.stringify({ visitors: 138, endowed: 5 })); };
  assert.deepEqual(await countUnits({ unit: "saved chats", source: "https://a.test/api/endowment", token: "k", fetchImpl }), { unit: "saved chats", made: 5 });
  assert.deepEqual(asked, ["Bearer k"]);
  await assert.rejects(countUnits({ unit: "pages", source: "http://a.test/x", token: "k", fetchImpl }), /GEL_ENDOWMENT_TOKEN is not sent over plain http/);
  await assert.rejects(countUnits({ unit: "pages", source: "node -e 'console.log(1)'", root }), /must be \{"made"/);
});

test("a repo with only a count publishes it without opening a browser", async () => {
  const root = temp();
  mkdirSync(join(root, "docs"));
  writeFileSync(join(root, "count.mjs"), `console.log('{"made":0}')`);
  writeFileSync(join(root, "docs", "gel.json"), JSON.stringify({ endowment: { unit: "pages", count: "node count.mjs" } }));
  const r = await gelRun(["endowment", "--root", root, "--write", "docs/endowment.json"]);
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stdout, /no visitor has made any pages yet/);
  assert.deepEqual(JSON.parse(readFileSync(join(root, "docs", "endowment.json"), "utf8")).entries, [{ unit: "pages", made: 0 }]);
});
