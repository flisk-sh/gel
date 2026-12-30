// Every fixer GEL has, in one place: `gel fix`, scripts/fix-pr.mjs and scripts/autofix.mjs read this list instead of keeping
// their own copies. A fixer may change only the files `allowed` accepts; `gel fix` refuses a result that touches anything else.
//   autoMerge: the nightly loop turns on auto-merge for its PRs (false: a person merges, because the change is policy)
//   inPr:      scripts/fix-pr.mjs runs it on a failing pull request (false: it needs the network or a model, so it runs only
//              in the nightly loop, where a clone and the loop's own secrets are available)
//   checked:   it edits the code of a program, so the loop runs the repository's build, lint and tests on it first (ADR 0076)
//   waits:     by repository, or "*" for all: there its pull request opens as a draft and says in the ledger's words what the owner has to decide (ADR 0057)
/** What the owner has to decide before this fixer's pull request in `repo` merges, or undefined. */
export const waitsOn = (fixer, repo) => FIXERS[fixer].waits?.[repo] ?? FIXERS[fixer].waits?.["*"];
const base = (f) => f.slice(f.lastIndexOf("/") + 1);

// the install fixers may carry a lockfile they regenerated from package.json (syncLock in lib/fix-codescan.mjs)
const LOCKFILE = /(^|\/)(bun\.lockb?|package-lock\.json)$/;
export const FIXERS = {
  "pinned-actions": {
    allowed: (f) => /^\.github\/(workflows|actions)\/.+\.ya?ml$/.test(f) || /(^|\/)action\.ya?ml$/.test(f),
    autoMerge: true,
    inPr: true,
  },
  "sonar-patterns": {
    // a script without an extension (a bash file named `install`) is fine too
    allowed: (f) => f === "docs/gel.json" || /\.(sh|bash|[cm]?js|ts)$/.test(f) || !/\.[^/]*$/.test(base(f)),
    autoMerge: true,
    inPr: true,
  },
  "crawl-trap": {
    // it decides what crawlers may read: a person merges it
    allowed: (f) => /(^|\/)robots\.txt$/.test(f) || /\.(m?[jt]s|[jt]sx)$/.test(f),
    autoMerge: false,
    inPr: true,
  },
  "directory-policy": {
    // plugin prose only: skills, commands, agents and the plugin's README (never code, hooks or plugin.json)
    allowed: (f) => /(^|\/)(skills|commands|agents)\/.+\.md$/i.test(f) || /(^|\/)README\.md$/i.test(f) || /^cli\/templates\/agent-skills\/.+\.md$/.test(f),
    autoMerge: true,
    inPr: true,
  },
  "workflow-checkout-safety": {
    // only the workflow file: persist-credentials: false, or a push-gated workflow_run head ref swapped for github.sha
    allowed: (f) => /^\.github\/workflows\/[^/]+\.ya?ml$/.test(f),
    autoMerge: true,
    inPr: true,
  },
  "shared-files": {
    // only the copies the guard named: a marked source file, rewritten from templates/shared
    allowed: (f) => /\.(?:[cm]?[jt]s|[jt]sx)$/.test(f),
    autoMerge: true,
    inPr: true,
    // no job in the loop: the pin producer brings the copies over with the pin (ADR 0014)
    producer: "pin",
  },
  "privacy-page": {
    // PRIVACY.md written from facts found in the repo, the static page that serves it (<assets>/privacy/index.html) and the assets block
    // in wrangler.toml; never a PR-branch fix (the PR does not change it). The footer link is the org job's (a code edit waits for CI).
    allowed: (f) => f === "PRIVACY.md" || f === "wrangler.toml" || /^[\w./-]+\/privacy\/index\.html$/.test(f),
    autoMerge: true,
    // what a page promises about people's data is the owner's to approve: videos#69 and bot#101 took out words a person had written
    waits: { "*": "the owner, to approve the new privacy text" },
    inPr: false,
  },
  "third-party-hosts": {
    // downloads font and script files and rewrites the links to them: it needs the network, so it runs only in the batch and `gel fix`, never in a PR.
    // The pages and styles it edits, the files it adds under fonts/ and vendor/, wrangler.toml for an assets folder, and a CSP held in code or a headers file.
    allowed: (f) => /(^|\/)(fonts|vendor)\//.test(f) || f === "wrangler.toml" || /(^|\/)_headers$/.test(f) || /\.(?:html?|css|[cm]?[jt]sx?)$/.test(f),
    autoMerge: false,
    inPr: false,
  },
  "workflow-job-permissions": {
    // only the workflow file: the same scopes, moved from the workflow to each job
    allowed: (f) => /^\.github\/workflows\/[^/]+\.ya?ml$/.test(f),
    autoMerge: true,
    inPr: true,
  },
  // Code-scanning alerts with a one-line rule (lib/fix-codescan.mjs). The PR runs the repo's own CI before it merges itself.
  "install-ignore-scripts": {
    allowed: (f) => /^\.github\/(workflows|actions)\/.+\.ya?ml$/.test(f) || /(^|\/)action\.ya?ml$/.test(f) || LOCKFILE.test(f),
    autoMerge: true,
    inPr: true,
  },
  "frozen-install": {
    allowed: (f) => /^\.github\/(workflows|actions)\/.+\.ya?ml$/.test(f) || /(^|\/)action\.ya?ml$/.test(f) || LOCKFILE.test(f),
    autoMerge: true,
    inPr: true,
  },
  "workflow-pipe-to-shell": {
    // only the workflow file: a script piped into a shell becomes download, check, run
    allowed: (f) => /^\.github\/(workflows|actions)\/.+\.ya?ml$/.test(f) || /(^|\/)action\.ya?ml$/.test(f),
    autoMerge: true,
    inPr: true,
  },
  "workflow-global-install": {
    // `npm install --global npm@12` and the like: install-ignore-scripts skips global installs, this guard counts them
    allowed: (f) => /^\.github\/(workflows|actions)\/.+\.ya?ml$/.test(f) || /(^|\/)action\.ya?ml$/.test(f),
    autoMerge: true,
    inPr: true,
  },
  "docker-hardening": {
    // merges itself only after the loop built every changed image with the fix (dockerUnbuilt in lib/fix-codescan.mjs)
    // and a bun.lock with a hash no Bun can read (lib/docker-install.mjs)
    allowed: (f) => /(^|\/)(Dockerfile(\.[\w.-]+)?|[\w.-]+\.Dockerfile|bun\.lock)$/.test(f),
    autoMerge: true,
    inPr: true,
  },
  "curl-https-only": {
    allowed: (f) => /^\.github\/(workflows|actions)\/.+\.ya?ml$|(^|\/)(Dockerfile[^/]*|[^/]*\.dockerfile)$|\.(sh|bash)$/i.test(f),
    autoMerge: true,
    inPr: true,
  },
  "shell-install-scripts": {
    allowed: (f) => /\.(sh|bash)$/.test(f),
    autoMerge: true,
    inPr: true,
  },
  "html-sanitization": {
    allowed: (f) => /\.(?:[cm]?js|jsx|tsx?)$/.test(f),
    autoMerge: true,
    checked: true,
    inPr: true,
  },
  "vite-client-types": {
    // one new file per Vite TypeScript app: its src/vite-env.d.ts, never an existing file
    allowed: (f) => /(^|\/)vite-env\.d\.ts$/.test(f),
    autoMerge: true,
    inPr: true,
  },
  "dependabot-config": {
    // only Dependabot's own file: written when missing, or given the entries it lacks (ADR 0024).
    // Not in a PR: a missing config is the repo's, not the pull request's, and the nightly loop writes it once
    allowed: (f) => /^\.github\/dependabot\.ya?ml$/.test(f),
    autoMerge: true,
    inPr: false,
  },
  "package-metadata": {
    // only package.json: the licence the LICENSE file states and the repository it lives in (ADR 0033)
    allowed: (f) => /(^|\/)package\.json$/.test(f),
    autoMerge: true,
    inPr: true,
  },
  "redundant-npm-install": {
    // the workflow that installs an npm its Node already has, the folder that held only that pin, and its Dependabot entry (ADR 0043).
    // Not in a PR: it deletes files the pull request does not own
    allowed: (f) => /^\.github\/workflows\/[^/]+\.ya?ml$/.test(f) || /^\.github\/dependabot\.ya?ml$/.test(f) || /^\.github\/[\w-]+\/(package\.json|package-lock\.json|README\.md)$/.test(f),
    autoMerge: true,
    // flisk-cli decides itself what goes into its release
    waits: { "flisk-sh/flisk-cli": "the owner, to say if this release may publish with the npm that Node ships" },
    inPr: false,
  },
  "file-url-path": {
    // JavaScript and TypeScript, tests too: the guard reads code only, so a fixture in a string is never a finding (ADR 0065)
    allowed: (f) => /\.[cm]?[jt]sx?$/.test(f),
    autoMerge: true,
    checked: true,
    inPr: true,
  },
  "path-split": {
    // JavaScript and TypeScript, tests too: on Linux and macOS both splits give the same parts (ADR 0136)
    allowed: (f) => /\.[cm]?[jt]sx?$/.test(f),
    autoMerge: true,
    checked: true,
    inPr: true,
  },
  "event-key": {
    // JavaScript and TypeScript, like file-url-path: `?.` changes nothing for an event that has a key (ADR 0134)
    allowed: (f) => /\.[cm]?[jt]sx?$/.test(f),
    autoMerge: true,
    checked: true,
    inPr: true,
  },
  "path-outside": {
    // JavaScript and TypeScript, like file-url-path. It lets paths through that a check refused before, so a person merges it, and it never
    // goes into somebody's open pull request, which merges on green (ADR 0067)
    allowed: (f) => /\.[cm]?[jt]sx?$/.test(f),
    autoMerge: false,
    checked: true,
    inPr: false,
  },
  "mixed-words": {
    // pages and the code that writes them, and the tests that ask for the same text: only a phrase the glossary lists under _Fix_ (ADR 0129).
    // Not in a PR: the words it meets there are mostly older than the pull request
    allowed: (f) => /\.(?:[cm]?[jt]sx?|vue|svelte|astro|html?)$/.test(f),
    autoMerge: true,
    checked: true,
    inPr: false,
  },
  "main-input-autofocus": {
    // one word in the main box of a page, and the test that comes with it (ADR 0130). It changes how a page opens, so it never rides along
    // on someone's pull request
    allowed: (f) => /\.(?:html?|[cm]?[jt]s)$/.test(f) && (!/(^|\/)(tests?|__tests__)\//.test(f) || /(^|\/)autofocus\.(?:test|spec)\.[cm]?[jt]s$/.test(f)),
    autoMerge: true,
    checked: true,
    inPr: false,
  },
  "stale-lockfile": {
    // only a bun.lock, written again by Bun from a package.json that somebody merged already. Bun asks the registry, so it never runs
    // in a pull request (ADR 0071)
    allowed: (f) => /(^|\/)bun\.lock$/.test(f),
    autoMerge: true,
    inPr: false,
  },
  "dependabot-lockfile": {
    // one word per entry of Dependabot's own file: npm becomes bun where the only lockfile is bun.lock (ADR 0126).
    // Not in a PR, like dependabot-config: the entry is the repo's, not the pull request's
    allowed: (f) => /^\.github\/dependabot\.ya?ml$/.test(f),
    autoMerge: true,
    inPr: false,
  },
  "security-txt-expiry": {
    // one date in a security.txt or in the code that builds it. It promises that somebody still reads the contact, so a person merges
    // it, and it never goes into somebody's open pull request (ADR 0072)
    allowed: (f) => /(^|\/)security\.txt$/.test(f) || /\.[cm]?[jt]sx?$/.test(f),
    autoMerge: false,
    inPr: false,
  },
  "workflow-timeouts": {
    // only the workflow file: one timeout-minutes line per job that has none
    allowed: (f) => /^\.github\/workflows\/[^/]+\.ya?ml$/.test(f),
    autoMerge: true,
    inPr: true,
  },
  "wrangler-observability": {
    // only a Worker's config: one table that turns its logs on. It merges itself on green CI (ADR 0050), but a production
    // config never rides along on someone's pull request
    allowed: (f) => /(^|\/)wrangler\.(toml|jsonc?)$/.test(f),
    autoMerge: true,
    inPr: false,
  },
  "crawl-loop": {
    // only a page source: a link to the site's own search becomes a form button that leads to the same address (ADR 0038).
    // It changes how a page is built, so it never rides along on someone's pull request; the nightly loop merges it on green CI
    // and the test GEL brings with it (ADR 0037)
    allowed: (f) => /\.(m?[jt]s|[jt]sx)$/.test(f) && (!/(^|\/)(tests?|__tests__)\//.test(f) || /(^|\/)crawl-loop\.(?:test|spec)\.[cm]?[jt]s$/.test(f)),
    autoMerge: true,
    checked: true,
    inPr: false,
  },
  "mcp-server": {
    // the probe result, and the server's own source: the shared MCP core and the tool definitions
    allowed: (f) => f === "docs/bench/mcp-probe.json" || f === "bench/mcp-probe.json" || f === "docs/gel.json" || (/\.(m?[jt]s)$/.test(f) && !/(^|\/)(tests?|__tests__)\//.test(f)),
    autoMerge: true,
    inPr: false,
  },
};

export const FIXER_NAMES = Object.keys(FIXERS);
// The code-scanning rules (SonarCloud, CodeQL) each fixer rewrites, so the nightly loop can find repos by their open alerts.
export const ALERT_RULES = {
  "sonar-patterns": ["shell:S7688", "typescript:S2871", "javascript:S2871"],
  "install-ignore-scripts": ["githubactions:S6505", "githubactions:S8543"], // S8543: an unpinned npx/bunx of a dependency
  "frozen-install": ["githubactions:S8543"],
  "workflow-pipe-to-shell": ["githubactions:S8482"],
  "workflow-global-install": ["githubactions:S6505", "githubactions:S8543"], // S8543: a global install at @latest, `bun x` of an unpinned package
  "docker-hardening": ["docker:S6505", "docker:S8543", "docker:S6471", "docker:S6470"],
  "curl-https-only": ["githubactions:S6506", "shell:S6506", "docker:S6506"],
  "shell-install-scripts": ["shell:S6505"],
  "html-sanitization": ["js/bad-tag-filter", "js/incomplete-multi-character-sanitization", "js/incomplete-sanitization", "js/incomplete-url-substring-sanitization"],
};
export const PR_FIXERS = FIXER_NAMES.filter((n) => FIXERS[n].inPr);
export const isFixer = (n) => Object.hasOwn(FIXERS, n);
/** The files of a fixer's result it was not allowed to change. */
export const outsideOf = (n, files) => files.filter((f) => !FIXERS[n].allowed(f));

/**
 * Pure: may an MCP fix merge itself in this repo? Only when GEL can check the live server after the deploy
 * (scripts/mcp-verify.mjs) and revert a fix that broke it: the repo declares `mcp_server.url`, and its committed
 * probe of that URL got through `initialize`. A server behind a key (401) or one never probed gets a PR a person merges.
 * Returns null when it may, else the reason it may not.
 */
export function mcpNotSelfMerging(cfg, probe) {
  const url = cfg?.mcp_server?.url;
  if (!url) return "docs/gel.json declares no mcp_server.url, so GEL cannot check the live server after this merges";
  if (!probe || probe.url !== url) return `there is no committed probe of ${url}, so GEL has nothing to compare the live server with`;
  const init = (probe.steps ?? []).find((s) => s.step === "initialize");
  if (!init?.ok) return `the committed probe of ${url} did not get through initialize${init?.status ? ` (HTTP ${init.status})` : ""}, so GEL cannot tell a broken fix from today's answer`;
  return null;
}
