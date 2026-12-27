// Producer: every portal has a copy of the folder kit/ of flisk-sh/portal-template (its docs/adr/0008): the menu, the frame, the
// sign-in and the look. When the template changes, the copy is replaced, file by file. A repo is a portal when it has kit/KIT
// next to a scripts/kit.ts that names the template, so a new portal needs no entry here.
// A file whose first line is "// gel:shared" belongs to the pin producer (lib/batch/pin.mjs): it is brought once and then left alone.
// docs/batch-branch.md, lib/batch/plan.mjs for the interface.
export const SOURCE = "flisk-sh/portal-template";
export const TITLE = "chore(kit): take the current kit from flisk-sh/portal-template";

const STAMP = /^(.*\/)?kit\/KIT$/;
const SKIP_DIRS = /(^|\/)(node_modules|dist|build|\.wrangler|\.gel-engine)\//;
const shared = (text) => Boolean(text?.startsWith("// gel:shared "));

/** Pure: the folders of a repo that hold a portal, "" for the root, given its file paths and a reader. */
export const portalsIn = (paths, read) => paths.map((p) => STAMP.exec(p)).filter((m) => m && !SKIP_DIRS.test(m[0])).map((m) => m[1] ?? "")
  .filter((root) => read(`${root}scripts/kit.ts`)?.includes(SOURCE));

/** Pure: what differs in one portal, { write: [path in the template], remove: [path in the portal] }. kit and have: path -> blob id. */
export function kitChanges(kit, have, root) {
  return {
    write: [...kit].filter(([path, sha]) => have.get(root + path) !== sha).map(([path]) => path),
    remove: [...have.keys()].filter((p) => p.startsWith(`${root}kit/`) && !kit.has(p.slice(root.length))),
  };
}

const blobs = (tree) => {
  if (tree.truncated) throw new Error("the file list is too long to read in one call");
  return new Map(tree.tree.filter((e) => e.type === "blob").map((e) => [e.path, e.sha]));
};

export default {
  name: "portal-kit",
  title: TITLE,
  gelOnly: false,
  due: () => true,
  setup({ api }) {
    const commit = api(`repos/${SOURCE}/commits/HEAD`).sha;
    const kit = new Map([...blobs(api(`repos/${SOURCE}/git/trees/${commit}?recursive=1`))].filter(([p]) => p.startsWith("kit/")));
    // a moved or empty folder must never empty the portals
    if (!kit.has("kit/KIT") || !kit.has("kit/Portal.tsx")) throw new Error(`${SOURCE} has no kit/`);
    return { commit, kit, bytes: new Map() };
  },
  plan({ repo, read, tree, api, state }) {
    if (repo === SOURCE) return { skip: "the source itself" };
    const have = blobs(tree());
    const roots = portalsIn([...have.keys()], read);
    if (!roots.length) return { skip: "no portal" };
    const bytes = (sha) => {
      if (!state.bytes.has(sha)) state.bytes.set(sha, api(`repos/${SOURCE}/git/blobs/${sha}`).content.replace(/\s/g, ""));
      return state.bytes.get(sha);
    };
    const files = roots.flatMap((root) => {
      const { write, remove } = kitChanges(state.kit, have, root);
      return [
        ...write.map((path) => { const base64 = bytes(state.kit.get(path)); return { path: root + path, base64, content: Buffer.from(base64, "base64").toString("utf8") }; })
          .filter((f) => !(shared(f.content) && have.has(f.path))),
        ...remove.filter((path) => !shared(read(path))).map((path) => ({ path, content: null })),
      ];
    });
    if (!files.length) return { skip: "the kit is current" };
    const gone = files.filter((f) => f.content === null).length;
    return {
      files, label: "portal-kit", notes: [`${files.length} files`],
      body: `Brings \`${roots.map((r) => `${r}kit/`).join("`, `")}\` to the current kit of [${SOURCE}](https://github.com/${SOURCE}) ([${state.commit.slice(0, 7)}](https://github.com/${SOURCE}/commit/${state.commit})): ${files.length - gone} files written${gone ? `, ${gone} removed` : ""}. Its tests are there ([ADR 8](https://github.com/${SOURCE}/blob/main/docs/adr/0008-gel-brings-the-kit-to-every-portal.md)).\n\nIf a check fails here, this portal does not fit the new kit: fix the portal in a pull request of its own, or the kit in the template. Never edit the copy.`,
    };
  },
};
