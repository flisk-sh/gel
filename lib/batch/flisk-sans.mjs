// Producer: Flisk Sans (flisk-sh/flisk-themes docs/adr/0001, lib/flisk-sans.mjs).
//  - in flisk-sh/gel: keep guards/flisk-sans/manifest.mjs, the sha256 list sites are checked against, in step with flisk-themes main
//  - in a repo whose docs/gel.json says "flisk_sans": { "dir": "<folder>" }: copy the files into that folder, from the same source,
//    only while the source still hashes to the manifest. A repo that has not asked is left alone: no site gets the font by surprise.
// docs/batch-branch.md, lib/batch/plan.mjs for the interface.
import { FLISK_SANS } from "../../guards/flisk-sans/manifest.mjs";
import { MANIFEST_PATH, SOURCE, SOURCE_DIR, copyDir, differences, fetchSource, manifestText } from "../flisk-sans.mjs";

export const TITLE = "chore(flisk-sans): take Flisk Sans from flisk-themes";
const ADR = `https://github.com/${SOURCE}/blob/main/docs/adr/0001-flisk-sans-is-the-one-typeface.md`;
const GEL = "flisk-sh/gel";

export default {
  name: "flisk-sans",
  title: TITLE,
  gelOnly: false,
  // daily, in the same window as codeowners
  due: (now) => now.getUTCHours() >= 6 && now.getUTCHours() < 12,
  // the source is read once per run, and only when a repo needs it
  setup: ({ api }) => { let got; return { source: () => (got ??= fetchSource(api, "main")) }; },
  plan({ repo, read, tree, state }) {
    if (repo === GEL) {
      const { files } = state.source();
      const next = manifestText(files);
      if (read(MANIFEST_PATH) === next) return { skip: "the manifest is current" };
      return {
        files: [{ path: MANIFEST_PATH, content: next }], label: "flisk-sans manifest", notes: [`${files.size} files`],
        body: `The sha256 list of Flisk Sans (\`${MANIFEST_PATH}\`) is behind \`${SOURCE_DIR}\` on the main branch of [${SOURCE}](https://github.com/${SOURCE}), the one source of the typeface ([ADR 1](${ADR})). Sites are checked against this list by the \`flisk-sans\` guard and get their copy only while the source hashes to it.\n\nDo not edit it by hand: \`node scripts/sync-flisk-sans.mjs --manifest\` writes the same file.`,
      };
    }
    const dir = copyDir(read("docs/gel.json"));
    if (!dir) return { skip: 'no "flisk_sans" in docs/gel.json' };
    const { files, blobs } = state.source();
    const behind = differences(FLISK_SANS, files);
    if (behind.length) return { skip: `GEL's manifest is behind flisk-themes (${behind.map((d) => d.name).join(", ")}); the manifest PR comes first` };
    const t = tree();
    if (t.truncated) throw new Error("the file list is too long to read in one call");
    const have = new Map(t.tree.map((f) => [f.path, f.sha]));
    const stale = [...files].filter(([name]) => have.get(`${dir}/${name}`) !== blobs.get(name));
    if (!stale.length) return { skip: "Flisk Sans is current" };
    return {
      files: stale.map(([name, bytes]) => ({ path: `${dir}/${name}`, base64: bytes.toString("base64"), content: bytes.toString("utf8") })),
      label: "flisk-sans", notes: [`${stale.length} files in ${dir}`],
      body: `${stale.length} of the ${files.size} files of Flisk Sans in \`${dir}\` are missing or older than the source, [${SOURCE}](https://github.com/${SOURCE}) ([ADR 1](${ADR})): ${stale.map(([n]) => `\`${n}\``).join(", ")}.\n\nThey are copied by GEL's sync script and checked against its sha256 list, the \`flisk-sans\` guard fails a copy that differs. Do not edit or paste them: \`node scripts/sync-flisk-sans.mjs . --dir ${dir}\` from flisk-sh/gel makes the same change. To stop getting them, take \`flisk_sans\` out of \`docs/gel.json\`.`,
    };
  },
};
