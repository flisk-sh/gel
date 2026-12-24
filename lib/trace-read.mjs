// The one place that reads error groups from Flisk Traces. Everything else gets groups as a parameter, so this is all that changes
// when Traces lets this job in.
//
// How a GitHub Actions job proves itself to Traces is a decision for the owner: flisk-sh/connectors ADR 0150 (a draft pull request) recommends
// GitHub's OIDC token. Until that is accepted and built there is no access, and this returns null on purpose: no key, no secret and no
// sign-in is read, made or sent from here. The job then does nothing and says so (NO_ACCESS).
//
// When access exists, the body of readGroups becomes: ask for `GET https://traces.flisk.si/api/groups?days=14` and return the parsed
// `{ groups }`. The shape is documented in flisk-sh/traces README ("Error groups"). Nothing else in GEL needs to change.

export const NO_ACCESS = "Trace watch has no access to Traces yet (flisk-sh/connectors ADR 0150 is a draft): nothing was read and nothing was changed.";

/** @returns {Promise<{ groups: object[] } | null>} the groups of the last 14 days, or null while this job has no access */
// eslint-disable-next-line no-unused-vars
export async function readGroups({ days = 14 } = {}) {
  return null;
}
