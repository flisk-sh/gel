// The tool-list producer of the batch branch: the README of the tools repository gets the list its own job wrote, and nothing else moves.
import { test } from "node:test";
import assert from "node:assert/strict";
import list, { withList } from "../lib/batch/tool-list.mjs";

const page = (intro, tools) => `# Tools\n\n${intro}\n\n<!-- tools:start (made by a script) -->\n${tools}\n<!-- tools:end -->\n\n## Add your tool\n`;
const repo = "flisk-sh/awesome-devtools";
const api = (made, refs = ["refs/heads/bot/readme"], behind = 0) => (path) => path.includes("/compare/") ? { ahead_by: behind } : path.includes("/matching-refs/") ? refs.map((ref) => ({ ref })) : { content: Buffer.from(made).toString("base64") };

test("the list moves, the text around it stays, and a current list is left alone", () => {
  const next = withList(page("New words.", "old"), page("Old words.", "Bün 96k"));
  assert.equal(next, page("New words.", "Bün 96k"));
  assert.equal(withList(next, page("Old words.", "Bün 96k")), null);
});

test("a README without both markers is refused", () => {
  assert.throws(() => withList("# Tools\n", page("", "a")), /markers/);
  assert.throws(() => withList(page("", "a"), "# Tools\n"), /markers/);
});

test("plan writes the README of the tools repository only", () => {
  const read = () => page("Words.", "old");
  assert.equal(list.plan({ repo: "flisk-sh/fleet", read, api: api("") }).skip, "not the tools list");
  assert.deepEqual(list.plan({ repo, read, api: api(page("x", "new")) }).files, [{ path: "README.md", content: page("Words.", "new") }]);
  assert.equal(list.plan({ repo, read, api: api(page("x", "old")) }).skip, "the list is current");
  assert.equal(list.plan({ repo, read, api: api("", []) }).skip, "no list written yet");
  assert.equal(list.plan({ repo, read, api: api(page("x", "new"), ["refs/heads/bot/readme"], 1) }).skip, "the list is older than the default branch");
});
