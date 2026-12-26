// The autofix's fixer for stale-lockfile: Bun writes the lockfile again from package.json, with no install and no scripts
// (ADR 0071). package.json is never changed, and a lockfile that would still be behind is put back as it was.
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { staleIn } from "../guards/stale-lockfile/index.mjs";
import { parseJsonc } from "../guards/wrangler-observability/index.mjs";
import { lockfilesFor } from "./dependabot-alerts.mjs";
import { syncLock } from "./lock-sync.mjs";

const LOCAL = /^(?:workspace|file|link|portal|catalog):|^\.{0,2}\//;
// Bun deletes the lockfile of a package.json that asks for nothing
const EMPTY = "package.json asks for no packages any more: delete the lockfile, and the install that uses it";
const FORMAT = (text) => parseJsonc(text).lockfileVersion;

/**
 * A package.json entry that only makes sense inside the workspace, or undefined. `ours`: the names of this repository's own packages.
 * One asked for by a plain range ("^1.0.0") would come from the registry outside the workspace, where a stranger may own the name.
 */
const localDep = (pkg, ours) => ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"]
  .flatMap((kind) => Object.entries(pkg[kind] ?? {})).find(([dep, spec]) => LOCAL.test(spec) || ours.has(dep))?.[0];
const nameOf = (text) => { try { return JSON.parse(text).name; } catch { return undefined; } };

/** Writes the lockfile in `dir` again. Returns why it could not, or null. */
function relock(dir, alone, sync, ours) {
  const failed = "Bun could not write the lockfile again (a version that does not exist, a private registry, or no network)";
  if (!alone) return sync(dir, "bun") ? null : failed;
  // a workspace member with a lockfile of its own: run inside the workspace, Bun would write the root's lockfile instead
  const local = localDep(JSON.parse(readFileSync(join(dir, "package.json"), "utf8")), ours);
  if (local) return `${local} comes from the workspace, and this folder has a lockfile of its own: a person decides which lockfile it uses`;
  const solo = mkdtempSync(join(tmpdir(), "gel-lock-"));
  try {
    for (const f of ["package.json", "bun.lock", "bunfig.toml", ".npmrc"]) if (existsSync(join(dir, f))) copyFileSync(join(dir, f), join(solo, f));
    if (!sync(solo, "bun")) return failed;
    if (!existsSync(join(solo, "bun.lock"))) return EMPTY;
    copyFileSync(join(solo, "bun.lock"), join(dir, "bun.lock"));
    return null;
  } finally { rmSync(solo, { recursive: true, force: true }); }
}

export function fixStaleLockfile(root, findings, tracked, sync = syncLock) {
  const read = (f) => (existsSync(join(root, f)) ? readFileSync(join(root, f), "utf8") : null);
  const files = [], unresolved = [];
  const ours = new Set(tracked.filter((f) => /(^|\/)package\.json$/.test(f)).map((f) => nameOf(read(f))));
  for (const { file, line } of findings) {
    const dir = dirname(file) === "." ? "" : dirname(file), path = join(root, file), before = readFileSync(path);
    const alone = lockfilesFor(dir, (f) => existsSync(join(root, f)), read).some((l) => l.file === file && l.isolated);
    let why = relock(join(root, dir), alone, sync, ours);
    if (!why && read(file) === null) why = EMPTY;
    if (!why && FORMAT(read(file)) !== FORMAT(before.toString("utf8"))) why = "Bun would write it in a newer format, which the Bun this project uses may not read";
    if (!why && staleIn(file, read).length) why = "the new lockfile still differs from package.json";
    if (why) { writeFileSync(path, before); unresolved.push({ file, line, why }); } else files.push(file);
  }
  return { files, fixed: files.length, unresolved };
}
