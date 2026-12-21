// Turns the endowment check on in the pilot repos (docs/endowment/pilots.json). It decides, per repo, whether to wait, to do
// nothing or which files a pull request writes. No I/O of its own: scripts/endowment-rollout.mjs passes the readers in `io`.
// A repo waits while a pull request would turn its CI red or measure nothing: its pinned gel commit has no endowment guard,
// the site's endpoint is not deployed, the key is not set, or its code does not send the event. A repo whose code has not
// sent the event for the whole measured window gets "judge_after": it measures at once and is judged once the window is full.
import { guardNamesIn } from "./bump-pin.mjs";
import { parseYaml } from "./yaml-lite.mjs";

export const CONFIG = "docs/gel.json";
export const CALLER = ".github/workflows/endowment.yml";
export const GEL_CI = ".github/workflows/gel.yml";
const GEL = "flisk-sh/gel";

const words = (s) => (typeof s === "string" ? s.trim().split(/\s+/).filter(Boolean).length : 0);

/** docs/endowment/pilots.json -> the pilots. Throws on an entry the job must not act on: its values go into a workflow file. */
export function readPilots(text) {
  const pilots = JSON.parse(text)?.pilots;
  if (!Array.isArray(pilots)) throw new Error('pilots.json needs a "pilots" list');
  for (const p of pilots) {
    const bad = (why) => { throw new Error(`pilot ${p?.repo}: ${why}`); };
    if (!/^flisk-sh\/[A-Za-z0-9._-]+$/.test(p?.repo ?? "")) bad("repo must be flisk-sh/<name>");
    // the merge job lands a fleet pull request in the key-holding repository too, so it is never a pilot
    if (p.repo === "flisk-sh/secrets") bad("flisk-sh/secrets is merged by a person, not by this job");
    const e = p.endowment;
    if (words(e?.owned) < 3 || words(e?.given_at) < 3) bad('"owned" and "given_at" need at least 3 words');
    if (!e.url === !e.measure) bad('set exactly one of "url" and "measure"');
    if (e.url && (!URL.canParse(e.url) || new URL(e.url).protocol !== "https:" || /[\s"'`$\\]/.test(e.url))) bad('"url" must be a plain https link');
    if (p.measure_secret !== undefined && !/^[A-Z][A-Z0-9_]*$/.test(p.measure_secret)) bad('"measure_secret" must be a secret name');
    if (e.url && !p.measure_secret) bad('a "url" answers only its owner: set "measure_secret"');
  }
  return pilots;
}

/** The gel commits that judge a repo's pull requests: every gel_ref and action pin in gel.yml. A tag pin gives none. */
export function engineRefs(gelYml) {
  const code = gelYml.split("\n").filter((l) => !/^\s*#/.test(l)).join("\n");
  return [...new Set([...code.matchAll(/(?:gel_ref:[ \t]*["']?|flisk-sh\/gel@)([0-9a-f]{40})/g)].map((m) => m[1]))];
}

const APP_FILE = /\.([cm]?[jt]sx?|html|vue|svelte|astro)$/;
const NOT_SHIPPED = /(^|\/)(tests?|__tests__|e2e|testers|evals|docs|scripts|node_modules|dist|vendor)\/|\.(test|spec|generated|min)\./;
export const isAppFile = (path) => APP_FILE.test(path) && !NOT_SHIPPED.test(path);

/** True when the code sends the Flisk Analytics event: flisk('owned'), flisk?.('owned') or data-flisk-event="owned". */
export function sendsEvent(text, event) {
  const e = event.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`flisk(\\?\\.)?\\(\\s*\\\\?["'\`]${e}\\\\?["'\`]|data-flisk-event\\s*=\\s*\\\\?["']${e}\\\\?["']`).test(text);
}

/** The weekly caller of gel's reusable endowment workflow, pinned to `sha`. The config says what to measure. */
export function callerWorkflow(pilot, sha, version) {
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error(`not a full commit SHA: ${sha}`);
  const secrets = pilot.measure_secret ? `    secrets:\n      measure_secret: \${{ secrets.${pilot.measure_secret} }}\n` : "";
  return `name: Endowment

# Every Monday: measures the endowment in docs/gel.json and pushes the number to the endowment branch, where the GEL
# endowment guard reads it. Added by flisk-sh/gel (its Ensure endowment workflow).
on:
  schedule:
    - cron: "41 5 * * 1"
  workflow_dispatch:

permissions:
  contents: read

concurrency:
  group: endowment
  cancel-in-progress: false

jobs:
  measure:
    permissions:
      contents: write
    uses: ${GEL}/.github/workflows/endowment.yml@${sha} # ${version ? `${version} (+${sha.slice(0, 7)})` : `main ${sha.slice(0, 7)}`}
    with:
      gel_ref: ${sha}
${secrets}`;
}

/** Why GitHub would refuse `caller` against the reusable workflow text, or null. An undeclared or missing value fails the run. */
export function callerProblem(reusable, caller) {
  const call = parseYaml(reusable)?.on?.workflow_call;
  if (call === undefined) return "it is not a reusable workflow";
  const job = parseYaml(caller).jobs.measure;
  for (const [kind, given] of [["inputs", job.with ?? {}], ["secrets", job.secrets ?? {}]]) {
    const declared = call?.[kind] ?? {};
    const unknown = Object.keys(given).find((k) => !(k in declared));
    if (unknown) return `it takes no ${kind.slice(0, -1)} "${unknown}"`;
    const missing = Object.keys(declared).find((k) => String(declared[k]?.required) === "true" && !(k in given));
    if (missing) return `it requires the ${kind.slice(0, -1)} "${missing}"`;
  }
  return null;
}

/** docs/gel.json with the pilot's block and the guard on "report" (a repo's "off" stays). `text` is null without a file. */
export function addConfig(text, block) {
  const cfg = text === null ? {} : JSON.parse(text);
  const level = cfg.guards?.endowment === "off" ? "off" : "report";
  return JSON.stringify({ ...cfg, guards: { ...cfg.guards, endowment: level }, endowment: block }, null, 2) + "\n";
}

/**
 * One pilot -> { state, why, files?, base?, sha? }. state: "open" (write `files`), "done", "wait" (a later run tries again)
 * or "left" (a person said no, or the file cannot be read as JSON).
 * io: info(repo) -> { base, archived }; read(repo, path, ref) -> text or null; prs(repo) -> [{ url, state }] of this job's
 * branch, newest first; tree(repo, ref) -> [{ path, size }]; commitBefore(repo, branch, date) -> the newest commit of that
 * date or older, or null; hasSecret(repo, name) -> false only when surely missing; endpointLive(url) -> boolean;
 * version(sha) -> release tag or undefined.
 */
export async function planPilot(pilot, io, now = Date.now()) {
  const { repo } = pilot;
  const out = (state, why) => ({ state, why });
  const { base, archived } = io.info(repo);
  if (archived) return out("done", "archived");
  const cfgText = io.read(repo, CONFIG, base);
  let cfg = {};
  if (cfgText !== null) try { cfg = JSON.parse(cfgText); } catch { return out("left", `${CONFIG} is not valid JSON`); }
  if (cfg.status === "archived") return out("done", "archived");
  const hasCaller = io.read(repo, CALLER, base) !== null;
  if (cfg.endowment != null && hasCaller) return out("done", "already on");
  const [pr] = io.prs(repo);
  if (pr) return out(pr.state === "CLOSED" ? "left" : "done", `${pr.url} is ${pr.state.toLowerCase()}${pr.state === "CLOSED" ? " without a merge: the repo said no" : ""}`);

  const gelYml = io.read(repo, GEL_CI, base);
  const refs = gelYml === null ? [] : engineRefs(gelYml);
  if (!refs.length) return out("wait", `no pinned gel commit in ${GEL_CI}`);
  for (const ref of refs) {
    const source = io.read(GEL, "lib/guards.mjs", ref);
    if (source === null || !guardNamesIn(source).includes("endowment")) return out("wait", `its gel pin ${ref.slice(0, 7)} has no endowment guard yet`);
  }
  const sha = refs[0];
  const caller = callerWorkflow(pilot, sha, io.version(sha));
  if (!hasCaller) {
    const reusable = io.read(GEL, CALLER, sha);
    const problem = reusable === null ? "there is no endowment workflow" : callerProblem(reusable, caller);
    if (problem) return out("wait", `at gel ${sha.slice(0, 7)} ${problem}`);
  }
  if (pilot.measure_secret && io.hasSecret(repo, pilot.measure_secret) === false) return out("wait", `the secret ${pilot.measure_secret} is not set`);
  const { url } = pilot.endowment;
  let block = pilot.endowment;
  if (url) {
    if (!(await io.endpointLive(url))) return out("wait", `${new URL(url).origin} does not serve ${new URL(url).pathname} yet`);
    const query = new URL(url).searchParams;
    const event = query.get("event") || "owned";
    const sentAt = (ref) => io.tree(repo, ref).some((f) => isAppFile(f.path) && f.size < 1_000_000 && sendsEvent(io.read(repo, f.path, ref) ?? "", event));
    if (!sentAt(base)) return out("wait", `its code does not send the "${event}" event yet`);
    // Every visitor of the window is in the share's denominator. One from before the code sent the event cannot count as
    // endowed, so a window that starts earlier reads too low: the share is not judged until the window is full.
    const days = Number(query.get("days")) || 30;
    const start = io.commitBefore(repo, base, new Date(now - days * 86_400_000).toISOString());
    if (!start || !sentAt(start)) {
      // an older guard ignores judge_after and would report that miss
      if (!refs.every((ref) => io.read(GEL, "guards/endowment/index.mjs", ref)?.includes("judge_after"))) return out("wait", `its gel pin ${sha.slice(0, 7)} cannot hold judging back yet`);
      block = { ...block, judge_after: new Date(now + days * 86_400_000).toISOString().slice(0, 10) };
    }
  }

  const files = [];
  if (cfg.endowment == null) files.push({ path: CONFIG, content: addConfig(cfgText, block) });
  if (!hasCaller) files.push({ path: CALLER, content: caller });
  return { state: "open", why: files.map((f) => f.path).join(", "), files, base, sha };
}
