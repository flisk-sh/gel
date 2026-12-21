import { test } from "node:test";
import assert from "node:assert/strict";
import { hitsFor } from "../guards/install-ignore-scripts/index.mjs";

const wf = ".github/workflows/ci.yml";
const lines = (text) => hitsFor(wf, text).map((h) => h.line);

test("a fallback install without --ignore-scripts is flagged", () => {
  assert.deepEqual(lines("      - run: bun install --ignore-scripts --frozen-lockfile || bun install\n"), [1]);
  assert.deepEqual(lines("  yarn) yarn install --immutable --ignore-scripts || yarn install --frozen-lockfile ;;\n"), [1]);
  assert.deepEqual(lines("  *) if [ -f package-lock.json ]; then npm ci --ignore-scripts; else npm install --no-audit; fi ;;\n"), [1]);
  assert.equal(hitsFor(wf, "  yarn install --immutable || yarn install --frozen-lockfile\n").length, 2);
});

test("every command with the flag passes", () => {
  assert.deepEqual(lines("      - run: bun install --ignore-scripts --frozen-lockfile || bun install --ignore-scripts\n"), []);
  assert.deepEqual(lines("      - run: npm ci --ignore-scripts && npm test\n"), []);
});

test("npx --yes is flagged even when pinned", () => {
  assert.deepEqual(lines("          npx --yes @flisk-sh/flisk@${FLISK_VERSION} up > flisk-up.log 2>&1 &\n"), [1]);
  assert.deepEqual(lines("        run: npx -y playwright@1.47.2 install --with-deps chromium\n"), [1]);
  assert.deepEqual(lines("        run: npx playwright@1.47.2 install --with-deps chromium\n"), []);
});
