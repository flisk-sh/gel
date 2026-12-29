// Guards the guard: the branch rulesets that make GEL's checks required. One was saved with no rules for over an hour
// (flisk-sh/gel, 2026-12-20 18:50 to 20:00 UTC) and PRs merged before any check ran. No I/O here, so tests run every case.

// What each default branch must still require.
export const WATCH = [
  { repo: "gel", checks: ["gel / GEL guards", "selftest"] },
  { repo: "secrets", checks: ["rotator"], pins: { rotator: 15368 } }, // pins: the app a check must come from, so no other app can post it
  { repo: ".github", checks: ["gel / GEL guards"] },
  // flisk-sh/flisk-tools#127 merged itself with Web red: only GEL guards was required, and auto-merge does not wait for the rest
  { repo: "awesome-claude-skills", checks: ["gel / GEL guards", "Web", "Worker bundle"] },
  // flisk-sh/chat#1198 was merged by an admin with `test` red, and the site stopped updating until #1199.
  // bypass: the only kinds of actor that may skip the ruleset; anyone else on its bypass list is taken off it
  { repo: "chat", checks: ["gel / GEL guards", "test", "CI passed"], pins: { test: 15368, "CI passed": 15368 }, bypass: ["DeployKey"] },
  // flisk-sh/.github ADR 0014: nothing merges before its tests finish, and nobody bypasses it. `CI passed` is the last job of the
  // workflow with the tests. compose-index is not here: its daily job pushes data to main itself, which this rule would stop.
  ...["badges", "cogito", "fliskos", "trends"].map((repo) => ({ repo, checks: ["gel / GEL guards", "CI passed"], pins: { "CI passed": 15368 }, bypass: ["DeployKey"] })),
  // these three do not run the GEL guards on every pull request, so `CI passed` is all they can require
  ...["browser", "code", "control"].map((repo) => ({ repo, checks: ["CI passed"], pins: { "CI passed": 15368 }, bypass: ["DeployKey"] })),
];

/** rules: GET /repos/{repo}/rules/branches/{default}. The expected checks no rule requires, in order. */
export function missingChecks(rules, expected) {
  const have = new Set((rules ?? []).filter((r) => r.type === "required_status_checks").flatMap((r) => (r.parameters?.required_status_checks ?? []).map((c) => c.context)));
  return expected.filter((c) => !have.has(c));
}

/** The ruleset to repair: a branch ruleset on the default branch that already requires checks, else the one GEL named. */
export function pickRuleset(rulesets) {
  const onDefault = rulesets.filter((r) => r.target === "branch" && (r.conditions?.ref_name?.include ?? []).includes("~DEFAULT_BRANCH"));
  return onDefault.find((r) => r.rules?.some((x) => x.type === "required_status_checks")) ?? onDefault.find((r) => r.name === "GEL required") ?? null;
}

/** The POST body for a repository that has no ruleset on its default branch yet. Nobody may skip it. */
export const newRuleset = (checks, pins = {}) =>
  withChecks({ name: "GEL required", target: "branch", conditions: { ref_name: { include: ["~DEFAULT_BRANCH"], exclude: [] } }, rules: [], bypass_actors: [] }, checks, pins);

/** Who may skip the ruleset but should not: its bypass actors of a kind not in `allowed`. No `allowed` means the list is not watched. */
export const extraBypass = (ruleset, allowed) => (allowed ? (ruleset?.bypass_actors ?? []).filter((a) => !allowed.includes(a.actor_type)) : []);

/** The PUT body: the ruleset as it is, active, with the missing checks added and, given `bypass`, only those kinds of bypass actor. */
export function withChecks(ruleset, missing, pins = {}, bypass) {
  const entry = (context) => (pins[context] ? { context, integration_id: pins[context] } : { context });
  const rules = (ruleset.rules ?? []).map((r) => JSON.parse(JSON.stringify(r)));
  const own = rules.find((r) => r.type === "required_status_checks");
  if (own) own.parameters.required_status_checks.push(...missing.map(entry));
  else if (missing.length) rules.push({ type: "required_status_checks", parameters: { do_not_enforce_on_create: true, strict_required_status_checks_policy: false, required_status_checks: missing.map(entry) } });
  const { name, target, conditions, bypass_actors } = ruleset;
  const extra = extraBypass(ruleset, bypass);
  return { name, target, enforcement: "active", conditions, rules, bypass_actors: extra.length ? bypass_actors.filter((a) => !extra.includes(a)) : bypass_actors };
}

/**
 * Pure: who saved the version that dropped the checks. `history` is GET .../rulesets/{id}/history (newest first), each
 * entry with actor and updated_at; `versions(id)` reads one in full. The oldest version, going back, that still lacks them.
 */
export function culprit(history, expected, version) {
  let found = null;
  for (const h of history) {
    if (!missingChecks(version(h.version_id).state?.rules, expected).length) break;
    found = h;
  }
  return found ? `${found.actor?.type ?? "An actor"} ${found.actor?.login ?? found.actor?.id} saved the version without them at ${found.updated_at}.` : "";
}

export const title = (repo) => `GEL ruleset: ${repo} lost required checks`;

export function issueBody({ repo, missing, outcome }) {
  return `The ruleset on the default branch of flisk-sh/${repo} no longer requires: ${missing.map((c) => `\`${c}\``).join(", ")}.\n\n${outcome}\n\nChecked by scripts/ruleset-watch.mjs (workflow ruleset-watch.yml, hourly).`;
}

/**
 * One repository. read(): its effective branch rules. rulesets(): the list with each ruleset in full (needs an admin token,
 * null without one). put(id, body): save it. create(body), optional: make one where there is none. raise(title, body), close(title, why): the alarm issue.
 * `bypass` (optional): the kinds of actor that may skip the ruleset. GitHub shows the list to an admin token only, so it is
 * watched only when rulesets() can be read. Returns what happened: ok, restored, alarm.
 */
export function watchOne({ repo, checks, pins, bypass, read, rulesets, put, create, raise, close, who = () => "", apply = true }) {
  let missing;
  try { missing = missingChecks(read(), checks); } catch (e) {
    raise(title(repo), issueBody({ repo, missing: checks, outcome: `The rules could not be read (${String(e.message).split("\n")[0]}), so nothing is known about them.` }));
    return "alarm";
  }
  if (!missing.length && bypass && rulesets) return watchBypass({ repo, bypass, rulesets, put, raise, close, apply });
  if (!missing.length) { close(title(repo), "The required checks are back."); return "ok"; }
  const by = (() => { try { return who(); } catch { return ""; } })();
  let outcome = "No token with admin rights is available to this job, so nothing was put back.";
  if (rulesets && apply) {
    try {
      const target = pickRuleset(rulesets());
      if (!target && create) {
        create(newRuleset(checks, pins));
        if (!missingChecks(read(), checks).length) {
          outcome = "There was no ruleset on the default branch, so one was made that requires them.";
          raise(title(repo), issueBody({ repo, missing, outcome }));
          close(title(repo), outcome);
          return "restored";
        }
        outcome = "A ruleset was made with them, but they are still not required.";
      } else if (!target) outcome = "No branch ruleset on the default branch was found to repair.";
      else {
        const off = extraBypass(target, bypass).map(actorName).join(", ");
        put(target.id, withChecks(target, missing, pins, bypass));
        if (!missingChecks(read(), checks).length) {
          outcome = `Put back automatically: ruleset "${target.name}" (${target.id}) now requires them again.${off ? ` Taken off its bypass list: ${off}.` : ""} Nothing else in it changed.${by ? ` ${by}` : ""}`;
          raise(title(repo), issueBody({ repo, missing, outcome }));
          close(title(repo), outcome);
          return "restored";
        }
        outcome = `Ruleset "${target.name}" (${target.id}) was saved with them, but they are still not required.`;
      }
    } catch (e) { outcome = `The token could not repair it (${String(e.message).split("\n")[0]}).`; }
  }
  raise(title(repo), issueBody({ repo, missing, outcome: by ? `${outcome} ${by}` : outcome }));
  return "alarm";
}

const actorName = (a) => (a.actor_type === "RepositoryRole" && a.actor_id === 5 ? "Repository admin" : [a.actor_type, a.actor_id].filter(Boolean).join(" "));

/** The checks are all required: take off the bypass list everyone who is not of an allowed kind. */
function watchBypass({ repo, bypass, rulesets, put, raise, close, apply }) {
  const alarm = `GEL ruleset: ${repo} lets others skip its checks`;
  const body = (outcome) => `${outcome}\n\nWho may skip the checks of flisk-sh/${repo} is \`bypass\` in \`WATCH\`, lib/ruleset-watch.mjs. Checked by scripts/ruleset-watch.mjs (workflow ruleset-watch.yml, hourly).`;
  let extra = [];
  try {
    const target = pickRuleset(rulesets());
    if (!Array.isArray(target?.bypass_actors)) throw new Error("GitHub did not show the list");
    extra = extraBypass(target, bypass);
    if (extra.length && apply) {
      put(target.id, withChecks(target, [], {}, bypass));
      if (extraBypass(pickRuleset(rulesets()), bypass).length) throw new Error("the list was saved but did not change");
    }
  } catch (e) {
    raise(alarm, body(`The bypass list could not be checked or repaired (${String(e.message).split("\n")[0]}).`));
    return "alarm";
  }
  const names = extra.map(actorName).join(", ");
  if (extra.length && !apply) { raise(alarm, body(`On the bypass list, but not allowed: ${names}.`)); return "alarm"; }
  if (extra.length) raise(alarm, body(`Taken off the bypass list: ${names}. Nothing else changed.`));
  close(alarm, extra.length ? `Taken off the bypass list: ${names}.` : "Only allowed actors can skip the checks.");
  close(title(repo), "The required checks are back.");
  return extra.length ? "restored" : "ok";
}
