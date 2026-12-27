// Producer: serve the fonts, styles and scripts a repo loads from another company's host (Google Fonts, unpkg, cdnjs, jsDelivr) from its own host,
// with the licence files (ADR 0022, lib/fix-third-party-hosts.mjs). Fontshare and anything whose licence GEL cannot confirm are left and listed in the PR body.
// docs/batch-branch.md, lib/batch/plan.mjs for the interface.
import { planThirdPartyHosts } from "../fix-third-party-hosts.mjs";
import { getAsset } from "../fetch-assets.mjs";
import { HOUSES } from "../houses.mjs";
import { refsOf } from "../../guards/third-party-hosts/index.mjs";

export const TITLE = "chore(gel): serve fonts and scripts from our own host";
const CANDIDATE = /\.(?:html?|css|[cm]?[jt]sx?)$/i;
const SKIP = /(^|\/)(node_modules|vendor|dist|dist-worker|build|\.wrangler|tests?|__tests__|fixtures?|bench|out)\//;
const MAX_FILES = 120;

const body = ({ notes, unresolved, added }) => `A page of this repo loads a font, style or script from another company's server, which then gets each visitor's address just to draw the page ([ADR 0020](https://github.com/flisk-sh/gel/blob/main/docs/adr/0020-every-site-meets-one-legal-baseline.md) rule 4, [ADR 0022](https://github.com/flisk-sh/gel/blob/main/docs/adr/0022-fonts-and-scripts-are-served-from-our-own-hosts.md)).

This change downloads the files into this repo's static folder, with their licences, and links them from there. Families, weights, styles and \`font-display\` are what the page asked for. Static files are answered by Cloudflare without running the Worker, so they do not count against the Worker request limit. Preconnect hints to the old hosts are removed, and the old hosts leave the Content-Security-Policy.

${notes.map((n) => `- ${n}`).join("\n")}
${added.length ? `\nFiles added: ${added.length} (${added.filter((p) => /licen/i.test(p)).length} licences).\n` : ""}${unresolved.length ? `\n**Left as they were:**\n\n${unresolved.map((u) => `- \`${u.file}:${u.line}\` ${u.why}`).join("\n")}\n` : ""}`;

const OWN_HOSTS = HOUSES.flisk.settings.own_hosts;

export default {
  name: "third-party-hosts",
  title: TITLE,
  gelOnly: false,
  // daily, in the same window as codeowners
  due: (now) => now.getUTCHours() >= 6 && now.getUTCHours() < 12,
  async plan({ read, tree, get = getAsset }) {
    if (read(".github/workflows/gel.yml") == null) return { skip: "does not run GEL" };
    const t = tree();
    if (t.truncated) throw new Error("the file list is too long to read in one call");
    const paths = t.tree.filter((f) => f.type === "blob").map((f) => f.path);
    const candidates = paths.filter((f) => CANDIDATE.test(f) && !SKIP.test(f) && !/\.(?:test|spec)\./.test(f));
    if (candidates.length > MAX_FILES) return { skip: `${candidates.length} page and code files: too many to read` };
    const texts = new Map(candidates.map((f) => [f, read(f)]));
    if (![...texts.values()].some((x) => x && refsOf(x.slice(0, 1_000_000), OWN_HOSTS).length)) return { skip: "no font, style or script from another host" };
    const wr = paths.filter((f) => /^wrangler\.(?:toml|jsonc?)$/.test(f));
    for (const f of [...wr, ".gitignore", "package.json"]) texts.set(f, read(f));
    // the whole file list decides where static files go; only the texts read above are opened
    const plan = await planThirdPartyHosts({ files: paths, read: (f) => (texts.has(f) ? texts.get(f) : null), get, own: OWN_HOSTS });
    if (!plan.files.length) return { skip: plan.unresolved.length ? `nothing GEL may serve: ${plan.unresolved.length} left (${[...new Set(plan.unresolved.map((u) => u.why.split(":")[0]))].join(", ")})` : "nothing to change" };
    const files = plan.files.map((f) => (f.bytes ? { path: f.path, base64: Buffer.from(f.bytes).toString("base64"), content: Buffer.from(f.bytes).toString("utf8") } : { path: f.path, content: f.content }));
    const added = plan.files.filter((f) => texts.get(f.path) == null).map((f) => f.path);
    return { files, label: "third-party-hosts", notes: plan.notes.slice(0, 20), body: body({ notes: plan.notes, unresolved: plan.unresolved, added }) };
  },
};
