import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addIgnoreScripts, fixCodeScan } from "../lib/fix-codescan.mjs";
import { hitsFor } from "../guards/workflow-global-install/index.mjs";
import { ALERT_RULES, FIXERS } from "../lib/fixers.mjs";

// Ten org repos kept an open githubactions:S6505 alert on `npm install --global ...` lines because install-ignore-scripts
// skips global installs and had nothing to fix, so the run said "not better (0 -> 0)".
const WF = ".github/workflows/ci.yml";
const text = "jobs:\n  a:\n    steps:\n      - name: npm\n        run: npm install --global npm@12.2.0\n      - run: npm install -g @flisk-sh/flisk@1.4.50\n";

test("a global install gets --ignore-scripts only when asked for", () => {
  assert.equal(addIgnoreScripts("run: npm install --global npm@12.2.0"), null);
  assert.equal(addIgnoreScripts("run: npm install --global npm@12.2.0", { global: true }), "run: npm install --ignore-scripts --global npm@12.2.0");
});

test("workflow-global-install fixes the line its guard names and the guard then passes", () => {
  const root = mkdtempSync(join(tmpdir(), "gelgi-"));
  mkdirSync(join(root, ".github/workflows"), { recursive: true });
  writeFileSync(join(root, WF), text);
  const findings = hitsFor(WF, text);
  assert.equal(findings.length, 2);
  const res = fixCodeScan("workflow-global-install", root, findings, [WF]);
  assert.equal(res.fixed, 2);
  const after = readFileSync(join(root, WF), "utf8");
  assert.deepEqual(hitsFor(WF, after), []);
  assert.match(after, /npm install --ignore-scripts --global npm@12\.2\.0/);
});

test("an unpinned global install is left for a person", () => {
  const root = mkdtempSync(join(tmpdir(), "gelgi-"));
  mkdirSync(join(root, ".github/workflows"), { recursive: true });
  const t = "jobs:\n  a:\n    steps:\n      - run: npm install --global @flisk-sh/flisk@latest\n";
  writeFileSync(join(root, WF), t);
  const res = fixCodeScan("workflow-global-install", root, hitsFor(WF, t), [WF], { resolve: () => null });
  assert.equal(res.fixed, 1); // the S6505 half
  assert.equal(res.unresolved.length, 1); // the @latest half
  assert.match(res.unresolved[0].why, /registry gave no version/);
});

test("the fixer is registered for the S6505 alerts on global installs", () => {
  assert.ok(ALERT_RULES["workflow-global-install"].includes("githubactions:S6505"));
  assert.ok(FIXERS["workflow-global-install"].allowed(WF));
  assert.ok(!FIXERS["workflow-global-install"].allowed("package.json"));
});
