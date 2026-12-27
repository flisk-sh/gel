// Which services deleted the data of many people in the last hour (flisk-sh/connectors ADR 0136). Only account.flisk.si can ask for
// a deletion, so many at once can mean that account is in the wrong hands. Pure functions; scripts/person-deletes-watch.mjs asks.
export const TITLE = "Many people's data deleted in one hour";
// Every service with templates/shared/person-data/person-data.js.
export const SERVICES = ["platform", "ship", "connectors", "chat", "fleet", "login", "host", "inference", "search"];
export const address = (id) => `https://${id}.flisk.si/person-data?check=limit`;

/** What one service says: true, false, or null when it does not say it. */
export const manyIn = (id, answer) => (answer?.service === id && typeof answer.many === "boolean" ? answer.many : null);

/** The issue. It is public, so it names services and never a person. */
export const body = (ids, now) => `@odykyi: 10 or more people were deleted within one hour, seen at ${now.toISOString().slice(0, 16)} UTC in: ${ids.map((id) => `**${id}**`).join(", ")}.

Only account.flisk.si can ask for a deletion. If you cannot explain so many, someone else may be using its key.

1. Stop it: run \`gh workflow run "Rotate secrets" -R flisk-sh/secrets -f only=account-fs1 -f leaked=true\`. The old key ends at once.
2. Look at the logs of the Worker \`flisk-account\` for who asked. If the Worker itself is in the wrong hands, the new key is too: then delete the \`FS1_PUB_ACCOUNT_*\` secrets from the Workers above, and they refuse account.

If it was a normal busy hour, close this issue. A service refuses the 21st person in an hour by itself. This issue does not close itself.
`;
