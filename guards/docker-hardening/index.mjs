// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
//
// Mirrors SonarCloud docker:S6505 (install scripts, and `npx --yes`), S8543 (unpinned npx/bunx), S6470 (recursive or glob COPY) and
// S6471 (the image runs as root). Checks Dockerfiles. Its own guard so repos that block install-ignore-scripts are not
// made stricter by a pin bump.
// Existing hits are frozen in docs/gel.json as "docker_hardening": {"baseline": {"<file>": <count>}}.
export const name = "docker-hardening";

export const isDockerfile = (f) => /(^|\/)(Dockerfile(\.[\w.-]+)?|[\w.-]+\.Dockerfile)$/.test(f) && !/(^|\/)(node_modules|vendor)\//.test(f);
const INSTALL = /(^|[\s;&|(`'"])(?:bun\s+(?:install|add|i)|npm\s+(?:ci|install|add|i)|pnpm\s+(?:install|add|i)|yarn\s+(?:install|add))(?=\s|$|[;&|)`'"])/;
const FROZEN = /--frozen-lockfile|--immutable|--locked|\bnpm\s+ci\b/;
// an install that names a package (or is global) does not install from the lockfile
const ADDS = /\s(?:-g|--global)(?=\s|$)|\b(?:install|add|i)\s+(?:-\S+\s+)*[@\w]/;
const RUNNER = /(?:^|[\s;&|(])(?:npx|bunx|bun\s+x)\s+((?:-[\w-]+\s+)*)([^\s;&|)-][^\s;&|)]*)/;

// Instructions with `\` continuations joined, each with its first line number.
function instructions(text) {
  const out = [];
  let cur = null;
  text.split("\n").forEach((raw, i) => {
    const line = raw.replace(/\r$/, "");
    if (/^\s*#/.test(line)) return;
    if (!cur) cur = { line: i + 1, text: "" };
    const trimmed = line.trimEnd();
    const continues = trimmed.endsWith("\\");
    cur.text += continues ? `${trimmed.slice(0, -1)} ` : line;
    if (!continues) { if (cur.text.trim()) out.push(cur); cur = null; }
  });
  if (cur?.text.trim()) out.push(cur);
  return out;
}

export function hitsFor(file, text) {
  if (!isDockerfile(file)) return [];
  const out = [];
  let from = null, user = null;
  for (const { line, text: t } of instructions(text)) {
    const [, op, rest = ""] = /^\s*(\w+)\s(.*)$/s.exec(t) ?? [];
    const kw = op?.toUpperCase();
    if (kw === "FROM") { from = { line, image: rest }; user = null; }
    if (kw === "USER") user = rest.trim();
    if (kw === "RUN") {
      for (const cmd of rest.split(/&&|;|\|\|/)) if (INSTALL.test(cmd) && !/--ignore-scripts/.test(cmd)) out.push({ file, line, message: `install runs dependency scripts, add --ignore-scripts (S6505): ${cmd.trim().slice(0, 80)}` });
      for (const cmd of rest.split(/&&|;|\|\|/)) if (INSTALL.test(cmd) && !FROZEN.test(cmd) && !ADDS.test(cmd)) out.push({ file, line, message: `install without a frozen lockfile, use npm ci or --frozen-lockfile (S8543): ${cmd.trim().slice(0, 80)}` });
      // `npx --yes` installs the package on demand and runs its lifecycle scripts, pinned or not (S6505)
      for (const cmd of rest.split(/&&|;|\|\|/)) if (/(?:^|[\s(])npx\s/.test(cmd) && /\s(?:--yes|-y)(?=\s|$)/.test(cmd) && !/--ignore-scripts/.test(cmd)) out.push({ file, line, message: `\`npx --yes\` installs on demand and runs lifecycle scripts: install the tool with --ignore-scripts first (S6505): ${cmd.trim().slice(0, 80)}` });
      const m = RUNNER.exec(rest);
      if (m && !/--no-install/.test(m[1]) && !m[2].replace(/^@/, "").includes("@") && !m[2].startsWith("$")) out.push({ file, line, message: `unpinned "${m[2]}" run at build: pin it as ${m[2]}@<version> (S8543)` });
    }
    if ((kw === "COPY" || kw === "ADD") && !/--from=/.test(rest)) {
      const sources = rest.replace(/--\S+\s+/g, "").trim().split(/\s+/).slice(0, -1);
      if (sources.some((s) => s === "." || s === "./" || s.includes("*"))) out.push({ file, line, message: `copies the build context with "${sources.join(" ")}": name the files or folders it needs (S6470)` });
    }
  }
  // distroless :nonroot and unprivileged images already run as a plain user
  if (from && !/nonroot|unprivileged/i.test(from.image) && (user == null || /^(root|0)(:|$)/.test(user))) out.push({ file, line: from.line, message: "the final image runs as root: add a USER instruction (S6471)" });
  return out;
}

export function run({ files, cfg, read }) {
  const baseline = cfg?.docker_hardening?.baseline ?? {};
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
