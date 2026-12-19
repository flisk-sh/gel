import { test } from "node:test";
import assert from "node:assert/strict";
import { verdict, fixerFor, informational, issueBody, verdictComment, parseVerdict, issueTitle } from "../lib/directory-sync.mjs";

const plugin = { name: "AI Search Checker", kind: "plugin", repo: "flisk-sh/citable", pluginDir: "plugins/ai-search-checker", checkedSha: "21e0d20", status: "Update failed",
  findings: [{ title: "Text changed in a plugin with commands", text: "Files include skills/get-found-by-ai/SKILL.md" }], appeal: { open: true, case: "CASE-35FA4B9C" } };
const connector = { name: "AI Agent Jobs Board", kind: "connector", repo: "flisk-sh/jobs", domain: "jobs.flisk.si", status: "Not approved", resubmitAfter: "2026-12-16T00:35:00Z", privacyUrl: "https://jobs.flisk.si/",
  findings: [{ title: "Publishes publicly with no account", text: "..." }, { title: "A safety or privacy claim that the tools contradict", text: "privacy claim" }] };
const clean = { openBotPrs: 0, guardFindings: 0, pluginTreeAtChecked: "a", pluginTreeAtHead: "a", hasPrivacyPage: true, privacyUrlIsHome: false };

test("fixers by finding title", () => {
  assert.equal(fixerFor(plugin.findings[0]), "directory-policy");
  assert.equal(fixerFor(connector.findings[1]), "privacy-page");
  assert.equal(fixerFor({ title: "Needs a person's approval", text: "runs a little-known package" }), null);
});

test("never all fixed while a bot PR is open, the guard still finds things, or the directory has not seen the fix", () => {
  assert.equal(verdict(plugin, { ...clean, openBotPrs: 1 }).allFixed, false);
  assert.equal(verdict(plugin, { ...clean, guardFindings: 2 }).allFixed, false);
  assert.equal(verdict(plugin, { ...clean, guardFindings: null }).allFixed, false);
  assert.equal(verdict(plugin, { ...clean, pluginTreeAtHead: "b" }).allFixed, false);
  assert.equal(verdict(plugin, { ...clean, pluginTreeAtChecked: null }).allFixed, false);
});

test("an open appeal is never doubled", () => {
  const v = verdict(plugin, clean);
  assert.equal(v.allFixed, true);
  assert.equal(v.action, "none-appeal-open");
  assert.equal(verdict({ ...plugin, appeal: undefined }, clean).action, "appeal");
});

test("a connector waits for PRIVACY.md, then resubmits with the new privacy URL", () => {
  assert.equal(verdict(connector, { ...clean, hasPrivacyPage: false }).allFixed, false);
  const v = verdict(connector, { ...clean, privacyUrlIsHome: true });
  assert.equal(v.action, "resubmit");
  assert.equal(v.privacyUrl, "https://github.com/flisk-sh/jobs/blob/HEAD/PRIVACY.md");
  assert.equal(verdict({ ...connector, resubmitAfter: "2999-01-01T00:00:00Z" }, clean).action, "wait");
});

test("findings GEL cannot fix are named for the appeal", () => {
  const p = { ...plugin, appeal: undefined, findings: [{ title: "Needs a person's approval", text: "x" }] };
  assert.deepEqual(verdict(p, clean).explainInAppeal, ["Needs a person's approval"]);
});

test("issue body and verdict comment round-trip", () => {
  assert.match(issueBody(plugin, "2026-12-19"), /CASE-35FA4B9C/);
  assert.equal(issueTitle(plugin), "directory: AI Search Checker (flisk-sh/citable)");
  const v = verdict(plugin, clean);
  assert.equal(parseVerdict(verdictComment(v, "2026-12-19")).action, "none-appeal-open");
  assert.equal(parseVerdict("no marker"), null);
});

test("a note that only names privacyPolicyUrl is not a privacy finding, and informational notes never block or reach the appeal", () => {
  const note = { title: "Unrecognized field in plugin.json", text: "documentationUrl, privacyPolicyUrl, supportUrl: ... No action needed." };
  assert.equal(fixerFor(note), null);
  assert.equal(informational(note), true);
  const p = { ...plugin, appeal: undefined, findings: [{ title: "Needs a person\u2019s approval", text: "runs a little-known package" }, note] };
  const v = verdict(p, { ...clean, hasPrivacyPage: false });
  assert.equal(v.allFixed, true);
  assert.equal(v.action, "appeal");
  assert.deepEqual(v.explainInAppeal, ["Needs a person\u2019s approval"]);
});
