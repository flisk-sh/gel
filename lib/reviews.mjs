// Who has asked for changes on a pull request. No I/O. GitHub fills `reviewDecision` only from reviewers with write access, so
// a team member with read access who requested changes left it empty, and GEL merged seven minutes later (flisk-sh/gel#585).

// Whose approval ships. Write access alone is not enough: outside contributors in flisk-sh/reviewers have it, and could
// approve each other. A name is added by a pull request to this list. docs/adr/0032.
export const CONTRIBUTOR_APPROVERS = ["odykyi", "AK-Lmn"];
const OPINIONS = ["APPROVED", "CHANGES_REQUESTED", "DISMISSED"]; // a later comment takes nothing back

/** Each reviewer's standing review: their newest one that says yes, no, or was dismissed. `reviews` oldest first, as listed. */
export function standing(reviews) {
  const by = new Map();
  for (const r of reviews) if (r.user && OPINIONS.includes(r.state)) by.set(r.user.login, r);
  return [...by.values()];
}

// anyone can review a public repository: a stranger's "request changes" must not hold our pull requests
const TEAM = ["OWNER", "MEMBER", "COLLABORATOR"];

/** pr: `gh pr view --json reviews`. The team members whose standing review requests changes. */
export function objectors(pr) {
  const reviews = (pr?.reviews ?? []).map((r) => ({ ...r, user: r.author, team: TEAM.includes(r.authorAssociation) }));
  return standing(reviews)
    .filter((r) => r.state === "CHANGES_REQUESTED" && (r.team || CONTRIBUTOR_APPROVERS.includes(r.user.login)))
    .map((r) => r.user.login);
}

export const changesRequested = (pr) => pr?.reviewDecision === "CHANGES_REQUESTED" || objectors(pr).length > 0;

// 100 threads is GitHub's most per page.
export const THREADS = `query($owner: String!, $name: String!, $number: Int!) { repository(owner: $owner, name: $name) { pullRequest(number: $number) {
  reviewThreads(first: 100) { pageInfo { hasNextPage } nodes { isResolved } } } } }`;

/** answer: what THREADS returned. How many review comments nobody has resolved, whoever wrote them (docs/adr/0123). An answer that lacks them throws: not known is not none. */
export function openComments(answer) {
  const { nodes, pageInfo } = answer.data.repository.pullRequest.reviewThreads;
  if (pageInfo.hasNextPage) throw new Error("more than 100 review comments");
  return nodes.filter((t) => !t.isResolved).length;
}
/** gh: runs the GitHub command line and returns its text. Every GEL job that merges asks this just before, but for a revert (docs/adr/0123). */
export function readOpen(gh, url) {
  const [, owner, name, , number] = new URL(url).pathname.split("/");
  return openComments(JSON.parse(gh("api", "graphql", "-f", `query=${THREADS}`, "-f", `owner=${owner}`, "-f", `name=${name}`, "-F", `number=${number}`)));
}
export const COMMENTED = (n) => ({ verdict: "hold", why: `${n} review comment${n === 1 ? " is" : "s are"} not resolved` });
