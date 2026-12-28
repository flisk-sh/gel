// No node imports here: this file also runs in a browser. `read(file)` returns file text or null.
// program-access: a site of ours that a person can use, a program can use too (flisk-sh/.github docs/PRODUCT.md, "A program can use
// it too"). A Worker with its own address has an OpenAPI description, in a file or made in code, or docs/gel.json says why not:
// "api": { "none": "Runs only in your browser." }. It asks for no particular route, so a site whose calls only its own pages can make
// is found too. ADR 0118.
import { isBuild, isTest, sources, specFiles } from "../../../lib/api-file.mjs";

export const name = "program-access";

const OWN = ["flisk.si", "flisk.sh"];
const WRANGLER = /^wrangler\.(?:toml|jsonc?)$/;
// a description made in code: the file name it is served under, or the version line every OpenAPI document starts with
const IN_CODE = /openapi\.(?:json|ya?ml)|\bopenapi["']?\s*:\s*["']3\./i;

// The first address under one of our hosts that a route gives this Worker, in TOML or JSON, with the two keys in either order. One
// route is what stands between braces, or one [[routes]] table.
function ownAddress(text, hosts) {
  const live = text.split("\n").filter((l) => !/^\s*(?:#|\/\/)/.test(l)).join("\n");
  for (const route of live.split(/[{}]|^[ \t]*\[/m)) {
    if (!/\bcustom_domain["']?\s*[=:]\s*true\b/i.test(route)) continue;
    const host = /\bpattern["']?\s*[=:]\s*["']([a-z0-9.-]+)["']/i.exec(route)?.[1].toLowerCase();
    if (host && hosts.some((h) => host === h || host.endsWith(`.${h}`))) return host;
  }
  return null;
}

export function run({ files, read, cfg = {} }) {
  const pass = { pass: true, findings: [] };
  if (typeof cfg.api?.none === "string" && cfg.api.none.trim()) return pass;
  const file = files.find((f) => WRANGLER.test(f));
  const host = file && ownAddress(read(file) ?? "", cfg.own_hosts ?? OWN);
  if (!host) return pass;
  if (specFiles(files).some((f) => !isTest(f) && !isBuild(f))) return pass;
  const told = files.filter((f) => /(^|\/)llms(?:-full)?\.txt$/.test(f) && !isBuild(f));
  if ([...sources(files), ...told].some((f) => IN_CODE.test(read(f) ?? ""))) return pass;
  return {
    pass: false,
    findings: [{ file, line: 1, message: `program-access: a person can use ${host}, and a program can't: there is no OpenAPI description. Add /openapi.json and list the product in Platform's APIs, which puts it in @flisk-sh/sdk, or say why not in docs/gel.json: "api": {"none": "..."}` }],
  };
}
