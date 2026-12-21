// Producer: fresh docs/bench/mcp-probe.json and worker-usage.json twice a week in every repo whose docs/gel.json names an
// MCP server (what scripts/bench-refresh.mjs does on gel/bench-refresh). The guards call those files stale after 7 days.
// Env: GEL_MCP_KEYS, CLOUDFLARE_ANALYTICS_TOKEN, CLOUDFLARE_ACCOUNT_ID. docs/batch-branch.md, lib/batch/plan.mjs.
import { probe } from "../mcp-probe.mjs";
import { measure } from "../worker-usage.mjs";
import { benchTargets, usageFor, asFile } from "../bench-refresh.mjs";

export const TITLE = "chore(gel): refresh MCP probe and Worker usage";

export default {
  name: "bench-refresh",
  title: TITLE,
  gelOnly: false,
  // Monday and Thursday, as Refresh MCP bench files was: the batch run between 06:00 and 12:00 UTC
  due: (now) => [1, 4].includes(now.getUTCDay()) && now.getUTCHours() >= 6 && now.getUTCHours() < 12,
  // one account-wide Worker measurement for all repos, taken only when a repo first needs it
  setup({ log, env = process.env }) {
    let usage;
    const token = env.CLOUDFLARE_ANALYTICS_TOKEN;
    if (!token) log("warn  CLOUDFLARE_ANALYTICS_TOKEN is not set: only the MCP probe file is refreshed");
    return {
      usage: () => (usage ??= token
        ? measure({ account: env.CLOUDFLARE_ACCOUNT_ID, token }).catch((e) => { log(`warn  worker usage not measured: ${e.message}`); return null; })
        : Promise.resolve(null)),
    };
  },
  async plan({ repo, read, kept, state, now = new Date(), probeFn = probe }) {
    const gelJson = read("docs/gel.json");
    if (!gelJson?.includes("mcp_server")) return { skip: "no MCP server" };
    let wrangler = null;
    for (const name of ["wrangler.toml", "wrangler.jsonc", "wrangler.json"]) if ((wrangler = read(name)) != null) break;
    const [t] = benchTargets([{ repo, gelJson, wrangler }]);
    if (!t) return { skip: "no MCP server" };
    // outside its hours this runs only to carry what the branch already holds: no new measurement
    const held = kept && !this.due(now) ? [t.probeFile, t.usageFile].map((path) => ({ path, content: kept(path) })).filter((f) => f.content != null) : [];
    let files = held;
    if (!files.length) {
      files = [{ path: t.probeFile, content: asFile(await probeFn({ url: t.url })) }];
      const usage = t.script ? await state.usage() : null;
      if (usage) files.push({ path: t.usageFile, content: asFile(usageFor(usage, t.script)) });
    }
    return { files, label: "bench-refresh", notes: [files.map((f) => f.path).join(", ")], body: `Fresh \`${files.map((f) => f.path).join("` and `")}\`, measured against ${t.url}. The mcp-server and worker-request-budget guards call these files stale after 7 days.` };
  },
};
