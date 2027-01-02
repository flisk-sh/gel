// Alarms the GEL loop raises by itself, as issues in flisk-sh/gel (the repo that runs the loop), so a fix that cannot
// land is seen without anyone reading a log, and the alarm closes itself once the fix lands.
// - "GEL autofix stuck: <fixer> in <repo>": a fix that failed for a reason a person or a retry must clear (a model
//   or probe error, a failed clone or push). Updated each run; closed when the repo is fixed or a PR opens.
// - "GEL reverted an MCP fix in <repo>": scripts/mcp-verify.mjs reverted a fix that made a live server worse. The loop
//   opens no new MCP fix in that repo while it is open.
// The issues are written with the workflow's own token (issues: write in flisk-sh/gel), not the flisk-gel App, which
// has no issues permission.
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// a reason that is an error to clear, not a line the fixer chose to leave alone (except mcp-server, see below)
const ERROR = /HTTP \d{3}|probe failed|the live probe fails|no model key|\btimed? ?out\b|fetch failed|ECONN|ENOTFOUND|push of .* failed|clone/i;
// A guard quotes the flagged code in "...": its text is the repo's, not an error. ${SHUNT_TIMEOUT:-1} in a quoted curl line
// read as a timeout, and a directory-policy finding only a person can approve was alarmed as stuck (flisk-sh/gel#323).
const isError = (why) => ERROR.test(String(why).replace(/"[^"]*"?/g, '""'));

/** Pure: why this fix is stuck, as short lines; empty when it is not stuck on an error. */
export function stuckReasons(report = {}) {
  const out = (report.unresolved ?? []).filter((u) => isError(u.why)).map((u) => `\`${u.file}:${u.line}\` ${u.why}`);
  if (report.error) out.push(String(report.error).split("\n")[0]);
  // mcp-server reports a broken live server: a finding the fixer has no fix for stays broken until someone hears of it
  const left = report.after?.["mcp-server"] ?? 0;
  if (report.fixer === "mcp-server" && !report.better && left > 0 && !out.length) {
    out.push(...(report.unresolved ?? []).slice(0, 5).map((u) => `\`${u.file}:${u.line}\` ${u.why}`), `${left} mcp-server finding(s) left that the fixer has no fix for (\`gel check\` in the repo lists them)`);
  }
  return [...new Set(out)];
}

/**
 * Pure: the fixer's findings before and after. A scan leaves out a guard the repo turned "off", so that is 0 findings; no scan
 * at all (the fixer crashed) is undefined. Mixing the two kept an alarm open after a repo took its advice (flisk-sh/gel#439).
 */
export function findingCounts(report, fixer) {
  const count = (scan) => (scan ? scan[fixer] ?? 0 : undefined);
  return { b: count(report?.before), a: count(report?.after) };
}

export const stuckTitle = (fixer, repo) => `GEL autofix stuck: ${fixer} in ${repo}`;
export const revertTitle = (repo) => `GEL reverted an MCP fix in ${repo}`;

/**
 * The open issue in `home` whose title starts with `title`, or null. Most titles end in a repository name, and one name can be the
 * start of another: the alarm of flisk-sh/flisk.si or flisk-sh/flisk-import is not the one of flisk-sh/flisk.
 */
export function findIssue(gh, home, title) {
  const safeTitle = String(title).replace(/[\u0000-\u001F\u007F"]/g, " ").trim();
  const list = JSON.parse(gh(["issue", "list", "-R", home, "--state", "open", "--search", `"${safeTitle}" in:title`, "--json", "number,title,url"]));
  return list.find((i) => i.title.startsWith(title) && !(/[\w-]$/.test(title) && /^\.?[\w-]/.test(i.title.slice(title.length)))) ?? null;
}

/**
 * The repos with an open stuck alarm for this fixer. The loop visits them too: a repo whose fix was merged by someone
 * else has no findings left, so nothing else would pick it up and close its alarm.
 */
export function stuckRepos(gh, home, fixer) {
  const prefix = stuckTitle(fixer, "");
  const list = JSON.parse(gh(["issue", "list", "-R", home, "--state", "open", "--search", `"${prefix.trim()}" in:title`, "--limit", "100", "--json", "title"]));
  return list.filter((i) => i.title.startsWith(prefix)).map((i) => i.title.slice(prefix.length).trim()).filter(Boolean);
}

/** Open the alarm, or bring its body up to date. Returns the issue URL. */
export function raise(gh, home, title, body) {
  const open = findIssue(gh, home, title);
  // Pass the body in a temporary file, not as an argument: text from Cilytics, an HTTP response or a model reply never
  // goes on a command line, where it could be read as options or command words. Remove the file once gh has read it.
  const dir = mkdtempSync(join(tmpdir(), "gel-issue-body-"));
  try {
    const file = join(dir, "body.md");
    writeFileSync(file, String(body ?? ""), { encoding: "utf8", mode: 0o600 });
    if (open) { gh(["issue", "edit", String(open.number), "-R", home, "--body-file", file]); return open.url; }
    return gh(["issue", "create", "-R", home, "--title", title, "--body-file", file]).trim();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Close the alarm, if one is open, saying why. Returns true when one was closed. */
export function resolve(gh, home, title, why) {
  const open = findIssue(gh, home, title);
  if (!open) return false;
  gh(["issue", "close", String(open.number), "-R", home, "--comment", why]);
  return true;
}

/**
 * Open an issue through the GitHub REST API (no `gh` subprocess, so nothing is looked up on PATH). Returns its URL.
 * `token` needs issues: write on `home`; the workflow's own token has it (autofix.yml).
 */
export async function createIssue({ home, title, body, token, fetchFn = fetch }) {
  const res = await fetchFn(`https://api.github.com/repos/${home}/issues`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "content-type": "application/json", "user-agent": "flisk-sh-gel" },
    body: JSON.stringify({ title, body }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`GitHub POST /repos/${home}/issues answered ${res.status}`);
  return (await res.json()).html_url;
}
