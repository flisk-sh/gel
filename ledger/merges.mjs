// What merged or closed in the public repositories, and whether it waited for its checks (docs/adr/0059). It only looks: it stops no merge.
import { BACK } from "./kinds.mjs";

const ORG = "flisk-sh";
const RED = new Set(["failure", "timed_out", "cancelled", "startup_failure", "action_required"]);

/** Everything that merged or closed lately, as one event. Null: nothing did. A pull request that is not in it may be open, or the search is behind. */
export async function closed(github, now) {
  const items = [], since = new Date(now - BACK).toISOString().slice(0, 19);
  for (let page = 1; page <= 5; page++) {
    const { items: some } = await github("GET", `search/issues?q=${encodeURIComponent(`org:${ORG} is:pr is:public is:closed closed:>=${since}Z`)}&sort=updated&per_page=100&page=${page}`);
    items.push(...some);
    if (some.length < 100) break;
  }
  const pulls = items.map((i) => ({ repo: i.repository_url.split("/repos/")[1], number: i.number, opened: Date.parse(i.created_at), closed: Date.parse(i.closed_at), merged: !!i.pull_request?.merged_at, public: true }));
  return pulls.length ? { id: `closed ${crypto.randomUUID()}`, type: "pulls.closed", at: now, pulls } : null;
}

/**
 * The checks of a pull request that had not ended well when it merged: [{ name, how: "running" | "red", required }], the required ones first.
 * A second try that somebody started later does not count, and neither does what only started because it merged.
 */
export function lateChecks({ runs, suites, merged, required }) {
  const born = new Map(suites.map((s) => [s.id, Date.parse(s.created_at)])), by = new Map(), out = [];
  for (const r of runs) { const key = `${r.app?.slug}/${r.name}`; by.set(key, [...(by.get(key) ?? []), r]); }
  for (const list of by.values()) {
    const start = (r) => Date.parse(r.started_at) || Infinity, before = list.filter((r) => start(r) <= merged).sort((a, b) => start(b) - start(a) || b.id - a.id);
    // in line at that moment: it started later, and what it belongs to was there
    const r = before[0] ?? list.filter((x) => born.get(x.check_suite?.id) <= merged).sort((a, b) => start(a) - start(b))[0];
    if (!r || r.conclusion === "skipped" || r.conclusion === "neutral") continue;
    const ended = Date.parse(r.completed_at);
    const how = !(ended <= merged) ? "running" : RED.has(r.conclusion) ? "red" : null;
    if (how) out.push({ name: r.name, how, required: required.has(r.name) });
  }
  return out.sort((a, b) => b.required - a.required || a.name.localeCompare(b.name));
}

/** Reads the checks of these merged pull requests, as one event. One that can't be read is left for the next look. */
export async function waited(list, github, { now, say = () => {} }) {
  const rules = new Map(), merges = [];
  const requiredIn = (repo, branch) => {
    const key = `${repo} ${branch}`;
    if (!rules.has(key)) rules.set(key, github("GET", `repos/${repo}/rules/branches/${encodeURIComponent(branch)}`).then((all) => new Set(all.filter((r) => r.type === "required_status_checks").flatMap((r) => r.parameters.required_status_checks.map((c) => c.context))), (e) => { say(`note  cannot read what ${repo} requires: ${e.message}`); return new Set(); }));
    return rules.get(key);
  };
  /** Every page of a list, or an error: a list with a part missing could hide the one check that was red. */
  const every = async (path, key) => {
    const out = [];
    for (let page = 1; page <= 10; page++) {
      const got = await github("GET", `${path}${path.includes("?") ? "&" : "?"}per_page=100&page=${page}`);
      out.push(...got[key]);
      if (out.length >= got.total_count) return out;
    }
    throw new Error(`more ${key} than can be read`);
  };
  const one = async ({ repo, number }) => {
    const pr = await github("GET", `repos/${repo}/pulls/${number}`), at = `repos/${repo}/commits/${pr.head.sha}`;
    const [runs, suites, required] = await Promise.all([every(`${at}/check-runs?filter=all`, "check_runs"), every(`${at}/check-suites`, "check_suites"), requiredIn(repo, pr.base.ref)]);
    merges.push({ repo, number, late: lateChecks({ runs, suites, merged: Date.parse(pr.merged_at), required }) });
  };
  for (let i = 0; i < list.length; i += 5) await Promise.all(list.slice(i, i + 5).map((m) => one(m).catch((e) => say(`fail  cannot read the checks of ${m.repo}#${m.number}: ${e.message}`))));
  return { id: `read ${crypto.randomUUID()}`, type: "merges.read", at: now, merges };
}
