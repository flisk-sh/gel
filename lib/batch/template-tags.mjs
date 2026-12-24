// Producer: examples/byo/templates.json in flisk-cli names the newest release of each starter template. The templates release
// themselves (flisk-sh/.github ADR-0011); this brings the new version to the one file that pins them. flisk-cli's checks do
// not start the templates, so only a release whose own commit passed `flisk up` in the template's repository is taken. docs/batch-branch.md, lib/batch/plan.mjs.

export const FILE = "examples/byo/templates.json";
export const TITLE = "chore(templates): take the newest template releases";

export const CHECK = "e2e / e2e (flisk up)";
const notFound = (e) => /404|Not Found/.test(String(e.stderr ?? e.message));
const version = (tag) => /^v(\d+)\.(\d+)\.(\d+)$/.exec(tag ?? "")?.slice(1).map(Number);

/** Is tag b a newer version than tag a? A tag that is not vX.Y.Z never is, and never gives way: a person chose it. */
export function newer(a, b) {
  const [x, y] = [version(a), version(b)];
  if (!x || !y) return false;
  const i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && y[i] > x[i];
}

/** Pure: the file with each newer release in it. latest(repository) -> tag or null. Only the tags change, not the layout. */
export function moveTags(text, latest) {
  const moved = [];
  let out = text;
  for (const t of JSON.parse(text).templates ?? []) {
    const tag = latest(t.repository);
    if (!newer(t.tag, tag)) continue;
    const at = out.indexOf(`"tag": "${t.tag}"`, out.indexOf(`"repository": "${t.repository}"`));
    if (at < 0) throw new Error(`${FILE}: no tag after ${t.repository}`);
    out = `${out.slice(0, at)}"tag": "${tag}"${out.slice(at + `"tag": "${t.tag}"`.length)}`;
    moved.push({ ...t, from: t.tag, to: tag });
  }
  // the text edit must have changed those tags and nothing else
  const want = JSON.parse(text);
  for (const m of moved) want.templates.find((t) => t.repository === m.repository).tag = m.to;
  if (JSON.stringify(JSON.parse(out)) !== JSON.stringify(want)) throw new Error(`${FILE}: repository and tag are not in the expected order`);
  return { text: out, moved };
}

export default {
  name: "template-tags",
  title: TITLE,
  gelOnly: false,
  due: () => true,
  plan({ read, api, org = "flisk-sh" }) {
    const text = read(FILE);
    if (text == null) return { skip: `no ${FILE}` };
    const { text: content, moved } = moveTags(text, (repository) => {
      if (!repository.startsWith(`${org}/`)) return null;
      let tag;
      try { tag = api(`repos/${repository}/releases/latest`).tag_name; } catch (e) { if (notFound(e)) return null; throw e; }
      const runs = api(`repos/${repository}/commits/${encodeURIComponent(tag)}/check-runs?check_name=${encodeURIComponent(CHECK)}`).check_runs ?? [];
      return runs.some((r) => r.conclusion === "success") ? tag : null;
    });
    if (!moved.length) return { skip: "every template is at its newest release that passed flisk up" };
    return {
      files: [{ path: FILE, content }], label: "template-tags", notes: moved.map((m) => `${m.id} ${m.to}`),
      body: `${moved.map((m) => `- \`${m.id}\`: ${m.from} to [${m.to}](https://github.com/${m.repository}/releases/tag/${m.to})`).join("\n")}\n\nEach of these releases passed its template's tests and \`flisk up\` in its own repository. When one is broken, fix it there: the next release comes here by itself.`,
    };
  },
};
