// Producer: every Worker repo that has no deploy gets the shared one, so a merge goes live by itself, and a deploy by its
// own safe-deploy step is moved to it (what scripts/deploy-workflow.mjs does on gel/deploy-workflow). The rules are
// lib/deploy-workflow.mjs; this file only reads. A person who closed either PR has answered: it is not opened again.
// docs/batch-branch.md, lib/batch/plan.mjs for the interface.
import { OFF, deploysAlready, migration, skipReason, workflow } from "../deploy-workflow.mjs";
import { parseYaml } from "../yaml-lite.mjs";
import { siteUrl } from "../safe-deploy.mjs";
import { answers } from "./safe-deploy.mjs";

export const TITLE = "ci(gel): deploy by itself after every merge";
export const MIGRATE_TITLE = "ci(gel): deploy through the shared deploy workflow";
export const TITLE_RE = /^ci\(gel\): (deploy by itself after every merge|deploy through the shared deploy workflow)$/;
// These hand out keys or change CI in every repository, and are not sites.
const NEVER = [".github", "gel", "secrets"];
const PATH = ".github/workflows/deploy.yml";
// each new one is a first automatic release
export const MAX_NEW = 5;

const bodyFor = (url) => `This Worker had no deploy workflow, so a merge did not go live until someone ran \`wrangler deploy\`. It now deploys through flisk-sh/.github \`deploy-worker.yml\`: \`bun test\`, the database, deploy, a check of ${url}, and a rollback if the deploy broke it ([ADR-0002](https://github.com/flisk-sh/.github/blob/main/docs/adr/0002-worker-deploys.md)).\n\nflisk-sh/secrets finds this workflow, adds \`CLOUDFLARE_API_TOKEN\` within three hours and starts the deploy. The first run on the default branch is red until then.\n\nTo keep deploying by hand, close this PR or add the file \`.github/no-auto-deploy\`.`;
const migBody = (url, path, notes) => `${path} deploys this Worker by its own steps. flisk-sh/gel's shared-ci guard fails that (ADR-0009). It now calls flisk-sh/.github \`deploy-worker.yml\`, which adds the live check, the rollback and the commit as the Worker version tag.\n\nWhat changes at ${url.replace("https://", "")}:\n${notes.map((n) => `- ${n}`).join("\n")}\n\nTriggers, the \`if\` condition, the live address and the token are the same. Close this PR to keep the old workflow; it is not opened again.`;

/**
 * Did a person close, unmerged, an own gel/deploy-workflow PR, or a gel/batch PR that carried this change? A PR the job
 * itself closed (login) is not an answer. `carries(commits)` says whether a batch PR held the change.
 */
export function refused(api, repo, login, carries) {
  const [owner] = repo.split("/");
  const closed = (branch) => api(`repos/${repo}/pulls?head=${owner}:${branch}&state=closed&per_page=20`).filter((p) => !p.merged_at);
  const byPerson = (p) => api(`repos/${repo}/issues/${p.number}`).closed_by?.login !== login;
  if (closed("gel/deploy-workflow").some(byPerson)) return true;
  return closed("gel/batch").some((p) => byPerson(p) && carries(api(`repos/${repo}/pulls/${p.number}/commits?per_page=100`)));
}
const carriesDeploy = (commits) => commits.some((c) => TITLE_RE.test(c.commit.message.split("\n")[0]));

export default {
  name: "deploy-workflow",
  title: TITLE_RE,
  gelOnly: false,
  // daily, as Ensure deploy workflow was: the batch run between 06:00 and 12:00 UTC
  due: (now) => now.getUTCHours() >= 6 && now.getUTCHours() < 12,
  setup({ api, org }) {
    const writers = (repo) => api(`repos/${repo}/collaborators?affiliation=all&per_page=100`).filter((c) => c.permissions?.push).map((c) => c.login.toLowerCase());
    return { writers, trusted: new Set(writers(`${org}/gel`)), added: 0 };
  },
  async plan({ repo, read, tree, kept, fork, isPrivate, api, login, state, answer = answers }) {
    if (fork) return { skip: "a fork" };
    if (isPrivate) return { skip: "a private repo" };
    if (NEVER.includes(repo.split("/")[1])) return { skip: "hands out keys or changes CI" };
    let wrangler = null;
    for (const name of ["wrangler.toml", "wrangler.jsonc", "wrangler.json"]) if ((wrangler = read(name)) != null) break;
    if (wrangler == null) return { skip: "no Wrangler config" };
    const paths = tree().tree.filter((t) => t.type === "blob").map((t) => t.path);
    const flows = paths.filter((p) => /^\.github\/workflows\/[^/]+\.ya?ml$/.test(p));
    let path = PATH, content, title = TITLE, url, notes = [], migrating = false;
    if (deploysAlready(flows.map((p) => read(p) ?? ""))) {
      let mig = null;
      for (const p of flows) if ((mig = migration(read(p) ?? "", parseYaml))) { path = p; break; }
      if (!mig) return { skip: "already deploys" };
      if (paths.includes(OFF)) return { skip: `opted out by ${OFF}` };
      if (mig.reason) return { skip: mig.reason, notes: [`left to a person: ${path}: ${mig.reason}`] };
      ({ text: content, url, notes } = mig);
      title = MIGRATE_TITLE; migrating = true;
    } else url = siteUrl(wrangler);
    const pkg = paths.includes("package.json") ? JSON.parse(read("package.json")) : null;
    const schema = paths.includes("schema.sql") ? read("schema.sql") : null;
    const outsiders = state.writers(repo).filter((l) => !state.trusted.has(l));
    // a repo that already deploys keeps its tests, packages and database: only who can write here and the address matter
    const why = (migrating ? (outsiders.length ? `${outsiders.length} people who cannot push to flisk-sh/gel can write here` : "") : skipReason({ paths, pkg, outsiders, url, wrangler, schema })) || (await answer(url));
    if (why) return { skip: why, notes: [`left to a person: ${why}`] };
    content ??= workflow(url);
    if (!kept) {
      if (refused(api, repo, login, carriesDeploy)) return { skip: "its pull request was closed" };
      // its own open PR finishes by itself
      if (api(`repos/${repo}/pulls?head=${repo.split("/")[0]}:gel/deploy-workflow&state=open`).length) return { skip: "gel/deploy-workflow is open" };
      if (state.added >= MAX_NEW) return { skip: `${MAX_NEW} new ones per run` };
      state.added++;
    }
    return { files: [{ path, content }], title, label: "deploy-workflow", notes: [`${path} → ${url}`], body: migrating ? migBody(url, path, notes) : bodyFor(url) };
  },
};
