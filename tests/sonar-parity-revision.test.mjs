import { test } from "node:test";
import assert from "node:assert/strict";
import { analysedRevision, contentsPath } from "../scripts/sonar-parity.mjs";

test("the file is read at the commit SonarCloud analysed, not at HEAD", async () => {
  const urls = [];
  const rev = await analysedRevision("flisk-cli", async (url) => {
    urls.push(url);
    return new Response(JSON.stringify({ analyses: [{ revision: "cb4acf6" }] }), { status: 200 });
  });
  assert.equal(rev, "cb4acf6");
  assert.match(urls[0], /project=flisk-sh_flisk-cli&ps=1/);
  assert.equal(contentsPath("flisk-cli", "cli/a b.ts", rev), "repos/flisk-sh/flisk-cli/contents/cli/a%20b.ts?ref=cb4acf6");
});

test("an unknown revision falls back to the default branch", async () => {
  assert.equal(await analysedRevision("x", async () => new Response("", { status: 404 })), null);
  assert.equal(await analysedRevision("x", async () => { throw new Error("down"); }), null);
  assert.equal(contentsPath("x", "a.ts", null), "repos/flisk-sh/x/contents/a.ts");
});
