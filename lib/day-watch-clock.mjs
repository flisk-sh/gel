// Loaded before a test run by the day watch (ADR 0113): today is DAY_WATCH_DAYS days later. A clock that a test set itself is left alone.
const Real = globalThis.Date, by = Number(process.env.DAY_WATCH_DAYS || 0) * 86_400_000;
const now = () => {
  const t = Real.now();
  return Math.abs(t - (performance.timeOrigin + performance.now())) > 60_000 ? t : t + by;
};
globalThis.Date = new Proxy(Real, {
  construct: (_, args, target) => Reflect.construct(Real, args.length ? args : [now()], target),
  apply: () => new Real(now()).toString(),
  get: (_, key) => (key === "now" ? now : Reflect.get(Real, key)),
});
