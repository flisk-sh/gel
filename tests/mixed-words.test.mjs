// One thing has one word (docs/adr/0128). The good and bad files are in guards/mixed-words/cases.json; here is what a case can't say.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { run } from "../guards/mixed-words/index.mjs";
import { loadConfig } from "../lib/config.mjs";
import { isGlossary, joinGlossaries, parseGlossary } from "../lib/glossary.mjs";

const glossary = "**Team**:\nPeople.\n_Avoid_: org, tenant, `org_`\n";
const look = (now, more = {}) => run({ files: Object.keys(now), read: (f) => now[f] ?? null, ctx: { glossary }, ...more });

test("the forms a glossary has in our repositories are all read", () => {
  const text = "## Language\n\n**Finding**:\nA problem.\n_Avoid_: issue (means a GitHub issue, not ours), alert\n\n**User**\n: The record. _Avoid_: account (the page), member. _Except_: account page\n\n**Pod**: A machine.\n_Avoid_: \"no pods\" with no word, box, `pod_`\n\n## Notes\n_Avoid_: nothing here\n\n**Lonely**: no list.\n";
  assert.deepEqual(parseGlossary(text), [
    { term: "Finding", avoid: ["alert"], except: [] },
    { term: "User", avoid: ["member"], except: ["account page"] },
    { term: "Pod", avoid: ["box", "`pod_`"], except: [] },
  ]);
  assert.deepEqual(["GLOSSARY.md", "docs/glossary.md", "src/glossary.md", "docs/adr/glossary.md"].map(isGlossary), [true, true, false, false]);
});

test("the shared word wins, and a repository adds words and exceptions", () => {
  const joined = joinGlossaries(parseGlossary("**Team**:\n_Avoid_: org"), parseGlossary("**Team**:\n_Avoid_: crew\n_Except_: orgChart\n\n**Pod**:\n_Avoid_: box"));
  assert.deepEqual(joined, [{ term: "Team", avoid: ["org"], except: ["orgChart"] }, { term: "Pod", avoid: ["box"], except: [] }]);
});

test("the finding says both names, where, and which word to use", () => {
  assert.deepEqual(look({ "a.js": "const teamId = 1;\n", "b.js": "\nconst orgId = 2;\n" }).findings, [{ file: "b.js", line: 2, message: '"orgId" and "teamId" are two words for one thing: the glossary says Team' }]);
});

test("a pull request answers for the names it adds; without a base the old ones are only ever a warning", () => {
  const now = { "a.js": "const teamId = 1;\n", "old.js": "const orgId = 2;\n", "new.js": "const orgId = 3;\n" };
  const base = { "a.js": now["a.js"], "old.js": now["old.js"] };
  const changes = [{ status: "A", file: "new.js" }];
  const pr = look(now, { changes, readBase: (f) => base[f] ?? null });
  assert.deepEqual(pr.findings.map((f) => f.file), ["new.js"]);
  assert.equal(pr.advisory, undefined);
  const whole = look(now);
  assert.deepEqual(whole.findings.map((f) => f.file), ["old.js", "new.js"]);
  assert.equal(whole.advisory, true);
});

test("a renamed file brings nothing in", () => {
  const changes = [{ status: "R", from: "b.js", file: "c.js" }];
  assert.equal(look({ "a.js": "const teamId = 1;\n", "c.js": "const orgId = 2;\n" }, { changes, readBase: (f) => (f === "b.js" ? "const orgId = 2;\n" : null) }).pass, true);
});

test("a Flisk repository gets the shared glossary and a warning; anybody else has neither until they ask", () => {
  const root = mkdtempSync(join(tmpdir(), "gel-words-"));
  try {
    const ours = loadConfig(root, { GITHUB_REPOSITORY: "flisk-sh/maps" }), theirs = loadConfig(root, { GITHUB_REPOSITORY: "acme/maps" });
    assert.match(ours.glossary, /^https:\/\/raw\.githubusercontent\.com\/flisk-sh\/\.github\/main\/docs\/GLOSSARY\.md$/);
    assert.equal(ours.guards["mixed-words"], "report");
    assert.equal(theirs.glossary, undefined);
    assert.equal(theirs.guards["mixed-words"], "off");
  } finally { rmSync(root, { recursive: true, force: true }); }
});
