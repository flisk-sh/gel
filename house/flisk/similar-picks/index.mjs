// No node imports here: this file also runs in a browser. `read(file)` returns file text or null.
// similar-picks (docs/adr/0133): a list is where somebody looks for one thing and leaves when the first one is not it. So every entry of a
// list of ours offers others like it. A repository is a list when its README is headed "Awesome ..." or starts "A list of ...", and it has
// a site. It passes when the code of the site works the others out or draws them. One finding for the whole repository, no fixer: how the
// others are chosen is each list's own.
import { isTestPath } from "../../../lib/fs.mjs";

export const name = "similar-picks";

const SITE = /(?:^|\/)(?:wrangler\.(?:toml|jsonc?)|CNAME|_layouts\/.+|(?:public|site)\/index\.html)$/;
const CODE = /\.(?:[cm]?[jt]sx?|html|liquid|astro|svelte|vue)$/;
const SKIP = /(?:(?:^|\/)(?:node_modules|dist|build|vendor|e2e|evals|bench|docs|examples?|_site)\/)|(?:\.(?:min|generated|d)\.[a-z]+$)/;
// What offers the others: a call that works them out, the box or attribute that carries them, or the words over them.
const PICKS = [
  /\b(?:similar|competitors)\s*\(/,
  /\bdata-similar\b/,
  /\bclass(?:Name)?\s*[=:]\s*["'`](?:[^"'`]*\s)?(?:tt-)?(?:sim|similar)["'`\s]/,
  />\s*Similar\b[^<]{0,30}<|["'`]Similar(?: \w+)?["'`]/,
];

/** Pure: does the README say that this repository is a list? */
export function isList(readme) {
  const lines = String(readme ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  const h1 = lines.findIndex((l) => l.startsWith("# "));
  if (h1 < 0) return false;
  return /^# Awesome\b/.test(lines[h1]) || /^A list of\b/.test(lines[h1 + 1] ?? "");
}

export function run({ files, read, cfg }) {
  const none = { pass: true, findings: [] };
  if (cfg?.status === "archived" || !files.includes("README.md") || !isList(read("README.md"))) return none;
  if (!files.some((f) => SITE.test(f) && !SKIP.test(f))) return none;
  const offered = files.some((f) => {
    if (!CODE.test(f) || SKIP.test(f) || isTestPath(f)) return false;
    const text = read(f) ?? "";
    return PICKS.some((p) => p.test(text));
  });
  if (offered) return none;
  return { pass: false, findings: [{ file: "README.md", line: 1, message: "this list offers nothing to look at next: show up to three similar entries on every entry (the Flisk lists do it with kit/similar.mjs from flisk-sh/listing-template)" }] };
}
