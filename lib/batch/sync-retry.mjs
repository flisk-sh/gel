// Producer: the script that compares a repo's service-jwt.js with flisk-sh/connectors (service-jwt.mjs) reads one file from
// GitHub. It gave up after one bad answer, so a single 503 turned a whole pull request red (flisk-sh/bot#108). It gets three
// tries. A 404 and a copy that differs still fail at once. Every other line of the script stays as the repo has it.
const SCRIPT = /^(.*\/)?scripts\/sync-service-jwt\.mjs$/;
const WORKFLOW = /^\.github\/workflows\/[^/]+\.ya?ml$/;
const SKIP_DIRS = /(^|\/)(node_modules|dist|build|\.wrangler|\.gel-engine)\//;
const ONCE = /^( *)const res = await fetch\((.+), \{ signal: AbortSignal\.timeout\(20_000\) \}\);\n\1if \(!res\.ok\) throw new Error\(`(.+)`\);\n/m;

/** Pure: the script with three tries in place of one, or null when it does not have the known two lines. */
export function withRetry(script) {
  if (!ONCE.test(script)) return null;
  return script.replace(ONCE, (_, pad, source, message) => [
    "// GitHub sometimes answers 503 for a moment: three tries before the check fails",
    "let res;",
    "for (let left = 2; ; left--) {",
    `  res = await fetch(${source}, { signal: AbortSignal.timeout(20_000) }).catch((e) => { if (!left) throw e; });`,
    "  if (res?.ok) break;",
    `  if (!left || (res && res.status < 500)) throw new Error(\`${message}\`);`,
    "  await new Promise((r) => setTimeout(r, 3_000));",
    "}",
  ].map((line) => `${pad}${line}\n`).join(""));
}

export default {
  name: "sync-retry",
  title: "ci: try GitHub three times before the service-jwt check fails",
  gelOnly: false,
  due: () => true,
  plan({ read, tree }) {
    const t = tree();
    if (t.truncated) throw new Error("the file list is too long to read in one call");
    const paths = t.tree.filter((e) => e.type === "blob" && e.mode !== "120000").map((e) => e.path);
    const scripts = paths.filter((p) => SCRIPT.test(p) && !SKIP_DIRS.test(p));
    if (!scripts.length) return { skip: "has no sync script" };
    if (!paths.some((p) => WORKFLOW.test(p) && read(p)?.includes("sync-service-jwt.mjs --check"))) return { skip: "no workflow runs the check" };
    const files = scripts.map((path) => ({ path, content: withRetry(read(path) ?? "") })).filter((f) => f.content);
    if (!files.length) return { skip: "tries again already, or is not the known script" };
    return {
      files, label: "sync-retry", notes: files.map((f) => f.path),
      body: "The check that compares `service-jwt.js` with flisk-sh/connectors reads one file from GitHub and gave up on the first bad answer. A single 503 turned a whole pull request red (flisk-sh/bot#108).\n\nIt now tries up to three times, three seconds apart, when GitHub answers with a 5xx error or not at all. A 404 still fails at once, and so does a copy that differs. No other line changes.",
    };
  },
};
