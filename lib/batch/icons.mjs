// Producer: every icon file a repo gets from flisk-sh/flisk-emoji (its docs/adr/0003). That repo builds the files and writes
// out/deliver.json: { repo: { "path there": { from: "path here", sha: "git blob id" } } }. A path whose blob id differs in the
// repo's default branch is replaced, so an icon changed by hand in a product goes back to the shared one.
export const SOURCE = "flisk-sh/flisk-emoji";
export const TITLE = "chore(icons): take the current icons from flisk-emoji";

/** Pure: the paths to write, [{ path, from, sha }]. have: path -> blob id on the default branch. */
export const staleIcons = (wanted, have) => Object.entries(wanted).filter(([path, { sha }]) => have.get(path) !== sha).map(([path, { from, sha }]) => ({ path, from, sha }));

export default {
  name: "icons",
  title: TITLE,
  gelOnly: false,
  due: () => true,
  setup: ({ api }) => ({ deliver: JSON.parse(Buffer.from(api(`repos/${SOURCE}/contents/out/deliver.json`).content, "base64").toString("utf8")), blobs: new Map() }),
  plan({ repo, base, api, state }) {
    const wanted = state.deliver[repo.split("/")[1]];
    if (!wanted) return { skip: "not in flisk-emoji consumers.json" };
    const tree = api(`repos/${repo}/git/trees/${base}?recursive=1`);
    if (tree.truncated) throw new Error("the file list is too long to read in one call");
    const stale = staleIcons(wanted, new Map(tree.tree.map((f) => [f.path, f.sha])));
    if (!stale.length) return { skip: "every icon is current" };
    const files = stale.map(({ path, sha }) => {
      if (!state.blobs.has(sha)) state.blobs.set(sha, api(`repos/${SOURCE}/git/blobs/${sha}`).content.replace(/\s/g, ""));
      const base64 = state.blobs.get(sha);
      return { path, base64, content: Buffer.from(base64, "base64").toString("utf8") };
    });
    return {
      files, label: "icons", notes: [`${files.length} files`],
      body: `${files.length === 1 ? "One icon file is" : `${files.length} icon files are`} older than the shared one in [${SOURCE}](https://github.com/${SOURCE}), the one source of Flisk icons ([ADR 3](https://github.com/${SOURCE}/blob/main/docs/adr/0003-icons-are-delivered-from-here.md)):\n\n${stale.map(({ path, from }) => `- \`${path}\` from \`${from}\``).join("\n")}\n\nTo change an icon, change its drawing there. To stop getting a file, take it out of \`consumers.json\` there.`,
    };
  },
};
