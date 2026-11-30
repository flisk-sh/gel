import { test } from "node:test";
import assert from "node:assert/strict";
import { run } from "../guards/frozen-install/index.mjs";

const pkg = JSON.stringify({ dependencies: { vite: "^8" } });
const disk = { "board/package.json": pkg, "board/bun.lock": "{}" };
const read = (f) => disk[f] ?? null;

test("a PR that changes package.json but not its lockfile still sees the lockfile on disk", () => {
  assert.equal(run({ files: ["board/package.json"], read }).pass, true);
});

test("a package.json with dependencies and no lockfile anywhere still fails", () => {
  const res = run({ files: ["app/package.json"], read: (f) => (f === "app/package.json" ? pkg : null) });
  assert.equal(res.pass, false);
  assert.match(res.findings[0].message, /no lockfile/);
});
