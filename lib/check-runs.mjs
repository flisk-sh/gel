// Every check run of a commit. GitHub lists 100 at a time, and on 2026-12-26 gel's own main had 206: `selftest` and the GEL
// guards were past the first page, so a job that read one page could not see them fail.

/**
 * All check runs of `ref`, from every page. `api(path)` returns parsed JSON. Throws when a page is missing: a list that was
 * read in part must never pass for "nothing failed". The error's `read` holds the runs of the pages before it.
 */
export function readCheckRuns(api, repo, ref) {
  const runs = [];
  for (let page = 1; ; page++) {
    let got;
    try { got = api(`repos/${repo}/commits/${ref}/check-runs?per_page=100${page > 1 ? `&page=${page}` : ""}`); }
    catch (e) { throw Object.assign(e, { read: runs }); }
    const stop = (why) => Object.assign(new Error(`check runs of ${repo}@${ref}: ${why}`), { read: runs });
    if (!Array.isArray(got?.check_runs)) throw stop(`page ${page} is not readable`);
    runs.push(...got.check_runs);
    if (runs.length >= (got.total_count ?? runs.length)) return runs;
    if (!got.check_runs.length) throw stop(`read ${runs.length} of ${got.total_count}`);
  }
}
