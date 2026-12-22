// Producer: every Worker repo with a PRIVACY.md serves it at /privacy as a static page, linked from the footer with the shared terms
// (ADR 0022, lib/privacy-served.mjs). docs/batch-branch.md, lib/batch/plan.mjs for the interface.
import { planServe } from "../privacy-served.mjs";

export const TITLE = "chore(gel): serve PRIVACY.md at /privacy";

const body = (notes) => `Serves this repo's \`PRIVACY.md\` at \`/privacy\` as a static page, so the privacy page named in the repo is also the one visitors can open. The page has no script, font or outside request, and links the shared terms at https://flisk.si/terms/.\n\nStatic files are answered by Cloudflare without running the Worker, so they do not count against the Worker request limit. The page is rebuilt when \`PRIVACY.md\` changes; a page a person wrote at that path is never touched.\n\n${notes.map((n) => `- ${n}`).join("\n")}\n\nIf a footer link is missing above, the site's footer is not one GEL can edit safely: add \`<a href="/privacy">Privacy</a>\` to it.`;

export default {
  name: "privacy-served",
  title: TITLE,
  gelOnly: false,
  // daily, in the same window as codeowners
  due: (now) => now.getUTCHours() >= 6 && now.getUTCHours() < 12,
  plan({ read, tree, isPrivate }) {
    if (isPrivate) return { skip: "a private repo" };
    if (read(".github/workflows/gel.yml") == null) return { skip: "does not run GEL" };
    const t = tree();
    if (t.truncated) throw new Error("the file list is too long to read in one call");
    const out = planServe(read, t.tree.filter((f) => f.type === "blob").map((f) => f.path));
    if (out.skip) return out;
    return { files: out.files, body: body(out.notes), label: "privacy-served", notes: out.notes };
  },
};
