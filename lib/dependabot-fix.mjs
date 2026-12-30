// Rewrites the lockfiles and package.json ranges of one cloned repo for its Dependabot alerts. The planning rules are pure, in
// lib/dependabot-alerts.mjs. Shared by the batch producer (lib/batch/dependabot-alerts.mjs) and scripts/dependabot-alerts.mjs.
// Nothing is installed and no package script runs.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ghBin } from "./org-pr.mjs";
import { stillVulnerableText, pipPins, pipNeeds, pipName, movePin, stillVulnerable, stillVulnerableGems, parentsHolding, rewriteManifest, lockfilesFor, lockBlocker } from "./dependabot-alerts.mjs";

const firstLine = (e) => String(e.stderr ?? e.message).split("\n")[0];
// an absolute path, so a planted npm earlier on PATH never runs (SonarCloud S4036)
export const NPM = process.env.NPM_BIN || ["/usr/local/bin/npm", "/usr/bin/npm", "/opt/homebrew/bin/npm"].find((p) => existsSync(p));
const BUN = process.env.BUN_BIN || [join(process.env.HOME ?? "/nonexistent", ".bun/bin/bun"), "/usr/local/bin/bun", "/usr/bin/bun", "/opt/homebrew/bin/bun"].find((p) => existsSync(p));
const BUNDLE = process.env.BUNDLE_BIN || ["/usr/local/bin/bundle", "/usr/bin/bundle", "/opt/homebrew/bin/bundle"].find((p) => existsSync(p));
const PNPM = process.env.PNPM_BIN || ["/usr/local/bin/pnpm", "/usr/bin/pnpm", "/opt/homebrew/bin/pnpm"].find((p) => existsSync(p));
const quiet = { stdio: ["ignore", "pipe", "pipe"] };
/**
 * Moves gems inside cwd/Gemfile.lock without installing them. Evaluating the Gemfile runs its Ruby code, so bundle gets a bare
 * environment: no GH_TOKEN, a throwaway HOME and GEM_HOME (where bundler may fetch the version the lockfile was made with).
 */
const bundleLock = (cwd, gems) => {
  if (!BUNDLE) throw new Error("bundle not found in /usr/local/bin, /usr/bin or /opt/homebrew/bin (set BUNDLE_BIN)");
  const home = mkdtempSync(join(tmpdir(), "gel-alerts-gem-"));
  try {
    const env = { PATH: process.env.PATH, HOME: home, GEM_HOME: join(home, "gems"), BUNDLE_USER_HOME: join(home, "bundle"), BUNDLE_GEMFILE: join(cwd, "Gemfile"), BUNDLE_FROZEN: "false", BUNDLE_DEPLOYMENT: "false" };
    return execFileSync(BUNDLE, ["lock", "--update", ...gems, "--conservative"], { cwd, env, ...quiet });
  } finally { rmSync(home, { recursive: true, force: true }); }
};
const pnpm = (cwd, ...args) => {
  if (!PNPM) throw new Error("pnpm not found in /usr/local/bin, /usr/bin or /opt/homebrew/bin (set PNPM_BIN)");
  const argv = [...args, "--lockfile-only", "--ignore-scripts"];
  try { return execFileSync(PNPM, argv, { cwd, ...quiet }); }
  catch (e) { // pnpm 12's own launcher has no shebang until its install script replaced it: only a shell runs it
    if (e.code !== "ENOEXEC") throw e;
    return execFileSync("/bin/sh", [PNPM, ...argv], { cwd, ...quiet });
  }
};

/** One release as PyPI describes it: { hashes, needs }. */
export async function pypi(name, version) {
  const r = await fetch(`https://pypi.org/pypi/${encodeURIComponent(name)}/${encodeURIComponent(version)}/json`, { signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`PyPI has no ${name} ${version} (HTTP ${r.status})`);
  const j = await r.json();
  return { hashes: j.urls.filter((u) => !u.yanked).map((u) => u.digests.sha256), needs: pipNeeds(j.info.requires_dist) };
}

/** Moves the pins of one requirements file. A hashed file must list every package pip installs, so a release that needs one it lacks is blocked. */
async function movePins(text, g, block, release) {
  let out = text;
  for (const name of stillVulnerableText("pip", text, g.packages)) {
    const patched = g.packages.get(name), pins = pipPins(text);
    try {
      const { hashes, needs } = await release(name, patched);
      if (!hashes.length) throw new Error(`${patched} has no file on PyPI that is not yanked`);
      const lacks = pins.get(pipName(name)).hashed ? needs.filter((n) => !pins.has(n)) : [];
      if (lacks.length) throw new Error(`${patched} also needs ${lacks.join(", ")}, which the hashed file does not pin`);
      out = movePin(out, name, patched, hashes);
    } catch (e) { block(name, g.lockPath, firstLine(e)); }
  }
  return out;
}

/** Regenerates one lockfile in cwd (its package.json already changed), without installing anything or running a script. */
const relock = (tool, cwd) => {
  if (tool === "npm") return execFileSync(NPM, ["install", "--package-lock-only", "--ignore-scripts", "--no-audit", "--no-fund"], { cwd, ...quiet });
  if (tool === "pnpm") return pnpm(cwd, "install", "--no-frozen-lockfile");
  if (!BUN) throw new Error("bun not found in ~/.bun/bin, /usr/local/bin, /usr/bin or /opt/homebrew/bin (set BUN_BIN)");
  return execFileSync(BUN, ["install", "--lockfile-only", "--ignore-scripts"], { cwd, ...quiet });
};
const npmUpdate = (cwd, names) => execFileSync(NPM, ["update", ...names, "--package-lock-only", "--ignore-scripts", "--no-audit", "--no-fund"], { cwd, ...quiet });
// The repository's own dependencies contradict each other, so npm writes no lockfile for any update. That is its owner's to repair, like a
// range that holds a package: the alert is listed. Every other failure of npm (the registry, the disk) still fails the run.
const unresolvable = (e) => /\bERESOLVE\b/.test(String(e.stderr ?? ""));
const UNRESOLVABLE = "npm update could not resolve this repository's own dependencies (ERESOLVE, a peer range conflicts)";
// What the package managers read to write a lockfile, at any depth (gitignore patterns). Nothing else is downloaded.
const MANIFESTS = ["package.json", "package-lock.json", "npm-shrinkwrap.json", ".npmrc", "bun.lock", "bun.lockb", "bunfig.toml", "pnpm-lock.yaml", "pnpm-workspace.yaml", ".pnpmfile.cjs", "yarn.lock", "*.patch", "Gemfile", "Gemfile.lock", "*.gemspec", "version.rb", ".ruby-version", ".tool-versions", "requirements*.txt"];

/**
 * Clones only the manifests of a repo's newest commit into dir. Not `gh repo clone`: on a fork it also fetches the whole upstream, which
 * for flisk-sh/extensions (20 GB) filled the disk and never ended. gh is the credential helper, so a private repo works too.
 */
export function cloneManifests(repo, dir, base) {
  const auth = ["-c", "credential.helper=", "-c", `credential.helper=!"${ghBin()}" auth git-credential`];
  const git = (...a) => execFileSync("/usr/bin/git", [...auth, ...a], { ...quiet, timeout: 300_000 });
  git("clone", "--depth", "1", "--branch", base, "--filter=blob:none", "--no-checkout", `https://github.com/${repo}.git`, dir);
  git("-C", dir, "sparse-checkout", "set", "--no-cone", ...MANIFESTS);
  git("-C", dir, "checkout");
}

/**
 * Applies the fixable groups of plan() to the clone at dir. block(name, path, why) is told every alert it could not move.
 * Returns { changed: [{ path, content }], fixed: groups that changed a file (each manifest group with locks) }.
 */
export async function fixRepo(dir, groups, block, { release = pypi } = {}) {
  if (!NPM) throw new Error("npm not found in /usr/local/bin, /usr/bin or /opt/homebrew/bin (set NPM_BIN)");
  const changed = [], fixed = [];
  fixed.push(...fixManifests(dir, block, groups.filter((x) => x.kind === "manifest")));
  for (const g of groups.filter((x) => x.kind === "pnpm" || x.kind === "pip")) {
    const file = join(dir, g.lockPath), before = readFileSync(file, "utf8");
    let after = before;
    if (g.kind === "pip") after = await movePins(before, g, block, release);
    else {
      try { pnpm(join(dir, g.dir), "update", ...g.packages.keys(), "--depth", "Infinity", "--no-save"); }
      catch (e) { for (const n of g.packages.keys()) block(n, g.lockPath, `pnpm update failed (${firstLine(e)})`); continue; }
      after = readFileSync(file, "utf8");
    }
    const left = stillVulnerableText(g.kind, after, g.packages);
    if (g.kind === "pnpm") for (const n of left) block(n, g.lockPath, "pnpm update could not reach the patched version (a range in its parent or an override holds it)");
    const kept = new Map([...g.packages].filter(([n]) => !left.includes(n)));
    if (after !== before && kept.size) { changed.push({ path: g.lockPath, content: after }); fixed.push({ ...g, packages: kept }); }
  }
  for (const g of groups.filter((x) => x.kind === "lock" || x.kind === "gemlock")) {
    const cwd = join(dir, g.dir), file = join(dir, g.lockPath), gem = g.kind === "gemlock";
    const before = readFileSync(file, "utf8");
    let after; // the lockfile once the update ran: read in both branches, used after them
    if (gem) {
      try { bundleLock(cwd, [...g.packages.keys()]); }
      catch (e) { for (const n of g.packages.keys()) { block(n, g.lockPath, `bundle lock could not update it (${firstLine(e)})`); } continue; }
      after = readFileSync(file, "utf8");
    } else {
      try { npmUpdate(cwd, [...g.packages.keys()]); }
      catch (e) { if (!unresolvable(e)) throw e; for (const n of g.packages.keys()) block(n, g.lockPath, UNRESOLVABLE); continue; }
      after = readFileSync(file, "utf8");
      let held = stillVulnerable(JSON.parse(after), g.packages);
      // a parent's own range can hold the child (socket.io 4.7 pins engine.io ~6.5): move the parents too, still within the manifest's ranges
      for (let depth = 0; held.length && depth < 3; depth++) {
        const parents = parentsHolding(JSON.parse(after), held);
        if (!parents.length) break;
        try { npmUpdate(cwd, [...g.packages.keys(), ...parents]); }
        catch (e) { if (!unresolvable(e)) throw e; break; } // what npm left of the first update stays
        const next = readFileSync(file, "utf8");
        if (next === after) break;
        after = next;
        held = stillVulnerable(JSON.parse(after), g.packages);
      }
    }
    const left = gem ? stillVulnerableGems(after, g.packages) : stillVulnerable(JSON.parse(after), g.packages);
    for (const n of left) { block(n, g.lockPath, gem ? "bundle lock --conservative could not reach the patched version (a Gemfile requirement or a gem it shares holds it)" : "npm update could not reach the patched version (a range in its parent holds it)"); }
    const kept = new Map([...g.packages].filter(([n]) => !left.includes(n)));
    if (after !== before && kept.size) { changed.push({ path: g.lockPath, content: after }); fixed.push({ ...g, packages: kept }); }
  }
  for (const g of fixed.filter((x) => x.kind === "manifest")) for (const f of [g.lockPath, ...g.locks]) if (!changed.some((c) => c.path === f)) changed.push({ path: f, content: readFileSync(join(dir, f), "utf8") });
  return { changed, fixed };
}

/**
 * Raises the ranges of the manifest groups of one cloned repo and regenerates every lockfile they touch. A group whose lockfile cannot be
 * regenerated (pnpm, yarn, bun.lockb, or the tool failed) has its alerts blocked with the reason; then every file is put back and the rest
 * are tried again, so no package.json is left out of step with a lockfile it shares. Returns the changed groups, each with locks: the
 * lockfiles it changed.
 */
function fixManifests(dir, block, groups) {
  const at = (f) => join(dir, f);
  const exists = (f) => existsSync(at(f)), read = (f) => readFileSync(at(f), "utf8");
  const blockGroup = (g, why) => { for (const n of g.packages.keys()) block(n, g.lockPath, why); };
  const saved = new Map(); // path -> text before this job touched it
  let live = [];
  for (const g of groups) {
    const lockList = lockfilesFor(g.dir, exists, read);
    const why = lockList.map(lockBlocker).find(Boolean);
    if (why) blockGroup(g, `${why}, so its range is not raised`);
    else { for (const f of [g.lockPath, ...lockList.map((l) => l.file)]) if (!saved.has(f)) saved.set(f, read(f)); live.push({ ...g, lockList }); }
  }
  while (live.length) {
    for (const [f, text] of saved) writeFileSync(at(f), text);
    for (const g of live) writeFileSync(at(g.lockPath), rewriteManifest(read(g.lockPath), g.ranges));
    const errors = new Map(); // lockfile path -> why it could not be regenerated
    for (const l of new Map(live.flatMap((g) => g.lockList).map((l) => [l.file, l])).values()) {
      try {
        if (!l.isolated) relock(l.tool, at(l.dir));
        else { // a workspace member with a lockfile of its own: regenerate that one as a lone project, apart from the workspace
          const solo = mkdtempSync(join(tmpdir(), "gel-alerts-solo-"));
          try {
            const name = l.file.split("/").pop();
            copyFileSync(at(join(l.dir, "package.json")), join(solo, "package.json"));
            copyFileSync(at(l.file), join(solo, name));
            relock(l.tool, solo);
            copyFileSync(join(solo, name), at(l.file));
          } finally { rmSync(solo, { recursive: true, force: true }); }
        }
      } catch (e) { errors.set(l.file, firstLine(e)); }
    }
    const failed = live.filter((g) => g.lockList.some((l) => errors.has(l.file)));
    if (!failed.length) return live.map((g) => ({ ...g, locks: g.lockList.map((l) => l.file).filter((f) => read(f) !== saved.get(f)) }));
    for (const g of failed) { const l = g.lockList.find((x) => errors.has(x.file)); blockGroup(g, `${l.tool} could not regenerate ${l.file} after the range change (${errors.get(l.file)})`); }
    live = live.filter((g) => !failed.includes(g));
  }
  for (const [f, text] of saved) writeFileSync(at(f), text);
  return [];
}
