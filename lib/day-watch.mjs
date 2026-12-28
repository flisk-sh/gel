// Finds tests that pass today and fail on a later day (ADR 0113). Pure: scripts/day-watch.mjs runs the tests.
export const DAYS = [3, 45]; // soon, and past the usual "last 30 days"; every night again, so what is further away is found in time
export const TITLE = "A test fails on another day: ";
const MOST = 5; // lines for one repository

const PLAIN = /^[\w./*@=:,-]+$/;
const TEST = /^(?:tests?|src)\/.*\.test\.[cm]?[jt]sx?$/;
/**
 * How the tests run with another clock, or null where we don't know how. `files` are the paths in the repository: one with tests and no script
 * for them is tested with `bun test`, as our CI does. No shell: the words are passed on as they are.
 */
export function command(pkg, clock, files = []) {
  const script = pkg?.scripts?.test ?? (files.some((f) => TEST.test(f)) ? "bun test" : "");
  const parts = String(script).split("&&").map((s) => s.trim().split(/\s+/));
  const own = parts.find(([a, b]) => (a === "bun" && b === "test") || (a === "node" && b === "--test"));
  if (!own) return null;
  const rest = own.slice(2);
  if (!rest.every((w) => PLAIN.test(w))) return null;
  return own[0] === "bun" ? ["bun", "test", "--preload", clock, ...rest] : ["node", "--import", clock, "--test", "--test-reporter=tap", ...rest];
}

const clean = (s) => s.replace(/[\u0000-\u001f\u007f`<]+/g, " ").trim().slice(0, 120);
/** The names of the failed tests in the output of `bun test` or of node's TAP reporter, or null where the run did not get to its end. */
export function failed(out) {
  const lines = out.split("\n");
  if (!lines.some((l) => /^\s*\d+ fail$|^# fail \d+$/.test(l))) return null;
  const names = lines.map((l) => (l.startsWith("(fail) ") ? l.slice(7).replace(/ \[[\d.]+m?s\]$/, "") : /^not ok \d+ - (.*)$/.exec(l)?.[1])).filter(Boolean);
  return [...new Set(names.map(clean).filter(Boolean))];
}

/** `today` is what failed with the real clock, `later` is [[days, names]]. What fails today as well is no matter of the day. */
export function onlyLater(today, later) {
  const seen = new Set(today), out = [];
  for (const [days, names] of later) for (const name of names) if (!seen.has(name)) { seen.add(name); out.push({ days, name }); }
  return out;
}

export const lines = (found) => found.slice(0, MOST).map(({ days, name }) =>
  `${TITLE}"${name}" passes today and fails with the clock ${days} days ahead. Give the test a day of its own, or make its dates relative to now. If it watches something that runs out, such as security.txt, renew that and leave the test.`);

/** The parts of the run → { at, looked, repos }, the shape brokenSites() reads. The parts were written beside code of other repositories, so everything is checked again. */
export function join(parts, org, at) {
  const repos = {};
  let looked = 0;
  for (const p of parts) {
    for (const [name, found] of Object.entries(p ?? {})) {
      if (!/^[\w.-]{1,100}$/.test(name) || !Array.isArray(found)) continue;
      looked++;
      const good = found.filter((f) => DAYS.includes(f?.days) && typeof f.name === "string").map((f) => ({ days: f.days, name: clean(f.name) }));
      if (good.length) repos[`${org}/${name}`] = lines(good);
    }
  }
  return { at, looked, repos };
}
