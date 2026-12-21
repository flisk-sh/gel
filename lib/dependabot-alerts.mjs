// Pure logic of the Dependabot-alert fleet job (scripts/dependabot-alerts.mjs). No node imports.
// A Dependabot alert with a patched version, in an npm lockfile, is fixed by moving that package inside the lockfile (npm update
// --package-lock-only). Anything else is reported with the reason, so an alert never sits open without an explanation.

export const BRANCH = "gel/dependabot-alert"; // the script holds the same literal (tests/fleet-pr.test.mjs reads it there)
const SEVERITY = { critical: 4, high: 3, moderate: 2, medium: 2, low: 1 };

/** [a, b, c] of "1.2.3" (a prerelease or build suffix is ignored). */
export const parseVersion = (v) => String(v ?? "").replace(/^v/, "").split(/[-+]/)[0].split(".").map((n) => Number.parseInt(n, 10) || 0);

/** True when version a is lower than version b. */
export function lower(a, b) {
  const x = parseVersion(a), y = parseVersion(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] ?? 0) - (y[i] ?? 0); if (d) return d < 0; }
  return false;
}

/** The directory of a manifest path ("a/b/package-lock.json" -> "a/b", "package-lock.json" -> ""). */
export const dirOf = (path) => path.split("/").slice(0, -1).join("/");

/**
 * Why an alert cannot be fixed by a lockfile update, or null when it can.
 * alert: one item of the Dependabot alerts API. lock: the parsed package-lock.json of its manifest, or null when unreadable.
 */
export function blocker(alert, lock, lockNextTo = null) {
  const m = alert.dependency?.manifest_path ?? "";
  const patched = alert.security_vulnerability?.first_patched_version?.identifier;
  const name = alert.security_vulnerability?.package?.name ?? alert.dependency?.package?.name;
  if (/(^|\/)package\.json$/.test(m)) return manifestBlocker(alert, lock, lockNextTo);
  if (!/(^|\/)package-lock\.json$/.test(m)) return `${m || "its manifest"} is not an npm package.json or package-lock.json`;
  if (!patched) return "no patched version exists yet";
  if (!name) return "the alert names no package";
  if (!lock) return "the lockfile could not be read";
  const entries = Object.entries(lock.packages ?? {}).filter(([p]) => p === `node_modules/${name}` || p.endsWith(`/node_modules/${name}`));
  if (!entries.length) return `${name} is not in the lockfile any more`;
  const vulnerable = entries.filter(([, e]) => lower(e.version, patched));
  if (!vulnerable.length) return null; // already patched in the lockfile: a re-run of the scan closes it
  if (vulnerable.some(([, e]) => e.inBundle)) return `${name} is bundled inside another package (inBundle), so no lockfile change can move it: it needs a new release of that package`;
  return null;
}

// The dependency sections of a package.json, in the order npm reads them.
export const SECTIONS = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"];
// A range the job may raise: a plain version with an optional ^ or ~ (^5.0.0, ~1.2, 3.4.5). Anything else (>=, ||, x, tags,
// git or file specs) is a choice someone made on purpose, so it is reported, not changed.
const SIMPLE = /^([~^]?)(\d+(?:\.\d+){0,2})$/;

/** Same release line: the same major, or for 0.x the same minor (0.x releases break on the minor number). */
export function sameLine(a, b) {
  const x = parseVersion(a), y = parseVersion(b);
  return x[0] === y[0] && (x[0] !== 0 || (x[1] ?? 0) === (y[1] ?? 0));
}

/** The new range for `range` so that its lowest version is `patched`, keeping its ^ or ~; null when it already is. */
export function raiseRange(range, patched) {
  const m = SIMPLE.exec(String(range).trim());
  if (!m || !lower(m[2], patched)) return null;
  return `${m[1]}${patched}`;
}

/**
 * Why an alert on a package.json (a repo with no lockfile) cannot be fixed by raising the range, or null when it can.
 * pkg: the parsed package.json, or null when unreadable.
 */
export function manifestBlocker(alert, pkg, lockNextTo = null) {
  if (lockNextTo) return `${lockNextTo} sits next to this package.json: changing the range alone would leave that lockfile behind and break frozen installs`;
  const patched = alert.security_vulnerability?.first_patched_version?.identifier;
  const name = alert.security_vulnerability?.package?.name ?? alert.dependency?.package?.name;
  if (!patched) return "no patched version exists yet";
  if (!name) return "the alert names no package";
  if (!pkg) return "the package.json could not be read";
  const ranges = SECTIONS.map((s) => pkg[s]?.[name]).filter((r) => r != null);
  if (!ranges.length) return `${name} is not a direct dependency in this package.json, and with no lockfile there is nothing that pins it: commit a lockfile`;
  for (const r of ranges) {
    const m = SIMPLE.exec(String(r).trim());
    if (!m) return `${name} is "${r}", not a plain ^ or ~ version, so the range is left to a person`;
    if (!sameLine(m[2], patched)) return `${name} is fixed in ${patched}, a new major from "${r}": left to a person, it can change what the product does`;
  }
  return null; // a range that already starts at the patched version changes nothing; a re-scan closes the alert
}

/**
 * The package.json text with each named dependency's range raised to its patched version. Only the range strings change:
 * formatting, key order and every other line stay as they were. changes: Map(name -> patched).
 */
export function rewriteManifest(text, changes) {
  const pkg = JSON.parse(text);
  let out = text;
  for (const [name, patched] of changes) {
    for (const s of SECTIONS) {
      const r = pkg[s]?.[name];
      const next = r == null ? null : raiseRange(r, patched);
      if (next == null) continue;
      const esc = (v) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      out = out.replace(new RegExp(`("${esc(name)}"\\s*:\\s*)"${esc(r)}"`), `$1"${next}"`);
    }
  }
  return out;
}

/**
 * Groups the open alerts that a lockfile update can fix by repo and manifest directory.
 * Returns { fixable: [{ repo, dir, lockPath, packages: Map(name -> patched) }], blocked: [{ alert, why }] }.
 * getLock(repo, path) gives the parsed lockfile or package.json (or null). lockNextTo(repo, dir) names a lockfile of any
 * tool in that directory (bun.lock, yarn.lock, pnpm-lock.yaml, package-lock.json), or null.
 */
export function plan(alerts, getLock, lockNextTo = () => null) {
  const groups = new Map(), blocked = [];
  for (const alert of [...alerts].sort((a, b) => (SEVERITY[b.security_vulnerability?.severity] ?? 0) - (SEVERITY[a.security_vulnerability?.severity] ?? 0))) {
    const repo = alert.repository?.full_name;
    const lockPath = alert.dependency?.manifest_path;
    const manifest = /(^|\/)package\.json$/.test(lockPath ?? "");
    const why = blocker(alert, lockPath && repo ? getLock(repo, lockPath) : null, manifest && repo ? lockNextTo(repo, dirOf(lockPath)) : null);
    if (why) { blocked.push({ alert, why }); continue; }
    const name = alert.security_vulnerability.package.name, patched = alert.security_vulnerability.first_patched_version.identifier;
    const key = `${repo}\n${lockPath}`;
    const g = groups.get(key) ?? { repo, lockPath, dir: dirOf(lockPath), kind: /(^|\/)package\.json$/.test(lockPath) ? "manifest" : "lock", packages: new Map() };
    if (!g.packages.has(name) || lower(g.packages.get(name), patched)) g.packages.set(name, patched);
    groups.set(key, g);
  }
  return { fixable: [...groups.values()], blocked };
}

/** Package names still below their patched version in a lockfile after the update (what the update could not move). */
export function stillVulnerable(lock, packages) {
  const out = [];
  for (const [name, patched] of packages) {
    const entries = Object.entries(lock.packages ?? {}).filter(([p]) => p === `node_modules/${name}` || p.endsWith(`/node_modules/${name}`));
    if (entries.some(([, e]) => lower(e.version, patched))) out.push(name);
  }
  return out;
}

/** The PR title and body for one repo's fixed groups. */
export function prText(groups) {
  const names = [...new Set(groups.flatMap((g) => [...g.packages.keys()]))].sort((a, b) => a.localeCompare(b));
  const title = `fix(deps): update ${names.slice(0, 3).join(", ")}${names.length > 3 ? ` and ${names.length - 3} more` : ""} for Dependabot alerts (GEL)`;
  const rows = groups.flatMap((g) => [...g.packages].map(([n, v]) => `| \`${n}\` | ${v} | \`${g.lockPath}\` |`));
  const body = `Moves each package below to its patched version: inside the lockfile (\`npm update --package-lock-only --ignore-scripts\`), or, in a package.json with no lockfile, by raising its range to the patched version in the same major. Only those version strings changed and no script ran.\n\n| package | patched in | file |\n|---|---|---|\n${rows.join("\n")}\n\nThe Dependabot alerts close once this merges and GitHub scans the default branch.\n\nOpened by \`scripts/dependabot-alerts.mjs\` (the Fix Dependabot alerts workflow in flisk-sh/gel). A later run moves this PR forward instead of opening another.`;
  return { title, body };
}
