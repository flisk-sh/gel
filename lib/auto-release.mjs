// Pure parts of scripts/auto-release.mjs: which version comes next, and whether a commit's own checks let it be released.

// The checks that gate a release, as for a pin bump: GEL's selftest and the GEL run on itself.
export const RELEASE_GATE = ["selftest", "gel / GEL guards"];

// "green", "pending" or "red (names)", from the newest run of each gate check on one commit.
export const gateVerdict = (runs, gate = RELEASE_GATE) => {
  const bad = [];
  for (const name of gate) {
    const c = runs.filter((r) => r.name === name).sort((a, b) => String(b.started_at).localeCompare(String(a.started_at)))[0];
    if (!c || c.status !== "completed") return "pending";
    if (c.conclusion !== "success") bad.push(name);
  }
  return bad.length ? `red (${bad.join(", ")})` : "green";
};

const SEMVER = /^v(\d+)\.(\d+)\.(\d+)$/;
export const parseTag = (tag) => {
  const m = SEMVER.exec(String(tag ?? ""));
  return m ? m.slice(1, 4).map(Number) : null;
};

// A breaking change in a conventional commit: "feat!:", "fix(scope)!:" or a BREAKING CHANGE footer.
const BREAKING = /^\w+(?:\([^)\n]*\))?!:|^BREAKING[ -]CHANGE:/m;
const FEATURE = /^feat(?:\([^)\n]*\))?:/;

// The next tag after `last` for these commit messages, or { stop } when there is nothing to release or it needs a person:
// a major version moves every caller off `@v1`, so a breaking change is never released on its own.
export const nextVersion = (last, messages) => {
  const v = parseTag(last);
  if (!v) return { stop: `the latest release ${last ?? "(none)"} is not vX.Y.Z` };
  if (!messages.length) return { stop: `nothing on main since ${last}` };
  if (messages.some((m) => BREAKING.test(m))) return { stop: `a commit since ${last} is marked breaking: a major release is cut by hand` };
  const [major, minor, patch] = v;
  return messages.some((m) => FEATURE.test(m)) ? { tag: `v${major}.${minor + 1}.0` } : { tag: `v${major}.${minor}.${patch + 1}` };
};

// The commit a tag points at, through an annotated tag object; null when the tag is missing. `api` is a GET that throws on 404.
export const tagCommit = (api, repo, tag) => {
  let ref;
  try { ref = api(`repos/${repo}/git/ref/tags/${tag}`); } catch { return null; }
  return ref.object.type === "tag" ? api(`repos/${repo}/git/tags/${ref.object.sha}`).object.sha : ref.object.sha;
};
