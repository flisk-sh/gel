// A new rule is tried in two repositories before it goes to the others (docs/adr/0075). On its first day file-url-path went to seven,
// and the same mistakes were found by a reviewer in one after the other. Pure; scripts/autofix.mjs asks GitHub.
import { REWORK_FIELDS, REWORK_PAGE, firstTry } from "./first-try.mjs";

export const TRIAL_REPOS = 2;

/** The newest pull requests of one fixer, enough to find two clean ones. `head:` matches a prefix, so `trialOf` compares the branch again. */
export const TRIAL_QUERY = `query($q:String!){search(query:$q,type:ISSUE,first:${REWORK_PAGE}){nodes{... on PullRequest{title state headRefName repository{nameWithOwner} ${REWORK_FIELDS}}}}}`;

/**
 * { on, proven }: is this fixer still on trial, and in how many repositories did a fix of it merge as GEL opened it?
 * prs: as `fromNode` in lib/first-try.mjs gives them; null when they could not be read, which proves nothing.
 */
export function trialOf(fixer, prs) {
  const proven = new Set((prs ?? []).filter((p) => p.headRefName === `gel/fix-${fixer}` && firstTry(p)).map((p) => p.repo)).size;
  return { on: proven < TRIAL_REPOS, proven };
}

/**
 * The cap on open pull requests and how many of them count. On trial it is two, and one that a reviewer rejected counts too:
 * otherwise each rejected fix would make room for the same mistake in the next repository.
 */
export const trialCap = ({ on }, { wip, open, rejected }) => (on ? { wip: Math.min(wip, TRIAL_REPOS), open: open + rejected } : { wip, open });
