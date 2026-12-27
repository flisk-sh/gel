import { test } from "node:test";
import assert from "node:assert/strict";
import { commandLines, partsOf } from "../lib/command-lines.mjs";
import { withoutComments } from "../lib/js-code.mjs";

test("a comment, a step's name and a printed message hold no command", () => {
  const text = "# npm install\n- name: npm install\n  description: npm install\n- run: echo \"npm install\" # npm install\n";
  assert.ok(commandLines(text).every((l) => !l.whole.includes("npm install")));
});

test("a message that goes into a shell, or holds a command of its own, stays", () => {
  assert.match(commandLines("echo 'npm install' | sh")[0].text, /npm install/);
  assert.match(commandLines('echo "$(npm install)"')[0].text, /npm install/);
});

test("a command goes on over a backslash, and each line keeps its number", () => {
  const l = commandLines("npm ci \\\n  --ignore-scripts \\\n  --no-audit\nls");
  assert.match(l[0].whole, /^npm ci\s+--ignore-scripts\s+--no-audit$/);
  assert.doesNotMatch(l[0].text, /--ignore-scripts/);
  assert.deepEqual(l.map((x) => x.line), [1, 2, 3, 4]);
  assert.equal(l[3].whole, "ls");
});

test("the parts of a line are the commands that start on it", () => {
  const [a, b] = commandLines("npm ci \\\n  --quiet && npm test");
  assert.equal(partsOf(a).length, 1);
  assert.match(partsOf(a)[0], /--quiet/);
  assert.equal(partsOf(b).length, 2);
});

test("a web address in a string is not a comment", () => {
  assert.equal(withoutComments('go("https://x"); // later'), 'go("https://x"); ');
  assert.equal(withoutComments("a /* b */ c"), "a  c");
  assert.equal(withoutComments("a /* b"), "a ");
  assert.equal(withoutComments("'it\\'s // x'"), "'it\\'s // x'");
});

test("a comment on a line that goes on is not part of the command", () => {
  const [l] = commandLines("npm install \\\n  left-pad # --ignore-scripts \\\n  --quiet");
  assert.match(l.whole, /left-pad/);
  assert.doesNotMatch(l.whole, /--ignore-scripts|--quiet/);
});
