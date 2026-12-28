// What the Worker answers while the ledger is switched off (OFF in wrangler.toml, docs/adr/0121). Nothing here touches the storage.
export const isOff = (env) => env.OFF === "1";

const HEADERS = { "content-security-policy": "default-src 'none'; frame-ancestors 'none'", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cache-control": "no-store", "strict-transport-security": "max-age=31536000" };

/** pathname: what follows /ledger. */
export function offAnswer(method, pathname) {
  if (method === "GET" && pathname === "/") return new Response("The ledger is switched off. Why: https://github.com/flisk-sh/gel/blob/main/docs/adr/0121-the-ledger-is-switched-off.md\n", { headers: { ...HEADERS, "content-type": "text/plain; charset=utf-8" } });
  if (method === "GET" && pathname === "/health") return Response.json({ ok: true, off: true }, { headers: HEADERS });
  return Response.json({ error: "the ledger is switched off" }, { status: 410, headers: HEADERS });
}
