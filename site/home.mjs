// gel.flisk.si: the home page. Pure: site/build.mjs reads the files and writes the page. No number here is typed by hand.
import { ICONS, GROUPS } from "./guards-data.mjs";
import { HOME_CSS } from "./home-css.mjs";
import { BASE_CSS, HEAD, esc, header } from "./style.mjs";

const REPO = "https://github.com/flisk-sh/gel";
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const fmt = (n) => n.toLocaleString("en-US");
const median = (xs) => { const a = [...xs].sort((x, y) => x - y); return a[Math.floor(a.length / 2)]; };
const ic = (name) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${name}"/></svg>`;

// The five guards of the bench: kind in results.json, guard, name on the page, colour, pieces of what it reads, and one line as
// GEL prints it. tests/site-home.test.mjs runs each guard and checks that line.
export const FIVE = [
  ["secret", "secret-scan", "Leaked keys", "#d6528f", ["AKIA…", "ghp_…", "sk-ant-…", "sk_live_…", "PRIVATE KEY"], "src/config.ts:1 Stripe live key (rotate it, then remove it)"],
  ["action", "pinned-actions", "Unpinned actions", "#d98a2b", ["@v4", "@master", "@v4.1.0"], ".github/workflows/release.yml:7 docker/build-push-action@master is not pinned to a commit SHA"],
  ["perm", "workflow-permissions", "Open workflow tokens", "#8b62e8", ["no permissions", "write-all", "fork head"], '.github/workflows/release.yml:4 no permissions: at the top or on job "a", so the token gets the repo default'],
  ["link", "dead-links", "Broken links", "#3f7fe0", ["setup.md", "arch.png", "api.md#auth"], "README.md:1 link to docs/setup.md does not exist"],
  ["claim", "done-without-green", "False “all green”", "#2f9e78", ["test: failure", "lint: timed_out", "e2e: cancelled"], 'claims green, but "test" is failure'],
];

// Planted on purpose although GEL does not cover them, so the bench is not 100% by choice of test.
const MISSES = [
  ["google-api-key", "Google API key in a source file", "Not in the rules yet."],
  ["password-in-url", "Password inside a database URL", "Not in the rules yet."],
  ["aws-key-in-test-file", "AWS key inside a test file", "On purpose: test files are full of fake keys."],
  ["html-href", "HTML link inside a Markdown file", "Markdown files are read for Markdown links only."],
  ["scope-not-needed", "A write scope the job never uses", "GEL checks that a scope is set, not that it is needed."],
];
const OPTIONAL = /codecov|dependabot|visual|flaky|Workers Builds|rules|Pages changed|approval|Ready to merge|snyk/i;

const CODES = [
  ["As a step", `- uses: actions/checkout@v4
  with: { fetch-depth: 0 }
- uses: flisk-sh/gel@v1`],
  ["As a job", `jobs:
  gel:
    permissions: { contents: read, checks: read, pull-requests: read }
    uses: flisk-sh/gel/.github/workflows/gel.yml@v1`],
  ["On your laptop", "npx github:flisk-sh/gel run --root ."],
  ["docs/gel.json", `{
  "enforce": ["frozen-install"],
  "guards": { "insecure-random": "off" },
  "trusted_owners": ["your-org"]
}`],
];

export function homePage({ guardNames, blocks, bench, first, triage, ci, northStar }) {
  const S = bench.summary, C = bench.claims.summary, F = first.summary;
  const listed = GROUPS.flatMap((g) => g[3].map((x) => x[0]));
  const missing = guardNames.filter((n) => !listed.includes(n)), unknown = listed.filter((n) => !guardNames.includes(n));
  if (missing.length || unknown.length || new Set(listed).size !== listed.length) throw new Error(`the cards and the guard list are out of sync. missing: ${missing} unknown: ${unknown}`);
  const NG = guardNames.length;

  const prs = bench.claims.prs.filter((p) => p.checks > 0);
  const optional = prs.filter((p) => p.flagged && p.red.every((n) => OPTIONAL.test(n))).length;
  const share = pct(C.flagged, C.withChecks);
  const realLinks = triage["dead-links"].filter((x) => x.verdict === "real").reduce((s, x) => s + x.n, 0);
  const ciMedian = median(ci.runs.map((r) => r.seconds));
  const tokens = S.clean["workflow-permissions"], pins = S.clean["pinned-actions"];

  const chip = (t) => `<span class="chip">${esc(t)}</span>`;
  const kinds = FIVE.map(([kind, , name, color, reads]) => {
    const c = S.perKind[kind].covered, row = reads.map(chip).join("");
    const small = kind === "claim" ? `${C.flagged}/${C.withChecks} real PRs` : `${c.caught}/${c.n} caught`;
    return `<li><button class="kind" type="button" style="--c:${color}"><span class="led"></span><span class="nm"><b>${name}</b><small>${small}</small></span><span class="drift" aria-hidden="true"><span style="--t:${reads.length * 6}s">${row}${row}</span></span></button></li>`;
  }).join("");
  const lines = FIVE.map(([, guard, , color, , line]) => ({ color, guard, line }));

  const groups = GROUPS.map(([title, icon, blurb, items], i) => `<details${i ? "" : " open"}><summary>${ic(icon)}<h3>${esc(title)}</h3><span class="blurb">${esc(blurb)}</span><span class="cnt">${items.length}</span><i aria-hidden="true"></i></summary>
<ul>${items.map(([n, what]) => `<li id="${n}"><code>${n}</code>${blocks.includes(n) ? '<em class="blk">blocks</em>' : ""}<span>${esc(what)}</span></li>`).join("")}</ul></details>`).join("\n");

  const state = (p) => (p.flagged ? (p.merged ? "m" : "r") : "");
  const dots = prs.map((p) => { const s = state(p); return s ? `<i class="${s}"></i>` : "<i></i>"; }).join("");
  const receipt = [["PRs that said it was green", C.prs], ["had checks to compare", C.withChecks], ["a check was red", C.flagged], ["merged anyway", C.flaggedMerged], ["only optional checks red", optional]];

  const cols = FIVE.map(([kind, , name], i) => {
    const k = S.perKind[kind], got = pct(k.covered.caught, k.covered.n), own = pct(k.withoutGel, S.repos);
    return `<div class="col" style="--i:${i}"><div class="bars"><span class="g" style="--h:${got}%"><b>${k.covered.caught}/${k.covered.n}</b><i></i></span><span class="o" style="--h:${own}%"><b>${k.withoutGel}/${S.repos}</b><i></i></span></div><p>${name}</p></div>`;
  }).join("");

  const sprite = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${[...new Set(GROUPS.map((g) => g[1]))].map((k) => `<symbol id="i-${k}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICONS[k]}</symbol>`).join("")}</defs></svg>`;
  const description = `${NG} CI guards for AI-written pull requests. They catch leaked keys, unpinned actions, open workflow tokens, broken links, and a PR that says green while a check is red.`;
  const social = `${C.flagged} of ${C.withChecks} real public PRs said green while a check was red. GEL catches it, plus leaked keys, unpinned actions and broken links.`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Flisk GEL: CI guards for AI pull requests</title>
<meta name="description" content="${description}">
<link rel="canonical" href="https://gel.flisk.si/">
<meta property="og:title" content="GEL: your agent said all tests pass">
<meta property="og:description" content="${social}">
<meta property="og:type" content="website">
<meta property="og:url" content="https://gel.flisk.si/">
<meta property="og:site_name" content="GEL">
<meta property="og:image" content="https://gel.flisk.si/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Your agent said all tests pass. A check was red. The GEL shield stands next to the words.">
<meta name="twitter:card" content="summary_large_image">
${HEAD}
<style>${BASE_CSS}${HOME_CSS}</style>
<script defer data-domain="gel.flisk.si" src="https://flisk.sh/a.js"></script>
<script src="https://flisk.si/assets/bar.js" data-product="GEL" data-icon="gel" data-accent="#0fb58a" data-siblings="Cilytics,Ranker" data-text="${NG} CI guards for AI-written pull requests." defer></script>
<script src="https://flisk.si/assets/footer.js" defer></script>
<script src="/assets/home.js" defer></script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
${header()}
${sprite}
<main id="main" tabindex="-1">
<section class="hero"><div class="wrap"><div class="stage" id="stage"><svg class="wires" aria-hidden="true"></svg>
<div class="copy"><h1>Your agent said all tests pass. <span class="px">A check was red.</span></h1>
<p class="lede">It happened in ${C.flagged} of ${C.withChecks} real pull requests that said so. GEL runs ${NG} plain checks on yours, before you merge.</p>
<p class="acts"><a class="btn next-cta" data-next-cta href="#install">Add GEL for free</a><a class="quiet" href="#guards">See the guards</a></p>
<p class="keynote">Open source. No account, no model.</p></div>
<div class="flow"><div class="node"><span class="ball" id="agent"><svg width="40" height="40" viewBox="0 0 34 34" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="24" height="17" rx="6"/><path d="M17 11V6M13 18v3M21 18v3"/><circle cx="17" cy="4.6" r="1.4"/></svg></span><b>Your agent</b><span class="cap">Pull request</span></div><span class="need" id="need">“all tests pass”</span><div class="tile" id="tile"><img src="/icon.svg" alt="" width="200" height="200"><canvas role="img" aria-label="The GEL shield with a check mark"></canvas></div></div>
<p class="say" id="say"><b>${lines[0].guard}</b> ${esc(lines[0].line)}</p>
<ul class="kinds" id="kinds">${kinds}</ul></div></div></section>

<section class="alt"><div class="wrap"><h2 id="guards">${NG} guards. <em>${GROUPS.length} kinds of trouble.</em></h2>
<div class="dir">${groups}</div>
<p class="note">Guards marked <em class="blk">blocks</em> stop a merge from the first run. Outside Flisk, only checks for leaks, open doors and broken things run; turn on the rest with <code>"preset": "all"</code>. Every rule in full: <a href="${REPO}/blob/main/docs/guards.md">docs/guards.md</a>.</p></div></section>

<section><div class="wrap"><h2 id="prs">${C.flagged} of ${C.withChecks} said green <em>while a check was red.</em></h2>
<div class="duo"><div><h3>What they said</h3><div class="field" role="img" aria-label="${C.withChecks} dots, one for each pull request. ${C.flagged} are coloured because a check was red, and ${C.flaggedMerged} of those were merged.">${dots}</div>
<p class="key"><span><i></i>checks agreed</span><span><i class="r"></i>a check was red</span><span><i class="m"></i>red, and merged</span></p></div><span class="arrow" aria-hidden="true">→</span>
<div><h3>What their checks said</h3><div class="paper"><p class="cap">done-without-green</p>${receipt.map(([k, v], i) => `<div class="r" style="--i:${i}">${k}<span>${v}</span></div>`).join("")}<div class="sum"><span class="cap">Said green, was red</span><b>${share}%</b></div></div></div></div>
<p class="note">Public pull requests from ${esc(C.window.replaceAll("..", " to "))} whose text says “all tests pass”, “all checks pass” or “ready to merge”. GEL cannot see which checks are required, so a red optional one counts too.</p>
<div class="open"><h3>Try it on a folder you have</h3><div class="term"><i>$</i> ${CODES[2][1].replace("--root .", "<span>--root .<u></u></span>")}</div><p class="note">Needs Node 20 or newer. It reads your files and changes nothing.</p></div></div></section>

<section class="alt"><div class="wrap"><h2 id="bench">${S.repos} public repos. <em>One planted defect at a time.</em></h2>
<p class="intro">We hid known mistakes in popular projects that are not ours. A catch counts only when GEL names the exact file and line.</p>
<p class="key big"><span><i class="g"></i>planted defects GEL caught</span><span><i class="o"></i>repos whose own CI has a tool for it</span></p>
<div class="chart" id="chart">${cols}</div>
<div class="proof"><span><b>${northStar.value}/${northStar.planted}</b> caught when the kinds GEL does not cover are counted too</span><span><b>${northStar.baseline}/${northStar.planted}</b> caught by the repos’ own CI in the same test</span><span><b>${S.msP50} ms</b> for the five guards on a typical repo, ${ciMedian} s for the whole CI job</span></div>
<p class="note">Bench of ${esc(S.date)}, ${fmt(S.files)} files. “Own CI” reads workflow files only, so push protection and commit hooks are not counted. Method and raw numbers: <a href="${REPO}/blob/main/docs/bench/README.md">docs/bench</a>.</p></div></section>

<section><div class="wrap"><h2 id="limits">What GEL misses. <em>Measured the same way.</em></h2>
<div class="trio"><div class="cells" style="--n:3">
<div><h3>Planted, and not caught</h3><ul class="box miss">${MISSES.map(([id, what, why]) => `<li><div>${what}<small>${why}</small></div><span>${S.perDefect[id].caught}/${S.perDefect[id].n}</span></li>`).join("")}</ul></div>
<div><h3>False alarms on clean code</h3><ul class="box"><li><div>Secrets<small>${F.clean["secret-scan"].findings} in our first run</small></div><span>${S.clean["secret-scan"].findings}</span></li><li><div>Broken links<small>${realLinks} are real, so this guard only reports</small></div><span>${S.clean["dead-links"].findings}</span></li></ul><p>Each false alarm from the first run became a test case, then a fix. <a href="${REPO}/blob/main/docs/bench/triage.json">What we read by hand</a>.</p><p>The same repos had ${tokens.findings} jobs with an open token and ${fmt(pins.findings)} actions pinned to a tag. Those are findings, not false alarms.</p></div>
<div><h3>What it cannot see</h3><ul class="plain"><li><b>If your change is right.</b> A guard reads files and checks. It does not know what you meant.</li><li><b>Your GitHub settings.</b> With a read-only default token, an open job is safer than GEL says.</li><li><b>Every kind of key.</b> It knows the common ones. Keep a full secret scanner next to it.</li></ul></div></div></div></div></section>

<section class="alt"><div class="wrap"><h2 id="how">Guard, eval, <em>loop.</em></h2>
<div class="trio"><ol class="cells" style="--n:3">
<li><h3>Guard</h3><p>Small Node files with no dependencies. They read your files and the pull request, and never send your code anywhere.</p></li>
<li><h3>Eval</h3><p>Each guard has good and bad examples. GEL’s own CI fails when a guard misses a bad one or flags a good one. The bench runs again every night.</p></li>
<li><h3>Loop</h3><p>Every run writes one line to <code>gel-record.jsonl</code>. After 20 runs, 5 findings you labelled and 95% precision, GEL advises you to let a guard block. You decide.</p></li></ol>
<ul class="lanes"><li><b>A</b><span>Docs, tests and pictures</span></li><li><b>B</b><span>Product code</span></li><li><b>C</b><span>Workflows, sign-in, payments, migrations: a person should approve</span></li></ul></div>
<p class="note">GEL picks the lane, A, B or C, from the files you changed, never from a label. In Flisk’s own repositories it also opens fixes: <a href="/score/">see how often they are right</a>.</p></div></section>

<section><div class="wrap"><h2 id="install">Add two steps. <em>Then every pull request is checked.</em></h2>
<div class="trio"><div class="dark" id="codes">${CODES.map(([name, code]) => `<h3>${name}</h3><pre tabindex="0">${esc(code)}</pre>`).join("")}</div></div>
<p class="note">The first two go in a file in <code>.github/workflows/</code>. You need no settings to start. <code>docs/gel.json</code> is where you make a guard block, or turn it off.</p></div></section>

<section class="end"><div class="wrap"><div><h2>Trust the checks, <span class="px">not the claim.</span></h2><p class="acts"><a class="btn" href="#install">Add GEL for free</a><a class="quiet" href="${REPO}">Read the code</a></p>
<div class="links"><a href="/score/">Fix score</a><a href="https://cilytics.flisk.si/">Cilytics, CI for a whole org</a><a href="${REPO}/blob/main/docs/guards.md">All rules</a><a href="https://flisk.si/privacy/">Privacy</a><a href="https://flisk.si/terms/">Terms</a><a href="mailto:hello@flisk.si">hello@flisk.si</a></div></div><div class="badge" aria-hidden="true"><img src="/icon.svg" alt="" width="112" height="112" loading="lazy"></div></div></section>
</main>
<script type="application/json" id="lines">${JSON.stringify(lines).replace(/</g, "\\u003c")}</script>
</body>
</html>
`;
}
