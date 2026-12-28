// Loaded before a test run by the day watch (ADR 0113): today is DAY_WATCH_DAYS days later. A clock that a test set itself is left alone.
import child from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const days = process.env.DAY_WATCH_DAYS || "0", me = fileURLToPath(import.meta.url);
const Real = globalThis.Date, by = Number(days) * 86_400_000;
const now = () => {
  const t = Real.now();
  return Math.abs(t - (performance.timeOrigin + performance.now())) > 60_000 ? t : t + by;
};
globalThis.Date = new Proxy(Real, {
  construct: (_, args, target) => Reflect.construct(Real, args.length ? args : [now()], target),
  apply: () => new Real(now()).toString(),
  get: (_, key) => (key === "now" ? now : Reflect.get(Real, key)),
});

// A program that a test starts lives on the same day, also where the test gives it an environment of its own.
const isOptions = (o) => o !== null && typeof o === "object" && !Array.isArray(o);
const sameDay = (o) => ({ ...o, env: { ...(o?.env ?? process.env), DAY_WATCH_DAYS: days, NODE_OPTIONS: `--import=${me}`, BUN_OPTIONS: `--preload=${me}` } });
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
if (by) {
  for (const name of ["spawn", "spawnSync", "execFile", "execFileSync", "exec", "execSync", "fork"]) wrap(child, name);
  syncBuiltinESMExports();
  if (globalThis.Bun) for (const name of ["spawn", "spawnSync"]) wrap(globalThis.Bun, name);
}
