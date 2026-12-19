// Directory sync: turns what the Claude directory says about a listing (read from claude.ai by a watcher in the
// owner's browser) into GEL work, and answers one question per listing: is everything fixed, so an appeal or a
// resubmit is fair? Pure functions here; scripts/directory-sync.mjs does the GitHub calls.
//
// A listing as the watcher sends it:
//   { name, kind: "plugin" | "connector", repo: "owner/name", pluginDir?: "plugins/x", domain?: "x.flisk.si",
//     checkedSha?: "abc1234", status, findings: [{ title, text, files?: [] }], appeal?: { open: bool, case?: "CASE-..", until?: "..." },
//     resubmitAfter?: ISO, privacyUrl?: "https://..." }

export const LABEL = "directory-finding";
export const issueTitle = (l) => `directory: ${l.name} (${l.repo})`;
const MARK = "<!-- gel:directory-sync -->";
export const VERDICT_MARK = "<!-- gel:directory-verdict -->";

export function issueBody(l, date) {
  const lines = [MARK, `**${l.name}** · ${l.kind} · \`${l.repo}\`${l.pluginDir ? ` · \`${l.pluginDir}\`` : ""}${l.domain ? ` · ${l.domain}` : ""}`, "",
    `Directory status: ${l.status || "unknown"}. Checked commit: ${l.checkedSha || "n/a"}. Read ${date}.`, ""];
  if (l.appeal?.open) lines.push(`Appeal open: ${l.appeal.case || "yes"}.`, "");
  if (l.resubmitAfter) lines.push(`Resubmit after: ${l.resubmitAfter}.`, "");
  lines.push("## Findings, as the directory wrote them", "");
  for (const f of l.findings || []) lines.push(`### ${f.title}`, "", ...(f.files?.length ? [`Files: ${f.files.join(", ")}`, ""] : []), quote(f.text), "");
  lines.push("The GEL bot fixes what it can (Autofix: directory-policy, privacy-page). The watcher appeals or resubmits only when the verdict below says all fixed.");
  return lines.join("\n");
}
const quote = (t) => String(t || "").trim().split("\n").map((s) => `> ${s}`).join("\n");

// What the bot can fix itself, by the directory's own finding titles. Anything else is a product decision the
// appeal has to explain, and never counts as fixed by GEL.
// Judged on the title only: a note's text can name a field such as privacyPolicyUrl without being about privacy.
export function fixerFor(f) {
  const t = String(f.title || "").toLowerCase();
  if (/text changed in a plugin with commands/.test(t)) return "directory-policy";
  if (/privacy/.test(t)) return "privacy-page";
  return null;
}
// Notes the directory itself says need nothing: they never block, and an appeal does not mention them.
export const informational = (f) => /no action needed|let through without being read as code/i.test(`${f.title} ${f.text}`);

// facts: { openBotPrs: n, guardFindings: lines the fixer can still rewrite | null (null: fixer not available), pluginTreeAtChecked, pluginTreeAtHead,
//          hasPrivacyPage: bool, privacyUrlIsHome: bool, needed: [titles the owner declared needed by the product] }
export function verdict(l, facts) {
  const open = [];
  if (facts.openBotPrs > 0) open.push(`${facts.openBotPrs} GEL bot PR(s) still open`);
  if (facts.guardFindings == null) open.push("directory-policy guard not available yet");
  else if (facts.guardFindings > 0) open.push(`the GEL fixer can still rewrite ${facts.guardFindings} line(s) on the default branch`);
  if (l.kind === "plugin" && l.pluginDir) {
    if (!facts.pluginTreeAtChecked || facts.pluginTreeAtChecked !== facts.pluginTreeAtHead) open.push("the directory has not checked the current plugin files yet (it rescans on push)");
  }
  for (const f of (l.findings || []).filter((x) => !informational(x))) {
    const fx = fixerFor(f);
    if (fx === "privacy-page" && !facts.hasPrivacyPage) open.push("no PRIVACY.md on the default branch yet");
  }
  const needsListingEdit = l.kind === "connector" && facts.hasPrivacyPage && facts.privacyUrlIsHome;
  const unexplained = (l.findings || []).filter((f) => !informational(f) && !fixerFor(f) && !(facts.needed || []).includes(f.title)).map((f) => f.title);
  const allFixed = open.length === 0;
  let action = "wait";
  if (allFixed) {
    const refusedConnector = l.kind === "connector" && /not approved|не затверджено/i.test(l.status || "");
    if (refusedConnector && l.resubmitAfter && Date.parse(l.resubmitAfter) > Date.now()) action = "wait";
    else if (refusedConnector) action = "resubmit";
    else if (l.appeal?.open) action = "none-appeal-open";
    else action = "appeal";
  }
  return { listing: l.name, repo: l.repo, allFixed, action, open, needsListingEdit,
    privacyUrl: needsListingEdit ? `https://github.com/${l.repo}/blob/HEAD/PRIVACY.md` : null, explainInAppeal: unexplained };
}

export function verdictComment(v, date) {
  return `${VERDICT_MARK}\n\`\`\`json\n${JSON.stringify({ date, ...v }, null, 2)}\n\`\`\``;
}
export function parseVerdict(body) {
  if (!String(body).includes(VERDICT_MARK)) return null;
  const m = /```json\n([\s\S]*?)\n```/.exec(body);
  try { return m ? JSON.parse(m[1]) : null; } catch { return null; }
}
