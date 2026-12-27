// The loop runs the repository's own build, lint and tests on a code fix before it opens a pull request (docs/adr/0076).
// They run in a container that holds a copy of the repository and nothing else: the job's token may write to every repository of
// the org, and a build runs whatever its packages bring. No result comes back but an exit code, and the content of files that the
// build wrote again, which a person reads before they merge.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, posix } from "node:path";

export const IMAGE = "node:24-bookworm@sha256:94e2ee3f505eff24c7ce2b866a6df9285f9652c42c9beefd1070ec3effc13e1f";
const STEPS = ["build", "lint", "test"];
const MAX_REBUILT = 50;
const SOURCE = /\.[cm]?[jt]sx?$/;
const json = (f) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return null; } };

const TOOLS = [
  { lock: ["bun.lock", "bun.lockb"], install: "bun install --frozen-lockfile --ignore-scripts", run: "bun run" },
  { lock: ["pnpm-lock.yaml"], install: "corepack pnpm install --frozen-lockfile --ignore-scripts", run: "corepack pnpm run" },
  { lock: ["package-lock.json", "npm-shrinkwrap.json"], install: "npm ci --ignore-scripts --no-audit --no-fund", run: "npm run" },
];
const upwards = function* (dir) { for (let d = dir; ; d = posix.dirname(d)) { yield d; if (d === ".") return; } };

/** The nearest folder at or above `dir` with a lockfile, and its tool; null when there is none. */
function toolFor(root, dir) {
  for (const d of upwards(dir)) for (const t of TOOLS) if (t.lock.some((l) => existsSync(join(root, d, l)))) return { ...t, at: d };
  return null;
}

/**
 * What to run for these changed files: [{ dir, install: { dir, cmd } | null, steps: [{ name, cmd }] }], one entry per package.
 * The commands of `gel verify` in docs/gel.json win, because a person chose them.
 */
export function checkPlan(root, files) {
  const own = json(join(root, "docs/gel.json"))?.verify;
  if (own?.build || own?.test) {
    return [{ dir: ".", install: own.install ? { dir: ".", cmd: own.install } : null, steps: ["build", "test"].filter((s) => own[s]).map((name) => ({ name, cmd: own[name] })) }];
  }
  const units = new Map();
  for (const f of files.filter((x) => SOURCE.test(x))) {
    for (const dir of upwards(posix.dirname(f))) {
      const pkg = json(join(root, dir, "package.json"));
      const names = STEPS.filter((s) => typeof pkg?.scripts?.[s] === "string");
      if (!names.length) continue;
      if (units.has(dir)) break;
      const tool = toolFor(root, dir);
      const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).length > 0;
      // without a lockfile an install takes whatever is newest today, so a red step would say nothing about the fix
      if (!tool && deps) break;
      const run = tool?.run ?? (names.some((s) => /\bbunx?\b/.test(pkg.scripts[s])) ? "bun run" : "npm run");
      units.set(dir, { dir, install: tool ? { dir: tool.at, cmd: tool.install } : null, steps: names.map((name) => ({ name, cmd: `${run} ${name}` })) });
      break;
    }
  }
  return [...units.values()];
}

const at = (dir) => (dir === "." ? "" : ` in \`${dir}\``);

/**
 * Runs the plan. `docker(args, opts)` returns { exit, out }; `left()` the seconds this repository may still take.
 * Returns { failed: [reason], passed: [text], unchecked: [text], rebuilt: [file], leftOut: [file] }. Never throws: a check that cannot run is
 * said in the pull request, whose own CI still judges it.
 */
export function selfCheck({ root, files, allowed, docker, left, bun = null, name = `gel-check-${process.pid}` }) {
  const result = { failed: [], passed: [], unchecked: [], rebuilt: [], leftOut: [] };
  const plan = checkPlan(root, files);
  if (!plan.length) { result.unchecked.push("the repository names no build, lint or test for these files"); return result; }
  const ok = (args, opts) => { const r = docker(args, opts); if (r.exit !== 0) throw new Error(`docker ${args[0]} exited ${r.exit}`); return r.out; };
  /** One command as the unprivileged user, in the copy `side` (fixed or base). Exit 124: out of time. */
  const exec = (side, dir, cmd) => {
    const seconds = Math.floor(left());
    if (seconds < 5) return { exit: 124, out: "" };
    return docker(["exec", "-u", "node", "-e", "CI=1", "-e", "HOME=/home/node", "-w", posix.join("/work", side, dir), name, "timeout", "-k", "5", String(seconds), "sh", "-c", cmd]);
  };
  // a file name comes back from a place where untrusted code ran: it only selects among the files git already has
  const tracked = new Set();
  try {
    ok(["run", "-d", "--name", name, "--security-opt", "no-new-privileges", "--memory", "6g", "--pids-limit", "2048", IMAGE, "sleep", "3600"]);
    if (bun) { ok(["cp", bun, `${name}:/usr/local/bin/bun`]); ok(["exec", name, "ln", "-sf", "bun", "/usr/local/bin/bunx"]); }
    ok(["exec", name, "mkdir", "-p", "/work"]);
    for (const side of ["fixed", "base"]) ok(["cp", root, `${name}:/work/${side}`]);
    ok(["exec", name, "chown", "-R", "node:node", "/work"]);
    if (exec("base", ".", "git checkout -q -- . && git clean -fdq").exit !== 0) throw new Error("the copy without the fix could not be made");
    for (const line of exec("base", ".", "git ls-files -s -z").out.split("\0")) {
      const m = /^100(?:644|755) \w+ 0\t([\s\S]+)$/.exec(line);
      if (m) tracked.add(m[1]);
    }
    const installed = new Map();
    const install = (side, unit) => {
      if (!unit.install) return 0;
      const key = `${side} ${unit.install.dir}`;
      if (!installed.has(key)) installed.set(key, exec(side, unit.install.dir, unit.install.cmd).exit);
      return installed.get(key);
    };
    const hashes = (side) => new Map(exec(side, ".", "git ls-files -z | xargs -0 sha256sum -z --").out.split("\0").filter(Boolean).map((l) => [l.slice(66), l.slice(0, 64)]));
    const broken = new Set(), rebuilt = new Set(), leftOut = new Set();
    // every build and lint before the first test: one long test suite would leave no time for the other packages
    for (const kind of STEPS) {
      for (const unit of plan) {
        const step = unit.steps.find((s) => s.name === kind);
        if (!step) continue;
        const got = install("fixed", unit);
        if (got !== 0) {
          const line = `\`${unit.install.cmd}\`${at(unit.install.dir)} ${got === 124 ? "took too long" : "failed"}`;
          if (!broken.has(line)) { broken.add(line); result.unchecked.push(line); }
          continue;
        }
        const label = `\`${step.cmd}\`${at(unit.dir)}`;
        const before = step.name === "build" ? hashes("fixed") : null;
        const run = exec("fixed", unit.dir, step.cmd).exit;
        if (run === 124) { result.unchecked.push(`${label} took too long`); continue; }
        if (run !== 0) {
          // is it the fix? the same step on the copy without it, then once more with it: a flaky test is no reason to hold a fix
          const base = install("base", unit) === 0 ? exec("base", unit.dir, step.cmd).exit : 1;
          if (base === 124) { result.unchecked.push(`${label} took too long`); continue; }
          if (base !== 0) { result.unchecked.push(`${label} fails without the fix too`); continue; }
          const again = exec("fixed", unit.dir, step.cmd).exit;
          if (again === 124) { result.unchecked.push(`${label} took too long`); continue; }
          if (again !== 0) { result.failed.push(`${label} passes without the fix and fails with it`); continue; }
        }
        result.passed.push(label);
        if (!before) continue;
        const after = hashes("fixed");
        const wrote = [...after].filter(([f, h]) => tracked.has(f) && before.get(f) !== h).map(([f]) => f);
        if (!wrote.length) continue;
        // what the same build writes on a clean copy was behind already and is not this fix's work
        const clean = hashes("base");
        if (install("base", unit) !== 0 || exec("base", unit.dir, step.cmd).exit !== 0) { for (const f of wrote) leftOut.add(f); continue; }
        const own = hashes("base");
        for (const f of wrote) {
          const ours = own.get(f) === clean.get(f) && !files.includes(f) && allowed(f) && !f.startsWith(".github/");
          if (ours && (rebuilt.has(f) || rebuilt.size < MAX_REBUILT)) rebuilt.add(f); else leftOut.add(f);
        }
      }
    }
    result.rebuilt = [...rebuilt];
    result.leftOut = [...leftOut].filter((f) => !rebuilt.has(f));
    if (!result.failed.length) {
      for (const f of result.rebuilt) {
        const text = docker(["exec", "-u", "node", "-w", "/work/fixed", name, "cat", "--", f], { encoding: "buffer" });
        if (text.exit !== 0) throw new Error(`could not read ${f}`);
        writeFileSync(join(root, f), text.out);
      }
    }
  } catch (e) {
    result.unchecked.push(`the check itself stopped: ${String(e.message).split("\n")[0]}`);
    result.rebuilt = [];
  } finally { docker(["rm", "-f", name]); }
  return result;
}

const list = (xs) => xs.map((x) => `- ${x}`).join("\n");

/** What the pull request says about the check. */
export function checkText({ passed, unchecked, rebuilt, leftOut }) {
  return [
    passed.length ? `GEL ran these on the fix before it opened this pull request, and they passed:\n\n${list(passed)}` : "",
    unchecked.length ? `Not checked before opening:\n\n${list(unchecked)}` : "",
    rebuilt.length ? `The repository's build wrote these files again, and they are part of this change:\n\n${list(rebuilt.map((f) => `\`${f}\``))}` : "",
    leftOut.length ? `The build also changes these, and GEL left them as they were:\n\n${list(leftOut.slice(0, 20).map((f) => `\`${f}\``))}` : "",
  ].filter(Boolean).join("\n\n");
}
