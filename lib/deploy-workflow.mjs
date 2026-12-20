// Which Worker repository gets the shared deploy (flisk-sh/.github deploy-worker.yml), and the workflow it gets
// (scripts/deploy-workflow.mjs). No I/O. When anything is unclear the repository is left alone, with the reason.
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
