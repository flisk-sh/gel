// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
// "Every repo deploys and releases its own way." A workflow that deploys or publishes by itself has no shared live check,
// rollback or release gate, and a fix to the shared CI never reaches it. So in flisk-sh repos:
//   deploy:  through flisk-sh/.github's deploy-worker.yml (a job that `uses` it has no steps of its own) or, in a job of
//            its own, the actions/safe-deploy step. A bare `wrangler deploy` or wrangler-action fails.
//   release: the job that publishes `needs` (directly or through other jobs) a job that uses release-gate.yml.
// Only repos of this org can call that CI, so anywhere else (ctx.repo) the guard says nothing.
import { parseYaml } from "../../lib/yaml-lite.mjs";

export const name = "shared-ci";

const ORG = "flisk-sh/";
const HOME = "flisk-sh/.github"; // where the shared CI itself lives
const SAFE_DEPLOY = /^flisk-sh\/\.github\/actions\/safe-deploy@/;
const GATE = /^flisk-sh\/\.github\/\.github\/workflows\/(release-gate|action-release)\.yml@/;

const DEPLOY = /\bwrangler(@[\w.-]+)?\s+((pages|versions)\s+)?deploy\b|\b(npm|bun|pnpm|yarn)\s+run\s+deploy\b/;
const RELEASE = /\b(npm|bun|pnpm|yarn)\s+publish\b|\bgh\s+release\s+create\b|\btwine\s+upload\b|\bvsce\s+publish\b|\bdocker\s+push\b/;
const NOT_A_COMMAND = /(?:^(?:#|echo\b|printf\b)|--dry-run|--help)/;

const runs = (script, pattern) => String(script ?? "").split("\n").some((l) => pattern.test(l.trim()) && !NOT_A_COMMAND.test(l.trim()));

function deploys(step) {
  const uses = String(step.uses ?? "");
  if (SAFE_DEPLOY.test(uses)) return false;
  if (uses.startsWith("cloudflare/wrangler-action@")) return /\bdeploy\b|^$/.test(String(step.with?.command ?? ""));
  return runs(step.run, DEPLOY);
}

function releases(step) {
  const uses = String(step.uses ?? "");
  if (/^(softprops\/action-gh-release|pypa\/gh-action-pypi-publish|goreleaser\/goreleaser-action)@/.test(uses)) return true;
  if (uses.startsWith("docker/build-push-action@")) return String(step.with?.push ?? "false") !== "false";
  return runs(step.run, RELEASE);
}

function gated(jobs, id, seen = new Set()) {
  return [jobs[id]?.needs ?? []].flat().some((n) => {
    if (seen.has(n)) return false;
    seen.add(n);
    return GATE.test(String(jobs[n]?.uses ?? "")) || gated(jobs, n, seen);
  });
}

const DEPLOY_FIX = "deploys on its own. Call flisk-sh/.github/.github/workflows/deploy-worker.yml, or run the command through flisk-sh/.github/actions/safe-deploy, so the site is checked and rolled back";
const RELEASE_FIX = "publishes without the shared gate. Add a job `release-gate` that uses flisk-sh/.github/.github/workflows/release-gate.yml@main and make this job `needs:` it";

function judge(file, text) {
  const line = (pattern) => text.split("\n").findIndex((l) => pattern.test(l) && !NOT_A_COMMAND.test(l.trim())) + 1;
  let jobs;
  try { jobs = parseYaml(text)?.jobs ?? {}; } catch {
    return [{ file, line: 0, message: "shared-ci: GEL cannot read this workflow (anchors, aliases or tags). Write it without them" }];
  }
  const hits = [];
  for (const [id, job] of Object.entries(jobs)) {
    const steps = Array.isArray(job?.steps) ? job.steps.filter(Boolean) : [];
    if (steps.some(deploys)) hits.push({ file, line: line(DEPLOY) || line(/wrangler-action/), message: `shared-ci: job "${id}" ${DEPLOY_FIX}` });
    if (steps.some(releases) && !gated(jobs, id)) hits.push({ file, line: line(RELEASE) || line(/action-gh-release|pypi-publish|goreleaser|build-push-action/), message: `shared-ci: job "${id}" ${RELEASE_FIX}` });
  }
  return hits;
}

export async function run({ files, read, ctx }) {
  const repo = ctx?.repo ?? "";
  if (!repo.startsWith(ORG) || repo === HOME) return { pass: true, findings: [] };
  const findings = [];
  for (const f of files.filter((x) => /^\.github\/workflows\/[^/]+\.ya?ml$/.test(x))) findings.push(...judge(f, (await read(f)) ?? ""));
  return { pass: findings.length === 0, findings };
}
