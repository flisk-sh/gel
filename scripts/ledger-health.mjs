#!/usr/bin/env node
// Is the ledger alive (docs/adr/0053)? It watches this workflow, and this workflow watches it. Keeps one issue open while the ledger does
// not answer, its alarm is late, it heard nothing for two hours, or something waits in its inbox. Dry run unless --apply.
import { execFileSync } from "node:child_process";
import { ghBin } from "../lib/org-pr.mjs";
import { raise, resolve } from "../lib/stuck.mjs";

export const TITLE = "GEL ledger needs a look";
export const SILENT_MS = 2 * 3_600_000;
const URL = "https://gel.flisk.si/ledger";

/** Pure: what is wrong, one line each. health is null when it did not answer. */
export function wrong(health, now) {
  if (!health) return ["The ledger does not answer. Its newest deploy: https://github.com/flisk-sh/gel/actions/workflows/ledger-deploy.yml"];
  if (health.resting) return ["It read its share of storage rows for today and shows nothing until midnight UTC. Find the question that reads too much: docs/adr/0053."];
  const out = [];
  if (!health.ok) out.push("A deadline passed and the ledger did not handle it.");
  if (!health.last_event || now - health.last_event > SILENT_MS) out.push("No event reached it for two hours. The job that sends them: https://github.com/flisk-sh/gel/actions/workflows/ledger.yml");
  for (const i of health.inbox ?? []) out.push(`${String(i.title).replace(/[`@<>\r\n]/g, " ").slice(0, 200)}${/^https:\/\/github\.com\//.test(i.link ?? "") ? ` (${i.link.replace("https://github.com/", "https://redirect.github.com/")})` : ""}`);
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const apply = process.argv.includes("--apply"), home = process.env.GITHUB_REPOSITORY ?? "flisk-sh/gel";
  const gh = (a) => execFileSync(ghBin(), a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 60_000 });
  let health = null;
  // 503 is an answer too: it says that the ledger's own alarm is late
  for (let i = 0; i < 3 && !health; i++) try { health = await (await fetch(`${URL}/health`, { signal: AbortSignal.timeout(15_000) })).json(); } catch { await new Promise((r) => setTimeout(r, 5000)); }
  const lines = wrong(health, Date.now());
  for (const l of lines) console.log(`alarm ${l}`);
  if (!lines.length) console.log("ok    the ledger is alive and its inbox is empty");
  if (apply && lines.length) console.log(raise(gh, home, TITLE, [...lines.map((l) => `- ${l}`), "", `Everything it knows: ${URL}. To stop its repairs: set the repository variable \`GEL_LEDGER_PAUSE\` to \`1\`. This issue closes itself. Why it exists: docs/adr/0053.`].join("\n")));
  else if (apply && resolve(gh, home, TITLE, "The ledger is alive and its inbox is empty.")) console.log("alarm closed");
}
