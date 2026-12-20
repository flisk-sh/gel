import assert from "node:assert/strict";
import { test } from "node:test";
import { hitsFor as dockerHits, run as dockerRun } from "../guards/docker-env-secret/index.mjs";
import { hitsFor as tmpHits, run as tmpRun } from "../guards/public-tmp-dir/index.mjs";
import { hitsFor as sriHits, run as sriRun } from "../guards/sri-integrity/index.mjs";

test("docker-env-secret names the variable and the line", () => {
  const h = dockerHits("Dockerfile", "FROM x\nENV A=1 DB_PASSWORD=p\n");
  assert.equal(h.length, 1);
  assert.equal(h[0].line, 2);
  assert.match(h[0].message, /DB_PASSWORD/);
});

test("docker-env-secret leaves paths, comments and other files alone", () => {
  assert.equal(dockerHits("Dockerfile", "ENV TOKEN_FILE=/run/secrets/t\n").length, 0);
  assert.equal(dockerHits("Dockerfile", "# ARG TOKEN\n").length, 0);
  assert.equal(dockerHits("a.sh", "ENV TOKEN=1\n").length, 0);
  assert.equal(dockerRun({ files: ["Dockerfile"], read: () => "ARG NPM_TOKEN\n" }).pass, false);
});

test("public-tmp-dir flags literals and tmpdir calls, skips tests", () => {
  assert.equal(tmpHits("a.ts", 'const f = "/tmp/x";\n').length, 1);
  assert.equal(tmpHits("a.py", "d = tempfile.gettempdir()\n").length, 1);
  assert.equal(tmpHits("a.test.ts", 'const f = "/tmp/x";\n').length, 0);
  assert.equal(tmpHits("a.ts", "const d = await mkdtemp(base);\n").length, 0);
  assert.equal(tmpRun({ files: ["a.js"], read: () => "os.tmpdir()" }).pass, false);
});

test("sri-integrity needs an integrity hash on remote tags only", () => {
  assert.equal(sriHits("a.html", '<script src="https://c.dev/a.js"></script>\n').length, 1);
  assert.equal(sriHits("a.html", '<link\n rel="stylesheet"\n href="//c.dev/a.css">\n')[0].line, 1);
  assert.equal(sriHits("a.html", '<script src="https://c.dev/a.js" integrity="sha384-x"></script>\n').length, 0);
  assert.equal(sriHits("a.html", '<script src="/a.js"></script>\n').length, 0);
  assert.equal(sriHits("a.html", '<link rel="preconnect" href="https://c.dev">\n').length, 0);
  assert.equal(sriRun({ files: ["a.html"], read: () => "<script src='https://c.dev/a.js'></script>" }).pass, false);
});
