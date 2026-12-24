// The one place that reads error groups from Flisk Traces. Everything else gets groups as a parameter.
//
// The job proves itself with the short-lived token GitHub signs for it (flisk-sh/connectors ADR 0150), so there is no key to keep. Traces
// lets in only .github/workflows/trace-watch.yml on `main`, and only to `GET /api/groups`. A renamed or copied workflow is refused until
// READERS in flisk-sh/traces wrangler.toml changes too.
//
// The token is sent to Traces and to nobody else, and is never printed. Neither is an error's text, which an answer may quote.

const TRACES = "https://traces.flisk.si";
export const NO_ACCESS = "Trace watch runs without a GitHub job token (id-token: write), so it has no access to Traces: nothing was read and nothing was changed.";

/**
 * @returns {Promise<{ groups: object[] } | null>} the groups of the last days, or null where there is no job token (a run on a laptop).
 * Throws when GitHub or Traces does not answer as agreed, so the run is red: a watch that cannot read must not look fine.
 */
export async function readGroups({ days = 14, env = process.env, fetcher = fetch } = {}) {
  const url = env.ACTIONS_ID_TOKEN_REQUEST_URL;
  const ask = env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (!url || !ask) return null;
  const get = (to, bearer, what) =>
    fetcher(to, { headers: { authorization: `Bearer ${bearer}` }, redirect: "error", signal: AbortSignal.timeout(20_000) }).catch((e) => { throw new Error(`${what} did not answer (${e?.name ?? "error"})`); });

  const issued = await get(`${url}&audience=${encodeURIComponent(TRACES)}`, ask, "GitHub's token service");
  if (!issued.ok) throw new Error(`GitHub gave no job token (${issued.status})`);
  const token = (await issued.json().catch(() => null))?.value;
  if (typeof token !== "string" || !token) throw new Error("GitHub gave no job token (empty answer)");

  const res = await get(`${TRACES}/api/groups?days=${days}`, token, "Traces");
  if (res.status === 404) throw new Error("Traces refused this job (404). It accepts only trace-watch.yml on main, started by its schedule or by hand; the reason is in the log of flisk-traces.");
  if (!res.ok) throw new Error(`Traces answered ${res.status}`);
  const body = await res.json().catch(() => null);
  if (!Array.isArray(body?.groups)) throw new Error("Traces answered without a list of groups");
  return { groups: body.groups };
}
