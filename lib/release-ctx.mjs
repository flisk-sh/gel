// Collects `ctx.release` for the release-integrity guard from the GitHub API with the `gh` CLI. Read-only.
// `gh(path)` is injectable so the tests need no network. phase "pre" (before publishing) leaves `assets` null.
import { execFileSync } from "node:child_process";
import { readCheckRuns, readWorkflowRuns } from "./check-runs.mjs";

const ghApi = (path) => JSON.parse(execFileSync("gh", ["api", path], { encoding: "utf8", maxBuffer: 1 << 28 })); // NOSONAR S4036: runs the git or gh the user has on PATH, like any CLI

export function collectRelease({ repo, tag, sha, phase = "post", gh = ghApi }) {
  const tryGh = (p) => { try { return gh(p); } catch { return null; } };
  // a list that breaks off keeps the runs it has, plus one that is not green: release-integrity then blocks instead of passing
  const tryRuns = () => {
    try { return readCheckRuns(gh, repo, out.sha); }
    catch ({ read }) { return read?.length ? [...read, { name: `every check run after the first ${read.length}`, status: "unreadable" }] : null; }
  };
  const out = { tag, sha: sha ?? null, commitExists: null, onDefaultBranch: null, checks: null, workflowRuns: null, assets: null };
  if (!out.sha) {
    let obj = tryGh(`repos/${repo}/git/ref/tags/${tag}`)?.object;
    if (obj?.type === "tag") obj = tryGh(`repos/${repo}/git/tags/${obj.sha}`)?.object;
    out.sha = obj?.sha ?? null;
  }
  if (!out.sha) { out.commitExists = false; return { release: out }; }
  out.commitExists = !!tryGh(`repos/${repo}/commits/${out.sha}`);
  if (!out.commitExists) return { release: out };
  const def = tryGh(`repos/${repo}`)?.default_branch;
  const cmp = def ? tryGh(`repos/${repo}/compare/${def}...${out.sha}`) : null;
  out.onDefaultBranch = cmp ? ["behind", "identical"].includes(cmp.status) : null;
  const runs = tryRuns();
  if (runs) out.checks = runs.map((k) => ({ name: k.name, status: k.status, conclusion: k.conclusion ?? null }));
  let wf;
  try { wf = readWorkflowRuns(gh, repo, out.sha); } catch ({ read }) { wf = read?.length ? read : null; } // a failed run on the pages that were read still counts
  if (wf) out.workflowRuns = wf.map((w) => ({ name: w.name, status: w.status, conclusion: w.conclusion ?? null }));
  if (phase === "post") {
    const rel = tryGh(`repos/${repo}/releases/tags/${tag}`);
    if (rel) out.assets = (rel.assets ?? []).map((a) => ({ name: a.name }));
  }
  return { release: out };
}
