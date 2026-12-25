// What a Claude chat says about itself (docs/adr/0055): that it works, rests, asked the owner something or was cut off. Five fields and no
// content. The sender proves itself with a key of 32 random bytes. Only the key's SHA-256 is kept, in wrangler.toml, so there is no secret
// here to lose. No hash there: the way in is closed.
const STATES = new Set(["working", "beat", "asked", "rests", "stopped"]);
const CAUSES = new Set(["rate_limit", "server_error", "authentication_failed", "billing_error", "other"]);
const FIELDS = ["v", "chat", "state", "cause", "at"];
const MAX_BODY = 512;
/** A signal is sent at once. One that is older was kept by somebody and sent again. */
const FRESH = 10 * 60_000;

const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");

/** Whether this caller holds the key. Hashes are compared, so the time it takes says nothing about the key. */
export async function holdsKey(header, hash) {
  const key = String(header ?? "").match(/^Bearer ([0-9a-f]{64})$/)?.[1];
  if (!key || !/^[0-9a-f]{64}$/.test(hash ?? "")) return false;
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key))) === hash;
}

/** The signal in this text, or null. Exactly the five fields: a sender that says more is refused, so content can't get in by mistake. */
export function readSignal(text, now) {
  let s;
  try { s = JSON.parse(text); } catch { return null; }
  if (!s || typeof s !== "object" || Array.isArray(s) || Object.keys(s).length !== FIELDS.length || !FIELDS.every((f) => Object.hasOwn(s, f)) || s.v !== 1) return null;
  if (!/^[0-9a-f]{16}$/.test(s.chat) || !STATES.has(s.state) || (s.state === "stopped" ? !CAUSES.has(s.cause) : s.cause !== null)) return null;
  const at = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(s.at) ? Date.parse(s.at) : Number.NaN;
  if (!(Math.abs(now - at) <= FRESH)) return null;
  return { chat: s.chat, state: s.state, cause: s.cause, at: Math.min(at, now) };
}

/** Answers one request. Whoever has no key learns nothing, not even that there is something here, and reaches no storage. */
export async function receive(request, { hash, now, take }) {
  if (!(await holdsKey(request.headers.get("authorization"), hash))) return { status: 404, body: { error: "not found" } };
  if (!(Number(request.headers.get("content-length")) <= MAX_BODY)) return { status: 413, body: { error: "too large" } };
  const text = await request.text(), signal = text.length <= MAX_BODY ? readSignal(text, now) : null;
  if (!signal) return { status: 400, body: { error: "not a signal" } };
  const out = await take(signal);
  return { status: out.error ? 429 : 200, body: out };
}
