// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
//
// Mirrors three SonarCloud Docker findings that come back in every scaffolded image:
//   docker:S6505  a `RUN` installs packages without `--ignore-scripts`, so a dependency's install script runs in the build
//   docker:S8543  a `RUN` installs without a frozen lockfile (`npm ci`, `--frozen-lockfile`), so the image can get versions nobody reviewed
//   docker:S6471  the final stage never switches to a non-root `USER`, so the container runs as root
// Files: `Dockerfile`, `Dockerfile.*` and `*.Dockerfile`, outside node_modules and vendor. Comment lines are skipped; a `RUN` that
// continues over lines with `\` is read as one instruction. `FROM scratch` and distroless `:nonroot` images need no USER.
// Existing hits are frozen in docs/gel.json as "dockerfile_safety": {"baseline": {"<file>": <count>}}.
export const name = "dockerfile-safety";

export const INSTALL = /(^|[\s;&|(])(?:bun\s+(?:install|i)|npm\s+(?:ci|install|i)|pnpm\s+(?:install|i)|yarn(?:\s+install)?)(?=\s|$|[;&|)])/;
const FROZEN = /--frozen-lockfile|--immutable|--locked|\bnpm\s+ci\b/;
const GLOBAL = /\s(?:-g|--global)(?=\s|$)/;
export const isDockerfile = (f) => /(^|\/)(Dockerfile(\.[\w.-]+)?|[\w.-]+\.Dockerfile)$/.test(f) && !/\.(md|txt|rst|adoc|html)$/i.test(f) && !/(^|\/)(node_modules|vendor)\//.test(f);
// The user an official image already has: the fixer switches to it. Others are left to a person.
export const IMAGE_USER = [[/^(?:docker\.io\/)?oven\/bun(?::|@|$)/, "bun"], [/^(?:docker\.io\/)?(?:library\/)?node(?::|@|$)/, "node"], [/^(?:docker\.io\/)?denoland\/deno(?::|@|$)/, "deno"]];

// Instructions with their first line number: [{ line, op, text }], continuation lines joined with a space.
export function instructions(text) {
  const out = [];
  let cur = null;
  text.split("\n").forEach((raw, i) => {
    if (!cur && (/^\s*#/.test(raw) || !raw.trim())) return;
    const body = raw.replace(/\\\s*$/, "");
    if (cur) cur.text += " " + body.trim(); else cur = { line: i + 1, op: (/^\s*(\w+)/.exec(raw)?.[1] ?? "").toUpperCase(), text: body.trim() };
    if (!/\\\s*$/.test(raw)) { out.push(cur); cur = null; }
  });
  if (cur) out.push(cur);
  return out;
}

export function hitsFor(file, text) {
  if (!isDockerfile(file)) return [];
  const out = [];
  const ins = instructions(text);
  for (const i of ins) {
    if (i.op !== "RUN" || !INSTALL.test(i.text) || GLOBAL.test(i.text)) continue;
    if (!/--ignore-scripts/.test(i.text)) out.push({ file, line: i.line, message: "RUN installs packages without --ignore-scripts (docker:S6505)" });
    if (!FROZEN.test(i.text)) out.push({ file, line: i.line, message: "RUN installs without a frozen lockfile, use npm ci or --frozen-lockfile (docker:S8543)" });
  }
  const from = ins.filter((i) => i.op === "FROM").pop();
  if (from) {
    const image = from.text.split(/\s+/).slice(1).find((w) => !w.startsWith("--")) ?? "";
    const users = ins.filter((i) => i.op === "USER" && i.line > from.line);
    const last = users.length ? users[users.length - 1].text.split(/\s+/)[1] : null;
    const rootish = last == null || /^(root|0)(:|$)/.test(last);
    if (rootish && image !== "scratch" && !/:nonroot\b|-nonroot\b/.test(image)) out.push({ file, line: from.line, message: `the final stage (${image}) runs as root: add a non-root USER (docker:S6471)` });
  }
  return out;
}

export function run({ files, cfg, read }) {
  const baseline = cfg?.dockerfile_safety?.baseline ?? {};
  const findings = [];
  for (const f of files) {
    if (!isDockerfile(f)) continue;
    const text = read(f);
    if (text == null) continue;
    const hits = hitsFor(f, text);
    if (hits.length > Number(baseline[f] ?? 0)) findings.push(...hits);
  }
  return { pass: findings.length === 0, findings };
}
