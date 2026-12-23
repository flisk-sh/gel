// The autofix's fixer for dependabot-config: write .github/dependabot.yml from the manifests and lockfiles in the repo, or add
// the entries an existing file lacks. No model and no network: the same tree always gives the same file, and a second run
// changes nothing. The one edit to an entry a person wrote: a JavaScript
// entry that reads a workspace member is pointed at the root (ADR-0027). It leaves every shape it does not know for a person.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseYaml } from "./yaml-lite.mjs";
import { MANIFESTS, SKIP, run } from "../guards/dependabot-config/index.mjs";

const NEW_FILE = ".github/dependabot.yml";
// more folders than this in one ecosystem is a monorepo whose owner should pick them
export const MAX_DIRS = 20;

const dirOf = (f) => (f.includes("/") ? f.slice(0, f.lastIndexOf("/")) : "");
const base = (f) => f.slice(f.lastIndexOf("/") + 1);
// plain character order: a locale must not change the file
const byName = (a, b) => (a < b ? -1 : Number(a > b));
const under = (dir, parent) => parent === "" || dir === parent || dir.startsWith(`${parent}/`);

// The lockfiles that say where an ecosystem's updates belong: a member of a workspace has none, and an entry pointed at it
// leaves the root lockfile behind (flisk-sh/flisk-tools#127). Checked in order: a folder with bun.lock is Bun's.
const LOCKS = {
  npm: [["bun", /^bun\.lock$/], ["npm", /^(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml)$/]],
  pip: [["uv", /^uv\.lock$/], ["pip", /^(poetry\.lock|Pipfile\.lock)$/]],
  cargo: [["cargo", /^Cargo\.lock$/]],
  bundler: [["bundler", /^Gemfile\.lock$/]],
  composer: [["composer", /^composer\.lock$/]],
};

/** Pure: where Dependabot has to look for one ecosystem the guard names: [{ eco, dirs }], or a string with why GEL does not decide. */
export function placesFor(guardEco, files) {
  const re = MANIFESTS.find(([e]) => e === guardEco)?.[1];
  if (!re) return `GEL has no rule for ${guardEco}`;
  const manifests = files.filter((f) => re.test(f) && (!SKIP.test(f) || f.startsWith(".github/")));
  if (!manifests.length) return `no ${guardEco} manifest found`;
  if (guardEco === "github-actions") {
    // "/" is .github/workflows and a root action.yml; a composite action has to be named by its folder
    const dirs = new Set(manifests.map((f) => (f.startsWith(".github/actions/") ? dirOf(f) : "")));
    return capped([{ eco: "github-actions", dirs: [...dirs].sort(byName) }]);
  }
  const names = new Map();
  for (const f of files) names.set(dirOf(f), [...(names.get(dirOf(f)) ?? []), base(f)]);
  const found = new Map();
  const add = (eco, dir) => found.set(eco, (found.get(eco) ?? new Set()).add(dir));
  const dirs = [...new Set(manifests.map(dirOf))].sort(byName);
  const locked = [];
  for (const dir of dirs) {
    if (guardEco === "npm" && names.get(dir).includes("bun.lockb") && !names.get(dir).includes("bun.lock")) return `/${dir} has a binary bun.lockb, which Dependabot cannot update: run \`bun install --save-text-lockfile\` first`;
    const eco = (LOCKS[guardEco] ?? []).find(([, lock]) => names.get(dir).some((n) => lock.test(n)))?.[0];
    if (eco) { add(eco, dir); locked.push(dir); }
  }
  // a manifest below a lockfile is that lockfile's member; one with no lockfile above it stands alone
  for (const dir of dirs) if (!locked.some((l) => under(dir, l))) add(guardEco, dir);
  return capped([...found].map(([eco, set]) => ({ eco, dirs: [...set].sort(byName) })));
}

function capped(places) {
  const big = places.find((p) => p.dirs.length > MAX_DIRS);
  return big ? `${big.eco} is used in ${big.dirs.length} folders (more than ${MAX_DIRS}): choose which ones Dependabot follows` : places;
}

/** Pure: one `updates` entry. Monthly, one grouped pull request at a time, no majors: a config in every repo must not spend the org's CI minutes. */
export function entry({ eco, dirs }, ind = "  ") {
  const at = dirs.map((d) => JSON.stringify(`/${d}`));
  const lines = [
    `- package-ecosystem: "${eco}"`,
    ...(at.length === 1 ? [`  directory: ${at[0]}`] : ["  directories:", ...at.map((d) => `    - ${d}`)]),
    "  schedule:",
    '    interval: "monthly"',
    "  open-pull-requests-limit: 1",
    "  groups:",
    "    minor-and-patch:",
    '      update-types: ["minor", "patch"]',
    "  ignore:",
    '    - dependency-name: "*"',
    '      update-types: ["version-update:semver-major"]',
  ];
  // the GEL pins have their own job (scripts/bump-pins.mjs): two bots on one line would only conflict
  if (eco === "github-actions") lines.push('    - dependency-name: "flisk-sh/gel*"');
  return lines.map((l) => ind + l);
}

export const newConfig = (places) => `${["version: 2", "updates:", ...places.flatMap((p) => entry(p))].join("\n")}\n`;

/** Pure: the config with entries added at the end of `updates:`, or a string starting with "!" that says why not. */
export function addEntries(text, places) {
  let doc;
  try { doc = parseYaml(text); } catch { return "!the file is not YAML GEL can read"; }
  if (doc?.version !== 2 || !Array.isArray(doc.updates) || !doc.updates.length) return "!the file is not a version 2 config with updates";
  const empty = doc.updates.filter((u) => !u?.["package-ecosystem"]).length;
  // GitHub's starter file with the ecosystem never filled in: Dependabot rejects the whole file, so nothing in it works today
  if (empty === doc.updates.length) return newConfig(places);
  if (empty) return "!an entry has no package-ecosystem, so Dependabot rejects the whole file: fill it in or take it out";
  if (/\t|\r/.test(text)) return "!the file has tabs or Windows line ends";
  const lines = text.split("\n");
  const top = lines.findIndex((l) => /^updates\s*:\s*(#.*)?$/.test(l));
  if (top < 0) return "!`updates` is written inline";
  const first = lines.findIndex((l, i) => i > top && /^\s*- /.test(l));
  const ind = lines[first].match(/^ */)[0];
  let end = lines.findIndex((l, i) => i > top && /^[^\s#-]/.test(l));
  if (end < 0) end = lines.length;
  while (/^\s*(#.*)?$/.test(lines[end - 1])) end--;
  const out = [...lines.slice(0, end), ...places.flatMap((p) => entry(p, ind)), ...lines.slice(end)].join("\n");
  return out.endsWith("\n") ? out : `${out}\n`;
}

/**
 * Pure: every JavaScript entry that reads a workspace member reads "/" instead, where the lockfile is. `bad` holds the folders
 * the guard named. Returns the new text, or a string starting with "!" that says why not.
 */
export function pointAtRoot(text, bad) {
  const lines = text.split("\n");
  const starts = lines.flatMap((l, i) => (/^\s*- package-ecosystem\s*:/.test(l) ? [i] : []));
  const atRoot = new Set();
  const edits = [];
  for (const [n, from] of starts.entries()) {
    const eco = lines[from].split(":")[1].replace(/["'\s]|#.*/g, "");
    if (!["npm", "bun", "yarn", "pnpm"].includes(eco)) continue;
    const to = starts[n + 1] ?? lines.length;
    const at = lines.findIndex((l, i) => i > from && i < to && /^\s+director(y|ies)\s*:/.test(l));
    if (at < 0) continue;
    const [, ind, key, value] = /^(\s+)(director(?:y|ies))\s*:\s*(.*)$/.exec(lines[at]);
    let end = at + 1;
    if (!value && key === "directories") while (end < to && /^\s*- /.test(lines[end])) end++;
    const given = value ? [value] : lines.slice(at + 1, end).map((l) => l.replace(/^\s*- /, ""));
    if (given.some((v) => /^[[&*|>]/.test(v))) return "!a directory is written in a form GEL does not rewrite";
    const dirs = given.map((v) => v.replace(/\s+#.*$/, "").replace(/["']/g, "").trim()).map((d) => `/${d.split("/").filter(Boolean).join("/")}`);
    const next = [...new Set(dirs.map((d) => (bad.has(d) ? "/" : d)))];
    if (next.includes("/")) {
      // Dependabot refuses the whole file when two entries share an ecosystem and a folder
      if (atRoot.has(eco)) return "!two entries would read the root: merge them by hand";
      atRoot.add(eco);
    }
    if (!dirs.some((d) => bad.has(d))) continue;
    edits.push([at, end - at, next.length === 1 ? [`${ind}directory: "${next[0]}"`] : [`${ind}directories:`, ...next.map((d) => `${ind}  - "${d}"`)]]);
  }
  if (!edits.length) return "!no entry GEL can rewrite reads these folders";
  for (const [at, count, put] of edits.reverse()) lines.splice(at, count, ...put);
  return lines.join("\n");
}

// "npm is used but has no ..." names one ecosystem; "no Dependabot config; ecosystems in use: a, b" names them all
const ecosOf = (message) => /^no Dependabot config; ecosystems in use: (.+)$/.exec(message)?.[1].split(", ") ?? [/^(\S+) is used but has no "package-ecosystem: /.exec(message)?.[1]].filter(Boolean);

export function fixDependabot(root, findings, files) {
  const unresolved = [], places = [];
  let fixed = 0, asked = 0;
  const file = findings[0]?.file ?? NEW_FILE;
  const moved = new Set(findings.filter((f) => f.dir).map((f) => f.dir));
  for (const f of findings.filter((x) => !x.dir)) {
    const ecos = ecosOf(f.message);
    if (!ecos.length) { unresolved.push({ file: f.file, line: f.line, why: f.message }); continue; }
    let all = true;
    for (const eco of ecos) {
      const p = placesFor(eco, files);
      if (typeof p === "string") { unresolved.push({ file: f.file, line: f.line, why: p }); all = false; } else places.push(...p);
    }
    asked++;
    if (all) fixed++;
  }
  const none = (why) => ({ files: [], fixed: 0, unresolved: why ? [...unresolved, { file, line: 0, why }] : unresolved });
  if ((!asked || !places.length) && !moved.size) return none();
  places.sort((a, b) => byName(a.eco, b.eco)); // the same tree gives the same file, whatever order the files came in
  const path = join(root, file);
  let next = existsSync(path) ? readFileSync(path, "utf8") : null;
  if (moved.size) next = pointAtRoot(next, moved);
  if (!next?.startsWith("!") && places.length) next = next === null ? newConfig(places) : addEntries(next, places);
  if (next.startsWith("!")) return none(next.slice(1));
  // proof before the write: the new file parses, holds every entry, and the guard has no more to say about them
  const has = new Set(parseYaml(next).updates.map((u) => u["package-ecosystem"]));
  const left = run({ files: files.includes(file) ? files : [...files, file], read: (f) => (f === file ? next : existsSync(join(root, f)) ? readFileSync(join(root, f), "utf8") : null) }).findings;
  if (!places.every((p) => has.has(p.eco)) || left.length >= findings.length) return none("the new entries did not satisfy the guard");
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, next);
  return { files: [file], fixed: Math.max(fixed + moved.size, 1), unresolved };
}
