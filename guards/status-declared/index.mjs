// No node imports here: this file also runs in a browser. A repo that opts in with a docs/gel.json says in it what it is and who owns it:
//   { "status": "production|active|experimental|archived", "owner": "@team-or-person" }
// That is the data the portfolio table is built from. A repo marked `active` or `production` whose last commit
// is over `stale_after_days` (default 365) old is flagged: mark it experimental or archive it. The age comes
// from ctx.lastCommitAt (an ISO date) when the runner supplies it; without it the age check is skipped.
// A repo marked `active` or `production` whose README, landing page (an index.html at most four folders deep) or
// landing source (a page, strings, landing, home, console, copy, i18n or content .js/.ts file at most three folders
// deep) still calls the product beta, alpha, preview or early access is flagged too: GEL has no beta phase, so
// either the wording is stale or the status is experimental. Code blocks and names such as `client.beta`,
// `anthropic-beta` or BetaList are not counted, and neither is what is inside a <script> or <style> element.
// In a .js/.ts file only the text inside a string literal that holds a space is read, so code and comments are not.
export const name = "status-declared";
export const STATUSES = ["production", "active", "experimental", "archived"];

// "beta" or "alpha" as a word on its own (not part of an identifier, a header name or a version like 1.0.0-beta),
// and the phrases that mean the same thing.
const WORDING = /(?<![\w.\-/])(?:beta|alpha)(?![\w\-/]|\.\w)|\bearly access\b|\b(?:public|private|open|technical) preview\b|\bstatus:\s*preview\b/i;
const README = /^readme(?:\.(?:md|markdown|mdx|rst|txt))?$/i;
const HTML = /^(?:[\w.-]+\/){0,4}index\.html?$/i;
const SOURCE = /^(?:[\w.-]+\/){0,3}(?:page|pages|strings|landing|home|console|copy|i18n|content)\.(?:[cm]?js|jsx|ts|tsx)$/i;
const SKIP = /(^|\/)(node_modules|dist|build|vendor|test|tests|__tests__|fixtures|e2e)\//;
// A string literal on one line: "…", '…' or `…`, with backslash escapes.
const STRING = /(["'`])((?:\\.|(?!\1)[^\\])*)\1/g;

function kind(file) {
  if (SKIP.test(file)) return null;
  if (README.test(file)) return "readme";
  if (HTML.test(file)) return "html";
  if (SOURCE.test(file)) return "source";
  return null;
}

// A whole <script> or <style> element.
const ELEMENT = /<(script|style)\b[^>]*>[\s\S]*?<\/\1\b[^>]*>/gi;
/** `html` with those elements blank, line breaks kept. For reading only: the result is searched for words, never shown. */
const blankElements = (html) => html.replace(ELEMENT, (m) => m.replace(/[^\n]+/g, " "));

// The text of one line that reads as words to a visitor, or "" when there is none.
function prose(raw, k) {
  if (k === "source") {
    if (/^\s*(\/\/|\/?\*)/.test(raw)) return "";
    return [...raw.matchAll(STRING)].map((m) => m[2]).filter((t) => /\s/.test(t)).join(" | ");
  }
  // an element left open (one that closes on a later line of a README) hides the rest of its line
  const line = blankElements(raw), open = line.search(/<(?:script|style)\b/i);
  return (open < 0 ? line : line.slice(0, open)).replace(/`[^`]*`/g, "");
}

function wording(files, read) {
  const hits = [];
  for (const file of files) {
    const k = kind(file);
    if (!k) continue;
    const text = read(file);
    if (typeof text !== "string") continue;
    let fence = false;
    // in a page the element spans lines; its line breaks stay, so the line numbers hold
    const shown = k === "html" ? blankElements(text) : text;
    shown.split("\n").forEach((raw, i) => {
      if (k !== "source" && /^\s*(```|~~~)/.test(raw)) { fence = !fence; return; }
      if (fence) return;
      const m = prose(raw, k).match(WORDING);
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
