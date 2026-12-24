// Producer: every icon file a repo gets from flisk-sh/flisk-emoji (its docs/adr/0003). That repo builds the files and writes
// out/deliver.json: { repo: { "path there": { from: "path here", sha: "git blob id" } } }. A path whose blob id differs in the
// repo's default branch is replaced, so an icon changed by hand in a product goes back to the shared one.
// A file with the exact content of a retired icon (out/old.json: { "old git blob id": "path here" }) is replaced in every repo, listed or
// not: a copy made by hand is on no list (flisk-emoji ADR 4).
export const SOURCE = "flisk-sh/flisk-emoji";
export const TITLE = "chore(icons): take the current icons from flisk-emoji";

/** Pure: the paths to write, [{ path, from, sha }]. have: path -> blob id on the default branch. */
export const staleIcons = (wanted, have) => Object.entries(wanted).filter(([path, { sha }]) => have.get(path) !== sha).map(([path, { from, sha }]) => ({ path, from, sha }));

/** Pure: forgotten copies of retired icons, [{ path, from, sha }]. now: path in flisk-emoji -> its current blob id. */
export const oldCopies = (tree, { old, now }, wanted = {}) => tree.filter((f) => !wanted[f.path] && now.has(old[f.sha])).map((f) => ({ path: f.path, from: old[f.sha], sha: now.get(old[f.sha]) }));

const json = (api, path) => JSON.parse(Buffer.from(api(`repos/${SOURCE}/contents/${path}`).content, "base64").toString("utf8"));

export default {
  name: "icons",
  title: TITLE,
  gelOnly: false,
  due: () => true,
  setup: ({ api }) => ({
    deliver: json(api, "out/deliver.json"), old: json(api, "out/old.json"), blobs: new Map(),
    now: new Map(api(`repos/${SOURCE}/git/trees/HEAD?recursive=1`).tree.map((f) => [f.path, f.sha])),
  }),
  plan({ repo, base, api, state }) {
    if (repo === SOURCE) return { skip: "the source of the icons" };
    const wanted = state.deliver[repo.split("/")[1]] ?? {};
    const tree = api(`repos/${repo}/git/trees/${base}?recursive=1`);
    if (tree.truncated) throw new Error("the file list is too long to read in one call");
    const stale = [...staleIcons(wanted, new Map(tree.tree.map((f) => [f.path, f.sha]))), ...oldCopies(tree.tree, state, wanted)];
    if (!stale.length) return { skip: "every icon is current" };
    const files = stale.map(({ path, sha }) => {
      if (!state.blobs.has(sha)) state.blobs.set(sha, api(`repos/${SOURCE}/git/blobs/${sha}`).content.replace(/\s/g, ""));
      const base64 = state.blobs.get(sha);
      return { path, base64, content: Buffer.from(base64, "base64").toString("utf8") };
    });
    return {
      files, label: "icons", notes: [`${files.length} files`],
      body: `${files.length === 1 ? "One icon file is" : `${files.length} icon files are`} older than the shared one in [${SOURCE}](https://github.com/${SOURCE}), the one source of Flisk icons ([ADR 3](https://github.com/${SOURCE}/blob/main/docs/adr/0003-icons-are-delivered-from-here.md)):\n\n${stale.map(({ path, from }) => `- \`${path}\` from \`${from}\``).join("\n")}\n\nTo change an icon, change its drawing there. To stop getting a file, take it out of \`consumers.json\` there. A path that is not in that list is here because it was an exact copy of a retired icon.`,
    };
  },
};
