// Every check run of a commit. GitHub lists 100 at a time, and on 2026-12-26 gel's own main had 206: `selftest` and the GEL
// guards were past the first page, so a job that read one page could not see them fail.

/**
 * Every page of a list GitHub wraps as { total_count, [key]: [...] }. `api(path)` returns parsed JSON. Throws when a page is
 * missing: a list that was read in part must never pass for "nothing failed". The error's `read` holds the entries before it.
 */
export function readList(api, path, key) {
  const all = [];
  for (let page = 1; ; page++) {
    let got;
    try { got = api(`${path}${path.includes("?") ? "&" : "?"}per_page=100${page > 1 ? `&page=${page}` : ""}`); }
    catch (e) { throw Object.assign(e, { read: all }); }
    const stop = (why) => Object.assign(new Error(`${path}: ${why}`), { read: all });
    if (!Array.isArray(got?.[key])) throw stop(`page ${page} is not readable`);
    all.push(...got[key]);
    if (all.length >= (got.total_count ?? all.length)) return all;
    if (!got[key].length) throw stop(`read ${all.length} of ${got.total_count}`);
  }
}

/** All check runs of a commit. */
export const readCheckRuns = (api, repo, ref) => readList(api, `repos/${repo}/commits/${ref}/check-runs`, "check_runs");

/** All workflow runs of a commit. */
export const readWorkflowRuns = (api, repo, sha) => readList(api, `repos/${repo}/actions/runs?head_sha=${sha}`, "workflow_runs");
