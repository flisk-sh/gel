#!/usr/bin/env node
// Builds ctx.json for the guards that read GitHub facts: done-without-green (the PR text), checks-green (the other checks on
// the head commit, after waiting for them to finish) and deploy-delivered (the latest deploy runs). Reads the event file, never a shell string.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve, relative, isAbsolute, sep } from "node:path";
import { collectChecks, collectDeployRuns, DEFAULT_WAIT_SECONDS } from "../lib/ctx-collect.mjs";
import { sitesOf } from "../lib/stages.mjs";
import { loadConfig, InputError } from "../lib/config.mjs";

// The output path comes from the command line: keep it inside the working directory or the runner's temp directory.
const within = (base, p) => { const r = relative(resolve(base), p); return r !== "" && r !== ".." && !r.startsWith(`..${sep}`) && !isAbsolute(r); };
const out = resolve(process.argv[2] ?? "gel-ctx.json");
if (!out.endsWith(".json") || ![process.cwd(), process.env.RUNNER_TEMP].some((b) => b && within(b, out))) {
  console.error("gel-ctx: the output must be a .json file in the working directory or RUNNER_TEMP");
  process.exit(2);
}
const ctx = { claim: "", checkRuns: [] };
const get = async (path) => {
  const res = await fetch(`https://api.github.com${path}`, { headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, accept: "application/vnd.github+json" } });
  return res.ok ? res.json() : null;
};
// docs/gel.json plus the CI inputs; a bad input stops here, before the wait for the other checks
let ignore = [];
let queuedS; // the default
let glossary; // the words all repositories of the house share (docs/adr/0128)
let stages; // where the house publishes what each live site lacks (docs/adr/0114)
try {
  const all = loadConfig("."), cfg = all.checks_green ?? {};
  stages = all.stages;
  glossary = all.glossary;
  ignore = cfg.ignore ?? [];
  if (cfg.allow_pending === false) queuedS = Infinity; // a pending check blocks here, so wait for it as long as the job may
} catch (e) {
  if (e instanceof InputError) { console.error(e.message.replace(/[\r\n]+/g, " ")); process.exit(2); }
}
try {
  const ev = existsSync(process.env.GITHUB_EVENT_PATH ?? "") ? JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8")) : {};
  const pr = ev.pull_request;
  const repo = process.env.GITHUB_REPOSITORY;
  if (pr) {
    ctx.claim = `${pr.title ?? ""}\n${pr.body ?? ""}`;
    ctx.draft = pr.draft === true; // said-untested: a draft waits for somebody
    ctx.prHead = pr.head?.ref ?? ""; // the branch: the GEL autofix opens gel/fix-<fixer>
    Object.assign(ctx, await collectChecks(get, { repo, sha: pr.head.sha, ignore, queuedS, waitS: Number(process.env.GEL_WAIT_SECONDS ?? DEFAULT_WAIT_SECONDS) }));
    ctx.deployRuns = await collectDeployRuns(get, { repo, branch: ev.repository?.default_branch ?? pr.base.ref });
  }
} catch (e) { console.error(`gel-ctx: ${String(e.message).replace(/[\r\n]+/g, " ")}`); }
if (String(stages).startsWith("https://raw.githubusercontent.com/")) try {
  const res = await fetch(stages, { signal: AbortSignal.timeout(8000) });
  if (res.ok) ctx.stages = sitesOf(await res.json(), process.env.GITHUB_REPOSITORY);
} catch (e) { console.error(`gel-ctx: stages: ${String(e.message).replace(/[\r\n]+/g, " ")}`); }
if (String(glossary).startsWith("https://raw.githubusercontent.com/")) try {
  const res = await fetch(glossary, { signal: AbortSignal.timeout(8000) });
  if (res.ok) ctx.glossary = (await res.text()).slice(0, 200_000);
  else console.error(`gel-ctx: glossary: answered ${res.status}, so only the words of this repository are checked`);
} catch (e) { console.error(`gel-ctx: glossary: ${String(e.message).replace(/[\r\n]+/g, " ")}`); }
writeFileSync(out, JSON.stringify(ctx));
