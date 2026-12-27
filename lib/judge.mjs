// What gel run does to findings before it shows them, taken from the top of docs/agent-ice.md:
// - Uber uReview: drop a finding that repeats one already reported (same file, line and message).
// - HubSpot Sidekick, DoorDash: fewer, stronger comments. When one guard says the same thing about many files,
//   show it on the first few and one line for the rest, instead of a wall of identical lines.
// - PostHog StampHog: deterministic gates fail closed. A guard that crashes counts as a failure, not a pass.

export function dedupe(findings) {
  const seen = new Set();
  return (findings ?? []).filter((f) => {
    const key = `${f.file ?? ""}\0${f.line ?? ""}\0${f.message ?? ""}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// Keep the first `keep` findings of each message; the rest become one summary line on the first file.
export function collapse(findings, keep = 3) {
  const byMessage = new Map();
  for (const f of findings ?? []) {
    const list = byMessage.get(f.message) ?? [];
    list.push(f);
    byMessage.set(f.message, list);
  }
  const out = [];
  for (const [message, list] of byMessage) {
    out.push(...list.slice(0, keep));
    const rest = list.slice(keep);
    if (rest.length) {
      const files = [...new Set(rest.map((f) => f.file))];
      out.push({ file: rest[0].file, line: rest[0].line, message: `same in ${rest.length} more place(s): ${files.slice(0, 5).join(", ")}${files.length > 5 ? ", ..." : ""} (${message})`, collapsed: rest.length });
    }
  }
  return out;
}

// Run one guard so that a crash is a failed result with the error as its finding.
export async function runClosed(guard, args) {
  try {
    const res = await guard.run(args);
    return { pass: Boolean(res?.pass), findings: dedupe(res?.findings), ...(res?.advisory === true && { advisory: true }), ...(typeof res?.unread === "string" && { unread: res.unread }) };
  } catch (e) {
    return { pass: false, crashed: true, findings: [{ file: "", line: 0, message: `the guard crashed, so it fails closed: ${e?.message ?? e}` }] };
  }
}

// The table of a run: findings first, what blocks before what reports, then one line for the rest (ADR 0082). "Does not apply"
// is never counted as a pass. `all` (gel run --all) gives every guard its row.
export function resultTable(results, { all = false } = {}) {
  const found = results.filter((r) => !r.pass), na = results.filter((r) => r.pass && r.applies === false), passed = results.filter((r) => r.pass && r.applies !== false);
  const rows = [...found.filter((r) => r.level === "block"), ...found.filter((r) => r.level !== "block"), ...(all ? [...passed, ...na] : [])];
  const text = (r) => (!r.pass ? `${r.findings.length} finding(s)` : r.applies === false ? "does not apply" : "pass");
  return [
    ...(rows.length ? ["| Guard | Level | Result |", "| --- | --- | --- |", ...rows.map((r) => `| ${r.guard} | ${r.level} | ${text(r)} |`), ""] : []),
    `${passed.length} passed, ${na.length} do not apply${all ? "" : " (`gel run --all` lists them)"}`,
  ];
}
