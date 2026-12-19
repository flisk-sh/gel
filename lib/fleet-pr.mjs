// Lands one fleet PR (scripts/codeowners.mjs, scripts/deploy-event.mjs): squash auto-merge where the repo requires checks;
// where it requires none, auto-merge would land the PR before any check ran, so a later run merges it once every check is
// green. `gh`, `api` and `post` are the caller's (they hold the token); `tally` gets auto, merged, waiting and manual.
import { canMergeGreen, autoMergeWithFallback } from "./bump-pin.mjs";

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
    const v = JSON.parse(gh("pr", "view", prUrl, "--json", "headRefOid,mergeStateStatus"));
    const runs = api(`repos/${repo}/commits/${v.headRefOid}/check-runs?per_page=100`).check_runs ?? [];
    if (!canMergeGreen(runs, v.mergeStateStatus)) return false;
    gh("pr", "merge", prUrl, "--squash", "--delete-branch");
    return true;
  };
  return (repo, base, prUrl) => {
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
