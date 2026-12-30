import { test } from "node:test";
import assert from "node:assert/strict";
import { visibleWords } from "../lib/visible-words.mjs";

// flisk-sh/chat#1268: the second half of `a ? 'x' : 'y'` was read as the value of a translation and left unchanged.
const terms = [{ term: "Sign in", fix: ["log in"], except: [] }];
const places = (text) => visibleWords("src/App.jsx", text, terms).map((p) => p.next);

test("the second text of a choice is changed, the value of a translation is not", () => {
  assert.deepEqual(places("<Button label={saved ? 'Keep going' : 'Log in with OpenRouter, free'} />"), ["Sign in"]);
  assert.deepEqual(places("const t = { nl: 'Log in with OpenRouter' };"), []);
  assert.deepEqual(places('const t = { "Sign in here": "Log in" };'), []);
});
