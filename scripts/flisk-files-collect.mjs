#!/usr/bin/env node
// Writes a repo's generated Dockerfiles again with the installed Flisk CLI and saves the changed ones as JSON for
// scripts/flisk-files.mjs. Runs the repo's own project files, so it runs in a job without a token.
//   node scripts/flisk-files-collect.mjs <clone> <out.json>
// `flisk config regenerate` writes the Tiltfile; the service Dockerfiles are written when Tilt evaluates it. No container starts.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { addedFindings, PLACEHOLDER, wanted } from "../lib/flisk-files.mjs";

const [dir, out] = process.argv.slice(2);
if (!dir || !out) { console.error("usage: flisk-files-collect.mjs <clone> <out.json>"); process.exit(2); }
const cwd = resolve(dir);
const run = (cmd, args, more = {}) => execFileSync(cmd, args, { cwd, encoding: "utf8", maxBuffer: 1 << 28, timeout: 900_000, ...more });
const lines = (text) => text.split("\n").filter(Boolean);

const version = /\d+\.\d+\.\d+/.exec(run("flisk", ["--version"]))?.[0];
const head = run("git", ["rev-parse", "HEAD"]).trim();
run("flisk", ["config", "regenerate"], { stdio: "inherit" });

// Tilt evaluates only the services in focus, so name every one
const services = lines(run("git", ["ls-files", "services/*/*/service.json"])).map((f) => JSON.parse(readFileSync(join(cwd, f), "utf8")));
const focus = services.map((s) => s.appName ?? s.name).filter(Boolean);
if (!focus.length) throw new Error("no services/*/*/service.json");
writeFileSync(join(cwd, ".flisk/.flisk-out/tilt_config.json"), JSON.stringify({ focus }));
const env = { ...process.env, FLISK_PROJECT_ROOT: cwd, DB_PASSWORD: PLACEHOLDER, JWT_SECRET: PLACEHOLDER };
try { run("tilt", ["alpha", "tiltfile-result", "-f", ".flisk/.flisk-out/Tiltfile"], { env }); }
catch (e) { console.error(String(e.stdout ?? "").slice(-3000), String(e.stderr ?? "").slice(-3000)); throw new Error("Tilt could not evaluate the project"); }

// modified, not new: a file the repo does not commit is not this job's to add
const files = lines(run("git", ["diff", "--name-only", "--diff-filter=M"])).filter(wanted).map((path) => ({ path, content: readFileSync(join(cwd, path), "utf8") }));
const worse = addedFindings(files, (path) => run("git", ["show", `HEAD:${path}`]));
if (worse.length) { console.error(worse.join("\n")); throw new Error(`flisk ${version} adds ${worse.length} security findings: fix the generator in flisk-cli and release it, no PR is opened`); }
writeFileSync(out, JSON.stringify({ repo: basename(cwd), head, version, files }));
console.log(`${basename(cwd)}: ${focus.length} services, ${files.length} generated files changed with flisk ${version}`);
