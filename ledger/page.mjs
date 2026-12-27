// The status page: what is open, what is in trouble, and what waits for the owner. Work that is not public is a number, never a name.
// gel:no-site-chrome a tool page for the owner, with a policy that lets in no scripts
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const web = (u) => (/^https:\/\//.test(u ?? "") ? u : null);
const when = (t, now) => { const m = Math.round((t - now) / 60_000), a = Math.abs(m), n = a < 120 ? `${a} min` : a < 2880 ? `${Math.round(a / 60)} h` : `${Math.round(a / 1440)} days`; return m === 0 ? "now" : m > 0 ? `in ${n}` : `${n} ago`; };

/** A draft that says what it waits for may be quiet. One that does not say it is on the list after this long. */
export const DRAFT_QUIET = 6 * 60 * 60_000;

/** The rules for agents that this page can check, and where they are written (docs/adr/0079). A test compares them with the policy. */
export const POLICY = "https://github.com/flisk-sh/gel/blob/main/templates/shared/agent-policy/agent-policy.jsonc";
export const CHECKED = ["drafts-say-why", "checks-end-before-merge"];
const rule = (id) => `Rule <a href="${POLICY}">${id}</a>.`;

/** What the owner wants to know of each piece of work: is it moving, does it wait for them, or is nobody on it? */
export function nowState(r, ledger) {
  if (r.state === "owner" || r.kind === "approval") return "waits for the owner";
  if (r.cause || r.state === "lost") return "stalled";
  if (r.kind !== "pull" || !["draft", "blocked"].includes(r.state)) return r.data.held ? "stalled" : "moving";
  // red or not finished: somebody is on it only while its chat shows life
  const chat = ledger.get(`chat:${r.data.chat}`);
  return chat && chat.deadline !== null && !chat.cause && !chat.data.held ? "moving" : "stalled";
}

export function page(ledger, now) {
  const RANK = { stalled: 0, "waits for the owner": 1, moving: 2 };
  // a chat is shown through its pull requests, so it is not counted a second time
  const all = ledger.where("deadline IS NOT NULL ORDER BY cause IS NULL, deadline").filter((r) => r.kind !== "chat" && r.kind !== "session").map((r) => ({ ...r, now: nowState(r, ledger) })).sort((a, b) => RANK[a.now] - RANK[b.now]), shown = all.filter((r) => r.public), hidden = all.length - shown.length;
  const inbox = ledger.inbox(), mine = inbox.filter((i) => i.public), secret = inbox.length - mine.length, health = ledger.health(now);
  const audit = ledger.sql("SELECT a.at, a.record, a.what, r.public FROM (SELECT * FROM audit ORDER BY n DESC LIMIT 200) a JOIN records r ON r.id = a.record ORDER BY a.n DESC").filter((a) => a.public).slice(0, 30);
  const table = (heads, rows, none) => (rows.length ? `<div class="scroll"><table><thead><tr>${heads.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : `<p>${none}</p>`);
  const name = (r) => { const t = esc(r.data.name ?? r.data.title ?? r.id), u = web(r.data.url); return u ? `<a href="${esc(u)}">${t}</a>` : t; };
  const count = (s) => all.filter((r) => r.now === s).length, stuck = count("stalled"), asks = count("waits for the owner");
  // these chats are numbers here and nothing else: the page is public, and they can be about private work
  const s = ledger.sessions(), said = Object.values(s).some(Boolean) ? `<p>Claude chats, by their own word: ${s.working} working, ${s.asked} ${s.asked === 1 ? "waits" : "wait"} for the owner, ${s.limit} stopped by the usage limit, ${s.back} cut off and expected back, ${s.silent} stalled.</p>\n` : "";
  const word = (r) => Math.max(r.data.sign ?? 0, r.data.entered ?? 0), quiet = shown.filter((r) => r.kind === "pull" && r.state === "draft" && !r.data.waits && now - word(r) > DRAFT_QUIET).sort((a, b) => word(a) - word(b));
  const lasted = (ms) => { const m = Math.round(ms / 60_000); return m < 120 ? `${m} min` : m < 2880 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} days`; };
  const late = (m) => (m.late.length ? `${m.late.length}: ` : "0") + m.late.slice(-10).map((x) => { const c = x.checks[0], t = `<a href="https://github.com/${esc(m.repo)}/pull/${Number(x.number)}">#${Number(x.number)}</a> (${esc(c.name)} ${c.how === "red" ? "red" : "running"})`; return c.required ? `<strong>${t}</strong>` : t; }).join(", ") + (m.unread ? `, ${m.unread} not read` : "");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Ledger: ${stuck ? `${stuck} stalled` : "nothing is stalled"}</title>
<style>
body{font:16px/1.5 system-ui,sans-serif;max-width:60rem;margin:0 auto;padding:2rem 1rem;color:#1a1a1a;background:#fff}
h1{font-size:1.6rem;margin:0 0 .25rem}h2{font-size:1.1rem;margin:2rem 0 .5rem}
.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:.4rem .75rem .4rem 0;border-bottom:1px solid #ddd;vertical-align:top}
a{color:#0645ad}
@media(prefers-color-scheme:dark){body{color:#eee;background:#141414}th,td{border-color:#333}a{color:#8ab4f8}}
</style>
</head>
<body>
<main>
<h1>${stuck ? `${stuck} of ${all.length} pieces of work ${stuck === 1 ? "is" : "are"} stalled` : `Nothing is stalled. Open pieces of work: ${all.length}`}</h1>
<p>${count("moving")} are moving, ${asks} ${asks === 1 ? "waits" : "wait"} for the owner, ${stuck} ${stuck === 1 ? "is" : "are"} stalled with nobody on it.</p>
${said}<p>${health.last_event ? `Last event ${when(health.last_event, now)}.` : "No event yet."} ${health.ok ? "" : "The ledger's own alarm is late. "}${health.missed_events} missed events found so far.</p>
<h2>Waits for the owner</h2>
${table(["What", "If nothing happens", "Link works"], mine.map((i) => [web(i.link) ? `<a href="${esc(i.link)}">${esc(i.title)}</a>` : esc(i.title), esc(i.nothing), i.expires ? `until ${when(i.expires, now)}` : ""]), "Nothing.")}
${secret ? `<p>And ${secret} in private work.</p>` : ""}
<h2>Open work</h2>
${table(["What", "Now", "Kind", "State", "Waits for", "Deadline", "Trouble"], shown.map((r) => [name(r), r.now, r.kind, r.state, esc(r.waits_on), when(r.deadline, now), r.cause ? `${esc(r.cause)}, try ${r.attempt}` : ""]), "None.")}
${hidden ? `<p>And ${hidden} in private work.</p>` : ""}
<h2>Drafts that say nothing</h2>
<p>A draft with no push and no comment for ${DRAFT_QUIET / 3_600_000} hours, and no line "Waits for:" in its description. ${rule(CHECKED[0])}</p>
${table(["What", "Last word"], quiet.map((r) => [name(r), when(word(r), now)]), "None.")}
<h2>How merges went in the last seven days</h2>
<p>A pull request did not wait when a check was still running or red at the moment it merged. The repository requires the ones in bold. ${rule(CHECKED[1])}</p>
${table(["Repository", "Merged", "Middle time from opened to merged", "Did not wait for its checks"], ledger.mergeTable(now).map((m) => [esc(m.repo), m.merged, lasted(m.middle), late(m)]), "Nothing merged yet.")}
<p>This page can't check the other rules for agents. It is not told which model a chat uses, or who writes to whom.</p>
<h2>What happened</h2>
${table(["When", "Record", "What"], audit.map((a) => [when(a.at, now), esc(a.record), esc(a.what)]), "Nothing yet.")}
</main>
</body>
</html>`;
}
