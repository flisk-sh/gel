// Pure logic of the Dependabot-alert org job (scripts/dependabot-alerts.mjs). No node imports.
// A Dependabot alert with a patched version, in an npm lockfile, is fixed by moving that package inside the lockfile (npm update
// --package-lock-only). An alert on a bare package.json (Dependabot reads the range there when it cannot read the lockfile, as with
// bun.lock) is fixed by raising the range to the patched version and regenerating the lockfile that covers it (lockfilesFor).
// A Ruby Gemfile.lock is moved by `bundle lock --update <gems> --conservative` (no install, the Gemfile unchanged).
// A pnpm-lock.yaml is moved by `pnpm update --lockfile-only --no-save`. A pip requirements*.txt has its `==` pin moved to the patched
// version, with the hashes PyPI publishes for it.
// Anything else is reported with the reason, so an alert never sits open without an explanation.

export const BRANCH = "gel/dependabot-alert"; // the script holds the same literal (tests/org-pr.test.mjs reads it there)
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

/** "lock" for an npm package-lock.json, "manifest" a package.json, "gemlock" a Ruby Gemfile.lock, "pnpm" a pnpm-lock.yaml, "pip" a requirements*.txt, else null. */
export const kindOf = (path) => (/(^|\/)pnpm-lock\.yaml$/.test(path) ? "pnpm" : /(^|\/)requirements[^/]*\.txt$/.test(path) ? "pip" : /(^|\/)package-lock\.json$/.test(path) ? "lock" : /(^|\/)package\.json$/.test(path) ? "manifest" : /(^|\/)Gemfile\.lock$/.test(path) ? "gemlock" : null);

/** What a manifest file is planned from: its text for the kinds read line by line, else its parsed JSON (null when unreadable). */
export function parseManifest(path, text) {
  if (text == null) return null;
  if (["gemlock", "pnpm", "pip"].includes(kindOf(path))) return text;
  try { return JSON.parse(text); } catch { return null; }
}

/** Package name -> the versions a pnpm-lock.yaml (v6 or v9) resolves it to, from the keys of its packages section. */
export function pnpmVersions(text) {
  const out = new Map();
  let packages = false;
  for (const line of String(text ?? "").split(/\r?\n/)) {
    if (/^\S/.test(line)) { packages = line === "packages:"; continue; }
    const m = packages && /^ {2}'?\/?((?:@[^/@\s]+\/)?[^@/\s']+)@([^('\s:]+)/.exec(line);
    if (m) out.set(m[1], [...(out.get(m[1]) ?? []), m[2]]);
  }
  return out;
}

/** A Python package name as PyPI compares them (PEP 503). */
export const pipName = (n) => n.toLowerCase().replace(/[-_.]+/g, "-");
// one `==` requirement with its backslash-continued lines: name, extras, version, the rest (marker, hashes)
const PIN = /^([A-Za-z0-9][A-Za-z0-9._-]*)(\[[^\]\n]*\])?==([^\s;\\]+)((?:[^\\\n]|\\(?!\n))*(?:\\\n[^\\\n]*)*)$/gm;

/** Package name -> { version, hashed } of every `==` pin in a requirements file. */
export const pipPins = (text) => new Map([...String(text ?? "").matchAll(PIN)].map((m) => [pipName(m[1]), { version: m[3], hashed: m[4].includes("--hash=") }]));

/** The requirements text with one pin moved. hashes: the sha256 of every file of the new version, written when the old pin had hashes. */
export const movePin = (text, name, version, hashes) => text.replace(PIN, (all, n, extras = "", _v, rest) => {
  if (pipName(n) !== pipName(name)) return all;
  if (!rest.includes("--hash=")) return `${n}${extras}==${version}${rest}`;
  const marker = rest.split("\\\n")[0].split("--hash=")[0].trimEnd();
  return [`${n}${extras}==${version}${marker}`, ...[...hashes].sort((a, b) => (a < b ? -1 : 1)).map((h) => `    --hash=sha256:${h}`)].join(" \\\n");
});

/** The packages a release always needs (PyPI's requires_dist): the ones behind a marker or an extra are left out. */
export const pipNeeds = (requiresDist) => (requiresDist ?? []).filter((r) => !r.includes(";")).map((r) => pipName(/^[A-Za-z0-9._-]+/.exec(r.trim())[0]));

/**
 * Gem name -> the versions a Gemfile.lock locks it at, from its GEM (rubygems) sections only: a gem from a GIT or PATH source has no
 * version a lock update can move. A gem built per platform is listed once per platform ("nokogiri (1.18.9-x86_64-linux)").
 */
export function gemVersions(text) {
  const out = new Map();
  let section = null, specs = false;
  for (const line of String(text ?? "").split(/\r?\n/)) {
    if (/^\S/.test(line)) { section = line.trim(); specs = false; continue; }
    if (line === "  specs:") { specs = true; continue; }
    const m = section === "GEM" && specs && /^ {4}([^\s(]+) \(([^)]+)\)$/.exec(line);
    if (m) out.set(m[1], [...(out.get(m[1]) ?? []), m[2]]);
  }
  return out;
}

const SECTIONS = ["dependencies", "devDependencies", "optionalDependencies"];
const PLAIN = /^(\^|~|>=|=)?\s*v?(\d+(?:\.\d+){0,2}(?:-[0-9A-Za-z.-]+)?)$/;

/** The range a package.json gives a package, from dependencies, devDependencies or optionalDependencies (null when none). */
export const rangeOf = (pkg, name) => SECTIONS.map((s) => pkg?.[s]?.[name]).find((v) => typeof v === "string") ?? null;

/** The lowest version a plain range ("^1.2", "~1.2.3", ">=1", "1.2.3") allows, or null for any other range (||, -, *, x, tags, urls). */
export const floorOf = (range) => PLAIN.exec(String(range ?? "").trim())?.[2] ?? null;

/** The range moved up to the patched version, keeping its operator ("^5.0.0" -> "^6.4.6", "5.4.1" -> "6.4.6"), or null when not plain. */
export function raiseRange(range, patched) {
  const m = PLAIN.exec(String(range ?? "").trim());
  if (!m) return null;
  return `${m[1] === "=" ? "" : (m[1] ?? "")}${patched}`;
}

/** True when the move from one version to another crosses a major version (or a minor one below 1.0.0). */
export function crossesMajor(from, to) {
  const [a, b] = [parseVersion(from), parseVersion(to)];
  return a[0] !== b[0] || (a[0] === 0 && a[1] !== b[1]);
}

/** package.json text with the range of each package replaced (every section it appears in), formatting kept. */
export function rewriteManifest(text, changes) {
  let out = text;
  for (const [name, { from, to }] of changes) {
    const esc = (v) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp(`("${esc(name)}"\\s*:\\s*)"${esc(from)}"`, "g"), `$1"${to}"`);
  }
  return out;
}

/** The workspace patterns of a package.json (an array, or { packages: [...] }). */
export const workspacesOf = (pkg) => (Array.isArray(pkg?.workspaces) ? pkg.workspaces : Array.isArray(pkg?.workspaces?.packages) ? pkg.workspaces.packages : []);

/** True when a workspace pattern ("services/*\/*", "packages/**", "apps/web") matches a directory relative to the workspace root. */
export function inWorkspace(pattern, rel) {
  const p = pattern.replace(/^\.\//, "").replace(/\/$/, "").split("/"), d = rel.split("/");
  const go = (i, j) => {
    if (i === p.length) return j === d.length;
    if (p[i] === "**") return go(i + 1, j) || (j < d.length && go(i, j + 1));
    if (j === d.length) return false;
    const re = new RegExp(`^${p[i].replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}$`);
    return re.test(d[j]) && go(i + 1, j + 1);
  };
  return !pattern.startsWith("!") && go(0, 0);
}

const LOCKS = [["bun.lock", "bun"], ["package-lock.json", "npm"], ["pnpm-lock.yaml", "pnpm"], ["yarn.lock", "yarn"], ["bun.lockb", "bun-binary"]];

/**
 * The lockfiles a change to dir/package.json must regenerate: the lockfile of the workspace root that lists dir as a member, and
 * a lockfile in dir itself. isolated: dir has its own lockfile but is a workspace member, so it is regenerated on its own.
 * exists(path) and read(path) look at the repo (paths relative to its root, "" is the root).
 */
export function lockfilesFor(dir, exists, read) {
  const join = (...p) => p.filter(Boolean).join("/");
  const lockIn = (d) => LOCKS.filter(([f]) => exists(join(d, f))).map(([f, tool]) => ({ dir: d, file: join(d, f), tool }));
  let root = null;
  const parts = dir ? dir.split("/") : [];
  for (let i = parts.length - 1; i >= 0; i--) {
    const up = parts.slice(0, i).join("/");
    if (!exists(join(up, "package.json"))) continue;
    let pkg; try { pkg = JSON.parse(read(join(up, "package.json"))); } catch { continue; }
    const rel = parts.slice(i).join("/");
    if (workspacesOf(pkg).some((w) => inWorkspace(w, rel))) { root = up; break; }
  }
  const out = [];
  if (root !== null) out.push(...lockIn(root).map((l) => ({ ...l, isolated: false })));
  out.push(...lockIn(dir).map((l) => ({ ...l, isolated: root !== null })));
  return out;
}

/** Why a lockfile cannot be regenerated by this job, or null (bun.lock, package-lock.json and pnpm-lock.yaml can). */
export const lockBlocker = (l) => (["bun", "npm", "pnpm"].includes(l.tool) ? null : `${l.file} is a ${l.tool} lockfile (only bun.lock, package-lock.json and pnpm-lock.yaml are regenerated)`);

/**
 * Why an alert cannot be fixed by a lockfile update or a package.json range change, or null when it can.
 * alert: one item of the Dependabot alerts API. lock: the parsed file of its manifest (package-lock.json or package.json), or null
 * when unreadable.
 */
export function blocker(alert, lock) {
  const m = alert.dependency?.manifest_path ?? "";
  const patched = alert.security_vulnerability?.first_patched_version?.identifier;
  const name = alert.security_vulnerability?.package?.name ?? alert.dependency?.package?.name;
  const kind = kindOf(m);
  if (!kind) return `${m || "its manifest"} is not a package-lock.json, package.json, pnpm-lock.yaml, Gemfile.lock or requirements*.txt (only those are rewritten)`;
  if (!patched) return "no patched version exists yet";
  if (!name) return "the alert names no package";
  if (!lock) return `${kind === "manifest" ? "the package.json" : "the lockfile"} could not be read`;
  if (kind === "gemlock") {
    if (!gemVersions(lock).has(name)) return `${name} is not a rubygems gem in ${m} (gone, or from a git or path source), so bundle lock cannot move it`;
    return null; // every locked version already patched means a re-run of the scan closes it
  }
  if (kind === "pnpm") return pnpmVersions(lock).has(name) ? null : `${name} is not in the lockfile any more`;
  if (kind === "pip") return pipPins(lock).has(pipName(name)) ? null : `${name} has no == pin in ${m}, so there is no version to move`;
  if (kind === "manifest") {
    const range = rangeOf(lock, name);
    if (range === null) return `${name} is not a dependency, devDependency or optionalDependency of ${m}, so no range there can move it`;
    if (!floorOf(range)) return `${name} has the range "${range}" in ${m}, which is not a plain ^, ~, >= or exact version this job can raise`;
    return null; // a floor at or above the patched version means a re-run of the scan closes it; plan() leaves it out
  }
  const entries = Object.entries(lock.packages ?? {}).filter(([p]) => p === `node_modules/${name}` || p.endsWith(`/node_modules/${name}`));
  if (!entries.length) return `${name} is not in the lockfile any more`;
  const vulnerable = entries.filter(([, e]) => lower(e.version, patched));
  if (!vulnerable.length) return null; // already patched in the lockfile: a re-run of the scan closes it
  if (vulnerable.some(([, e]) => e.inBundle)) return `${name} is bundled inside another package (inBundle), so no lockfile change can move it: it needs a new release of that package`;
  return null;
}

/**
 * Groups the open alerts that a lockfile update or a range change can fix by repo and manifest.
 * Returns { fixable: [{ repo, dir, lockPath, kind, packages: Map(name -> patched), ranges?: Map(name -> { from, to }) }], blocked: [{ alert, why }] }.
 * kind is "lock" (lockPath is a package-lock.json) or "manifest" (lockPath is a package.json; ranges says how each range moves).
 * getLock(repo, path) gives the parsed manifest file (or null).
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
    const g = groups.get(key) ?? { repo, lockPath, dir: dirOf(lockPath), kind: kindOf(lockPath), packages: new Map() };
    if (!g.packages.has(name) || lower(g.packages.get(name), patched)) g.packages.set(name, patched);
    groups.set(key, g);
  }
  for (const g of groups.values()) {
    if (g.kind !== "manifest") { // already patched on the default branch: the next Dependabot scan closes the alert, nothing to clone
      const held = getLock(g.repo, g.lockPath);
      const behind = g.kind === "lock" ? stillVulnerable(held, g.packages) : g.kind === "gemlock" ? stillVulnerableGems(held, g.packages) : stillVulnerableText(g.kind, held, g.packages);
      for (const n of [...g.packages.keys()]) if (!behind.includes(n)) g.packages.delete(n);
      continue;
    }
    const pkg = getLock(g.repo, g.lockPath);
    g.ranges = new Map();
    for (const [name, patched] of g.packages) {
      const from = rangeOf(pkg, name);
      if (lower(floorOf(from), patched)) g.ranges.set(name, { from, to: raiseRange(from, patched), major: crossesMajor(floorOf(from), patched) });
      else g.packages.delete(name); // already allows only patched versions: the next scan closes the alert
    }
  }
  return { fixable: [...groups.values()].filter((g) => g.packages.size), blocked };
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

/**
 * The packages in an npm lockfile (v2/v3 `packages` map) that depend on any of `names`: their top-level names, so a second
 * `npm update` can move a parent whose own range (socket.io 4.7 pinning engine.io ~6.5) held the vulnerable child back.
 */
export function parentsHolding(lock, names) {
  const want = new Set(names), out = new Set();
  for (const [path, e] of Object.entries(lock.packages ?? {})) {
    if (!path) continue;
    const deps = { ...e.dependencies, ...e.optionalDependencies, ...e.peerDependencies };
    if (!Object.keys(deps).some((d) => want.has(d))) continue;
    const name = path.slice(path.lastIndexOf("node_modules/") + "node_modules/".length);
    if (!want.has(name)) out.add(name);
  }
  return [...out].sort((a, b) => a.localeCompare(b));
}

/** Gem names still below their patched version in a Gemfile.lock's text after bundle lock (what it could not move). */
export const stillVulnerableGems = (text, packages) => {
  const locked = gemVersions(text);
  return [...packages].filter(([name, patched]) => (locked.get(name) ?? []).some((v) => lower(v, patched))).map(([name]) => name);
};

/** The names below their patched version in a pnpm-lock.yaml or requirements file. */
export const stillVulnerableText = (kind, text, packages) => {
  const at = kind === "pnpm" ? pnpmVersions(text) : new Map([...pipPins(text)].map(([n, p]) => [n, [p.version]]));
  return [...packages].filter(([name, patched]) => (at.get(kind === "pip" ? pipName(name) : name) ?? []).some((v) => lower(v, patched))).map(([name]) => name);
};

/** The PR title and body for one repo's fixed groups (each with locks: the lockfiles regenerated for a manifest group). */
export function prText(groups) {
  const names = [...new Set(groups.flatMap((g) => [...g.packages.keys()]))].sort((a, b) => a.localeCompare(b));
  const title = `fix(deps): update ${names.slice(0, 3).join(", ")}${names.length > 3 ? ` and ${names.length - 3} more` : ""} for Dependabot alerts (GEL)`;
  const lockGroups = groups.filter((g) => g.kind === "lock" || !g.kind), manGroups = groups.filter((g) => g.kind === "manifest"), gemGroups = groups.filter((g) => g.kind === "gemlock");
  const parts = ["Fixes the open Dependabot alerts below. No install or package script ran."];
  if (lockGroups.length) {
    const rows = lockGroups.flatMap((g) => [...g.packages].map(([n, v]) => `| \`${n}\` | ${v} | \`${g.lockPath}\` |`));
    parts.push(`Moved to the patched version inside the lockfile (\`npm update --package-lock-only --ignore-scripts\`), no manifest changed:\n\n| package | patched in | lockfile |\n|---|---|---|\n${rows.join("\n")}`);
  }
  if (gemGroups.length) {
    const rows = gemGroups.flatMap((g) => [...g.packages].map(([n, v]) => `| \`${n}\` | ${v} | \`${g.lockPath}\` |`));
    parts.push(`Moved to the patched version inside Gemfile.lock (\`bundle lock --update <gems> --conservative\`: nothing installed, no Gemfile changed, no gem that others share moved):\n\n| gem | patched in | lockfile |\n|---|---|---|\n${rows.join("\n")}`);
  }
  for (const [kind, how] of [["pnpm", "inside pnpm-lock.yaml (`pnpm update --lockfile-only --no-save --ignore-scripts`)"], ["pip", "in the requirements file, with the sha256 hashes PyPI publishes where the file has hashes. Nothing was installed"]]) {
    const rows = groups.filter((g) => g.kind === kind).flatMap((g) => [...g.packages].map(([n, v]) => `| \`${n}\` | ${v} | \`${g.lockPath}\` |`));
    if (rows.length) parts.push(`Moved to the patched version ${how}:\n\n| package | patched in | file |\n|---|---|---|\n${rows.join("\n")}`);
  }
  if (manGroups.length) {
    const rows = manGroups.flatMap((g) => [...g.ranges].map(([n, r]) => `| \`${n}\` | \`${r.from}\` → \`${r.to}\`${r.major ? " **major**" : ""} | \`${g.lockPath}\` | ${(g.locks ?? []).map((l) => `\`${l}\``).join(", ") || "none"} |`));
    parts.push(`Range raised to the patched version in package.json, then the lockfile regenerated (\`bun install --lockfile-only --ignore-scripts\` or \`npm install --package-lock-only --ignore-scripts\`):\n\n| package | range | package.json | lockfile |\n|---|---|---|---|\n${rows.join("\n")}`);
    if (manGroups.some((g) => [...g.ranges.values()].some((r) => r.major))) parts.push("A **major** move has no patched release on the current major line. This PR merges only once every check passes; if a check fails, the new major needs a code change by hand.");
  }
  parts.push("The Dependabot alerts close once this merges and GitHub scans the default branch.", "Opened by `scripts/dependabot-alerts.mjs` (the Fix Dependabot alerts workflow in flisk-sh/gel). A later run moves this PR forward instead of opening another.");
  return { title, body: parts.join("\n\n") };
}
