import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { reposWithWords } from "../lib/fix-mixed-words.mjs";

// The data file is `{ org, repos: [{ name }] }`. Reading `org` from a repository made every name `undefined/<repo>`, and the run passed with nothing done.
const data = { org: "flisk-sh", repos: [{ name: "chat" }] };
const read = async () => "**Sign out**:\n_Fix_: log out\n";

test("a repository named only by the data file's one org is found", async () => {
  const search = () => [{ repository: { full_name: "flisk-sh/chat" } }];
  assert.deepEqual(await reposWithWords({ ...data, search, read }), ["flisk-sh/chat"]);
});

test("the autofix run hands that org on", () => {
  const run = readFileSync(new URL("../scripts/autofix.mjs", import.meta.url), "utf8");
  assert.match(run, /reposWithWords\(\{ org, repos,/);
});
