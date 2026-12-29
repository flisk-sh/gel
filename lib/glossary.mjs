// Reads the words of a project from its glossary. No node imports: guards use it, and guards also run in a browser (ADR 0004).
//
//   **Team**:
//   People who share sites.
//   _Avoid_: organization, tenant, `org_`
//   _Except_: GitHub organization, githubOrgId

/** Where a glossary lives, at the root or in docs/. */
export const isGlossary = (f) => /^(?:docs\/)?glossary\.md$/i.test(f);

const TERM = /^\s*(?:[-*]\s+)?\*\*([^*]+)\*\*/;
const LISTS = /_(Avoid|Except)_\s*:/;

/**
 * Pure: "a, b (a note, with a comma), `c`" as ["a", "`c`"]. A word with a note is wrong in one meaning only, and a program can't tell which
 * one it has before it: that word is for people. So is a quoted sentence.
 */
export function words(list) {
  let bare = "", depth = 0;
  for (const c of list) {
    if (c === "(") { if (!depth++) bare += "()"; }
    else if (c === ")") depth = Math.max(0, depth - 1);
    else if (!depth) bare += c;
  }
  return bare.split(/[,;]/).map((w) => w.trim().replace(/\.$/, "")).filter((w) => /^(?:`[\w-]+`|[\p{L}\d][\p{L}\d '-]*)$/u.test(w));
}

/** Pure: the terms that name words to avoid, as [{ term, avoid, except }]. */
export function parseGlossary(text) {
  const out = [];
  let now = null;
  for (const line of String(text ?? "").split(/\r?\n/)) {
    if (/^#{1,6}\s/.test(line)) now = null;
    const m = TERM.exec(line);
    if (m) out.push(now = { term: m[1].trim().replace(/:$/, ""), avoid: [], except: [] });
    const cut = line.split(LISTS); // what stands before the first list, then a kind and its list, again and again
    if (now) for (let i = 1; i < cut.length; i += 2) now[cut[i].toLowerCase()].push(...words(cut[i + 1]));
  }
  return out.filter((t) => t.avoid.length);
}

const key = (term) => term.replaceAll("`", "").toLowerCase();

/** Pure: the shared terms and those of the repository. The shared one wins: a repository only adds words of its own, and exceptions. */
export function joinGlossaries(shared, own) {
  const mine = new Map(own.map((t) => [key(t.term), t]));
  const taken = new Set(shared.map((t) => key(t.term)));
  return [...shared.map((t) => ({ ...t, except: [...(t.except ?? []), ...(mine.get(key(t.term))?.except ?? [])] })), ...own.filter((t) => !taken.has(key(t.term)))];
}
