// Producer: the README of flisk-sh/awesome-devtools lists its tools with this week's stars. A job there writes the README on
// the branch bot/readme, where it can't reach main itself (that repository's docs/adr/0004). This brings the list to main,
// and only the text between the two markers. docs/batch-branch.md, lib/batch/plan.mjs for the interface.
export const REPO = "awesome-devtools";
export const BRANCH = "bot/readme";
export const TITLE = "docs(readme): list every tool, with this week's stars";
export const START = "<!-- tools:start", END = "<!-- tools:end -->";

const span = (readme) => {
  const from = readme.indexOf(START), to = readme.indexOf(END);
  return from < 0 || to < from ? null : [from, to + END.length];
};

/** Pure: the README with the list of `made`, or null when it has it. Throws when a marker is missing, so no text is lost. */
export function withList(readme, made) {
  const [old, fresh] = [span(readme), span(made)];
  if (!old || !fresh) throw new Error("README.md has no tools:start and tools:end markers");
  const next = readme.slice(0, old[0]) + made.slice(...fresh) + readme.slice(old[1]);
  return next === readme ? null : next;
}

export default {
  name: "tool-list",
  title: TITLE,
  gelOnly: false,
  due: () => true,
  plan({ repo, base = "main", read, api, org = "flisk-sh" }) {
    if (repo !== `${org}/${REPO}`) return { skip: "not the tools list" };
    const readme = read("README.md");
    if (!readme?.includes(START)) return { skip: "no list markers" };
    if (!api(`repos/${repo}/git/matching-refs/heads/${BRANCH}`).some((r) => r.ref === `refs/heads/${BRANCH}`)) return { skip: "no list written yet" };
    // a branch written before the last commit on main holds an old list, and would put it back
    if (api(`repos/${repo}/compare/${BRANCH}...${base}`).ahead_by > 0) return { skip: "the list is older than the default branch" };
    const made = Buffer.from(api(`repos/${repo}/contents/README.md?ref=${BRANCH}`).content, "base64").toString("utf8");
    const content = withList(readme, made);
    if (!content) return { skip: "the list is current" };
    return {
      files: [{ path: "README.md", content }], label: "tool-list", notes: [],
      body: `The list in the README now matches \`_data/tools/\`, with this week's stars. It comes from the branch \`${BRANCH}\`, which the job \`readme\` writes. Only the text between the two \`tools\` markers is GEL's.`,
    };
  },
};
