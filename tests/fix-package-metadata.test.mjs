import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { addKeys, fixPackageMetadata, licenseOf } from "../lib/fix-package-metadata.mjs";
import { run } from "../guards/package-metadata/index.mjs";

const MIT = "MIT License\n\nCopyright (c) 2026 Flisk\n";
function fix(tree, repo = "o/r") {
  const root = mkdtempSync(join(tmpdir(), "gel-pkg-"));
  try {
    for (const [f, t] of Object.entries(tree)) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), t); }
    const files = Object.keys(tree), read = (f) => readFileSync(join(root, f), "utf8");
    const res = fixPackageMetadata(root, run({ files, read }).findings, files, repo);
    const again = fixPackageMetadata(root, run({ files, read }).findings, files, repo);
    return { ...res, again: again.files, read: Object.fromEntries(files.map((f) => [f, read(f)])) };
  } finally { rmSync(root, { recursive: true, force: true }); }
}

test("writes the license and the repository, and a second run changes nothing", () => {
  const r = fix({ LICENSE: MIT, "package.json": '{\n  "name": "a",\n  "version": "1.0.0",\n  "type": "module"\n}\n', "apps/web/package.json": '{\n\t"name": "web"\n}\n' });
  assert.equal(r.read["package.json"], '{\n  "name": "a",\n  "version": "1.0.0",\n  "license": "MIT",\n  "repository": {\n    "type": "git",\n    "url": "git+https://github.com/o/r.git"\n  },\n  "type": "module"\n}\n');
  assert.equal(JSON.parse(r.read["apps/web/package.json"]).repository.directory, "apps/web");
  assert.match(r.read["apps/web/package.json"], /\n\t"license": "MIT",\n\t"repository": \{\n\t\t"type"/);
  assert.equal(r.fixed, 4);
  assert.deepEqual(r.again, []);
  assert.ok(r.unresolved.every((u) => /engines|description/.test(u.why)));
});

test("a private package gets no repository, and a field that is there is never changed", () => {
  const r = fix({ LICENSE: MIT, "package.json": '{\n  "name": "a",\n  "private": true\n}', "b/package.json": '{\n  "name": "b",\n  "license": "UNLICENSED",\n  "private": true\n}' });
  assert.deepEqual(JSON.parse(r.read["package.json"]), { name: "a", license: "MIT", private: true });
  assert.equal(JSON.parse(r.read["b/package.json"]).license, "UNLICENSED");
});

test("leaves templates, vendored code and a package with its own licence file", () => {
  const p = '{\n  "name": "x"\n}\n';
  const r = fix({ LICENSE: MIT, "cli/templates/app/package.json": p, "vendor/x/package.json": p, "pkg/LICENSE": "Apache License", "pkg/package.json": p });
  for (const f of ["cli/templates/app/package.json", "vendor/x/package.json"]) assert.equal(r.read[f], p);
  assert.equal(JSON.parse(r.read["pkg/package.json"]).license, undefined);
});

test("writes no repository in a repository people copy", () => {
  for (const repo of ["o/flisk-template-next", "o/saas-starter", "o/shop-example"]) {
    const got = JSON.parse(fix({ LICENSE: MIT, "package.json": '{\n  "name": "a"\n}\n' }, repo).read["package.json"]);
    assert.deepEqual(got, { name: "a", license: "MIT" });
  }
});

test("reads a license from its title only", () => {
  assert.equal(licenseOf("# The MIT License (MIT)\n"), "MIT");
  assert.equal(licenseOf("\n                                 Apache License\n                           Version 2.0, January 2004\n"), "Apache-2.0");
  assert.equal(licenseOf("Acme Source License\n\nParts are under the MIT License.\n"), null);
  assert.equal(licenseOf("GNU GENERAL PUBLIC LICENSE\nVersion 3\n"), null);
  assert.equal(licenseOf(null), null);
});

test("refuses a file it cannot edit line by line", () => {
  assert.equal(addKeys('{"name":"a"}', { license: "MIT" }), null);
  assert.equal(addKeys("not json", { license: "MIT" }), null);
  assert.equal(addKeys('{\n  "x": {\n    "name": "deep"\n  }\n}', { license: "MIT" }), null);
});
