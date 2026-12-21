// The code-scanning fixers (lib/fix-codescan.mjs): each rewrite on its own, and the whole run on a small repo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { addIgnoreScripts, freezeInstall, nonRootUser, keepsRoot, escapeBackslashFirst, urlWithSlash, addIgnoreScriptsAll, curlHttpsOnly, explicitCopy, explicitLockCopy, stripEveryTag, fixCodeScan } from "../lib/fix-codescan.mjs";
import { hitsFor as dockerHits } from "../guards/docker-hardening/index.mjs";
import { hitsFor as jsHits } from "../guards/html-sanitization/index.mjs";

test("--ignore-scripts goes right after the install, before other flags and &&", () => {
  assert.equal(addIgnoreScripts("      - run: bun install"), "      - run: bun install --ignore-scripts");
  assert.equal(addIgnoreScripts("RUN npm ci --omit=dev && npm cache clean"), "RUN npm ci --ignore-scripts --omit=dev && npm cache clean");
  assert.equal(addIgnoreScripts("run: cd web && pnpm i"), "run: cd web && pnpm i --ignore-scripts");
  assert.equal(addIgnoreScripts("run: bun install --ignore-scripts"), null);
  assert.equal(addIgnoreScripts("run: npm install -g pnpm"), null);
});

test("an install is frozen only with a lockfile for its tool and no package named", () => {
  const all = { bun: true, npm: true, pnpm: true, yarn: true };
  assert.equal(freezeInstall("- run: bun install", all), "- run: bun install --frozen-lockfile");
  assert.equal(freezeInstall("- run: npm install", all), "- run: npm ci");
  assert.equal(freezeInstall("- run: npm i --no-audit", all), "- run: npm ci --no-audit");
  assert.equal(freezeInstall("- run: bun install", { bun: false }), null);
  assert.equal(freezeInstall("- run: npm install left-pad", all), null);
  assert.equal(freezeInstall("- run: npm ci", all), null);
});

test("USER goes before CMD in the final stage, only for images with a known user", () => {
  assert.equal(nonRootUser("FROM oven/bun:1.4\nRUN bun install\nCMD [\"bun\", \"x\"]\n"), "FROM oven/bun:1.4\nRUN bun install\nUSER bun\nCMD [\"bun\", \"x\"]\n");
  assert.match(nonRootUser("FROM node:22 AS b\nRUN x\nFROM node:22-slim\nENTRYPOINT [\"node\"]\n"), /USER node\nENTRYPOINT/);
  assert.equal(nonRootUser("FROM python:3.12\nCMD [\"python\"]\n"), null);
  assert.equal(nonRootUser("FROM node:22\nRUN a\n"), null, "no CMD: nowhere safe to put it");
  assert.equal(nonRootUser("FROM oven/bun:1.4\nUSER 0\nENTRYPOINT [\"flisk\"]\n"), null, "root on purpose stays");
});

test("a backslash escape gets the backslash escaped first; other escapes are left alone", () => {
  assert.equal(escapeBackslashFirst('s.replace(/\\|/g, "\\\\|")'), 's.replace(/\\\\/g, "\\\\\\\\").replace(/\\|/g, "\\\\|")');
  assert.equal(escapeBackslashFirst('s.replace(/["]/g, "\\\\$&")'), 's.replace(/\\\\/g, "\\\\\\\\").replace(/["]/g, "\\\\$&")');
  assert.equal(escapeBackslashFirst('x.replace(/</g, "\\\\u003c")'), null);
  assert.equal(escapeBackslashFirst('x.replace(/\\n/g, "\\\\n")'), null);
});

test("startsWith a bare origin gets a slash; includes and endsWith are left for a person", () => {
  assert.equal(urlWithSlash('u.startsWith("https://public.example")'), 'u.startsWith("https://public.example/")');
  assert.equal(urlWithSlash("u.includes('https://a.example.com')"), null);
});

test("a one-pass tag strip becomes a split with no regex, and no < can come out", () => {
  for (const re of ["/<[^>]+>/g", "/<[^>]+>|</g"]) {
    const fixed = stripEveryTag(`const t = s.replace(${re}, "");`);
    assert.equal(fixed, 'const t = s.split("<").map((part, i) => (!i ? part : /^[\\s\\d=-]/.test(part) ? "<" + part : part.slice(part.indexOf(">") + 1))).join("");');
    assert.equal(jsHits("a.js", fixed).length, 0);
  }
  const strip = new Function("s", `return ${stripEveryTag('s.replace(/<[^>]+>/g, "")')}`);
  assert.equal(strip("a <b>bold</b> c"), "a bold c");
  assert.equal(strip("<scr<b>ipt>x<").includes("<"), false);
  assert.equal(strip("<<b>script>x"), "script>x");
  assert.equal(strip("Build in < 5 minutes, <= 3 and <-"), "Build in < 5 minutes, <= 3 and <-");
  const spaced = new Function("s", `return ${stripEveryTag('s.replace(/<[^>]+>/g, " ")')}`);
  assert.equal(spaced("a<br>b < 5"), "a b < 5");
  assert.equal(stripEveryTag('s.replace(/<[^>]+>/g, "<br>")'), null);
});

test("a lockfile glob becomes the lockfile that is there, or nothing", () => {
  const without = repo({ "package.json": "{}" });
  assert.equal(explicitLockCopy("COPY package.json bun.lock* ./", without), "COPY package.json ./");
  assert.equal(explicitLockCopy("COPY . .", without), null);
  assert.equal(explicitLockCopy("COPY package.json bun.lock* ./", repo({ "package.json": "{}", "bun.lock": "" })), "COPY package.json bun.lock ./");
});

test("COPY . . becomes the tracked files of the folder, without tests", () => {
  const files = ["a/package.json", "a/src/x.ts", "a/tests/x.test.ts", "a/Dockerfile", "a/.env", "b/c.ts"];
  assert.equal(explicitCopy("COPY . .", "a", files), "COPY package.json ./\nCOPY src ./src");
  assert.equal(explicitCopy("COPY . .", ".", files), null);
  assert.equal(explicitCopy("COPY . /app", "a", files), null);
});

test("COPY . . keeps a dot folder the package.json names, and still drops the others", () => {
  const files = ["a/package.json", "a/src/x.ts", "a/.autogenerated/vite.config.build.autogenerated.ts", "a/.env", "a/.github/x.yml"];
  const pkg = JSON.stringify({ scripts: { build: "tsc && vite build --config .autogenerated/vite.config.build.autogenerated.ts" } });
  assert.equal(explicitCopy("COPY . .", "a", files, pkg), "COPY package.json ./\nCOPY src ./src\nCOPY .autogenerated ./.autogenerated");
  assert.equal(explicitCopy("COPY . .", "a", files), "COPY package.json ./\nCOPY src ./src");
  assert.equal(explicitCopy("COPY . .", "a", files, JSON.stringify({ scripts: { x: "cat a.env" } })), "COPY package.json ./\nCOPY src ./src");
});

test("curl gets --proto only for a literal https address; every install on a line gets the flag", () => {
  assert.equal(curlHttpsOnly("run: curl -fsSL https://x.dev/i.sh | bash"), "run: curl --proto =https -fsSL https://x.dev/i.sh | bash");
  assert.equal(curlHttpsOnly('curl -fsSL "$url" -o a'), null);
  assert.equal(curlHttpsOnly("curl -fsSL http://x.dev"), null);
  assert.equal(addIgnoreScriptsAll("bun install --frozen-lockfile || bun install"), "bun install --ignore-scripts --frozen-lockfile || bun install --ignore-scripts");
});

function repo(files) {
  const root = mkdtempSync(join(tmpdir(), "gel-cs-"));
  for (const [f, t] of Object.entries(files)) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), t); }
  return root;
}

test("docker-hardening: a lockfile copied by name is frozen, a glob is not", () => {
  const root = repo({
    "a/Dockerfile": "FROM oven/bun:1.4\nCOPY package.json bun.lock ./\nRUN bun install\nCMD [\"bun\", \"x\"]\n",
    "b/Dockerfile": "FROM oven/bun:1.4\nCOPY package.json bun.lock* ./\nRUN bun install\nCMD [\"bun\", \"x\"]\n",
  });
  const findings = ["a/Dockerfile", "b/Dockerfile"].flatMap((f) => dockerHits(f, readFileSync(join(root, f), "utf8")));
  const res = fixCodeScan("docker-hardening", root, findings);
  assert.equal(readFileSync(join(root, "a/Dockerfile"), "utf8"), "FROM oven/bun:1.4\nCOPY package.json bun.lock ./\nRUN bun install --frozen-lockfile --ignore-scripts\nUSER bun\nCMD [\"bun\", \"x\"]\n");
  assert.match(readFileSync(join(root, "b/Dockerfile"), "utf8"), /RUN bun install --ignore-scripts\nUSER bun/);
  // b: the glob is reported twice, no frozen install and the glob COPY itself
  assert.deepEqual(res.unresolved.map((u) => u.file), ["b/Dockerfile", "b/Dockerfile"]);
  assert.equal(dockerHits("a/Dockerfile", readFileSync(join(root, "a/Dockerfile"), "utf8")).length, 0);
});

test("Dockerfiles that do not build with the fix are named, so they leave the PR", async () => {
  const { dockerUnbuilt } = await import("../lib/fix-codescan.mjs");
  assert.deepEqual(dockerUnbuilt(["Dockerfile", "web/Dockerfile", "docs/gel.json"], () => {}), []);
  // web/Dockerfile builds from the repo root, not its own folder: still fine
  assert.deepEqual(dockerUnbuilt(["web/Dockerfile"], (f, ctx) => { if (ctx !== ".") throw new Error("COPY failed"); }), []);
  // one bad image does not hide the next one, and the reason comes from the Dockerfile's own folder
  const got = dockerUnbuilt(["a/Dockerfile", "b/Dockerfile", "c/Dockerfile"], (f, ctx) => {
    if (f !== "b/Dockerfile") throw Object.assign(new Error("x"), { stderr: `step 3\nerror: in ${ctx}` });
  });
  assert.deepEqual(got, [{ file: "a/Dockerfile", why: "error: in a" }, { file: "c/Dockerfile", why: "error: in c" }]);
});

test("html-sanitization: the fixed lines are clean, the tag strip is closed too", () => {
  const root = repo({ "src/a.ts": 'const c = (s) => s.replace(/\\|/g, "\\\\|");\nif (u.startsWith("https://x.example")) go();\nconst t = h.replace(/<[^>]+>/g, "");\n' });
  const res = fixCodeScan("html-sanitization", root, jsHits("src/a.ts", readFileSync(join(root, "src/a.ts"), "utf8")));
  assert.equal(res.fixed, 3);
  assert.equal(res.unresolved.length, 0);
  assert.equal(jsHits("src/a.ts", readFileSync(join(root, "src/a.ts"), "utf8")).length, 0);
});

test("docker-hardening: root declared on purpose, or needed for the Docker socket, is left alone", () => {
  const socket = "FROM oven/bun:1.4\n# drives the host through /var/run/docker.sock\nENTRYPOINT [\"flisk\"]\n";
  const declared = "FROM oven/bun:1.4\nUSER 0\nENTRYPOINT [\"flisk\"]\n";
  for (const text of [socket, declared, declared.replace("USER 0", "USER root:root")]) assert.equal(nonRootUser(text), null, text);
  assert.match(keepsRoot(socket), /Docker socket/);
  assert.match(keepsRoot(declared), /declares USER root/);
  // root in a build stage says nothing about the final image
  assert.match(nonRootUser("FROM node:22 AS b\nUSER root\nRUN x\nFROM node:22\nCMD [\"node\"]\n"), /USER node\nCMD/);
});

test("a test file is never rewritten: its strings are what the test proves", () => {
  const line = 'const t = h.replace(/<[^>]+>/g, "");\n';
  for (const file of ["tests/a.mjs", "src/a.test.ts"]) {
    const root = repo({ [file]: line });
    const res = fixCodeScan("html-sanitization", root, jsHits(file, line));
    assert.equal(res.fixed, 0, file);
    assert.equal(readFileSync(join(root, file), "utf8"), line);
  }
});
