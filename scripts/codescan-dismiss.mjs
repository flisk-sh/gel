// Dismisses the code-scanning alerts the owner approved as false positives (lib/codescan-dismissals.json), so one that
// comes back under a new number (a moved line, a new analysis) does not reach a person twice. An approval names the rule,
// the file and the code itself: change the code and the alert stays open.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** The approval that covers this alert, or undefined. `lines` is the flagged file split by line. */
export function approvalFor(list, repo, alert, lines) {
  const { path, start_line: start } = alert.most_recent_instance.location;
  const from = lines.slice(start - 1, start + 4).map((l) => l.trim()).join(" ");
  return list.find((a) => a.repo === repo && a.rule === alert.rule.id && a.path === path && (from === a.code || from.startsWith(`${a.code} `)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const list = JSON.parse(readFileSync(new URL("../lib/codescan-dismissals.json", import.meta.url), "utf8"));
  const dry = process.argv.includes("--dry-run") || !process.env.GH_TOKEN;
  const gh = (args) => execFileSync("gh", args, { encoding: "utf8", maxBuffer: 1 << 24 });
  let failed = false;
  for (const repo of new Set(list.map((a) => a.repo))) {
    try {
      const alerts = JSON.parse(gh(["api", `repos/${repo}/code-scanning/alerts?state=open&per_page=100`]));
      for (const alert of alerts) {
        const { commit_sha: sha, location: { path } } = alert.most_recent_instance;
        if (!list.some((a) => a.repo === repo && a.rule === alert.rule.id && a.path === path)) continue;
        const lines = gh(["api", `repos/${repo}/contents/${path}?ref=${sha}`, "-H", "Accept: application/vnd.github.raw+json"]).split("\n");
        const ok = approvalFor(list, repo, alert, lines);
        if (!ok) continue;
        console.log(`${dry ? "would dismiss" : "dismissed"} ${repo}#${alert.number} ${alert.rule.id} ${path}`);
        if (!dry) gh(["api", "-X", "PATCH", `repos/${repo}/code-scanning/alerts/${alert.number}`, "-f", "state=dismissed", "-f", "dismissed_reason=false positive", "-f", `dismissed_comment=${`${ok.why} Approved ${ok.approved}.`.slice(0, 280)}`]);
      }
    } catch (e) {
      console.log(`${repo}: ${String(e.stderr || e.message).split("\n")[0]}`);
      failed = true;
    }
  }
  if (failed) process.exit(1);
}
