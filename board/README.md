# Board

An issue board where assigning an issue starts a coding agent, and an issue closes only after GEL passes on what the agent changed.

## Run it

```sh
cd board && bun install
bun run dev   # starts the API on 127.0.0.1:5174 and the board on http://localhost:5173
```

The API runs `claude` by default. Set `BOARD_AGENT_BIN` to use another agent.

## Eval

`node gen.mjs && bun run build && bun run eval` runs 14 tests in headless Chrome (needs Google Chrome in `/Applications`): first render under 100 ms, one card per issue file, the shortcuts and the close gate, GEL clean on the board and failing on a planted key, and the agent pipeline with a fake agent (a clean run goes green, a leaked key is blocked, a request without the `x-board` header gets 403).

## Real or simulated

- Real: the close gate. An issue closes only when `secret-scan`, `pinned-actions` and `workflow-permissions` pass.
- Real: the agent API. Assigning an issue starts an agent in its own git worktree on an `agent/<id>-<hex>` branch. It never pushes.
- Real: GEL on the agent's diff. `bin/gel.mjs run --base <start commit>` checks the agent's commits.
- Simulated: nothing, when the API is running. Without the API, the board fakes the agent run with timers.
- Not a sandbox: the agent can read files outside its worktree, and its worktree is cut from the last commit. Only assign issues you trust.
