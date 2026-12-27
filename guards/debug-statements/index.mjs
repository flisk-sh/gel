// No node imports here: this file also runs in a browser. `read(file)` returns file text or null.
// debug-statements: debug output left in product code. `debugger`, `var_dump`, `binding.pry`, `pdb.set_trace()` anywhere
// outside tests; `console.log` and `console.debug` only in browser-facing source (public/, site/, or a .jsx .tsx .vue .svelte
// .astro file), because a CLI or a build script prints on purpose.
// A line with `gel-ignore` in it is skipped.
import { withoutComments } from "../../lib/js-code.mjs";

export const name = "debug-statements";

const TEST = /(^|\/)(tests?|__tests__|fixtures?|__fixtures__|testdata|e2e|bench|evals?)(\/|$)|\.(test|spec)\.[a-z]+$|(^|\/)cases\.json$|(^|\/)(build|bundle|gulpfile|[\w-]+\.config)\.[a-z]+$|(^|\/)(scripts?|bin)\//;
const SKIP_EXT = /\.(md|mdx|txt|rst|lock|svg|png|jpe?g|gif|ico|woff2?|json|ya?ml|map|min\.js)$/i;
const NOT_OURS = /(^|\/)(node_modules|vendor|dist|build)\//;
const APP_DIR = /(^|\/)(public|site)\//; // a folder of static pages; src/ and app/ hold servers and CLIs as often as browser code
const UI_EXT = /\.(jsx|tsx|vue|svelte|astro)$/;
const JS_EXT = /\.([cm]?[jt]s|jsx|tsx|vue|svelte|astro)$/;

const RULES = [
  { ext: JS_EXT, re: /(^|[^\w.$])debugger\s*;?\s*$/, what: "debugger statement" },
  { ext: JS_EXT, re: /\bconsole\.(log|debug)\s*\(/, what: "console.$1", browserOnly: true },
  { ext: /\.php$/i, re: /(^|[^\w>:$])(var_dump|print_r(?!\s*\([^;]*,\s*true\s*\))|dd|dump)\s*\(/, what: "$2()" },
  { ext: /\.rb$/i, re: /\b(binding\.pry|byebug|binding\.irb)\b/, what: "$1" },
  { ext: /\.py$/i, re: /\b(pdb\.set_trace\s*\(|ipdb\.set_trace\s*\(|breakpoint\s*\()/, what: "debugger breakpoint" },
];

const isComment = (l) => /^\s*(\/\/|#|\*|\/\*|<!--)/.test(l);

export function run({ files, read }) {
  const findings = [];
  for (const f of files) {
    if (TEST.test(f) || NOT_OURS.test(f) || SKIP_EXT.test(f)) continue;
    const rules = RULES.filter((r) => r.ext.test(f));
    if (!rules.length) continue;
    const text = read(f);
    if (text === null) continue;
    const browser = APP_DIR.test(f) || UI_EXT.test(f);
    text.split("\n").forEach((line, i) => {
      if (isComment(line) || line.includes("gel-ignore")) return;
      const code = JS_EXT.test(f) ? withoutComments(line) : line;
      for (const r of rules) {
        if (r.browserOnly && !browser) continue;
        const m = code.match(r.re);
        if (m) findings.push({ file: f, line: i + 1, message: `${r.what.replace(/\$(\d)/g, (_, n) => m[n] ?? "")} left in product code (remove it, or add gel-ignore to the line)` });
      }
    });
  }
  return { pass: findings.length === 0, findings };
}
