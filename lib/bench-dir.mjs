// Where a repo's measured result files live (ADR-0010): docs/bench/, never a bench/ folder at the repo root.
// A repo that has not moved yet still has bench/<name>; a guard reads that copy until the move lands, so the move
// never turns a passing repo red.

export const BENCH_DIR = "docs/bench";

/** The file a guard should read: `file`, or its old home bench/<name> when only that one is committed. */
export function benchFile(file, list) {
  if (typeof file !== "string" || !file.startsWith(`${BENCH_DIR}/`) || !Array.isArray(list) || list.includes(file)) return file;
  const old = file.slice("docs/".length);
  return list.includes(old) ? old : file;
}

/** Read `file`, or its old home bench/<name> when `read` finds nothing there. */
export function readBench(read, file) {
  const raw = read?.(file);
  if (raw != null || typeof file !== "string" || !file.startsWith(`${BENCH_DIR}/`)) return raw;
  return read?.(file.slice("docs/".length));
}
