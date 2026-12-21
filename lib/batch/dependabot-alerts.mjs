// Producer: the open Dependabot alerts of every non-archived repo, public and private, that a lockfile update or a package.json
// range change can fix (ADR 0013). In a private repo it rides the batch's one CI wave instead of a PR of its own. The rules are
// lib/dependabot-alerts.mjs, the rewrite lib/dependabot-fix.mjs. docs/batch-branch.md, lib/batch/plan.mjs for the interface.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { plan, prText, parseManifest } from "../dependabot-alerts.mjs";
import { cloneManifests, fixRepo } from "../dependabot-fix.mjs";

export const TITLE_RE = /^fix\(deps\): update .* for Dependabot alerts \(GEL\)$/;

export default {
  name: "dependabot-alerts",
  title: TITLE_RE,
  gelOnly: false,
  due: () => true,
  // the org's alerts, read once. A token without "Dependabot alerts: read" throws, which leaves this producer out of the run
  setup({ api, org }) {
    return { alerts: Map.groupBy(api("--paginate", "--slurp", `orgs/${org}/dependabot/alerts?state=open&per_page=100`).flat(), (a) => a.repository?.full_name) };
  },
  // a security fix does not wait behind the pin bumps that fill --max
  urgent: (state) => state.alerts.keys(),
  async plan({ repo, base, read, state, log, clone = cloneManifests, fix = fixRepo }) {
    const alerts = state.alerts.get(repo);
    if (!alerts) return { skip: "no open alerts" };
    const { fixable, blocked } = plan(alerts, (_, path) => parseManifest(path, read(path)));
    const block = (name, path, why) => log(`block ${repo} ${name} ${path}: ${why}`);
    for (const { alert, why } of blocked) block(`#${alert.number} ${alert.security_vulnerability?.package?.name}`, alert.dependency?.manifest_path, why);
    if (!fixable.length) return { skip: "no open alert left that a lockfile or range change can fix" };
    const dir = mkdtempSync(join(tmpdir(), "gel-alerts-"));
    try {
      clone(repo, dir, base);
      const { changed, fixed } = await fix(dir, fixable, block);
      if (!changed.length) return { skip: "no lockfile changed" };
      const { title, body } = prText(fixed);
      return { files: changed, title, label: "dependabot-alerts", body };
    } finally { rmSync(dir, { recursive: true, force: true }); }
  },
};
