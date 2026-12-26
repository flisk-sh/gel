// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
// Flags a bun.lock that was written for other dependencies than its package.json asks for now. A frozen install then stops
// ("lockfile had changes, but lockfile is frozen"), or installs what nobody reviewed. Dependabot raised @types/bun in
// services/billing/billing-api/package.json and left the bun.lock beside it alone (flisk-sh/flisk-saas-starter#54).
import { inWorkspace, lockfilesFor, workspacesOf } from "../../lib/dependabot-alerts.mjs";
import { parseJsonc } from "../wrangler-observability/index.mjs";

export const name = "stale-lockfile";
const KINDS = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"];
const SHOWN = 3;
const folder = (f) => (f.includes("/") ? f.slice(0, f.lastIndexOf("/")) : "");
const at = (...parts) => parts.filter(Boolean).join("/");
const parsed = (parse, text) => { try { return text == null ? null : parse(text); } catch { return null; } };
const isMap = (x) => x !== null && typeof x === "object" && !Array.isArray(x);

/** Pure: how package.json and its entry in the lockfile differ, one line per package. */
export function drift(pkg, entry) {
  const out = [];
  for (const kind of KINDS) {
    const asked = isMap(pkg[kind]) ? pkg[kind] : {}, locked = isMap(entry[kind]) ? entry[kind] : {};
    for (const dep of new Set([...Object.keys(asked), ...Object.keys(locked)])) {
      const [a, b] = [Object.hasOwn(asked, dep) ? asked[dep] : undefined, Object.hasOwn(locked, dep) ? locked[dep] : undefined];
      // Bun lists a package that is optional too under optionalDependencies alone at the root, and under both in a workspace folder
      if (a === b || (b === undefined && ["dependencies", "devDependencies"].includes(kind) && isMap(pkg.optionalDependencies) && Object.hasOwn(pkg.optionalDependencies, dep))) continue;
      if (a === undefined) out.push(`${dep} is gone from package.json`);
      else out.push(b === undefined ? `${dep} ${a} is not in the lockfile` : `${dep} is ${a}, the lockfile has ${b}`);
    }
  }
  return out;
}

/** True when the workspace root lists `rel` as a member and no "!" pattern takes it out again. */
function isMember(root, rel) {
  const globs = workspacesOf(root).filter((w) => typeof w === "string");
  return globs.some((w) => inWorkspace(w, rel)) && !globs.some((w) => w.startsWith("!") && inWorkspace(w.slice(1), rel));
}

/** Everything in one bun.lock that its package.json files no longer say. `folders`: workspace folders the caller knows of. */
export function staleIn(lockFile, read, folders = []) {
  const dir = folder(lockFile), lock = parsed(parseJsonc, read(lockFile));
  if (!isMap(lock?.workspaces)) return [];
  const root = parsed(JSON.parse, read(at(dir, "package.json"))), out = [];
  if (!isMap(root)) return [];
  for (const rel of new Set([...Object.keys(lock.workspaces), ...folders])) {
    if (rel.split("/").includes("..")) continue;
    const pkg = rel ? parsed(JSON.parse, read(at(dir, rel, "package.json"))) : root;
    if (!isMap(pkg)) continue;
    const entry = lock.workspaces[rel];
    if (isMap(entry)) out.push(...drift(pkg, entry).map((d) => (rel ? `${rel}: ${d}` : d)));
    // Bun skips a member without a name
    else if (pkg.name && isMember(root, rel)) out.push(`${rel} is a workspace the lockfile does not know`);
  }
  return out;
}

export function run({ files, read }) {
  const locks = new Map(); // bun.lock -> the workspace folders to look for in it
  const add = (file, rel) => locks.set(file, [...(locks.get(file) ?? []), ...(rel ? [rel] : [])]);
  const own = files.filter((f) => !/(^|\/)node_modules\//.test(f));
  for (const f of own.filter((x) => /(^|\/)bun\.lock$/.test(x))) add(f);
  // on a pull request `files` holds only what changed: a package.json that moved without its lockfile is the case to catch
  for (const f of own.filter((x) => /(^|\/)package\.json$/.test(x))) {
    const dir = folder(f);
    for (const l of lockfilesFor(dir, (p) => read(p) !== null, read)) if (l.tool === "bun") add(l.file, l.dir === dir ? "" : dir.slice(l.dir ? l.dir.length + 1 : 0));
  }
  const findings = [];
  for (const [file, folders] of locks) {
    const stale = staleIn(file, read, folders);
    if (!stale.length) continue;
    const more = stale.length > SHOWN ? `; and ${stale.length - SHOWN} more` : "";
    findings.push({ file, line: 1, message: `behind package.json: ${stale.slice(0, SHOWN).join("; ")}${more}. Run \`bun install --lockfile-only\` and commit it` });
  }
  return { pass: findings.length === 0, findings };
}
