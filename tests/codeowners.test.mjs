import { test } from "node:test";
import assert from "node:assert/strict";
import { ensureTeam, pickPath, teamRejected } from "../lib/codeowners.mjs";

const T = "@flisk-sh/reviewers";

test("no file: one line for the whole repo", () => {
  assert.equal(ensureTeam(null), `# Every pull request asks the reviewers team for a review (added by flisk-sh/gel).\n* ${T}\n`);
});

test("a file of comments only keeps them and gains the line", () => {
  const out = ensureTeam("# owners\n");
  assert.match(out, /^# owners\n/);
  assert.match(out, /^\* @flisk-sh\/reviewers$/m);
});

test("the team is added next to an existing default owner", () => {
  assert.equal(ensureTeam("# Default owner.\n* @odykyi\n"), `# Default owner.\n* ${T} @odykyi\n`);
});

test("later path rules get the team too, since the last match wins", () => {
  const out = ensureTeam("runtime/ui/ @someone # UI folks\n");
  assert.equal(out, `# Every pull request asks the reviewers team for a review (added by flisk-sh/gel).\n* ${T}\n\nruntime/ui/ ${T} @someone # UI folks\n`);
});

test("a rule with no owners stays unowned", () => {
  const out = ensureTeam(`* ${T}\n/vendor/\n`);
  assert.equal(out, null);
});

test("already done: null, so the script opens nothing", () => {
  assert.equal(ensureTeam(`* ${T}\n`), null);
  assert.equal(ensureTeam(`* @odykyi ${T}\ndocs/ @FLISK-SH/Reviewers\n`), null);
});

test("running it twice changes nothing the second time", () => {
  const once = ensureTeam("* @odykyi\nsrc/ @a @b\n");
  assert.equal(ensureTeam(once), null);
});

test("pickPath edits the file GitHub reads, else creates .github/CODEOWNERS", () => {
  assert.equal(pickPath({}), ".github/CODEOWNERS");
  assert.equal(pickPath({ CODEOWNERS: "x", "docs/CODEOWNERS": "y" }), "CODEOWNERS");
  assert.equal(pickPath({ ".github/CODEOWNERS": "", CODEOWNERS: "x" }), ".github/CODEOWNERS");
});

test("teamRejected looks only at errors about the team", () => {
  const team = { kind: "Unknown owner", message: "Unknown owner on line 1: make sure the team @flisk-sh/reviewers exists, is publicly visible, and has write access to the repository" };
  const other = { kind: "Unknown owner", message: "Unknown owner on line 6: make sure @sb123sb123 exists and has write access to the repository" };
  assert.equal(teamRejected([team]), true);
  assert.equal(teamRejected([other]), false);
  assert.equal(teamRejected([]), false);
});
