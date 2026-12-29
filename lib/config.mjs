import { existsSync, readFileSync } from "node:fs";
import { baseReader } from "./diff.mjs";
import { HOUSE_FILE, parseHouse } from "./own-house.mjs";
import { join } from "node:path";
import { CARDS, GUARD_NAMES, reportsByItself } from "./guards.mjs";
import { HOUSES, houseFor, houseOf, repoName } from "./houses.mjs";
import { expandLevels, expandNames, isName, namedChecks } from "./levels.mjs";

// Guards that block with no config at all, and under no "mode": a miss is an exposure (a key, an open token,
// a broken file), not a style point. A house adds its own ("block" in house/<name>/house.json). A repo opts out per guard in docs/gel.json ("report" or "off"), or
// keeps everything advisory with a top-level "mode": "report".
export const DEFAULT_BLOCK = ["secret-scan", "conflict-markers", "public-env-secrets", "workflow-permissions"];
/** What blocks with no config in a repository of this house (null: a stranger). */
export const defaultBlock = (house) => [...DEFAULT_BLOCK, ...(house?.block ?? [])];

/** The checks that the lists mark as blocking: Core's, and those of a house in that house. */
export const MARKED_BLOCK = [...DEFAULT_BLOCK, ...Object.values(HOUSES).flatMap((h) => h.block.filter((g) => houseOf(g) === h.name))];

// mode "report": nothing blocks. A guard is promoted to "block" in gel.json by a person, with the records as proof.
export const DEFAULTS = { mode: "report", guards: Object.fromEntries(GUARD_NAMES.map((g) => [g, "report"])), laneC: null, laneA: null, ignore: [], trusted_owners: [] };

// CI inputs (action.yml and the reusable workflow) arrive as these env vars; empty means unset.
export const INPUT_ENV = { mode: "GEL_MODE", block: "GEL_BLOCK", report: "GEL_REPORT", off: "GEL_OFF", config: "GEL_CONFIG" };
const LEVELS = ["block", "report", "off"];
const MODES = ["report", "block"];
// What runs outside a house when nobody chose (ADR 0122): a finding is a leak, an open door or a broken thing, never a matter of taste.
// "house-rules" is the repository's own rules. "preset": "all" runs every check.
export const STARTER = ["secret-scan", "public-env-secrets", "docker-env-secret", "conflict-markers", "bidi-chars", "workflow-permissions", "workflow-checkout-safety",
  "workflow-pipe-to-shell", "api-contract", "migrations-append-only", "done-without-green", "house-rules"];
export const PRESETS = ["starter", "all"];

// Every top-level key GEL reads. Used only to reject a misspelled key in the `config` input; tests/inputs.test.mjs fails
// when a guard reads a key that is missing here.
export const CONFIG_KEYS = ["mode", "preset", "guards", "enforce", "ignore", "trusted_owners", "house", "own_hosts", "stages", "glossary", "worker_date_floor", "mcp_retired", "mcp_versions", "laneA", "laneC", "minLane", "repo", "status", "owner", "stale_after_days",
  "adr_required", "api", "third_party_hosts", "brief", "checks_green", "click_map", "crawl_trap", "crawl-trap", "cta_label", "curl_https_only", "deploy_delivered", "endowment",
  "env_example_parity", "env-example-parity", "ends", "finished", "next", "five_second", "grasp", "html_a11y", "ice", "input_in_viewport", "install_ignore_scripts", "js_regex_backtracking", "docker_hardening", "workflow_global_install", "workflow_job_permissions", "bidi_chars", "html_sanitization", 
  "legal_pages", "legal-pages", "directory_policy", "directory-policy", "privacy_page", "privacy-page", "llm_surface", "log_injection", "mcp_server", "model_deprecation", "next_cta", "north_star", "north_star_candidate", "os_command_path",
  "perf_budget", "queue", "release_integrity", "repeat_fix", "repo_health", "requiredChecks", "risk_history", "seo_meta", "seo-meta", "site_menu",
  "site_files", "site-files", "size", "sonar_patterns", "stale_base", "tests_with_change", "verify", "worker_budget", "worker_site_hygiene",
  "workflow_checkout_safety"];

// A bad CI input stops the run with a plain message: a typo must never quietly weaken or skip a guard.
export class InputError extends Error {}
// one line: the message can quote an input, and a line break would let it start a workflow command in the log
const fail = (message) => { throw new InputError(`gel: ${message.replace(/[\r\n]+/g, " ")}`); };
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const knownGuard = (name, where) => { if (!isName(name)) fail(`unknown guard "${name}" in the ${where}`); };

// The inputs that are set, parsed and checked, or null when none is.
export function readInputs(env = process.env) {
  const raw = Object.fromEntries(Object.entries(INPUT_ENV).map(([k, v]) => [k, (env[v] ?? "").trim()]).filter(([, v]) => v));
  if (!Object.keys(raw).length) return null;
  const out = { applied: Object.keys(raw), levels: {} };
  if (raw.mode) {
    if (!MODES.includes(raw.mode)) fail(`the mode input must be "report" or "block", not "${raw.mode}"`);
    out.mode = raw.mode;
  }
  for (const level of LEVELS) for (const name of (raw[level] ?? "").split(/[\s,]+/).filter(Boolean)) {
    knownGuard(name, `${level} input`);
    if (out.levels[name] && out.levels[name] !== level) fail(`guard "${name}" is in both the ${out.levels[name]} and the ${level} input`);
    out.levels[name] = level;
  }
  out.levels = expandLevels(out.levels);
  if (raw.config) {
    let config;
    try { config = JSON.parse(raw.config); } catch (e) { fail(`the config input is not valid JSON: ${e.message}`); }
    if (!isObject(config)) fail("the config input must be a JSON object");
    for (const key of Object.keys(config)) if (!CONFIG_KEYS.includes(key)) fail(`unknown key "${key}" in the config input`);
    if ("ignore" in config && !(Array.isArray(config.ignore) && config.ignore.every((g) => typeof g === "string"))) fail('"ignore" in the config input must be an array of glob strings');
    if ("mode" in config && !MODES.includes(config.mode)) fail(`"mode" in the config input must be "report" or "block", not ${JSON.stringify(config.mode)}`);
    if ("guards" in config) {
      if (!isObject(config.guards)) fail('"guards" in the config input must be an object');
      for (const [name, level] of Object.entries(config.guards)) {
        knownGuard(name, "config input");
        if (!LEVELS.includes(level)) fail(`guard "${name}" in the config input has level ${JSON.stringify(level)}; use "block", "report" or "off"`);
      }
    }
    out.config = config;
  }
  return out;
}

// plain objects merge key by key; arrays and scalars are replaced
const merge = (a, b) => (isObject(a) && isObject(b)
  ? Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => [k, Object.hasOwn(b, k) ? merge(Object.hasOwn(a, k) ? a[k] : undefined, b[k]) : a[k]]))
  : b);

function resolveConfig(given, repo, own = null) {
  let house;
  try { house = houseFor(given.house, repo); } catch (e) { fail(e.message); }
  const theirs = merge(house?.settings ?? {}, own?.settings ?? {});
  const user = merge(theirs, given); // key by key: a repository can differ in one value of "api"
  // a house of the repository's own only adds: what it blocks, on top of the rest
  const asked = expandNames(own?.block);
  const blocks = [...defaultBlock(house), ...asked];
  // a check of a house runs in that house, and anywhere it is named: a stranger may take one of them
  const named = namedChecks([...Object.keys(user.guards ?? {}), ...(Array.isArray(user.enforce) ? user.enforce : [])]);
  const here = (g) => houseOf(g) === null || houseOf(g) === house?.name || named.has(g);
  if (user.preset !== undefined && !PRESETS.includes(user.preset)) fail(`"preset" must be "starter" or "all", not ${JSON.stringify(user.preset)}`);
  const preset = user.preset ?? (house ? "all" : "starter");
  // Outside "all", a check runs when it is in the starter set, when somebody names it, or when the repository wrote the settings it reads.
  const chosen = (g) => preset === "all" || STARTER.includes(g) || named.has(g) || asked.includes(g)
    || [...(CARDS[g].settings ?? []), ...(CARDS[g].needs ?? [])].some((k) => given[k] !== undefined);
  // A guard the file does not list takes the top-level mode: "block" blocks it, anything else leaves it advisory.
  // Before, an unlisted guard stayed "report" even under mode "block", so a new guard only warned until someone noticed.
  const unlisted = user.mode === "block" ? "block" : "report";
  // A check whose card says "level": "report" (every one added since ADR 0086) stays "report" until somebody names it, so a new check
  // turns no build red and the pin bump writes no line for it.
  const base = Object.fromEntries(GUARD_NAMES.map((g) => [g, !here(g) || !chosen(g) ? "off" : reportsByItself(g) && !asked.includes(g) ? "report" : unlisted === "report" && user.mode === undefined && blocks.includes(g) ? "block" : unlisted]));
  const cfg = { ...DEFAULTS, ...user, guards: { ...base, ...expandLevels(user.guards) } };
  const listed = expandLevels(user.guards);
  if (cfg.mode === "report") for (const g of Object.keys(cfg.guards)) if (cfg.guards[g] === "block" && !(user.mode === undefined && blocks.includes(g) && listed[g] === undefined)) cfg.guards[g] = "report";
  // "enforce" names guards that block even under mode "report": one guard can turn strict while the rest stay advisory.
  // The mcp-server promoter writes it (lib/mcp-promote.mjs). "off" stays off.
  for (const g of expandNames(cfg.enforce)) if (GUARD_NAMES.includes(g) && cfg.guards[g] !== "off") cfg.guards[g] = "block";
  cfg.house = house?.name ?? null;
  cfg.preset = preset;
  // off only because nobody chose them: "gel fix <check>" still looks, and a run says how many there are
  cfg.unchosen = GUARD_NAMES.filter((g) => here(g) && !chosen(g) && listed[g] === undefined);
  // Checks that only warn and block what a pull request adds (ADR 0111). A repository that names one itself has its own level for it.
  cfg.fresh = user.mode === "report" ? [] : [...(house?.new ?? [])].filter((g) => cfg.guards[g] === "report" && listed[g] === undefined);
  return cfg;
}

const rank = (level) => ({ off: 0, block: 2 })[level] ?? 1;

// `base`: the commit a pull request is compared with. The repository's own house is read there, so a change can't loosen what judges it.
export function loadConfig(root, env = process.env, { base } = {}) {
  // GEL lives in docs/ only, so a repo root stays clean. A root gel.json is ignored, and says so: guards it
  // configured (a blocking north star, a minLane) would otherwise go quiet without a word.
  const p = join(root, "docs", "gel.json");
  if (!existsSync(p) && existsSync(join(root, "gel.json"))) console.error("gel: ./gel.json is ignored; GEL reads docs/gel.json only. Move it: git mv gel.json docs/gel.json");
  const file = existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : {};
  const inputs = readInputs(env);
  // each is spelled out in checks first, so a family in the input wins over one check of it in the file
  const spelled = (c) => (isObject(c.guards) ? { ...c, guards: expandLevels(c.guards) } : c);
  const user = inputs?.config ? merge(spelled(file), spelled(inputs.config)) : file;
  const effective = inputs?.mode ? { ...user, mode: inputs.mode } : user;
  const repo = repoName(root, env);
  const houseSource = baseReader(root, base)?.(HOUSE_FILE) ?? (existsSync(join(root, HOUSE_FILE)) ? readFileSync(join(root, HOUSE_FILE), "utf8") : null);
  const own = houseSource == null ? null : parseHouse(houseSource).house;
  const cfg = resolveConfig(effective, repo, own);
  // asking for "block" must not lower a guard that blocks by default: with no mode anywhere, the file's rules would demote it
  const asked = expandLevels(inputs?.config?.guards);
  if (effective.mode === undefined) for (const g of [...DEFAULT_BLOCK, ...Object.values(HOUSES).flatMap((h) => h.block)]) if (asked[g] === "block") cfg.guards[g] = "block";
  // docs/gel.json is optional. Guards that only check what a repo declared in it (status-declared, north-star) have
  // nothing to check in a repo that never opted in, so they read this flag and stay quiet instead of asking for the file.
  // A config input is an opt-in too.
  if (!existsSync(p) && !inputs?.config) cfg.noConfigFile = true;
  if (!inputs) return cfg;
  // the block, report and off inputs come last and win over everything, mode "report" included
  Object.assign(cfg.guards, inputs.levels);
  cfg.unchosen = cfg.unchosen.filter((g) => inputs.levels[g] === undefined); // an input chose it, on or off
  const before = resolveConfig(file, repo, own).guards;
  cfg.inputs = {
    applied: inputs.applied,
    ...(inputs.mode && { mode: inputs.mode }),
    levels: inputs.levels,
    ...(inputs.config && { config: inputs.config }),
    changes: GUARD_NAMES.filter((g) => before[g] !== cfg.guards[g]).map((g) => ({ guard: g, from: before[g], to: cfg.guards[g], lowered: rank(cfg.guards[g]) < rank(before[g]) })),
  };
  return cfg;
}

// What `gel run` prints when any input is set. The config values are printed whole: `ignore` and other tuning keys can
// narrow what a guard checks without changing its level. The indented block keeps them literal in the step summary.
export function inputsReport({ applied, config, changes }) {
  const keys = Object.keys(config ?? {});
  const names = applied.map((n) => (n === "config" && keys.length ? `config (${keys.join(", ")})` : n));
  const unchanged = `- no guard level differs from what docs/gel.json alone gives${keys.length ? "; the config values can still weaken what a guard checks" : ""}`;
  return [`CI inputs applied: ${names.join(", ")}`,
    ...(keys.length ? ["", `    ${JSON.stringify(config)}`, ""] : []),
    ...(changes.length ? changes.map((c) => `- ${c.guard}: ${c.from} -> ${c.to}${c.lowered ? " (LOWERED)" : ""}`) : [unchanged])];
}
