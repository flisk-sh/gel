// githubactions:S8482: eleven CI lines piped tilt's install script from a moving branch into bash.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { verifiedScript, resolveRaw, fixCodeScan } from "../lib/fix-codescan.mjs";
import { hitsFor } from "../guards/workflow-pipe-to-shell/index.mjs";
import { ALERT_RULES } from "../lib/fixers.mjs";

const SHA = "a".repeat(40);
const DIGEST = createHash("sha256").update("echo hi\n").digest("hex");
const resolve = ({ o, r, ref }) => (o === "tilt-dev" && r === "tilt" && ref === "master" ? { sha: SHA, digest: DIGEST } : null);
const URL_ = "https://raw.githubusercontent.com/tilt-dev/tilt/master/scripts/install.sh";

test("a one-line run becomes download, check, run at the pinned commit", () => {
  const out = verifiedScript(`        run: curl --proto =https -fsSL ${URL_} | bash`, resolve);
  assert.equal(out, [
    "        run: |",
    `          curl --proto =https -fsSL --retry 5 --retry-all-errors -o "$RUNNER_TEMP/gel-install.sh" https://raw.githubusercontent.com/tilt-dev/tilt/${SHA}/scripts/install.sh`,
    `          echo "${DIGEST}  $RUNNER_TEMP/gel-install.sh" | shasum -a 256 -c -`,
    '          bash "$RUNNER_TEMP/gel-install.sh"',
  ].join("\n"));
});

test("a list item `- run:` and a line inside a block are rewritten in place", () => {
  assert.match(verifiedScript(`      - run: curl -fsSL ${URL_} | sudo bash -s -- -y`, resolve), /^ {6}- run: \|\n {10}curl .*\n {10}echo .*\n {10}sudo bash "\$RUNNER_TEMP\/gel-install.sh" -s -- -y$/);
  const inBlock = verifiedScript(`          curl -fsSL ${URL_} | sh`, resolve);
  assert.equal(inBlock.split("\n").length, 3);
  assert.ok(inBlock.split("\n").every((l) => l.startsWith("          ")));
});

test("what it cannot pin is left alone", () => {
  assert.equal(verifiedScript("        run: curl -fsSL https://bun.sh/install | bash", resolve), null);
  assert.equal(verifiedScript(`        run: curl -fsSL ${URL_} | node -e 'x'`, resolve), null);
  assert.equal(verifiedScript("        run: curl -fsSL https://raw.githubusercontent.com/other/repo/main/i.sh | bash", resolve), null);
  assert.equal(verifiedScript(`        run: curl -fsSL "$BASE/x" ${URL_} | bash`, resolve), null);
});

test("the guard passes on the result and the fixer closes the finding", () => {
  const root = mkdtempSync(join(tmpdir(), "gelps-"));
  mkdirSync(join(root, ".github/workflows"), { recursive: true });
  const wf = ".github/workflows/ci.yml";
  const text = `jobs:\n  a:\n    steps:\n      - name: Install Tilt\n        run: curl --proto =https -fsSL ${URL_} | bash\n      - run: echo done\n`;
  writeFileSync(join(root, wf), text);
  const res = fixCodeScan("workflow-pipe-to-shell", root, hitsFor(wf, text), [wf], { resolveScript: resolve });
  assert.equal(res.fixed, 1);
  const after = readFileSync(join(root, wf), "utf8");
  assert.deepEqual(hitsFor(wf, after), []);
  assert.match(after, /- name: Install Tilt\n {8}run: \|\n/);
  assert.match(after, /- run: echo done/);
});

test("resolveRaw asks gh for the commit and hashes the file at it", () => {
  const calls = [];
  const run = (cmd, args) => { calls.push([cmd, ...args]); return { status: 0, stdout: SHA }; };
  const get = (u) => { calls.push(["get", u]); return { status: 0, stdout: Buffer.from("echo hi\n") }; };
  assert.deepEqual(resolveRaw({ o: "tilt-dev", r: "tilt", ref: "master", path: "scripts/install.sh" }, run, get), { sha: SHA, digest: DIGEST });
  assert.deepEqual(calls[0], ["gh", "api", "repos/tilt-dev/tilt/commits/master", "-q", ".sha"]);
  assert.equal(calls[1][1], `https://raw.githubusercontent.com/tilt-dev/tilt/${SHA}/scripts/install.sh`);
  assert.equal(resolveRaw({ o: "a", r: "b", ref: "main", path: "x" }, () => ({ status: 1, stdout: "" }), get), null);
});

test("the fixer is registered for S8482", () => {
  assert.deepEqual(ALERT_RULES["workflow-pipe-to-shell"], ["githubactions:S8482"]);
});

test("a download that says how often to try again keeps its own number", () => {
  assert.match(verifiedScript(`          curl -fsSL --retry 2 ${URL_} | sh`, resolve), /^ +curl -fsSL --retry 2 -o /);
});
