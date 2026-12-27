// Producer: move the GEL pin to the newest green flisk-sh/gel main commit and nothing else moves it (ADR 0036).
// The rewrites are lib/bump-pin.mjs; this file only reads. docs/batch-branch.md, lib/batch/plan.mjs for the interface.
import { readCheckRuns } from "../check-runs.mjs";
import { run as sharedCi } from "../../house/flisk/shared-ci/index.mjs";
import { heldBySharedCi, bumpPin, pinsIn, reportNewGuards, callerInputs, guardNamesIn, readsInputs } from "../bump-pin.mjs";
import { BUMP_TITLE } from "../merge-green.mjs";
import { copyPaths, refreshedCopy } from "../shared-files.mjs";

const PATH = ".github/workflows/gel.yml";
const EXTRA_PATHS = [".github/workflows/gel-fix.yml", ".github/workflows/endowment.yml"];
// GEL's own checks are the gate: SonarCloud's main-branch analysis is red on every push
const GATE = ["selftest", "gel / GEL guards"];
const UNLISTED_BLOCKS = "acc34be";

/** Pure: what GEL's own checks on a gel commit say, from its check runs. */
export function gateVerdict(runs) {
  const bad = [];
  for (const name of GATE) {
    const c = runs.filter((r) => r.name === name).sort((a, b) => String(b.started_at).localeCompare(String(a.started_at)))[0];
    if (!c || c.status !== "completed") return "pending";
    if (c.conclusion !== "success") bad.push(name);
  }
  return bad.length ? `red (${bad.join(", ")})` : "green";
}

export default {
  name: "pin",
  title: BUMP_TITLE,
  gelOnly: true,
  stays: true,
  due: () => true,
  // the target commit, its guards and release, found once per run
  setup({ api, opt, flag, log, sleep }) {
    const verdict = (sha) => gateVerdict(readCheckRuns(api, "flisk-sh/gel", sha));
    let target = opt("sha");
    if (!target && flag("wait")) {
      const head = api("repos/flisk-sh/gel/commits/main").sha;
      for (let i = 0; i < 40 && verdict(head) === "pending"; i++) { if (!i) log(`wait  ${head.slice(0, 7)} checks are still running`); sleep(30_000); }
    }
    if (target) { const v = verdict(target); if (v !== "green") throw new Error(`${target.slice(0, 7)} is ${v} on flisk-sh/gel`); }
    else {
      for (const c of api("repos/flisk-sh/gel/commits?sha=main&per_page=20")) {
        const v = verdict(c.sha);
        if (v === "green") { target = c.sha; break; }
        log(`pass over ${c.sha.slice(0, 7)}: ${v}`);
      }
      if (!target) throw new Error("none of the last 20 main commits is green");
    }
    const sourceAt = (path, sha) => Buffer.from(api(`repos/flisk-sh/gel/contents/${path}?ref=${sha}`).content, "base64").toString("utf8");
    const info = new Map();
    const infoAt = (sha) => {
      if (!info.has(sha)) {
        const st = api(`repos/flisk-sh/gel/compare/${UNLISTED_BLOCKS}...${sha}`).status;
        info.set(sha, { guards: guardNamesIn(sourceAt("lib/guards.mjs", sha)), unlistedBlocks: st === "ahead" || st === "identical", readsInputs: readsInputs(sourceAt("lib/config.mjs", sha)) });
      }
      return info.get(sha);
    };
    const version = api("repos/flisk-sh/gel/releases?per_page=30").filter((r) => !r.draft && !r.prerelease)
      .find((r) => ["ahead", "identical"].includes(api(`repos/flisk-sh/gel/compare/${r.tag_name}...${target}`).status))?.tag_name;
    // the shared sources (templates/shared) at the target: a repo's marked copy of one moves with the pin (guards/shared-files)
    const sharedAt = Object.fromEntries((api(`repos/flisk-sh/gel/git/trees/${target}?recursive=1`).tree ?? [])
      .filter((e) => e.type === "blob" && e.path.startsWith("templates/shared/"))
      .map((e) => [e.path.slice("templates/shared/".length), sourceAt(e.path, target)]));
    return { target, version, targetGuards: guardNamesIn(sourceAt("lib/guards.mjs", target)), infoAt, sharedAt };
  },
  async plan({ repo, read, workflows, tree, log = console.log, state }) {
    if (repo.endsWith("/gel")) return { skip: "gel itself" };
    const { target, version, targetGuards, infoAt, sharedAt = {} } = state;
    const short = target.slice(0, 7);
    const text = read(PATH);
    if (text == null) return { skip: "no gel.yml" };
    const pins = pinsIn(text);
    const extras = [];
    for (const path of EXTRA_PATHS) {
      const extra = read(path);
      if (extra != null && pinsIn(extra).length) extras.push({ path, pins: pinsIn(extra), next: bumpPin(extra, target, version) });
    }
    const allPins = [...new Set([...pins, ...extras.flatMap((x) => x.pins)])];
    if (!pins.length) return { skip: "no pin" };
    if (allPins.length === 1 && allPins[0] === target) return { skip: "on target" };
    const cfgText = read("docs/gel.json");
    // ADR-0009: a repo with its own deploy or release workflow cannot take the pin until it uses the shared CI
    const findings = (await sharedCi({ files: workflows(), read: async (p) => read(p), ctx: { repo } })).findings;
    if (heldBySharedCi(findings, cfgText)) {
      const why = `own deploy or release workflow: ${findings[0].file}, shared-ci would block the new pin`;
      return { skip: why, held: why };
    }
    const cfgNext = reportNewGuards(cfgText, targetGuards, pins.map((p) => infoAt(p)), callerInputs(text));
    const copies = Object.keys(sharedAt).length ? sharedCopies(tree(), read, sharedAt, (m) => log(`warn  ${repo} ${m}`)) : [];
    const files = [{ path: PATH, content: bumpPin(text, target, version) }, ...extras.map((x) => ({ path: x.path, content: x.next })), ...(cfgNext ? [{ path: "docs/gel.json", content: cfgNext.text }] : []), ...copies];
    const added = cfgNext?.added ?? [];
    const cp = copies.map((c) => c.path);
    return {
      files,
      title: `chore(gel): bump pin to ${short}`,
      label: `pin ${version ? `${version} (+${short})` : short}`,
      message: [cp.length ? `Brings the shared file${cp.length > 1 ? "s" : ""} ${cp.join(", ")} to GEL's current source.` : "", added.length ? `Lists guards that did not block at the old pin as "report": ${added.join(", ")}.` : ""].filter(Boolean).join("\n\n"),
      notes: [`${allPins.map((p) => p.slice(0, 7)).join("+")} -> ${short}${added.length ? ` (+report: ${added.join(", ")})` : ""}${cp.length ? ` (+shared copies: ${cp.join(", ")})` : ""}`],
      body: `Moves the GEL pin in \`${PATH}\` (and ${EXTRA_PATHS.map((p) => `\`${p}\``).join(", ")}, where the repo has them) to [flisk-sh/gel@${short}](https://github.com/flisk-sh/gel/commit/${target}), the newest green \`main\` commit, so CI runs the current guards. \`uses\` and \`gel_ref\` get the same SHA. If the GEL check fails here, it found something real in this repo: fix it rather than lowering a guard.${cp.length ? `\n\nThe shared file${cp.length > 1 ? "s" : ""} ${cp.map((p) => `\`${p}\``).join(", ")} ${cp.length > 1 ? "are copies" : "is a copy"} of a source in GEL (\`templates/shared\`) that changed: ${cp.length > 1 ? "they are" : "it is"} brought over here (the same as \`gel fix shared-files\`), so the \`shared-files\` guard does not find ${cp.length > 1 ? "them" : "it"} stale.` : ""}${added.length ? `\n\nThis repo runs GEL in \`"mode": "block"\`, where every guard \`docs/gel.json\` does not list blocks. These guards did not block at the old pin, so they are listed as \`"report"\` and only warn: ${added.map((g) => `\`${g}\``).join(", ")}. Promote one to \`"block"\` once its findings here are fixed.` : ""}`,
    };
  },
};

/** Pure: { path, content } for each marked copy of a shared source in the repo that is not the target's source yet. tree: the
 * git trees API answer for the base (recursive), read(path): a file at the base. */
export function sharedCopies(tree, read, sharedAt, warn = () => {}) {
  if (tree?.truncated) warn("file list is truncated: a shared copy may be missed");
  const out = [];
  for (const path of copyPaths((tree?.tree ?? []).filter((e) => e.type === "blob").map((e) => e.path), sharedAt)) {
    const text = read(path);
    const next = text == null ? null : refreshedCopy(text, sharedAt);
    if (next) out.push({ path, content: next });
  }
  return out;
}
