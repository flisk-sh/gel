import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { readText } from "./fs.mjs";
import { houseOf } from "./houses.mjs";

const here = dirname(fileURLToPath(import.meta.url));
export const GUARD_NAMES = ["secret-scan", "conflict-markers", "pinned-actions", "workflow-permissions", "workflow-timeouts", "frozen-install", "stale-lockfile", "dependabot-lockfile", "dead-links", "done-without-green", "migrations-append-only", "api-contract", "api-spec", "api-version", "api-key", "api-errors", "api-shape", "api-sunset", "api-routes", "tests-with-change", "said-untested", "browser-tests-run", "adr-required", "repo-health", "status-declared", "dependabot-config", "gitattributes-eol", "release-integrity", "five-second-test", "cta-label", "next-cta", "agent-readiness", "agent-surface", "north-star", "product-brief", "ice-score", "click-map", "endowment", "input-in-viewport", "stale-base", "public-env-secrets", "queue-merge-group-parity", "queue-cost-budget", "queue-main-duplicates", "queue-required-satisfiable", "sonar-patterns", "checks-green", "deploy-delivered", "change-verified", "perf-budget", "risk-history", "repeat-fix", "worker-request-budget", "mcp-server", "crawl-trap", "crawl-loop", "install-ignore-scripts", "curl-https-only", "log-injection", "workflow-checkout-safety", "os-command-path", "js-regex-backtracking", "docker-hardening", "workflow-global-install", "redundant-npm-install", "workflow-job-permissions", "bidi-chars", "html-sanitization", "model-deprecation", "llm-surface", "grasp", "worker-site-hygiene", "package-metadata", "wrangler-observability", "error-log-keeps-message", "html-a11y-basics", "debug-statements", "env-example-parity", "seo-meta", "site-files", "legal-pages", "shared-legal-pages", "menu-rows", "site-chrome", "directory-policy", "privacy-page", "hardcoded-ip", "shell-install-scripts", "cleartext-url", "insecure-random", "docker-env-secret", "public-tmp-dir", "sri-integrity", "third-party-hosts", "shared-ci", "docker-pip-binary", "workflow-pipe-to-shell", "vite-client-types", "file-url-path", "path-split", "path-outside", "event-key", "unread-page", "security-txt-expiry", "shared-files", "worker-date", "mcp-address", "house-rules", "mcp-versions", "mistake-kept", "chase-next", "program-access", "mixed-words", "main-input-autofocus", "similar-picks"];
/** Core is in guards/, a house in house/<name>/. */
export const guardDir = (n) => join(here, "..", ...(houseOf(n) ? ["house", houseOf(n)] : ["guards"]), n);
// Guards that read files get `read(file)` from here, so the same guard file runs on a checkout (node) and on
// files fetched in a browser. A caller may pass its own `read`.
export async function loadGuard(n) {
  const m = await import(pathToFileURL(join(guardDir(n), "index.mjs")).href);
  return { ...m, run: (a) => m.run({ read: (f) => readText(a.root, f), ...a }) };
}
// Guards that judge the repo as a whole, not the files a pull request touched: a link can break in an untouched
// file, and a LICENSE or a Dependabot config is never in a diff.
export const WHOLE_TREE = new Set(["mixed-words", "mcp-address", "mcp-versions", "house-rules", "api-spec", "api-errors", "api-routes", "browser-tests-run", "said-untested", "shared-files", "tests-with-change", "third-party-hosts", "dead-links", "crawl-trap", "crawl-loop", "repo-health", "dependabot-config", "gitattributes-eol", "north-star", "product-brief", "click-map", "endowment", "agent-readiness", "agent-surface", "queue-merge-group-parity", "queue-cost-budget", "queue-main-duplicates", "queue-required-satisfiable", "deploy-delivered", "mcp-server", "worker-request-budget", "llm-surface", "grasp", "worker-site-hygiene", "env-example-parity", "seo-meta", "site-files", "legal-pages", "shared-legal-pages", "menu-rows", "site-chrome", "directory-policy", "privacy-page", "shared-ci", "similar-picks"]);
/** The card of each guard, check.json next to it: its set, the guard it belongs to, its kinds and why it is here (ADR 0082). */
export const CARDS = Object.fromEntries(GUARD_NAMES.map((n) => [n, JSON.parse(readFileSync(join(guardDir(n), "check.json"), "utf8"))]));
export const cardOf = (n) => CARDS[n];
/** A check newer than ADR 0082 reports until a repository asks for more, also under "mode": "block". */
export const reportsByItself = (n) => CARDS[n]?.level === "report";
