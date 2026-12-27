// Producer: the rows of the side menu that have one right answer are repaired, with their test (ADR 0097, lib/fix-menu-rows.mjs).
// docs/batch-branch.md, lib/batch/plan.mjs for the interface.
import { HOUSES } from "../houses.mjs";
import { planMenu } from "../fix-menu-rows.mjs";

export const TITLE = "fix(menu): the rows of the side menu are as on every Flisk site";
/** The first two sites (ADR 0075). Each result was looked at in a browser before it was let loose here. Another site needs the same look. */
export const FIRST = ["flisk-sh/trends", "flisk-sh/ship"];

const body = (notes, left) => `The side menu is shared, and what a site puts in it is its own. These rows have one right answer on every Flisk site ([flisk-sh/gel ADR 0097](https://github.com/flisk-sh/gel/blob/main/docs/adr/0097-a-menu-is-judged-by-its-rows-and-by-its-states.md)):

${notes.map((n) => `- ${n}`).join("\n")}

The test beside it keeps them. Different on purpose? Write \`gel:menu-ok <reason>\` in the file and GEL leaves it alone.${left.length ? `

Not changed, because a person has to choose:

${left.map((n) => `- ${n}`).join("\n")}` : ""}`;

export default {
  name: "menu",
  title: TITLE,
  gelOnly: false,
  due: () => true,
  plan({ repo, read, tree }) {
    if (!FIRST.includes(repo)) return { skip: "not one of the first two sites" };
    const t = tree();
    if (t.truncated) throw new Error("the file list is too long to read in one call");
    const out = planMenu(read, t.tree.filter((f) => f.type === "blob").map((f) => f.path), HOUSES.flisk.settings.site_menu);
    return out.skip ? out : { files: out.files, body: body(out.notes, out.left), label: "menu", notes: out.notes };
  },
};
