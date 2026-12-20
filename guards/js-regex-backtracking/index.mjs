// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
//
// Mirrors SonarCloud javascript:S5852 (a regex whose runtime can grow faster than linear by backtracking), with the
// shapes sonar-patterns checks in .ts files, here for non-test .js/.mjs/.cjs files. A separate guard so a repo that
// blocks on sonar-patterns gets this one as "report" first. One finding per line.
// Existing hits are frozen in docs/gel.json as "js_regex_backtracking": {"baseline": {"<file>": <count>}}.
import { REGEX_SHAPES } from "../sonar-patterns/index.mjs";

export const name = "js-regex-backtracking";

const SKIP_DIR = /(?:(^|\/)(node_modules|vendor|dist|build|public\/_app)\/)|(?:\.(min|generated)\.[cm]?js$)/;
const isJs = (f) => /\.[cm]?js$/.test(f) && !/\.(test|spec)\.[cm]?js$/.test(f) && !/(^|\/)__tests__\//.test(f) && !SKIP_DIR.test(f);

export function hitsFor(file, text) {
  if (!isJs(file)) return [];
  const out = [];
  text.split("\n").forEach((line, i) => {
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
    const shape = REGEX_SHAPES.find(([re]) => re.test(line));
    if (shape) out.push({ file, line: i + 1, message: `${shape[1]} (javascript:S5852)` });
  });
  return out;
}

export function run({ files, cfg, read }) {
  const baseline = cfg?.js_regex_backtracking?.baseline ?? {};
  const findings = [];
  for (const f of files) {
    if (!isJs(f)) continue;
    const text = read(f);
    if (text == null) continue;
    const hits = hitsFor(f, text);
    if (hits.length > Number(baseline[f] ?? 0)) findings.push(...hits);
  }
  return { pass: findings.length === 0, findings };
}
