// The alarm for a repo that cannot take GEL's updates. flisk-cli sat on a three-day-old GEL, 159 commits behind, and the only
// trace was a skip no log printed. One issue per repo in flisk-sh/gel, closed by the first run in which the repo is not held.
import { raise, resolve, stuckRepos, stuckTitle } from "./stuck.mjs";

export const heldBody = (repo, held) => `GEL cannot update \`${repo}\`, so it keeps running an old version, without the newer guards and fixes:

${held.map((h) => `- ${h.name}: ${h.why}`).join("\n")}

Move that workflow to the shared one of flisk-sh/.github (\`deploy-worker.yml\`, \`release-gate.yml\`), or say \`"shared-ci": "report"\` in its \`docs/gel.json\` with the reason (ADR 0009). This issue closes itself when the update gets through.`;

/** visited: [{ repo, held: [{ name, why }] }], every repo the pin was planned for. A repo that was not visited keeps its alarm. */
export function heldAlarms({ gh, home, visited, log }) {
  const open = new Set(stuckRepos(gh, home, "pin"));
  for (const { repo, held } of visited) {
    try {
      if (held.length) log(`held  ${repo} ${raise(gh, home, stuckTitle("pin", repo), heldBody(repo, held))} ${held.map((h) => h.why).join("; ")}`);
      else if (open.has(repo) && resolve(gh, home, stuckTitle("pin", repo), "The repository takes GEL's updates again.")) log(`freed ${repo}: alarm closed`);
    } catch (e) { log(`warn  ${repo} alarm: ${String(e.stderr ?? e.message).split("\n")[0]}`); }
  }
}
