// Pure helpers for scripts/bench-move.mjs (ADR-0010): move a repo's root bench/ folder to docs/bench/ and fix what points at it.

const TEXT = /\.(md|mdx|json|jsonc|ya?ml|toml|txt|m?[jt]sx?|cjs|html|sh)$/i;
const SCRIPT = /\.(m?[jt]sx?|cjs|py|sh|rb)$/i;
const SKIP_DIR = /(^|\/)(node_modules|\.git|dist|build|\.wrangler|\.next|coverage)\//;
const MAX_TEXT = 300_000;

/** Rewrite references to the root folder: `bench/x` becomes `docs/bench/x`. A path that already has a prefix is left alone. */
export const rewriteRefs = (text) => text.replace(/(?<![\w./-])bench\//g, "docs/bench/").replace(/(?<![\w.-])\.\/bench\//g, "./docs/bench/");

/** Does this repo path hold text worth scanning for references? */
export const scannable = (path) => TEXT.test(path) && !SKIP_DIR.test(path) && !path.startsWith("bench/") && !/(^|\/)(bun\.lock|package-lock\.json|pnpm-lock\.yaml|yarn\.lock)$/.test(path);

/**
 * Which files of `tree` (git tree entries: { path, type, mode, sha, size }) can move: everything under bench/, unless the
 * repo already has docs/bench/ or a script in bench/ finds its way by a relative path that one folder deeper would break.
 * `readText(path)` returns a file's text. Returns { ok, why?, moves: [{ from, to, mode, sha }] }.
 */
export function planMove(tree, readText) {
  const files = tree.filter((e) => e.type === "blob" && e.path.startsWith("bench/") && !SKIP_DIR.test(e.path));
  if (!files.length) return { ok: false, why: "no bench/ folder", moves: [] };
  if (tree.some((e) => e.path.startsWith("docs/bench/"))) return { ok: false, why: "docs/bench/ already exists", moves: [] };
  if (files.some((e) => e.mode === "120000" || e.mode === "160000")) return { ok: false, why: "bench/ holds a link or a submodule", moves: [] };
  for (const e of files) {
    if (!SCRIPT.test(e.path)) continue;
    const text = readText(e.path) ?? "";
    if (/(^|[^\w.])\.\.\//.test(text) || /import\.meta|__dirname|__filename|process\.cwd|BASH_SOURCE|\$0\b|dirname/.test(text))
      return { ok: false, why: `${e.path} finds its own place by a path (a person moves this repo's bench/)`, moves: [] };
  }
  return { ok: true, moves: files.map((e) => ({ from: e.path, to: `docs/${e.path}`, mode: e.mode, sha: e.sha })) };
}

export const MAX_TEXT_BYTES = MAX_TEXT;

/** A moved file whose text also says `bench/`: documents and scripts, not measured data. */
export const rewriteOnMove = (path) => /\.(md|mdx|txt|m?[jt]sx?|cjs|sh|py)$/i.test(path);
