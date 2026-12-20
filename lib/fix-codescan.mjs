// Fixers for the code-scanning alerts GEL can rewrite with a rule, no model (the alerts SonarCloud and CodeQL raise in the org):
//   install-ignore-scripts  githubactions:S6505   add `--ignore-scripts` to a workflow install
//   frozen-install          githubactions:S8543   `bun install` -> `bun install --frozen-lockfile`, bare `npm install` -> `npm ci`
//   docker-hardening       docker:S6505, docker:S8543, docker:S6471   the same two in a `RUN`, and `USER bun|node|deno` before CMD
//   html-sanitization         js/incomplete-sanitization            escape the backslash first: `.replace(/\\/g, "\\\\")`
//                           js/incomplete-url-substring-sanitization  `.startsWith("https://host")` -> `.startsWith("https://host/")`
//                           js/incomplete-multi-character-sanitization  `.replace(/<[^>]+>/g, "")` -> `.split("<").map(...).join("")`, keeping a `<` that opens no tag
// Each edits only the line a guard names and returns null for what it cannot prove safe; the guards then decide if it is better.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { backslashEscape, ESCAPE } from "../guards/html-sanitization/index.mjs";
import { isTestPath } from "./fs.mjs";


// The user an official image already has: the fixer switches to it. Others are left to a person.
const IMAGE_USER = [[/^(?:docker\.io\/)?oven\/bun(?::|@|$)/, "bun"], [/^(?:docker\.io\/)?(?:library\/)?node(?::|@|$)/, "node"], [/^(?:docker\.io\/)?denoland\/deno(?::|@|$)/, "deno"]];
// a startsWith() of an http(s) origin with nothing after the host
const URL_CHECK = /\.(startsWith)\(\s*(["'`])(https?:\/\/[a-z0-9.-]+\.[a-z]+)\2\s*\)/i;

// Instructions with their first line number: [{ line, op, text }], continuation lines joined with a space.
export function instructions(text) {
  const out = [];
  let cur = null;
  text.split("\n").forEach((raw, i) => {
    if (!cur && (/^\s*#/.test(raw) || !raw.trim())) return;
    const body = raw.replace(/\\\s*$/, "");
    if (cur) cur.text += " " + body.trim(); else cur = { line: i + 1, op: (/^\s*(\w+)/.exec(raw)?.[1] ?? "").toUpperCase(), text: body.trim() };
    if (!/\\\s*$/.test(raw)) { out.push(cur); cur = null; }
  });
  if (cur) out.push(cur);
  return out;
}

// The install command on a line: `bun install`, `npm ci`, `pnpm i`, `yarn` or `yarn install`. Not `npm install <pkg>` for frozen.
const VERB = /(^|[\s;&|(`'"])(bun\s+(?:install|i)|npm\s+(?:ci|install|i)|pnpm\s+(?:install|i)|yarn(?:\s+install)?)(?=\s|$|[;&|)`'"])/;
// what follows the verb up to the end of that command (`&&`, `;`, `|`, a closing quote or the line end)
const argsAfter = (line, end) => /^[^;&|)`'"\n]*/.exec(line.slice(end))[0];

export function addIgnoreScripts(line) {
  const m = VERB.exec(line);
  if (!m || /--ignore-scripts/.test(argsAfter(line, m.index + m[0].length)) || /\s(?:-g|--global)(?=\s|$)/.test(line)) return null;
  const end = m.index + m[0].length;
  return `${line.slice(0, end)} --ignore-scripts${line.slice(end)}`;
}

// Every install on a shell line (`a || bun install`), each with --ignore-scripts.
export function addIgnoreScriptsAll(line) {
  const parts = line.split(/(&&|\|\||;|\|)/);
  const next = parts.map((p) => addIgnoreScripts(p) ?? p).join("");
  return next === line ? null : next;
}

// `curl -fsSL https://...` -> `curl --proto =https -fsSL https://...`, only when every URL the command names is literal
// https (a variable could hold http). Unquoted, so it is safe inside either kind of quotes.
export function curlHttpsOnly(line) {
  if (/--proto\b|\bhttp:\/\//.test(line) || !/\bcurl\s+-/.test(line)) return null;
  const calls = line.split(/&&|\|\||;|\|/).filter((c) => /\bcurl\s+-/.test(c));
  if (calls.length !== 1 || !/https:\/\//.test(calls[0]) || /(?:^|\s)["']?\$[\w{(]/.test(calls[0].slice(calls[0].indexOf("curl")))) return null;
  return line.replace(/\bcurl(\s+-)/, "curl --proto =https$1");
}

// locks: which lockfiles the install can see ({ bun, npm, pnpm, yarn }: true). Returns null when it cannot freeze safely.
export function freezeInstall(line, locks) {
  const m = VERB.exec(line);
  if (!m) return null;
  const end = m.index + m[0].length;
  const rest = argsAfter(line, end);
  if (/--frozen-lockfile|--immutable|--locked/.test(rest) || /^npm\s+ci/.test(m[2])) return null;
  // a package name after the verb adds a dependency: that is not an install from the lockfile, a person decides
  if (rest.split(/\s+/).some((w) => w && !w.startsWith("-"))) return null;
  const tool = m[2].split(/\s+/)[0];
  if (!locks[tool]) return null;
  if (tool === "npm") return `${line.slice(0, m.index + m[1].length)}npm ci${line.slice(end)}`;
  return `${line.slice(0, end)} --frozen-lockfile${line.slice(end)}`;
}

const LOCK_FILES = { bun: ["bun.lock", "bun.lockb"], npm: ["package-lock.json", "npm-shrinkwrap.json"], pnpm: ["pnpm-lock.yaml"], yarn: ["yarn.lock"] };
// lockfiles at the repo root or next to any package.json the tree has (a workflow may cd into it)
// A frozen install fails when the lockfile is behind package.json (flisk-sh/readme-score: bun.lock held biome ^2.6.7, package.json
// said ^2.6.11), so the fix would turn a green CI red. Ask the tool itself: bun and npm both check without installing.
const SYNC_CHECK = { bun: ["bun", ["install", "--frozen-lockfile", "--ignore-scripts", "--dry-run"]], npm: ["npm", ["ci", "--dry-run", "--ignore-scripts"]] };
export function lockInSync(dir, tool, run = spawnSync) {
  const c = SYNC_CHECK[tool];
  if (!c) return true;
  const r = run(c[0], c[1], { cwd: dir, encoding: "utf8", timeout: 180_000, env: { PATH: process.env.PATH, HOME: process.env.HOME } });
  return r.error ? true : r.status === 0; // tool missing or timed out: cannot tell, the PR's own CI will
}
// A lockfile behind package.json is the repo's own bug, and a frozen install only shows it: left alone, the install fix
// never lands (flisk-sh/flisk-template-launch#58 stayed red; readme-score#137 had its bun.lock synced by hand). So the fix
// regenerates the lockfile from package.json, with no install and no scripts, and the PR carries it; the repo's CI judges it.
const SYNC_FIX = { bun: ["bun", ["install", "--lockfile-only", "--ignore-scripts"]], npm: ["npm", ["install", "--package-lock-only", "--ignore-scripts", "--no-audit", "--no-fund"]] };
export function syncLock(dir, tool, run = spawnSync) {
  const c = SYNC_FIX[tool];
  if (!c) return false;
  const r = run(c[0], c[1], { cwd: dir, encoding: "utf8", timeout: 300_000, env: { PATH: process.env.PATH, HOME: process.env.HOME } });
  return !r.error && r.status === 0;
}
// sync(dir, tool) regenerates an out-of-date lockfile; each one it fixed goes into `synced` as [path, bytes before], so the
// caller can keep it in the PR or put it back.
export function repoLocks(root, files = [], verify = lockInSync, sync = null, synced = []) {
  const dirs = new Set(["", ...files.filter((f) => /(^|\/)package\.json$/.test(f)).map((f) => (f.includes("/") ? dirname(f) + "/" : ""))]);
  return Object.fromEntries(Object.entries(LOCK_FILES).map(([t, names]) => {
    const withLock = [...dirs].filter((d) => names.some((n) => existsSync(join(root, d + n))));
    return [t, withLock.length > 0 && withLock.every((d) => {
      if (verify(join(root, d), t)) return true;
      if (!sync) return false;
      const saved = names.filter((n) => existsSync(join(root, d + n))).map((n) => [d + n, readFileSync(join(root, d + n))]);
      if (sync(join(root, d), t) && verify(join(root, d), t)) { synced.push(...saved); return true; }
      for (const [f, bytes] of saved) writeFileSync(join(root, f), bytes);
      return false;
    })];
  }));
}

// Dockerfile: the lockfiles a `COPY` brings into the stage before line `upTo`, by exact name (a glob like `bun.lock*` may copy nothing)
function copiedLocks(ins, upTo) {
  let start = 0;
  ins.forEach((i, k) => { if (i.op === "FROM" && i.line <= upTo) start = k; });
  const copied = ins.slice(start).filter((i) => (i.op === "COPY" || i.op === "ADD") && i.line < upTo).flatMap((i) => i.text.split(/\s+/).slice(1));
  return Object.fromEntries(Object.entries(LOCK_FILES).map(([t, names]) => [t, copied.some((w) => names.includes(w.slice(w.lastIndexOf("/") + 1)))]));
}

// `COPY package.json bun.lock* ./` -> the lockfile by name, or nothing when the folder has none (S6470). Only for a
// COPY that takes package.json from a Dockerfile's own folder; `.` and other globs stay for a person.
export function explicitLockCopy(line, dir) {
  if (!/^\s*COPY\s/i.test(line) || !/\spackage\.json\s/.test(line) || /--from=/.test(line) || !existsSync(join(dir, "package.json"))) return null;
  const next = line.replace(/\s(bun\.lock|package-lock|yarn\.lock|pnpm-lock)(\.yaml|\.json)?\*(?=\s)/, (_, name, ext = "") => {
    const found = [name + ext, ...(name === "bun.lock" ? ["bun.lockb"] : [])].filter((f) => existsSync(join(dir, f)));
    return found.map((f) => ` ${f}`).join("");
  });
  return next === line ? null : next;
}

const TEST_FILE = /(^|\/)(tests?|__tests__|e2e)\/|\.(test|spec)\.\w+$/;
const LEFT_OUT = new Set(["test", "tests", "__tests__", "e2e", "node_modules"]);
// `COPY . .` -> the tracked files and folders next to the Dockerfile, without tests and dot files (S6470). Only for a
// small package in its own folder; at the repo root the list is too long to keep right. The docker build gate proves it.
export function explicitCopy(line, dir, files) {
  if (dir === "." || !/^COPY\s+\.\s+\.\/?$/.test(line.trimEnd()) || !files.includes(`${dir}/package.json`)) return null;
  const top = new Map();
  for (const f of files.filter((x) => x.startsWith(`${dir}/`))) {
    const [name, ...rest] = f.slice(dir.length + 1).split("/");
    if (!LEFT_OUT.has(name) && !/^(?:\.|Dockerfile)/.test(name) && !/\s/.test(name)) top.set(name, rest.length > 0);
  }
  const loose = [...top].filter(([, isDir]) => !isDir).map(([n]) => n);
  const dirs = [...top].filter(([, isDir]) => isDir).map(([n]) => n);
  if (!top.size || top.size > 12) return null;
  return [...(loose.length ? [`COPY ${loose.join(" ")} ./`] : []), ...dirs.map((d) => `COPY ${d} ./${d}`)].join("\n");
}

// Root on purpose: the final stage names it, or the image drives the mounted Docker socket, which a fixed non-root user
// cannot open (flisk-cli scripts/release/flisk-image.Dockerfile). Returns why, or null when a USER may be added.
export function keepsRoot(text) {
  if (/\bdocker\.sock\b/.test(text)) return "it uses the Docker socket, which needs root";
  const ins = instructions(text);
  const from = ins.filter((i) => i.op === "FROM").pop();
  const declared = ins.some((i) => i.line > (from?.line ?? 0) && i.op === "USER" && /^\s*USER\s+(?:root|0)(?::\S*)?\s*$/i.test(i.text));
  return declared ? "its Dockerfile declares USER root" : null;
}

export function nonRootUser(text) {
  if (keepsRoot(text)) return null;
  const ins = instructions(text);
  const from = ins.filter((i) => i.op === "FROM").pop();
  if (!from) return null;
  const image = from.text.split(/\s+/).slice(1).find((w) => !w.startsWith("--")) ?? "";
  const user = IMAGE_USER.find(([re]) => re.test(image))?.[1];
  if (!user) return null;
  const stage = ins.filter((i) => i.line > from.line);
  const cmd = stage.find((i) => i.op === "CMD" || i.op === "ENTRYPOINT");
  // a USER the stage already sets is a choice someone made (the flisk CLI image needs root for the Docker socket)
  if (stage.some((i) => i.op === "USER")) return null;
  // after the last RUN, so every build step still runs as root; and only when no RUN comes after the start command
  if (!cmd || stage.some((i) => i.op === "RUN" && i.line > cmd.line)) return null;
  const lines = text.split("\n");
  lines.splice(cmd.line - 1, 0, `USER ${user}`);
  return lines.join("\n");
}

export function escapeBackslashFirst(line) {
  const e = ESCAPE.exec(line);
  if (!backslashEscape(e)) return null;
  return `${line.slice(0, e.index)}.replace(/\\\\/g, "\\\\\\\\")${line.slice(e.index)}`;
}

export function urlWithSlash(line) {
  const u = URL_CHECK.exec(line);
  if (!u || u[1] !== "startsWith") return null; // includes / endsWith / indexOf need a URL parse: a person rewrites them
  const at = u.index + u[0].indexOf(u[3]) + u[3].length;
  return `${line.slice(0, at)}/${line.slice(at)}`;
}

// CodeQL flags any regex that strips tags in one pass (citable alert 28 rejected an added `|<`), so no regex: split at
// every `<`, drop up to the next `>`. A `<` before a space, a digit, `=` or `-` opens no tag and stays (`in < 5 minutes`);
// every other one goes, so no `<` followed by a tag name can come out.
export function stripEveryTag(line) {
  const next = line.replace(/\.replace(?:All)?\(\s*\/<\[\^>\][*+]>(?:\|<)?\/g\s*,\s*(["'])(\s*)\1\s*\)/, (_, q, sep) => {
    const tag = `${sep ? `${q}${sep}${q} + ` : ""}part.slice(part.indexOf(">") + 1)`;
    return `.split("<").map((part, i) => (!i ? part : /^[\\s\\d=-]/.test(part) ? "<" + part : ${tag})).join("")`;
  });
  return next === line ? null : next;
}

const WHY = {
  "install-ignore-scripts": "only installs get --ignore-scripts; an unpinned npx/bunx needs a version a person picks",
  "frozen-install": "no lockfile for this tool, a lockfile that is out of date with package.json (a frozen install would fail), or the line adds a named package",
  "curl-https-only": "the URL is not a literal https:// address",
  "shell-install-scripts": "the install is not on the line the guard named",
  "docker-hardening": "no lockfile is copied into the stage by exact name, the image has no known non-root user, or the stage sets its own USER",
  "html-sanitization": "needs a URL parse or a loop, not a one-line rewrite",
};

// findings: the guard's findings ({ file, line, message }). Returns { files, fixed, unresolved }.
// A test or fixture file holds bad code on purpose, as input for the test: "fixing" it changes what the test checks (#303
// rewrote tests/fix-codescan.test.mjs this way and turned main's selftest red). Its findings are left for a person.
export const isTestFile = (file) => /(^|\/)(tests?|__tests__|spec|fixtures?)\//.test(file) || /\.(test|spec)\.[cm]?[jt]sx?$/.test(file);

// What Vite's own templates put in src/vite-env.d.ts: the types of import.meta.env and asset imports.
export const VITE_ENV = '/// <reference types="vite/client" />\n';

export function fixCodeScan(guard, root, findings, files = [], opts = {}) {
  const byFile = new Map();
  const changedFiles = [], unresolved = [];
  for (const f of findings) {
    if (isTestFile(f.file)) unresolved.push({ file: f.file, line: f.line, why: "a test file: its code is test input, not fixed by GEL" });
    else byFile.set(f.file, [...(byFile.get(f.file) ?? []), f]);
  }
  // install-ignore-scripts freezes the same line too where it can (S8543 next to S6505), so two PRs never edit one line
  const synced = [];
  const locks = guard === "frozen-install" || guard === "install-ignore-scripts" ? repoLocks(root, files, opts.verify, opts.sync === undefined ? syncLock : opts.sync, synced) : null;
  let fixed = 0;
  // vite-client-types names the file that is missing: write it, never touch one that exists
  if (guard === "vite-client-types") {
    for (const file of byFile.keys()) {
      const path = join(root, file);
      if (!/(^|\/)vite-env\.d\.ts$/.test(file) || existsSync(path)) { unresolved.push({ file, line: 1, why: "the file exists: check its vite/client reference by hand" }); continue; }
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, VITE_ENV);
      changedFiles.push(file);
      fixed++;
    }
    return { files: changedFiles, fixed, unresolved };
  }
  for (const [file, list] of byFile) {
    // a test's strings are inputs and expected outputs: rewriting one changes what the test proves (flisk-sh/gel#303)
    if (guard === "html-sanitization" && TEST_FILE.test(file)) {
      unresolved.push(...list.map((f) => ({ file, line: f.line, why: `${f.message}: a test file is left as written` })));
      continue;
    }
    // A test's string literals are fixtures that show the guard a bad line on purpose: rewriting them breaks the test
    // (flisk-sh/gel#303 did), so a person decides.
    if (isTestPath(file)) { for (const f of list) unresolved.push({ file, line: f.line, why: "a test file: its lines are fixtures, so a person decides" }); continue; }
    const path = join(root, file);
    let text;
    try { text = readFileSync(path, "utf8"); } catch { continue; }
    const original = text;
    // the USER line shifts every line after it, so the line edits go first and the USER insert last
    let wantUser = false;
    const lines = text.split("\n");
    const ins = guard === "docker-hardening" ? instructions(text) : null;
    for (const f of list) {
      if (guard === "docker-hardening" && /S6471/.test(f.message)) { wantUser = true; continue; }
      if (guard === "frozen-install" && /lockfile next to it/.test(f.message)) { unresolved.push({ file, line: f.line, why: f.message }); continue; }
      const i = f.line - 1;
      const line = lines[i];
      let next = null;
      if (guard === "install-ignore-scripts") { next = /S6505/.test(f.message) ? addIgnoreScripts(line) : null; if (next != null) next = freezeInstall(next, locks) ?? next; }
      else if (guard === "curl-https-only") next = curlHttpsOnly(line);
      else if (guard === "shell-install-scripts") next = addIgnoreScriptsAll(line);
      else if (guard === "frozen-install") next = freezeInstall(line, locks);
      else if (guard === "docker-hardening" && /S6470/.test(f.message)) next = explicitLockCopy(line, dirname(path)) ?? explicitCopy(line, dirname(file), files);
      else if (guard === "docker-hardening") {
        // a RUN may continue over lines with `\`: edit the first of its lines that holds the install
        const rewrite = (l) => (/S6505/.test(f.message) ? addIgnoreScripts(l) : /frozen lockfile/.test(f.message) ? freezeInstall(l, copiedLocks(ins, f.line)) : null);
        for (let k = i; k < lines.length; k++) {
          const n = rewrite(lines[k]);
          if (n != null) { next = n; lines[k] = n; break; }
          if (!/\\\s*$/.test(lines[k])) break;
        }
        if (next != null) { fixed++; continue; }
      } else if (guard === "html-sanitization") next = /incomplete-sanitization\)/.test(f.message) ? escapeBackslashFirst(line) : /url-substring/.test(f.message) ? urlWithSlash(line) : /one-pass/.test(f.message) ? stripEveryTag(line) : null;
      if (next == null || next === line) { unresolved.push({ file, line: f.line, why: `${f.message}: ${WHY[guard]}` }); continue; }
      lines[i] = next; fixed++;
    }
    text = lines.join("\n");
    if (wantUser) {
      const withUser = nonRootUser(text);
      if (withUser) { text = withUser; fixed++; } else unresolved.push({ file, line: list.find((f) => /S6471/.test(f.message)).line, why: `runs as root: ${keepsRoot(text) ?? WHY[guard]}` });
    }
    if (text !== original) { writeFileSync(path, text); changedFiles.push(file); }
  }
  // a synced lockfile goes into the PR only with the frozen line that needs it; otherwise it is put back as it was
  for (const [f, bytes] of synced) {
    if (fixed && !readFileSync(join(root, f)).equals(bytes)) changedFiles.push(f);
    else writeFileSync(join(root, f), bytes);
  }
  return { files: changedFiles, fixed, unresolved };
}

/**
 * Which changed Dockerfiles do not build with the fix? A docker-hardening PR merges itself, so those are taken out of it
 * (and listed for a person) rather than holding back every other file. The context a Dockerfile is meant for is unknown,
 * so it is tried in its own folder, then the repo root (both are common). `build(file, context)` runs `docker build` and
 * throws on a failure. `why` is from the first try: from the root a folder's Dockerfile only says a file is missing.
 */
export function dockerUnbuilt(files, build) {
  const out = [];
  for (const f of files.filter((x) => !x.endsWith(".json"))) {
    const dir = f.includes("/") ? f.slice(0, f.lastIndexOf("/")) : ".";
    let ok = false, why = "";
    for (const ctx of [...new Set([dir, "."])]) {
      try { build(f, ctx); ok = true; break; } catch (e) { why ||= String(e?.stderr || e?.message || e).trim().split("\n").filter(Boolean).pop() ?? ""; }
    }
    if (!ok) out.push({ file: f, why: why.slice(0, 160) });
  }
  return out;
}

/**
 * Take every changed image that does not build out of the fix. `restore(file)` puts the old content back, and the old
 * one is built too: `broke` is true when it built, so the fix is at fault. An image that fails both ways is the repo's
 * own breakage, which no rewrite rule can clear.
 */
export function dockerLeaveOut(files, build, restore) {
  return dockerUnbuilt(files, build).map(({ file, why }) => {
    restore(file);
    return { file, why, broke: dockerUnbuilt([file], build).length === 0 };
  });
}
