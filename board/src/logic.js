// Pure board logic, kept apart from React so the eval can test it.

// Issues saved in the browser win for the ids they hold, but an issue file added since (a new ENG-n.md) must still appear.
export function mergeSaved(saved, base) {
  if (!Array.isArray(saved)) return base;
  const have = new Set(saved.map((s) => s.id));
  const num = (id) => Number(String(id).replace(/\D/g, ""));
  return [...saved, ...base.filter((b) => !have.has(b.id))].sort((a, b) => num(a.id) - num(b.id));
}

// One row per guard for the detail pane. A real run that has no guard results yet has run nothing: show "not run",
// never "pass".
export function guardRowsFor(i, gate, names) {
  if (i.run?.guards?.length) {
    return i.run.guards.map((g) => {
      const isGate = gate.includes(g.guard);
      return { name: g.guard, gate: isGate, st: g.pass ? "pass" : isGate ? "fail" : "warn", note: g.pass ? "pass" : `${g.findings} finding(s)` };
    });
  }
  const live = ["checking", "working"].includes(i.agent);
  if (i.run) return names.map((g) => ({ name: g, st: live ? "run" : "none", note: live ? "running" : "not run" }));
  const failed = i.agent === "fail" ? i.gelFails : null;
  return names.map((g) => {
    const st = i.agent === "pass" ? "pass" : failed === g ? "fail" : live ? "run" : i.agent === "fail" ? "pass" : "none";
    return { name: g, st, note: { pass: "pass", fail: "FAILED", run: "running", none: "not run" }[st] };
  });
}

// What the footer says about the agent, by how the API runs it.
export function agentNote(real, mode) {
  if (!real) return "The agent run is simulated (start the API with bun run dev for a real one). The gate is real: an issue closes only after a green GEL run.";
  const where = mode === "actions" ? "it runs as a GitHub Actions workflow and opens a pull request" : "it works in its own git worktree and never pushes";
  return `Real agent: ${where}. The issue closes only if secret-scan, pinned-actions and workflow-permissions pass on its diff.`;
}
