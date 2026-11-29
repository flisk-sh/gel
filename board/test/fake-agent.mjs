#!/usr/bin/env node
// Stands in for the real agent in the eval: edits a file in the worktree and commits it.
// If the prompt contains [leak] it also writes a fake AWS key, so the eval can check that GEL blocks it.
import { writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const GIT = process.env.BOARD_GIT ?? "/usr/bin/git";
const prompt = process.argv[process.argv.indexOf("-p") + 1] ?? "";
writeFileSync("NOTES.md", "agent was here\n");
if (prompt.includes("[leak]")) writeFileSync("leak.js", `const k = "${["AKIA", "Q7X2M9P4R6T8V3N5"].join("")}";\n`);
execFileSync(GIT, ["add", "-A"]);
execFileSync(GIT, ["-c", "user.name=fake", "-c", "user.email=fake@localhost", "commit", "-qm", "fake agent"]);
console.log("done");
