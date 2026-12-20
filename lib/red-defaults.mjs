// Which check runs make a repository's default branch red. The fixer (a cloud task) works from this list because a cloud
// session can only open repositories it is told about by name.
import { newest } from "./merge-green.mjs";

const FAILED = new Set(["failure", "timed_out"]);

// A check that never started because of billing is not a code problem; SonarCloud on a private repository cannot pass.
export function redRuns(runs, { isPrivate }) {
  return newest(runs)
    .filter((r) => r.status === "completed" && FAILED.has(r.conclusion))
    .filter((r) => !/not started/i.test(r.output?.summary ?? r.output?.title ?? ""))
    .filter((r) => !(isPrivate && r.app?.slug === "sonarqubecloud"))
    .map((r) => r.name);
}
