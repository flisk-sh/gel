// Producer: every product repo's AGENTS.md points an agent to the org's product, design and security principles and to the shared glossary, which are
// written once in flisk-sh/.github (its docs/adr/0008). Only the text between the two markers is GEL's; the rest of the file
// stays as people wrote it. docs/batch-branch.md, lib/batch/plan.mjs for the interface.
export const HOME = "flisk-sh/.github";
export const DOCS = ["docs/PRODUCT.md", "docs/DESIGN.md", "docs/SECURITY.md", "docs/GLOSSARY.md"];
export const TITLE = "docs(agents): point to the Flisk principles";

const START = "<!-- gel:principles:start -->", END = "<!-- gel:principles:end -->";
const url = (path) => `https://github.com/${HOME}/blob/main/${path}`;

export const BLOCK = `${START}
## Flisk principles

These hold for every Flisk repository. This repository's own documents win where they differ.

- Before you change what a person sees, or decide what to build: [product principles](${url(DOCS[0])}) and [design principles](${url(DOCS[1])}).
- Before you add or change what a person can do on a product: [a program can do it too](${url(DOCS[0])}#a-program-can-use-it-too), through one main way in (a script tag or SDK, an HTTP API, or MCP, chosen by who uses it), or with a written reason why not.
- Before you add or judge a security measure: the [threat model](${url(DOCS[2])}). It says what we accept, too.
- Before you name a thing, in code or on a page: the [shared glossary](${url(DOCS[3])}). One thing has one word in every repository, and here the shared word wins over a repository's own.
- Before you open a pull request: run \`/code-review\` on the change and check the result in the running product ([why](${url("docs/adr/0009-claude-reviews-and-the-merge-job-approves.md")})).
- A pull request that fixes a bug names the kind of mistake and what keeps it away, each on a line of its own in its description: \`Mistake: list-read-one-page\` and \`Keeps: rule unread-page\`. The second time a kind is seen, a test of one case is not enough ([why](https://github.com/flisk-sh/gel/blob/main/docs/adr/0105-a-fix-says-what-keeps-its-mistake-away.md)).
- A pull request that waits for the owner stays a draft and says for what, on a line of its own in its description: \`Waits for: the owner, to say if it goes live\`. Without that line it counts as forgotten after three hours ([why](https://github.com/flisk-sh/gel/blob/main/docs/adr/0057-a-draft-that-waits-for-the-owner-is-told-from-a-forgotten-one.md)).

GEL writes this block. Change it [in flisk-sh/gel](https://github.com/flisk-sh/gel/blob/main/lib/batch/principles.mjs).
${END}`;

// People copy these into their own projects, where our principles do not belong.
export const isCopied = (name) => /(^|-)(template|starter|example|examples|demo|demos|labs)(-|$)/.test(name);

/** Pure: AGENTS.md with the current block, or null when it has it. Throws when a marker is alone, so no text is lost. */
export function withBlock(text) {
  if (text == null || !text.trim()) return `# AGENTS.md\n\n${BLOCK}\n`;
  const from = text.indexOf(START), to = text.indexOf(END);
  if (from < 0 && to < 0) return `${text.trimEnd()}\n\n${BLOCK}\n`;
  if (from < 0 || to < from) throw new Error("AGENTS.md has one principles marker without the other");
  const next = text.slice(0, from) + BLOCK + text.slice(to + END.length);
  return next === text ? null : next;
}

const archived = (gelJson) => { try { return JSON.parse(gelJson ?? "{}").status === "archived"; } catch { return false; } };

export default {
  name: "principles",
  title: TITLE,
  gelOnly: false,
  due: () => true,
  // A document that is not there yet is an error here, which leaves the producer out of the run: no repo gets a dead link.
  setup: ({ api }) => { for (const path of DOCS) api(`repos/${HOME}/contents/${path}`); return {}; },
  plan({ repo, read, fork, isPrivate, tree }) {
    if (isPrivate) return { skip: "a private repo" };
    if (fork) return { skip: "a fork" };
    if (isCopied(repo.split("/")[1])) return { skip: "people copy this repo into their own project" };
    if (read(".github/workflows/gel.yml") == null) return { skip: "does not run GEL" };
    if (archived(read("docs/gel.json"))) return { skip: "archived" };
    const now = read("AGENTS.md");
    const content = withBlock(now);
    if (!content) return { skip: "the block is current" };
    // GitHub reads through a symlink, so only its mode tells. Writing here would replace the link with a copy.
    if (now != null && tree().tree.some((f) => f.path === "AGENTS.md" && f.mode === "120000")) return { skip: "AGENTS.md is a link to another file" };
    return {
      files: [{ path: "AGENTS.md", content }], label: "principles", notes: now == null ? ["AGENTS.md (new file)"] : [],
      body: `Points agents to the [product](${url(DOCS[0])}), [design](${url(DOCS[1])}) and [security](${url(DOCS[2])}) principles and the [glossary](${url(DOCS[3])}) every Flisk repository shares ([why](${url("docs/adr/0008-principles-and-threat-model-live-in-this-repository.md")})). Only the text between the two \`gel:principles\` markers is GEL's.`,
    };
  },
};
