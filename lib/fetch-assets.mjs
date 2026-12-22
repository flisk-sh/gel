// The network side of lib/fix-third-party-hosts.mjs: one download, with a timeout and a size limit. Only https, and only the hosts the fixer
// is meant to read (font and package CDNs, the Google Fonts licence repo): an address taken from a page cannot send GEL anywhere else.
const HOSTS = /^(fonts\.googleapis\.com|fonts\.gstatic\.com|raw\.githubusercontent\.com|unpkg\.com|cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|api\.cdnjs\.com)$/;
export const MAX_BYTES = 5_000_000;

/** get(url, { ua }) -> { status, bytes } | null. Redirects are followed only to the same list of hosts. */
export async function getAsset(url, { ua = "gel-fix-third-party-hosts" } = {}) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== "https:" || !HOSTS.test(u.hostname)) return null;
  for (let hops = 0; hops < 4; hops++) {
    const res = await fetch(u, { headers: { "user-agent": ua }, redirect: "manual", signal: AbortSignal.timeout(20_000) });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      u = new URL(res.headers.get("location"), u);
      if (u.protocol !== "https:" || !HOSTS.test(u.hostname)) return null;
      continue;
    }
    const len = Number(res.headers.get("content-length") ?? 0);
    if (len > MAX_BYTES) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    return bytes.length > MAX_BYTES ? null : { status: res.status, bytes };
  }
  return null;
}
