// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
//
// From a review of flisk-sh/gel#679: a list of checks was read one page long, and a failed required check on page two did not
// count. GitHub gives at most 100 entries a page, and a commit can have more check runs than that. Reports code that asks for
// 100 check runs, check suites or workflow runs of one commit (the lists people decide from) and shows no sign of a second page: no
// `page=`, no `--paginate`, no look at `total_count` or the next link nearby. 100 is the most GitHub gives, so whoever writes it wants
// all of them. Test files are skipped: their addresses are fixtures. Mark a line `// NOSONAR` when another place checks the count.
import { codeOnly, isWrittenCode, lineAt } from "../../lib/js-code.mjs";
import { isTestPath } from "../../lib/fs.mjs";

export const name = "unread-page";

const LISTS = /\/(check-runs|check-suites|actions\/runs)\?/g;
const WHAT = { "check-runs": "check runs", "check-suites": "check suites", "actions/runs": "workflow runs" };
const PAGES = /[?&]page=|--paginate|\btotal_count\b|rel="?next|["']page["']|\bpage\s*:|\bpaginate\b|\blinks?\.next\b/;
const BEFORE = 3, AFTER = 8; // lines around the call where a second page would show

export function hitsFor(file, text) {
  if (!isWrittenCode(file) || isTestPath(file) || !LISTS.test(text)) return [];
  LISTS.lastIndex = 0;
  const code = codeOnly(text), lines = text.split("\n"), out = [];
  for (const m of text.matchAll(LISTS)) {
    // in a string: the last thing before it that is code is a quote, or the `}` of a `${}`
    const before = code.slice(Math.max(0, m.index - 300), m.index).trimEnd();
    if (code[m.index] !== " " || !/["'`}]$/.test(before)) continue;
    // a comment is blank as well: its first characters say so
    if (/^\/[/*]/.test(text.slice(Math.max(0, m.index - 300) + before.length, m.index).trimStart())) continue;
    const line = lineAt(text, m.index), end = text.slice(m.index).search(/["'`]\s*[,)\]};]|\n/);
    const query = text.slice(m.index + m[0].length, end < 0 ? text.length : m.index + end);
    if (!/\bper_page=100(?!\d)/.test(query)) continue;
    // one check by its name; a run list that is not about one commit is a history, which nobody reads to the end
    if (/check_name=/.test(query) || (m[1] === "actions/runs" && !/head_sha=/.test(query))) continue;
    if (PAGES.test(lines.slice(Math.max(0, line - 1 - BEFORE), line + AFTER).join("\n")) || /NOSONAR/.test(lines[line - 1])) continue;
    out.push({ file, line, message: `reads one page of ${WHAT[m[1]]}, so a failed one after the first 100 is not seen: read every page, up to total_count` });
  }
  return out;
}

export function run({ files, read }) {
  const findings = [];
  for (const f of files) {
    if (!isWrittenCode(f)) continue;
    const text = read(f);
    if (text != null) findings.push(...hitsFor(f, text));
  }
  return { pass: findings.length === 0, findings };
}
