// Keeps flisk-sh/gel's own branch ruleset as .github/rulesets/gel-required.json says. On 2026-12-20 the live one was
// saved with no rules: still "active", nothing required, and pull requests merged with their checks still queued.
// Changing what is required is a pull request to that file; an edit on GitHub that weakens it is put back.

const checksOf = (set) => (set.rules ?? []).flatMap((r) => (r.parameters?.required_status_checks ?? []).map((c) => c.context));
const actor = (a) => `${a.actor_type}:${a.actor_id ?? ""}:${a.bypass_mode}`;

/**
 * Pure: how the live ruleset is weaker than the wanted one, one line each; empty when it is not. Anything stricter is
 * left alone. GitHub lists bypass actors to administrators only, so they are compared when they are there.
 */
export function weaker(want, live) {
  if (!live) return [`the ruleset "${want.name}" is gone`];
  const out = [];
  if (live.enforcement !== want.enforcement) out.push(`enforcement is ${live.enforcement}`);
  if (live.target !== want.target) out.push(`target is ${live.target}`);
  const { include = [], exclude = [] } = live.conditions?.ref_name ?? {};
  for (const ref of want.conditions.ref_name.include) if (!include.includes(ref)) out.push(`no longer covers ${ref}`);
  for (const ref of exclude) if (!want.conditions.ref_name.exclude.includes(ref)) out.push(`excludes ${ref}`);
  for (const rule of want.rules) if (!(live.rules ?? []).some((r) => r.type === rule.type)) out.push(`the ${rule.type} rule is gone`);
  for (const check of checksOf(want)) if (!checksOf(live).includes(check)) out.push(`"${check}" is not required`);
  const allowed = new Set(want.bypass_actors.map(actor));
  for (const a of live.bypass_actors ?? []) if (!allowed.has(actor(a))) out.push(`${a.actor_type} can bypass`);
  return out;
}

/**
 * Looks at the live ruleset and, with `apply`, writes the wanted one over a weaker one. `read(path)` and
 * `write(method, path, body)` call the GitHub API. Returns what was weaker; throws when it stays weaker.
 */
export function keep({ repo, want, read, write, apply }) {
  const look = () => {
    const own = read(`repos/${repo}/rulesets`).find((r) => r.name === want.name);
    return own ? read(`repos/${repo}/rulesets/${own.id}`) : null;
  };
  const live = look();
  const found = weaker(want, live);
  if (!found.length || !apply) return found;
  write(live ? "PUT" : "POST", live ? `repos/${repo}/rulesets/${live.id}` : `repos/${repo}/rulesets`, want);
  const left = weaker(want, look());
  if (left.length) throw new Error(`still weaker after writing: ${left.join(", ")}`);
  return found;
}
