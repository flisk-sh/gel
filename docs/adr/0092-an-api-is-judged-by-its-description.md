# 0092. An API is judged by its description, and only a new one by how it looks

Date: 2026-12-27. Status: accepted, as step 5 of [ADR 0082](0082-guards-are-split-into-core-and-house.md), part 5. The rules themselves are in
[platform ADR 0022](https://github.com/flisk-sh/platform/blob/main/docs/adr/0022-every-product-has-an-api.md), which the owner accepted on 2026-12-27.

## Context

Seven checks say how an API should look. Three questions were open.

- **Which API is new?** The platform ADR holds for new APIs and for the next version of an old one. No working address changes.
- **Where is the description?** All four Flisk APIs that have one (Analytics, Fleet, Founder, Search) make `openapi.json` in code. No file is in the repository, so a check on a pull request sees nothing.
- **What moves out of `agent-surface`?** It asked for an OpenAPI file and for errors with a `code` and a `hint`.

## Decision

- **An API is new when a pull request adds the file, or adds a version (`/v2`) that the file did not have.** One more path in an API that was there is not new, so it keeps the style of its
  neighbours. `api-version`, `api-shape` and the values of a house look at new APIs only. `api-spec`, `api-key`, `api-errors`, `api-sunset` and `api-routes` look at every API, with what holds anywhere.
- **`gel api <address>` looks at the live description** with the same checks. It also asks for an address that does not exist, and that must not answer 200. `--new` judges the API as a new one.
  Nothing on a pull request asks the network.
- **The values are one key, `"api"`.** Flisk's are in `house/flisk/house.json`; a repository changes one of them without repeating the rest. `"names": "any"` and `"list": "any"` are for an API that keeps the names of a
  well-known one.
- **The API part of `agent-surface` is now `api-spec` and `api-errors`.** A `hint` is allowed and not asked for. Both report, so a repository in `block` mode is no longer stopped by these two points.

The reasons on the cards come from Flisk repositories and from public descriptions of others: Discord, GitHub, OpenAI and the Swagger example.

## Alternatives

- **Run the code to get the description.** It would see every API, and GEL would run the code of the pull request it judges.
- **Fetch the live description on each pull request.** It shows what is live, not what the pull request changes, and a site that is down would turn a check red.
- **Hold every API to the values.** Analytics alone has 44 error answers in the older shape. Changing them breaks the people who use them.

## Consequences

- An API whose description is made in code gets its findings only when somebody runs `gel api`. The report of step 7 can run it.
- A pull request that renames the file and changes the version in one step is compared with the old name, through git.
- Core has 89 of its 100 checks.
