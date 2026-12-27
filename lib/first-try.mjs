// Was a fix of the loop right the first time? "Merged" does not say it: flisk-cli#1398 merged after a reviewer asked for changes and
// a person rebuilt the files GEL had left behind, and the report counted it like any other (docs/adr/0074). Pure.
import { LOOP_AUTHORS } from "./stale-pr.mjs";

/** How many pull requests to ask for at once with these fields: for 100 GitHub ran out of time and answered with an error page. */
export const REWORK_PAGE = 25;

/** The fields of a pull request that `reworkOf` reads, for a GraphQL search. */
export const REWORK_FIELDS = "reviews(states:[CHANGES_REQUESTED,DISMISSED],first:1){totalCount} timelineItems(itemTypes:[HEAD_REF_FORCE_PUSHED_EVENT],first:1){filteredCount} commits(first:20){nodes{commit{parents(first:2){totalCount} authors(first:5){nodes{name}}}}}";

/** One search result as the report and the trial use it. */
export const fromNode = (n) => ({
  repo: n.repository.nameWithOwner, number: n.number, title: n.title, state: n.state, headRefName: n.headRefName,
  objections: n.reviews.totalCount,
  rebuilds: n.timelineItems.filteredCount, // `totalCount` ignores itemTypes: it counts every event, so no fix was ever clean
  commits: n.commits.nodes.map(({ commit }) => ({ merge: commit.parents.totalCount > 1, authors: commit.authors.nodes.map((a) => a.name) })),
});

/**
 * Why a pull request of the loop was not right the first time, or null. A merge of the default branch is nobody's correction.
 * A dismissed review counts as an objection: GitHub no longer says what it was.
 */
export function reworkOf(pr) {
  if (pr.state === "CLOSED") return "closed without merging";
  if (pr.objections > 0) return "a reviewer asked for a change";
  if (pr.commits.some((c) => !c.merge && c.authors.some((a) => !LOOP_AUTHORS.has(a)))) return "somebody else added a commit";
  if (pr.rebuilds > 0) return "GEL built it again";
  return null;
}

/** Merged as GEL opened it. */
export const firstTry = (pr) => pr.state === "MERGED" && reworkOf(pr) === null;
