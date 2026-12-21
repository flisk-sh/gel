// Producer: keeps a repo's committed MCP probe fresh two days before it goes stale, so a blocking mcp-server guard never
// turns a repo red only because time passed (the refresh half of scripts/mcp-promote.mjs, gel/refresh-mcp-probe; the
// promotion to "block" stays there). docs/batch-branch.md, lib/batch/plan.mjs for the interface.
import { probe } from "../mcp-probe.mjs";
import { effectiveLevel, probeNeedsRefresh } from "../mcp-promote.mjs";
import { asFile } from "../bench-refresh.mjs";

export const TITLE = "chore(gel): refresh the MCP probe";

export default {
  name: "mcp-probe",
  title: TITLE,
  gelOnly: false,
  // daily, as GEL MCP promote was: the batch run between 06:00 and 12:00 UTC
  due: (now) => now.getUTCHours() >= 6 && now.getUTCHours() < 12,
  async plan({ repo, read, kept, api, probeFn = probe }) {
    const raw = read("docs/gel.json");
    if (raw == null) return { skip: "no docs/gel.json" };
    let cfg;
    try { cfg = JSON.parse(raw); } catch { return { skip: "docs/gel.json does not parse" }; }
    const url = cfg.mcp_server?.url;
    if (!url || effectiveLevel(cfg) === "off") return { skip: "no MCP server to keep fresh" };
    const path = cfg.mcp_server.result ?? "docs/bench/mcp-probe.json";
    if (!probeNeedsRefresh(read(path), cfg)) return { skip: "the probe is fresh" };
    const old = kept?.(path);
    let content = old != null && !probeNeedsRefresh(old, cfg) ? old : null;
    if (content == null) {
      // the nightly fix is at work on this server: its PR carries the probe
      const [owner] = repo.split("/");
      if (api(`repos/${repo}/pulls?head=${owner}:gel/fix-mcp-server&state=open`).length) return { skip: "gel/fix-mcp-server is open" };
      const result = await probeFn({ url });
      if (!result.ok) return { skip: "the live probe fails, not committed", notes: ["the live probe fails (the nightly fix looks at it)"] };
      content = asFile(result);
    }
    return { files: [{ path, content }], label: "mcp-probe", notes: [path], body: `The committed probe of ${url} was missing or close to stale. Every step passes.` };
  },
};
