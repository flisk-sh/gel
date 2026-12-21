// No node imports here: this file also runs in a browser. A fix that lands on a file that has already needed fixes is a
// repeat regression waiting to happen. When a pull request is a fix (a commit subject starts with `fix` or `hotfix`,
// listed in `ctx.subjects`) and it touches a product file that git remembers as fixed `min_fixes` times or more
// (`ctx.history`, built by lib/history.mjs), the pull request must ADD a test file. Editing an old test is not
// enough: the new test is what keeps this bug from coming back a third time. A push scan, a shallow clone, a pull
// request that is not a fix or one with no subjects passes: it never guesses. gel.json can tune it:
//   "repeat_fix": { "min_fixes": 2, "tests": [globs that count as tests], "exempt": [globs never asked for a test] }
import { matchAny } from "../../lib/glob.mjs";
// a GEL autofix PR (gel/fix-<fixer>) rewrites a flagged line by rule: it has no new behaviour a test could pin, and
// the repo's own CI judges it (flisk-sh/sdd#27 was held on install.sh's fix history)
import { TESTS, EXEMPT, isLoopBranch } from "../tests-with-change/index.mjs";

export const name = "repeat-fix";

const CODE_RE = /\.(js|mjs|cjs|jsx|ts|tsx|py|go|rs|rb|java|kt|swift|php|cs|c|cc|cpp|h|hpp|sh|star)$/i;
export const FIX = /^(fix|hotfix|bugfix)(\(.+\))?!?:|^fix\b|\bhotfix\b/i;

export function run({ changes, ctx, cfg }) {
  const c = cfg?.repeat_fix ?? {};
  const h = ctx?.history;
  if (!changes || isLoopBranch(ctx?.prHead) || !h || h.shallow || !ctx?.subjects?.some((s) => FIX.test(s))) return { pass: true, findings: [] };
  const tests = c.tests ?? TESTS;
  const exempt = [...EXEMPT, ...(c.exempt ?? [])];
  if (changes.some((x) => x.status === "A" && matchAny(tests, x.file))) return { pass: true, findings: [] };
  const min = c.min_fixes ?? 2;
  const repeats = changes
    .filter((x) => x.status !== "D" && CODE_RE.test(x.file) && !matchAny(tests, x.file) && !matchAny(exempt, x.file))
    .map((x) => ({ file: x.file, fixes: h.files?.[x.from ?? x.file]?.fixes ?? 0 }))
    .filter((x) => x.fixes >= min)
    .sort((a, b) => b.fixes - a.fixes || (a.file < b.file ? -1 : 1));
  return {
    pass: repeats.length === 0,
    findings: repeats.slice(0, 5).map((r) => ({ file: r.file, line: 1, message: `this fix touches ${r.file}, which already needed ${r.fixes} fix commit${r.fixes === 1 ? "" : "s"}, and the pull request adds no new test file: write the test that fails without this fix, so the bug cannot come back` })),
  };
}
