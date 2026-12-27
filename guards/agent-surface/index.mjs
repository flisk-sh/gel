// agent-surface: the files an agent reads before it trusts or integrates with a site must exist and carry what
// the agent needs. Offline; whole tree. Every check is evidence-gated: it only judges what the site already
// publishes, so a repo with no JSON-LD and no site is never nagged. How an API is described is for the api checks (ADR 0082, part 5).
// The rules follow the public Is Agentic readiness checks:
//   - an Organization in JSON-LD needs contactPoint (contactType + email) and an address (PostalAddress);
//   - llms.txt names the jobs the site is right for ("When to use");
//   - code that serves text/markdown must vary on Accept and answer 404s in Markdown;
//   - /about, /contact and /privacy carry at least 500 characters so an agent can verify the business.
import { isBuild, sources } from "../../lib/api-file.mjs";

export const name = "agent-surface";

const isTest = (f) => /(^|\/)(?:tests?|__tests__|node_modules|dist)\//.test(f) || /\.(?:test|spec)\./.test(f);
const isSupport = (f) => /(^|\/)(?:tests?|__tests__|node_modules|dist|scripts|bench|examples?)\//.test(f) || /\.(?:test|spec)\./.test(f);
const TRUST = {
  about: /(^|\/)about(?:[-_]us)?(?:\.(?:html?|md|mdx)|\/index\.html?)$/i,
  contact: /(^|\/)contact(?:[-_]us)?(?:\.(?:html?|md|mdx)|\/index\.html?)$/i,
  // an upper-case PRIVACY.md is the repo's own document (GEL writes one for a Worker), not a page the site serves
  privacy: /(^|\/)privacy(?:[-_]policy)?(?:\.(?:html?|md|mdx)|\/index\.html?)$/i,
};

const visibleText = (text) =>
  String(text ?? "")
    .replace(/^---[\s\S]*?---\s*/, "")
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .split("<").map((part, i) => (!i ? part : /^[\s\d=-]/.test(part) ? "<" + part : " " + part.slice(part.indexOf(">") + 1))).join("")
    .replace(/\s+/g, " ")
    .trim();

const isType = (node, type) => [node?.["@type"]].flat().includes(type);
const nodes = (v) => [v].flat().filter((n) => n && typeof n === "object");
// An `@id` with nothing but a type beside it points at a node that is described elsewhere.
const isReference = (n) => typeof n["@id"] === "string" && Object.keys(n).every((k) => k === "@id" || k === "@type");

// What the Organizations of one JSON-LD block miss: { contact, address }. Only an Organization that is the entity counts (the
// block's own type, or a node of @graph): an Article's publisher is one too, and says nothing about the site.
function organizationGaps(block) {
  let data;
  try { data = JSON.parse(block); } catch {
    // a template (Liquid, Nunjucks) is no JSON yet, so only its text can be judged
    const topType = (block.match(/"@type"\s*:\s*"([^"]+)"/) || [])[1] || "";
    if (topType !== "Organization" && !(/"@graph"/.test(block) && /"Organization"/.test(block))) return {};
    return { contact: !/"contactPoint"/.test(block), address: !/"PostalAddress"/.test(block) && !/"address"/.test(block) };
  }
  const byId = new Map(); // nodes with one @id are one Organization, each with part of its fields
  for (const n of nodes(data).flatMap((top) => [top, ...nodes(top["@graph"])]).filter((x) => isType(x, "Organization") && !isReference(x))) {
    const id = n["@id"] ?? n;
    byId.set(id, { ...byId.get(id), ...n });
  }
  const orgs = [...byId.values()];
  return {
    contact: orgs.some((o) => !nodes(o.contactPoint).some((c) => isReference(c) || (c.contactType && c.email))),
    address: orgs.some((o) => !nodes(o.address).some((a) => isReference(a) || isType(a, "PostalAddress"))),
  };
}

export function run({ files, read }) {
  const findings = [];
  const seen = new Set();
  const add = (file, message) => {
    const key = file + "|" + message;
    if (seen.has(key)) return;
    seen.add(key);
    findings.push({ file, line: 1, message });
  };
  const src = sources(files);
  const page = files.filter((f) => /\.(?:html?|liquid|njk)$/i.test(f) && !isTest(f) && !isBuild(f));

  // 1. An Organization in JSON-LD needs a contact and an address, or an agent cannot verify the business.
  for (const f of page) {
    const text = read(f) ?? "";
    for (const m of text.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script\b[^>]*>/gi)) {
      const gaps = organizationGaps(m[1]);
      if (gaps.contact) add(f, "Organization JSON-LD has no contactPoint (contactType and email): agents cannot verify how to reach the business");
      if (gaps.address) add(f, "Organization JSON-LD has no address (PostalAddress): agents cannot verify the business");
    }
  }

  // 2. llms.txt must say when to use the site, in words specific to the jobs it is right for. A stub under 200
  //    characters has nothing to guide with, so it is left alone.
  for (const f of files.filter((x) => /(^|\/)llms\.txt$/.test(x) && !isBuild(x))) {
    const text = read(f) ?? "";
    if (text.trim().length < 200) continue;
    if (!/^#{1,3}\s+when to use\b/im.test(text)) add(f, "has no 'When to use' section: name the jobs this site is the right tool for, and how an agent should call it");
  }

  // 3. Code that serves text/markdown must vary on Accept and answer 404s in Markdown, or a cache can hand the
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

  // 4. The trust pages an agent checks must carry real text: at least 500 characters each, and /about when the
  //    site publishes contact or privacy pages at all.
  const trust = {};
  for (const [kind, re] of Object.entries(TRUST)) {
    const found = files.filter((x) => !isBuild(x) && !isSupport(x) && re.test(x) && !/(^|\/)PRIVACY\.md$/.test(x) && !/<!--\s*gel:privacy-page /.test(read(x) ?? ""));
    trust[kind] = found[0];
    for (const f of found) {
      const chars = visibleText(read(f)).length;
      if (chars < 500) add(f, `is ${chars} characters of text; agents want at least 500 to verify the business`);
    }
  }
  if (!trust.about && (trust.contact || trust.privacy)) {
    add(trust.contact || trust.privacy, "has no /about page: agents check it to verify who is behind the site");
  }

  return { pass: findings.length === 0, findings };
}
