// The merge job run against a stand-in for GitHub, for the tests of its turns (docs/adr/0051) and of a major change (docs/adr/0112).
import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../scripts/merge-green.mjs", import.meta.url));

// A gh that remembers: an update brings a pull request up to main, a merge puts every other one behind it again.
const fakeGh = (file) => `#!${process.execPath}
const fs = require("node:fs"), file = ${JSON.stringify(file)};
const s = JSON.parse(fs.readFileSync(file, "utf8"));
const save = () => fs.writeFileSync(file, JSON.stringify(s));
const a = process.argv.slice(2), out = (v) => console.log(JSON.stringify(v));
const at = new Date(Date.now() - 3600000).toISOString();
const path = a.find((x) => x.startsWith("repos/")) ?? "";
const bySha = () => s.prs.find((p) => path.includes("sha" + p.n));
if (a[0] === "search") out(a.includes("--created") ? s.prs.filter((p) => !p.merged).map((p) => ({ url: p.url, repository: { name: p.repo } })) : []);
else if (a[0] === "pr" && a[1] === "view") {
  const p = s.prs.find((x) => x.url === a[2]);
  if (!p) out({ state: "CLOSED" });
  else out({ url: p.url, state: p.merged ? "MERGED" : "OPEN", createdAt: at, isDraft: false, labels: (p.labels ?? []).map((name) => ({ name })), isCrossRepository: false, headRefName: "claude/x" + p.n, headRefOid: "sha" + p.n, baseRefName: "main", reviewDecision: "", reviews: [], mergeable: "MERGEABLE", commits: [{ committedDate: at, authors: [] }], author: { login: "odykyi" }, title: "t", body: "", files: [] });
} else if (a[0] === "pr" && a[1] === "merge") {
  const p = s.prs.find((x) => x.url === a[2]);
  if (p.behind) { console.error("merged behind main"); process.exit(1); }
  p.merged = true; s.log.push("merge " + p.n); for (const q of s.prs) if (q !== p) q.behind = 1; save();
} else if (path.includes("/update-branch")) {
  const p = s.prs.find((x) => path.includes("/pulls/" + x.n + "/"));
  p.behind = 0; p.updated = true; s.log.push("update " + p.n); save(); out({});
} else if (a[1] === "graphql" && a.join(" ").includes("reviewThreads")) {
  const p = s.prs.find((x) => a.includes("number=" + x.n));
  out(p.unreadable ? { data: { repository: null } } : { data: { repository: { pullRequest: { reviewThreads: { pageInfo: { hasNextPage: false }, nodes: (p.threads ?? []).map((isResolved) => ({ isResolved })) } } } } });
} else if (a[1] === "graphql") out({ data: { search: { pageInfo: { hasNextPage: false }, nodes: [] } } });
else if (path.includes("/activity?")) { const n = decodeURIComponent(path).match(/claude\\/x(\\d+)/)[1]; out([{ activity_type: "branch_creation", after: "sha" + n, actor: { login: "odykyi" } }]); }
else if (path.includes("/compare/")) out({ behind_by: bySha().behind });
else if (path.includes("check-runs") && !path.includes("annotations")) {
  const p = bySha(), running = p.running > 0;
  if (running) { p.running--; save(); }
  out({ total_count: 1, check_runs: [{ id: 1, name: p.check ?? "test", status: running ? "in_progress" : "completed", conclusion: running ? null : p.updated && p.fails ? "failure" : "success", started_at: at }] });
} else if (path.includes("/annotations")) out([{ title: "GEL size", message: s.prs[0].size }]);
else if (path.includes("/labels")) { const p = s.prs[0]; if (p.noLabels) { console.error("403"); process.exit(1); } s.log.push("label " + JSON.parse(fs.readFileSync(0, "utf8")).labels.join()); save(); out([]); }
else if (path.includes("/status")) out({ statuses: [] });
else out({ default_branch: "main", private: false, login: "gel", id: 1 });
`;

/** One run of the merge job on these pull requests: what it printed, and what it did in order. */
export const run = (prs, args) => {
  const dir = mkdtempSync(join(tmpdir(), "merge-gh-"));
  try {
    const gh = join(dir, "gh"), file = join(dir, "state");
    writeFileSync(gh, fakeGh(file));
    writeFileSync(file, JSON.stringify({ prs, log: [] }));
    chmodSync(gh, 0o755);
    const out = execFileSync(process.execPath, [script, "--org", "o", "--apply", "--every", "0", ...args], { encoding: "utf8", timeout: 60_000, env: { ...process.env, GH_BIN: gh, GEL_PAUSE: "", GEL_CONTRIBUTORS_PAUSE: "", GEL_BOT_LOGIN: "" } });
    return { out, log: JSON.parse(readFileSync(file, "utf8")).log };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};
