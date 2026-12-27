// Houses: the checks, levels and values of one organisation (ADR 0082, part 1). Core is for everyone; a house comes on top of it for the
// repositories of its owners, or where docs/gel.json says "house": "<name>". GEL is public, so a house here holds no secret and names no
// private repository.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";

const DIR = new URL("../house/", import.meta.url);
/** { name: { name, owners, block, settings, checks } }: house/<name>/house.json and the folders next to it. */
export const HOUSES = Object.fromEntries(readdirSync(DIR, { withFileTypes: true }).filter((d) => d.isDirectory()).map(({ name }) => [name, {
  ...JSON.parse(readFileSync(new URL(`${name}/house.json`, DIR), "utf8")),
  checks: readdirSync(new URL(`${name}/`, DIR), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name),
}]));
/** The house a check belongs to, or null for Core. */
export const houseOf = (check) => Object.values(HOUSES).find((h) => h.checks.includes(check))?.name ?? null;

const GIT = ["/usr/bin/git", "/opt/homebrew/bin/git", "/usr/local/bin/git"].find((p) => existsSync(p));
/** "owner/name" of the repository in `root`: GitHub says it in CI, the origin of the checkout on a computer. "" when nobody knows. */
export function repoName(root, env = process.env) {
  if (env.GITHUB_REPOSITORY) return env.GITHUB_REPOSITORY;
  if (!GIT) return "";
  try {
    // only when `root` is the top of a checkout: a folder inside another repository is not that repository
    const url = execFileSync(GIT, ["config", "--file", `${root}/.git/config`, "--get", "remote.origin.url"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    return /github\.com[:/]([^/]+\/[^/]+?)(?:\.git)?$/.exec(url)?.[1] ?? "";
  } catch { return ""; }
}

/** The house of a repository, or null. `named` is "house" in docs/gel.json: a name, or "none". */
export function houseFor(named, repo) {
  if (named === "none") return null;
  if (typeof named === "string") {
    if (!Object.hasOwn(HOUSES, named)) throw new Error(`unknown house "${named}" (there ${Object.keys(HOUSES).length === 1 ? "is" : "are"} ${Object.keys(HOUSES).join(", ")}, or "none")`);
    return HOUSES[named];
  }
  const owner = String(repo ?? "").split("/")[0].toLowerCase();
  return Object.values(HOUSES).find((h) => h.owners.some((o) => o.toLowerCase() === owner)) ?? null;
}
