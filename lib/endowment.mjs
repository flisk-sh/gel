// `gel endowment`: read how many visitors got something of their own, and how many of those things are still kept,
// and keep what the endowment guard judges. Flisk Analytics answers with
// {"site", "event", "since", "days", "visitors", "endowed"} (/api/endowment). It counts daily hashed visitors, so it
// cannot say who came back: owned_aged and kept come from the product's own store and are added by --owned-aged and --kept
// (or by a file that carries them).
// Nobody runs this by hand: `gel endowment --measure` takes the source from docs/gel.json ("endowment.measure", a shell
// command that writes the result file, else "endowment.url"), and the endowment workflow runs it on a schedule.
import { execSync } from "node:child_process";
import { existsSync, readFileSync, statSync, utimesSync } from "node:fs";
import { resolve } from "node:path";
import { authHeaders as clickAuthHeaders } from "./click-map.mjs";

const num = (x) => typeof x === "number" && Number.isFinite(x);
const count = (x) => num(x) && x >= 0;
// The event name comes from another server and ends up in a committed file and a terminal: a-z 0-9 . _ - only, 40 characters at most.
const eventName = (v) => String(v ?? "").toLowerCase().replace(/[^a-z0-9._-]+/g, "-").split("-").filter(Boolean).join("-").slice(0, 40);

// Pure: one answer of the site (plus the product's own owned_aged and kept, when it has them) -> one entry of docs/endowment.json.
// Throws when the answer is not an endowment answer or its numbers cannot be true.
export function toEntry(j, source, now = Date.now()) {
  if (j == null || typeof j !== "object" || Array.isArray(j) || !num(j.visitors) || !num(j.endowed)) throw new Error(`${source} did not answer with an endowment answer ({"visitors", "endowed"})`);
  if (!count(j.visitors) || !count(j.endowed)) throw new Error(`${source}: visitors and endowed must be numbers of 0 or more`);
  if (j.endowed > j.visitors) throw new Error(`${source}: endowed (${j.endowed}) is more than visitors (${j.visitors})`);
  const hasAged = j.owned_aged != null, hasKept = j.kept != null;
  if (hasAged !== hasKept) throw new Error(`${source}: owned_aged and kept come together: give both or neither`);
  if (hasAged) {
    if (!count(j.owned_aged) || !count(j.kept)) throw new Error(`${source}: owned_aged and kept must be numbers of 0 or more`);
    if (j.kept > j.owned_aged) throw new Error(`${source}: kept (${j.kept}) is more than owned_aged (${j.owned_aged})`);
  }
  // The window that was measured is the one the answer names. Only an answer without "days" falls back to the URL, then to "since".
  let days = num(j.days) && j.days > 0 ? j.days : null, urlEvent = "";
  try { const u = new URL(source); const d = Number(u.searchParams.get("days")); if (days == null && d > 0) days = d; urlEvent = u.searchParams.get("event") ?? ""; } catch {}
  const since = Date.parse(j.since);
  if (days == null && since <= now) days = Math.floor((now - since) / 86400000) + 1;
  const e = { event: eventName(j.event) || eventName(urlEvent) || "owned", days, visitors: j.visitors, endowed: j.endowed };
  if (hasAged) { e.owned_aged = j.owned_aged; e.kept = j.kept; }
  e.source = source;
  return e;
}

// The key goes over https only, or plain http to this computer: the check of lib/click-map.mjs, worded for GEL_ENDOWMENT_TOKEN.
export function authHeaders(url, token) {
  try { return clickAuthHeaders(url, token); } catch (err) { throw new Error(String(err.message).replace("GEL_CLICKS_TOKEN", "GEL_ENDOWMENT_TOKEN")); }
}

// The product's own counts from the command line: a flag that was not passed is not given. A passed flag must be a number of
// 0 or more: an empty one is a failed count (an unset variable), and taking it as "not given" would drop the kept rate.
const own = (v, name) => {
  if (v == null) return undefined;
  const n = typeof v === "string" ? (v.trim() ? Number(v) : NaN) : v;
  if (!count(n)) throw new Error(`${name} must be a number of 0 or more, got ${JSON.stringify(v)}`);
  return n;
};

// fetchImpl: for tests; the command uses the real fetch.
export async function measure({ url, file, token, ownedAged, kept, fetchImpl = globalThis.fetch }) {
  const oa = own(ownedAged, "--owned-aged"), k = own(kept, "--kept");
  let j, source;
  if (url) {
    source = url;
    const headers = { accept: "application/json", ...authHeaders(url, token) };
    const res = await fetchImpl(url, { headers });
    if (res.status === 401 || res.status === 403) throw new Error(`${url} answered ${res.status}: ${token ? "the key in GEL_ENDOWMENT_TOKEN was refused" : "this endpoint needs a key: set GEL_ENDOWMENT_TOKEN (the endowment workflow fills it from its measure_secret; for Flisk Analytics, make a key at https://analytics.flisk.si/tokens)"}`);
    if (!res.ok) throw new Error(`${url} answered ${res.status}`);
    try { j = await res.json(); } catch { throw new Error(`${url} did not answer with JSON`); }
  } else {
    source = file;
    try { j = JSON.parse(readFileSync(resolve(file), "utf8")); } catch { throw new Error(`${file} is not a JSON file`); }
  }
  // the product's own counts win over what the answer carries
  if (j != null && typeof j === "object" && !Array.isArray(j) && (oa !== undefined || k !== undefined)) {
    j = { ...j };
    if (oa !== undefined) j.owned_aged = oa;
    if (k !== undefined) j.kept = k;
  }
  return toEntry(j, source);
}

// Pure: the text of docs/endowment.json (or nothing / junk) + one entry, or a list of them -> the document to write.
// Other events stay, the same event is replaced, measuredAt is stamped. The caller writes JSON.stringify(doc, null, 1) + "\n".
export function mergeInto(existingFileText, entry, now = Date.now()) {
  const added = [entry].flat();
  let kept = [];
  try {
    const old = JSON.parse(existingFileText);
    if (Array.isArray(old?.entries)) kept = old.entries.filter((x) => x && typeof x === "object" && !added.some((a) => a.event === x.event));
  } catch {}
  return { measuredAt: new Date(now).toISOString(), entries: [...kept, ...added] };
}

// The source a measure command wrote may hold text from another server: printable ASCII only, one line, 300 characters.
const sourceName = (v) => (typeof v === "string" ? v.replace(/[^\x20-\x7e]+/g, " ").trim().slice(0, 300) : "");

// Run the repo's own measure (endowment.measure): a shell command, run at the root of the repo, that writes the result
// file. Returns the entries it wrote, checked and cleaned like an answer of the site, and its exit code. Throws when it
// did not write the file, so the file of an earlier run is never published again as a new measurement.
export function runMeasure(root, command, resultFile, env = process.env) {
  const path = resolve(root, resultFile);
  const was = existsSync(path) ? { text: readFileSync(path, "utf8"), stat: statSync(path) } : null;
  // an old time on the file: any write, even of the same text, moves it
  if (was) utimesSync(path, was.stat.atime, new Date(0));
  let exit = 0;
  // what the command prints goes to stderr, so the answer of `--json` stays one line of JSON
  try { execSync(command, { cwd: root, env, stdio: ["ignore", 2, 2] }); } catch (err) { exit = err.status ?? 1; }
  const text = existsSync(path) ? readFileSync(path, "utf8") : null;
  if (text == null || (was && text === was.text && statSync(path).mtimeMs === 0)) {
    if (text != null) utimesSync(path, was.stat.atime, was.stat.mtime);
    throw new Error(`endowment.measure ${exit ? `exited ${exit} and ` : ""}did not write ${resultFile}`);
  }
  let j;
  try { j = JSON.parse(text); } catch { throw new Error(`endowment.measure wrote ${resultFile}, but it is not JSON`); }
  if (!Array.isArray(j?.entries) || j.entries.length === 0) throw new Error(`endowment.measure wrote ${resultFile} with no "entries"`);
  return { entries: j.entries.map((e) => toEntry(e, sourceName(e?.source) || "endowment.measure")), exit };
}
