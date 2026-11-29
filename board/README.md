# Board

An issue board where assigning an issue starts a coding agent, and an issue closes only after GEL passes on what the agent changed.

## Run it

```sh
cd board && bun install
bun run dev   # starts the API on 127.0.0.1:5174 and the board on http://localhost:5173
```

The API runs `claude` by default. Set `BOARD_AGENT_BIN` to use another agent.

## Eval

`bun run build && bun eval.mjs` loads `dist/` in headless Chrome. It checks that first render is under 100 ms, all 8 cards and the shortcuts work, GEL passes on the board, and GEL fails when a key is planted. It needs Google Chrome in `/Applications`. Exit 0 means every check passed.

## Real or simulated

- Real: the close gate. An issue closes only when `secret-scan`, `pinned-actions` and `workflow-permissions` pass.
- Real: the agent API. Assigning an issue starts an agent in its own git worktree on an `agent/<id>-<hex>` branch. It never pushes.
- Real: GEL on the agent's diff. `bin/gel.mjs run --base <start commit>` checks the agent's commits.
- Simulated: nothing, when the API is running. Without the API, the board fakes the agent run with timers.
