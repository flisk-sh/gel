// An issue can close only when these guards pass on the agent's diff. Other guards are shown, not gating.
export const GATE = ["secret-scan", "pinned-actions", "workflow-permissions"];
