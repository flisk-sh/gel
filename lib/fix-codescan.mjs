// Fixers for the code-scanning alerts GEL can rewrite with a rule, no model (the alerts SonarCloud and CodeQL raise in the org):
//   install-ignore-scripts  githubactions:S6505   add `--ignore-scripts` to a workflow install
//   workflow-global-install  githubactions:S6505  the same for `npm install --global`, which install-ignore-scripts leaves
//   workflow-pipe-to-shell  githubactions:S8482  `curl <github raw script> | bash` -> download at a pinned commit, check its SHA-256, run it
//   frozen-install          githubactions:S8543   `bun install` -> `bun install --frozen-lockfile`, bare `npm install` -> `npm ci`
//   docker-hardening       docker:S6505, docker:S8543, docker:S6471   the same two in a `RUN`, and `USER bun|node|deno` before CMD;
//                          a global install, `npx --yes`, a damaged bun.lock hash and an already broken image are in lib/docker-install.mjs
//   html-sanitization         js/incomplete-sanitization            escape the backslash first: `.replace(/\\/g, "\\\\")`
//                             js/bad-tag-filter                    `<\/script>` in a regex becomes `<\/script\b[^>]*>`
//                           js/incomplete-url-substring-sanitization  `.startsWith("https://host")` -> `.startsWith("https://host/")`
//                           js/incomplete-multi-character-sanitization  `.replace(/<[^>]+>/g, "")` -> `.split("<").map(...).join("")`, keeping a `<` that opens no tag
// Each edits only the line a guard names and returns null for what it cannot prove safe; the guards then decide if it is better.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { backslashEscape, ESCAPE } from "../guards/html-sanitization/index.mjs";
import { parse as shellParse } from "../guards/curl-https-only/index.mjs";
import { systemOwner } from "../guards/docker-hardening/index.mjs";
import { isTestPath } from "./fs.mjs";
import { npmHasInstallScript, quietTool } from "./docker-install.mjs";


// The user an official image already has: the fixer switches to it. Others are left to a person.
const IMAGE_USER = [[/^(?:docker\.io\/)?oven\/bun(?::|@|$)/, "bun"], [/^(?:docker\.io\/)?(?:library\/)?node(?::|@|$)/, "node"], [/^(?:docker\.io\/)?denoland\/deno(?::|@|$)/, "deno"]];
// a startsWith() of an http(s) origin with nothing after the host
const URL_CHECK = /\.(startsWith)\(\s*(["'`])(https?:\/\/[a-z0-9.-]+\.[a-z]+)\2\s*\)/i;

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

// `yarn)` is a case label (`yarn) yarn install ;;`), not an install: adding a flag to it broke flisk-sh/.github's package-manager switch.
// The install command on a line: `bun install`, `npm ci`, `pnpm i`, `yarn` or `yarn install`. Not `npm install <pkg>` for frozen.
const VERB = /(^|[\s;&|(`'"])(bun\s+(?:install|i)|npm\s+(?:ci|install|i)|pnpm\s+(?:install|i)|yarn(?:\s+install|(?!\))))(?=\s|$|[;&|)`'"])/;
// what follows the verb up to the end of that command (`&&`, `;`, `|`, a closing quote or the line end)
const argsAfter = (line, end) => /^[^;&|)`'"\n]*/.exec(line.slice(end))[0];

// global: also a global install (`npm install --global npm@12`), which install-ignore-scripts leaves and workflow-global-install fixes
// Yarn 2+ has no --ignore-scripts flag (a line with its `--immutable` would fail): YARN_ENABLE_SCRIPTS=false does the same.
export function addIgnoreScripts(line, { global = false } = {}) {
  const m = VERB.exec(line);
  // the env var sits before the command, so look at the whole segment: two findings on one line must not add it twice (flisk-sh/.github got it doubled)
  if (!m || /--ignore-scripts/.test(argsAfter(line, m.index + m[0].length)) || /YARN_ENABLE_SCRIPTS=(?:false|0)/.test(line) || (!global && /\s(?:-g|--global)(?=\s|$)/.test(line))) return null;
  const end = m.index + m[0].length;
  if (m[2].startsWith("yarn") && /--immutable/.test(argsAfter(line, end))) return `${line.slice(0, m.index + m[1].length)}YARN_ENABLE_SCRIPTS=false ${line.slice(m.index + m[1].length)}`;
  return `${line.slice(0, end)} --ignore-scripts${line.slice(end)}`;
}

// Every install on a shell line (`a || bun install`), each with --ignore-scripts.
export function addIgnoreScriptsAll(line, opts) {
  const parts = line.split(/(&&|\|\||;|\|)/);
  const next = parts.map((p) => addIgnoreScripts(p, opts) ?? p).join("");
  return next === line ? null : next;
}

// `npx tsc` / `bunx vitest` / `bun x tsc` run what the lockfile installed, not whatever the registry serves today (S8543). Only for a
// package some package.json of the repo depends on (or the package that ships the bin: tsc is typescript's), so the install step before
// it already put it in node_modules and --no-install cannot make the step fail for a missing tool.
const BIN_PACKAGE = { tsc: "typescript", tsserver: "typescript", biome: "@biomejs/biome" };
export function noInstallRunner(line, pkg, deps) {
  if (!pkg || !(deps.has(pkg) || deps.has(BIN_PACKAGE[pkg]))) return null;
  // the runner whose first non-flag word is the package, so two runners on one line are fixed one at a time
  const next = line.replace(/(^|[\s;&|(`'"])(npx|bunx|bun\s+x)((?:\s+-[\w-]+)*)(\s+)([^\s;&|)`'"-][^\s;&|)`'"]*)/g, (all, pre, run, flags, sp, word) =>
    word !== pkg || /--no(?:-install)?(?=\s|$)/.test(flags) ? all : `${pre}${run} ${run === "npx" ? "--no" : "--no-install"}${flags}${sp}${word}`);
  return next === line ? null : next;
}

// What a global install at @latest or with no version becomes: the version the registry serves today, as `name@1.2.3`.
export function pinGlobalInstall(line, pkg, resolve) {
  const name = pkg.endsWith("@latest") ? pkg.slice(0, -"@latest".length) : pkg;
  const version = name && !name.includes("@", 1) ? resolve(name) : null;
  if (!version || !/^\d+\.\d+\.\d+/.test(version)) return null;
  const next = line.replace(new RegExp(`(^|[\\s"'])${pkg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=$|[\\s"';&|)])`), (_, pre) => `${pre}${name}@${version}`);
  return next === line ? null : next;
}
export function npmLatest(name, run = spawnSync) {
  const r = run("npm", ["view", name, "version"], { encoding: "utf8", timeout: 60_000 });
  return r.status === 0 ? String(r.stdout).trim() : null;
}

// `curl https://raw.githubusercontent.com/o/r/master/install.sh | bash` runs whatever the branch holds that second (S8482). The fix
// downloads the script as it is at the commit the branch points to today, checks its SHA-256 and only then runs it. A branch that
// moves later no longer changes what the job runs; a person bumps the commit and the digest together.
// GitHub answers 503 now and then, and one such answer kept a pull request red for hours (docs/adr/0056)
const RETRIES = "--retry 5 --retry-all-errors ";
const RAW_PIPE = /^(?<head>.*?\bcurl\b)(?<flags>[^|]*?)(?<url>https:\/\/raw\.githubusercontent\.com\/(?<o>[\w.-]+)\/(?<r>[\w.-]+)\/(?<ref>[^/\s|"']+)\/(?<path>[^\s|"']+))(?<rest>[^|]*)\|\s*(?<sudo>sudo\s+(?:-\S+\s+)*)?(?<sh>bash|sh)(?<args>(?:\s[^|;&]*)?)$/;
export function verifiedScript(line, resolve) {
  const m = RAW_PIPE.exec(line.trimEnd());
  if (!m || /\s-\w*o\b|--output\b|\$/.test(m.groups.flags + m.groups.rest + m.groups.path)) return null;
  const { head, flags, o, r, ref, path, rest, sudo = "", sh, args } = m.groups;
  const pinned = resolve({ o, r, ref, path });
  if (!pinned?.sha || !/^[0-9a-f]{64}$/.test(pinned.digest ?? "")) return null;
  const at = head.search(/\bcurl\b/);
  const prefix = head.slice(0, at);
  const file = '"$RUNNER_TEMP/gel-install.sh"';
  const cmds = [
    `${head.slice(at)}${flags}${/--retry\b/.test(flags + rest) ? "" : RETRIES}-o ${file} https://raw.githubusercontent.com/${o}/${r}/${pinned.sha}/${path}${rest}`.trimEnd(),
    `echo "${pinned.digest}  $RUNNER_TEMP/gel-install.sh" | shasum -a 256 -c -`,
    `${sudo}${sh} ${file}${args}`.trimEnd(),
  ];
  const run = /^(\s*)(- )?run:\s+$/.exec(prefix);
  if (run) {
    const pad = `${run[1]}${run[2] ? "  " : ""}  `;
    return [`${run[1]}${run[2] ?? ""}run: |`, ...cmds.map((c) => pad + c)].join("\n");
  }
  // a line inside a `run: |` block: three lines at the same indent
  return /^\s*$/.test(prefix) ? cmds.map((c) => prefix + c).join("\n") : null;
}
// the commit a GitHub raw URL's branch or tag points to, and the SHA-256 of the file at that commit
export function resolveRaw({ o, r, ref, path }, run = spawnSync, get = (u) => run("curl", ["--proto", "=https", "-fsSL", "--max-time", "60", u], { encoding: "buffer" })) {
  const sha = /^[0-9a-f]{40}$/.test(ref) ? ref : (() => { const x = run("gh", ["api", `repos/${o}/${r}/commits/${ref}`, "-q", ".sha"], { encoding: "utf8", timeout: 60_000 }); return x.status === 0 ? String(x.stdout).trim() : null; })();
  if (!sha) return null;
  const body = get(`https://raw.githubusercontent.com/${o}/${r}/${sha}/${path}`);
  return body.status === 0 && body.stdout?.length ? { sha, digest: createHash("sha256").update(body.stdout).digest("hex") } : null;
}

// `curl -fsSL https://...` -> `curl --proto =https -fsSL https://...`, only when every URL the command names is https: a literal
// one, `${VAR:-https://...}`, or a variable the same file sets to a literal https:// value. Unquoted, so it is safe inside either
// kind of quotes. The command may continue over lines with `\`; only the first line is edited.
// The guard's shell reader splits the words, so a quoted header, a redirection or an output file is not taken for a URL.
const CURL_VALUE_SHORT = "AbcCdDeEFhHKmoPQrtTuUwxXyYz";
const CURL_VALUE_LONG = /^--(?:output|header|data|data-raw|data-binary|data-ascii|data-urlencode|write-out|user|request|user-agent|referer|cookie|cookie-jar|max-time|connect-timeout|retry|retry-delay|retry-max-time|upload-file|form|form-string|dump-header|cacert|cert|key|resolve|connect-to|proxy|limit-rate|range|output-dir|doh-url)$/;
// The arguments of every `curl -...` in this shell text, also inside `$(...)` and quoted scripts.
function curlCalls(text) {
  const { cmds, subs } = shellParse(text);
  const calls = subs.flatMap(curlCalls);
  for (const { words } of cmds) {
    const at = words.findIndex((w, i) => w.text === "curl" && words[i + 1]?.text.startsWith("-"));
    if (at >= 0) calls.push(words.slice(at + 1).map((w) => w.text));
    for (const w of at >= 0 ? words.slice(0, at) : words) calls.push(...w.quoted.filter((q) => /\bcurl\s/.test(q)).flatMap(curlCalls));
  }
  return calls;
}
function curlUrls(args) {
  const urls = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith("--")) { if (CURL_VALUE_LONG.test(a)) i++; else if (a.startsWith("--url=")) urls.push(a.slice(6)); }
    else if (a.startsWith("-")) { const at = [...a].findIndex((ch, k) => k > 0 && CURL_VALUE_SHORT.includes(ch)); if (at === a.length - 1) i++; }
    else if (!/^[{}]$/.test(a)) urls.push(a);
  }
  return urls;
}
export function curlHttpsOnly(line, ctx = {}) {
  const { rest = [], text = "" } = ctx;
  if (!/\bcurl\s+-/.test(line)) return null;
  let cmd = line;
  for (let k = 0; /\\\s*$/.test(cmd) && k < rest.length; k++) cmd = cmd.replace(/\\\s*$/, " ") + rest[k];
  if (/--proto\b|\bhttp:\/\//.test(cmd)) return null;
  const calls = curlCalls(cmd.replace(/\\\s*$/, ""));
  if (calls.length !== 1) return null;
  const urls = curlUrls(calls[0]);
  const setsHttps = (name) => new RegExp(`^\\s*(?:(?:export|readonly|local|declare)\\s+)?${name}=["']?https://`, "m").test(text);
  const literalOrKnown = (u) => /^(?:\$\{\w+:?-)?https:\/\//.test(u) || /^\$\{?(\w+)\}?(?:\/|$)/.test(u) && setsHttps(/^\$\{?(\w+)/.exec(u)[1]);
  if (!urls.length || !urls.every(literalOrKnown)) return null;
  return line.replace(/\bcurl(?=\s+-)/, "curl --proto =https");
}

// locks: which lockfiles the install can see ({ bun, npm, pnpm, yarn }: true). Returns null when it cannot freeze safely.
export function freezeInstall(line, locks) {
  const m = VERB.exec(line);
  if (!m) return null;
  const end = m.index + m[0].length;
  const rest = argsAfter(line, end);
  if (/--frozen-lockfile|--immutable|--locked/.test(rest) || /^npm\s+ci/.test(m[2])) return null;
  // a package name after the verb adds a dependency: that is not an install from the lockfile, a person decides
  if (rest.split(/\s+/).some((w) => w && !w.startsWith("-"))) return null;
  const tool = m[2].split(/\s+/)[0];
  if (!locks[tool]) return null;
  if (tool === "npm") return `${line.slice(0, m.index + m[1].length)}npm ci${line.slice(end)}`;
  return `${line.slice(0, end)} --frozen-lockfile${line.slice(end)}`;
}

const LOCK_FILES = { bun: ["bun.lock", "bun.lockb"], npm: ["package-lock.json", "npm-shrinkwrap.json"], pnpm: ["pnpm-lock.yaml"], yarn: ["yarn.lock"] };
// lockfiles at the repo root or next to any package.json the tree has (a workflow may cd into it)
// A frozen install fails when the lockfile is behind package.json (flisk-sh/readme-score: bun.lock held biome ^2.6.7, package.json
// said ^2.6.11), so the fix would turn a green CI red. Ask the tool itself: bun and npm both check without installing.
const SYNC_CHECK = { bun: ["bun", ["install", "--frozen-lockfile", "--ignore-scripts", "--dry-run"]], npm: ["npm", ["ci", "--dry-run", "--ignore-scripts"]] };
export function lockInSync(dir, tool, run = spawnSync) {
  const c = SYNC_CHECK[tool];
  if (!c) return true;
  const r = run(c[0], c[1], { cwd: dir, encoding: "utf8", timeout: 180_000, env: { PATH: process.env.PATH, HOME: process.env.HOME } });
  return r.error ? true : r.status === 0; // tool missing or timed out: cannot tell, the PR's own CI will
}
export function repoLocks(root, files = [], verify = lockInSync) {
  const dirs = new Set(["", ...files.filter((f) => /(^|\/)package\.json$/.test(f)).map((f) => (f.includes("/") ? dirname(f) + "/" : ""))]);
  return Object.fromEntries(Object.entries(LOCK_FILES).map(([t, names]) => {
    const withLock = [...dirs].filter((d) => names.some((n) => existsSync(join(root, d + n))));
    return [t, withLock.length > 0 && withLock.every((d) => verify(join(root, d), t))];
  }));
}

// Dockerfile: the lockfiles a `COPY` brings into the stage before line `upTo`, by exact name (a glob like `bun.lock*` may copy nothing)
function copiedLocks(ins, upTo) {
  let start = 0;
  ins.forEach((i, k) => { if (i.op === "FROM" && i.line <= upTo) start = k; });
  const copied = ins.slice(start).filter((i) => (i.op === "COPY" || i.op === "ADD") && i.line < upTo).flatMap((i) => i.text.split(/\s+/).slice(1));
  return Object.fromEntries(Object.entries(LOCK_FILES).map(([t, names]) => [t, copied.some((w) => names.includes(w.slice(w.lastIndexOf("/") + 1)))]));
}

// `COPY package.json bun.lock* ./` -> the lockfile by name, or nothing when the folder has none (S6470). Only for a
// COPY that takes package.json from a Dockerfile's own folder; `.` and other globs stay for a person.
export function explicitLockCopy(given, dir) {
  // `package*.json` is package.json and npm's lockfile, when there is one
  const line = given.replace(/\spackage\*\.json(?=\s)/, () => ` package.json${existsSync(join(dir, "package-lock.json")) ? " package-lock.json" : ""}`);
  if (!/^\s*COPY\s/i.test(line) || !/\spackage\.json\s/.test(line) || /--from=/.test(line) || !existsSync(join(dir, "package.json"))) return null;
  const next = line.replace(/\s(bun\.lock|package-lock|yarn\.lock|pnpm-lock)(\.yaml|\.json)?\*(?=\s)/, (_, name, ext = "") => {
    const found = [name + ext, ...(name === "bun.lock" ? ["bun.lockb"] : [])].filter((f) => existsSync(join(dir, f)));
    return found.map((f) => ` ${f}`).join("");
  });
  return next === given ? null : next;
}

// `COPY --chown=nginx:nginx dist /usr/share/nginx/html` -> root keeps the files and the mode lets every user read them (S6504).
// A path that ends in a file name gets 644, a folder 755. A mode the line already sets stays.
export function rootOwnedCopy(line) {
  const head = /^\s*(?:COPY|ADD)\s+/i.exec(line)?.[0];
  if (!head) return null;
  const rest = line.slice(head.length).trimEnd();
  if (rest.endsWith("\\") || !systemOwner(rest)) return null;
  const sources = rest.split(/\s+/).filter((w) => !w.startsWith("--")).slice(0, -1);
  const mode = sources.every(isFileName) ? "644" : "755";
  return head + rest.replace(/--chown=\S+\s+/, /--chmod=/.test(rest) ? "" : `--chmod=${mode} `);
}

function isFileName(path) {
  const name = path.slice(path.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  return dot > 0 && /^\w+$/.test(name.slice(dot + 1));
}

export const TEST_FILE = /(?:(?:^|\/)(?:tests?|__tests__|e2e)\/|\.(?:test|spec)\.\w+$)/;
const LEFT_OUT = new Set(["test", "tests", "__tests__", "e2e", "node_modules"]);
// `COPY . .` -> the tracked files and folders next to the Dockerfile, without tests and dot files (S6470). Only for a
// small package in its own folder; at the repo root the list is too long to keep right. The docker build gate proves it.
// A dot file or folder the package.json names stays: a Flisk resource's `prebuild` reads `.autogenerated/vite.config...`
// (flisk-person-crud-example's person-app did not build without it).
// Without a package.json (a Python service, a folder of scripts), or with `--chown`, nothing says which dot files the image needs, so
// they stay, all but git's and Docker's own and `.env` files (flisk-task-starter, flisk-marketplaces).
const DOT_OUT = /^\.(?:git|dockerignore$|env)/;
export function explicitCopy(line, dir, files, pkgText = "") {
  const m = /^COPY\s+((?:--(?:chown|chmod)=[^\s$]+\s+)*)\.\/?\s+\.\/?$/.exec(line.trimEnd());
  if (dir === "." || !m) return null;
  const flags = m[1].replace(/\s+/g, " ");
  const keepDots = Boolean(flags) || !files.includes(`${dir}/package.json`);
  const top = new Map();
  for (const f of files.filter((x) => x.startsWith(`${dir}/`))) {
    const [name, ...rest] = f.slice(dir.length + 1).split("/");
    const named = name.startsWith(".") && new RegExp(`(?:^|[^\\w.])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w.-])`).test(pkgText);
    if (!LEFT_OUT.has(name) && !/\s/.test(name) && (named || (keepDots && name.startsWith(".") ? !DOT_OUT.test(name) : !/^(?:\.|Dockerfile)/.test(name)))) top.set(name, rest.length > 0);
  }
  const loose = [...top].filter(([, isDir]) => !isDir).map(([n]) => n);
  const dirs = [...top].filter(([, isDir]) => isDir).map(([n]) => n);
  if (!top.size || top.size > 12) return null;
  return [...(loose.length ? [`COPY ${flags}${loose.join(" ")} ./`] : []), ...dirs.map((d) => `COPY ${flags}${d} ./${d}`)].join("\n");
}

// Root on purpose: the final stage names it, or the image drives the mounted Docker socket, which a fixed non-root user
// cannot open (flisk-cli scripts/release/flisk-image.Dockerfile). Returns why, or null when a USER may be added.
export function keepsRoot(text) {
  if (/\bdocker\.sock\b/.test(text)) return "it uses the Docker socket, which needs root";
  const ins = instructions(text);
  const from = ins.filter((i) => i.op === "FROM").pop();
  const declared = ins.some((i) => i.line > (from?.line ?? 0) && i.op === "USER" && /^\s*USER\s+(?:root|0)(?::\S*)?\s*$/i.test(i.text));
  return declared ? "its Dockerfile declares USER root" : null;
}

export function nonRootUser(text) {
  if (keepsRoot(text)) return null;
  const ins = instructions(text);
  const from = ins.filter((i) => i.op === "FROM").pop();
  if (!from) return null;
  const image = from.text.split(/\s+/).slice(1).find((w) => !w.startsWith("--")) ?? "";
  const user = IMAGE_USER.find(([re]) => re.test(image))?.[1];
  if (!user) return null;
  const stage = ins.filter((i) => i.line > from.line);
  const cmd = stage.find((i) => i.op === "CMD" || i.op === "ENTRYPOINT");
  // a USER the stage already sets is a choice someone made (the flisk CLI image needs root for the Docker socket)
  if (stage.some((i) => i.op === "USER")) return null;
  // after the last RUN, so every build step still runs as root; and only when no RUN comes after the start command
  if (!cmd || stage.some((i) => i.op === "RUN" && i.line > cmd.line)) return null;
  const lines = text.split("\n");
  lines.splice(cmd.line - 1, 0, `USER ${user}`);
  return lines.join("\n");
}

export function escapeBackslashFirst(line) {
  const e = ESCAPE.exec(line);
  if (!backslashEscape(e)) return null;
  return `${line.slice(0, e.index)}.replace(/\\\\/g, "\\\\\\\\")${line.slice(e.index)}`;
}

export function urlWithSlash(line) {
  const u = URL_CHECK.exec(line);
  if (!u || u[1] !== "startsWith") return null; // includes / endsWith / indexOf need a URL parse: a person rewrites them
  const at = u.index + u[0].indexOf(u[3]) + u[3].length;
  return `${line.slice(0, at)}/${line.slice(at)}`;
}

// CodeQL flags any regex that strips tags in one pass (citable alert 28 rejected an added `|<`), so no regex: split at
// every `<`, drop up to the next `>`. A `<` before a space, a digit, `=` or `-` opens no tag and stays (`in < 5 minutes`);
// every other one goes, so no `<` followed by a tag name can come out.
export function stripEveryTag(line) {
  const next = line.replace(/\.replace(?:All)?\(\s*\/<\[\^>\][*+]>(?:\|<)?\/g\s*,\s*(["'])(\s*)\1\s*\)/, (_, q, sep) => {
    const tag = `${sep ? `${q}${sep}${q} + ` : ""}part.slice(part.indexOf(">") + 1)`;
    return `.split("<").map((part, i) => (!i ? part : /^[\\s\\d=-]/.test(part) ? "<" + part : ${tag})).join("")`;
  });
  return next === line ? null : next;
}

// `[\s\S]*?<\/script>` misses `</script >` and `</script x>`, which a browser accepts. Only an end tag after a regex's own
// "anything" token is touched, so a `<\/script>` inside a string stays as it is. The new pattern matches all the old one did.
export function looseEndTag(line) {
  const next = line.replace(/((?:\[\\s\\S\]|\[\^<\]|\.)[*+]\??\)?<\\\/(?:script|style))(?:\\s\*)?>/g, "$1\\b[^>]*>");
  return next === line ? null : next;
}

const WHY = {
  "install-ignore-scripts": "only installs get --ignore-scripts; an unpinned npx/bunx of a package the repo does not depend on, and `npx --yes`, need a person",
  "frozen-install": "no lockfile for this tool, a lockfile that is out of date with package.json (a frozen install would fail), or the line adds a named package",
  "workflow-global-install": "the registry gave no version for the package, or the line is not a plain global install",
  "workflow-pipe-to-shell": "only a script on raw.githubusercontent.com, piped straight into sh or bash, can be pinned and checked mechanically; any other download is for a person",
  "curl-https-only": "a URL of the command is not a literal https:// address (or `${VAR:-https://...}`), or a variable the file does not set to one",
  "shell-install-scripts": "the install is not on the line the guard named",
  "docker-hardening": "a global install or `npx --yes` of a package with an install script (or no answer from the registry), no lockfile is copied into the stage by exact name, the image has no known non-root user, or the stage sets its own USER",
  "html-sanitization": "needs a URL parse or a loop, not a one-line rewrite",
};

// findings: the guard's findings ({ file, line, message }). Returns { files, fixed, unresolved }.
// A test or fixture file holds bad code on purpose, as input for the test: "fixing" it changes what the test checks (#303
// rewrote tests/fix-codescan.test.mjs this way and turned main's selftest red). Its findings are left for a person.
export const isTestFile = (file) => /(^|\/)(tests?|__tests__|spec|fixtures?)\//.test(file) || /\.(test|spec)\.[cm]?[jt]sx?$/.test(file);

// What Vite's own templates put in src/vite-env.d.ts: the types of import.meta.env and asset imports.
export const VITE_ENV = '/// <reference types="vite/client" />\n';

export function fixCodeScan(guard, root, findings, files = [], opts = {}) {
  const byFile = new Map();
  const changedFiles = [], unresolved = [];
  for (const f of findings) {
    if (isTestFile(f.file)) unresolved.push({ file: f.file, line: f.line, why: "a test file: its code is test input, not fixed by GEL" });
    else byFile.set(f.file, [...(byFile.get(f.file) ?? []), f]);
  }
  // install-ignore-scripts freezes the same line too where it can (S8543 next to S6505), so two PRs never edit one line
  const locks = guard === "frozen-install" || guard === "install-ignore-scripts" ? repoLocks(root, files, opts.verify) : null;
  const resolve = opts.resolve ?? npmLatest;
  const resolveScript = opts.resolveScript ?? resolveRaw;
  const asked = new Map(); // one registry question per package
  const hasScript = (spec) => { if (!asked.has(spec)) asked.set(spec, (opts.hasScript ?? npmHasInstallScript)(spec)); return asked.get(spec); };
  const deps = new Set();
  if (guard === "install-ignore-scripts" || guard === "workflow-global-install") {
    for (const f of files.filter((x) => /(^|\/)package\.json$/.test(x))) {
      try { const j = JSON.parse(readFileSync(join(root, f), "utf8")); for (const k of ["dependencies", "devDependencies"]) for (const n of Object.keys(j[k] ?? {})) deps.add(n); } catch { /* not JSON: no dependencies from it */ }
    }
  }
  const unpinned = (msg) => /unpinned "([^"]+)"/.exec(msg)?.[1];
  let fixed = 0;
  // vite-client-types names the file that is missing: write it, never touch one that exists
  if (guard === "vite-client-types") {
    for (const file of byFile.keys()) {
      const path = join(root, file);
      if (!/(^|\/)vite-env\.d\.ts$/.test(file) || existsSync(path)) { unresolved.push({ file, line: 1, why: "the file exists: check its vite/client reference by hand" }); continue; }
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, VITE_ENV);
      changedFiles.push(file);
      fixed++;
    }
    return { files: changedFiles, fixed, unresolved };
  }
  for (const [file, list] of byFile) {
    // a test's strings are inputs and expected outputs: rewriting one changes what the test proves (flisk-sh/gel#303)
    if (guard === "html-sanitization" && TEST_FILE.test(file)) {
      unresolved.push(...list.map((f) => ({ file, line: f.line, why: `${f.message}: a test file is left as written` })));
      continue;
    }
    // A test's string literals are fixtures that show the guard a bad line on purpose: rewriting them breaks the test
    // (flisk-sh/gel#303 did), so a person decides.
    if (isTestPath(file)) { for (const f of list) unresolved.push({ file, line: f.line, why: "a test file: its lines are fixtures, so a person decides" }); continue; }
    const path = join(root, file);
    let text;
    try { text = readFileSync(path, "utf8"); } catch { continue; }
    const original = text;
    // the USER line shifts every line after it, so the line edits go first and the USER insert last
    let wantUser = false;
    const lines = text.split("\n");
    const ins = guard === "docker-hardening" ? instructions(text) : null;
    for (const f of list) {
      if (guard === "docker-hardening" && /S6471/.test(f.message)) { wantUser = true; continue; }
      if (guard === "frozen-install" && /lockfile next to it/.test(f.message)) { unresolved.push({ file, line: f.line, why: f.message }); continue; }
      const i = f.line - 1;
      const line = lines[i];
      let next = null;
      if (guard === "workflow-pipe-to-shell") next = verifiedScript(line, resolveScript);
      else if (guard === "workflow-global-install") {
        const pin = /global install of "([^"]+)" has no fixed version/.exec(f.message)?.[1];
        next = pin ? pinGlobalInstall(line, pin, resolve) : /unpinned/.test(f.message) ? noInstallRunner(line, unpinned(f.message), deps) : /S6505/.test(f.message) ? addIgnoreScriptsAll(line, { global: true }) : null;
      }
      else if (guard === "install-ignore-scripts") {
        next = /unpinned/.test(f.message) ? noInstallRunner(line, unpinned(f.message), deps) : /S6505/.test(f.message) && !/npx --yes/.test(f.message) ? addIgnoreScriptsAll(line) : null;
        if (next != null && /S6505/.test(f.message) && !/unpinned/.test(f.message)) next = freezeInstall(next, locks) ?? next;
      }
      else if (guard === "curl-https-only") next = curlHttpsOnly(line, { rest: lines.slice(i + 1), text });
      else if (guard === "shell-install-scripts") {
        // the guard names the first line of a command continued with `\`: edit the first of its lines that holds the install
        for (let k = i; k < lines.length; k++) {
          const n = addIgnoreScriptsAll(lines[k]);
          if (n != null) { next = n; lines[k] = n; break; }
          if (!/\\\s*$/.test(lines[k])) break;
        }
        if (next != null) { fixed++; continue; }
      }
      else if (guard === "frozen-install") next = freezeInstall(line, locks);
      else if (guard === "docker-hardening" && /S6470/.test(f.message)) next = explicitLockCopy(line, dirname(path)) ?? explicitCopy(line, dirname(file), files, existsSync(join(dirname(path), "package.json")) ? readFileSync(join(dirname(path), "package.json"), "utf8") : "");
      else if (guard === "docker-hardening" && /S6504/.test(f.message)) next = rootOwnedCopy(line);
      else if (guard === "docker-hardening") {
        // a RUN may continue over lines with `\`: edit the first of its lines that holds the install
        const rewrite = (l) => (/S6505/.test(f.message) ? addIgnoreScripts(l) ?? quietTool(l, hasScript) : /frozen lockfile/.test(f.message) ? freezeInstall(l, copiedLocks(ins, f.line)) : null);
        for (let k = i; k < lines.length; k++) {
          const n = rewrite(lines[k]);
          if (n != null) { next = n; lines[k] = n; break; }
          if (!/\\\s*$/.test(lines[k])) break;
        }
        if (next != null) { fixed++; continue; }
      } else if (guard === "html-sanitization") next = /incomplete-sanitization\)/.test(f.message) ? escapeBackslashFirst(line) : /url-substring/.test(f.message) ? urlWithSlash(line) : /one-pass/.test(f.message) ? stripEveryTag(line) : /bad-tag-filter/.test(f.message) ? looseEndTag(line) : null;
      if (next == null || next === line) { unresolved.push({ file, line: f.line, why: `${f.message}: ${WHY[guard]}` }); continue; }
      lines[i] = next; fixed++;
    }
    text = lines.join("\n");
    if (wantUser) {
      const withUser = nonRootUser(text);
      if (withUser) { text = withUser; fixed++; } else unresolved.push({ file, line: list.find((f) => /S6471/.test(f.message)).line, why: `runs as root: ${keepsRoot(text) ?? WHY[guard]}` });
    }
    if (text !== original) { writeFileSync(path, text); changedFiles.push(file); }
  }
  return { files: changedFiles, fixed, unresolved };
}

/**
 * Which changed Dockerfiles do not build with the fix? A docker-hardening PR merges itself, so those are taken out of it
 * (and listed for a person) rather than holding back every other file. The context a Dockerfile is meant for is unknown,
 * so it is tried in its own folder, then the repo root (both are common). `build(file, context)` runs `docker build` and
 * throws on a failure. `why` is from the first try: from the root a folder's Dockerfile only says a file is missing.
 */
export function dockerUnbuilt(files, build) {
  const out = [];
  for (const f of files.filter((x) => !/\.(?:json|lock)$/.test(x))) {
    const dir = f.includes("/") ? f.slice(0, f.lastIndexOf("/")) : ".";
    let ok = false, why = "";
    for (const ctx of [...new Set([dir, "."])]) {
      try { build(f, ctx); ok = true; break; } catch (e) { why ||= String(e?.stderr || e?.message || e).trim().split("\n").filter(Boolean).pop() ?? ""; }
    }
    if (!ok) out.push({ file: f, why: why.slice(0, 160) });
  }
  return out;
}

/**
 * Take every changed image that does not build out of the fix. `restore(file)` puts the old content back, and the old
 * one is built too: `broke` is true when it built, so the fix is at fault. An image that fails both ways is the repo's
 * own breakage, which no rewrite rule can clear.
 */
export function dockerLeaveOut(files, build, restore) {
  return dockerUnbuilt(files, build).map(({ file, why }) => {
    restore(file);
    return { file, why, broke: dockerUnbuilt([file], build).length === 0 };
  });
}
