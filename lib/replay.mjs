// A check has to find the mistake it was made for: in the code from before the fix, and no longer in the code after it (docs/adr/0107). A case that
// somebody writes by hand only shows that the check finds what its author had in mind. The commits are on the card, under `replay`:
//   { "fix": "https://github.com/<owner>/<repo>/pull/<n>", "before": "<sha>", "after": "<sha>", "files": ["src/list.js"] }
// A check that reads what GEL fetched for it gets that from the entry, under `ctx`.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, normalize } from "node:path";
import { CARDS, loadGuard } from "./guards.mjs";
import { walk } from "./fs.mjs";

const FIX = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/(?:pull\/\d+|commit\/[0-9a-f]{7,40})$/;
const SHA = /^[0-9a-f]{40}$/;
const inside = (f) => typeof f === "string" && f !== "" && normalize(f) === f && !f.startsWith("/") && !f.startsWith("..");

/** Pure: what is wrong with one entry of `replay`, or null. */
export function wrongEntry(e) {
  if (!FIX.test(e?.fix ?? "")) return '"fix" is the address of the pull request or commit on GitHub';
  if (!SHA.test(e.before ?? "") || !SHA.test(e.after ?? "") || e.before === e.after) return '"before" and "after" are two full commit hashes';
  if (!Array.isArray(e.files) || !e.files.length || !e.files.every(inside)) return '"files" names the files the fix changed';
  return null;
}

/** A file of a public repository at a commit. A file that did not exist yet is null; anything else that goes wrong is tried again and then thrown. */
export async function fetchFile(repo, sha, file, { get = fetch, wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const url = `https://raw.githubusercontent.com/${repo}/${sha}/${file.split("/").map(encodeURIComponent).join("/")}`;
  let why;
  for (let i = 0; i < 3; i++) {
    if (i) await wait(1000 * i);
    try {
      const r = await get(url, { signal: AbortSignal.timeout(10_000) });
      if (r.status === 404) return null;
      if (r.ok) return await r.text();
      why = `answered ${r.status}`;
    } catch (e) { why = e.message; }
  }
  throw new Error(`${url} ${why}`);
}

async function findings(guard, files, ctx = {}) {
  const root = mkdtempSync(join(tmpdir(), "gel-replay-"));
  try {
    for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), text); }
    return (await guard.run({ root, files: walk(root), ctx, cfg: {} })).findings.length;
  } finally { rmSync(root, { recursive: true, force: true }); }
}

/** One entry of a card: { ok, before, after, why }. `before` and `after` are numbers of findings. */
export async function replayOne(guard, entry, read = fetchFile) {
  const wrong = wrongEntry(entry);
  if (wrong) return { ok: false, why: wrong };
  const repo = FIX.exec(entry.fix)[1];
  const at = async (sha) => {
    const texts = await Promise.all(entry.files.map((f) => read(repo, sha, f)));
    return Object.fromEntries(entry.files.map((f, i) => [f, texts[i]]).filter(([, t]) => t !== null));
  };
  const [old, fixed] = await Promise.all([at(entry.before), at(entry.after)]);
  if (!Object.keys(old).length) return { ok: false, why: "none of the files is there before the fix" };
  const before = await findings(guard, old, entry.ctx), after = await findings(guard, fixed, entry.ctx);
  const why = !before ? "it does not find the mistake before the fix" : after ? "it still finds something after the fix" : null;
  return { ok: !why, before, after, why };
}

/** Every entry of every card: [{ guard, fix, ok, before, after, why }]. */
export async function replay({ cards = Object.values(CARDS), load = loadGuard, read } = {}) {
  const rows = [];
  for (const card of cards.filter((c) => c.replay)) {
    const guard = await load(card.name);
    for (const e of card.replay) rows.push({ guard: card.name, fix: e.fix, ...(await replayOne(guard, e, read)) });
  }
  return rows;
}
