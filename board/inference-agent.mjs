// A small agent for the board-agent workflow that uses the Flisk inference key instead of an Anthropic key.
// The model behind inference.flisk.si has no tool use and a 1,024-token output cap, so this asks for SEARCH/REPLACE
// blocks on up to three files it is shown, and applies a block only when its SEARCH text matches exactly once.
// It never runs a command the model wrote and never touches .github/, docs/gel.json, package.json or lock files.
// Run: node board/inference-agent.mjs   (env: ISSUE_ID, ISSUE_TITLE, ISSUE_BODY, FLISK_INFERENCE_KEY; optional FLISK_INFERENCE_URL, FLISK_INFERENCE_MODEL)
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, normalize } from "node:path";

const GIT = process.env.BOARD_GIT ?? ["/usr/bin/git", "/opt/homebrew/bin/git", "/usr/local/bin/git"].find((p) => existsSync(p)) ?? "/usr/bin/git";
const MAX_FILES = 3, MAX_FILE_CHARS = 6000, MAX_TOTAL_CHARS = 12000;
const TEXT_EXT = [".md", ".mjs", ".js", ".jsx", ".ts", ".tsx", ".json", ".yml", ".yaml", ".css", ".html", ".txt", ".sh"];

export function isProtected(path) {
  const p = normalize(path);
  return p.startsWith("..") || p.startsWith("/") || p.startsWith(".github/") || p.startsWith(".git/") || p.startsWith("node_modules/") || p === "docs/gel.json" ||
    p.endsWith("package.json") || /(^|\/)(bun\.lockb?|package-lock\.json|yarn\.lock|pnpm-lock\.yaml)$/.test(p);
}

// files the issue names win; otherwise files whose name shares a word with the issue
export function pickFiles(files, text) {
  const lower = text.toLowerCase();
  const words = new Set(lower.split(/[^a-z0-9]+/).filter((w) => w.length > 3));
  const scored = files.filter((f) => !isProtected(f) && TEXT_EXT.some((e) => f.endsWith(e))).map((f) => {
    const base = f.split("/").pop().toLowerCase();
    const stem = base.replace(/\.[^.]*$/, "");
    let score = lower.includes(f.toLowerCase()) ? 100 : lower.includes(base) ? 50 : 0;
    for (const t of stem.split(/[^a-z0-9]+/)) if (t.length > 3 && words.has(t)) score += 5;
    return { f, score };
  }).filter((x) => x.score > 0);
  return scored.sort((a, b) => b.score - a.score || a.f.length - b.f.length).slice(0, MAX_FILES).map((x) => x.f);
}

// true when the text names a file the agent could edit: by its path, or by its file name (five letters or more)
export function namesFile(files, text) {
  const lower = text.toLowerCase();
  return files.some((f) => {
    if (isProtected(f) || !TEXT_EXT.some((e) => f.endsWith(e))) return false;
    const base = f.split("/").pop().toLowerCase();
    return lower.includes(f.toLowerCase()) || (base.length >= 5 && lower.includes(base));
  });
}

export function buildPrompt(id, title, body, files) {
  const shown = files.map((f) => `=== ${f.path} ===\n${f.text}`).join("\n\n");
  return `You change files to resolve an issue. You may edit only the files shown below.

Issue ${id}: ${title}

${body || "(no description)"}

${shown}

Reply with edit blocks only, no other text. One block per change, in exactly this form:
FILE: <path of one shown file>
<<<<<<< SEARCH
<exact lines copied from the file, enough to match once>
=======
<the replacement lines>
>>>>>>> REPLACE

Make the smallest change that resolves the issue. If you cannot, reply with the single word NONE.`;
}

// line by line, so a long or odd reply cannot cost more than its length
export function parseBlocks(reply) {
  const blocks = [];
  let path = null, mode = "idle", search = [], repl = [];
  for (const raw of String(reply).split("\n")) {
    const line = raw.replace(/\r$/, "");
    if (mode === "idle") {
      if (line.startsWith("FILE:")) path = line.slice(5).trim().replace(/^`|`$/g, "");
      else if (line.trim() === "<<<<<<< SEARCH" && path) { mode = "search"; search = []; repl = []; }
    } else if (mode === "search") {
      if (line.trim() === "=======") mode = "repl"; else search.push(line);
    } else if (line.trim() === ">>>>>>> REPLACE") { blocks.push({ path, search: search.join("\n"), replace: repl.join("\n") }); mode = "idle"; }
    else repl.push(line);
  }
  return blocks;
}

// applies each block to the in-memory text of the shown files; returns what changed and why anything was skipped
export function applyBlocks(blocks, texts) {
  const out = { ...texts }, changed = new Set(), skipped = [];
  for (const b of blocks) {
    if (!Object.hasOwn(out, b.path) || isProtected(b.path)) { skipped.push(`${b.path}: not a file I may edit`); continue; }
    if (!b.search.trim()) { skipped.push(`${b.path}: empty SEARCH`); continue; }
    const first = out[b.path].indexOf(b.search);
    if (first === -1) { skipped.push(`${b.path}: SEARCH text not found`); continue; }
    if (out[b.path].indexOf(b.search, first + 1) !== -1) { skipped.push(`${b.path}: SEARCH text matches more than once`); continue; }
    out[b.path] = out[b.path].slice(0, first) + b.replace + out[b.path].slice(first + b.search.length);
    changed.add(b.path);
  }
  return { texts: out, changed: [...changed], skipped };
}

export function endpoint(url) {
  const u = new URL(url);
  const loopback = ["127.0.0.1", "localhost", "[::1]"].includes(u.hostname);
  if (u.protocol !== "https:" && !(u.protocol === "http:" && loopback)) throw new Error("FLISK_INFERENCE_URL must be https (http only for loopback)");
  return u.href.replace(/\/$/, "");
}

export async function ask(prompt, { url, key, model, maxTokens = 1024 }) {
  const res = await fetch(`${endpoint(url)}/chat/completions`, {
    method: "POST", signal: AbortSignal.timeout(90000),
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ model, temperature: 0, max_tokens: maxTokens, messages: [{ role: "user", content: prompt }] }),
  });
  if (!res.ok) throw new Error(`inference returned HTTP ${res.status}`);
  return String((await res.json()).choices?.[0]?.message?.content ?? "");
}

export async function main(env = process.env, cwd = process.cwd()) {
  const key = env.FLISK_INFERENCE_KEY;
  if (!key) throw new Error("FLISK_INFERENCE_KEY is not set");
  const id = env.ISSUE_ID ?? "", title = (env.ISSUE_TITLE ?? "").slice(0, 200), body = (env.ISSUE_BODY ?? "").slice(0, 4000);
  const tracked = execFileSync(GIT, ["ls-files"], { cwd, encoding: "utf8" }).split("\n").filter(Boolean);
  const picked = pickFiles(tracked, `${title}\n${body}`);
  const files = []; let total = 0;
  for (const path of picked) {
    const text = readFileSync(join(cwd, path), "utf8");
    if (text.length > MAX_FILE_CHARS || total + text.length > MAX_TOTAL_CHARS) continue;
    total += text.length; files.push({ path, text });
  }
  if (!files.length) { console.log("No file in the repo matches this issue, so there is nothing to edit."); return { changed: [], skipped: [] }; }
  console.log(`Showing the model: ${files.map((f) => f.path).join(", ")}`);
  const reply = await ask(buildPrompt(id, title, body, files), { url: env.FLISK_INFERENCE_URL ?? "https://inference.flisk.si/v1", key, model: env.FLISK_INFERENCE_MODEL ?? "flisk-wolf" });
  const { texts, changed, skipped } = applyBlocks(parseBlocks(reply), Object.fromEntries(files.map((f) => [f.path, f.text])));
  for (const p of changed) writeFileSync(join(cwd, p), texts[p]);
  for (const s of skipped) console.log(`skipped ${s}`);
  console.log(changed.length ? `Edited: ${changed.join(", ")}` : "The model proposed no usable edit.");
  return { changed, skipped };
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(`inference agent failed: ${e.message}`); process.exit(1); });
