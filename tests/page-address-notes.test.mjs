import { test } from "node:test";
import assert from "node:assert/strict";
import { parseAddresses } from "../lib/page-address.mjs";

// flisk-sh/code#763: the note "(on Code it is `/sign-in`)" was read as an old address, so Code's sign-in page was moved to /auth/start.
const table = `## Page addresses

| Kind | Address to use | Old addresses | Note |
| --- | --- | --- | --- |
| Send to sign in | \`/auth/start\` | \`/login\`, \`/signin\` (on Code it is \`/sign-in\`), \`/auth/github\` (also a callback) | |
| A sign-in page | \`/sign-in\` | | |
| Start | \`/go\` | \`/sign-in\`, \`/begin\` | |
`;

test("an address inside a note, or one that is another kind's address, is not an old address", () => {
  assert.deepEqual(parseAddresses(table), [{ from: "/login", to: "/auth/start" }, { from: "/begin", to: "/go" }]);
});
