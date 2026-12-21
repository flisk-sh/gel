// Pure helpers for scripts/bench-move.mjs (ADR-0010): move a repo's root bench/ folder to docs/bench/ and fix what points at it.
import { posix } from "node:path";

const TEXT = /(\.(md|mdx|json|jsonc|ya?ml|toml|txt|m?[jt]sx?|cjs|html|sh|py|rb)|(^|\/)(\.gitignore|\.gitattributes|\.dockerignore|\.npmignore|Dockerfile|Makefile|CODEOWNERS))$/i;
const SKIP_DIR = /(^|\/)(node_modules|\.git|dist|build|\.wrangler|\.next|coverage)\//;
const LOCK = /(^|\/)(bun\.lock|package-lock\.json|pnpm-lock\.yaml|yarn\.lock)$/;
export const MAX_TEXT_BYTES = 300_000;

/** Does this repo path hold text worth scanning for references? Files under bench/ are handled by the move itself. */
export const scannable = (path) => TEXT.test(path) && !SKIP_DIR.test(path) && !LOCK.test(path) && !path.startsWith("bench/");

/** A moved file whose text also says where things are: documents and scripts, not measured data. */
export const rewriteOnMove = (path) => /\.(md|mdx|txt|m?[jt]sx?|cjs|sh|py|rb)$/i.test(path);

const moved = (p) => (p === "bench" || p.startsWith("bench/") ? `docs/${p}` : p);

// A relative path as code writes it ("..", "../x", "./x", quoted) or any markdown link into the repo. A ".." that follows
// another ".." argument climbs from where the first one landed, so only the first is rebased.
const RELATIVE = /(?<!\.\.["'`], {0,4})((?<=(["'`]))\.\.?(?:\/[^"'`\s]{0,300})?(?=\2)|(?<=\]\()(?![a-z][\w+.-]{0,30}:|[#/])[^)\s]{1,300}(?=\)))/g;

/** `ref` as written in a file at `from`, rewritten so it names the same file from `to` once bench/ has moved. */
function relink(ref, from, to) {
  const [, path, anchor = ""] = /^([^#?]*)([#?].*)?$/.exec(ref);
  const target = posix.join(posix.dirname(from), path).replace(/\/$/, "");
  if (!path || target.startsWith("..")) return ref; // leaves the repository: not ours to rewrite
  const before = posix.relative(posix.dirname(from), target) || ".";
  const now = posix.relative(posix.dirname(to), moved(target)) || ".";
  if (now === before) return ref;
  return `${path.startsWith(".") && !now.startsWith(".") ? `./${now}` : now}${path.endsWith("/") ? "/" : ""}${anchor}`;
}

/**
 * The text of the file at `path` once bench/ has moved: relative paths keep their target, a root path `bench/x` becomes
 * `docs/bench/x`, join(root, "bench", x) gains "docs", and a shell script that climbs from its own folder climbs once more.
 */
export function rewriteText(path, text) {
  // relative paths are settled first and set aside, so the root-path rules below cannot rewrite them a second time
  const kept = [];
  let t = text.replace(RELATIVE, (ref) => `\uE000${kept.push(relink(ref, path, moved(path))) - 1}\uE000`);
  if (path.startsWith("bench/")) t = t.replace(/(\bdirname [^)\n]*\)"?)\/\.\.(?=[/"'\s;)]|$)/gm, "$1/../..");
  t = t.replace(/\b(join|resolve)\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*?,\s*)(["'`])bench\3(?=\s*[,)])/g, "$1($2$3docs$3, $3bench$3");
  // docs/bench is two folders deep: a mkdir of it needs its parent made too
  t = t.replace(/\bmkdirSync\(\s*((?:path\.)?join\([^()]*["'`]docs["'`], ["'`]bench["'`]\))\s*\)/g, "mkdirSync($1, { recursive: true })");
  if (/(^|\/)\.\w*ignore$|\.gitattributes$|CODEOWNERS$/.test(path)) t = t.replace(/^(!?)\/bench(?=\/|\s|$)/gm, "$1/docs/bench");
  t = t.replace(/(?<![\w./-])bench\//g, "docs/bench/").replace(/(?<![\w.-])\.\/bench\//g, "./docs/bench/");
  return t.replace(/\uE000(\d+)\uE000/g, (_, i) => kept[i]);
}

/**
 * A moved script or document after the move, or null when the move cannot be proven safe: a "bench" string left on its own,
 * or a shell or Python file that still finds its place in a way rewriteText does not follow. The fixer agent takes those.
 */
export function moveText(path, text) {
  const t = rewriteText(path, text);
  if (/\.(m?[jt]sx?|cjs)$/i.test(path)) return /(?<!docs["'`], )(["'`])bench\1/.test(t) ? null : t;
  if (/\.(sh|py|rb)$/i.test(path)) {
    const rest = text.replace(/(\bdirname [^)\n]*\)"?)\/\.\.(?=[/"'\s;)]|$)/gm, "");
    return /\.\.\/|\/\.\.|__file__|\bdirname\b.*\bdirname\b/.test(rest) ? null : t;
  }
  return t;
}

/**
 * Which of the root bench/ `files` (git tree entries: { path, mode, sha }) move: all of them, unless a script cannot be
 * adapted or a file already sits at its new path. A .json measurement already in docs/bench/ (`existing`) is the one the
 * guards read, so the old copy is only removed. `readText(path)` returns a file's text.
 * Returns { ok, why?, moves: [{ from, to, mode, sha, content?, drop? }] }; content is the new text of a changed file.
 */
export function planMove(files, readText, { existing = [] } = {}) {
  const taken = new Set(existing);
  const list = files.filter((e) => !SKIP_DIR.test(e.path));
  if (!list.length) return { ok: false, why: "no bench/ folder", moves: [] };
  if (list.some((e) => e.mode === "120000" || e.mode === "160000")) return { ok: false, why: "bench/ holds a link or a submodule", moves: [] };
  const moves = [];
  for (const e of list) {
    const m = { from: e.path, to: moved(e.path), mode: e.mode, sha: e.sha };
    if (taken.has(m.to)) {
      if (!/\.json$/i.test(e.path)) return { ok: false, why: `${m.to} already exists`, moves: [] };
      moves.push({ ...m, drop: true });
      continue;
    }
    if (rewriteOnMove(e.path)) {
      const text = readText(e.path) ?? "";
      const next = moveText(e.path, text);
      if (next == null) return { ok: false, why: `${e.path} finds its own place in a way this job cannot follow`, moves: [] };
      if (next !== text) m.content = next;
    }
    moves.push(m);
  }
  return { ok: true, moves };
}

/** What the cloud fixer reads: the repos the job could not move, and the move PRs whose checks failed. */
export const failedChecks = (runs) => (runs ?? []).filter((r) => ["failure", "timed_out", "startup_failure"].includes(r.conclusion)).map((r) => r.name);
