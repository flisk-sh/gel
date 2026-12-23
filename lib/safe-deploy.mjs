// A deploy step rewritten to go through flisk-sh/.github/actions/safe-deploy, which checks the live site after the deploy and
// rolls it back when it broke (flisk-sh/.github docs/adr/0001-release-and-rollback.md). Pure text in, text out:
// scripts/safe-deploy.mjs reads and writes the files. Anything it does not fully understand is left to a person.
export const ACTION = "flisk-sh/.github/actions/safe-deploy@main";
export const OFF = "safe-deploy: off";

// How Wrangler is run, with the runner's own flags (npx --yes --ignore-scripts wrangler@4), then `deploy`.
const WRANGLER_DEPLOY = /(?<![\w/.-])((?:(?:bunx|npx|bun x|pnpm (?:exec|dlx)|yarn)(?: --(?![\w-])| --?\w[\w-]*)* )?wrangler(?:@[\w.-]+)?)[ \t]+deploy(?![\w:-])/;
// With one of these the action's Wrangler would look at another Worker than the one deployed.
const OTHER_TARGET = /(?:^|\s)(?:--env|-e|--config|-c|--name|--dry-run|--temporary)(?=[\s=]|$)/m;
const indentOf = (line) => line.length - line.trimStart().length;
const blank = (line) => line.trim() === "" || line.trim().startsWith("#");

// The lines that belong to lines[at]: every following line indented deeper, without trailing blank and comment lines.
function endOf(lines, at, indent) {
  let end = at + 1;
  while (end < lines.length && (lines[end].trim() === "" || indentOf(lines[end]) > indent || lines[end].trim().startsWith("#"))) end++;
  while (end > at + 1 && blank(lines[end - 1])) end--;
  return end;
}

function steps(lines) {
  const found = [];
  lines.forEach((line, i) => {
    const m = line.match(/^(\s*)steps:\s*(#.*)?$/);
    if (!m) return;
    let at = i + 1;
    while (at < lines.length && blank(lines[at])) at++;
    const indent = indentOf(lines[at] ?? "");
    while (at < lines.length && indentOf(lines[at]) === indent && lines[at].trimStart().startsWith("- ")) {
      const end = endOf(lines, at, indent);
      found.push({ start: at, end, indent, list: i });
      at = end;
      while (at < lines.length && blank(lines[at])) at++;
    }
  });
  return found;
}

// A step as { key: its raw lines, dedented so that the key starts in column 0 }, and the step's own comment lines.
function keysOf(lines, step) {
  const body = lines.slice(step.start, step.end);
  body[0] = body[0].replace("- ", "  ");
  const keys = {};
  const comments = [];
  let current = null;
  for (const line of body) {
    if (indentOf(line) === step.indent + 2 && line.trim().startsWith("#")) { comments.push(line.trim()); continue; }
    const m = indentOf(line) === step.indent + 2 ? line.trim().match(/^([\w-]+):/) : null;
    if (m) keys[(current = m[1])] = [];
    if (current) keys[current].push(line.slice(step.indent + 2));
  }
  return { keys, comments };
}

const scalar = (entry) => {
  if (!entry) return "";
  const value = entry[0].slice(entry[0].indexOf(":") + 1);
  const comment = value.indexOf(" #");
  return (comment < 0 ? value : value.slice(0, comment)).trim();
};

// The text of a `run:` entry, or null for a form this does not rewrite (folded or quoted).
function runText(entry) {
  const value = scalar(entry);
  if (/^\|[-+]?$/.test(value)) {
    const rest = entry.slice(1);
    const indent = Math.min(...rest.filter((l) => l.trim()).map(indentOf));
    return rest.map((l) => l.slice(indent)).join("\n").trimEnd();
  }
  if (entry.length > 1 || /^[>"'&*]/.test(value)) return null;
  return entry[0].replace(/^run:[ \t]*/, "").trim();
}

// The `key: value` lines of a `with:` entry.
function inputs(entry) {
  const out = {};
  for (const line of entry?.slice(1) ?? []) {
    const m = line.trim().match(/^([\w-]+):(.*)$/);
    if (m) out[m[1]] = m[2].trim();
  }
  return out;
}

const isDeploy = (keys) => {
  if (scalar(keys.uses).startsWith("cloudflare/wrangler-action@")) return /^(deploy\b.*)?$/.test(inputs(keys.with).command ?? "");
  return keys.run !== undefined && WRANGLER_DEPLOY.test(keys.run.filter((l) => !l.trim().startsWith("#")).join("\n"));
};

// `defaults.run.working-directory` of the job that holds the step, else of the workflow.
function defaultDirectory(lines, step) {
  const find = (from, to, indent) => {
    for (let i = from; i < to; i++) {
      if (indentOf(lines[i]) !== indent || lines[i].trim() !== "defaults:") continue;
      for (let j = i + 1; j < endOf(lines, i, indent); j++) {
        const m = lines[j].match(/^\s*working-directory:[ \t]*([^\s#]+)/);
        if (m) return m[1];
      }
    }
    return "";
  };
  const jobIndent = indentOf(lines[step.list]);
  let job = step.list;
  while (job > 0 && (blank(lines[job]) || indentOf(lines[job]) >= jobIndent)) job--;
  return find(job + 1, endOf(lines, job, indentOf(lines[job])), jobIndent) || find(0, lines.length, 0);
}

/**
 * The deploy step of a workflow: { directory, apply(url) → the rewritten workflow }, or { skip: why }, or null when the
 * workflow already uses the action.
 */
export function findDeploy(text) {
  if (text.includes("/actions/safe-deploy@")) return null;
  if (text.includes(OFF)) return { skip: `turned off by a "${OFF}" comment` };
  const lines = text.split("\n");
  const found = steps(lines).map((step) => ({ step, ...keysOf(lines, step) })).filter(({ keys }) => isDeploy(keys));
  if (!found.length) return { skip: "no step runs wrangler deploy" };
  if (found.length > 1) return { skip: "several steps deploy" };
  const [{ step, keys, comments }] = found;

  const unknown = Object.keys(keys).filter((k) => !["name", "id", "if", "uses", "with", "env", "run", "working-directory"].includes(k));
  if (unknown.length) return { skip: `the deploy step sets ${unknown.join(", ")}` };
  if (/^[ \t]*(container|matrix):/m.test(text) || /\bmatrix\./.test(lines.slice(step.start, step.end).join("\n"))) return { skip: "the job runs in a container or a matrix" };
  const id = scalar(keys.id);
  if (id && text.includes(`steps.${id}.`)) return { skip: `other steps read outputs of ${id}` };

  let command = null;
  let wrangler = "";
  let directory = scalar(keys["working-directory"]);
  const env = keys.env ? [...keys.env] : [];
  if (keys.uses) {
    const given = inputs(keys.with);
    const extra = Object.keys(given).filter((k) => !["apiToken", "accountId", "command", "workingDirectory"].includes(k));
    if (extra.length || (given.command && given.command !== "deploy")) return { skip: `wrangler-action is given more than a deploy (${extra.join(", ") || given.command})` };
    directory ||= given.workingDirectory ?? "";
    command = "npx --yes wrangler@4 deploy";
    if (!env.length) env.push("env:");
    if (given.apiToken) env.push(`  CLOUDFLARE_API_TOKEN: ${given.apiToken}`);
    if (given.accountId) env.push(`  CLOUDFLARE_ACCOUNT_ID: ${given.accountId}`);
  } else {
    command = runText(keys.run);
    if (command === null) return { skip: "the run: text is folded or quoted" };
    const call = command.split("\n").filter((l) => !l.trim().startsWith("#")).join("\n");
    wrangler = call.match(WRANGLER_DEPLOY)[1];
    // A versioned name with no runner is not a command the action could run again to roll back.
    if (wrangler.startsWith("wrangler@")) return { skip: "it is not clear how Wrangler is run" };
    if (call.split("\n").some((l) => WRANGLER_DEPLOY.test(l) && OTHER_TARGET.test(l))) return { skip: "the deploy picks an environment, config or name" };
  }
  directory ||= defaultDirectory(lines, step);
  if (directory.includes("${{")) return { skip: "the working directory is an expression" };

  const apply = (url) => {
    const out = [
      ...(keys.name ?? ["name: Deploy, check and roll back if broken"]),
      ...(keys.id ?? []),
      ...(keys.if ?? []),
      ...comments,
      "# Checks the live site and rolls back a deploy that broke it (flisk-sh/.github ADR-0001). Added by flisk-sh/gel.",
      `uses: ${ACTION}`,
      "with:",
      `  url: ${url}`,
      ...(directory && directory !== "." ? [`  working-directory: ${directory}`] : []),
      ...(wrangler ? [`  wrangler: ${wrangler}`] : []),
      "  deploy: |",
      ...command.split("\n").map((l) => `    ${l}`),
      ...(env.length > 1 || (env.length === 1 && env[0] !== "env:") ? env : []),
    ];
    const pad = " ".repeat(step.indent);
    const block = out.map((l, i) => (l.trim() ? `${pad}${i ? "  " : "- "}${l}` : ""));
    return [...lines.slice(0, step.start), ...block, ...lines.slice(step.end)].join("\n");
  };
  return { directory, apply };
}

// Each `[[routes]]` table of a toml config: its header line and the lines up to the next table. Line by line, so a
// long config cannot make it backtrack (S8786).
function routeTables(toml) {
  const lines = toml.split("\n");
  const out = [];
  let table = null;
  for (const line of lines) {
    if (line.trimStart().startsWith("[")) table = line.trimStart().startsWith("[[routes]]") ? [] : null;
    if (table === null) continue;
    if (!table.length) out.push(table);
    table.push(line);
  }
  return out.map((t) => t.join("\n"));
}

/** The address of the Worker's first custom domain in a Wrangler config (toml, json or jsonc), or null. */
export const siteUrl = (config) => siteUrls(config)[0] ?? null;

/** The addresses of all its custom domains. */
export function siteUrls(config) {
  let head = config.trimStart();
  while (head.startsWith("//") || head.startsWith("/*")) {
    const close = head.startsWith("//") ? "\n" : "*/";
    const end = head.indexOf(close, 2);
    if (end < 0) break;
    head = head.slice(end + close.length).trimStart();
  }
  const json = head.startsWith("{");
  if (json && /"env"\s*:/.test(config)) return [];
  const top = config.split("\n").filter((l) => !/^[ \t]*(#|\/\/)/.test(l)).join("\n").split(/^[ \t]*\[\[?env\./m)[0];
  const chunks = [...[...top.matchAll(/\{[^{}]*\}/g)].map((m) => m[0]), ...routeTables(top)];
  const found = [];
  for (const chunk of chunks) {
    if (!/custom_domain"?\s*[=:]\s*true/.test(chunk)) continue;
    const host = chunk.match(/pattern"?\s*[=:]\s*["']([a-z0-9-]+(?:\.[a-z0-9-]+)+)["']/i)?.[1];
    if (host) found.push(`https://${host}`);
  }
  return [...new Set(found)];
}
