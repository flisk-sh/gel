// No node imports here: this file also runs in a browser. A repo that opts in with a docs/gel.json says in it what it is and who owns it:
//   { "status": "production|active|experimental|archived", "owner": "@team-or-person" }
// That is the data the portfolio table is built from. A repo marked `active` or `production` whose last commit
// is over `stale_after_days` (default 365) old is flagged: mark it experimental or archive it. The age comes
// from ctx.lastCommitAt (an ISO date) when the runner supplies it; without it the age check is skipped.
// A repo marked `active` or `production` whose README or landing page (an index.html at most two folders deep)
// still calls the product beta, alpha, preview or early access is flagged too: GEL has no beta phase, so either
// the wording is stale or the status is experimental. Code blocks and names such as `client.beta`, `anthropic-beta`
// or BetaList are not counted.
export const name = "status-declared";
export const STATUSES = ["production", "active", "experimental", "archived"];

// "beta" or "alpha" as a word on its own (not part of an identifier, a header name or a version like 1.0.0-beta),
// and the phrases that mean the same thing.
const WORDING = /(?<![\w.\-/])(?:beta|alpha)(?![\w\-/]|\.\w)|\bearly access\b|\b(?:public|private|open|technical) preview\b|\bstatus:\s*preview\b/i;
const PAGE = /^(?:readme(?:\.(?:md|markdown|mdx|rst|txt))?|(?:[\w.-]+\/){0,2}index\.html?)$/i;

function wording(files, read) {
  const hits = [];
  for (const file of files) {
    if (!PAGE.test(file) || /(^|\/)(node_modules|dist|vendor|test|tests|fixtures)\//.test(file)) continue;
    const text = read(file);
    if (typeof text !== "string") continue;
    let fence = false;
    text.split("\n").forEach((raw, i) => {
      if (/^\s*(```|~~~)/.test(raw)) { fence = !fence; return; }
      if (fence) return;
      let line = raw.replace(/`[^`]*`/g, "");
      let prev;
      do {
        prev = line;
        line = line.replace(/<(script|style)\b[^>]*>.*?<\/\1>/gi, "");
      } while (line !== prev);
      const m = line.match(WORDING);
      if (m) hits.push({ file, line: i + 1, word: m[0] });
    });
  }
  return hits;
}

export function run({ cfg, ctx, files = [], read = () => null }) {
  // gel.json is optional: a repo that has none has declared nothing, so there is nothing to check (and nothing to nag about).
  if (cfg?.noConfigFile) return { pass: true, findings: [] };
  const findings = [];
  const at = (message) => findings.push({ file: "gel.json", line: 0, message });
  const status = cfg?.status;
  if (status == null) at(`gel.json has no "status" (one of ${STATUSES.join(", ")})`);
  else if (!STATUSES.includes(status)) at(`gel.json status "${status}" is not one of ${STATUSES.join(", ")}`);
  const owner = cfg?.owner;
  if (typeof owner !== "string" || !/^@?[\w.-]+(\/[\w.-]+)?$/.test(owner.trim())) at(`gel.json has no "owner" (a GitHub user or team, such as @flisk-sh/core)`);
  const last = ctx?.lastCommitAt ? Date.parse(ctx.lastCommitAt) : NaN;
  const now = ctx?.now ? Date.parse(ctx.now) : Date.now();
  const limit = (cfg?.stale_after_days ?? 365) * 86400000;
  if ((status === "active" || status === "production") && !Number.isNaN(last) && now - last > limit)
    at(`status is "${status}" but the last commit was ${Math.floor((now - last) / 86400000)} days ago: mark it experimental or archived`);
  if (status === "active" || status === "production")
    for (const h of wording(files, read).slice(0, 5))
      findings.push({ file: h.file, line: h.line, message: `says "${h.word}" but gel.json status is "${status}": drop the wording, or mark the repo experimental` });
  return { pass: findings.length === 0, findings };
}
