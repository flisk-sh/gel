// Producer: a repo that takes worker/src/service-jwt.js from flisk-sh/connectors (its ADR 0129) gets the current version when
// the source changes. Before this, each change went by hand into eleven pull requests, and seven of them were red
// (ADR 0046). The repo says it takes the file with scripts/sync-service-jwt.mjs, the script its own CI runs with --check.
// docs/batch-branch.md, lib/batch/plan.mjs for the interface.
export const HOME = "flisk-sh/connectors";
export const SOURCE = "worker/src/service-jwt.js";
export const TITLE = "chore(service-jwt): take the current file from flisk-sh/connectors";

const SCRIPT = /^(.*\/)?scripts\/sync-service-jwt\.mjs$/;
const SKIP_DIRS = /(^|\/)(node_modules|dist|build|\.wrangler|\.gel-engine)\//;

/** Pure: the copies in a repo, given its file paths and a reader. A copy lies in the package whose sync script names the source. */
export function copiesIn(paths, read) {
  const roots = paths.map((p) => SCRIPT.exec(p)).filter((m) => m && !SKIP_DIRS.test(m[0]) && read(m[0])?.includes(`${HOME}/main/worker/src/`)).map((m) => m[1] ?? "");
  return paths.filter((p) => /(^|\/)service-jwt\.js$/.test(p) && !SKIP_DIRS.test(p) && roots.some((r) => p.startsWith(r)));
}

export default {
  name: "service-jwt",
  title: TITLE,
  gelOnly: false,
  due: () => true,
  setup({ api }) {
    const text = Buffer.from(api(`repos/${HOME}/contents/${SOURCE}`).content, "base64").toString("utf8");
    // an empty or moved file must never reach the services that check tokens with it
    if (!text.includes("export async function verifyServiceJwt(")) throw new Error(`${HOME} ${SOURCE} is not the service token file`);
    const last = api(`repos/${HOME}/commits?path=${SOURCE}&per_page=1`)[0]?.sha;
    return { text, last };
  },
  plan({ repo, read, tree, state }) {
    if (repo === HOME) return { skip: "the source itself" };
    const t = tree();
    if (t.truncated) throw new Error("the file list is too long to read in one call");
    const copies = copiesIn(t.tree.filter((e) => e.type === "blob" && e.mode !== "120000").map((e) => e.path), read);
    if (!copies.length) return { skip: "takes no copy" };
    const files = copies.filter((p) => read(p) !== state.text).map((path) => ({ path, content: state.text }));
    if (!files.length) return { skip: "the copy is current" };
    const from = state.last ? `[${state.last.slice(0, 7)}](https://github.com/${HOME}/commit/${state.last})` : "main";
    return {
      files, label: "service-jwt", notes: files.map((f) => f.path),
      body: `Brings ${files.map((f) => `\`${f.path}\``).join(", ")} to the current \`${SOURCE}\` of ${HOME} (${from}), unchanged. Its tests are there. This repository's own sync check compares the two.\n\nIf a check fails here, this repository's code does not fit the new version: fix the caller here or the source there, never the copy.`,
    };
  },
};
