// GEL's own endowment, counted from GitHub (docs/endowment/README.md). What a user owns after first use is the repo's
// own docs/gel.json. Among public repos of other owners whose workflows use flisk-sh/gel:
//   visitors   = repos found using GEL
//   endowed    = those with a docs/gel.json
//   owned_aged = repos recorded with a docs/gel.json at least kept_after_days ago
//   kept       = of those, the ones that still use GEL and still have the file
// Code search only shows the present, so the date each repo was first seen with the file is kept in a record on the
// `endowment` branch, next to the result. A request that fails or is rate limited throws: a failed count is never a zero.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { ENDOWMENT_BRANCH } from "./north-star-branch.mjs";

export const OWN_OWNERS = ["flisk-sh", "odykyi"];
const GEL_REPO = "flisk-sh/gel";
export const QUERY = `"${GEL_REPO}" path:.github/workflows`;
const API = "https://api.github.com";
export const SOURCE = `${API}/search/code?q=${encodeURIComponent(QUERY)}`;
const SEARCH_CAP = 1000; // code search returns no more than this

// Names and paths come from another server and end up in request paths, a committed file and a log.
const REPO_NAME = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/;
const WORKFLOW = /^\.github\/workflows\/[^/]+\.ya?ml$/;
const printable = (v) => String(v ?? "").replace(/[^\x20-\x7e]+/g, " ").trim().slice(0, 200);

// A line that uses GEL, not a comment that mentions it: the action, a reusable workflow, or a checkout of the engine.
const USES = /^[ \t]*(?:-[ \t]+)?uses:[ \t]*["']?flisk-sh\/gel(?:\/[^@\s"']*)?@/im;
const CHECKOUT = /^[ \t]*repository:[ \t]*["']?flisk-sh\/gel["']?[ \t]*(?:#.*)?$/im;
export const usesGelText = (text) => USES.test(text) || CHECKOUT.test(text);

const ownedBy = (name) => OWN_OWNERS.includes(name.split("/")[0].toLowerCase());
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

const TRIES = 5;
// all the waiting of one run; the workflow's own timeout is longer
const WAIT_BUDGET_S = 600;

// Seconds GitHub asks to wait before the same request can work: the retry-after header, "try again in 30.8s" in the
// message, or the reset time of a used-up limit. null when the answer names no time, so it is not a wait and retry.
function waitSeconds(res, message) {
  if (res.status !== 429 && res.status !== 403) return null;
  const header = (name) => res.headers?.get?.(name);
  const after = Number(header("retry-after") ?? /try again in ([0-9.]+) ?s/i.exec(message)?.[1]);
  if (after > 0) return after;
  if (header("x-ratelimit-remaining") !== "0") return null;
  return Math.max(1, Number(header("x-ratelimit-reset")) - Date.now() / 1000) || null;
}

function client(token, fetchImpl, pause) {
  if (!token) throw new Error("set GITHUB_TOKEN: GitHub code search needs a token");
  const headers = { accept: "application/vnd.github+json", authorization: `Bearer ${token}`, "x-github-api-version": "2022-11-28", "user-agent": "gel-endowment" };
  // missingOk: null when the thing is not there (404, an empty repository, a blocked one). Anything else that is not ok throws.
  let waited = 0;
  return async (path, { missingOk = false } = {}) => {
    let res, message;
    for (let tried = 1; ; tried++) {
      res = await fetchImpl(API + path, { headers });
      if (res.ok) return await res.json();
      message = "";
      try { message = printable((await res.json())?.message); } catch {}
      const wait = waitSeconds(res, message);
      if (wait == null || waited + wait > WAIT_BUDGET_S || tried === TRIES) break;
      waited += wait;
      await pause(Math.ceil(wait + 1) * 1000);
    }
    if (missingOk && ([404, 409, 451].includes(res.status) || (res.status === 403 && /access blocked/i.test(message)))) return null;
    throw new Error(`GitHub answered ${res.status} for ${path}${message ? `: ${message}` : ""}`);
  };
}

// Every workflow file the search finds, as Map(repo id -> {id, name, paths}) of the public repos of other owners.
// Forks are left out: a fork carries the files of its parent, so nobody there got anything after a first use.
async function search(get, pause) {
  const hits = new Map();
  let seen = 0, elsewhere = false;
  for (let page = 1; ; page++) {
    if (page > 1) await pause(7000); // code search allows about 10 requests a minute
    const j = await get(`/search/code?q=${encodeURIComponent(QUERY)}&per_page=100&page=${page}`);
    if (!Array.isArray(j?.items) || typeof j.total_count !== "number") throw new Error("the code search did not answer with a result list");
    if (j.incomplete_results) throw new Error("the code search timed out with incomplete results");
    if (j.total_count > SEARCH_CAP) throw new Error(`the code search found ${j.total_count} files and returns only ${SEARCH_CAP}: split the query in lib/endowment-github.mjs`);
    for (const item of j.items) {
      const r = item?.repository;
      if (!r || !Number.isInteger(r.id) || !REPO_NAME.test(r.full_name ?? "")) throw new Error("the code search answered with an item that names no repository");
      if (r.full_name.toLowerCase() !== GEL_REPO) elsewhere = true;
      if (r.private || r.fork || ownedBy(r.full_name)) continue;
      const hit = hits.get(r.id) ?? { id: r.id, name: r.full_name, paths: [] };
      if (WORKFLOW.test(item.path ?? "")) hit.paths.push(item.path);
      hits.set(r.id, hit);
    }
    seen += j.items.length;
    if (j.items.length < 100 || seen >= j.total_count) break;
  }
  // Other flisk-sh repos use GEL, so a search that works finds them. One that finds only this repo (a token that cannot
  // search beyond it) or nothing would read as "no outside users", which it does not know.
  if (!elsewhere) throw new Error(`the code search found no workflow outside ${GEL_REPO}, not even in other flisk-sh repos: it is not working, so nothing is counted`);
  return hits;
}

const contents = (name, path) => `/repos/${name}/contents/${path.split("/").map(encodeURIComponent).join("/")}`;

// Whether a workflow of the repo uses GEL now. The files the search named come first; its index can be behind, so the
// workflow folder is read when none of them does.
async function usesGel(get, name, paths) {
  const read = async (path) => {
    const f = await get(contents(name, path), { missingOk: true });
    return typeof f?.content === "string" && usesGelText(Buffer.from(f.content, "base64").toString("utf8"));
  };
  for (const p of paths) if (await read(p)) return true;
  const dir = await get(contents(name, ".github/workflows"), { missingOk: true });
  for (const f of Array.isArray(dir) ? dir : []) {
    if (f?.type === "file" && WORKFLOW.test(f.path ?? "") && !paths.includes(f.path) && (await read(f.path))) return true;
  }
  return false;
}

// The record of first-seen dates. Text that is not a record throws: reading it as empty would reset every date.
export function parseRecord(text) {
  if (text == null) return { repos: [] };
  let j;
  try { j = JSON.parse(text); } catch { j = null; }
  const good = (r) => r && Number.isInteger(r.id) && REPO_NAME.test(r.name ?? "") && !Number.isNaN(Date.parse(r.firstOwned));
  if (!Array.isArray(j?.repos) || !j.repos.every(good)) throw new Error('the first-seen record is not {"repos": [{"id", "name", "firstOwned"}]}: fix or delete it on the endowment branch');
  return { repos: j.repos.map((r) => ({ id: r.id, name: r.name, firstOwned: r.firstOwned })) };
}

// record: the parsed record of earlier runs. Returns the entry of docs/endowment.json and the record to keep.
export async function measureGel({ token, record = { repos: [] }, now = Date.now(), keptAfterDays = 28, fetchImpl = globalThis.fetch, pause = sleep }) {
  const get = client(token, fetchImpl, pause);
  const candidates = await search(get, pause);
  const known = new Map(record.repos.map((r) => [r.id, { ...r }]));
  // a recorded repo the search did not name is looked up itself, so a gap in the search index does not count as a loss
  for (const r of known.values()) {
    if (candidates.has(r.id)) continue;
    const info = await get(`/repos/${r.name}`, { missingOk: true });
    if (info == null) continue; // deleted or made private: not kept
    if (!REPO_NAME.test(info.full_name ?? "")) throw new Error(`GitHub did not answer with a repository for ${r.name}`);
    if (ownedBy(info.full_name)) { known.delete(r.id); continue; } // moved to us: no longer an outside repo
    // another repository under the old name is not the recorded one
    if (info.id === r.id && !info.private) candidates.set(r.id, { id: r.id, name: info.full_name, paths: [] });
  }
  let visitors = 0, endowed = 0;
  const owningNow = new Set();
  for (const c of candidates.values()) {
    if (!(await usesGel(get, c.name, c.paths))) continue;
    visitors++;
    if ((await get(contents(c.name, "docs/gel.json"), { missingOk: true })) == null) continue;
    endowed++;
    owningNow.add(c.id);
    known.set(c.id, { id: c.id, name: c.name, firstOwned: known.get(c.id)?.firstOwned ?? new Date(now).toISOString() });
  }
  const aged = [...known.values()].filter((r) => now - Date.parse(r.firstOwned) >= keptAfterDays * 86400000);
  return {
    entry: { event: "owned", visitors, endowed, owned_aged: aged.length, kept: aged.filter((r) => owningNow.has(r.id)).length, source: SOURCE },
    record: { repos: [...known.values()].sort((a, b) => a.id - b.id) },
  };
}

// The record sits next to the result file: docs/endowment.json -> docs/endowment-seen.json.
export const recordPath = (resultFile) => `${String(resultFile).replace(/^\.\//, "").replace(/\.json$/i, "")}-seen.json`;

const git = (root, args, opts = {}) => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], ...opts }); // NOSONAR S4036: runs the git the user has on PATH, like any CLI

// Fetch the endowment branch. Returns its ref, or null when there is no remote or no branch yet. A remote that cannot be
// read throws, so a network failure is not read as "no record".
function fetchRef(root, remote, branch) {
  if (!git(root, ["remote"]).split("\n").includes(remote)) return null;
  if (!git(root, ["ls-remote", "--heads", remote, `refs/heads/${branch}`]).trim()) return null;
  const ref = `refs/remotes/${remote}/${branch}`;
  git(root, ["fetch", "--quiet", remote, `+refs/heads/${branch}:${ref}`]);
  return ref;
}

// The text of the record, or null when there is none yet. `gel endowment --publish` writes a tree with the result and its
// history only, so the record is read from the newest commit that wrote it, not only from the tip of the branch.
export function readRecord(root, path, { remote = "origin", branch = ENDOWMENT_BRANCH } = {}) {
  const ref = fetchRef(root, remote, branch);
  if (ref) {
    const at = git(root, ["log", "-1", "--format=%H", "--diff-filter=AM", ref, "--", path]).trim();
    if (at) return git(root, ["show", `${at}:${path}`]);
  }
  // no remote, or a local run that did not publish
  const local = resolve(root, path);
  return existsSync(local) ? readFileSync(local, "utf8") : null;
}

// Commit the record on top of the endowment branch, keeping every other file there, and push it. It uses its own index,
// so the caller's checkout stays as it is.
export function publishRecord(root, path, text, { remote = "origin", branch = ENDOWMENT_BRANCH } = {}) {
  const ref = fetchRef(root, remote, branch);
  const parent = ref ? git(root, ["rev-parse", ref]).trim() : null;
  const dir = mkdtempSync(join(tmpdir(), "gel-endowment-"));
  try {
    const env = { ...process.env, GIT_INDEX_FILE: join(dir, "index") };
    if (parent) git(root, ["read-tree", parent], { env });
    const blob = git(root, ["hash-object", "-w", "--stdin"], { input: text }).trim();
    git(root, ["update-index", "--add", "--cacheinfo", `100644,${blob},${path}`], { env });
    const tree = git(root, ["write-tree"], { env }).trim();
    const commit = git(root, ["commit-tree", tree, ...(parent ? ["-p", parent] : []), "-m", "endowment: first-seen record"]).trim();
    git(root, ["push", "--quiet", remote, `${commit}:refs/heads/${branch}`]);
    return { commit, parent };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
