// A house of somebody else, as data: docs/house.json in the repository (ADR 0091). { "rules": [...], "settings": {...}, "block": [...] }.
// Never code, and read from the base branch where there is one, so a pull request can't loosen the rule it is judged by.
// No node imports: this also runs in a browser.
export const HOUSE_FILE = "docs/house.json";
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const text = (v) => typeof v === "string" && v.trim() !== "";
// what a house may not set: it can add, and the levels of a repository stay in docs/gel.json
const NOT_A_VALUE = ["mode", "guards", "enforce", "ignore", "house", "trusted_owners", "minLane", "laneA", "laneC"];

/** { house, problems }. A part that is wrong is left out and named, so one bad line never switches the rest off. */
export function parseHouse(source) {
  const house = { rules: [], settings: {}, block: [] }, problems = [];
  let data;
  try { data = JSON.parse(source); } catch { return { house, problems: ["is not valid JSON, so none of it is used"] }; }
  if (!isObject(data)) return { house, problems: ["is not an object, so none of it is used"] };
  for (const key of Object.keys(data)) if (!["name", "rules", "settings", "block"].includes(key)) problems.push(`"${key}" is not a part of a house: use "rules", "settings" or "block"`);
  for (const [i, r] of (Array.isArray(data.rules) ? data.rules : []).entries()) {
    const kinds = ["exists", "must", "mustNot"].filter((k) => r?.[k] !== undefined);
    if (isObject(r) && kinds.length === 1 && text(r[kinds[0]]) && (kinds[0] === "exists" || text(r.files))) house.rules.push(r);
    else problems.push(`rule ${i + 1} needs one of "exists": "<files>", or "files": "<files>" with "must" or "mustNot": "<text>"`);
  }
  for (const [key, value] of Object.entries(isObject(data.settings) ? data.settings : {})) {
    if (NOT_A_VALUE.includes(key)) problems.push(`"${key}" is not a value a house sets: it belongs in docs/gel.json`);
    else house.settings[key] = value;
  }
  house.block = (Array.isArray(data.block) ? data.block : []).filter(text);
  return { house, problems };
}
