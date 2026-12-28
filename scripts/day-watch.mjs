#!/usr/bin/env node
// Runs the tests of the public repositories of flisk-sh as if it were a later day (docs/adr/0113). Rules in lib/day-watch.mjs.
// Runs on Linux and macOS; the nightly run is on Ubuntu.
//   list                                   the repositories to look at, one name on a line. Needs GH_TOKEN
//   look --repos <file> --shard 1/4 --out <file>   runs their code, so it gets no token: { "<name>": [{ days, name }] }
//   join <directory>                       the results of all shards as one list for scripts/red-defaults.mjs
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join as path } from "node:path";
import { fileURLToPath } from "node:url";
import { command, DAYS, failed, join, onlyLater } from "../lib/day-watch.mjs";
import { orgGh } from "../lib/org-pr.mjs";

const [what, ...argv] = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : undefined; };
const ORG = opt("org") ?? "flisk-sh";
const GIT = ["/usr/bin/git", "/usr/local/bin/git", "/opt/homebrew/bin/git"].find((p) => existsSync(p));
if (what === "look" && !GIT) { console.error("look runs on Linux and macOS, and found no git there"); process.exit(1); }
const RUN_MS = 120_000, REPO_MS = 8 * 60_000;
const CLOCK = fileURLToPath(new URL("../lib/day-watch-clock.mjs", import.meta.url));

/** One repository: what fails only later, or a word on why it was not looked at. */
function look(name, dir) {
  const env = { PATH: process.env.PATH, HOME: process.env.HOME, NO_COLOR: "1", CI: "true" };
  const sh = (cmd, args, more = {}) => spawnSync(cmd, args, { cwd: dir, env: { ...env, ...more }, encoding: "utf8", timeout: RUN_MS, killSignal: "SIGKILL", maxBuffer: 1 << 27 });
  if (spawnSync(GIT, ["clone", "-q", "--depth", "1", `${opt("from") ?? `https://github.com/${ORG}`}/${name}`, dir], { env, timeout: RUN_MS }).status) return "not cloned";
  let pkg = null;
  try { pkg = JSON.parse(readFileSync(path(dir, "package.json"), "utf8")); } catch { /* a site without packages can have tests */ }
  const cmd = command(pkg, CLOCK, sh(GIT, ["ls-files"]).stdout.split("\n"), (f) => { try { return readFileSync(path(dir, f), "utf8"); } catch { return ""; } });
  if (!cmd) return "no test command we know";
  if (["bun.lock", "bun.lockb", "package-lock.json"].some((f) => existsSync(path(dir, f))) && sh("bun", ["install", "--ignore-scripts"]).status) return "not installed";
  const end = Date.now() + REPO_MS;
  const run = (days) => { const r = sh(cmd[0], cmd.slice(1), { DAY_WATCH_DAYS: String(days) }); return r.error ? null : failed(`${r.stdout}\n${r.stderr}`); };
  const today = run(0);
  if (!today) return "its tests did not finish";
  const later = [];
  for (const days of DAYS) {
    if (Date.now() > end) break;
    const names = run(days);
    if (names?.some((n) => !today.includes(n))) {
      // twice on the later day and never on this one, or it is a test that fails now and then
      const again = run(days) ?? [];
      today.push(...(run(0) ?? names));
      later.push([days, names.filter((n) => again.includes(n))]);
    }
  }
  return onlyLater(today, later);
}

if (what === "list") {
  const { gh } = orgGh(argv, () => Infinity);
  process.stdout.write(gh("api", "--paginate", `orgs/${ORG}/repos?per_page=100&type=public`, "--jq", ".[]|select(.archived==false and .fork==false)|.name"));
} else if (what === "look") {
  const [shard, of] = (opt("shard") ?? "1/1").split("/").map(Number);
  const names = readFileSync(opt("repos"), "utf8").split("\n").filter((n) => /^[\w.-]+$/.test(n)).sort().filter((_, i) => i % of === shard - 1);
  const out = {};
  for (const name of names) {
    const dir = mkdtempSync(path(tmpdir(), "day-watch-"));
    try {
      const r = look(name, dir);
      if (Array.isArray(r)) out[name] = r;
      console.log(`${name}: ${Array.isArray(r) ? r.length ? r.map((f) => `fails ${f.days} days ahead: ${f.name}`).join("; ") : "ok" : r}`);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
  writeFileSync(opt("out"), JSON.stringify(out));
} else if (what === "join") {
  const parts = readdirSync(argv[0]).filter((f) => f.endsWith(".json")).map((f) => { try { return JSON.parse(readFileSync(path(argv[0], f), "utf8")); } catch { return {}; } });
  const list = join(parts, ORG, new Date().toISOString());
  if (!list.looked) { console.error("not one repository was looked at"); process.exit(1); }
  console.log(JSON.stringify(list, null, 2));
} else { console.error("list, look or join"); process.exit(2); }
