// Producer: a live site without a sitemap gets one, and the list GEL wrote follows the site (ADR 0066, lib/sitemap.mjs). Which sites and
// which pages comes from the Site watch: `sitemaps` in site-watch.json on the `site-watch` branch.
// docs/batch-branch.md, lib/batch/plan.mjs for the interface.
import { planSitemap } from "../sitemap.mjs";

export const TITLE = "fix(sitemap): list this site's pages for search engines";

const body = (notes) => `Search engines find pages through a sitemap, and this site had none, or the one GEL wrote no longer matched its pages. GEL opened the pages the front page links to and lists those that answer 200, may be indexed and are their own canonical address (flisk-sh/gel ADR 0066). The file is static, so it costs no Worker request.\n\nTo keep the list by hand, remove GEL's comment from it.\n\n${notes.map((n) => `- ${n}`).join("\n")}`;

/** Pure: the sites that need a list, repo -> { host, pages }, from the watch's file. One older than a day says nothing about now. */
export function wantedMaps(json, now = Date.now(), maxAgeMs = 24 * 3_600_000) {
  try { const d = JSON.parse(json); return now - Date.parse(d.at) <= maxAgeMs ? d.sitemaps ?? {} : {}; } catch { return {}; }
}

export default {
  name: "sitemap",
  title: TITLE,
  gelOnly: false,
  due: () => true,
  setup: ({ api, org }) => wantedMaps(Buffer.from(api(`repos/${org}/gel/contents/site-watch.json?ref=site-watch`).content, "base64").toString("utf8")),
  plan({ repo, read, tree, state, isPrivate }) {
    const wanted = state?.[repo];
    if (isPrivate || !wanted) return { skip: "its sitemap is fine, or GEL has not seen it" };
    const t = tree();
    if (t.truncated) throw new Error("the file list is too long to read in one call");
    const out = planSitemap(read, t.tree.filter((f) => f.type === "blob").map((f) => f.path), wanted);
    if (out.skip) return out;
    return { files: out.files, body: body(out.notes), label: "sitemap", notes: out.notes };
  },
};
