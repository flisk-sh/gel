// lib/served-dir.mjs: where static files may go. The first dry run of the org rollout wrote into dist/, which the build wipes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { servedDir, assetsOf } from "../lib/served-dir.mjs";

const at = (files) => servedDir((f) => files[f] ?? null, Object.keys(files));
const DIST = 'name = "x"\n[assets]\ndirectory = "dist"\nrun_worker_first = ["/api/*"]\n';

test("a build output folder is not a place for files", () => {
  assert.match(at({ "wrangler.toml": DIST, ".gitignore": "/dist/\n" }).why, /made by the build/);
  assert.deepEqual(at({ "wrangler.toml": DIST, ".gitignore": "dist\n", "package.json": '{"scripts":{"build":"vite build"}}' }), { dir: "public", addAssets: false, vite: true });
  assert.deepEqual(at({ "wrangler.toml": DIST }), { dir: "dist", addAssets: false });
});

test("a new assets folder is public/ only when nothing else is in it", () => {
  assert.equal(at({ "wrangler.toml": 'name = "x"\n' }).dir, "public");
  assert.equal(at({ "wrangler.toml": 'name = "x"\n', "public/fonts/a.woff2": "" }).dir, "public");
  assert.equal(at({ "wrangler.toml": 'name = "x"\n', "public/secret.txt": "" }).dir, "gel-static");
});

test("only a Worker that takes every path first is left alone", () => {
  assert.equal(assetsOf('[assets]\ndirectory = "a"\nrun_worker_first = ["/api/*"]\n').workerFirst, false);
  assert.equal(assetsOf('[assets]\ndirectory = "a"\nrun_worker_first = ["/*"]\n').workerFirst, true);
  assert.equal(assetsOf('[assets]\ndirectory = "a"\nrun_worker_first = true\n').workerFirst, true);
});
