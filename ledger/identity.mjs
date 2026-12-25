// Who may tell the ledger something. A GitHub job proves which workflow it is with the token GitHub signs for it, so there is no key to
// keep (as in lib/trace-read.mjs). Only the workflows in SENDERS, on main, and each only for what it knows.
const ISSUER = "https://token.actions.githubusercontent.com";
export const AUDIENCE = "https://ledger.flisk.si";
const REPO = "flisk-sh/gel";
export const SENDERS = {
  "merge-green.yml": ["run.seen", "timer.fired"],
  "heartbeat.yml": ["run.seen", "timer.fired"],
  "schedule-watchdog.yml": ["run.seen", "runs.compared", "timer.fired", "commands"],
};

const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const json = (s) => JSON.parse(new TextDecoder().decode(bytes(s)));

/** GitHub's public keys, asked for again after an hour or when a key is unknown. */
export function githubKeys(fetcher = fetch) {
  let keys = [], at = 0;
  return async (kid, now) => {
    if (now - at > 3_600_000 || (!keys.some((k) => k.kid === kid) && now - at > 60_000)) {
      const res = await fetcher(`${ISSUER}/.well-known/jwks`, { signal: AbortSignal.timeout(10_000) });
      if (res.ok) { keys = (await res.json()).keys; at = now; }
    }
    return keys.find((k) => k.kid === kid) ?? null;
  };
}

/** The events this caller may send, or null when it is nobody we know. Never says why. */
export async function sender(header, { keys, now, audience = AUDIENCE }) {
  try {
    const [head, body, signature, more] = String(header ?? "").replace(/^Bearer /, "").split(".");
    if (!signature || more !== undefined) return null;
    const { alg, kid } = json(head);
    if (alg !== "RS256") return null;
    const jwk = await keys(kid, now);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey("jwk", { kty: jwk.kty, n: jwk.n, e: jwk.e }, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    if (!(await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, bytes(signature), new TextEncoder().encode(`${head}.${body}`)))) return null;
    const c = json(body), s = Math.floor(now / 1000);
    if (c.iss !== ISSUER || c.aud !== audience || !(c.exp > s) || !(c.nbf <= s + 60)) return null;
    if (c.repository !== REPO || c.ref !== "refs/heads/main" || c.event_name === "pull_request_target") return null;
    const file = String(c.workflow_ref).match(/^flisk-sh\/gel\/\.github\/workflows\/([\w.-]+)@refs\/heads\/main$/)?.[1];
    return file && Object.hasOwn(SENDERS, file) ? SENDERS[file] : null;
  } catch { return null; }
}
