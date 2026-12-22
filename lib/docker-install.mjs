// The docker-hardening rules that need more than the line itself (ADR 0019): tools installed in a RUN, a damaged bun.lock
// hash, and an image that already failed to build before the fix.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { hitsFor } from "../guards/docker-hardening/index.mjs";
import { addIgnoreScripts, fixCodeScan, instructions } from "./fix-codescan.mjs";

const PACKAGE = /^(?:@[\w.-]+\/)?[\w][\w.-]*(?:@[\w.^~-]+)?$/;

/** Does the registry list a preinstall, install or postinstall script for `spec`? null when it gives no answer. */
export function npmHasInstallScript(spec, run = spawnSync) {
  const r = run("npm", ["view", spec, "name", "scripts", "--json"], { encoding: "utf8", timeout: 60_000 }); // NOSONAR S4036: the npm on PATH, like npmLatest
  if (r.status !== 0) return null;
  try {
    const found = [JSON.parse(r.stdout)].flat(); // a range gives one entry per version
    if (!found.length || found.some((v) => !v?.name)) return null;
    return found.some((v) => ["preinstall", "install", "postinstall"].some((k) => v.scripts?.[k]));
  } catch { return null; }
}

// Flags are skipped and the rest must read as package names: the value of a flag (`--prefix /opt`) does not, so such a line is left.
const packagesIn = (words) => {
  const names = words.filter((w) => w && !w.startsWith("-"));
  return names.length && names.every((n) => PACKAGE.test(n)) ? names : null;
};

/** `npm install -g tool` and `npx --yes tool` with --ignore-scripts, when no named package needs its install script. */
export function quietTool(line, hasScript = npmHasInstallScript) {
  const parts = line.split(/(&&|\|\||;|\|)/);
  const next = parts.map((part) => {
    if (/--ignore-scripts/.test(part)) return part;
    const end = part.trim();
    const text = end.endsWith("\\") ? end.slice(0, -1).trim() : end;
    const npx = /(?:^|\s)npx\s+((?:-[\w-]+\s+)*)(\S+)/.exec(text);
    if (npx && /(?:^|\s)(?:--yes|-y)\s/.test(npx[1])) {
      const names = packagesIn([npx[2]]);
      return names && hasScript(names[0]) === false ? part.replace(/(^|\s)npx(?=\s)/, "$1npx --ignore-scripts") : part;
    }
    const install = /(?:^|\s)(?:npm|pnpm|bun)\s+(?:install|i)\s+(.*)$/.exec(text);
    if (!install || !/(?:^|\s)(?:-g|--global)(?=\s|$)/.test(install[1])) return part;
    const names = packagesIn(install[1].split(/\s+/));
    return names?.every((n) => hasScript(n) === false) ? addIgnoreScripts(part, { global: true }) ?? part : part;
  }).join("");
  return next === line ? null : next;
}

const validDigest = (hash) => {
  const b64 = hash.slice("sha512-".length);
  return /^[A-Za-z0-9+/]+={0,2}$/.test(b64) && b64.length % 4 === 0 && Buffer.from(b64, "base64").length === 64;
};
export function npmIntegrity(spec, run = spawnSync) {
  const r = run("npm", ["view", spec, "dist.integrity"], { encoding: "utf8", timeout: 60_000 }); // NOSONAR S4036: the npm on PATH, like npmLatest
  return r.status === 0 ? String(r.stdout).trim() : null;
}

/** bun.lock text with each hash that is no digest replaced by the registry's, or null when there is nothing (safe) to repair. */
export function repairLockHashes(text, integrity = npmIntegrity) {
  const next = text.replace(/^(\s*"[^"]+": \["((?:@[^"@/]+\/)?[^"@/]+@\d[^"]*)".*")(sha512-[^"]*)("\],?)$/gm, (all, head, spec, hash, tail) => {
    if (validDigest(hash)) return all;
    const right = integrity(spec);
    return right?.startsWith("sha512-") && validDigest(right) ? head + right + tail : all;
  });
  return next === text ? null : next;
}
export function repairLocks(root, files, integrity = npmIntegrity) {
  return files.filter((f) => /(^|\/)bun\.lock$/.test(f)).filter((f) => {
    const next = repairLockHashes(readFileSync(join(root, f), "utf8"), integrity);
    if (next) writeFileSync(join(root, f), next);
    return next !== null;
  });
}

const squash = (s) => s.replace(/\s+/g, " ").trim();
/** The RUN a `docker build` error names: { line, command }, or null when it names none or more than one fits. */
export function failedRun(error, text) {
  const named = /process "\/bin\/sh -c ((?:[^"\\]|\\.)*)" did not complete/.exec(error)?.[1];
  if (!named) return null;
  const command = squash(named.replace(/\\(["\\])/g, "$1"));
  const at = instructions(text).filter((i) => i.op === "RUN" && squash(i.text.replace(/^\s*RUN\s/i, "")) === command);
  return at.length === 1 ? { line: at[0].line, command } : null;
}

/**
 * An image that fails with the fix and without it: keep the installs the build ran before it stopped. The file must hold the old
 * text. `build(file, context)` throws on a failure. Returns the RUN it stops at when the file keeps the fix, else null (old text back).
 */
export function keepProvenInstalls(root, file, build, opts = {}) {
  const path = join(root, file);
  const old = readFileSync(path, "utf8");
  if (instructions(old).filter((i) => i.op === "FROM").length !== 1) return null;
  const dir = file.includes("/") ? file.slice(0, file.lastIndexOf("/")) : ".";
  const stop = (ctx) => { try { build(file, ctx); return null; } catch (e) { return failedRun(String(e?.stderr || e?.message || e), readFileSync(path, "utf8")); } };
  for (const ctx of new Set([dir, "."])) {
    const before = stop(ctx);
    if (!before) continue;
    const installs = hitsFor(file, old).filter((h) => /S6505/.test(h.message) && h.line < before.line);
    if (!installs.length || !fixCodeScan("docker-hardening", root, installs, [], opts).files.length) return null;
    const after = stop(ctx);
    if (after?.command === before.command) return after.command;
    writeFileSync(path, old);
  }
  return null;
}
