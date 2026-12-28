// The game-list producer of the batch branch: the README of the games repository lists its catalog, and nothing else moves.
import { test } from "node:test";
import assert from "node:assert/strict";
import list, { END, START, listOf, withList } from "../lib/batch/game-list.mjs";

const labels = { kinds: { puzzle: { label: "Puzzle", kinds: { merge: "Merge", word: "Words" } }, party: { label: "Party and quiz", kinds: { quiz: "Quizzes" } } }, play: { daily: "A new one every day" } };
const games = [
  { id: "b", title: "Bee", author: "Ann", description: "Spell it.", kind: "puzzle/word", play: ["daily"] },
  { id: "a", title: "Ant [2]", author: "@bo", description: "![x](https://evil.example/p.png) <img> www.evil.example", kind: "puzzle/merge" },
];
const readme = `# Games\n\nKept.\n\n${START}\n${END}\n\n## Add a game\n`;

test("one section per category that has a game, in the order of the kinds", () => {
  const out = listOf(games, labels);
  assert.ok(out.includes("- [Puzzle](#puzzle) (2)"));
  assert.ok(!out.includes("Party and quiz"));
  assert.ok(out.indexOf("Ant") < out.indexOf("[Bee]"));
  assert.ok(out.includes("- [Bee](https://games.flisk.si/play/b) - Spell it. By Ann. (A new one every day)"));
});

test("words from outside never become a link, an image or a tag", () => {
  const line = listOf(games, labels).split("\n").find((l) => l.includes("/play/a)"));
  assert.ok(line.startsWith("- [Ant \\[2\\]](https://games.flisk.si/play/a) - "));
  assert.ok(!line.includes("](https://evil") && !/(?<!\\)<img/.test(line) && !line.includes("www.evil") && !line.includes("://evil"));
});

test("only the text between the markers changes, and a current list is left alone", () => {
  const next = withList(readme, games, labels);
  assert.ok(next.startsWith("# Games\n\nKept.\n\n") && next.endsWith(`${END}\n\n## Add a game\n`));
  assert.equal(withList(next, games, labels), null);
  assert.throws(() => withList("# Games\n", games, labels), /markers/);
});

test("it plans the games repository only, and skips one without markers", () => {
  const files = { "README.md": readme, "public/catalog.json": JSON.stringify(games), "public/kinds.json": JSON.stringify(labels) };
  const read = (p) => files[p] ?? null;
  assert.match(list.plan({ repo: "flisk-sh/maps", read }).skip, /not the games list/);
  assert.equal(list.plan({ repo: "flisk-sh/awesome-browser-games", read }).files[0].path, "README.md");
  assert.match(list.plan({ repo: "flisk-sh/awesome-browser-games", read: () => null }).skip, /markers/);
});
