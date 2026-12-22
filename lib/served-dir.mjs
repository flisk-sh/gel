// Which folder of a Worker repo holds static files that survive a deploy and are served (ADR 0021, ADR 0022). Pure, no I/O. Used by the
// privacy page and the font files, so both go to the same place. A wrong answer here breaks a live site, so it says why not when unsure.
export const EXTRA_DIR = "gel-static";

const clean = (d) => d.replace(/^\.\//, "").replace(/\/+$/, "");
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Is this folder ignored by git, so made by a build and wiped by the next one? */
const ignored = (gitignore, dir) => new RegExp(`^/?${escapeRe(dir)}/?\\*{0,2}$`, "m").test(gitignore);
const usesVite = (pkg) => /"build"\s*:\s*"[^"]*\bvite build\b/.test(pkg);

/** The [assets] block of wrangler.toml: { has, dir, workerFirst }. run_worker_first as a list matters only when it takes every path. */
export function assetsOf(wrangler) {
  const block = /^\[assets\]\s*\n([\s\S]*?)(?=^\[|(?![\s\S]))/m.exec(wrangler)?.[1] ?? /^assets\s*=\s*\{([^}]*)\}/m.exec(wrangler)?.[1];
  if (block === undefined) return { has: false, dir: null, workerFirst: false };
  const dir = /^[^#\n]*?\bdirectory\s*=\s*"([^"]+)"/m.exec(block)?.[1];
  const first = /^\s*run_worker_first\s*=\s*(true|\[[^\]]*\])/m.exec(block)?.[1] ?? "";
  return { has: true, dir: dir ? clean(dir) : null, workerFirst: first === "true" || /"\/\*"/.test(first) };
}

/**
 * read(path) -> text|null, paths: every tracked file. Returns { dir, addAssets } or { dir: null, why }.
 * A build output (ignored by git) is never written to: a Vite app gets the files in its public/ folder, which the build copies.
 */
export function servedDir(read, paths) {
  const wfile = ["wrangler.toml", "wrangler.jsonc", "wrangler.json"].find((f) => read(f) != null);
  if (!wfile) return { dir: null, why: "no wrangler file: not a Worker" };
  let dir, workerFirst = false;
  if (wfile === "wrangler.toml") {
    const a = assetsOf(read(wfile));
    if (!a.has) {
      // a new assets folder publishes everything in it: public/ only when nothing but GEL's own files is there
      const taken = paths.some((p) => p.startsWith("public/") && !/^public\/(privacy|fonts|vendor)\//.test(p));
      return { dir: taken ? EXTRA_DIR : "public", addAssets: true };
    }
    if (a.has && !a.dir) return { dir: null, why: "wrangler.toml has an assets block with no directory" };
    ({ dir, workerFirst } = a);
  } else {
    const d = /"assets"\s*:\s*\{[^}]*"directory"\s*:\s*"([^"]+)"/.exec(read(wfile))?.[1];
    if (!d) return { dir: null, why: `${wfile} has no assets folder and GEL only edits wrangler.toml` };
    dir = clean(d);
  }
  if (workerFirst) return { dir: null, why: "assets run_worker_first takes every path: the Worker would have to serve the file" };
  if (ignored(read(".gitignore") ?? "", dir)) {
    if (usesVite(read("package.json") ?? "")) return { dir: "public", addAssets: false, vite: true };
    return { dir: null, why: `the assets folder ${dir}/ is made by the build and not kept in git, so a file put there is lost` };
  }
  return { dir, addAssets: false };
}

export const addAssetsBlock = (toml, dir) => {
  const stanza = `# Static files are answered by Cloudflare itself and do not count as Worker requests.\n[assets]\ndirectory = "./${dir}"\n\n`;
  const at = toml.search(/^\[/m);
  return at < 0 ? `${toml.trimEnd()}\n\n${stanza}`.trimEnd() + "\n" : `${toml.slice(0, at)}${stanza}${toml.slice(at)}`;
};
