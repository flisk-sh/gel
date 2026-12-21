/**
 * Repos with an open code-scanning alert (SonarCloud, CodeQL) of one of these rules. read() returns "full_name<TAB>rule id"
 * lines. A failed read gives no repos, so the caller's other list still runs, but it is reported: hidden, the lookup did
 * nothing for every fixer while the App lacked "Code scanning alerts: read".
 */
export function alertRepos(ruleIds, read, warn) {
  const rules = new Set(ruleIds ?? []);
  if (!rules.size) return [];
  let rows;
  try { rows = read(); } catch (e) {
    warn(`open code-scanning alerts could not be read, so repos known only by an alert are missed: ${String(e.stderr || e.message).trim().split("\n")[0]}`);
    return [];
  }
  return [...new Set(rows.split("\n").filter(Boolean).map((l) => l.split("\t")).filter(([, id]) => rules.has(id)).map(([r]) => r))];
}
