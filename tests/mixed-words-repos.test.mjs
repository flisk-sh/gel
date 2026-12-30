import { test } from "node:test";
import assert from "node:assert/strict";
import { codeSearch, reposWithWords } from "../lib/fix-mixed-words.mjs";

const repo = (name, more = {}) => ({ org: "flisk-sh", name, ...more });
const item = (name) => ({ repository: { full_name: `flisk-sh/${name}` } });
const read = async (url) => (String(url).startsWith("https://raw.githubusercontent.com/") && url.endsWith("GLOSSARY.md") ? "**Sign out**:\n_Fix_: log out\n" : null);

test("the repositories come from the address of the shared glossary and code search", async () => {
  const asked = [];
  const search = (q) => { asked.push(q); return [item("chat"), item("chat"), item("old"), item("unknown"), item("kept-out")]; };
  const found = await reposWithWords({ repos: [repo("chat"), repo("old", { archived: true }), repo("kept-out")], skip: new Set(["kept-out"]), search, read });
  assert.deepEqual([asked, found], [['"log out" org:flisk-sh'], ["flisk-sh/chat"]]);
});

test("a glossary that cannot be read ends the run, it does not say there is nothing to fix", async () => {
  await assert.rejects(reposWithWords({ repos: [], search: () => [], read: async () => null }), /no _Fix_ phrase/);
});

test("a search asks for names only, page after page, and waits before each", () => {
  const asked = [];
  let waited = 0;
  const search = codeSearch((path, jq) => { asked.push([path, jq]); return JSON.stringify(Array(asked.length === 1 ? 100 : 2).fill("flisk-sh/chat")); }, () => waited++);
  assert.deepEqual([search('"/login" org:flisk-sh').length, waited, asked.length], [102, 2, 2]);
  assert.match(asked[1][0], /q=%22%2Flogin%22%20org%3Aflisk-sh&per_page=100&page=2$/);
  assert.equal(asked[0][1], "[.items[].repository.full_name]");
});
