// The Workers free plan gives the whole account 100,000 requests a day; past it every Worker answers error 1027 until
// midnight UTC. This decides, from the counts so far today and the seven days before, whether to raise an alarm
// (docs/adr/0019-the-account-stays-under-the-workers-limit.md). Pure functions; scripts/quota-watch.mjs does the reading.
export const LIMIT = 100_000;
export const TOTAL_ALARM = 90_000; // where the day ends at the current pace; 80,000 also fired on a day that stayed normal
export const WORKER_FLOOR = 5_000; // below this one Worker cannot take the account down
export const WORKER_FACTOR = 3; // against the Worker's quiet days
export const TITLE = "Workers requests: the account is heading for the daily limit";

// Lists that Claude's connectors read as files. A redirect rule sends the connector's opening questions here; when one
// is missing, every question runs the Worker (citable, 2026-12-21: 8,000 requests a day became 60,500).
export const LISTS = ["citable", "search", "readme", "build",
  "mail-score", "eol-check", "link-preview", "real-package", "pin-check"].flatMap((h) =>
  ["discover", "tools"].map((f) => `https://${h}.flisk.si/mcp-lists/claude-code-${f}.json`));

/** A quiet day for this Worker: the lower quartile of the days before, so a week with bad days in it still shows a jump. */
export function quiet(days) {
  if (!days.length) return 0;
  const s = [...days].sort((a, b) => a - b);
  return s[Math.floor((s.length - 1) / 4)];
}

/** Where the day ends if the rest of it runs like the last three full hours. `hours` is requests per full UTC hour, oldest first. */
export function projected(used, hours, now) {
  const last = hours.slice(-3);
  if (!last.length) return used;
  const left = 24 - (now.getUTCHours() + now.getUTCMinutes() / 60);
  return Math.round(used + (last.reduce((a, b) => a + b, 0) / last.length) * left);
}

/** When the account reaches the limit at that pace, as a Date; null when it does not before midnight UTC. */
export function runsOut(used, hours, now) {
  if (used >= LIMIT) return now;
  const end = projected(used, hours, now);
  if (end <= LIMIT) return null;
  const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return new Date(+now + ((LIMIT - used) / (end - used)) * (midnight - now));
}

export const NEARLY = 85_000; // so little is left that the evening is close

/**
 * The comment that tells the owner, or null. An issue that is only edited sends no notification: on 2026-12-25 this alarm stood
 * open for eight hours and nobody saw it. Only a day that ends over the limit is worth a mention, at most twice: when the pace first
 * passes it, and when the account is nearly there. `said` is every comment made today, also on an issue that was closed since.
 */
export function notice(v, hours, now, said = []) {
  const at = runsOut(v.used, hours, now);
  if (!at) return null;
  const mark = (step) => `<!-- quota ${step} ${now.toISOString().slice(0, 10)} -->`;
  const step = v.used >= NEARLY ? "nearly" : "heading";
  if ([step, "nearly"].some((s) => said.some((c) => c.includes(mark(s))))) return null;
  return `${mark(step)}\n@odykyi: ${n(v.used)} of today's ${n(LIMIT)} Workers requests are used. At the pace of the last three hours they run out at about ${at.toISOString().slice(11, 16)} UTC. Then every Worker answers error 1027 until midnight UTC. What takes them, and what to do, is in the text above.`;
}

/**
 * `today`: {script: requests}, `before`: {script: [requests per day]} with a 0 for a day without traffic, `hours`: the
 * account per full hour today, `missing`: the lists that did not answer 200.
 */
export function judge({ today, before = {}, hours = [], missing = [], now = new Date() }) {
  const used = Object.values(today).reduce((a, b) => a + b, 0);
  const end = projected(used, hours, now);
  const jumps = Object.entries(today)
    .map(([script, requests]) => ({ script, requests, quiet: quiet(before[script] ?? []) }))
    .filter((w) => w.requests >= WORKER_FLOOR && w.requests >= WORKER_FACTOR * w.quiet)
    .sort((a, b) => b.requests - a.requests);
  const total = used >= TOTAL_ALARM || end >= TOTAL_ALARM;
  return { alarm: total || jumps.length > 0 || missing.length > 0, used, end, total, jumps, missing };
}

const n = (x) => x.toLocaleString("en-US");

// The issue body carries the names an earlier run found, in a comment GitHub does not show. GitHub answers only ten code searches
// a minute and the watch asks for up to 26 names: a run that is refused must not hide the Worker it named an hour before. On 1 January
// 2027 the object alarm named voto at 15:38 and "a private Worker" at 22:38, and the issue then said nothing about who spent the limit.
const NAMES = /<!-- worker names (\{[^\n]*?\}) -->/;
/** The names an earlier run found. Only a name a public repository gave counts: `shown` for a hidden Worker is not its script name. */
export function namesOf(text) {
  try {
    return Object.fromEntries(Object.entries(JSON.parse(NAMES.exec(String(text ?? ""))?.[1] ?? "{}")).filter(([s, v]) => typeof s === "string" && s === v));
  } catch { return {}; }
}
/** The body with the found names kept for the next run. A hidden Worker stays "a private Worker": its script name never goes into the public issue. */
export function withNames(text, shown) {
  const keep = Object.fromEntries(Object.entries(shown ?? {}).filter(([s, v]) => s === v));
  return Object.keys(keep).length ? `${text}\n<!-- worker names ${JSON.stringify(keep)} -->\n` : text;
}

/** Requests an hour per Worker over the last full hours, busiest first: what spends the rest of the day, unlike the totals. */
export function perHourNow(recent, hours) {
  if (!(hours > 0)) return [];
  return Object.entries(recent).map(([s, r]) => [s, Math.round(r / hours)]).filter(([, r]) => r > 0).sort((a, b) => b[1] - a[1]);
}

/** The issue text. `name` turns a script into what may be shown in public. */
export function body(v, top, name, now = new Date(), pace = []) {
  const why = [
    v.total && `- The account is at **${n(v.used)}** of ${n(LIMIT)} requests today and heading for about **${n(v.end)}**.`,
    ...v.jumps.map((w) => `- **${name(w.script)}** has ${n(w.requests)} requests today; a quiet full day is ${n(w.quiet)}.`),
    ...v.missing.map((u) => `- ${u} does not answer 200, so Claude's connector questions run the Worker.`),
  ].filter(Boolean);
  return `${why.join("\n")}

Read at ${now.toISOString().slice(0, 16).replace("T", " ")} UTC. Past ${n(LIMIT)}, every Worker on the account answers error 1027 until midnight UTC.

| Worker | Requests today |
| --- | --- |
${top.map(([s, r]) => `| ${name(s)} | ${n(r)} |`).join("\n")}
${pace.length ? `\nThe busiest Workers now, per hour over the last three full hours (this decides the rest of the day):\n\n| Worker | Requests an hour |\n| --- | --- |\n${pace.map(([s, r]) => `| ${name(s)} | ${n(r)} |`).join("\n")}\n` : ""}
What to do, in this order ([ADR 0019](https://github.com/flisk-sh/gel/blob/main/docs/adr/0019-the-account-stays-under-the-workers-limit.md)):

1. A list above does not answer 200: its last deploy left the files out. Fix the build in that repository.
2. The jump began at a deploy: compare the hour with the repository's Deploy runs, and fix or roll back that change.
3. A crawler walks many addresses of one page: serve the page as a file, or stop printing the links it follows.
4. Only then a firewall rule, on what the crawler does and never on its browser name or address.

This issue updates every hour and closes itself when the numbers are normal again.
`;
}

// The other daily limits: rows that all Durable Objects of the account together read and write in their SQLite storage. Past one of them the
// objects answer errors until midnight UTC. On 2026-12-26 our own ledger read all 5 million; the day before, 2.9 million, and nobody was told.
export const ROWS = { read: 5_000_000, written: 100_000, requests: 100_000 }; // requests: every call to an object and every alarm
export const ROWS_USED = 0.5; // a normal day is under a tenth
export const ROWS_END = 0.8;
export const ROWS_TITLE = "Durable Objects: the account is heading for a daily limit";
const label = (what) => (what === "requests" ? "Requests to objects" : `Rows ${what}`);

/** `today`: [{ script, read, written, requests }]. Which limits are close, and which Workers use them, the largest first. */
export function judgeRows(today, now = new Date()) {
  const gone = (now - Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())) / 86_400_000;
  const close = Object.entries(ROWS).map(([what, limit]) => {
    const by = {};
    for (const r of today) by[r.script] = (by[r.script] ?? 0) + (r[what] ?? 0);
    const used = Object.values(by).reduce((a, b) => a + b, 0);
    // in the first two hours the pace says little
    const end = gone < 1 / 12 ? used : Math.round(used / gone);
    return { what, limit, used, end, top: Object.entries(by).filter(([, x]) => x > 0).sort((a, b) => b[1] - a[1]).slice(0, 5) };
  });
  return { all: close, close: close.filter((c) => c.used >= ROWS_USED * c.limit || c.end >= ROWS_END * c.limit) };
}

export function rowsBody({ close }, name, now = new Date()) {
  return `@odykyi: read at ${now.toISOString().slice(0, 16).replace("T", " ")} UTC. Past a limit, Durable Objects answer errors until midnight UTC.

${close.map((c) => `**${label(c.what)}: ${n(c.used)}** of ${n(c.limit)} today, heading for about ${n(c.end)}.\n\n| Worker | ${label(c.what)} today |\n| --- | --- |\n${c.top.map(([s, r]) => `| ${name(s)} | ${n(r)} |`).join("\n")}`).join("\n\n")}

What to do: many requests to objects come from an alarm that sets itself again at once, or from an object asked on every page view. For rows, divide them by the object's requests. Hundreds of rows for one request mean a question that walks through a whole table: give it an index, and clean up once a day and not on every request. An example, with a test that finds such questions: [ADR 0053](https://github.com/flisk-sh/gel/blob/main/docs/adr/0053-a-ledger-knows-what-every-piece-of-work-waits-for.md).

This issue updates every hour and closes itself when the numbers are normal again.
`;
}
