// Producer: the reviewers team is a code owner of every public repo that runs GEL, so GitHub asks it to review each PR
// (what scripts/codeowners.mjs does on gel/codeowners). The rewrite is lib/codeowners.mjs; this file only reads, and asks
// GitHub's CODEOWNERS check about the new file on a commit no branch points to (no push, no CI): a team without write
// access is ignored by GitHub, so that repo is skipped. docs/batch-branch.md, lib/batch/plan.mjs for the interface.
import { ensureTeam, pickPath, teamRejected, CODEOWNERS_PATHS, DEFAULT_TEAM } from "../codeowners.mjs";

export const TITLE = `chore(gel): ask ${DEFAULT_TEAM} to review every PR`;

/** Pure: the file to write for one repo, { path, content, isNew } or null when the team is already an owner everywhere. */
export function codeownersFile(read, team = DEFAULT_TEAM) {
  const existing = Object.fromEntries(CODEOWNERS_PATHS.map((p) => [p, read(p)]));
  const path = pickPath(existing);
  const content = ensureTeam(existing[path], team);
  return content == null ? null : { path, content, isNew: existing[path] == null };
}

const bodyFor = (path) => `Makes \`${DEFAULT_TEAM}\` a code owner in \`${path}\`, so GitHub asks the team to review each new pull request and its members get the email. Every rule that names owners gets the team, because in CODEOWNERS the last matching line wins. Rules with no owners are left alone.\n\nThis only requests reviews: an approval is required only where this repo's ruleset turns on "Require review from Code Owners".`;

export default {
  name: "codeowners",
  title: TITLE,
  gelOnly: false,
  // daily, as Ensure reviewers CODEOWNERS was: the batch run between 06:00 and 12:00 UTC
  due: (now) => now.getUTCHours() >= 6 && now.getUTCHours() < 12,
  plan({ repo, base, read, isPrivate, api, post, apply }) {
    if (isPrivate) return { skip: "a private repo" };
    if (read(".github/workflows/gel.yml") == null) return { skip: "does not run GEL" };
    const file = codeownersFile(read);
    if (!file) return { skip: `${DEFAULT_TEAM} is already a code owner` };
    if (apply) {
      const head = api(`repos/${repo}/git/ref/heads/${base}`).object.sha;
      const tree = post(`repos/${repo}/git/trees`, { base_tree: api(`repos/${repo}/git/commits/${head}`).tree.sha, tree: [{ path: file.path, mode: "100644", type: "blob", content: file.content }] }).sha;
      const probe = post(`repos/${repo}/git/commits`, { message: "GEL: CODEOWNERS check, never on a branch", tree, parents: [head] }).sha;
      if (teamRejected(api(`repos/${repo}/codeowners/errors?ref=${probe}`).errors)) return { skip: `${DEFAULT_TEAM} has no write access` };
    }
    return { files: [{ path: file.path, content: file.content }], body: bodyFor(file.path), label: "codeowners", notes: [`${file.path}${file.isNew ? " (new file)" : ""}${apply ? "" : " (team access is checked with --apply)"}`] };
  },
};
