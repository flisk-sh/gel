// The files of a fix, staged for one commit. A fixer may delete a file (ADR 0043), and `gel fix` has staged that deletion already, so
// `git add` of the same path fails: "pathspec did not match any files" (gel#644).
import { existsSync } from "node:fs";
import { join } from "node:path";

/** Stages every file of a fix, changed, new or deleted. `git` runs one git command in `dir`. */
export function stageFix(git, dir, files) {
  const there = files.filter((f) => existsSync(join(dir, f))), gone = files.filter((f) => !there.includes(f));
  if (there.length) git("add", "--", ...there);
  if (gone.length) git("rm", "-q", "--cached", "--ignore-unmatch", "--", ...gone);
}

/** What a commit holds at a path: the blob's hash, or null when the file is not there. */
export function blobAt(git, commit, file) {
  return git("ls-tree", commit, "--", file).match(/ blob (\w+)\t/)?.[1] ?? null;
}
