import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { findIssue, raise, stuckTitle } from "../lib/stuck.mjs";

test("raise keeps untrusted body text off the command line and removes the body file after create and edit", () => {
  const open = [];
  const calls = [];
  const files = [];
  const gh = (a) => {
    calls.push(a);
    if (a[1] === "list") return JSON.stringify(open);
    const i = a.indexOf("--body-file");
    assert.ok(i >= 0, `every issue write passes --body-file: ${a.join(" ")}`);
    files.push(a[i + 1]);
    const body = readFileSync(a[i + 1], "utf8");
    if (a[1] === "create") {
      open.push({ number: 1, title: a[a.indexOf("--title") + 1], url: "https://github.com/flisk-sh/gel/issues/1" });
      return "https://github.com/flisk-sh/gel/issues/1\n";
    }
    assert.equal(a[1], "edit");
    open[0].body = body;
    return "";
  };
  const body = "first line\n--repo evil/repo\n\"quoted\" `backticks` $(id) ; rm -rf /";
  raise(gh, "flisk-sh/gel", stuckTitle("pinned-actions", "org/repo"), body);
  raise(gh, "flisk-sh/gel", stuckTitle("pinned-actions", "org/repo"), `${body}\nupdated`);
  assert.equal(open.length, 1, "the second run edits the open issue");
  assert.ok(calls.some((c) => c[1] === "create") && calls.some((c) => c[1] === "edit"));
  assert.equal(open[0].body, `${body}\nupdated`, "gh reads the exact body from the file");
  assert.ok(calls.every((c) => c.every((arg) => !arg.includes("first line") && arg !== "--body")), "no body text in argv");
  assert.ok(files.every((f) => !existsSync(f)), "each temporary body file is removed once gh returns");
});

test("raise removes the temporary body file even when gh fails", () => {
  let file = null;
  const gh = (a) => {
    if (a[1] === "list") return "[]";
    file = a[a.indexOf("--body-file") + 1];
    throw new Error("HTTP 403: Resource not accessible");
  };
  assert.throws(() => raise(gh, "flisk-sh/gel", stuckTitle("pinned-actions", "org/repo"), "secret body"), /HTTP 403/);
  assert.ok(file && !existsSync(file), "the temporary body file is cleaned up in finally");
});

test("findIssue keeps quotes and control characters out of the gh search phrase and still matches the exact title", () => {
  const seen = [];
  const title = 'GEL autofix stuck: fixer in org/repo" repo:other/x\nin:title';
  const gh = (a) => { seen.push(a); return JSON.stringify([{ number: 4, title, url: "u" }, { number: 5, title: title + "2", url: "v" }]); };
  assert.equal(findIssue(gh, "flisk-sh/gel", title).number, 4);
  const search = seen[0][seen[0].indexOf("--search") + 1];
  assert.match(search, /^"[^"]*" in:title$/);
  assert.ok(!search.includes("\n") && !search.includes("\r") && !search.includes("\t"));
  assert.equal(seen[0][seen[0].indexOf("-R") + 1], "flisk-sh/gel");
});
