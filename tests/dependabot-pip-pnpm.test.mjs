import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { blocker, movePin, pipNeeds, pipPins, plan, pnpmVersions } from "../lib/dependabot-alerts.mjs";

process.env.NPM_BIN ||= process.execPath; // fixRepo only checks that npm exists here
const { fixRepo } = await import("../lib/dependabot-fix.mjs");

const H = (c) => c.repeat(64);
const HASHED = `asgiref==3.9.1 \\\n    --hash=sha256:${H("1")}\n    # via django\nDjango==5.0.1 ; python_version >= "3.10" \\\n    --hash=sha256:${H("2")} \\\n    --hash=sha256:${H("3")}\n    # via -r requirements.in\nsqlparse==0.6.0 \\\n    --hash=sha256:${H("4")}\n`;
const alert = (path, name, patched) => ({ number: 1, repository: { full_name: "o/r" }, dependency: { manifest_path: path }, security_vulnerability: { package: { name }, severity: "high", first_patched_version: { identifier: patched } } });

test("a pin moves with its marker, new hashes and comments; other pins stay", () => {
  const out = movePin(HASHED, "django", "5.0.9", [H("b"), H("a")]);
  assert.equal(out, HASHED.replace("5.0.1", "5.0.9").replace(H("2"), H("a")).replace(H("3"), H("b")));
  assert.equal(movePin("Flask[async]==2.0.0  # web\n", "flask", "2.3.2", [H("a")]), "Flask[async]==2.3.2  # web\n");
  assert.deepEqual([...pipPins("flask>=2\nredis\n")], []);
});

test("requires_dist entries behind a marker or an extra are not needed", () => {
  assert.deepEqual(pipNeeds(["asgiref>=3.9.1", "Sql_Parse", 'tzdata; sys_platform == "win32"']), ["asgiref", "sql-parse"]);
});

test("pnpm versions come from the packages section only", () => {
  const v = pnpmVersions("overrides:\n  minimatch@1.0.0: x\n\npackages:\n\n  '@babel/core@7.1.0':\n    resolution: {}\n  semver@7.5.0:\n  semver@6.0.0:\n\nsnapshots:\n\n  semver@1.0.0: {}\n");
  assert.deepEqual([...v], [["@babel/core", ["7.1.0"]], ["semver", ["7.5.0", "6.0.0"]]]);
});

test("an unpinned Python package is reported", () => assert.match(blocker(alert("requirements.txt", "flask", "2.3.2"), "flask\n"), /no == pin/));

test("fixRepo moves a requirements pin, and blocks a release that needs a package the hashed file lacks", async () => {
  const dir = mkdtempSync(join(tmpdir(), "gel-pip-"));
  try {
    writeFileSync(join(dir, "requirements.txt"), HASHED);
    const { fixable } = plan([alert("requirements.txt", "django", "5.0.9"), alert("requirements.txt", "sqlparse", "0.6.1")], () => HASHED);
    const blocks = [];
    const release = async (name) => (name === "django" ? { hashes: [H("a")], needs: ["asgiref", "sqlparse"] } : { hashes: [H("c")], needs: ["newdep"] });
    const { changed, fixed } = await fixRepo(dir, fixable, (...b) => blocks.push(b), { release });
    assert.match(changed[0].content, /Django==5\.0\.9 ; python_version >= "3\.10" \\\n {4}--hash=sha256:a{64}\n/);
    assert.match(changed[0].content, /sqlparse==0\.6\.0/);
    assert.deepEqual([...fixed[0].packages.keys()], ["django"]);
    assert.match(blocks[0][2], /also needs newdep/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
