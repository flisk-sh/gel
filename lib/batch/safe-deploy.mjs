// Producer: every Worker deploy checks its live site and rolls back when it broke it, through flisk-sh/.github's safe-deploy
// action (what scripts/safe-deploy.mjs does on gel/safe-deploy). The rewrites are lib/safe-deploy.mjs and
// lib/safe-deploy-land.mjs; this file only reads. The check that deploys still get through stays in scripts/safe-deploy.mjs.
// docs/batch-branch.md, lib/batch/plan.mjs for the interface.
import { findDeploy, siteUrl, ACTION } from "../safe-deploy.mjs";
import { actionPin, repin } from "../safe-deploy-land.mjs";
import { skipReason } from "../deploy-event.mjs";
import { readinessLines } from "../pr-body.mjs";

export const TITLE = "ci(gel): roll a deploy back by itself when it breaks the site";

/** The Wrangler config next to a deploy, or null. */
export function wranglerConfig(read, directory) {
  for (const name of ["wrangler.toml", "wrangler.jsonc", "wrangler.json"]) {
    const text = read(directory && directory !== "." ? `${directory.replace(/^\.\//, "")}/${name}` : name);
    if (text != null) return text;
  }
  return null;
}

/** "" when the site answers 200 now (a rollback could fire there), else why not. */
export async function answers(url, fetchFn = fetch) {
  try {
    const res = await fetchFn(url, { redirect: "manual", headers: { "user-agent": "flisk-safe-deploy" }, signal: AbortSignal.timeout(20_000) });
    return res.status === 200 && !res.headers.get("cf-mitigated") ? "" : `${url} answers ${res.status}`;
  } catch (e) { return `${url} does not answer (${String(e.message).replace(/[\r\n]+/g, " ")})`; }
}

/** Pure but for `answer`: the rewrites for one repo. texts: [[path, text]] of its workflows. */
export async function safeDeploys(texts, read, pin, answer) {
  const files = [], urls = [], notes = [];
  for (const [path, text] of texts) {
    if (text == null || skipReason(text)) continue;
    const deploy = findDeploy(text);
    if (deploy === null) { const next = repin(text, pin); if (next !== null) { files.push({ path, content: next }); urls.push({ path }); } continue; }
    if (deploy.skip) { notes.push(`left to a person: ${path}: ${deploy.skip}`); continue; }
    const wrangler = wranglerConfig(read, deploy.directory);
    const url = wrangler && siteUrl(wrangler);
    const why = !url ? "its Wrangler config names no custom domain" : await answer(url);
    if (why) { notes.push(`left to a person: ${path}: ${why}`); continue; }
    files.push({ path, content: repin(deploy.apply(url), pin) ?? deploy.apply(url) });
    urls.push({ path, url });
  }
  return { files, urls, notes };
}

const bodyFor = (urls) => `The deploy now goes through [\`${ACTION}\`](https://github.com/flisk-sh/.github/blob/main/docs/adr/0001-release-and-rollback.md): it checks the live site, deploys, checks again and rolls the Worker back when the site worked before and is broken after. Nobody has to notice or run anything.\n\n${urls.map((c) => (c.url ? `- \`${c.path}\` checks ${c.url}` : `- \`${c.path}\`: the action is pinned to its current commit`)).join("\n")}\n\nThe deploy commands are unchanged. Rollback returns the Worker only, not D1, KV or R2 data. To check more than the front page, give the step a \`checks\` input. To opt out, add a \`# safe-deploy: off\` comment to the workflow.\n\n${readinessLines("mechanical CI change by GEL", "GEL opens this only for a deploy it fully understands, and only where each checked address answered 200.")}`;

export default {
  name: "safe-deploy",
  title: TITLE,
  gelOnly: false,
  due: () => true,
  // the newest commit that changed the action or its script: only such a change moves the pins
  setup({ api, org }) {
    const sha = ["actions/safe-deploy", "scripts/safe-deploy.mjs"]
      .map((path) => api(`repos/${org}/.github/commits?path=${path}&per_page=1`)[0])
      .sort((a, b) => a.commit.committer.date.localeCompare(b.commit.committer.date))
      .at(-1).sha;
    return { pin: actionPin(sha, api(`repos/${org}/.github/releases/latest`).tag_name, api(`repos/${org}/.github/commits?per_page=100`)) };
  },
  async plan({ repo, read, workflows, fork, state, answer = answers }) {
    if (fork) return { skip: "a fork" };
    if (repo.endsWith("/.github")) return { skip: "the action's own repo" };
    const out = await safeDeploys(workflows().map((p) => [p, read(p)]), read, state.pin, answer);
    if (!out.files.length) return { skip: "no deploy to change", notes: out.notes };
    return { files: out.files, body: bodyFor(out.urls), label: "safe-deploy", notes: [...out.urls.map((c) => `${c.path} → ${c.url ?? "new pin"}`), ...out.notes] };
  },
};
