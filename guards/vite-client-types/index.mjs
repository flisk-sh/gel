// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
//
// A TypeScript app built with Vite reads `import.meta.env`, and TypeScript only knows that type from `vite/client`. Without
// it `tsc` fails with TS2339 (`Property 'env' does not exist on type 'ImportMeta'`), and a generated tsconfig that sets its
// own `types` (Flisk writes `"types": ["node"]`) hides it even when Vite's template once had it. Fails when a package.json
// lists `vite` in dependencies or devDependencies, its folder holds a Vite app (a vite.config.* or index.html at its root) and
// TypeScript (a tsconfig*.json or a .ts/.tsx file), and no
// .d.ts file or tsconfig in that folder names `vite/client`. Fix: `src/vite-env.d.ts` with `/// <reference types="vite/client" />`.
export const name = "vite-client-types";

const SKIP = /(^|\/)(node_modules|dist|build|vendor|\.git)\//;
const dirOf = (f) => (f.includes("/") ? f.slice(0, f.lastIndexOf("/") + 1) : "");
const usesVite = (text) => {
  try {
    const pkg = JSON.parse(text);
    return ["dependencies", "devDependencies"].some((k) => pkg?.[k] && typeof pkg[k] === "object" && Object.hasOwn(pkg[k], "vite"));
  } catch { return false; }
};
const NAMES_CLIENT = /vite\/client/;

// The vite-env.d.ts path a package needs, for each Vite TypeScript package that has no vite/client types.
export function missing(files, read) {
  const out = [];
  for (const pkgFile of files) {
    if (!/(^|\/)package\.json$/.test(pkgFile) || SKIP.test(pkgFile)) continue;
    const text = read(pkgFile);
    if (text == null || !usesVite(text)) continue;
    const dir = dirOf(pkgFile);
    // files of this package only: under its folder and not inside a nested package of its own
    const nested = files.filter((f) => f !== pkgFile && /(^|\/)package\.json$/.test(f) && f.startsWith(dir)).map(dirOf);
    const own = files.filter((f) => f.startsWith(dir) && !SKIP.test(f) && !nested.some((n) => f.startsWith(n)));
    const configs = own.filter((f) => /(^|\/)tsconfig[\w.-]*\.json$/.test(f));
    const sources = own.filter((f) => /\.tsx?$/.test(f) && !/\.d\.ts$/.test(f));
    if (!configs.length && !sources.length) continue;
    // an app Vite builds has its config or its index.html at the package root; vite listed only for vitest is not one
    const atRoot = own.map((f) => f.slice(dir.length)).filter((f) => !f.includes("/"));
    if (!atRoot.some((f) => f === "index.html" || /^vite\.config\.[cm]?[jt]s$/.test(f))) continue;
    const src = own.some((f) => f.startsWith(`${dir}src/`)) ? `${dir}src/` : dir;
    const want = `${src}vite-env.d.ts`;
    // the wanted file is read even when the file list misses it: a fix that wrote it is seen before it is committed
    const typed = [...new Set([...configs, ...own.filter((f) => /\.d\.ts$/.test(f)), want])].some((f) => NAMES_CLIENT.test(read(f) ?? ""));
    if (!typed) out.push(want);
  }
  return out;
}

export function run({ files, read }) {
  const findings = missing(files, read).map((file) => ({ file, line: 1, message: "a Vite TypeScript app has no vite/client types, so `import.meta.env` fails to type-check (TS2339): add this file with `/// <reference types=\"vite/client\" />`" }));
  return { pass: findings.length === 0, findings };
}
