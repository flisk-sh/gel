#!/usr/bin/env node
import { measure as measureFirstScreen } from "../lib/five-second-render.mjs";
import { appendFileSync, readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { execFileSync, execSync } from "node:child_process";
import { resolve, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadConfig, inputsReport, InputError } from "../lib/config.mjs";
import { pickLane, lanePlan } from "../lib/lane.mjs";
import { matchAny } from "../lib/glob.mjs";
import { walk, readText } from "../lib/fs.mjs";
import { NS_BRANCH, ENDOWMENT_BRANCH, northStarArgs, endowmentArgs, branchResult, fetchBranch, newerResult, publish as publishNorthStar } from "../lib/north-star-branch.mjs";
import { sizeNote } from "../lib/major.mjs";
import { HOUSES } from "../lib/houses.mjs";
import { freshFindings, newProblems } from "../lib/fresh.mjs";
import { CARDS, GUARD_NAMES, WHOLE_TREE, cardOf, loadGuard } from "../lib/guards.mjs";
import { appliesTo, kindsOf } from "../lib/kinds.mjs";
import { selftest } from "../lib/selftest.mjs";
import { sizeLines, sizeOf } from "../lib/size.mjs";
import { replay } from "../lib/replay.mjs";
import { budget } from "../lib/budget.mjs";
import { diffChanges, movedOnBase, baseReader, branchSubjects } from "../lib/diff.mjs";
import { readRecords, metrics, metricsMarkdown } from "../lib/metrics.mjs";
import { plan as promotePlan, apply as promoteApply, warnings as promoteWarnings, promoteMarkdown } from "../lib/promote.mjs";
import { factory, factoryMarkdown, fromGh } from "../lib/factory.mjs";
import { EVAL_NAMES, runEval, ratchet, evalSelftest, readJson } from "../lib/evals.mjs";
import { meta, metaMarkdown, metaSelftest } from "../lib/meta.mjs";
import { collectRuns } from "../evals/ci-reliability/collect.mjs";
import { fixPinned, lsRemoteResolver } from "../lib/fix-pinned.mjs";
import { fixSonar, collectHits } from "../lib/fix-sonar.mjs";
import { fixCrawlTrap } from "../lib/fix-crawl-trap.mjs";
import { fixPrivacyPage } from "../lib/fix-privacy-page.mjs";
import { fixThirdPartyHosts } from "../lib/fix-third-party-hosts-run.mjs";
import { fixSharedFiles } from "../lib/shared-files.mjs";
import { fixDirectoryPolicy } from "../lib/fix-directory-policy.mjs";
import { regenerate, syncGenerated } from "../lib/fix-generated.mjs";
import { fixCheckout } from "../lib/fix-checkout.mjs";
import { fixPermissions } from "../lib/fix-permissions.mjs";
import { fixMcp } from "../lib/fix-mcp.mjs";
import { fixCodeScan } from "../lib/fix-codescan.mjs";
import { readShared } from "../lib/glossary.mjs";
import { CONFIG_FIXERS } from "../lib/fix-config.mjs";
import { repairLocks } from "../lib/docker-install.mjs";
import { syncDriftedLocks, keepSynced } from "../lib/lock-sync.mjs";
import { probe as mcpProbe } from "../lib/mcp-probe.mjs";
import { look as lookAtApi } from "../lib/api-live.mjs";
import { FIXER_NAMES, isFixer, outsideOf } from "../lib/fixers.mjs";
import { collectRelease } from "../lib/release-ctx.mjs";
import { collectHistory } from "../lib/history.mjs";
import { run as northStar, ratioOf } from "../house/flisk/north-star/index.mjs";
import { measure as measureInput } from "../lib/input-viewport.mjs";
import { plan, render } from "../lib/distribute.mjs";
import { measure as measureWorkers } from "../lib/worker-usage.mjs";
import { run as productBrief, briefRows } from "../house/flisk/product-brief/index.mjs";
import { judge as judgeClicks, limits as clickLimits } from "../guards/click-map/index.mjs";
import { measure as measureClicks } from "../lib/click-map.mjs";
import { judge as judgeEndowment, limits as endowmentLimits } from "../house/flisk/endowment/index.mjs";
import { measure as measureEndowment, countUnits } from "../lib/endowment.mjs";
import { gradeRepo } from "../lib/grades.mjs";
import { runClosed, collapse, resultTable } from "../lib/judge.mjs";
import { plan as initPlan, apply as initApply } from "../lib/init.mjs";
import { scorecard, scorecardMarkdown } from "../lib/queue.mjs";
import { collectQueue } from "../lib/queue-collect.mjs";
import { verify, perf, mergeCtx } from "../lib/verify.mjs";
import { inventory as llmInventory, findingsFor as llmFindings, readInventory as llmRead, toInventory as llmToInventory, INVENTORY as LLM_INVENTORY } from "../guards/llm-surface/index.mjs";

const args = process.argv.slice(2);
const cmd = args[0];
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };

function changedFiles(root, base) {
  if (!base || /^0+$/.test(base)) return null;
  try {
    return execFileSync("git", ["diff", "--name-only", "--diff-filter=d", `${base}...HEAD`], { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean); // NOSONAR S4036: runs the git or gh the user has on PATH, like any CLI
  } catch { return null; }
}

// every guard over the whole tree: { guard: { count, findings } } (the autofix's before/after score)
let sharedWords = null; // the glossary all repositories share: `gel fix mixed-words` reads it once
async function scanTree(root) {
  const cfg = loadConfig(root);
  const files = walk(root).filter((f) => !matchAny(cfg.ignore, f));
  const out = {};
  for (const name of GUARD_NAMES) {
    if (cfg.guards[name] === "off" && !(cmd === "fix" && args[1] === name && cfg.unchosen.includes(name))) continue;
    const res = await (await loadGuard(name)).run({ root, files, ctx: sharedWords ? { glossary: sharedWords } : {}, cfg, changes: null, readBase: null });
    out[name] = { count: res.findings.length, findings: res.findings };
  }
  return out;
}

// gel fix <guard>: fix what the guard reports, then let the guards score the result
// gel fix sonar-patterns: rewrite `[ ]` to `[[ ]]`, bare `.sort()`, `.replace(/x.*$/gm, "")` and bare bunx/bun/node child processes in up to --max-files files, then lower the frozen baseline
async function fixSonarPatterns(root) {
  const cfg = loadConfig(root);
  const files = walk(root).filter((f) => !matchAny(cfg.ignore, f));
  const limit = Number(opt("max-files", 15));
  const hitFiles = files.map((f) => [f, collectHits(root, [f])]).filter(([, h]) => h.length).sort((a, b) => a[1].length - b[1].length || (a[0] < b[0] ? -1 : 1));
  const picked = hitFiles.slice(0, limit);
  const before = await scanTree(root);
  const hitsBefore = picked.reduce((n, [, h]) => n + h.length, 0);
  const res = fixSonar(root, picked.flatMap(([, h]) => h));
  const hitsAfter = collectHits(root, picked.map(([f]) => f)).length;
  // lower the baseline of the files that got cleaner; it never rises
  const cfgPath = join(root, "docs/gel.json");
  const raw = existsSync(cfgPath) ? JSON.parse(readFileSync(cfgPath, "utf8")) : null;
  // each guard keeps its own baseline: sonar-patterns, js-regex-backtracking and os-command-path
  let lowered = 0;
  const ofGuard = (g) => (f) => collectHits(root, [f]).filter((h) => h.guard === g).length;
  for (const [key, count] of [["sonar_patterns", ofGuard("sonar-patterns")], ["js_regex_backtracking", ofGuard("js-regex-backtracking")], ["os_command_path", ofGuard("os-command-path")]]) {
    const base = raw?.[key]?.baseline;
    if (!base) continue;
    for (const [f] of picked) {
      if (!(f in base)) continue;
      const now = count(f);
      if (now < base[f]) { if (now === 0) delete base[f]; else base[f] = now; lowered++; }
    }
  }
  if (lowered) { writeFileSync(cfgPath, JSON.stringify(raw, null, 2) + "\n"); res.files.push("docs/gel.json"); }
  const after = await scanTree(root);
  const counts = (s) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.count]));
  const worse = Object.keys(after).filter((k) => after[k].count > (before[k]?.count ?? 0));
  const outside = outsideOf("sonar-patterns", res.files);
  const better = hitsAfter < hitsBefore && !worse.length && !outside.length;
  const b = counts(before), a = counts(after);
  b["sonar-patterns"] = hitsBefore; a["sonar-patterns"] = hitsAfter;
  const report = { fixer: "sonar-patterns", better, before: b, after: a, worse, outside, files: res.files, pinned: res.fixed, fixed: res.fixed, lowered, unresolved: res.unresolved };
  if (args.includes("--json")) console.log(JSON.stringify(report));
  else {
    console.log(`sonar-patterns: ${hitsBefore} -> ${hitsAfter} hits in ${picked.length} files, ${res.fixed} fixed, baseline lowered for ${lowered}${better ? "" : " (not better: do not open a PR)"}`);
    for (const u of res.unresolved) console.log(`left ${u.file}:${u.line} ${u.why}`);
  }
  process.exit(better ? 0 : 1);
}

// gel fix mcp-server: probe again when the probe is missing or stale, drop advertised lists nothing answers, and have a model
// git by a fixed path, not by PATH (S4036)
const GIT_BIN = ["/usr/bin/git", "/opt/homebrew/bin/git", "/usr/local/bin/git"].find((p) => existsSync(p)) ?? "/usr/bin/git";
// The guards read tracked files, so a file a fixer just wrote has to be visible to the after-score. A file it deleted is left out:
// `git add -N` would stage the deletion, and the autofix's own `git add` then stops at a path that is in neither place.
function showNew(root, files) {
  const written = files.filter((f) => existsSync(join(root, f)));
  if (written.length) try { execFileSync(GIT_BIN, ["-C", root, "add", "-N", "--", ...written], { stdio: "ignore" }); } catch { /* not a git checkout: the folder is walked */ }
}
// write missing tool titles, short descriptions and annotations (lib/fix-mcp.mjs). The guards score the result.
async function fixMcpServer(root) {
  const cfg = loadConfig(root);
  const files = walk(root).filter((f) => !matchAny(cfg.ignore, f));
  const before = await scanTree(root);
  const res = await fixMcp(root, { cfg, files });
  showNew(root, res.files);
  const after = await scanTree(root);
  const counts = (s) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.count]));
  const worse = Object.keys(after).filter((k) => after[k].count > (before[k]?.count ?? 0));
  const outside = outsideOf("mcp-server", res.files);
  const better = (after["mcp-server"]?.count ?? 0) < (before["mcp-server"]?.count ?? 0) && !worse.length && !outside.length;
  const report = { fixer: "mcp-server", better, before: counts(before), after: counts(after), worse, outside, files: res.files, pinned: res.fixed, fixed: res.fixed, unresolved: res.unresolved };
  if (args.includes("--json")) console.log(JSON.stringify(report));
  else {
    console.log(`mcp-server: ${before["mcp-server"]?.count ?? 0} -> ${after["mcp-server"]?.count ?? 0} findings, ${res.fixed} edits in ${res.files.length} files${better ? "" : " (not better: do not open a PR)"}`);
    if (worse.length) console.log(`worse: ${worse.join(", ")}`);
    for (const u of res.unresolved) console.log(`left ${u.file}:${u.line} ${u.why}`);
  }
  process.exit(better ? 0 : 1);
}

// process.exit() drops what a pipe has not taken yet: the report of a large repo was cut at 64 KB and the loop read nothing
const printJson = (v) => new Promise((done) => process.stdout.write(`${JSON.stringify(v)}\n`, done));

async function fix() {
  const what = args[1];
  if (!isFixer(what)) { console.log(`usage: gel fix ${FIXER_NAMES.join("|")} [--root .] [--repo owner/name] [--max-files 15] [--json]`); process.exit(2); }
  if (what === "sonar-patterns") return fixSonarPatterns(resolve(opt("root", ".")));
  if (what === "mcp-server") return fixMcpServer(resolve(opt("root", ".")));
  const root = resolve(opt("root", "."));
  // the repo's own owner is trusted (its actions may stay on a tag), as in CI, so the fixer needs to know the repo
  if (!process.env.GITHUB_REPOSITORY) {
    const repo = opt("repo") ?? (() => {
      try { return execFileSync("git", ["remote", "get-url", "origin"], { cwd: root, encoding: "utf8" }).trim().match(/github\.com[:/]([^/]+\/[^/.]+?)(?:\.git)?$/)?.[1]; } catch { return undefined; } // NOSONAR S4036: runs the git or gh the user has on PATH, like any CLI
    })();
    if (!repo) { console.log("gel fix: pass --repo owner/name (no GitHub origin found)"); process.exit(2); }
    process.env.GITHUB_REPOSITORY = repo;
  }
  if (what === "directory-policy" && args.includes("--regenerate")) syncGenerated(root);
  if (what === "mixed-words") sharedWords = await readShared(loadConfig(root).glossary, (why) => console.error(`gel fix: glossary: ${why}`));
  const before = await scanTree(root);
  const CODESCAN = ["install-ignore-scripts", "workflow-global-install", "workflow-pipe-to-shell", "frozen-install", "docker-hardening", "html-sanitization", "curl-https-only", "shell-install-scripts", "vite-client-types", ...Object.keys(CONFIG_FIXERS)];
  const installFix = what === "frozen-install" || what === "install-ignore-scripts";
  const synced = installFix ? syncDriftedLocks(root, walk(root)) : [];
  let res = Object.hasOwn(CONFIG_FIXERS, what) ? CONFIG_FIXERS[what](root, before[what]?.findings ?? [], walk(root), { glossary: sharedWords }) : CODESCAN.includes(what) ? fixCodeScan(what, root, before[what]?.findings ?? [], walk(root)) : what === "privacy-page" ? fixPrivacyPage(root, before[what]?.findings ?? []) : what === "third-party-hosts" ? await fixThirdPartyHosts(root, before[what]?.findings ?? []) : what === "shared-files" ? fixSharedFiles(root, before[what]?.findings ?? []) : what === "directory-policy" ? fixDirectoryPolicy(root, before[what]?.findings ?? []) : what === "crawl-trap" ? fixCrawlTrap(root, before[what]?.findings ?? []) : what === "workflow-job-permissions" ? fixPermissions(root, before[what]?.findings ?? []) : what === "workflow-checkout-safety" ? fixCheckout(root, before[what]?.findings ?? []) : fixPinned(root, before[what]?.findings ?? [], lsRemoteResolver());
  if (what === "directory-policy" && args.includes("--regenerate")) res = regenerate(root, res);
  if (what === "docker-hardening" && res.fixed) res.files = [...res.files, ...repairLocks(root, walk(root))];
  if (installFix) res.files = [...res.files, ...keepSynced(root, synced, res.fixed)];
  if (what === "crawl-trap" || what === "directory-policy" || what === "workflow-checkout-safety" || what === "privacy-page" || what === "third-party-hosts" || what === "shared-files" || what === "workflow-job-permissions" || CODESCAN.includes(what)) res.pinned = res.fixed;
  showNew(root, res.files);
  const after = await scanTree(root);
  const counts = (s) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.count]));
  const worse = Object.keys(after).filter((k) => after[k].count > (before[k]?.count ?? 0));
  // the target guard must drop, no guard may rise, and only workflow or action files may change (never policy or cases)
  // crawl-trap may touch only a robots.txt or the source file that serves one
  const outside = outsideOf(what, res.files);
  const better = (after[what]?.count ?? 0) < (before[what]?.count ?? 0) && !worse.length && !outside.length;
  const report = { fixer: what, better, before: counts(before), after: counts(after), worse, outside, files: res.files, pinned: res.pinned, fixed: res.fixed ?? res.pinned, unresolved: res.unresolved };
  if (args.includes("--json")) await printJson(report);
  else {
    console.log(`${what}: ${before[what]?.count ?? 0} -> ${after[what]?.count ?? 0} findings, ${res.pinned} ${what === "crawl-trap" || what === "directory-policy" || what === "privacy-page" ? "closed" : CODESCAN.includes(what) ? "fixed" : what === "workflow-job-permissions" ? "moved" : what === "workflow-checkout-safety" ? "made safe" : "pinned"} in ${res.files.length} files${better ? "" : " (not better: do not open a PR)"}`);
    if (worse.length) console.log(`worse: ${worse.join(", ")}`);
    for (const u of res.unresolved) console.log(`unresolved ${u.file}:${u.line} ${u.why}`);
  }
  process.exit(better ? 0 : 1);
}

async function main() {
  if (cmd === "fix") return fix();
  if (cmd === "selftest") {
    const rows = await selftest();
    if (args.includes("--json")) { console.log(JSON.stringify(rows, null, 1)); process.exit(rows.every((r) => r.ok) ? 0 : 1); }
    for (const r of rows) {
      console.log(`${r.ok ? "ok  " : "FAIL"} ${r.guard.padEnd(20)} cases ${r.cases} (good ${r.good}, bad ${r.bad})  recall ${(r.recall * 100).toFixed(0)}%  precision ${(r.precision * 100).toFixed(0)}%  false blocks ${r.falseBlocks}`);
      for (const w of r.wrong) console.log(`       ${w}`);
    }
    const { lines, problems } = budget(Object.values(CARDS));
    const labels = JSON.parse(readFileSync(new URL("../docs/gel-labels.json", import.meta.url), "utf8"));
    for (const h of Object.values(HOUSES)) problems.push(...newProblems(h.new, labels, WHOLE_TREE, GUARD_NAMES));
    for (const l of lines) console.log(`${problems.length ? "    " : "ok  "} ${l}`);
    for (const p of problems) console.log(`FAIL ${p}`);
    process.exit(rows.every((r) => r.ok) && !problems.length ? 0 : 1);
  }
  if (cmd === "replay") {
    // gel replay [--json]: every check against the fixes on its card, before and after. It reads public repositories, so unlike selftest it needs the network.
    const rows = await replay();
    if (args.includes("--json")) await printJson(rows);
    else for (const r of rows) console.log(`${r.ok ? "ok  " : "FAIL"} ${r.guard.padEnd(22)} ${r.fix}  ${r.ok ? `${r.before} before, ${r.after} after` : r.why}`);
    process.exit(rows.every((r) => r.ok) ? 0 : 1);
  }
  if (cmd === "verify" || cmd === "perf") {
    // gel verify | gel perf [--root .] [--base <sha>] [--ctx ctx.json] [--update-baseline]: run the project's own build, tests
    // (and a revert check) or its named benchmark, and put the result in the ctx file for change-verified / perf-budget
    const root = resolve(opt("root", "."));
    const cfg = loadConfig(root);
    const ctxFile = opt("ctx");
    const log = (m) => console.error(m);
    if (cmd === "verify") {
      if (!cfg.verify) { console.log('gel verify: no "verify" in docs/gel.json (install, build, test), nothing to run'); process.exit(0); }
      const r = verify({ root, cfg, base: opt("base"), log });
      if (ctxFile) mergeCtx(ctxFile, "verify", r);
      console.log(JSON.stringify(r, null, 1));
      process.exit(0);
    }
    if (!cfg.perf_budget?.command) { console.log('gel perf: no "perf_budget.command" in docs/gel.json, nothing to run'); process.exit(0); }
    const r = perf({ root, cfg, log });
    if (args.includes("--update-baseline")) {
      if (r.value === null) { console.log(`gel perf: the benchmark gave no number (exit ${r.exit}): ${r.tail}`); process.exit(1); }
      const file = join(root, cfg.perf_budget.baseline ?? "docs/bench/perf-baseline.json");
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, JSON.stringify({ value: r.value, unit: r.unit, measuredAt: new Date().toISOString(), command: r.command }, null, 2) + "\n");
      console.log(`gel perf: baseline ${r.value}${r.unit ?? ""} written to ${file}`);
      process.exit(0);
    }
    if (ctxFile) mergeCtx(ctxFile, "perf", r);
    console.log(JSON.stringify(r, null, 1));
    process.exit(0);
  }
  if (cmd === "factory") {
    // gel factory (<prs.json> | --repo owner/name [--limit 100]) [--json]: touch points and lead time per merged PR (north star of the factory)
    let prs;
    if (opt("repo")) {
      // gh's GraphQL node limit caps one query, so read 25 PRs at a time, walking back by creation date
      // gh is looked up in fixed system directories, not through PATH (Sonar S4036)
      const GH = ["/opt/homebrew/bin/gh", "/usr/local/bin/gh", "/usr/bin/gh"].find((f) => existsSync(f));
      if (!GH) { console.log("gh not found in /opt/homebrew/bin, /usr/local/bin or /usr/bin: install the GitHub CLI, or pass a prs.json"); process.exit(2); }
      const want = Number(opt("limit", 100)); prs = []; let before = "";
      while (prs.length < want) {
        const q = ["pr", "list", "-R", opt("repo"), "--state", "merged", "--limit", "25", "--json", "number,author,createdAt,mergedAt,mergedBy,autoMergeRequest,headRefName,reviews,comments,commits", ...(before ? ["--search", `created:<${before}`] : [])];
        const page = JSON.parse(execFileSync(GH, q, { encoding: "utf8", maxBuffer: 1 << 26 }));
        prs.push(...page.map(fromGh));
        if (page.length < 25) break;
        before = page.reduce((m, p) => (p.createdAt < m ? p.createdAt : m), page[0].createdAt);
      }
      prs = prs.slice(0, want);
    } else {
      const f = args.slice(1).find((a, i, xs) => !a.startsWith("--") && !(xs[i - 1] ?? "").startsWith("--"));
      if (!f) { console.log("usage: gel factory (<prs.json> | --repo owner/name [--limit 100]) [--json]"); process.exit(2); }
      prs = JSON.parse(readFileSync(f, "utf8"));
    }
    const report = factory(prs);
    console.log(args.includes("--json") ? JSON.stringify(report, null, 1) : factoryMarkdown(report));
    process.exit(0);
  }
  if (cmd === "promote") {
    // gel promote <gel-record.jsonl ...> [--labels f] [--root .] [--write] [--json]: turn gel metrics advice into a change of docs/gel.json
    const root = resolve(opt("root", "."));
    const recs = readRecords(args.slice(1).filter((a, i, xs) => !a.startsWith("--") && !(xs[i - 1] ?? "").startsWith("--")));
    const labels = opt("labels") && existsSync(opt("labels")) ? JSON.parse(readFileSync(opt("labels"), "utf8")) : [];
    const file = join(root, "docs", "gel.json");
    const raw = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
    const changes = promotePlan(metrics(recs, labels, loadConfig(root)), raw);
    const warns = promoteWarnings(raw, changes);
    if (args.includes("--write") && changes.length) { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, JSON.stringify(promoteApply(raw, changes), null, 2) + "\n"); }
    console.log(args.includes("--json") ? JSON.stringify({ changes, warnings: warns, written: args.includes("--write") && changes.length > 0 }, null, 1) : promoteMarkdown(changes, warns));
    process.exit(0);
  }
  if (cmd === "metrics") {
    const recs = readRecords(args.slice(1).filter((a, i, xs) => !a.startsWith("--") && !(xs[i - 1] ?? "").startsWith("--")));
    const labels = opt("labels") && existsSync(opt("labels")) ? JSON.parse(readFileSync(opt("labels"), "utf8")) : [];
    const report = metrics(recs, labels, loadConfig(resolve(opt("root", "."))));
    if (args.includes("--json")) console.log(JSON.stringify(report, null, 1));
    else console.log(metricsMarkdown(report));
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, metricsMarkdown(report) + "\n");
    process.exit(0);
  }
  if (cmd === "eval") {
    const sub = args[1] && !args[1].startsWith("--") ? args[1] : "run";
    const json = args.includes("--json");
    if (sub === "selftest") {
      const rows = await evalSelftest();
      if (json) console.log(JSON.stringify(rows, null, 1));
      else for (const r of rows) { console.log(`${r.ok ? "ok  " : "FAIL"} ${r.eval.padEnd(16)} cases ${r.cases} (planted-low ${r.lows})`); for (const w of r.wrong) console.log(`       ${w}`); }
      process.exit(rows.every((r) => r.ok) ? 0 : 1);
    }
    if (sub === "collect") { console.log(JSON.stringify(collectRuns(opt("repo")))); process.exit(0); }
    const only = opt("only") ? opt("only").split(",") : EVAL_NAMES;
    const ctx = { runs: readJson(opt("runs"), undefined) };
    const root = resolve(opt("root", "."));
    const base = readJson(opt("baseline"), {});
    const rows = ratchet(await Promise.all(only.map((n) => runEval(n, { root, ctx }))), base);
    if (opt("record")) appendFileSync(opt("record"), rows.map((r) => JSON.stringify({ at: new Date().toISOString(), repo: process.env.GITHUB_REPOSITORY ?? root, eval: r.eval, score: r.score, status: r.status })).join("\n") + "\n");
    if (json) console.log(JSON.stringify(rows, null, 1));
    else for (const r of rows) {
      console.log(`${{ ok: "ok  ", below: "LOW ", skip: "skip" }[r.status]} ${r.eval.padEnd(16)} ${r.score === null ? "  - " : r.score.toFixed(2)}  (need ${r.threshold})${r.dropped ? `  DROPPED from ${r.baseline}` : ""}  ${r.detail}`);
      for (const it of r.items.slice(0, 5)) console.log(`       ${JSON.stringify(it)}`);
    }
    // report mode by default: it only fails with --strict
    process.exit(args.includes("--strict") && rows.some((r) => r.status === "below" || r.dropped) ? 1 : 0);
  }
  if (cmd === "meta") {
    if (args[1] === "selftest") {
      const res = metaSelftest(JSON.parse(readFileSync(new URL("../evals/meta/cases.json", import.meta.url), "utf8")));
      console.log(`${res.ok ? "ok  " : "FAIL"} meta  cases ${res.cases}`);
      for (const w of res.wrong) console.log(`       ${w}`);
      process.exit(res.ok ? 0 : 1);
    }
    const recs = readRecords(args.slice(1).filter((a, i, xs) => !a.startsWith("--") && !(xs[i - 1] ?? "").startsWith("--")));
    const evalRecords = opt("evals") && existsSync(opt("evals")) ? readFileSync(opt("evals"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];
    const rows = meta({ records: recs, evalRecords, outcomes: readJson(opt("outcomes"), []) });
    if (args.includes("--json")) console.log(JSON.stringify(rows, null, 1));
    else console.log(metaMarkdown(rows));
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, metaMarkdown(rows) + "\n");
    process.exit(0);
  }
  if (cmd === "release-ctx") {
    // read-only: gel release-ctx --repo o/n --tag v1.2.3 [--sha <sha>] [--phase pre|post] > ctx.json, then gel run --ctx ctx.json
    const repo = opt("repo") ?? process.env.GITHUB_REPOSITORY;
    const tag = opt("tag") ?? (process.env.GITHUB_REF_TYPE === "tag" ? process.env.GITHUB_REF_NAME : undefined);
    if (!repo || !tag) { console.log("usage: gel release-ctx --repo owner/name --tag v1.2.3 [--sha <sha>] [--phase pre|post]"); process.exit(2); }
    console.log(JSON.stringify(collectRelease({ repo, tag, sha: opt("sha"), phase: opt("phase", "post") })));
    process.exit(0);
  }
  if (cmd === "north-star") {
    // gel north-star [--root .] [--measure [--publish]] [--json]: with --measure, run north_star.measure (it prints {"value":..,"baseline":..,"unit":..}),
    // stamp measuredAt and, in Actions, the run link, and write north_star.result; --publish also pushes it to the north-star
    // branch (lib/north-star-branch.mjs). Then judge the newest result against the target ({"skipped": why} instead of a number: a notice, exit 0). Exit 1 when the target is not met,
    // or when the measure itself exited non-zero (its number is still published; its "problem" field is printed).
    const root = resolve(opt("root", "."));
    const cfg = loadConfig(root);
    const ns = cfg.north_star;
    if (!ns?.result) { console.log('docs/gel.json has no north_star.result: see the north-star guard in README.md'); process.exit(2); }
    let measureFailed = null;
    if (args.includes("--measure")) {
      if (!ns.measure) { console.log("north_star.measure is not set: nothing to run"); process.exit(2); }
      // a measure that exits non-zero still printed a real number: keep and publish it, but remember the exit, because the
      // measure may know something the ratio cannot see (the page scrolls sideways, the button is covered)
      let out, measureExit = 0;
      try { out = execSync(ns.measure, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }); }
      catch (err) { out = String(err.stdout ?? ""); measureExit = err.status ?? 1; if (!out.trim()) throw err; }
      let r;
      try { r = JSON.parse(out.trim().split("\n").filter(Boolean).pop()); } catch { r = null; }
      // {"skipped": why} from a measure that exited 0: there is nothing to measure yet (too little traffic). No number is
      // written or published, and no code change could turn the run green, so it is a notice, not a failure.
      if (!measureExit && r && r.value == null && typeof r.skipped === "string") {
        console.log(`::notice::north star: not measured: ${r.skipped.replace(/[\u0000-\u001f\u007f]+/g, " ").slice(0, 300)}`);
        process.exit(0);
      }
      if (typeof r?.value !== "number") { console.error(`north star: the measure printed no {"value": ...} line last${r?.problem ? `: ${r.problem}` : ""}`); process.exit(2); }
      measureFailed = measureExit ? `the measure exited ${measureExit}${r.problem ? `: ${r.problem}` : ""}` : null;
      const e = process.env;
      const run = e.GITHUB_RUN_ID && e.GITHUB_REPOSITORY ? `${e.GITHUB_SERVER_URL ?? "https://github.com"}/${e.GITHUB_REPOSITORY}/actions/runs/${e.GITHUB_RUN_ID}` : undefined;
      const text = JSON.stringify({ ...r, measuredAt: new Date().toISOString(), ...(run ? { run, commit: e.GITHUB_SHA } : {}) }, null, 1) + "\n";
      mkdirSync(dirname(resolve(root, ns.result)), { recursive: true });
      writeFileSync(resolve(root, ns.result), text);
      if (args.includes("--publish")) {
        const p = publishNorthStar(root, ns.result, text);
        console.error(`north star: published ${p.commit.slice(0, 12)} to the ${NS_BRANCH} branch (${p.runs} measurement${p.runs === 1 ? "" : "s"} in history.jsonl)`);
      }
    }
    const nsArgs = northStarArgs(root, cfg, { files: walk(root) }, readText);
    const verdict = northStar({ cfg, files: nsArgs.files, read: nsArgs.read ?? ((f) => readText(root, f)) });
    let r = null; try { r = JSON.parse((nsArgs.read ?? ((f) => readText(root, f)))(ns.result)); } catch {}
    const got = r ? ratioOf(r, ns.target?.better) : null;
    if (args.includes("--json")) console.log(JSON.stringify({ met: verdict.pass, ratio: got, target: ns.target?.ratio, findings: verdict.findings, ...(measureFailed ? { measure: measureFailed } : {}) }));
    else {
      console.log(`north star: ${ns.metric}\n  now ${r?.value ?? "?"}${r?.unit ? " " + r.unit : ""} vs ${ns.baseline} ${r?.baseline ?? "?"}${r?.unit ? " " + r.unit : ""} = ${got ? got.toFixed(2) : "?"}x, target ${ns.target?.ratio}x -> ${verdict.pass ? "MET" : "NOT MET"}`);
      for (const f of verdict.findings) console.log(`  ${f.message}`);
      if (measureFailed) console.log(`  ${measureFailed}: the number is published, the run is not green`);
    }
    process.exit(verdict.pass && !measureFailed ? 0 : 1);
  }
  if (cmd === "brief") {
    // gel brief [--root .] [--json]: the six answers in docs/gel.json "brief" (what, who, why, how, where, when) beside their measured numbers.
    // Exit 1 when the product-brief guard has a finding (an answer or a fresh number is missing). A target that is not met yet is printed, not failed.
    const root = resolve(opt("root", "."));
    const cfg = loadConfig(root);
    if (cfg.brief == null) { console.log('docs/gel.json has no "brief": see the product-brief guard in README.md'); process.exit(2); }
    const a = { cfg, files: walk(root), read: (f) => readText(root, f), ctx: {} };
    const verdict = productBrief(a);
    const { rows } = briefRows(a);
    const metCount = rows.filter((r) => r.met).length;
    if (args.includes("--json")) console.log(JSON.stringify({ pass: verdict.pass, met: metCount, of: rows.length, rows: rows.map(({ declared, measured, ...r }) => r), findings: verdict.findings }));
    else {
      console.log(`brief: ${metCount} of ${rows.length} targets met`);
      for (const r of rows) console.log(`  ${r.question.padEnd(5)} ${r.answer ?? "(no answer)"}\n        ${r.metric ?? "(no metric)"}: ${r.value ?? "?"}${r.unit ? " " + r.unit : ""}, target ${r.better === "lower" ? "at most" : "at least"} ${r.target ?? "?"} -> ${r.met == null ? "NOT MEASURED" : r.met ? "MET" : "NOT MET"}${r.ageDays != null ? ` (${r.ageDays} days old)` : ""}`);
      for (const f of verdict.findings) console.log(`  ${f.message}`);
    }
    process.exit(verdict.pass ? 0 : 1);
  }
  if (cmd === "grade") {
    // gel grade [--root .] [--now 2026-11-22] [--json]: the grade of each product check (click-map, ice-score, product-brief, endowment),
    // bad < passed < good < high < super high, or "no grade" when the repo has nothing for that check. Exit 1 when one is bad.
    const g = gradeRepo(resolve(opt("root", ".")), { now: opt("now") });
    if (args.includes("--json")) console.log(JSON.stringify(g));
    else for (const [check, r] of Object.entries(g)) console.log(`${check.padEnd(14)} ${r.grade ?? "no grade"}${r.why ? ` (${r.why})` : ""}`);
    process.exit(Object.values(g).some((r) => r.grade === "bad") ? 1 : 0);
  }
  if (cmd === "distribute") {
    // gel distribute --dry-run [--root .] [--json]: read docs/capabilities.json and print what each surface (API, MCP, CLI, SDK,
    // action, listing, website) would be generated from it, next to what the repo has by hand. Writes nothing.
    if (!args.includes("--dry-run")) { console.log("usage: gel distribute --dry-run [--root .] [--json]  (only the dry run exists so far)"); process.exit(2); }
    const p = plan(resolve(opt("root", ".")));
    console.log(args.includes("--json") ? JSON.stringify(p, null, 1) : render(p));
    process.exit(p.ok ? 0 : 1);
  }
  if (cmd === "input-viewport") {
    // gel input-viewport (--url https://site | --file index.html) [--size 375x667,320x568] [--cookie 'a=b'] [--write docs/bench/input-viewport.json] [--json]
    // Measures where the first visible input or textarea sits at phone sizes (headless Chrome). Exit 1 when it ends below the first screen.
    const target = opt("url") ? { url: opt("url") } : opt("file") ? { file: opt("file") } : null;
    if (!target) { console.log("usage: gel input-viewport (--url https://site | --file index.html) [--size 375x667,320x568] [--cookie 'a=b'] [--write docs/bench/input-viewport.json] [--json]"); process.exit(2); }
    const entries = [];
    for (const sz of opt("size", "375x667,320x568").split(",")) {
      const [width, height] = sz.split("x").map(Number);
      entries.push(await measureInput({ ...target, width, height, cookie: opt("cookie") }));
    }
    const bad = entries.filter((e) => e.bottom == null || e.bottom > e.height);
    if (opt("write")) writeFileSync(resolve(opt("write")), JSON.stringify({ measuredAt: new Date().toISOString(), entries }, null, 1) + "\n");
    if (args.includes("--json")) console.log(JSON.stringify({ ok: bad.length === 0, entries }));
    else for (const e of entries) console.log(`${e.width}x${e.height}: input ${e.bottom == null ? "NOT FOUND" : `ends at ${Math.round(e.bottom)}px`} -> ${e.bottom != null && e.bottom <= e.height ? "IN VIEW" : "BELOW THE FIRST SCREEN"}`);
    process.exit(bad.length ? 1 : 0);
  }
  if (cmd === "click-map") {
    // gel click-map (--url https://site/api/clicks?page=home&dev=mobile&days=30 | --file answer.json) [--merge] [--write docs/click-map.json] [--root .] [--json]
    // Reads one page's click numbers from the site and keeps what the click-map guard judges. --merge keeps the other pages already in the file.
    // A click map that answers only its owner (Flisk Analytics) gets the key from GEL_CLICKS_TOKEN, sent as a Bearer header.
    if (!opt("url") && !opt("file")) { console.log("usage: gel click-map (--url https://site/api/clicks?page=home&dev=mobile&days=30 | --file answer.json) [--merge] [--write docs/click-map.json] [--root .] [--json]"); process.exit(2); }
    let e;
    try { e = await measureClicks({ url: opt("url"), file: opt("file"), token: process.env.GEL_CLICKS_TOKEN }); } catch (err) { console.error(`click-map: ${err.message}`); process.exit(1); }
    const out = opt("write");
    let entries = [e];
    if (out && args.includes("--merge") && existsSync(out)) { try { entries = [...JSON.parse(readFileSync(out, "utf8")).entries.filter((x) => x.page !== e.page || x.dev !== e.dev), e]; } catch {} }
    const doc = { measuredAt: new Date().toISOString(), entries };
    if (out) writeFileSync(resolve(out), JSON.stringify(doc, null, 1) + "\n");
    const lim = clickLimits(loadConfig(resolve(opt("root", "."))));
    const v = judgeClicks(e, lim);
    if (args.includes("--json")) console.log(JSON.stringify({ ok: v.problems.length === 0, judged: v.judged, deadShare: v.deadShare, mainShare: v.mainShare, problems: v.problems, entry: e }));
    else {
      const top = e.targets[0];
      console.log(`click-map: ${v.label}: ${e.clicks} clicks${e.days ? ` in ${e.days} days` : ""}, ${e.dead} hit nothing (${Math.round((v.deadShare ?? 0) * 100)}%)${top ? `, most pressed: "${top.target}" (${top.n}${top.kind === "dead" ? ", does nothing" : ""})` : ""}${v.judged ? "" : ` -> too few clicks to judge (under ${lim.minClicks})`}${out ? ` -> ${out}` : ""}`);
      for (const p of v.problems) console.log(`  ${p}`);
    }
    process.exit(v.problems.length ? 1 : 0);
  }
  if (cmd === "endowment") {
    // gel endowment [--url https://site/] [--type text] [--write docs/endowment.json] [--publish] [--root .] [--json]
    // Does a visitor get something of their own, and keep it (lib/endowment.mjs)? docs/gel.json "endowment" says how to
    // find out: "url" is visited logged out, "count" counts what visitors made. --url visits that page and counts nothing.
    // --publish also pushes the result to the endowment branch, where the guard reads it: the scheduled workflow runs that.
    const root = resolve(opt("root", "."));
    const cfg = loadConfig(root);
    const lim = endowmentLimits(cfg);
    const publish = args.includes("--publish");
    const url = opt("url") ?? cfg.endowment?.url;
    const source = opt("url") ? undefined : cfg.endowment?.count;
    if (!url && !source) { console.log("usage: gel endowment [--url https://site/] [--type text] [--write docs/endowment.json] [--publish] [--root .] [--json]\nwithout --url, docs/gel.json needs \"endowment.url\" or \"endowment.count\""); process.exit(2); }
    if (publish && cfg.endowment == null) { console.log('docs/gel.json has no "endowment": see docs/endowment/README.md'); process.exit(2); }
    const entries = [];
    try {
      if (url) entries.push(await measureEndowment({ url, type: opt("type") ?? cfg.endowment?.type }));
      if (source) entries.push(await countUnits({ unit: cfg.endowment.unit, source, root, token: process.env.GEL_ENDOWMENT_TOKEN }));
    } catch (err) { console.error(`endowment: ${String(err.message).replace(/[\r\n]+/g, " ")}`); process.exit(1); }
    const text = JSON.stringify({ measuredAt: new Date().toISOString(), entries }, null, 1) + "\n";
    // a relative --write is a path in the repo (--root), not in the folder gel was started from
    const out = opt("write") != null ? resolve(root, opt("write")) : publish ? resolve(root, lim.resultFile) : undefined;
    if (out) { mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, text); }
    const said = entries.map((e) => "made" in e ? `${e.made} ${e.unit}${e.kept == null ? "" : `, ${e.kept} kept`}` : e.kept ? `"${e.typed}" is still there on the return visit (${e.kept})` : "nothing kept");
    if (publish) {
      const env = process.env;
      const run = env.GITHUB_RUN_ID && env.GITHUB_REPOSITORY ? `\n\n${env.GITHUB_SERVER_URL ?? "https://github.com"}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}` : "";
      const p = publishNorthStar(root, lim.resultFile, text, { branch: ENDOWMENT_BRANCH, message: `endowment: ${said.join("; ").replace(/[\r\n]+/g, " ")}${run}` });
      console.error(`endowment: published ${p.commit.slice(0, 12)} to the ${ENDOWMENT_BRANCH} branch`);
    }
    const problems = entries.map(judgeEndowment);
    const ok = problems.every((p) => !p);
    if (args.includes("--json")) console.log(JSON.stringify({ ok, entries, problems: problems.filter(Boolean) }));
    else entries.forEach((e, i) => console.log(`endowment: ${problems[i] ?? ("made" in e ? said[i] : `${e.page}: ${said[i]}`)}`));
    // a published finding is the guard's to report: a red run here would turn the default branch red every week
    if (publish) for (const p of problems.filter(Boolean)) console.error(`::warning::endowment: ${p.replace(/[\r\n]+/g, " ")}`);
    process.exit(ok || publish ? 0 : 1);
  }

  // gel api <address>: the live description of an API, for projects that make openapi.json in code. The values come from docs/gel.json and the house of --root.
  if (cmd === "api") {
    if (!args[1] || args[1].startsWith("--")) { console.log("usage: gel api <https://host or the address of openapi.json> [--new] [--root .] [--json]   (--new: judge it as a new API)"); process.exit(2); }
    const { url, findings } = await lookAtApi(args[1], { cfg: loadConfig(resolve(opt("root", "."))), fresh: args.includes("--new") });
    if (args.includes("--json")) console.log(JSON.stringify({ url, findings }, null, 2));
    else console.log([`${url}: ${findings.length || "no"} finding${findings.length === 1 ? "" : "s"}`, ...findings.map((f) => `- ${f.check}: ${f.message}`)].join("\n"));
    process.exit(findings.length ? 1 : 0);
  }

  if (cmd === "mcp-probe") {
    // gel mcp-probe --url https://host/mcp [--user-agent "..."] [--write docs/bench/mcp-probe.json] [--json]
    // Connect as a directory scanner does (server/discover, initialize, tools/list, every advertised list, GET). Exit 1 when a required step fails.
    if (!opt("url")) { console.log("usage: gel mcp-probe --url https://host/mcp [--user-agent ua] [--write docs/bench/mcp-probe.json] [--json]"); process.exit(2); }
    let result;
    try { result = await mcpProbe({ url: opt("url"), ...(opt("user-agent") ? { userAgent: opt("user-agent") } : {}) }); } catch (e) { console.error(`gel mcp-probe: ${e.message}`); process.exit(2); }
    if (opt("write")) { mkdirSync(dirname(resolve(opt("write"))), { recursive: true }); writeFileSync(resolve(opt("write")), JSON.stringify(result, null, 1) + "\n"); }
    if (args.includes("--json")) console.log(JSON.stringify(result));
    else {
      console.log(`${result.url}: ${result.ok ? "ok" : "FAILING"} (2026-07-28 ${result.protocol.modern ? "yes" : "no"}, legacy ${result.protocol.legacy ? "yes" : "no"}), ${result.tools.length} tools`);
      for (const s of result.steps) console.log(`  ${s.ok ? "ok  " : s.required === false ? "skip" : "FAIL"} ${s.step.padEnd(24)} HTTP ${s.status || "-"} ${s.ms} ms${s.error ? `  ${s.error}` : ""}`);
    }
    process.exit(result.ok ? 0 : 1);
  }
  if (cmd === "worker-usage") {
    // gel worker-usage --account <id> [--day 1] [--limit 100000] [--tool-calls citable=100,flisk-tools=40] [--write docs/bench/worker-usage.json] [--json]
    // Requests per Worker script for one UTC day (default yesterday) from Cloudflare analytics. Exit 1 when one script or the account crosses the free-plan budget.
    if (!opt("account")) { console.log("usage: gel worker-usage --account <id> [--day 1] [--limit 100000] [--tool-calls script=n,..] [--write docs/bench/worker-usage.json] [--json] (CLOUDFLARE_API_TOKEN)"); process.exit(2); }
    const toolCalls = Object.fromEntries((opt("tool-calls", "") || "").split(",").filter(Boolean).map((p) => { const [k, v] = p.split("="); return [k, Number(v)]; }));
    let result;
    try { result = await measureWorkers({ account: opt("account"), dayOffset: Number(opt("day", "1")), dailyLimit: Number(opt("limit", "100000")), toolCalls }); } catch (e) { console.error(`gel worker-usage: ${e.message}`); process.exit(2); }
    if (opt("write")) writeFileSync(resolve(opt("write")), JSON.stringify(result, null, 1) + "\n");
    const total = result.scripts.reduce((a, s) => a + s.requests, 0);
    if (args.includes("--json")) console.log(JSON.stringify({ ...result, total }));
    else { console.log(`${result.day}: ${total} of ${result.dailyLimit} requests`); for (const s of result.scripts.slice(0, 10)) console.log(`  ${String(s.requests).padStart(7)}  ${s.script}${s.toolCalls != null ? `  (${s.toolCalls} tool calls)` : ""}`); }
    process.exit(result.scripts.some((s) => s.requests / result.dailyLimit > 0.25) || total / result.dailyLimit > 0.6 ? 1 : 0);
  }
  if (cmd === "five-second") {
    // gel five-second (--url https://site | --file index.html) [--size 375x812] [--merge] [--write docs/bench/five-second.json] [--json]
    const target = opt("url") ?? opt("file");
    if (!target) { console.log("usage: gel five-second (--url https://site | --file index.html) [--size 375x812] [--merge] [--write docs/bench/five-second.json] [--json]"); process.exit(2); }
    const e = await measureFirstScreen({ url: opt("url"), file: opt("file"), size: opt("size", "375x812") });
    const out = opt("write");
    let entries = [e];
    if (out && args.includes("--merge") && existsSync(out)) { try { entries = [...JSON.parse(readFileSync(out, "utf8")).entries.filter((x) => x.page !== e.page), e]; } catch {} }
    const doc = { measuredAt: new Date().toISOString(), entries };
    if (out) writeFileSync(out, JSON.stringify(doc, null, 2) + "\n");
    if (args.includes("--json") || !out) console.log(JSON.stringify(doc, null, 2));
    else console.log(`five-second: ${e.html ? "first screen kept" : "NO visible <h1> drawn"}${e.covered ? `, the headline is covered by ${e.covered}` : ""} for ${e.page} -> ${out}`);
    process.exit(e.html && !e.covered ? 0 : 1);
  }
  if (cmd === "init") {
    // gel init [--root .] [--mode block|report] [--strict] [--force] [--dry-run]: add GEL to a repo (caller workflow +
    // docs/gel.json; "block" in a house repository, "report" in any other) and scan it at once. Exits 1 when a blocking guard already finds something.
    const root = resolve(opt("root", "."));
    const files = initPlan(root, { mode: opt("mode", undefined), strict: args.includes("--strict") });
    const done = args.includes("--dry-run") ? files.map((f) => ({ path: f.path, action: f.exists && !args.includes("--force") ? "would keep" : "would write" })) : initApply(root, files, { force: args.includes("--force") });
    for (const d of done) console.log(`${d.action.padEnd(10)} ${d.path}`);
    if (args.includes("--dry-run")) process.exit(0);
    const scan = await scanTree(root);
    const cfg = loadConfig(root);
    let blocking = 0;
    for (const [g, r] of Object.entries(scan)) {
      if (!r.count) continue;
      const level = cfg.guards[g];
      if (level === "block") blocking += r.count;
      console.log(`${level === "block" ? "BLOCK" : "report"}  ${g}: ${r.count}`);
      for (const f of r.findings.slice(0, 10)) console.log(`   ${f.file}${f.line ? `:${f.line}` : ""} ${f.message}`);
    }
    const found = Object.values(scan).some((r) => r.count);
    if (blocking) console.log(`\ngel init: ${blocking} blocking finding(s). CI will fail until they are fixed.`);
    else if (cfg.mode === "report") console.log(`\ngel init: ${found ? "findings above are only reported" : "clean"}. Nothing blocks. To turn blocking on, set "mode": "block" in docs/gel.json.`);
    else console.log("\ngel init: clean. Every guard passes.");
    process.exit(blocking ? 1 : 0);
  }
  if (cmd === "queue-ready") {
    // gel queue-ready [--root .] [--repo o/n | --snapshot queue.json] [--json]: one preflight score before a merge queue (or a
    // "GEL required" ruleset) is switched on. Offline unless --repo reads the ruleset; below 100 it exits 1.
    const root = resolve(opt("root", "."));
    const cfg = loadConfig(root);
    const files = walk(root).filter((f) => !matchAny(cfg.ignore, f));
    const queue = opt("snapshot") ? JSON.parse(readFileSync(opt("snapshot"), "utf8")) : opt("repo") ? collectQueue(opt("repo")) : undefined;
    const card = scorecard({ files, read: (f) => readText(root, f), cfg, queue });
    console.log(args.includes("--json") ? JSON.stringify(card, null, 1) : scorecardMarkdown(card));
    process.exit(card.score === 100 ? 0 : 1);
  }
  if (cmd === "llm-surface") {
    // gel llm-surface [--root .] [--write] [--json]: every prompt, outside-text input, model call and answer sink in the repo
    // (the llm-surface guard's inventory). --write saves docs/llm-surface.json, keeping the "accepted" reasons a person added.
    const root = resolve(opt("root", "."));
    const cfg = loadConfig(root);
    const files = walk(root).filter((f) => !matchAny(cfg.ignore, f));
    const read = (f) => readText(root, f);
    const entries = llmInventory({ files, read, cfg });
    const path = cfg.llm_surface?.inventory ?? LLM_INVENTORY;
    const old = llmRead(read, path);
    if (args.includes("--write")) {
      mkdirSync(dirname(resolve(root, path)), { recursive: true });
      writeFileSync(resolve(root, path), JSON.stringify(llmToInventory(entries, old), null, 1) + "\n");
      console.error(`llm-surface: wrote ${entries.length} entries to ${path}`);
    }
    const accepted = new Map((old?.entries ?? []).filter((e) => e.accepted).map((e) => [e.id, e.accepted]));
    const findings = llmFindings(entries, accepted);
    if (args.includes("--json")) console.log(JSON.stringify({ entries, findings }, null, 1));
    else {
      const count = (k) => entries.filter((e) => e.kind === k).length;
      console.log(`llm-surface: ${count("prompt")} prompts, ${count("input")} inputs, ${count("call")} model calls, ${count("sink")} answer sinks; ${findings.length} findings`);
      for (const e of entries) console.log(`  ${e.kind.padEnd(6)} ${e.file}:${e.line} ${e.name}${e.kind === "prompt" ? ` safety=${e.safety} refusal=${e.refusal}` : e.kind === "input" ? ` [${e.source}] cap=${e.cap} fence=${e.fence} label=${e.label}` : e.kind === "sink" ? ` confirm=${e.confirm} scrub=${e.scrub}` : ""}`);
      for (const f of findings) console.log(`${f.file}:${f.line} ${f.rule} ${f.message}`);
    }
    process.exit(0);
  }
  if (cmd === "lane") {
    const root = resolve(opt("root", "."));
    const cfg = loadConfig(root);
    const plan = lanePlan(changedFiles(root, opt("base")), { laneC: cfg.laneC ?? undefined, laneA: cfg.laneA ?? undefined, minLane: opt("min") ?? cfg.minLane });
    if (args.includes("--json")) console.log(JSON.stringify(plan));
    else console.log(`lane ${plan.lane}: ${plan.reason}\nruns: ${plan.scripts.join(" ")}${plan.pythonTests ? " pytest" : ""}${plan.codeql ? " codeql" : ""}`);
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, [`lane=${plan.lane}`, `lane_reason=${plan.reason}`, `scripts=${plan.scripts.join(" ")}`, `python_tests=${plan.pythonTests}`, `codeql=${plan.codeql}`].join("\n") + "\n");
    process.exit(0);
  }
  if (cmd !== "run") {
    const all = "usage: gel init [--root .] [--mode block|report] [--strict] [--force] [--dry-run] | gel queue-ready [--root .] [--repo o/n | --snapshot queue.json] [--json] | gel five-second (--url u | --file f) [--write f] | gel click-map (--url u | --file f) [--merge] [--write f] | gel endowment (--measure | --url u | --file f) [--owned-aged N --kept N] [--merge] [--write f] [--publish] | gel input-viewport (--url u | --file f) [--size WxH,..] [--write f] | gel worker-usage --account id [--day 1] [--tool-calls s=n,..] [--write f] | gel mcp-probe --url https://host/mcp [--write f] | gel north-star [--root .] [--measure] [--json] | gel brief [--root .] [--json] | gel llm-surface [--root .] [--write] [--json] | gel lane [--root .] [--base <sha>] [--min A|B|C] [--json] | gel verify [--root .] [--base <sha>] [--ctx ctx.json] | gel perf [--root .] [--ctx ctx.json] [--update-baseline] | gel run [--root .] [--base <sha>] [--ctx ctx.json] [--record gel-record.jsonl] [--all] | gel selftest [--json] | gel replay [--json] | gel factory (<prs.json> | --repo o/n [--limit 100]) [--json] | gel promote <gel-record.jsonl ...> [--labels f] [--root .] [--write] [--json] | gel metrics <gel-record.jsonl ...> [--labels gel-labels.json] [--json] | gel eval [selftest|collect --repo o/n] [--only a,b] [--runs runs.json] [--baseline b.json] [--record f] [--strict] [--json] | gel meta <gel-record.jsonl ...> [--evals f] [--outcomes f] | gel meta selftest | gel fix install-ignore-scripts|frozen-install|docker-hardening|html-sanitization|vite-client-types|pinned-actions|sonar-patterns|crawl-trap|mcp-server [--root .] [--repo owner/name] [--max-files 15] [--json] | gel release-ctx --repo owner/name --tag v1.2.3 [--sha s] [--phase pre|post]";
    const short = "GEL checks a repository for what AI agents and tired people ship by mistake.\n\n  gel run  [--root .]   check a folder; changes nothing\n  gel init [--root .]   add GEL to a repository, in report mode\n  gel help --all        every command\n\nGuide: https://github.com/flisk-sh/gel";
    console.log(args.includes("--all") ? all : short);
    process.exit(["help", "--help", "-h"].includes(cmd) ? 0 : 2);
  }

  const root = resolve(opt("root", "."));
  const cfg = loadConfig(root, process.env, { base: opt("base") });
  const all = walk(root);
  const changed = changedFiles(root, opt("base"));
  const scope = (changed ?? all).filter((f) => existsSync(resolve(root, f)) && !matchAny(cfg.ignore, f));
  const { lane, reason } = pickLane(changed ?? all, { laneC: cfg.laneC ?? undefined, laneA: cfg.laneA ?? undefined });
  const ctx = opt("ctx") && existsSync(opt("ctx")) ? JSON.parse(readFileSync(opt("ctx"), "utf8")) : {};
  // shared-ci judges the org's own repos only, so it needs to know which repo this is
  if (ctx.repo === undefined && process.env.GITHUB_REPOSITORY) ctx.repo = process.env.GITHUB_REPOSITORY;
  // before-and-after guards (migrations, API specs) see what this branch changed; a scan of the whole tree has no "before"
  const changes = changed ? diffChanges(root, opt("base"))?.filter((c) => !matchAny(cfg.ignore, c.from ?? c.file)) ?? null : null;
  const readBase = changes ? baseReader(root, opt("base")) : null;
  // stale-base: what the base branch changed since this branch forked (pull requests only; a push scan has no base)
  if (changed && ctx.baseMoved === undefined) { const moved = movedOnBase(root, opt("base")); if (moved) ctx.baseMoved = moved; }

  // risk-history reads what git remembers about the files this pull request changes (pull requests only)
  if (changes && (cfg.guards["risk-history"] !== "off" || cfg.guards["repeat-fix"] !== "off") && ctx.history === undefined) ctx.history = collectHistory(root, { base: opt("base") });

  // repeat-fix and tests-with-change read the commit subjects of this pull request (pull requests only)
  if (changes && (cfg.guards["repeat-fix"] !== "off" || cfg.guards["tests-with-change"] !== "off") && ctx.subjects === undefined) { const subjects = branchSubjects(root, opt("base")); if (subjects) ctx.subjects = subjects; }

  const started = Date.now();
  const kinds = kindsOf({ files: all.filter((f) => !matchAny(cfg.ignore, f)), read: (f) => readText(root, f), ctx, changes });
  const results = [];
  for (const name of GUARD_NAMES) {
    const level = cfg.guards[name];
    if (level === "off") continue;
    const guard = await loadGuard(name);
    // links can break in files that did not change, and a licence or a Dependabot config is absent from a diff, so these guards look at the whole tree
    const files = WHOLE_TREE.has(name) ? all : scope;
    const base = { root, files, ctx, cfg, changes, readBase };
    // the north star and endowment are judged on the newest measurement: a scheduled run publishes each to its own branch
    // runClosed: a guard that crashes fails instead of taking the whole run down, and repeated findings are dropped (lib/judge.mjs)
    const newest = name === "north-star" ? northStarArgs : name === "endowment" ? endowmentArgs : null;
    const res = await runClosed(guard, newest ? newest(root, cfg, base, readText) : base);
    // a finding always counts; only a pass with nothing to look at becomes "does not apply" (ADR 0082)
    // a guard can turn one finding into a warning (risk-history, when the pull request has a test)
    results.push({ guard: name, level: res.advisory && level === "block" ? "report" : level, pass: res.pass, findings: res.findings, ...(res.crashed ? { crashed: true } : {}), ...(res.unread && { unread: res.unread }), ...(res.pass && !appliesTo(cardOf(name), kinds, cfg) && { applies: false }) });
  }
  // a check the house names in "new" blocks what this change adds, and only warns about the rest (ADR 0111)
  for (const r of results.filter((x) => !x.pass && !x.crashed && x.level === "report" && cfg.fresh.includes(x.guard))) {
    try {
      const fresh = await freshFindings(await loadGuard(r.guard), { root, files: scope, ctx, cfg, changes, readBase, read: (f) => readText(root, f) });
      if (fresh?.length) Object.assign(r, { level: "block", findings: fresh, old: Math.max(0, r.findings.length - fresh.length) });
    } catch (e) { console.error(`gel: what is new for ${r.guard} could not be read: ${e.message}`); }
  }
  const blocked = results.filter((r) => !r.pass && r.level === "block");
  // patch, minor or major, from the diff (ADR 0108): said in the report, it holds nothing back yet
  let size = null;
  try { size = sizeOf({ changes, readBase, read: (f) => readText(root, f), subjects: ctx.subjects, claim: ctx.claim, copies: cfg.size?.copies }); }
  catch (e) { console.error(`gel: the size of this change could not be read: ${e.message}`); } // a line in a report must not stop the checks
  const record = {
    // what CI inputs changed: they can come from a repo or org variable, so no commit shows them
    ...(cfg.inputs && { inputs: cfg.inputs }),
    ts: new Date().toISOString(),
    repo: process.env.GITHUB_REPOSITORY ?? null,
    sha: process.env.GITHUB_SHA ?? null,
    event: process.env.GITHUB_EVENT_NAME ?? null,
    lane, laneReason: reason,
    needsPerson: lane === "C",
    ...(size && { size: size.size, sizeWhy: size.why.slice(0, 10) }),
    files: (changed ?? all).length,
    // the first findings travel with the record, so a person can label them real or false later (gel metrics)
    results: results.map((r) => ({ guard: r.guard, level: r.level, pass: r.pass, ...(r.applies === false && { applies: false }), findings: r.findings.length, top: r.findings.slice(0, 10).map((f) => ({ file: f.file, line: f.line, message: f.message })) })),
    blocked: blocked.map((b) => b.guard),
    ms: Date.now() - started,
  };
  if (opt("record")) appendFileSync(opt("record"), JSON.stringify(record) + "\n");

  const lines = [`## GEL  lane ${lane}`, `${reason}${lane === "C" ? ". Sensitive change." : ""}`, "", ...(size ? [...sizeLines(size), ""] : []), ...(cfg.inputs ? [...inputsReport(cfg.inputs), ""] : []), ...resultTable(results, { all: args.includes("--all") })];
  if (cfg.preset === "starter" && cfg.unchosen.length) lines.push("", `${cfg.unchosen.length} more checks are off: they are a matter of taste or process. Set "preset": "all" in docs/gel.json to run every check, or name the ones you want under "guards".`);
  for (const r of results.filter((x) => !x.pass)) {
    lines.push("", `### ${r.guard}`);
    for (const f of collapse(r.findings).slice(0, 30)) lines.push(`- ${f.file}${f.line ? `:${f.line}` : ""} ${f.message}`);
  }
  for (const r of results.filter((x) => x.old !== undefined)) lines.push("", `\`${r.guard}\` blocks what this change adds. ${r.old} older finding(s) in these files stay a warning.`);
  // what a guard could not read is said next to what it found: silence would look like a pass
  for (const r of results.filter((x) => x.unread)) lines.push("", `\`${r.guard}\`: ${r.unread}`);
  const md = lines.join("\n");
  console.log(md);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + "\n");
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `lane=${lane}\n`);
  if (process.env.GITHUB_ACTIONS && size) console.log(sizeNote(size)); // first: GitHub keeps ten notes of a step
  if (process.env.GITHUB_ACTIONS) for (const r of results.filter((x) => !x.pass)) for (const f of collapse(r.findings).slice(0, 20)) console.log(`::${r.level === "block" ? "error" : "warning"} file=${f.file},line=${f.line || 1}::${r.guard}: ${f.message}`);
  process.exit(blocked.length ? 1 : 0);
}
main().catch((e) => { console.error(e instanceof InputError ? e.message : e); process.exit(2); });
