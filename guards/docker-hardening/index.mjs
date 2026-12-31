// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
//
// Mirrors SonarCloud docker:S6505 (install scripts, and `npx --yes`), S8543 (unpinned npx/bunx), S6470 (recursive or glob COPY) and
// S6471 (the image runs as root) and S6504 (a plain user owns files copied into a system folder). Checks Dockerfiles. Its own guard so repos that block install-ignore-scripts are not
// made stricter by a pin bump.
// Existing hits are frozen in docs/gel.json as "docker_hardening": {"baseline": {"<file>": <count>}}.
export const name = "docker-hardening";

// A Dockerfile under test fixtures or an import corpus is example input: nobody runs its image.
export const isDockerfile = (f) => /(^|\/)(Dockerfile(\.[\w.-]+)?|[\w.-]+\.Dockerfile)$/.test(f) && !/(^|\/)(node_modules|vendor|fixtures|e2e\/corpus)\//.test(f);
const INSTALL = /(^|[\s;&|(`'"])(?:bun\s+(?:install|add|i)|npm\s+(?:ci|install|add|i)|pnpm\s+(?:install|add|i)|yarn\s+(?:install|add))(?=\s|$|[;&|)`'"])/;
const FROZEN = /--frozen-lockfile|--immutable|--locked|\bnpm\s+ci\b/;
// an install that names a package (or is global) does not install from the lockfile
const ADDS = /\s(?:-g|--global)(?=\s|$)|\b(?:install|add|i)\s+(?:-\S+\s+)*[@\w]/;
const RUNNER = /(?:^|[\s;&|(])(?:npx|bunx|bun\s+x)\s+((?:-[\w-]+\s+)*)([^\s;&|)-][^\s;&|)]*)/;

// Folders that hold what the image runs and serves. An app's own folder (/app, /usr/src/app) is not one: SonarCloud does not flag it.
const SYSTEM_DIR = /^\/(?:etc|(?:usr\/(?:local\/)?)?(?:s?bin|lib|share))\//;
/** The non-root user a COPY or ADD gives files in a system folder to, or null (S6504). */
export function systemOwner(rest) {
  const owner = /(?:^|\s)--chown=([^\s:]+)/.exec(rest)?.[1];
  if (!owner || /^(?:root|0)$/.test(owner)) return null;
  // the last word is the target; the exec form `["a", "/etc/a"]` leaves quotes and a bracket around it
  let target = rest.trim().split(/\s+/).pop();
  while (target && `"']`.includes(target.at(-1))) target = target.slice(0, -1);
  if (target.startsWith('"') || target.startsWith("'")) target = target.slice(1);
  return SYSTEM_DIR.test(target) ? owner : null;
}

// `echo "bun install stalled, retry"` only prints the words. Read with string checks: a pattern for this backtracks.
function onlyPrints(cmd) {
  const t = cmd.trim();
  if (!/^(?:echo|printf)\s/.test(t)) return false;
  const arg = t.slice(t.search(/\s/)).trim();
  const quote = arg[0];
  if (arg.length < 2 || (quote !== '"' && quote !== "'") || arg.at(-1) !== quote) return false;
  const inner = arg.slice(1, -1);
  return !inner.includes(quote) && (quote === "'" || !(inner.includes("`") || inner.includes("$(")));
}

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
  const stages = new Map(); // stage name -> the user it ends with, which a `FROM <stage>` keeps
  for (const { line, text: t } of instructions(text)) {
    const [, op, rest = ""] = /^\s*(\w+)\s(.*)$/s.exec(t) ?? [];
    const kw = op?.toUpperCase();
    if (kw === "FROM") {
      const [image, as, stage] = rest.trim().split(/\s+/).filter((w) => !w.startsWith("--"));
      from = { line, image: rest, stage: as?.toUpperCase() === "AS" ? stage.toLowerCase() : null };
      user = stages.get(image.toLowerCase()) ?? null;
    }
    if (kw === "USER") user = rest.trim();
    if (from?.stage) stages.set(from.stage, user);
    if (kw === "RUN") {
      const cmds = rest.split(/&&|;|\|\|/).filter((c) => !onlyPrints(c));
      // `--lockfile-only` installs nothing, and what follows it installs from the lockfile it just wrote
      const locks = cmds.findIndex((c) => c.includes("--lockfile-only"));
      // the line says why the scripts have to run
      const note = rest.indexOf("NOSONAR");
      const scriptsMeant = note > 0 && rest.slice(0, note).trimEnd().endsWith("#") && rest.slice(note).includes("S6505");
      for (const cmd of cmds) if (INSTALL.test(cmd) && !scriptsMeant && !/--ignore-scripts|--lockfile-only/.test(cmd)) out.push({ file, line, message: `install runs dependency scripts, add --ignore-scripts (S6505): ${cmd.trim().slice(0, 80)}` });
      for (const [i, cmd] of cmds.entries()) if (INSTALL.test(cmd) && !FROZEN.test(cmd) && !ADDS.test(cmd) && (locks < 0 || i < locks)) out.push({ file, line, message: `install without a frozen lockfile, use npm ci or --frozen-lockfile (S8543): ${cmd.trim().slice(0, 80)}` });
      // `npx --yes` installs the package on demand and runs its lifecycle scripts, pinned or not (S6505)
      for (const cmd of cmds) if (/(?:^|[\s(])npx\s/.test(cmd) && /\s(?:--yes|-y)(?=\s|$)/.test(cmd) && !/--ignore-scripts/.test(cmd)) out.push({ file, line, message: `\`npx --yes\` installs on demand and runs lifecycle scripts: install the tool with --ignore-scripts first (S6505): ${cmd.trim().slice(0, 80)}` });
      const m = RUNNER.exec(rest);
      if (m && !/--no-install/.test(m[1]) && !m[2].replace(/^@/, "").includes("@") && !m[2].startsWith("$")) out.push({ file, line, message: `unpinned "${m[2]}" run at build: pin it as ${m[2]}@<version> (S8543)` });
    }
    if (kw === "COPY" || kw === "ADD") {
      const owner = systemOwner(rest);
      if (owner) out.push({ file, line, message: `"${owner}" owns files copied into a system folder and can change them: leave them to root (S6504)` });
    }
    if ((kw === "COPY" || kw === "ADD") && !/--from=/.test(rest)) {
      const sources = rest.replace(/--\S+\s+/g, "").trim().split(/\s+/).slice(0, -1);
      // `folder/*.ts` names the folder and the kind of file it needs
      if (sources.some((s) => s === "." || s === "./" || (s.includes("*") && !/\/\*\.\w+$/.test(s)))) out.push({ file, line, message: `copies the build context with "${sources.join(" ")}": name the files or folders it needs (S6470)` });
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
