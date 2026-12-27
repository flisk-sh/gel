// Moves a consumer repo's GEL pin in .github/workflows/gel.yml, gel-fix.yml and endowment.yml to one commit, everywhere it appears:
//   uses: flisk-sh/gel/.github/workflows/gel.yml@<sha> # <comment>   (the reusable workflow; gel-fix.yml and endowment.yml too)
//   uses: flisk-sh/gel@<sha> # <comment>                             (the action)
//   with: { gel_ref: <sha> }
// All get the same SHA, which also repairs a repo where they had drifted apart. A tag or branch pin (@v1) is left alone.
import { expandLevels } from "./levels.mjs";
import { changesRequested } from "./reviews.mjs";
import { parseYaml } from "./yaml-lite.mjs";
import { defaultBlock } from "./config.mjs";
import { HOUSES } from "./houses.mjs";
import { reportsByItself } from "./guards.mjs";

const USES = /(flisk-sh\/gel(?:\/\.github\/workflows\/(?:gel(?:-fix)?|endowment)\.yml)?@)[0-9a-f]{40}([ \t]*#[^\n]*)?/g;
const REF = /(gel_ref:[ \t]*["']?)[0-9a-f]{40}/g;

// The SHAs the file pins now, deduplicated.
export function pinsIn(text) {
  const out = new Set();
  for (const m of text.matchAll(/flisk-sh\/gel(?:\/\.github\/workflows\/(?:gel(?:-fix)?|endowment)\.yml)?@([0-9a-f]{40})/g)) out.add(m[1]);
  for (const m of text.matchAll(/gel_ref:[ \t]*["']?([0-9a-f]{40})/g)) out.add(m[1]);
  return [...out];
}

// GUARD_NAMES as written in lib/guards.mjs at some commit.
export function guardNamesIn(source) {
  const m = /export const GUARD_NAMES = \[([^\]]*)\]/.exec(source);
  if (!m) throw new Error("GUARD_NAMES not found in lib/guards.mjs");
  return [...m[1].matchAll(/"([a-z0-9-]+)"/g)].map((x) => x[1]);
}

// Whether the engine at some commit reads the CI inputs, from its lib/config.mjs. An older one ignores them.
export const readsInputs = (configSource) => /export const INPUT_ENV\b/.test(configSource);

// The `with:` block of every GEL call in a workflow file; [] when the file cannot be read.
export function callerInputs(text) {
  let doc;
  try { doc = parseYaml(text); } catch { return []; }
  return Object.values(doc?.jobs ?? {}).flatMap((job) => [job, ...(job?.steps ?? [])])
    .filter((s) => /^flisk-sh\/gel(\/\.github\/workflows\/gel\.yml)?@/.test(s?.uses ?? ""))
    .map((s) => s.with ?? {});
}

// The mode a call sets through its inputs, or undefined. An expression is unknown until the run, so it counts as "block".
function inputMode(w) {
  const mode = String(w.mode ?? "").trim();
  const config = String(w.config ?? "").trim();
  if (mode.includes("${{")) return "block";
  if (mode) return mode;
  if (config.includes("${{")) return "block";
  try { return JSON.parse(config).mode; } catch { return undefined; }
}

// A bump must not start blocking on a guard that did not block before. Under "mode": "block" every guard docs/gel.json
// does not list blocks; before acc34be (2026-11-24) an unlisted guard only warned, and a guard newer than the old pin
// did not run at all. `old` is one entry per pin the repo had: { guards: GUARD_NAMES there, unlistedBlocks: true when
// that pin already blocked unlisted guards, readsInputs: true when it honoured the caller's inputs }. Returns the file with each such guard listed as "report", or null when
// nothing changes. A listed guard keeps its level, so nothing that blocked before is lowered.
// A check that reports by itself (ADR 0086) needs no line. `byItself` is that test, replaceable in a test.
// `callers` (callerInputs) can set mode "block" with no word of it in the file; `cfgText` is null when there is no file.
export function reportNewGuards(cfgText, targetGuards, old, callers = [], byItself = reportsByItself) {
  let cfg;
  try { cfg = cfgText === null ? {} : JSON.parse(cfgText); } catch { return null; }
  const modes = callers.length ? callers.map((w) => inputMode(w) ?? cfg?.mode) : [cfg?.mode];
  if (!modes.includes("block")) return null;
  const listed = cfg.guards ?? {};
  const named = expandLevels(listed); // a family line covers its checks
  // a mode that only the caller sets did nothing on a pin that ignored inputs
  const blockedUnlisted = (o) => o.unlistedBlocks && (cfg.mode === "block" || o.readsInputs);
  // with no mode in the file, the guards that block by default (this job runs in the Flisk house) already blocked, and listing one as "report" would lower it
  const blockedByDefault = (g) => cfg.mode === undefined && defaultBlock(HOUSES.flisk).includes(g) && old.some((o) => o.guards.includes(g));
  // shared-ci and site-chrome are rules of the org, not findings to study first (ADR-0009, ADR 0030): a bump never turns them down to "report"
  const added = targetGuards.filter((g) => g !== "shared-ci" && g !== "site-chrome" && !byItself(g) && !(g in named) && !blockedByDefault(g) && old.some((o) => !o.guards.includes(g) || !blockedUnlisted(o)));
  if (!added.length) return null;
  // creating the file wakes the guards that stay quiet without one, so they start as warnings too
  if (cfgText === null) added.push(...["status-declared", "north-star"].filter((g) => targetGuards.includes(g) && !added.includes(g)));
  cfg.guards = { ...listed, ...Object.fromEntries(added.map((g) => [g, "report"])) };
  return { text: JSON.stringify(cfg, null, 2) + "\n", added };
}

// --max N: how many PRs one run may open or move. Default 25; a bad value falls back to the default, "all" lifts the cap.
export const DEFAULT_MAX = 25;
export function parseMax(raw) {
  if (raw === undefined) return DEFAULT_MAX;
  if (raw === "all") return Infinity;
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : DEFAULT_MAX;
}

// A repo whose bump PR already sits on the target with auto-merge on needs no further API calls and does not count against --max.
// `pr` is { pins: SHAs pinned on the bump branch, autoMergeRequest } for the open bump PR, or null when there is none.
export function prAlreadyCurrent(pr, target, wantAutoMerge) {
  if (!pr) return false;
  const pins = pr.pins ?? [];
  if (pins.length !== 1 || pins[0] !== target) return false;
  return !wantAutoMerge || Boolean(pr.autoMergeRequest);
}

// Every check run on a commit finished, at least one ran, and none failed.
export function allChecksGreen(runs) {
  return runs.length > 0 && runs.every((c) => c.status === "completed" && ["success", "skipped", "neutral"].includes(c.conclusion));
}

// May a bump PR be merged directly: all checks green and no merge conflict.
export function canMergeGreen(runs, mergeStateStatus, pr) {
  return !changesRequested(pr) && mergeStateStatus !== "DIRTY" && allChecksGreen(runs);
}

// Turn on auto-merge: try it; if the repo has "Allow auto-merge" off, turn the setting on once and retry; if it still fails
// (a private repo on a plan without the feature), merge directly when the PR is green. Side effects are injected:
//   attempt()       -> "" on success, else the reason
//   enableSetting() -> turns the repo setting on, throws on failure
//   mergeGreen()    -> true when it merged the PR, false when it is not green or not mergeable yet
// Returns { outcome: "auto" | "auto-after-setting" | "merged-green" | "manual", err }.
export function autoMergeWithFallback({ attempt, enableSetting, mergeGreen }) {
  const first = (e) => String(e?.stderr ?? e?.message ?? e).split("\n")[0];
  let err = attempt();
  if (!err) return { outcome: "auto", err: "" };
  if (/auto merge is not allowed/i.test(err)) {
    try { enableSetting(); err = attempt(); if (!err) return { outcome: "auto-after-setting", err: "" }; }
    catch (e) { err = first(e); }
  }
  try { if (mergeGreen()) return { outcome: "merged-green", err }; } catch (e) { err = first(e); }
  return { outcome: "manual", err };
}

// The file with every pin set to `sha`, or null when it has no pin to move. `version` is the newest release tag the commit
// contains (v1.17.0): the comment becomes `# v1.17.0 (+abc1234)`, since some repos check that every pin carries a `# vN` comment.
export function bumpPin(text, sha, version) {
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error(`not a full commit SHA: ${sha}`);
  if (!pinsIn(text).length) return null;
  return text.replace(USES, `$1${sha} # ${version ? `${version} (+${sha.slice(0, 7)})` : `main ${sha.slice(0, 7)}`}`).replace(REF, `$1${sha}`);
}

/**
 * ADR-0009: a repo whose own deploy or release workflow the shared-ci guard fails cannot take a new pin until it uses the
 * shared CI, so a bump would only open a red PR. True when it has such findings and its docs/gel.json does not already
 * turn the guard down (mode "report", or shared-ci "report" or "off").
 */
export function heldBySharedCi(findings, cfgText) {
  if (!findings?.length) return false;
  let cfg = null;
  try { cfg = cfgText ? JSON.parse(cfgText) : null; } catch { /* unreadable config: the guard's default stands */ }
  const level = expandLevels(cfg?.guards)["shared-ci"];
  if (cfg?.mode === "report" || level === "report" || level === "off") return false;
  return true;
}
