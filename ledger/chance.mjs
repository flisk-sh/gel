// Did this check fail by chance? Yes only for a download that broke off, in a step that does nothing else (docs/adr/0056). Everything this
// file does not know for sure is a real failure: to call a real failure temporary is the worse mistake. Pure, no network.
const RED = new Set(["failure", "timed_out", "cancelled", "action_required", "startup_failure"]);
/** More red checks than this on one commit are not looked at. */
const MAX_RED = 5;

/** Servers that are not ours and that every repository downloads from. Our own site answering 503 is something to fix. */
const OUTSIDE = new Set(["raw.githubusercontent.com", "github.com", "objects.githubusercontent.com", "release-assets.githubusercontent.com", "codeload.github.com"]);
const OURS = /^\/flisk-sh\//i;
/** curl's exit codes for a server or a network that did not answer properly. 22 is any HTTP error, so there the status decides. */
const NETWORK = { 6: "the address was not found", 7: "no connection", 28: "no answer in time", 35: "the secure connection failed", 52: "an empty answer", 55: "the connection broke off", 56: "the connection broke off", 92: "the connection broke off" };

/** Commands that only fetch, check, unpack or place a file. None of them tests anything. */
const PLAIN = new Set(["curl", "echo", "set", "shasum", "sha256sum", "tar", "unzip", "chmod", "mkdir", "mv", "install"]);

/** Whether a step's script only downloads from outside servers and installs what it got. */
export function onlyDownloads(script) {
  const text = script.replace(/\\\n/g, " ");
  if (/\$\(|`|[<>]\(|<<|\.\./.test(text)) return false;
  let curls = 0;
  for (const part of text.split(/\n|&&|\|\||[|;&]/)) {
    const words = part.trim().split(/\s+/);
    if (words[0] === "sudo") words.shift();
    const [first, second] = words;
    if (!first || first.startsWith("#")) continue;
    // the installer it just downloaded, never a script of the repository
    if (first === "bash" || first === "sh") { if (second && second !== "-s" && !/^"?\$RUNNER_TEMP\/[\w.-]+"?$/.test(second)) return false; continue; }
    if (!PLAIN.has(first)) return false;
    if (first !== "curl") continue;
    const urls = words.filter((w) => w.includes("://")).map((w) => { try { return new URL(w.replace(/^["']|["']$/g, "")); } catch { return null; } });
    // a word that could hold another address, such as "$URL" or localhost, is refused with it
    const plain = words.slice(1).every((w, i, all) => w.includes("://") || w.startsWith("-") || /^(-o|--output|--proto|--retry|--retry-delay|--max-time|--connect-timeout|-m)$/.test(all[i - 1] ?? ""));
    if (!plain || !urls.length || !urls.every((u) => u?.protocol === "https:" && OUTSIDE.has(u.hostname) && !OURS.test(u.pathname))) return false;
    curls++;
  }
  return curls > 0;
}

const linesOf = (log) => log.split("\n").map((l) => l.replace(/^\S+Z /, "").replace(/\u001b\[[\d;]*m/g, "").trimEnd());
const EXIT = /^##\[error\]Process completed with exit code (\d+)\.$/;

/** Why the download in this job failed, in a few words, or null when that is not what happened. */
export function brokenDownload(job, log) {
  // the same failure after a new try is no chance any more
  if (job.conclusion !== "failure" || job.run_attempt !== 1) return null;
  if ((job.steps ?? []).filter((s) => RED.has(s.conclusion)).length !== 1) return null;
  const lines = linesOf(log), errors = lines.filter((l) => l.startsWith("##[error]")), end = lines.findIndex((l) => EXIT.test(l));
  if (errors.length !== 1 || end < 0) return null;
  const start = lines.slice(0, end).findLastIndex((l) => l.startsWith("##[group]Run ")), shell = lines.findIndex((l, i) => i > start && l.startsWith("shell: "));
  if (start < 0 || shell < 0 || shell > end || !onlyDownloads(lines.slice(start + 1, shell).join("\n"))) return null;
  // curl spoke last, and the step ended with curl's own exit code
  const said = lines.slice(shell, end).findLast(Boolean)?.match(/^curl: \((\d+)\) (.*)$/);
  if (!said || said[1] !== lines[end].match(EXIT)[1]) return null;
  const status = said[2].match(/returned error: (\d{3})\b/)?.[1];
  if (status) return status === "429" || status[0] === "5" ? `HTTP ${status}` : null;
  return NETWORK[said[1]] ?? null;
}

/** The shared last job of many repositories ("CI passed"): it runs nothing and is red when a job before it is. */
const SUM = ['echo "$RESULTS"', "for result in $RESULTS; do", 'case "$result" in success | skipped) ;; *) exit 1 ;; esac', "done"].join("\n");

/** Whether this job only sums up the others, and none of them was cancelled. Which of them failed is on the commit, as a check of its own. */
export function onlySumsUp(job, log) {
  if (job.conclusion !== "failure" || (job.steps ?? []).filter((s) => RED.has(s.conclusion)).length !== 1) return false;
  const lines = linesOf(log), start = lines.findLastIndex((l) => l.startsWith("##[group]Run ")), shell = lines.findIndex((l, i) => i > start && l.startsWith("shell: "));
  if (start < 0 || shell < 0 || lines.slice(start + 1, shell).map((l) => l.trim()).join("\n") !== SUM) return false;
  const results = lines.slice(shell).filter((l) => /^ {2}RESULTS: /.test(l)).flatMap((l) => l.trim().split(/\s+/).slice(1));
  return results.includes("failure") && results.every((r) => ["success", "skipped", "failure"].includes(r));
}

/** Whether GEL's guards are red only because the checks in `names` are. */
export function onlyEchoes(job, log, names) {
  if (job.conclusion !== "failure") return false;
  const errors = linesOf(log).filter((l) => l.startsWith("##[error]") && !EXIT.test(l)).map((l) => l.slice(9));
  return errors.length > 0 && errors.every((e) => names.some((n) => e === `done-without-green: claims green, but "${n}" is failure` || e === `checks-green: ${n}: failure`));
}

const GUARDS = /(^|\/ )GEL guards$/;
const short = (s) => String(s).replace(/[^\p{L}\p{N} .,()/_-]/gu, "").trim().slice(0, 60);

/**
 * Why a commit is red, when that is chance alone: one line. Null when at least one red check has another reason, or one nobody knows.
 * runs: the check runs of the commit, the newest of each name. statuses: its combined commit status. read(id) => { job, log } of one check run.
 */
export async function chance({ runs, statuses }, read) {
  if (runs.some((r) => r.status !== "completed") || statuses.some((s) => s.state !== "success")) return null;
  const red = runs.filter((r) => !["success", "skipped", "neutral"].includes(r.conclusion));
  if (!red.length || red.length > MAX_RED || !red.every((r) => r.conclusion === "failure" && r.app?.slug === "github-actions")) return null;
  const guards = red.filter((r) => GUARDS.test(r.name)), others = red.filter((r) => !GUARDS.test(r.name)), why = [];
  if (!others.length) return null;
  for (const r of others) {
    const { job, log } = await read(r.id), broken = brokenDownload(job, log);
    if (!broken && onlySumsUp(job, log)) continue;
    if (!broken) return null;
    why.push(`${short(r.name)}: a download failed (${broken}) in the step ${short(job.steps.find((s) => RED.has(s.conclusion)).name)}`);
  }
  if (!why.length) return null;
  for (const r of guards) { const { job, log } = await read(r.id); if (!onlyEchoes(job, log, others.map((o) => o.name))) return null; }
  return why.join("; ").slice(0, 200);
}
