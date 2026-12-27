// `gel api <address>`: the description of an API as its callers get it. Many projects make openapi.json in code, so the checks on a pull
// request see no file. This asks the live address, looks whether it is JSON and not a page, and runs the same checks on it.
import { loadGuard } from "./guards.mjs";

const CHECKS = ["api-spec", "api-version", "api-key", "api-errors", "api-shape", "api-sunset"];
const FILE = "openapi.json";
// an address no site has: a server that answers it with a page and 200 says yes to everything
const NOWHERE = "/gel-asks-for-an-address-that-does-not-exist.json";

/** Where to look: the address itself when it names a file, else /openapi.json of that host. */
export function specUrl(address) {
  const url = new URL(/^https?:\/\//i.test(address) ? address : `https://${address}`);
  return /\.(?:json|ya?ml)$/i.test(url.pathname) ? url : new URL(`/${FILE}`, url);
}

async function get(url, fetchFn) {
  const res = await fetchFn(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(20_000) });
  return { status: res.status, type: res.headers.get("content-type") ?? "", text: await res.text() };
}

/** { url, findings: [{ check, message }] }. `fresh`: judge it as a new API, with the rules that leave older ones alone. */
export async function look(address, { cfg = {}, fresh = false, fetchFn = fetch } = {}) {
  const url = specUrl(address), findings = [];
  const add = (check, message) => findings.push({ check, message });
  const [spec, nowhere] = await Promise.all([get(url, fetchFn), get(new URL(NOWHERE, url), fetchFn)]);
  if (nowhere.status < 400) add("api-spec", `an address that does not exist answers ${nowhere.status}: a program takes what comes back for an answer, so send 404`);
  const yaml = /\.ya?ml$/i.test(url.pathname);
  const page = /^\s*<(?:!doctype|html)/i.test(spec.text);
  if (spec.status !== 200) add("api-spec", `${url.pathname} answers ${spec.status}: there is no description a program can read`);
  else if (page) add("api-spec", `${url.pathname} answers with a web page, not with a description of the API`);
  else {
    if (!yaml && !/\bjson\b/i.test(spec.type)) add("api-spec", `${url.pathname} is sent as "${spec.type || "nothing"}", not as JSON`);
    const file = yaml ? "openapi.yaml" : FILE;
    const input = { files: [file], read: (f) => (f === file ? spec.text : null), cfg, changes: fresh ? [{ status: "A", file }] : null, readBase: fresh ? () => null : null };
    for (const check of CHECKS) for (const f of (await loadGuard(check)).run(input).findings) add(check, f.message);
  }
  return { url: url.href, findings };
}
