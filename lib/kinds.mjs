// What kind of project this is, so a guard with nothing to look at says "does not apply" and not "pass" (ADR 0082, part 2).
// No node imports: this also runs in a browser. The list is closed: a new kind needs an ADR.
import { isGlossary } from "./glossary.mjs";
import { findApi } from "./api-file.mjs";
import { isMigration } from "../guards/migrations-append-only/index.mjs";
import { MCP_ROUTE, served } from "../guards/mcp-server/index.mjs";

const TEST = /(?:(?:^|\/)(?:node_modules|tests?|__tests__|fixtures?|testdata)\/)|(?:\.(?:test|spec)\.[a-z]+$)/;
const JS = /\.(?:[cm]?[jt]s|[jt]sx|vue|svelte|astro)$/;
const WORKFLOW = /^\.github\/workflows\/[^/]+\.ya?ml$/;
const CI_FILE = /^\.github\/(?:workflows|actions)\/.+\.ya?ml$|(^|\/)action\.ya?ml$/;
const MODEL_FILE = /\.(?:[cm]?[jt]sx?|py|json|ya?ml|toml)$/;
const MODEL = /\bAI\.run\s*\(|chat\/completions|api\.(?:openai|anthropic|mistral)\.com|generativelanguage\.googleapis|["'`]\/v1\/messages|["'`]@anthropic-ai\/|["'`](?:@cf\/|claude-|gpt-|gemini-)|(?:from|import)\s+(?:openai|anthropic)\b|:\s*(?:@cf\/|claude-|gpt-|gemini-)/;
const MCP_SDK = /["'`]@modelcontextprotocol\/(?:sdk|server)/;
const SITE_FILE = /\.(?:html?|css)$|(^|\/)(?:llms(?:-full)?\.txt|robots\.txt|\.well-known\/.+)$/i;
const PAGE = /<!doctype html|<html[\s>]|<(?:head|body)\b/i;
const DEPLOY = /\bwrangler\b|deploy|publish|\bgh\s+release\b|action-gh-release|goreleaser|\bdocker\s+push\b/i;

const shellLine = (l) => l.startsWith("#!") && /\b(?:ba|da|z)?sh\b/.test(l);

/** Each kind and how GEL sees it: ({ files, read, ctx, changes }) => boolean. `files` is the whole repository, not the diff. */
export const KINDS = {
  any: () => true,
  "own-house": ({ files }) => files.includes("docs/house.json"),
  glossary: ({ files, ctx }) => Boolean(ctx.glossary) || files.some(isGlossary),
  "pull-request": ({ changes, ctx }) => Boolean(changes) || Boolean(ctx.claim) || ctx.statuses?.length > 0 || ctx.checkRuns?.length > 0 || Array.isArray(ctx.baseMoved),
  workflows: ({ files }) => files.some((f) => CI_FILE.test(f)),
  js: ({ files }) => files.some((f) => JS.test(f)),
  // a script in bin/ or scripts/ often has no ending, only a first line
  shell: ({ files, read }) => files.some((f) => /\.(?:sh|bash)$/.test(f) || (!f.split("/").pop().includes(".") && shellLine((read(f) ?? "").split("\n", 1)[0]))),
  docker: ({ files }) => files.some((f) => /(^|\/)(?:Dockerfile|Containerfile)(?:\.[\w.-]+)?$|\.dockerfile$/i.test(f)),
  package: ({ files }) => files.some((f) => /(^|\/)package\.json$/.test(f)),
  database: ({ files, changes }) => files.some(isMigration) || (changes ?? []).some((c) => isMigration(c.from ?? c.file)),
  api: ({ files, read, changes }) => [...files, ...(changes ?? []).map((c) => c.from ?? c.file)].some((f) => /(^|\/)(?:openapi|swagger)[^/]*\.(?:json|ya?ml)$/i.test(f)) || findApi(files, read) !== undefined,
  // pages as files, what a site publishes next to them, or a page that code sends
  site: ({ files, read }) => files.some((f) => SITE_FILE.test(f) && !TEST.test(f)) || files.some((f) => JS.test(f) && !TEST.test(f) && PAGE.test(read(f) ?? "")),
  worker: ({ files }) => files.some((f) => /(^|\/)wrangler\.(?:toml|jsonc?)$/.test(f)),
  mcp: ({ files, read }) => files.some((f) => !TEST.test(f) && ((JS.test(f) && MCP_ROUTE.test(served(read(f) ?? ""))) || (/(^|\/)package\.json$/.test(f) && MCP_SDK.test(read(f) ?? "")))),
  ai: ({ files, read }) => files.some((f) => MODEL_FILE.test(f) && !TEST.test(f) && MODEL.test(read(f) ?? "")),
  plugin: ({ files }) => files.some((f) => /(^|\/)\.claude-plugin\/plugin\.json$/.test(f)),
  release: ({ files, read, ctx }) => Boolean(ctx.release) || ctx.deployRuns?.length > 0 || files.some((f) => WORKFLOW.test(f) && DEPLOY.test(read(f) ?? "")),
  "merge-queue": ({ files, read, ctx }) => Boolean(ctx.queue) || files.some((f) => WORKFLOW.test(f) && /\bmerge_group\b/.test(read(f) ?? "")),
};

/** A look at one repository. Each kind is worked out once, and only when a guard asks for it. */
export function kindsOf({ files, read, ctx = {}, changes = null }) {
  const texts = new Map();
  const once = (f) => { if (!texts.has(f)) texts.set(f, read(f)); return texts.get(f); };
  const seen = new Map();
  const has = (kind) => {
    if (!Object.hasOwn(KINDS, kind)) throw new Error(`unknown kind "${kind}"`);
    if (!seen.has(kind)) {
      let is = true; // a look that fails says nothing about the project, so the guard keeps its pass
      try { is = Boolean(KINDS[kind]({ files, read: once, ctx, changes })); } catch { /* an odd file must not stop the run */ }
      seen.set(kind, is);
    }
    return seen.get(kind);
  };
  return { has, list: () => Object.keys(KINDS).filter(has) };
}

/**
 * Does a guard have anything to look at here? `card` is its check.json.
 * - One of its kinds is enough. `pull-request` next to others means both: it compares, and there must be something of the other kind.
 * - Without every key of `needs` in docs/gel.json it does not apply: there is nothing to compare with.
 * - A key of `settings` in docs/gel.json makes it apply whatever the files say; with `optIn` nothing else does.
 */
export function appliesTo(card, kinds, cfg = {}) {
  if (card.needs?.some((k) => cfg[k] == null)) return false;
  if (card.settings?.some((k) => cfg[k] != null)) return !card.kinds.includes("pull-request") || kinds.has("pull-request");
  if (card.optIn) return false;
  const others = card.kinds.filter((k) => k !== "pull-request");
  if (others.length < card.kinds.length && !kinds.has("pull-request")) return false;
  return !others.length || others.some((k) => kinds.has(k));
}
