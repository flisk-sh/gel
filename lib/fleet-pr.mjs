// Lands one fleet PR (scripts/codeowners.mjs, scripts/deploy-event.mjs): squash auto-merge where the repo requires checks;
// where it requires none, auto-merge would land the PR before any check ran, so a later run merges it once every check is
// green. `gh`, `api` and `post` are the caller's (they hold the token); `tally` gets auto, merged, waiting and manual.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { canMergeGreen, autoMergeWithFallback } from "./bump-pin.mjs";

/**
 * Pure: does the PR branch hold a commit this job did not make? `commits` as the pulls API lists them. A job that rebuilds
 * its branch with a force push asks this first, so a fix someone pushed by hand is never thrown away.
 */
export const handMade = (commits, login, title) => commits.some((c) => c.author?.login !== login || c.commit.message.split("\n")[0] !== title);

/**
 * The gh helpers every fleet script uses, and its common flags (--apply, --org, --only, --max). Exits when gh is missing
 * or GEL_PAUSE is set. `read` returns null only for "not found": a file it could not read is never written over.
 */
export function fleetGh(argv, parseMax) {
  const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : undefined; };
  const GH = process.env.GH_BIN || ["/usr/bin/gh", "/usr/local/bin/gh", "/opt/homebrew/bin/gh"].find((p) => existsSync(p));
  if (!GH) { console.log("stop  gh not found in /usr/bin, /usr/local/bin or /opt/homebrew/bin (set GH_BIN)"); process.exit(1); }
  const gh = (...a) => execFileSync(GH, a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26 });
  const api = (...a) => JSON.parse(gh("api", ...a) || "null");
  const post = (path, body, method = "POST") => JSON.parse(execFileSync(GH, ["api", "-X", method, path, "--input", "-"], { input: JSON.stringify(body), encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], maxBuffer: 1 << 26 }));
  const firstLine = (e) => String(e.stderr ?? e.message).split("\n")[0];
  const notFound = (e) => /404|Not Found/.test(String(e.stderr ?? e.message));
  const read = (repo, path, ref) => {
    try { return Buffer.from(api(`repos/${repo}/contents/${path}?ref=${ref}`).content, "base64").toString("utf8"); }
    catch (e) { if (notFound(e)) return null; throw e; }
  };
  if (["1", "true", "on", "yes"].includes(String(process.env.GEL_PAUSE ?? "").toLowerCase())) { console.log("GEL_PAUSE is set: nothing to do"); process.exit(0); }
  const apply = argv.includes("--apply");
  const me = apply ? (process.env.GEL_BOT_LOGIN ? api(`users/${encodeURIComponent(process.env.GEL_BOT_LOGIN)}`) : api("user")) : null;
  const signoff = me ? `Signed-off-by: ${me.name || me.login} <${me.id}+${me.login}@users.noreply.github.com>` : "";
  return { opt, gh, api, post, firstLine, notFound, read, apply, me, signoff, org: opt("org") ?? "flisk-sh", only: opt("only")?.split(",").filter(Boolean), max: parseMax(opt("max")) };
}

export function makeSettle({ gh, api, post, firstLine, tally, log = console.log }) {
  const requiredCache = new Map();
  const requiredChecks = (repo, base) => {
    const key = `${repo}@${base}`;
    if (!requiredCache.has(key)) {
      const names = new Set();
      try { for (const r of api(`repos/${repo}/rules/branches/${base}`)) for (const c of r.parameters?.required_status_checks ?? []) names.add(c.context); } catch { /* no rulesets */ }
      try { for (const c of api(`repos/${repo}/branches/${base}/protection/required_status_checks`).contexts ?? []) names.add(c); } catch { /* not protected */ }
      requiredCache.set(key, [...names]);
    }
    return requiredCache.get(key);
  };
  const mergeIfGreen = (prUrl, repo) => {
    const v = JSON.parse(gh("pr", "view", prUrl, "--json", "headRefOid,mergeStateStatus,reviewDecision"));
    const runs = api(`repos/${repo}/commits/${v.headRefOid}/check-runs?per_page=100`).check_runs ?? [];
    if (!canMergeGreen(runs, v.mergeStateStatus, v.reviewDecision)) return false;
    gh("pr", "merge", prUrl, "--squash", "--delete-branch");
    return true;
  };
  return (repo, base, prUrl) => {
    // auto-merge ignores a change request where no review is required: take it off and leave the PR to its reviewer
    if (JSON.parse(gh("pr", "view", prUrl, "--json", "reviewDecision")).reviewDecision === "CHANGES_REQUESTED") {
      try { gh("pr", "merge", prUrl, "--disable-auto"); } catch { /* it was not on */ }
      tally.waiting++; log(`wait  ${repo} a reviewer requested changes`); return;
    }
    if (!requiredChecks(repo, base).length) {
      if (mergeIfGreen(prUrl, repo)) { tally.merged++; log(`merge ${repo} (no required checks, all green)`); }
      else { tally.waiting++; log(`wait  ${repo} requires no checks: a later run merges it once its checks are green`); }
      return;
    }
    const { outcome, err } = autoMergeWithFallback({
      attempt: () => { try { gh("pr", "merge", prUrl, "--auto", "--squash"); return ""; } catch (e) { return firstLine(e); } },
      enableSetting: () => { post(`repos/${repo}`, { allow_auto_merge: true }, "PATCH"); log(`set   ${repo} allow_auto_merge on`); },
      mergeGreen: () => mergeIfGreen(prUrl, repo),
    });
    if (outcome === "merged-green") { tally.merged++; log(`merge ${repo} (auto-merge unavailable, every check green)`); }
    else if (outcome === "manual") { tally.manual++; log(`manual ${repo} auto-merge not on, not mergeable yet: ${err}`); }
    else { tally.auto++; log(`auto  ${repo} merges when its checks pass`); }
  };
}
