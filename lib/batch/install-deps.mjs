// Producer: an old copy of Flisk's install-deps.sh becomes the one that Flisk ships (flisk-sh/flisk-cli#993). Every image build of
// `flisk up` runs that script. The old one passes a flag that Bun does not have: Bun 1.3 installs a stray package "4", and Bun 1.4,
// in Flisk's images since 1.4.93, stops with an error. Flisk keeps a project's committed copy, so only a commit repairs it.
// Only that exact old file is replaced, known by its git blob id: a copy that anyone edited is left alone. docs/batch-branch.md.
import { createHash } from "node:crypto";

export const PATH = "shared-platform-engineering/docker-templates/install-deps.sh";
export const SOURCE = { repo: "flisk-sh/flisk-cli", path: `runtime/${PATH}`, ref: "v1.4.94", blob: "1799a169ceb5bcda425ab32d860ea9982c340d6d" };
export const OLD = "5480055f4c3a296b8ac2886081529649ac08acd3";

// Flisk runs the packages' own install scripts, and our copies do not: they keep --ignore-scripts, as the old ones had it.
const RUNS = "    bun install $args \\\n", SAFE = "    bun install --ignore-scripts $args \\\n";
const REASON = " # NOSONAR S6505: the image build needs lifecycle scripts (native modules); --concurrent-scripts bounds them";

/** Flisk's script without the packages' install scripts. Throws when the lines are not the expected ones. */
export function safe(script) {
  for (const part of [RUNS, REASON]) if (script.split(part).length !== 2) throw new Error("install-deps.sh does not have the lines that turn install scripts off");
  return script.replace(RUNS, () => SAFE).replace(REASON, "");
}

/** The id git gives a file with this content. */
export const blobId = (text) => createHash("sha1").update(`blob ${Buffer.byteLength(text)}\0`).update(text).digest("hex"); // NOSONAR S4790: git's own name for a file, not a secret

export default {
  name: "install-deps",
  title: "fix(docker): take install-deps.sh from the current Flisk release",
  gelOnly: false,
  due: () => true,
  // a file that is not the one reviewed throws here, which leaves the producer out of the run
  setup({ api }) {
    const file = api(`repos/${SOURCE.repo}/contents/${SOURCE.path}?ref=${SOURCE.ref}`);
    const script = Buffer.from(file.content, "base64").toString("utf8");
    if (blobId(script) !== SOURCE.blob) throw new Error(`${SOURCE.path} at ${SOURCE.ref} is not the script that was reviewed`);
    return { script: safe(script), old: OLD };
  },
  plan({ read, fork, isPrivate, state }) {
    if (isPrivate) return { skip: "a private repo" };
    if (fork) return { skip: "a fork" };
    if (read(".github/workflows/gel.yml") == null) return { skip: "does not run GEL" };
    const now = read(PATH);
    if (now == null) return { skip: "no install-deps.sh" };
    if (blobId(now) !== state.old) return { skip: "not the old copy" };
    return {
      files: [{ path: PATH, content: state.script, mode: "100755" }], label: "install-deps",
      body: `Takes \`install-deps.sh\` as Flisk ${SOURCE.ref} ships it ([why](https://github.com/flisk-sh/flisk-cli/issues/993)). The old copy passes \`--concurrent-tasks\`, a flag \`bun install\` does not have: the image build stops with an error on Bun 1.4, which Flisk's images use since 1.4.93. The new script also tries again when the registry fails for a moment. One difference to Flisk's own: it keeps \`--ignore-scripts\`, as the old copy here had it, so packages run no code of their own while they are installed.`,
    };
  },
};
