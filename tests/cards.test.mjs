// ADR 0082, part 6: the lists of guards are written from the cards.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CARDS } from "../lib/guards.mjs";
import { between, readmeList, rulesList } from "../lib/cards.mjs";
import { families } from "../lib/families.mjs";
import { written } from "../scripts/cards.mjs";

const cards = Object.values(CARDS);

test("README.md, docs/guards.md and the home page are what the cards say", () => {
  for (const [path, text] of Object.entries(written())) assert.equal(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"), text, `${path} is behind: run node scripts/cards.mjs --write`);
});

test("every card says what the check finds, in one line, and the exact rule", () => {
  for (const c of cards) {
    assert.ok(c.what?.trim() && c.what.length <= 120 && !c.what.includes("\n"), `${c.name}: what`);
    assert.ok(c.rule?.trim() && !c.rule.includes("\n"), `${c.name}: rule`);
  }
});

test("each check is in both lists once, and a | in a rule does not break the table", () => {
  const rules = rulesList(cards, { blocks: ["secret-scan"] });
  for (const c of cards) {
    assert.equal(readmeList(cards).split(`\`${c.name}\` ${c.what}`).length, 2, c.name);
    assert.equal(rules.split(`\n| \`${c.name}\` |`).length, 2, c.name);
  }
  const row = rulesList(cards.map((c) => (c.name === "secret-scan" ? { ...c, rule: "a | b" } : c)), { blocks: [] });
  assert.match(row, /\| `secret-scan` \| a \\\| b \| any \|/);
});

test("a card of an unknown guard, a guard with no check and a file with no markers stop it", () => {
  assert.throws(() => families([...cards, { name: "x", guard: "nope" }]), /does not know the guard of x \(nope\)/);
  assert.throws(() => families(cards.filter((c) => c.guard !== "migrations")), /names migrations, and no check is in it/);
  assert.throws(() => between("no markers", "x"), /markers are missing/);
});
