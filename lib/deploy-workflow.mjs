// Which Worker repository gets the shared deploy (flisk-sh/.github deploy-worker.yml), and the workflow it gets
// (scripts/deploy-workflow.mjs). No I/O. When anything is unclear the repository is left alone, with the reason.
// A repository that deploys a Worker by its own safe-deploy steps is moved to the shared deploy by `migration` below, when every step is understood.
export const SHARED = "flisk-sh/.github/.github/workflows/deploy-worker.yml";
// A repository with this file keeps deploying the way it does.
export const OFF = ".github/no-auto-deploy";

const DEPLOYS = /secrets\.CLOUDFLARE_API_TOKEN|\bwrangler(?:@[\w.-]+)?[ \t]+(?:versions[ \t]+|pages[ \t]+)?deploy(?![\w:-])(?![^\n]*--dry-run)|wrangler-action|deploy-worker\.yml|safe-deploy|\b(?:bun|npm|pnpm|yarn)(?: run)? deploy\b/;
const code = (text) => text.split("\n").filter((l) => !/^\s*(#|\/\/|--)/.test(l)).join("\n");

/** True when a workflow already deploys, or reads the deploy token. */
export const deploysAlready = (workflows) => workflows.some((w) => DEPLOYS.test(code(w)));

// Every statement must be safe to run again on a live database.
const RERUNNABLE = /^(create\s+(unique\s+)?(virtual\s+)?(table|index|view|trigger)\s+if\s+not\s+exists|insert\s+or\s+ignore|pragma)\b/i;

/** Why the database part of the shared deploy (scripts/d1-apply.mjs) cannot be trusted here, or null. */
export function databaseReason({ wrangler, schema, migrations }) {
  const bindings = [...code(wrangler).matchAll(/["']?binding["']?\s*[=:]\s*["'](\w+)["'][^\[\]{}]*?database_(?:name|id)/g)].map((m) => m[1]);
  if (!/d1_databases/.test(code(wrangler))) return null;
  if (bindings.length !== 1 || bindings[0] !== "DB") return "its D1 database is not the single binding DB";
  if (migrations) return "it has migrations/, and which of them ran by hand is not recorded";
  if (!schema) return "it has a D1 database and no schema.sql";
  if (/\btrigger\b/i.test(schema)) return "schema.sql has a trigger";
  const statements = code(schema).split(";").map((s) => s.trim()).filter(Boolean);
  if (!statements.every((s) => RERUNNABLE.test(s))) return "schema.sql has a statement that is not safe to run again";
  return null;
}

/**
 * paths: every file path in the repository. pkg: parsed package.json or null. outsiders: logins that can write here
 * and cannot write to flisk-sh/gel. url: the Worker's custom domain or null.
 */
export function skipReason({ paths, pkg, outsiders, url, wrangler, schema }) {
  if (paths.includes(OFF)) return `opted out by ${OFF}`;
  if (!url) return "its Wrangler config names no custom domain";
  if (!paths.some((p) => /(\.|_)(test|spec)\.[cm]?[jt]sx?$/.test(p) && !p.includes("node_modules/"))) return "it has no tests bun test would find";
  if (pkg?.scripts?.test && !/^bun test\b/.test(pkg.scripts.test)) return "its test script is not bun test";
  if (Object.keys({ ...pkg?.dependencies, ...pkg?.devDependencies }).length) return "it has packages the shared deploy does not install";
  // A count, not names: the log of this job is public.
  if (outsiders.length) return `${outsiders.length} people who cannot push to flisk-sh/gel can write here`;
  return databaseReason({ wrangler, schema, migrations: paths.some((p) => /^migrations\/.+\.sql$/.test(p)) });
}

export const workflow = (url) => `name: Deploy

# ${url.replace("https://", "")} deploys itself on every push to main. The steps are shared: flisk-sh/.github deploy-worker.yml.
# flisk-sh/secrets makes and replaces CLOUDFLARE_API_TOKEN, and starts this after it stores a new one.
on:
  push:
    branches: [main]
  workflow_dispatch:
  # flisk-sh/secrets starts this after it stores a new token (ADR-0028)
  repository_dispatch:
    types: [deploy-token-rotated]

permissions:
  contents: read

jobs:
  deploy:
    uses: ${SHARED}@main
    with:
      url: ${url}
    secrets:
      CLOUDFLARE_API_TOKEN: \${{ secrets.CLOUDFLARE_API_TOKEN }}
      CLOUDFLARE_ACCOUNT_ID: \${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
`;

// ---- A workflow that deploys a Worker by its own steps becomes a call to the shared deploy -----------------------------------
// Only a workflow whose every step this file understands is rewritten. Anything else is left to a person, with the reason.
// Words, not one pattern with repeats inside repeats: an odd workflow cannot make these slow.
const words = (cmd) => String(cmd).trim().split(/\s+/).filter(Boolean);
const flag = (w) => /^--?[\w-]+(?:=\S+)?$/.test(w);
const WORKER_CMD = { test: (cmd) => {
  const w = words(cmd);
  if (/^(?:npx|bunx)$/.test(w[0] ?? "")) w.shift();
  while (w.length && flag(w[0])) w.shift();
  return w.length === 2 && /^wrangler(?:@[\w.-]+)?$/.test(w[0]) && w[1] === "deploy";
} };
// A line that only checks the token is there: the shared deploy makes the same check.
const tokenCheck = (line) => /CLOUDFLARE_API_TOKEN/.test(line) && /exit 1/.test(line) && !/\b(?:curl|wrangler|bun|bunx|npm|npx|node|git)\b/.test(line);
// `curl ... --fail ... https://host/path` and nothing else on the line: the same check as a "<path> 200" line of the live check.
const healthPath = (run, host) => {
  if (run.includes("\n") || /[;&|<>`$()]/.test(run)) return null;
  const w = words(run);
  if (w[0] !== "curl" || !w.some((x) => x === "--fail" || x === "-f" || /^-[a-zA-Z]*f[a-zA-Z]*$/.test(x))) return null;
  const urls = w.filter((x) => /^https?:\/\//.test(x));
  if (urls.length !== 1) return null;
  let u;
  try { u = new URL(urls[0]); } catch { return null; }
  return u.protocol === "https:" && u.host === host && !u.search && /^\/[\w./-]*$/.test(u.pathname) ? u.pathname : null;
};
const INSTALL = { test: (cmd) => {
  const w = words(cmd);
  const head = `${w[0] ?? ""} ${w[1] ?? ""}`;
  return /^(?:bun install|bun i|npm ci|npm install|npm i|pnpm install|yarn install)$/.test(head) && w.slice(2).every(flag);
} };
const TEST = /^(?:bun test|bun run test|npm test|npm run test)$/;
const TOP_KEYS = new Set(["name", "run-name", "on", "permissions", "concurrency"]);
const JOB_KEYS = new Set(["name", "if", "env", "runs-on", "timeout-minutes", "permissions", "environment", "steps"]);
const TOKENS = ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"];
const STEP_KEYS = new Set(["name", "id", "uses", "run", "with", "env"]);
const SAFE_DEPLOY = /^flisk-sh\/\.github\/actions\/safe-deploy@/;
const quote = (s) => JSON.stringify(String(s));
const block = (text, pad) => text.split("\n").map((l) => (l ? pad + l : l)).join("\n");

/**
 * text: one workflow file. parse: a YAML reader (lib/yaml-lite.mjs parseYaml). Returns null when the file has no Worker deployed
 * by its own safe-deploy step (nothing to do), { reason } when it does and cannot be rewritten safely, or { text, url, notes }.
 */
export function migration(text, parse) {
  let doc;
  try { doc = parse(text); } catch { return /safe-deploy/.test(text) ? { reason: "its workflow uses YAML this tool cannot read" } : null; }
  const jobs = doc?.jobs && typeof doc.jobs === "object" ? Object.entries(doc.jobs) : [];
  const own = (job) => (Array.isArray(job?.steps) ? job.steps : []).some((s) => SAFE_DEPLOY.test(String(s?.uses ?? "")) && /\bwrangler(@[\w.-]+)?\s+deploy\b/.test(String(s?.with?.deploy ?? "")));
  if (!jobs.some(([, job]) => own(job))) return null;
  if (jobs.length !== 1) return { reason: "its deploy workflow has other jobs" };
  const [id, job] = jobs[0];
  const stray = Object.keys(doc).find((k) => !TOP_KEYS.has(k) && k !== "jobs");
  if (stray) return { reason: `its workflow sets ${stray} at the top` };
  const odd = Object.keys(job).find((k) => !JOB_KEYS.has(k));
  if (odd) return { reason: `its job uses ${odd}` };
  if (job.permissions && JSON.stringify(job.permissions) !== JSON.stringify({ contents: "read" })) return { reason: "its job asks for more than read access" };
  if (job.environment != null && (typeof job.environment !== "string" || /[\s${}]/.test(job.environment))) return { reason: "its environment is not a plain name" };
  if (job.env && Object.keys(job.env).some((k) => !TOKENS.includes(k))) return { reason: "its job sets other environment variables" };
  if (job.if != null && (typeof job.if !== "string" || /\b(?:secrets|inputs|vars)\./.test(job.if) ))  return { reason: "its job condition reads more than the event" };
  const cond = job.if == null ? null : job.if.replace(/\s*\n\s*/g, " ").trim();
  const jobsAt = text.search(/^jobs:\s*$/m);
  if (jobsAt < 0) return { reason: "its jobs are not written as a plain block" };

  let url = null, checks = "", directory = ".", bun = null, test = null, deploy = false;
  const build = [], after = [];
  for (const step of job.steps) {
    const stranger = Object.keys(step).find((k) => !STEP_KEYS.has(k));
    if (stranger) return { reason: `a step uses ${stranger}` };
    const uses = String(step.uses ?? "");
    if (/^actions\/checkout@/.test(uses)) {
      const odd = Object.keys(step.with ?? {}).find((k) => !["ref", "persist-credentials"].includes(k));
      if (odd) return { reason: `its checkout sets ${odd}` };
      continue;
    }
    if (/^oven-sh\/setup-bun@/.test(uses)) { const v = step.with?.["bun-version"]; if (v && /^\d+\.\d+\.\d+$/.test(String(v))) bun = String(v); else if (v) return { reason: "its bun version is not a fixed number" }; continue; }
    if (SAFE_DEPLOY.test(uses)) {
      if (deploy) return { reason: "it deploys twice" };
      deploy = true;
      const w = step.with ?? {};
      const extra = Object.keys(w).find((k) => !["url", "deploy", "wrangler", "checks", "working-directory"].includes(k));
      if (extra) return { reason: `its deploy step sets ${extra}` };
      const cmd = String(w.deploy ?? "").split("\n").map((l) => l.trim()).filter((l) => l && !tokenCheck(l));
      if (cmd.length !== 1 || !WORKER_CMD.test(cmd[0])) return { reason: "its deploy command is not a plain wrangler deploy" };
      const envKeys = Object.keys(step.env ?? {}).filter((k) => !["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"].includes(k));
      if (envKeys.length) return { reason: "its deploy step sets other environment variables" };
      if (!/^https:\/\/[\w.-]+\/?$/.test(String(w.url ?? ""))) return { reason: "its live address is not a plain https address" };
      url = String(w.url).replace(/\/$/, "");
      checks = String(w.checks ?? "");
      directory = String(w["working-directory"] ?? ".");
      if (!/^[\w./-]+$/.test(directory) || directory.includes("..") || directory.startsWith("/")) return { reason: "its working directory is not a plain relative path" };
      continue;
    }
    if (uses) return { reason: `a step uses ${uses.split("@")[0]}` };
    if (deploy) {
      // The live check of the shared deploy runs it before the deploy counts, and rolls back when it fails.
      const path = !uses && !(step.env && Object.keys(step.env).length) ? healthPath(String(step.run ?? "").trim(), new URL(url).host) : null;
      if (!path) return { reason: "a step runs after the deploy" };
      after.push(path);
      continue;
    }
    if (step.env && Object.keys(step.env).length) return { reason: "a step sets environment variables" };
    const run = String(step.run ?? "").trim();
    if (!run) return { reason: "a step has nothing to run" };
    if (run.split("\n").every((l) => INSTALL.test(l.trim()))) continue;
    if (TEST.test(run)) { continue; }
    // A check that the token is there: the shared deploy makes the same check.
    if (tokenCheck(run)) continue;
    if (/\bwrangler\b[^\n]*\bdeploy\b/.test(run) || /secrets\./.test(run)) return { reason: "a step deploys or reads a secret by itself" };
    build.push(run);
  }
  if (!deploy) return { reason: "it has no deploy step" };
  const lines = [];
  lines.push("jobs:", `  ${id}:`);
  if (cond) lines.push(`    if: ${quote(cond)}`);
  lines.push(`    uses: ${SHARED}@main`, "    with:", `      url: ${url}`);
  if (after.length) checks = [checks.trim() || "/ 200", ...after.filter((p) => p !== "/").map((p) => `${p} 200`)].join("\n");
  if (checks.trim()) lines.push("      checks: |", block(checks.trim(), "        "));
  if (directory !== ".") lines.push(`      directory: ${quote(directory)}`);
  if (build.length) lines.push("      build: |", block(build.join("\n"), "        "));
  if (bun) lines.push(`      bun_version: ${quote(bun)}`);
  if (job.environment) lines.push(`      environment: ${job.environment}`);
  lines.push("      database: false", "    secrets:", "      CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}", "      CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}", "");
  const notes = [
    "the shared deploy always checks out the newest commit of the default branch, not the commit that started the run",
    "the shared deploy installs the packages and runs the repository's tests before it deploys",
    `\`database: false\` keeps the database as it is: nothing here applies schema.sql or migrations/`,
  ];
  return { text: `${text.slice(0, jobsAt)}${lines.join("\n")}`, url, notes };
}
