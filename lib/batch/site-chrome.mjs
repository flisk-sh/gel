// Producer: every page of a Flisk site carries the shared bar and a footer (ADR 0030, lib/site-chrome.mjs).
// docs/batch-branch.md, lib/batch/plan.mjs for the interface.
import { planChrome } from "../site-chrome.mjs";

export const TITLE = "fix(site-chrome): add the shared Flisk header";

const body = (notes) => `Some pages here had no Flisk header. Each now loads the shared bar (and footer.js where it has no \`<footer>\` of its own) from flisk.si, and a Content-Security-Policy that would block them is opened for exactly those sources (flisk-sh/gel ADR 0030). One that lets no script run stays closed when the repo has another for its pages with scripts. The test reads the page sources: it does not call a route (ADR 0036).\n\nA page that must stay without them says so in the file: \`gel:no-site-chrome <reason>\`.\n\n${notes.map((n) => `- ${n}`).join("\n")}`;

export default {
  name: "site-chrome",
  title: TITLE,
  gelOnly: false,
  due: () => true,
  plan({ repo, read, tree }) {
    if (read(".github/workflows/gel.yml") == null) return { skip: "does not run GEL" };
    const t = tree();
    if (t.truncated) throw new Error("the file list is too long to read in one call");
    const out = planChrome(read, t.tree.filter((f) => f.type === "blob").map((f) => f.path), repo.split("/")[1]);
    if (out.skip) return out;
    return { files: out.files, body: body(out.notes), label: "site-chrome", notes: out.notes };
  },
};
