// Loaded before a test run by the day watch (ADR 0113): today is DAY_WATCH_DAYS days later. A clock that a test set itself is left alone.
import child from "node:child_process";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

// The watch's own test starts a second watch from another checkout, so one process can load this file from two paths. Only the first one moves
// the day: two would move a file's time twice.
const LOADED = Symbol.for("gel.day-watch-clock"), first = !globalThis[LOADED];
globalThis[LOADED] = true;
const days = process.env.DAY_WATCH_DAYS || "0", me = fileURLToPath(import.meta.url);
const Real = globalThis.Date, by = Number(days) * 86_400_000;
const clock = Real.now; // kept, as a test may put a function of its own in Date.now and later put ours back
const now = () => {
  const t = clock();
  return Math.abs(t - (performance.timeOrigin + performance.now())) > 60_000 ? t : t + by;
};
if (first) {
  globalThis.Date = new Proxy(Real, {
    construct: (_, args, target) => Reflect.construct(Real, args.length ? args : [now()], target),
    apply: () => new Real(now()).toString(),
  });
  globalThis.Date.now = now;
}

// A program that a test starts lives on the same day, also where the test gives it an environment of its own. One that names its own DAY_WATCH_DAYS gets that: GEL's test of this watch.
const isOptions = (o) => o !== null && typeof o === "object" && !Array.isArray(o);
const sameDay = (o) => ({ ...o, env: { ...(o?.env ?? process.env), DAY_WATCH_DAYS: o?.env?.DAY_WATCH_DAYS ?? days, NODE_OPTIONS: `--import=${me}`, BUN_OPTIONS: `--preload=${me}` } });
const starts = (start) => function (...args) {
  const at = args.findIndex(isOptions);
  if (at >= 0) args[at] = sameDay(args[at]);
  else args.splice(typeof args.at(-1) === "function" ? -1 : args.length, 0, sameDay());
  return start.apply(this, args);
};
const wrap = (of, name) => {
  const start = of[name], promised = start[promisify.custom];
  of[name] = starts(start);
  if (promised) of[name][promisify.custom] = starts(promised);
};

// So does a file: one that a test writes now is new, and one that it dates itself keeps that date.
const TIMES = ["atime", "mtime", "ctime", "birthtime"];
const moved = (s) => {
  if (s && typeof s.mtimeMs === "number") for (const t of TIMES) { const ms = s[`${t}Ms`] + by; Object.defineProperties(s, { [`${t}Ms`]: { value: ms, enumerable: true }, [t]: { value: new Real(ms), enumerable: true } }); }
  return s;
};
const back = (t) => (typeof t === "number" ? t - by / 1000 : new Real(new Real(t).getTime() - by));
const change = (of, name, make) => { if (typeof of[name] === "function") of[name] = Object.assign(make(of[name]), of[name]); };
const files = () => {
  for (const name of ["stat", "lstat", "fstat"]) {
    change(fs, `${name}Sync`, (f) => (...a) => moved(f(...a)));
    change(fs, name, (f) => (...a) => { const done = a.pop(); return f(...a, (e, s) => done(e, moved(s))); });
    change(fs.promises, name, (f) => async (...a) => moved(await f(...a)));
  }
  for (const name of ["utimes", "lutimes", "futimes"]) for (const [of, n] of [[fs, name], [fs, `${name}Sync`], [fs.promises, name]])
    change(of, n, (f) => (path, a, m, ...rest) => f(path, back(a), back(m), ...rest));
};

if (by && first) {
  files();
  for (const name of ["spawn", "spawnSync", "execFile", "execFileSync", "exec", "execSync", "fork"]) wrap(child, name);
  syncBuiltinESMExports();
  if (globalThis.Bun) {
    for (const name of ["spawn", "spawnSync"]) wrap(globalThis.Bun, name);
    // Bun gives `import { statSync }` the function from before; only its own mock reaches that, and only in a test run
    const bun = await import("bun:test").catch(() => null);
    for (const name of ["fs", "node:fs"]) bun?.mock?.module(name, () => ({ ...fs, default: fs }));
  }
}
