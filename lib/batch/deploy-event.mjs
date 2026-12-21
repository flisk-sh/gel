// Producer: every deploy workflow also runs when flisk-sh/secrets stores a new CLOUDFLARE_API_TOKEN (what
// scripts/deploy-event.mjs does on gel/deploy-event). The rewrite is lib/deploy-event.mjs; this file only reads.
// docs/batch-branch.md, lib/batch/plan.mjs for the interface.
import { ensureDeployEvent, skipReason, testsEventInShell, EVENT } from "../deploy-event.mjs";

export const TITLE = "ci(gel): deploy when flisk-sh/secrets stores a new token";

/** Pure: the rewrites for one repo. texts: [[path, text]] of its workflows. */
export function deployEvents(texts) {
  const files = [], shell = [];
  let deploys = 0;
  for (const [path, text] of texts) {
    if (text == null || skipReason(text)) continue;
    deploys++;
    const next = ensureDeployEvent(text);
    if (next == null) continue;
    files.push({ path, content: next });
    if (testsEventInShell(text)) shell.push(path);
  }
  return { files, shell, deploys };
}

const bodyFor = (paths, shell) => `After it stores a new \`CLOUDFLARE_API_TOKEN\`, flisk-sh/secrets sends this repo \`repository_dispatch\` \`${EVENT}\` and waits for the deploy. A red deploy turns the rotation red, so a token with a missing permission shows up within minutes instead of at the next push ([ADR-0028](https://github.com/flisk-sh/secrets/blob/main/docs/adr/0028-a-new-token-starts-its-deploy.md)).\n\nIn ${paths.map((p) => `\`${p}\``).join(", ")}:\n\n- \`repository_dispatch: types: [${EVENT}]\` at the end of \`on:\`.\n- The event deploys the way a manual run does: each \`github.event_name == 'workflow_dispatch'\` condition also accepts it (\`'push'\` where there is no manual run).${shell.length ? `\n- Left as they are: the shell tests of the event name in ${shell.map((p) => `\`${p}\``).join(", ")}. The event takes the path a push takes there, never the one of a manual run.` : ""}`;

export default {
  name: "deploy-event",
  title: TITLE,
  gelOnly: false,
  // daily, as Ensure deploy event was: the batch run between 06:00 and 12:00 UTC
  due: (now) => now.getUTCHours() >= 6 && now.getUTCHours() < 12,
  plan({ read, workflows, fork }) {
    if (fork) return { skip: "a fork" };
    const out = deployEvents(workflows().map((p) => [p, read(p)]));
    if (!out.deploys) return { skip: "no deploy workflow" };
    if (!out.files.length) return { skip: `every deploy workflow already runs on ${EVENT}` };
    return { files: out.files, body: bodyFor(out.files.map((f) => f.path), out.shell), label: "deploy-event", notes: [`${out.files.map((f) => f.path).join(", ")}${out.shell.length ? ` (shell event tests kept in ${out.shell.join(", ")})` : ""}`] };
  },
};
