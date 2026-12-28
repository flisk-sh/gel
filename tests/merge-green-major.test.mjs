// A change to sign-in, money or stored data, or one that takes something away, is not merged before the owner said yes (docs/adr/0112).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { asks, isMajor, sizeNote } from "../lib/major.mjs";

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
} else if (a[1] === "graphql") out({ data: { search: { pageInfo: { hasNextPage: false }, nodes: [] } } });
else if (path.includes("/activity?")) { const n = decodeURIComponent(path).match(/claude\\/x(\\d+)/)[1]; out([{ activity_type: "branch_creation", after: "sha" + n, actor: { login: "odykyi" } }]); }
else if (path.includes("/compare/")) out({ behind_by: bySha().behind });
else if (path.includes("check-runs") && !path.includes("annotations")) {
  const p = bySha(), running = p.running > 0;
  if (running) { p.running--; save(); }
  out({ total_count: 1, check_runs: [{ id: 1, name: "gel / GEL guards", status: running ? "in_progress" : "completed", conclusion: running ? null : p.updated && p.fails ? "failure" : "success", started_at: at }] });
} else if (path.includes("/annotations")) out([{ title: "GEL size", message: s.prs[0].size }]);
else if (path.includes("/labels")) { const p = s.prs[0]; if (p.noLabels) { console.error("403"); process.exit(1); } s.log.push("label " + JSON.parse(fs.readFileSync(0, "utf8")).labels.join()); save(); out([]); }
else if (path.includes("/status")) out({ statuses: [] });
else out({ default_branch: "main", private: false, login: "gel", id: 1 });
`;

const pr = (n, over = {}) => ({ n, repo: "chat", url: `https://github.com/o/chat/pull/${n}`, behind: 0, running: 0, ...over });

const run = (prs, args) => {
  const dir = mkdtempSync(join(tmpdir(), "merge-major-"));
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

test("a major change is labelled and waits, a minor one merges", () => {
  const { out, log } = run([pr(1, { size: "major; sign-in: src/auth.js" })], []);
  assert.deepEqual(log, ["label hold,major"], out);
  assert.match(out, /waits for the owner/);
  assert.doesNotMatch(out, /auth\.js/, "the log is public, and a repository may be private");
  assert.deepEqual(run([pr(1, { size: "minor; a new page: majority.html" })], []).log, ["merge 1"]);
});

test("it merges once the owner took hold off", () => {
  assert.deepEqual(run([pr(1, { size: "major", labels: ["major"] })], []).log, ["merge 1"]);
  assert.deepEqual(run([pr(1, { size: "major", labels: ["major", "hold"] })], []).log, []);
});

test("it waits too where it can't be labelled", () => {
  const { out, log } = run([pr(1, { size: "major", noLabels: true })], []);
  assert.deepEqual(log, []);
  assert.match(out, /cannot be labelled/);
});

test("the note is one line, and the merge job reads it back", () => {
  const note = sizeNote({ size: "major", why: ["a page is gone: a\nb%0A::error::x"] });
  assert.equal(note.split("\n").length, 1);
  assert.doesNotMatch(note, /%/);
  assert.ok(isMajor([{ title: "GEL size", message: note.split("::").slice(2).join("::") }]));
  assert.equal(isMajor([{ title: "other", message: "major" }, { title: "GEL size", message: "patch" }]), false);
  assert.equal(sizeNote(null), null);
  assert.equal(asks({ verdict: "merge" }, { pr: {}, own: true }), false, "GEL's own and Dependabot's have their rules");
  assert.equal(asks({ verdict: "wait" }, { pr: {}, own: false }), false);
});
