// GEL autofix: each night, pick the repos Cilytics shows with pinned-actions findings, run `gel fix pinned-actions`,
// and open a PR only where the guards score the result better. No model judges anything; the guards decide.
// Loops may not touch policy: the fixer edits only workflow and action files (bin/gel.mjs refuses anything else).
//
//   node scripts/autofix.mjs [--fixer pinned-actions|sonar-patterns|crawl-trap|directory-policy|workflow-checkout-safety|workflow-job-permissions|mcp-server] [--max 5] [--wip 3] [--repo owner/name] [--dry-run]
// sonar-patterns rewrites `[ ]` to `[[ ]]`, bare `.sort()` calls and `.replace(/x.*$/gm, "")` line strips (at most 15 files per PR) and lowers the frozen baseline in
// docs/gel.json. It runs on every repo that has the guard, even when the baseline hides the hits from Cilytics.
// Brakes: GEL_PAUSE=1 stops the run (kill switch); --wip caps how many loop PRs may be open at once across the org.
// GH_TOKEN must be able to push branches and open PRs in the target repos. Without it the run is a dry run.
import { changesRequested, readOpen } from "../lib/reviews.mjs";
import { declaredMcpRepos } from "../lib/nightly-coverage.mjs";
import { BIOME_ARGS, biomeRuns } from "../lib/fix-format.mjs";
import { blobAt, stageFix } from "../lib/fix-commit.mjs";
import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { GEL_PUSHERS, LANDED_FIXERS, PERSON, pushedOnlyBy, pushesPath, UNPROVEN } from "../lib/merge-green.mjs";
import { isPaused, budget } from "../lib/brakes.mjs";
import { SANDBOXES as SKIP } from "../lib/sandbox.mjs";
import { findingCounts, stuckReasons, stuckTitle, stuckRepos, revertTitle, findIssue, raise, resolve } from "../lib/stuck.mjs";
import { isRebuildable, isRed, rebuildChangesNothing, isRejected, askAgain } from "../lib/stale-pr.mjs";
import { fromNode } from "../lib/first-try.mjs";
import { TRIAL_QUERY, TRIAL_REPOS, trialCap, trialOf } from "../lib/trial.mjs";
import { checkText, selfCheck } from "../lib/self-check.mjs";
import { redBecauseOfBase } from "../lib/inherited-red.mjs";
import { readinessLines } from "../lib/pr-body.mjs";
import { dockerLeaveOut } from "../lib/fix-codescan.mjs";
import { keepProvenInstalls } from "../lib/docker-install.mjs";
import { codeSearch, reposWithWords } from "../lib/fix-mixed-words.mjs";
import { alertRepos } from "../lib/alert-repos.mjs";
import { reposWithoutLogs } from "../lib/fix-worker-logs.mjs";
import { FIXERS, FIXER_NAMES, ALERT_RULES, isFixer, mcpNotSelfMerging, waitsOn } from "../lib/fixers.mjs";
import { readCheckRuns, readWorkflowRuns } from "../lib/check-runs.mjs";
import { CO_AUTHOR } from "../lib/credit.mjs";

// a file in the cloned repo as JSON, or null when it is missing or not JSON
const readJson = (f) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return null; } };

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
// A repository name is passed as an argument to gh, git and node, and into alarm titles: accept only `owner/name`
// made of plain characters, so neither Cilytics data, --repo nor an issue title can turn it into flags or extra words.
const SAFE_REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const isSafeRepo = (s) => typeof s === "string" && SAFE_REPO.test(s);
const onlySafeRepos = (list) => (list ?? []).filter((r) => isSafeRepo(r));
const MAX = Number(opt("max", 5));
const WIP = Number(opt("wip", 3));
const FIXER = opt("fixer", "pinned-actions");
if (!isFixer(FIXER)) { console.error(`unknown fixer ${FIXER} (known: ${FIXER_NAMES.join(", ")})`); process.exit(2); }
const BRANCH = `gel/fix-${FIXER}`;
const DATA = opt("data", "https://cilytics.flisk.si/data.json");
const dry = args.includes("--dry-run") || !process.env.GH_TOKEN;
const sh = (cmd, a, o = {}) => execFileSync(cmd, a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], ...o });
// the names of the checks that failed on a commit; [] when they cannot be read, so an unknown never reads as "inherited"
const failedChecks = (repo, sha) => {
  try { return readCheckRuns((path) => JSON.parse(sh("gh", ["api", path])), repo, sha.trim()).filter((c) => ["failure", "timed_out"].includes(c.conclusion)).map((c) => c.name); }
  catch { return []; }
};
const log = (s) => { console.log(s); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, s + "\n"); };

// mcp-server: the repos that declare a server (lib/nightly-coverage.mjs), plus those Cilytics shows with findings. A repo new
// to GEL is not on Cilytics yet, so the search is what lets a pilot repo get its first fix.

// directory-policy: every repo with a plugin folder (.claude-plugin/plugin.json), found by code search, plus those Cilytics shows with
// findings. A repo new to GEL is not on Cilytics yet; the fixer itself decides whether anything is fixable.
function pluginRepos() {
  try {
    return [...new Set(JSON.parse(sh("gh", ["search", "code", "name", "--owner", "flisk-sh", "--filename", "plugin.json", "--json", "repository,path", "--limit", "100"])).filter((r) => /(^|\/)\.claude-plugin\/plugin\.json$/.test(r.path)).map((r) => r.repository.nameWithOwner))];
  } catch { return []; }
}

// privacy-page: public repos of the org with a wrangler.toml and GEL's workflow, found by code search. Private repos are skipped: the page is for a listing.
function workerRepos() {
  try {
    return [...new Set(JSON.parse(sh("gh", ["search", "code", "name", "--owner", "flisk-sh", "--filename", "wrangler.toml", "--json", "repository,path", "--limit", "100"])).filter((r) => r.path === "wrangler.toml").map((r) => r.repository.nameWithOwner))]
      .filter((r) => { try { return sh("gh", ["repo", "view", r, "--json", "isPrivate,isArchived,isFork", "-q", "(.isPrivate or .isArchived or .isFork) | not"]).trim() === "true" && !!sh("gh", ["api", `repos/${r}/contents/.github/workflows/gel.yml`, "-q", ".name"]).trim(); } catch { return false; } });
  } catch { return []; }
}

// wrangler-observability: every public Worker of the org by code search, also one in a repo that does not run GEL. An error from the search
// ends the run red: an empty answer would read as "all Workers have logs".
function workersWithoutLogs() {
  const hits = ["toml", "jsonc", "json"].flatMap((ext) => JSON.parse(sh("gh", ["api", "--paginate", "--slurp", `search/code?q=${encodeURIComponent(`org:flisk-sh filename:wrangler.${ext}`)}&per_page=100`])).flatMap((page) => page.items))
    .map((i) => ({ repo: i.repository.full_name, path: i.path, private: i.repository.private, fork: i.repository.fork }));
  return reposWithoutLogs(hits, (repo, path) => sh("gh", ["api", "-H", "accept: application/vnd.github.raw+json", `repos/${repo}/contents/${path}`]), (m) => log(`::warning::${m}`));
}

// The fixers for code-scanning alerts (lib/fix-codescan.mjs), with what their PR says it does.
const CODESCAN = {
  "dependabot-config": { title: () => "ci: let Dependabot follow every ecosystem this repo uses (GEL)", what: "Writes `.github/dependabot.yml`, or adds the entries it lacked, from the manifests and lockfiles in this repo (dependabot-config guard). Each new entry is monthly, opens one grouped pull request at a time and leaves major versions out, so it does not flood the repo; GEL's own pins stay with GEL. An entry a person wrote is never changed. Revert this commit to undo it." },
  "package-metadata": { title: (r) => `chore: state license and repository in ${r.files.length} package.json files (GEL)`, what: "Adds `license`, as the LICENSE file at the root states it, and `repository`, where this package lives, to each package.json the package-metadata guard reported. No existing field was changed, and each file reads the same apart from the new keys. `engines` and `description` are left for a person, and so are templates, examples and packages with a licence of their own. Revert this commit to undo it." },
  "redundant-npm-install": { title: () => "ci: publish with the npm that Node ships (GEL)", what: "Drops the step that installed a second npm for trusted publishing. The Node this job sets up already ships npm 11.5.1 or newer, the first that can do it, and every npm command written in the job works the same in npm 11 and 12. Where a folder held only that pin, it goes too, with its Dependabot entry, and the alerts on what npm bundles (promzard, tar) close: no lockfile change could fix those. **What this does not do:** the npm inside Node bundles some of the same packages. This repo no longer pins a copy of its own, and Node's releases bring the fixes. No check on this pull request publishes, so watch the next release; revert this commit to undo it (ADR 0043)." },
  "file-url-path": { title: (r) => `fix(paths): read files from any folder in ${r.files.length} files (GEL)`, what: "`new URL(\"..\", import.meta.url).pathname` is not a file path: a space in the folder becomes `%20` and Windows gets `/C:/`, so the file is not found there. Each one the file-url-path guard reported is now `fileURLToPath(new URL(...))` from `node:url`, which gives the same path in every folder that worked before. A line whose code goes on to change the path is left for a person." },
  "path-split": { title: (r) => `fix(paths): split file paths on either slash in ${r.files.length} file${r.files.length === 1 ? "" : "s"} (GEL)`, what: "Windows writes a path with `\\`, so `dir.split(\"/\").pop()` gives the whole path there instead of its last part. Each place the path-split guard reported now splits on `/[\\\\/]/`. On Linux and macOS the parts are the same as before. Revert this commit to undo it." },
  "event-key": { title: (r) => `fix(keys): accept a key event without a key in ${r.files.length} file${r.files.length === 1 ? "" : "s"} (GEL)`, what: "A browser that fills in a saved value sends a key event that has no `key`, and `e.key.length` or `e.key.toLowerCase()` then throws in the page's own key handler. Each place the event-key guard reported now asks with `e.key?.`. For every event that has a key nothing changes. A text that goes on to other code is left for a person. Revert this commit to undo it." },
  "path-outside": { title: (r) => `fix(paths): accept names that begin with two dots in ${r.files.length} files (GEL)`, what: "`relative(root, file).startsWith(\"..\")` is meant to ask whether a file lies outside a folder, but it also says yes to `..assets` inside it. Each check the path-outside guard reported now looks for `..` itself or `..` with a separator. Everything outside the folder is still refused, and an `isAbsolute` check beside it is untouched. A person merges this, because a path check lets more through than before." },
  "mixed-words": { title: (r) => `fix(words): one word for one thing in ${r.files.length} file${r.files.length === 1 ? "" : "s"} (GEL)`, what: "The [shared glossary](https://github.com/flisk-sh/.github/blob/main/docs/GLOSSARY.md) names one word for each thing, and lists under `_Fix_` the phrases GEL changes itself, such as \"Log out\" to \"Sign out\". Only text a person reads was changed, with the tests and translation keys that hold the same text. Names in code, other languages and text the program compares with something are as they were. An old page address from the glossary's table moved too: the route takes the new address and still takes the old one, the site's own links use the new one, and a test holds both. Revert this commit to undo it." },
  "main-input-autofocus": { title: (r) => `fix(page): put the cursor in the main box of ${r.fixed} page${r.fixed === 1 ? "" : "s"} (GEL)`, what: "Each page the main-input-autofocus guard reported is there for one box right under its title, and opened without the cursor in it, so every visitor had to click before typing. The box now has `autofocus`. Only the first box of a page got it, only while it opens empty, and nothing on a page that already puts the cursor somewhere. On a phone the keyboard may open with the page. If a page is not there for that box, write `data-autofocus=\"off\"` on it instead." },
  "stale-lockfile": { title: (r) => `fix(deps): bring ${r.files.length} bun.lock file${r.files.length === 1 ? "" : "s"} up to date with package.json (GEL)`, what: "Each lockfile the stale-lockfile guard reported was written for other dependencies than its package.json asks for, so `bun install --frozen-lockfile` stops there or installs an older version. Bun wrote it again from package.json (`bun install --lockfile-only --ignore-scripts`): nothing was installed, no script ran and no package.json changed. **Check the versions that moved:** they are the ones package.json already asked for, but this project may not have run with them yet." },
  "dependabot-lockfile": { title: () => "ci: let Dependabot update bun.lock (GEL)", what: "Dependabot was told to use npm in a folder whose only lockfile is `bun.lock`. Its npm updater cannot write that file, so its runs fail or it raises package.json alone, and `bun install --frozen-lockfile` stops. Each entry the dependabot-lockfile guard reported now says `bun`. Its schedule, groups and ignores are the same." },
  "security-txt-expiry": { title: () => "fix(security): give security.txt a new expiry date (GEL)", what: "`security.txt` tells a researcher where to report a hole, and after its `Expires:` date they should not trust it (RFC 9116). The date was over or less than 180 days away. The new one is the first day of a month and less than a year ahead. Nothing else changed. **Before you merge:** check that the address behind `Contact:` still reaches somebody. The date promises that, so a person merges this." },
  "workflow-timeouts": { title: (r) => `ci: stop hung jobs after an hour in ${r.files.length} workflow files (GEL)`, what: "Adds `timeout-minutes: 60` to each job the workflow-timeouts guard reported. Without a limit a hung job runs for GitHub's default of 360 minutes. An existing limit is never changed, and a job on a self-hosted runner is left for a person. If a job here needs more than an hour, raise its number." },
  "wrangler-observability": { title: () => "chore(worker): keep error and console logs (GEL)", what: "Turns on Workers Logs in each Worker config the wrangler-observability guard reported, so an error in production can still be read later. `invocation_logs = false` keeps errors and console lines but no record of every request, so nothing new is stored about visitors. A config that already mentions observability was left alone. Console lines are then stored for up to 7 days. It merges itself once every check is green (ADR 0050); revert this commit to undo it." },
  "crawl-loop": { title: (r) => `fix(page): make ${r.fixed} search link${r.fixed === 1 ? "" : "s"} form buttons, so a crawler cannot walk them forever (GEL)`, what: "Each link the crawl-loop guard reported led to this site's own search with words taken from the page (a title, a tag). Every such search lists more pages with the same link, so a crawler that ignores robots.txt follows them without end, and every step is a Worker request out of the account's 100,000 a day (videos.flisk.si, 2026-12-23, flisk-sh/gel ADR 0041). Each is now a form button: a click leads to the same address, and there is no link to follow. The button wraps a `<span>` that keeps the link's attributes, so a class keeps its look; a style rule written for `a` elements no longer applies to it, and `rel` and `target` are dropped. A test that expects the old link fails until it expects the button. To keep a link, write `gel:crawl-loop-ok <reason>` on the line above it." },
  "vite-client-types": { title: (r) => `fix(types): add vite/client types to ${r.files.length} Vite apps (GEL)`, what: "Adds `src/vite-env.d.ts` with `/// <reference types=\"vite/client\" />` to each Vite TypeScript app the vite-client-types guard reported, so `import.meta.env` type-checks (TS2339) even when a generated tsconfig sets its own `types`. Only new files were written; no existing file was changed." },
  "install-ignore-scripts": { title: (r) => `ci: install without lifecycle scripts in ${r.files.length} workflow files (GEL)`, what: "Adds `--ignore-scripts` to each workflow install the install-ignore-scripts guard reported (SonarCloud githubactions:S6505), so a dependency's install script cannot run with the job's token. Where the tool has a lockfile in the repo, the same line also installs from it (`--frozen-lockfile`, `npm ci`; githubactions:S8543). If a dependency needs its script (a native build), CI on this PR goes red: close it and freeze that line in `docs/gel.json`." },
  "workflow-global-install": { title: (r) => `ci: global installs without lifecycle scripts in ${r.files.length} workflow files (GEL)`, what: "Adds `--ignore-scripts` to each global install (`npm install --global ...`) the workflow-global-install guard reported (SonarCloud githubactions:S6505), so a package's install script cannot run with the job's token. A global install at `@latest` or with no version is left for a person to pin. If a package needs its install script, CI on this PR goes red: close it and freeze that line in `docs/gel.json`." },
  "workflow-pipe-to-shell": { title: (r) => `ci: check downloaded scripts before running them in ${r.files.length} workflow files (GEL)`, what: "Each `curl <script on raw.githubusercontent.com> | bash` the workflow-pipe-to-shell guard reported (SonarCloud githubactions:S8482) now downloads the script at the commit its branch points to today, checks its SHA-256 and only then runs it. A branch that moves later no longer changes what the job runs. To take a newer script, bump the commit and the digest together. A download that is not a GitHub raw script is left for a person." },
  "frozen-install": { title: (r) => `ci: install from the lockfile in ${r.files.length} workflow files (GEL)`, what: "Makes each workflow install the frozen-install guard reported use the committed lockfile (SonarCloud githubactions:S8543): `bun install --frozen-lockfile`, `npm ci`, `pnpm|yarn install --frozen-lockfile`. Only lines whose tool has a lockfile in the repo and that name no package were changed. A lockfile that was behind package.json is regenerated from it (`bun install --lockfile-only`, `npm install --package-lock-only`, no scripts) and is part of this PR: check its diff." },
  "docker-hardening": { title: (r) => `fix(docker): no install scripts, frozen installs, non-root user in ${r.files.length} Dockerfiles (GEL)`, what: "Rewrites what the docker-hardening guard reported (SonarCloud docker:S6505, docker:S8543, docker:S6471): `--ignore-scripts` on each `RUN` install, global install and `npx --yes` whose package has no install script, a frozen install where a `COPY` brings the lockfile in by its exact name, and `USER bun`/`node`/`deno` before `CMD` in the final stage. A `bun.lock` hash that is no valid digest gets the registry's hash of the same version. It merges itself only after GEL built every changed image with the fix, or, for an image that was broken already, the installs in it; if a build failed, the reason is below and a person merges it. A build does not start the app: if it writes files where only root could, it fails at start and the deploy shows it." },
  "curl-https-only": { title: (r) => `fix(security): keep downloads on https in ${r.files.length} files (GEL)`, what: "Adds `--proto =https` to each `curl` the curl-https-only guard reported (SonarCloud S6506), so a redirect cannot drop the download to plain http. Only commands whose URL is a literal https address were changed." },
  "shell-install-scripts": { title: (r) => `fix(security): install without lifecycle scripts in ${r.files.length} shell scripts (GEL)`, what: "Adds `--ignore-scripts` to each install the shell-install-scripts guard reported (SonarCloud shell:S6505). If a dependency needs its script (a native build), close this PR and mark that line `# NOSONAR`." },
  "html-sanitization": { title: (r) => `fix(security): ${r.fixed} CodeQL sanitization fixes in ${r.files.length} files (GEL)`, what: "Rewrites what the html-sanitization guard reported (CodeQL js/bad-tag-filter, js/incomplete-sanitization, js/incomplete-url-substring-sanitization): a tag filter now also ends at `</script >`; an escape like `.replace(/\\|/g, \"\\\\|\")` now escapes the backslash first, and `startsWith(\"https://host\")` checks `\"https://host/\"`, so `https://host.evil.example` no longer passes." },
};

// Needs a token that may read code-scanning alerts; without one the run warns and the Cilytics list alone is used.
const readAlerts = () => sh("gh", ["api", "--paginate", "orgs/flisk-sh/code-scanning/alerts?state=open&per_page=100", "-q", ".[] | [.repository.full_name, .rule.id] | @tsv"]);

async function candidates() {
  if (opt("repo")) return onlySafeRepos([opt("repo")]);
  if (FIXER === "wrangler-observability") return onlySafeRepos(workersWithoutLogs().filter((r) => !SKIP.has(r.split("/")[1])));
  if (FIXER === "mixed-words") {
    const { org, repos } = await (await fetch(DATA)).json();
    const search = codeSearch((path, jq) => sh("gh", ["api", path, "--jq", jq]), () => sh("sleep", ["7"]));
    return onlySafeRepos(await reposWithWords({ org, repos, search, skip: SKIP, warn: (m) => log(`::warning::${m}`) }));
  }
  if (CODESCAN[FIXER]) {
    const d = await (await fetch(DATA)).json();
    const shown = d.repos.filter((r) => !r.archived && !r.fork && r.gel?.guards?.some((g) => g.guard === FIXER && g.findings > 0)).map((r) => `${d.org}/${r.name}`);
    return [...new Set([...alertRepos(ALERT_RULES[FIXER], readAlerts, (m) => log(`::warning::${m}`)), ...shown])].filter((r) => !SKIP.has(r.split("/")[1]));
  }
  const d = await (await fetch(DATA)).json();
  if (FIXER === "privacy-page") return onlySafeRepos(workerRepos().filter((r) => !SKIP.has(r.split("/")[1])));
  if (FIXER === "directory-policy") {
    const shown = d.repos.filter((r) => !SKIP.has(r.name) && !r.archived && !r.fork && r.gel?.guards?.some((g) => g.guard === FIXER && g.findings > 0)).map((r) => `${d.org}/${r.name}`);
    const archived = new Set(d.repos.filter((r) => r.archived || r.fork).map((r) => `${d.org}/${r.name}`));
    return onlySafeRepos([...new Set([...shown, ...pluginRepos()])].filter((r) => !SKIP.has(r.split("/")[1]) && !archived.has(r)));
  }
  if (FIXER === "mcp-server") {
    const shown = d.repos.filter((r) => !SKIP.has(r.name) && !r.archived && !r.fork && r.gel?.guards?.some((g) => g.guard === FIXER && g.findings > 0)).map((r) => `${d.org}/${r.name}`);
    return onlySafeRepos([...new Set([...shown, ...declaredMcpRepos(sh)])].filter((r) => !SKIP.has(r.split("/")[1])));
  }
  return onlySafeRepos(d.repos
    .filter((r) => !SKIP.has(r.name) && !r.archived && !r.fork && r.gel?.guards?.some((g) => g.guard === FIXER && (FIXER === "sonar-patterns" || g.findings > 0)))
    .sort((a, b) => b.gel.guards.find((g) => g.guard === FIXER).findings - a.gel.guards.find((g) => g.guard === FIXER).findings)
    .map((r) => `${d.org}/${r.name}`));
}

const openPr = (repo) => {
  if (!isSafeRepo(repo)) return "";
  try { return sh("gh", ["pr", "list", "-R", repo, "--head", BRANCH, "--state", "open", "--json", "url", "-q", ".[0].url"]).trim(); } catch { return ""; }
};

/** This fixer's pull requests across the org, newest first, or null when GitHub does not say. */
function fixesSoFar() {
  try { return JSON.parse(sh("gh", ["api", "graphql", "-f", `query=${TRIAL_QUERY}`, "-f", `q=org:flisk-sh is:pr head:${BRANCH} sort:created-desc`])).data.search.nodes.map(fromNode); }
  catch (e) { log(`::warning::the pull requests of ${FIXER} so far could not be read, so it counts as on trial: ${firstLine(e)}`); return null; }
}

/** True when the newest finished run of a deploy workflow on the default branch failed. */
function deployRed(repo) {
  try {
    const runs = JSON.parse(sh("gh", ["run", "list", "-R", repo, "--branch", sh("gh", ["repo", "view", repo, "--json", "defaultBranchRef", "-q", ".defaultBranchRef.name"]).trim(), "--status", "completed", "--limit", "20", "--json", "workflowName,conclusion"]));
    const deploy = runs.find((r) => /deploy|release|publish/i.test(r.workflowName));
    return deploy ? deploy.conclusion === "failure" : false;
  } catch { return false; }
}

// Alarms live as issues in the repo that runs this loop, written with its workflow token (lib/stuck.mjs).
const HOME = process.env.GITHUB_REPOSITORY || "flisk-sh/gel";
const issuesGh = (a) => sh("gh", a, { env: { ...process.env, GH_TOKEN: process.env.ISSUES_TOKEN || process.env.GH_TOKEN } });
function revertOpen(repo) {
  try { return findIssue(issuesGh, HOME, `${revertTitle(repo)}:`) !== null; } catch { return false; }
}
// Raise or clear the stuck alarm for one repo. Never fails the loop: an alarm that cannot be written is logged.
function alarm(repo, reasons, detail = "") {
  if (dry) { if (reasons.length) log(`  would raise "${stuckTitle(FIXER, repo)}"`); return; }
  try {
    if (reasons.length) {
      const url = raise(issuesGh, HOME, stuckTitle(FIXER, repo), `The nightly GEL autofix (\`${FIXER}\`) could not fix ${repo}, for a reason a retry or a code change must clear:\n\n${reasons.map((r) => `- ${r}`).join("\n")}${detail}\n\nLast seen: ${new Date().toISOString()} in ${process.env.GITHUB_SERVER_URL ?? "https://github.com"}/${HOME}/actions/runs/${process.env.GITHUB_RUN_ID ?? ""}. The loop tries again each night and closes this issue itself once the fix lands.\n\nOpened by [scripts/autofix.mjs](https://github.com/flisk-sh/gel/blob/main/scripts/autofix.mjs).`);
      log(`  stuck: ${url}`);
    } else if (resolve(issuesGh, HOME, stuckTitle(FIXER, repo), `Cleared: the ${FIXER} fix for ${repo} went through, or nothing is left to fix (${process.env.GITHUB_SERVER_URL ?? "https://github.com"}/${HOME}/actions/runs/${process.env.GITHUB_RUN_ID ?? ""}).`)) log(`  cleared the stuck alarm`);
  } catch (e) { log(`  could not write the stuck alarm: ${firstLine(e)}`); }
}

let opened = 0;
// The repository's own build, lint and tests on a code fix (docs/adr/0076). The job ends after 45 minutes, so all checks of one run share 25.
const CHECKS_END = Date.now() + 25 * 60_000, CHECK_MAX = 8 * 60;
const runDocker = (a, o = {}) => { const r = spawnSync("/usr/bin/docker", a, { encoding: "utf8", maxBuffer: 1 << 28, timeout: 10 * 60_000, ...o }); return { exit: r.status ?? 1, out: r.stdout ?? "" }; };
const bunPath = () => { try { return sh("sh", ["-c", 'readlink -f "$(command -v bun)"']).trim() || null; } catch { return null; } };
function checkFix(repo, dir, files) {
  const end = Math.min(Date.now() + CHECK_MAX * 1000, CHECKS_END);
  const checked = selfCheck({ root: dir, files, allowed: FIXERS[FIXER].allowed, docker: runDocker, left: () => (end - Date.now()) / 1000, bun: bunPath() });
  // the step names only: this log and the alarm are public, and the output of a private repository's tests is not
  for (const k of ["failed", "passed", "unchecked"]) for (const l of checked[k]) log(`  check ${k}: ${l}`);
  if (checked.rebuilt.length) log(`  the build wrote ${checked.rebuilt.length} more file(s) of ${repo}`);
  return checked;
}
const firstLine = (e) => String(e?.stderr ?? e?.message ?? e).split("\n")[0];
// Merge only when EVERY check on the PR is green. GitHub's auto-merge waits for required checks alone, and a fix merged
// into citable with its lint job red (flisk-sh/citable#126). A PR still running when the job's time is up is merged by a
// later run (below); a red one is rebuilt.
const DEADLINE = Date.now() + 18 * 60_000;
const mergeGreen = (url) => {
  const v = JSON.parse(sh("gh", ["pr", "view", url, "--json", "mergeStateStatus,statusCheckRollup,reviewDecision,reviews,headRefOid"]));
  const ok = (c) => ["SUCCESS", "SKIPPED", "NEUTRAL"].includes(c.conclusion || c.state);
  if (changesRequested(v) || v.mergeStateStatus !== "CLEAN" || !(v.statusCheckRollup ?? []).every(ok)) return false;
  // a job that waits on another has no check yet: the PR looks green while its workflow still runs (flisk-sh/gel#303)
  if (runsGoing(url, v.headRefOid)) return false;
  // a branch somebody else pushed to is a person's to merge (docs/adr/0014)
  if (!pushedOnlyBy({ ...v, pushes: JSON.parse(sh("gh", ["api", pushesPath(repoOf(url), BRANCH)])) }, GEL_PUSHERS)) { log(`  not merged: ${UNPROVEN}`); return false; }
  if (readOpen((...a) => sh("gh", a), url)) { log("  not merged: a review comment is not resolved"); return false; }
  sh("gh", ["pr", "merge", url, "--squash", "--delete-branch", "--match-head-commit", v.headRefOid]);
  return true;
};
const repoOf = (url) => new URL(url).pathname.split("/").slice(1, 3).join("/");
const runsGoing = (url, sha) => {
  return readWorkflowRuns((path) => JSON.parse(sh("gh", ["api", path])), repoOf(url), sha).some((r) => r.status !== "completed");
};
const mergeWhenGreen = (url) => {
  try {
    sh("sleep", ["60"]); // checks take a moment to register; a PR with none yet would look green
    try { sh("gh", ["pr", "checks", url, "--watch", "--fail-fast"], { timeout: Math.max(DEADLINE - Date.now(), 1000) }); } catch { /* red or out of time: mergeGreen says which */ }
    const head = JSON.parse(sh("gh", ["pr", "view", url, "--json", "headRefOid"])).headRefOid;
    while (Date.now() < DEADLINE && runsGoing(url, head)) sh("sleep", ["30"]);
    return mergeGreen(url) ? "merged" : "open until every check is green";
  } catch (e) { return `open (${firstLine(e)})`; }
};
// `gh repo clone` leaves a plain https remote and git has no credentials of its own: without this every push fails
// with "could not read Username". The gh credential helper hands git the GH_TOKEN.
if (!dry) sh("gh", ["auth", "setup-git"]);
log(`## GEL autofix: ${FIXER}${dry ? " (dry run: no GH_TOKEN or --dry-run)" : ""}`);
if (isPaused(process.env.GEL_PAUSE)) { log("Paused: GEL_PAUSE is set, nothing was done."); process.exit(0); }
const found = await candidates();
if (!opt("repo")) {
  try { for (const r of stuckRepos(issuesGh, HOME, FIXER)) found.push(r); }
  catch (e) { log(`  could not list the stuck alarms: ${firstLine(e)}`); }
}
// Every repository name from Cilytics, --repo or a stuck alarm is checked once before any of them reaches gh, git or
// node, a clone or an issue title; what is not `owner/name` is named in the log and skipped.
const repos = [];
for (const r of found) {
  if (!isSafeRepo(r)) { log(`- skipped an invalid repository name: ${String(r).slice(0, 80)}`); continue; }
  if (!repos.includes(r)) repos.push(r);
}
const waiting = new Map(repos.map((r) => [r, openPr(r)]));
// a PR a reviewer rejected is built again with today's rules; it waits for its reviewer, so it does not use up the cap
const view = (url) => { try { return JSON.parse(sh("gh", ["pr", "view", url, "--json", "statusCheckRollup,commits,reviewDecision,reviews,latestReviews,files,mergeable,mergeStateStatus"])); } catch { return null; } };
const views = new Map(repos.filter((r) => waiting.get(r)).map((r) => [r, view(waiting.get(r))]));
const rejected = new Set(FIXER === "mcp-server" ? [] : repos.filter((r) => isRejected(views.get(r))));
const open = repos.filter((r) => waiting.get(r) && !rejected.has(r)).length;
// a rule without two clean merges is tried in two repositories first (docs/adr/0075); a repo named by hand is a person's choice
const trial = opt("repo") ? { on: false } : trialOf(FIXER, fixesSoFar());
const cap = trialCap(trial, { wip: WIP, open, rejected: rejected.size });
const { allow, why } = budget({ max: MAX, ...cap });
log(`${cap.open} loop PRs open (cap ${cap.wip}), may open ${allow} more`);
if (trial.on) log(`On trial: ${FIXER} fixes ${TRIAL_REPOS} repositories at a time until ${TRIAL_REPOS} of them merged a fix as GEL opened it (${trial.proven} so far).`);
// red PRs of the loop's own are rebuilt, whatever the cap says: they already count against it
const red = new Set(!FIXERS[FIXER].autoMerge || FIXER === "mcp-server" ? [] : repos.filter((r) => isRebuildable(views.get(r))));
if (!allow && !red.size && !rejected.size) { log(`Stopped by the brake: ${why}.`); process.exit(0); }
for (const repo of repos) {
  if (!isSafeRepo(repo)) continue;
  const existing = waiting.get(repo);
  const redo = rejected.has(repo);
  const rebuild = red.has(repo) || redo;
  if (existing && !rebuild) {
    let merged = false;
    // unless its body hands it to a person (crawler policy, a Dockerfile that did not build)
    if (!dry && FIXERS[FIXER].autoMerge) { try { merged = !sh("gh", ["pr", "view", existing, "--json", "body", "-q", ".body"]).includes(PERSON) && mergeGreen(existing); } catch (e) { log(`  ${firstLine(e)}`); } }
    if (merged) alarm(repo, []); // the fix landed: nothing else clears an alarm once the repo has no findings left
    log(`- ${repo}: ${merged ? "merged, every check green," : "already open"} ${existing}`); continue;
  }
  if (!rebuild && opened >= allow) { log(`- ${repo}: skipped, the run's PR cap is reached`); continue; }
  // a fix that changes a live server waits while the repo cannot deploy: it would merge and never go live
  if (FIXER === "mcp-server" && deployRed(repo)) { log(`- ${repo}: the last deploy on the default branch failed, no MCP fix until it is green`); continue; }
  // scripts/mcp-verify.mjs reverted an earlier fix here and opened an issue: a person looks first
  if (FIXER === "mcp-server" && revertOpen(repo)) { log(`- ${repo}: an open "GEL reverted an MCP fix" issue, no MCP fix until it is closed`); continue; }
  const dir = mkdtempSync(join(tmpdir(), "gel-fly-"));
  try {
    sh("gh", ["repo", "clone", repo, dir, "--", "-q", "--depth", "1"]);
    let report;
    try { report = JSON.parse(sh("node", [join(here, "../bin/gel.mjs"), "fix", FIXER, "--root", dir, "--repo", repo, "--json", "--regenerate"], { env: { ...process.env, GITHUB_REPOSITORY: "" } })); }
    catch (e) { report = JSON.parse(e.stdout || "{}"); }
    const { b, a } = findingCounts(report, FIXER);
    // a Dockerfile fix merges itself only after GEL built every changed image with it (lib/fix-codescan.mjs)
    const dockerBuild = (f, ctx) => sh("docker", ["build", "-q", "-f", join(dir, f), join(dir, ctx)], { timeout: 900_000 });
    // an image that does not build keeps its old Dockerfile: the rest of the PR still merges
    let dropped = 0;
    const broke = []; // images that built before the fix and not after: the fixer's fault, so worth an alarm
    if (FIXER === "docker-hardening" && report.better && !dry) {
      const restore = (file) => sh("git", ["-C", dir, "checkout", "-q", "--", file]);
      for (const { file, why, broke: ours } of dockerLeaveOut(report.files, dockerBuild, restore)) {
        dropped++;
        // the image was broken already: keep the installs its build ran before it stopped (ADR 0019)
        const stopsAt = ours ? null : keepProvenInstalls(dir, file, dockerBuild);
        if (stopsAt) { report.unresolved.push({ file, line: 1, why: `only its installs were changed: this image does not build, with or without the fix, it stops at \`RUN ${stopsAt.slice(0, 120)}\`` }); continue; }
        report.files = report.files.filter((f) => f !== file);
        const before = ours ? "but did without it" : "nor without it";
        if (ours) broke.push(`\`${file}\` built before the fix and not with it (docker build: ${why})`);
        report.unresolved.push({ file, line: 1, why: `left as it was, it did not build with the fix, ${before} (docker build: ${why})` });
      }
      if (!report.files.some((f) => !/\.(?:json|lock)$/.test(f))) {
        // an image the repo cannot build anyway is not a stuck fix: nothing is left here for the fixer to do
        log(`- ${repo}: no changed image built, no PR`);
        for (const u of report.unresolved.slice(-dropped)) log(`  left: \`${u.file}\` ${u.why}`);
        alarm(repo, broke.slice(0, 5));
        continue;
      }
    }
    const selfMergeBlock = FIXER === "mcp-server" ? mcpNotSelfMerging(readJson(join(dir, "docs/gel.json")), readJson(join(dir, readJson(join(dir, "docs/gel.json"))?.mcp_server?.result ?? "docs/bench/mcp-probe.json"))) : null;
    if (!report.better) {
      log(`- ${repo}: not better (${b} -> ${a}${report.worse?.length ? `, worse: ${report.worse.join(",")}` : ""}), no PR`);
      // why: the fixer's own reasons (a model or probe error, a line it would not touch), so a red loop is never a guess
      for (const u of (report.unresolved ?? []).slice(0, 5)) log(`  left: \`${u.file}:${u.line}\` ${u.why}`);
      if (report.error) log(`  error: ${String(report.error).split("\n")[0]}`);
      // stuck on an error: raise the alarm
      const reasons = stuckReasons(report);
      // nothing to fix mechanically and no red PR waiting: an old alarm is over (b is undefined only when the fixer crashed)
      if (reasons.length || ((!rebuild || redo) && b !== undefined)) alarm(repo, reasons, ` (${b} -> ${a} findings)`);
      // the reviewer said no, and today's rules have nothing better to offer: take the PR back
      if ((redo || rebuild) && !dry && !reasons.length) { sh("gh", ["pr", "close", existing, "--delete-branch", "--comment", "GEL's current rules no longer make this change, so GEL closes it."]); log(`  closed ${existing}: rejected, and nothing left to change`); }
      continue;
    }
    if (dry) { log(`- ${repo}: would ${rebuild ? "rebuild the PR" : "open a PR"}, ${b} -> ${a} findings in ${report.files.join(", ")}${selfMergeBlock ? ` (a person merges it: ${selfMergeBlock})` : ""}`); opened++; continue; }
    const g = (...a) => sh("git", ["-C", dir, ...a]);
    g("checkout", "-q", "-b", BRANCH);
    const title = CODESCAN[FIXER] ? CODESCAN[FIXER].title(report) : FIXER === "mcp-server" ? `fix(mcp): ${report.fixed} MCP listing fixes from GEL (${b} -> ${a} findings)` : FIXER === "privacy-page" ? `docs(privacy): write PRIVACY.md from what the code does (GEL)` : FIXER === "directory-policy" ? `fix(plugin): reword ${report.fixed} lines the Claude plugin directory would refuse (GEL)` : FIXER === "crawl-trap" ? `fix(robots): stop crawlers walking pages proxied from ${report.files.join(", ")}` : FIXER === "sonar-patterns" ? `fix(sonar): ${report.fixed} mechanical fixes in ${report.files.length} files (GEL)` : FIXER === "workflow-job-permissions" ? `ci: grant write permissions on jobs, not the whole workflow (GEL)` : FIXER === "workflow-checkout-safety" ? `ci: keep the token and pull request code out of ${report.pinned} privileged checkouts (GEL)` : `ci: pin ${report.pinned} actions to commit SHAs`;
    for (const run of biomeRuns(dir, report.files)) {
      try { sh("npx", ["--yes", "--ignore-scripts", `@biomejs/biome@${run.version}`, ...BIOME_ARGS, ...run.files], { cwd: run.cwd, env: { PATH: process.env.PATH, HOME: process.env.HOME } }); }
      catch (e) { log(`  biome format failed: ${firstLine(e)}`); }
    }
    const checked = FIXERS[FIXER].checked ? checkFix(repo, dir, report.files) : null;
    if (checked?.failed.length) { log(`- ${repo}: no PR, its own checks fail with the fix`); alarm(repo, checked.failed); continue; }
    if (checked) report.files.push(...checked.rebuilt);
    stageFix(g, dir, report.files);
    g("-c", "user.name=GEL autofix", "-c", "user.email=noreply@flisk.sh", "commit", "-q", "-s", "--trailer", CO_AUTHOR, "-m",
      `${title}\n\nOpened by the GEL autofix (flisk-sh/gel scripts/autofix.mjs). The ${FIXER}\nguard went from ${b} to ${a} findings and no other guard rose.`);
    // the same files as the red PR already has: pushing again would only rerun the same red checks, so say it is stuck
    if (rebuild) {
      g("fetch", "-q", "--depth", "2", "origin", BRANCH);
      const sameFiles = report.files.every((f) => blobAt(g, "HEAD", f) === blobAt(g, "FETCH_HEAD", f));
      // after a change request only a different change is worth a second review: a moved default branch is not
      const had = views.get(repo)?.files?.map((x) => x.path) ?? [];
      if (redo && sameFiles && had.length === report.files.length) { log(`- ${repo}: ${existing} was rejected and today's rules give the same files`); alarm(repo, [`${existing} has a change request that today's rules do not answer`]); continue; }
      if (!redo && rebuildChangesNothing({ sameFiles, oldBase: g("rev-parse", "FETCH_HEAD^"), newBase: g("rev-parse", "HEAD^") })) {
        const inherited = redBecauseOfBase(failedChecks(repo, g("rev-parse", "FETCH_HEAD")), failedChecks(repo, g("rev-parse", "HEAD^")));
        const why = inherited ? `${existing} is red only because the default branch is red too (${inherited.join(", ")}): the fix is not the cause, and the loop tries again once those pass` : `${existing} is red and a rebuild gives the same files`;
        log(`- ${repo}: ${why}`); alarm(repo, [why]); continue;
      }
    }
    // Either no PR is open on BRANCH or it is the loop's own red one, so a branch of that name on the remote is the leftover of a merged or closed PR:
    // overwrite it. A plain push was rejected on flisk-cli ("fetch first") and that repo got no sonar fixes.
    try { g("push", "-q", "--force", "origin", BRANCH); } catch (e) { log(`- ${repo}: push of ${BRANCH} failed, skipped: ${String(e.stderr || e.message).trim().split("\n").slice(0, 3).join(" | ")}`); alarm(repo, [`push of ${BRANCH} failed: ${firstLine(e)}`]); continue; }
    const unresolved = report.unresolved.length ? `\n\nLeft for a person (${CODESCAN[FIXER] ? "no safe one-line rule" : FIXER === "sonar-patterns" || FIXER === "workflow-checkout-safety" || FIXER === "workflow-job-permissions" ? "not safe to rewrite mechanically" : FIXER === "mcp-server" ? "not fixed automatically" : FIXER === "directory-policy" ? "the directory may still hold it for a person; GEL does not rewrite code, commands, packages or real addresses" : "no tag or branch found"}):\n${report.unresolved.map((u) => `- \`${u.file}:${u.line}\` ${u.why}`).join("\n")}` : "";
    const what = FIXER === "sonar-patterns"
      ? `Rewrites ${report.fixed} SonarCloud findings the sonar-patterns guard reports: \`[ ]\` becomes \`[[ ]]\` in bash scripts (bash:S7688) a bare \`.sort()\` gets a compare function (typescript:S2871), a \`.replace(/x.*$/gm, "")\` line strip becomes an \`indexOf\` cut (S5852), and a child process started as bare \`bunx\`/\`bun\`/\`node\` uses \`process.execPath\` where the repo only ever starts that file with that runtime (S4036). Only lines the guard named were edited; a test that could mean something else in \`[[ ]]\` (\`-a\`, \`-o\`, globs, two tests on a line) was left alone. The frozen baseline in docs/gel.json was lowered for ${report.lowered} files.`
      : `Pins ${report.pinned}`;
    const crawlBody = `Changes \`Allow:\` to \`Disallow:\` for ${report.pinned} path prefix(es) in ${report.files.map((f) => `\`${f}\``).join(", ")}.\n\nThis Worker builds pages from another site's API for every address, and its robots.txt invites crawlers into them. A crawler never runs out of links, so it spends the account's 100,000 Worker requests a day (GPTBot did this to library.flisk.si on 2026-12-01 and took every Worker on the account down).\n\n| guard | before | after |\n|---|---|---|\n${Object.keys(report.before).map((k) => `| ${k} | ${report.before[k]} | ${report.after[k]} |`).join("\n")}\n\nOnly the lines the crawl-trap guard reported were edited. **A person merges this**: it changes what crawlers may read. If a prefix is open on purpose (a bounded set of pages), close this PR and list it in \`docs/gel.json\` as \`"crawl_trap": { "allow": ["/prefix/"] }\`.${unresolved}\n\nOpened by the [GEL autofix](https://github.com/flisk-sh/gel/blob/main/scripts/autofix.mjs).`;
    const dirBody = `Rewords plugin text so the [Claude plugin directory](https://claude.ai/directory) does not hold the next version for a person: ${report.fixed} lines in ${report.files.map((f) => "`" + f + "`").join(", ")}.\n\nOnly plain prose was changed, by fixed rules (no model): HTML character codes became the character, \`robots.txt\`-style file names became words ("the robots file"), example addresses became "the site or page the user names", snake_case tool names lost their code format, and links became plain [text](target). Nothing in a code block, an install or shell command, a package, a hook, an option or a real address was touched.`;
    const privBody = `Adds \`PRIVACY.md\`, written by GEL only from facts found in this repo: tables and fields in SQL files and code, \`wrangler\` bindings, browser storage keys, cookie names and lifetimes, the hosts the code calls or loads, public wording, sign-in, and a link to this repo's issues. A fact GEL could not read is said to be unread, never as if nothing is stored. Nothing was invented, and no model wrote it. It is rewritten only when those facts change.\n\n**Listing privacy URL to use:** https://github.com/${repo}/blob/main/PRIVACY.md\n\nRead it once: a person can replace the file with their own text (GEL then never touches it).`;
    const mcpBody = `Fixes what the [mcp-server guard](https://github.com/flisk-sh/gel/blob/main/docs/mcp-connectors.md) reports, so directories and clients can verify this MCP server:\n\n- a missing or stale \`docs/bench/mcp-probe.json\` is probed again (\`gel mcp-probe\`, the steps a directory scanner takes);\n- a list advertised in \`capabilities\` that nothing answers is taken out;\n- tools with no title, a description under 20 characters or no annotations get them. **A model wrote that text** from the tool's own code and the README: read it before you trust it, and edit it in a later PR if it is wrong.\n\n| guard | before | after |\n|---|---|---|\n${Object.keys(report.before).map((k) => `| ${k} | ${report.before[k]} | ${report.after[k]} |`).join("\n")}\n\nFiles: ${report.files.map((f) => `\`${f}\``).join(", ")}. After this merges and deploys, the GEL loop probes the live server again and reverts this PR if a step that passed now fails.${unresolved}\n\nOpened by the [GEL autofix](https://github.com/flisk-sh/gel/blob/main/scripts/autofix.mjs).`;
    const table = `| guard | before | after |\n|---|---|---|\n${Object.keys(report.before).map((k) => `| ${k} | ${report.before[k]} | ${report.after[k]} |`).join("\n")}`;
    const checkoutBody = `Fixes ${report.pinned} checkouts in workflows that run with secrets and a write token (\`workflow_run\` / \`pull_request_target\`, SonarCloud S7631): \`persist-credentials: false\` keeps the token out of \`.git/config\`, and a \`workflow_run\` job that only runs for pushes checks out \`github.sha\` instead of \`workflow_run.head_sha\`, with \`head_sha == github.sha\` added to its \`if:\`. It deploys the same commit; when a newer push landed first, this run is skipped and the newer push's run takes over.\n\n${table}\n\nOnly the lines the workflow-checkout-safety guard reported were edited. The guards decided this is better; nothing here was judged by a model.${unresolved}\n\nOpened by the [GEL autofix](https://github.com/flisk-sh/gel/blob/main/scripts/autofix.mjs).`;
    const permBody = `Moves the workflow-level \`permissions:\` block to each job that had none and leaves \`permissions: {}\` at the top (SonarCloud S8233). Every job keeps exactly the scopes it had.\n\n${table}${unresolved}\n\nOpened by the [GEL autofix](https://github.com/flisk-sh/gel/blob/main/scripts/autofix.mjs).`;
    const codescanBody = CODESCAN[FIXER] ? `${CODESCAN[FIXER].what}\n\n| guard | before | after |\n|---|---|---|\n${Object.keys(report.before).map((k) => `| ${k} | ${report.before[k]} | ${report.after[k]} |`).join("\n")}\n\nFiles: ${report.files.map((f) => `\`${f}\``).join(", ")}. Only the lines the guard named were edited, by a fixed rule; nothing here was written by a model. The code-scanning alerts close once this merges and the scanner runs on the default branch.${unresolved}\n\nOpened by the [GEL autofix](https://github.com/flisk-sh/gel/blob/main/scripts/autofix.mjs).` : "";
    const body = CODESCAN[FIXER] ? codescanBody : FIXER === "workflow-job-permissions" ? permBody : FIXER === "workflow-checkout-safety" ? checkoutBody : FIXER === "mcp-server" ? mcpBody : FIXER === "privacy-page" ? privBody : FIXER === "directory-policy" ? dirBody : FIXER === "crawl-trap" ? crawlBody : FIXER === "sonar-patterns" ? `${what}\n\n| guard | before | after |\n|---|---|---|\n${Object.keys(report.before).map((k) => `| ${k} | ${report.before[k]} | ${report.after[k]} |`).join("\n")}\n\nThe guards decided this is better; nothing here was judged by a model. Check the sort calls: a compare function keeps string order, but an array of numbers now sorts as numbers.${unresolved}\n\nOpened by the [GEL autofix](https://github.com/flisk-sh/gel/blob/main/scripts/autofix.mjs).` : `Pins ${report.pinned} GitHub Actions to the commit their tag points at today, with the tag kept as a comment, so a moved tag cannot change what runs.\n\n| guard | before | after |\n|---|---|---|\n${Object.keys(report.before).map((k) => `| ${k} | ${report.before[k]} | ${report.after[k]} |`).join("\n")}\n\nOnly the lines the pinned-actions guard reported were edited. The guards decided this is better; nothing here was judged by a model.${unresolved}\n\nOpened by the [GEL autofix](https://github.com/flisk-sh/gel/blob/main/scripts/autofix.mjs).`;
    const counted = dropped ? `\n\nThe "after" counts were taken before the ${dropped} file(s) that did not build were put back, whole or in part.` : "";
    const ready = FIXER === "mcp-server" || FIXER === "privacy-page" ? "" : `\n\n${readinessLines("mechanical fix by GEL", `GEL ran the guards before and after: \`${FIXER}\` went from ${b} to ${a} findings and no other guard rose.`)}`;
    const waits = waitsOn(FIXER, repo);
    const full = `${body}${counted}${ready}${selfMergeBlock ? `\n\n**A person merges this:** ${selfMergeBlock}. Declare the URL in \`docs/gel.json\` and commit \`gel mcp-probe --url <url> --write docs/bench/mcp-probe.json\` to let GEL merge its MCP fixes here.` : ""}${checked ? `\n\n## Checked by GEL\n\n${checkText(checked)}` : ""}${checked?.rebuilt.length ? `\n\n${PERSON} it holds files that the repository's build wrote.` : ""}${waits ? `\n\n${PERSON} it is a draft until the owner says yes.\n\nWaits for: ${waits}` : ""}`;
    // a rebuilt PR gets today's body too: an old "A person merges this" line would hold it for ever
    const url = rebuild ? existing : sh("gh", ["pr", "create", "-R", repo, "--head", BRANCH, "--title", title, "--body", full, ...(waits ? ["--draft"] : [])]).trim();
    if (rebuild) sh("gh", ["api", "-X", "PATCH", `repos/${repo}/pulls/${url.split("/").pop()}`, "-f", `title=${title}`, "-f", `body=${full}`]);
    log(`- ${repo}: ${rebuild ? "rebuilt" : "opened"} ${url} (${b} -> ${a})`);
    if (redo) log(`  ${askAgain((a) => sh("gh", a), repo, url, views.get(repo))}`);
    // Without auto-merge a PR waits for a person and counts against the --wip cap forever: three of them stop the loop.
    // A robots.txt change decides what search and AI crawlers may read: a person merges it, so no auto-merge for crawl-trap.
    // An MCP fix merges itself only where GEL can probe the live server afterwards and revert it (lib/fixers.mjs).
    const why = !FIXERS[FIXER].autoMerge ? (FIXER === "crawl-trap" ? "it changes crawler policy" : "this fixer does not merge its own pull requests") : waits ? `a draft that waits for ${waits}` : checked?.rebuilt.length ? "it holds files the build wrote" : selfMergeBlock;
    // the merge job lands the others, so this run goes on to the next repository (docs/adr/0038)
    const result = why ? null : LANDED_FIXERS.includes(FIXER) ? "the merge job lands it once every check is green" : mergeWhenGreen(url);
    log(`  ${why ? `left for a person (${why})` : `merge: ${result}`}`);
    // a rebuild that is red again stays alarmed; one still running leaves the alarm for a later run to clear
    let red = false;
    try { red = result !== "merged" && isRed(JSON.parse(sh("gh", ["pr", "view", url, "--json", "statusCheckRollup"]))); } catch { /* unknown: not red */ }
    if (red) alarm(repo, [`${url} is red, built on today's default branch`]);
    else if (broke.length) alarm(repo, broke.slice(0, 5));
    else if (!rebuild || result === "merged") alarm(repo, []);
    opened++;
  } catch (e) {
    log(`- ${repo}: failed: ${String(e.stderr || e.message).split("\n")[0]}`);
    alarm(repo, [`the run failed: ${String(e.stderr || e.message).split("\n")[0]}`]);
  }
}
log(`${opened} ${dry ? "would be opened" : "opened"} (max ${MAX}, cap ${cap.wip} open)`);
