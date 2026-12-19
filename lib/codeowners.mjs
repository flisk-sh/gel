// CODEOWNERS that asks one team (default @flisk-sh/reviewers) to review every pull request. Pure text in, text out:
// scripts/codeowners.mjs reads and writes the files. GitHub reads the first of these that exists, so that is the one to edit.
export const CODEOWNERS_PATHS = [".github/CODEOWNERS", "CODEOWNERS", "docs/CODEOWNERS"];
export const DEFAULT_TEAM = "@flisk-sh/reviewers";

const isRule = (line) => line.trim() !== "" && !line.trimStart().startsWith("#");
// owners of a rule line, without the pattern and without a trailing "# comment"
const ownersOf = (line) => line.replace(/\s+#.*$/, "").trim().split(/\s+/).slice(1);
const hasOwner = (line, team) => ownersOf(line).some((o) => o.toLowerCase() === team.toLowerCase());

// The file with `team` added, or null when it already asks the team everywhere.
// - No file: one line, `* team`.
// - Every rule that names owners gets the team too, because in CODEOWNERS the last matching line wins: a later
//   `docs/ @someone` would otherwise drop the team for that folder. A rule with no owners stays as it is: it means
//   "nobody owns this" on purpose.
// - No `*` rule: one goes in before the first rule, so it is the default that later lines refine.
export function ensureTeam(text, team = DEFAULT_TEAM) {
  if (text == null || !text.split("\n").some(isRule)) {
    const head = text && text.trim() ? `${text.replace(/\s*$/, "")}\n` : "";
    return `${head}# Every pull request asks the reviewers team for a review (added by flisk-sh/gel).\n* ${team}\n`;
  }
  const lines = text.split("\n");
  const out = lines.map((line) => {
    if (!isRule(line) || !ownersOf(line).length || hasOwner(line, team)) return line;
    const m = line.match(/^(\s*\S+)(\s+[^#]*?)(\s+#.*)?$/);
    return m ? `${m[1]} ${team}${m[2]}${m[3] ?? ""}` : line;
  });
  if (!lines.some((l) => isRule(l) && l.trim().split(/\s+/)[0] === "*")) {
    const first = out.findIndex(isRule);
    out.splice(first, 0, `# Every pull request asks the reviewers team for a review (added by flisk-sh/gel).`, `* ${team}`, "");
  }
  const next = out.join("\n");
  return next === text ? null : next;
}

// Which path to write: the first one GitHub would read, else .github/CODEOWNERS. `existing` maps path -> text.
export function pickPath(existing) {
  return CODEOWNERS_PATHS.find((p) => existing[p] != null) ?? CODEOWNERS_PATHS[0];
}

// True when GitHub's CODEOWNERS check (GET repos/{r}/codeowners/errors) rejects `team`: the team has no write access to
// the repo, so GitHub would never ask it for a review. Errors about other owners are the repo's own and do not count.
export function teamRejected(errors, team = DEFAULT_TEAM) {
  const t = team.toLowerCase();
  return (errors ?? []).some((e) => /unknown owner/i.test(`${e.kind} ${e.message}`) && String(e.message).toLowerCase().includes(t));
}
