// When the mcp-server guard of a repo moves from "report" to "block" (scripts/mcp-promote.mjs runs this daily):
// every GEL run on the default branch for the last CLEAN_DAYS days found nothing, the guard passes on today's tree,
// and GEL neither reverted nor got stuck on an MCP fix there. Pure functions only.
import { expandLevels, expandNames } from "./levels.mjs";

export const GUARD = "mcp-server";
export const CLEAN_DAYS = 7;
const DAY = 86_400_000;

/** The level docs/gel.json gives the guard, the way lib/config.mjs resolves it. */
export function effectiveLevel(cfg = {}) {
  const listed = expandLevels(cfg.guards)[GUARD];
  if (listed === "off") return "off";
  if (expandNames(cfg.enforce).includes(GUARD)) return "block";
  if (cfg.mode === "block") return listed ?? "block";
  return "report";
}

/** docs/gel.json with the guard blocking: a level in a "block" repo, an "enforce" entry otherwise (nothing else changes). */
export function promotedConfig(cfg) {
  const out = { ...cfg, guards: { ...cfg.guards, [GUARD]: "block" } };
  if (cfg.mode !== "block") out.enforce = [...new Set([...(cfg.enforce ?? []), GUARD])];
  return out;
}

/** Findings of the guard in one gel-record, or null when that run did not include it. */
export const findingsIn = (record) => record?.results?.find((r) => r.guard === GUARD)?.findings ?? null;

/** records: parsed gel-record objects from the default branch. Clean when the unbroken run of zero findings is CLEAN_DAYS old. */
export function cleanWeek(records, { now = Date.now(), days = CLEAN_DAYS } = {}) {
  let since = null;
  for (const r of [...records].filter((r) => findingsIn(r) !== null).sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts))) since = findingsIn(r) > 0 ? null : since ?? Date.parse(r.ts);
  if (since === null) return { clean: false, why: "no GEL run without findings since the last one with findings" };
  const age = (now - since) / DAY;
  return age >= days ? { clean: true, why: `no finding in any run for ${Math.floor(age)} days` } : { clean: false, why: `clean for ${Math.floor(age)} of ${days} days` };
}

/** True when the committed probe is missing, for another URL, or within two days of going stale. */
export function probeNeedsRefresh(text, cfg, now = Date.now()) {
  if (text == null) return true;
  try {
    const r = JSON.parse(text);
    const limit = Math.max((cfg.mcp_server?.max_age_days ?? 7) - 2, 1);
    return r.url !== cfg.mcp_server?.url || !(now - Date.parse(r.measuredAt) <= limit * DAY);
  } catch { return true; }
}
