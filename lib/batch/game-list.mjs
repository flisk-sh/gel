// Producer: the README of flisk-sh/awesome-browser-games is an awesome list, written from public/catalog.json, so adding a
// game stays one entry in one file. Only the text between the two markers is GEL's (that repository's docs/adr/0003).
// docs/batch-branch.md, lib/batch/plan.mjs for the interface.
export const REPO = "awesome-browser-games";
export const TITLE = "docs(readme): list every game in the catalog";
export const START = "<!-- games:start -->", END = "<!-- games:end -->";
const PLAY = "https://games.flisk.si/play/";

// The words come from people outside: none of them may become markup, a link or an image.
const plain = (s) => String(s).replace(/\s+/g, " ").trim().replace(/[\\`*_[\]<>|~&]/g, "\\$&").replace(/:\/\/|www\./gi, (m) => `${m[0]}\u200b${m.slice(1)}`);
const anchor = (label) => label.toLowerCase().replace(/[^a-z0-9 -]/g, "").replace(/ /g, "-");

/** Pure: the block between the markers, one section per category in the order of kinds.json. */
export function listOf(games, { kinds, play = {} }) {
  const order = (g) => { const [top, sub] = g.kind.split("/"); return Object.keys(kinds[top].kinds).indexOf(sub); };
  const sections = Object.entries(kinds).map(([top, { label }]) => ({ label, games: games.filter((g) => g.kind?.split("/")[0] === top) }))
    .filter((s) => s.games.length);
  const line = (g) => {
    const flags = (g.play ?? []).map((w) => play[w]).filter(Boolean);
    const end = /[.!?]$/.test(g.description.trim()) ? "" : ".";
    return `- [${plain(g.title)}](${PLAY}${encodeURIComponent(g.id)}) - ${plain(g.description)}${end} By ${plain(g.author)}.${flags.length ? ` (${flags.join(", ")})` : ""}`;
  };
  return [
    START, "## Contents", "",
    ...sections.map((s) => `- [${s.label}](#${anchor(s.label)}) (${s.games.length})`), "- [Add a game](#add-a-game)", "",
    ...sections.flatMap((s) => [`## ${s.label}`, "", ...[...s.games].sort((a, b) => order(a) - order(b) || a.title.localeCompare(b.title, "en")).map(line), ""]),
    END,
  ].join("\n");
}

/** Pure: the README with today's list, or null when it has it. Throws when a marker is missing, so no text is lost. */
export function withList(readme, games, labels) {
  const from = readme.indexOf(START), to = readme.indexOf(END);
  if (from < 0 || to < from) throw new Error("README.md has no games:start and games:end markers");
  const next = readme.slice(0, from) + listOf(games, labels) + readme.slice(to + END.length);
  return next === readme ? null : next;
}

export default {
  name: "game-list",
  title: TITLE,
  gelOnly: false,
  due: () => true,
  plan({ repo, read, org = "flisk-sh" }) {
    if (repo !== `${org}/${REPO}`) return { skip: "not the games list" };
    const [readme, catalog, kinds] = ["README.md", "public/catalog.json", "public/kinds.json"].map((path) => read(path));
    if (!readme?.includes(START) || catalog == null || kinds == null) return { skip: "no list markers, catalog or kinds" };
    const content = withList(readme, JSON.parse(catalog), JSON.parse(kinds));
    if (!content) return { skip: "the list is current" };
    return {
      files: [{ path: "README.md", content }], label: "game-list", notes: [],
      body: "The list in the README now matches `public/catalog.json`. Only the text between the two `games` markers is GEL's.",
    };
  },
};
