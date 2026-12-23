// Producer: every Flisk site links the shared privacy, terms, about and contact pages on flisk.si and redirects its old addresses there
// (ADR 0023, lib/shared-pages.mjs). docs/batch-branch.md, lib/batch/plan.mjs for the interface.
import { planShared } from "../shared-pages.mjs";

export const TITLE = "chore(gel): use the shared privacy, terms, about and contact pages";

const body = (notes) => `This site keeps no legal or about page of its own: it links the shared ones on https://flisk.si/ and redirects its old addresses there (flisk-sh/gel ADR 0023). Redirects are answered by Cloudflare without running the Worker.\n\nWhat this product itself stores belongs in the shared notice, under "What each product keeps" in flisk-sh/flisk.si \`privacy.md\`.\n\n${notes.map((n) => `- ${n}`).join("\n")}`;

export default {
  name: "shared-pages",
  title: TITLE,
  gelOnly: false,
  // daily, in the same window as codeowners
  due: (now) => now.getUTCHours() >= 6 && now.getUTCHours() < 12,
  plan({ read, tree, isPrivate }) {
    if (isPrivate) return { skip: "a private repo" };
    if (read(".github/workflows/gel.yml") == null) return { skip: "does not run GEL" };
    const t = tree();
    if (t.truncated) throw new Error("the file list is too long to read in one call");
    const out = planShared(read, t.tree.filter((f) => f.type === "blob").map((f) => f.path));
    if (out.skip) return out;
    return { files: out.files, body: body(out.notes), label: "shared-pages", notes: out.notes };
  },
};
