#!/usr/bin/env node
// Writes the lists of guards from their cards: README.md, docs/guards.md and the home page of the site.
//   node scripts/cards.mjs --write     without --write it only says which file is behind, and exits 1 when one is
import { readFileSync, writeFileSync } from "node:fs";
import { CARDS } from "../lib/guards.mjs";
import { DEFAULT_BLOCK } from "../lib/config.mjs";
import { between, readmeList, rulesList } from "../lib/cards.mjs";
import { homeFacts } from "../site/build.mjs";
import { homePage } from "../site/home.mjs";

const at = (p) => new URL(`../${p}`, import.meta.url);
const read = (p) => readFileSync(at(p), "utf8");
const cards = Object.values(CARDS);

/** { path: text } of every file the cards write. */
export const written = () => ({
  "README.md": between(read("README.md"), readmeList(cards)),
  "docs/guards.md": between(read("docs/guards.md"), rulesList(cards, { blocks: DEFAULT_BLOCK })),
  "site/public/index.html": homePage(homeFacts()),
});

if (import.meta.main ?? process.argv[1]?.endsWith("cards.mjs")) {
  const behind = Object.entries(written()).filter(([p, text]) => read(p) !== text);
  if (process.argv.includes("--write")) for (const [p, text] of behind) writeFileSync(at(p), text);
  for (const [p] of behind) console.log(`${process.argv.includes("--write") ? "wrote " : "behind"} ${p}`);
  process.exit(behind.length && !process.argv.includes("--write") ? 1 : 0);
}
