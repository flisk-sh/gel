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
export function blocker(alert, lock) {
  const m = alert.dependency?.manifest_path ?? "";
  const patched = alert.security_vulnerability?.first_patched_version?.identifier;
  const name = alert.security_vulnerability?.package?.name ?? alert.dependency?.package?.name;
  if (!/(^|\/)package-lock\.json$/.test(m)) return `${m || "its manifest"} is not an npm package-lock.json (only npm lockfiles are rewritten)`;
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

/**
 * Groups the open alerts that a lockfile update can fix by repo and manifest directory.
 * Returns { fixable: [{ repo, dir, lockPath, packages: Map(name -> patched) }], blocked: [{ alert, why }] }.
 * getLock(repo, path) gives the parsed lockfile (or null).
 */
export function plan(alerts, getLock) {
  const groups = new Map(), blocked = [];
  for (const alert of [...alerts].sort((a, b) => (SEVERITY[b.security_vulnerability?.severity] ?? 0) - (SEVERITY[a.security_vulnerability?.severity] ?? 0))) {
    const repo = alert.repository?.full_name;
    const lockPath = alert.dependency?.manifest_path;
    const why = blocker(alert, lockPath && repo ? getLock(repo, lockPath) : null);
    if (why) { blocked.push({ alert, why }); continue; }
    const name = alert.security_vulnerability.package.name, patched = alert.security_vulnerability.first_patched_version.identifier;
    const key = `${repo}\n${lockPath}`;
    const g = groups.get(key) ?? { repo, lockPath, dir: dirOf(lockPath), packages: new Map() };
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
  const body = `Moves each package below to its patched version inside the lockfile (\`npm update --package-lock-only --ignore-scripts\`). Only lockfiles changed; no manifest and no script ran.\n\n| package | patched in | lockfile |\n|---|---|---|\n${rows.join("\n")}\n\nThe Dependabot alerts close once this merges and GitHub scans the default branch.\n\nOpened by \`scripts/dependabot-alerts.mjs\` (the Fix Dependabot alerts workflow in flisk-sh/gel). A later run moves this PR forward instead of opening another.`;
  return { title, body };
}
