// Pure helpers for scripts/bench-refresh.mjs: which repos need fresh MCP and Worker measurements, and what to write.
// The mcp-server and worker-request-budget guards read docs/bench/mcp-probe.json and docs/bench/worker-usage.json and call them
// stale after 7 days. Measured by hand once, they go stale a week later, so a scheduled job measures them for every repo.

/** The Worker name in a wrangler.toml, wrangler.json or wrangler.jsonc, or "" when there is none. */
export function workerName(text = "") {
  const toml = /^\s*name\s*=\s*["']([^"']+)["']/m.exec(text);
  if (toml) return toml[1];
  const json = /"name"\s*:\s*"([^"]+)"/.exec(text);
  return json ? json[1] : "";
}

/**
 * The repos to measure, from what each one publishes: { repo, gelJson (text or null), wrangler (text or null) }.
 * A repo counts when docs/gel.json names "mcp_server": {"url"}; an archived one does not.
 * Returns [{ repo, url, probeFile, usageFile, script }]; script is "" when the repo has no wrangler config.
 */
export function benchTargets(entries) {
  const out = [];
  for (const e of entries ?? []) {
    let cfg;
    try { cfg = JSON.parse(e.gelJson ?? "null"); } catch { continue; }
    if (!cfg || cfg.status === "archived") continue;
    const url = cfg.mcp_server?.url;
    if (typeof url !== "string" || !/^https:\/\//.test(url)) continue;
    const file = (v, d) => (typeof v === "string" && v.trim() ? v.trim() : d);
    out.push({
      repo: e.repo,
      url,
      probeFile: file(cfg.mcp_server.result, "docs/bench/mcp-probe.json"),
      usageFile: file(cfg.worker_budget?.result, "docs/bench/worker-usage.json"),
      script: workerName(e.wrangler ?? ""),
    });
  }
  return out;
}

/**
 * One repo's share of an account-wide `gel worker-usage` measurement: only its own Worker, so a repo is judged on its
 * own traffic. A Worker with no requests that day is missing from Cloudflare's answer; it is written as 0, not left out.
 */
export function usageFor(measurement, script) {
  const all = Array.isArray(measurement?.scripts) ? measurement.scripts : [];
  const mine = all.filter((s) => s.script === script);
  return { ...measurement, scripts: mine.length ? mine : [{ script, requests: 0, errors: 0 }] };
}

/** The file text, the way `gel ... --write` writes it. */
export const asFile = (value) => JSON.stringify(value, null, 2) + "\n";
