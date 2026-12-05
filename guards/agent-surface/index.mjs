// agent-surface: the files an agent reads before it trusts or integrates with a site must exist and carry what
// the agent needs. Offline; whole tree. Every check is evidence-gated: it only judges what the site already
// publishes, so a repo with no API, no JSON-LD and no site is never nagged.
// The rules follow the public Is Agentic readiness checks:
//   - a published OpenAPI spec must be self-describing (operationId, description, responses on every operation),
//     and an API route with no spec telling agents anything is a gap;
//   - an Organization in JSON-LD needs contactPoint (contactType + email) and an address (PostalAddress);
//   - llms.txt names the jobs the site is right for ("When to use");
//   - code that serves text/markdown must vary on Accept and answer 404s in Markdown;
//   - API errors carry a machine-readable code and hint;
//   - /about, /contact and /privacy carry at least 500 characters so an agent can verify the business.
export const name = "agent-surface";

const SRC = /\.(?:m?[jt]s|[jt]sx)$/;
const isTest = (f) => /(^|\/)(?:tests?|__tests__|node_modules|dist)\//.test(f) || /\.(?:test|spec)\./.test(f);
// Bench and example scripts call APIs; they do not route one.
const isSupport = (f) => /(^|\/)(?:tests?|__tests__|node_modules|dist|scripts|bench|examples?)\//.test(f) || /\.(?:test|spec)\./.test(f);
// Build output repeats the source; judging it would report every finding once per built page.
const isBuild = (f) => /(^|\/)(?:_site|dist|build|coverage|vendor|node_modules)\//.test(f);
const METHODS = ["get", "put", "post", "delete", "options", "head", "patch", "trace"];
// A source file that routes /v1/... or /api/... is an API a client program calls. /mcp is left to agent-readiness.
const API_ROUTE = /["'`]\/(?:v\d+|api)\//;
const TRUST = {
  about: /(^|\/)about(?:[-_]us)?(?:\.(?:html?|md|mdx)|\/index\.html?)$/i,
  contact: /(^|\/)contact(?:[-_]us)?(?:\.(?:html?|md|mdx)|\/index\.html?)$/i,
  privacy: /(^|\/)privacy(?:[-_]policy)?(?:\.(?:html?|md|mdx)|\/index\.html?)$/i,
};

const visibleText = (text) =>
  String(text ?? "")
    .replace(/^---[\s\S]*?---\s*/, "")
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export function run({ files, read }) {
  const findings = [];
  const seen = new Set();
  const add = (file, message) => {
    const key = file + "|" + message;
    if (seen.has(key)) return;
    seen.add(key);
    findings.push({ file, line: 1, message });
  };
  const src = files.filter((f) => SRC.test(f) && !isTest(f));
  const page = files.filter((f) => /\.(?:html?|liquid|njk)$/i.test(f) && !isTest(f) && !isBuild(f));

  // 1. A published OpenAPI spec must be self-describing: every operation needs an operationId, a description
  //    and responses, or an agent cannot turn it into a function call.
  const specs = files.filter((f) => /(^|\/)(openapi|swagger)\.json$/i.test(f) && !isBuild(f));
  for (const f of specs) {
    const text = read(f);
    if (text === null) continue;
    let spec;
    try { spec = JSON.parse(text); } catch { add(f, "is not valid JSON: agents cannot read the API description"); continue; }
    const paths = spec && typeof spec === "object" && spec.paths && typeof spec.paths === "object" ? spec.paths : {};
    for (const [p, ops] of Object.entries(paths)) {
      if (!ops || typeof ops !== "object") continue;
      for (const m of METHODS) {
        const op = ops[m];
        if (!op || typeof op !== "object") continue;
        const where = `${m.toUpperCase()} ${p}`;
        if (!op.operationId) add(f, `operation ${where} has no operationId: LLM function calling needs one per operation`);
        if (!op.description && !op.summary) add(f, `operation ${where} has no description or summary: an agent cannot tell what it does`);
        if (!op.responses || !Object.keys(op.responses).length) add(f, `operation ${where} has no responses: an agent cannot see what comes back`);
      }
    }
  }
  // An API in code with no spec anywhere counts the published spec however the site serves it: a static file,
  // a link from llms.txt, or a route that serves openapi.json from source (fleet builds it in src/openapi.js).
  const llms = files.filter((f) => /(^|\/)llms(?:-full)?\.txt$/.test(f) && !isBuild(f));
  const linksSpec = llms.some((f) => /openapi|swagger/i.test(read(f) ?? ""))
    || src.some((f) => /\bopenapi\b/i.test(read(f) ?? ""));
  if (!specs.length && !linksSpec) {
    const api = files.filter((f) => SRC.test(f) && !isSupport(f)).find((f) => API_ROUTE.test(read(f) ?? ""));
    if (api) add(api, "routes an API but publishes no OpenAPI spec (openapi.json) and llms.txt does not link one: agents cannot discover the API surface");
  }

  // 2. An Organization in JSON-LD needs a contact and an address, or an agent cannot verify the business.
  for (const f of page) {
    const text = read(f) ?? "";
    for (const m of text.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
      const block = m[1];
      // Only a block where the Organization is the entity (its own type, or a node in @graph); an Article's
      // publisher is an Organization too, and its missing contact fields say nothing about the site.
      const topType = (block.match(/"@type"\s*:\s*"([^"]+)"/) || [])[1] || "";
      const isEntity = topType === "Organization" || /"@graph"/.test(block);
      if (!isEntity || !/Organization/.test(block)) continue;
      if (!/"contactPoint"/.test(block)) add(f, "Organization JSON-LD has no contactPoint (contactType and email): agents cannot verify how to reach the business");
      if (!/"PostalAddress"/.test(block) && !/"address"/.test(block)) add(f, "Organization JSON-LD has no address (PostalAddress): agents cannot verify the business");
    }
  }

  // 3. llms.txt must say when to use the site, in words specific to the jobs it is right for. A stub under 200
  //    characters has nothing to guide with, so it is left alone.
  for (const f of files.filter((x) => /(^|\/)llms\.txt$/.test(x) && !isBuild(x))) {
    const text = read(f) ?? "";
    if (text.trim().length < 200) continue;
    if (!/^#{1,3}\s+when to use\b/im.test(text)) add(f, "has no 'When to use' section: name the jobs this site is the right tool for, and how an agent should call it");
  }

  // 4. Code that serves text/markdown must vary on Accept and answer 404s in Markdown, or a cache can hand the
  //    Markdown body to a browser and a missing page still comes back as HTML.
  const mdFile = src.find((f) => /text\/markdown/i.test(read(f) ?? ""));
  if (mdFile) {
    const varies = src.some((f) => {
      const t = read(f) ?? "";
      return /vary/i.test(t) && /accept/i.test(t);
    });
    if (!varies) add(mdFile, "serves text/markdown but sets no Vary: Accept: a cache can hand the Markdown body to a browser");
    const markdown404 = src.some((f) => {
      const t = read(f) ?? "";
      return /\b404\b/.test(t) && /markdown/i.test(t);
    });
    if (!markdown404) add(mdFile, "serves text/markdown but has no Markdown 404 branch: a missing page still comes back as HTML");
  }

  // 5. API errors must carry a machine-readable code and a hint, so an agent can act on them.
  const apiFile = files.filter((f) => SRC.test(f) && !isSupport(f)).find((f) => API_ROUTE.test(read(f) ?? ""));
  if (apiFile) {
    const structured = src.some((f) => {
      const t = read(f) ?? "";
      return /\bcode\s*:\s*["'][a-z0-9_]+["']/i.test(t) && /\bhint\s*:/i.test(t);
    });
    if (!structured) add(apiFile, "API errors carry no machine-readable code and hint: an agent cannot tell a bad request from a missing page");
  }

  // 6. The trust pages an agent checks must carry real text: at least 500 characters each, and /about when the
  //    site publishes contact or privacy pages at all.
  const trust = {};
  for (const [kind, re] of Object.entries(TRUST)) {
    const f = files.find((x) => !isBuild(x) && !isSupport(x) && re.test(x));
    if (!f) continue;
    trust[kind] = f;
    const chars = visibleText(read(f)).length;
    if (chars < 500) add(f, `is ${chars} characters of text; agents want at least 500 to verify the business`);
  }
  if (!trust.about && (trust.contact || trust.privacy)) {
    add(trust.contact || trust.privacy, "has no /about page: agents check it to verify who is behind the site");
  }

  return { pass: findings.length === 0, findings };
}
