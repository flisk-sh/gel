// gel.flisk.si/score/: GEL's first-try score, every rule, weakest first. Pure; site/build.mjs writes the page.
// Every count comes from site/fix-score.json, a snapshot of fix-report.json (branch `fix-report`) without its history. The text under
// "What went wrong" is about that snapshot: read it again when you take a newer one.
import { GROUPS } from "./guards-data.mjs";

const FEW = 5; // fewer finished fixes than this say little about a rule
const about = Object.fromEntries(GROUPS.flatMap((g) => g[3]).map(([name, , what]) => [name, what]));

export function scorePage(report) {
  const rules = report.fixers.map((r) => {
    return { name: r.fixer, what: about[r.fixer], done: r.merged + r.turnedDown, right: r.firstTry, closed: r.turnedDown, undone: r.reverted, reworked: r.merged - r.firstTry - r.reverted };
  });
  const missingText = rules.filter((r) => !r.what);
  if (missingText.length) throw new Error(`no description for ${missingText.map((r) => r.name)}`);

  const sum = (k) => rules.reduce((a, r) => a + r[k], 0);
  const pct = (a, b) => Math.round((100 * a) / b);
  const done = sum("done"), right = sum("right"), closed = sum("closed"), undone = sum("undone"), reworked = sum("reworked");
  const open = report.fixers.reduce((a, r) => a + r.open, 0);
  const weakest = (a, b) => a.right / a.done - b.right / b.done || b.done - a.done || (a.name < b.name ? -1 : 1);
  const judged = rules.filter((r) => r.done >= FEW).sort(weakest), few = rules.filter((r) => r.done > 0 && r.done < FEW).sort(weakest), none = rules.filter((r) => !r.done);
  const perfect = judged.filter((r) => r.right === r.done).length;
  const day = new Date(report.at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const n = (x, one, many = `${one}s`) => `${x} ${x === 1 ? one : many}`;
  const why = (r) => [r.reworked && `${r.reworked} reworked`, r.closed && `${r.closed} closed`, r.undone && `${r.undone} undone`].filter(Boolean).join(", ") || "no misses";
  const row = (r) => `<li><div class="rule"><code>${r.name}</code><span>${esc(r.what)}</span></div>
 <div class="track" aria-hidden="true"><i style="width:${(100 * r.right) / r.done}%"></i></div>
 <b class="${r.right === r.done ? "" : "short"}">${pct(r.right, r.done)}%</b><div class="n">${r.right} of ${r.done}<span>${why(r)}</span></div></li>`;
  // The misses are spread over the field in a fixed order, so the picture is the same on every build.
  const kinds = [...Array(reworked).fill("w"), ...Array(closed).fill("c"), ...Array(undone).fill("u")];
  const field = Array(done).fill("");
  kinds.forEach((k, i) => { let at = (i * 233 + 41) % done; while (field[at]) at = (at + 1) % done; field[at] = k; });

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>GEL's fix score</title>
<meta name="description" content="${right} of ${done} finished GEL fixes were right the first time. Every rule is listed, weakest first.">
<link rel="canonical" href="https://gel.flisk.si/score/">
<meta property="og:type" content="website">
<meta property="og:url" content="https://gel.flisk.si/score/">
<meta property="og:site_name" content="GEL">
<meta property="og:title" content="GEL gets ${pct(right, done)}% of its fixes right the first time">
<meta property="og:description" content="${right} of ${done} finished fixes, all in Flisk's own repositories. Every rule is listed, weakest first.">
<meta property="og:image" content="https://gel.flisk.si/og.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#000000">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="stylesheet" href="https://flisk.si/assets/fonts/flisk-sans.css?v=1">
<style>
:root{--bg:#000;--card:#0a0a0b;--ink:#fff;--soft:#d6d3cc;--muted:#a19d97;--line:rgba(255,255,255,.14);--pink:#ff9fd8;--violet:#b49cff;--cyan:#7fe3f5;color-scheme:dark}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--bg);color:var(--ink);font:400 16px/1.6 "Flisk Sans",system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased;overflow-x:clip}
a{color:inherit;text-underline-offset:3px}a:focus-visible{outline:2px solid var(--violet);outline-offset:3px}
code{font-family:ui-monospace,"SF Mono",Menlo,monospace;overflow-wrap:anywhere}
.wrap{max-width:1120px;margin:0 auto;padding:0 max(16px,3vw)}
header{padding:clamp(36px,6vw,76px) 0 clamp(32px,5vw,56px)}
.top{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:clamp(28px,5vw,64px);align-items:center}
h1{font-size:clamp(34px,5vw,54px);font-weight:500;line-height:1.06;letter-spacing:-.016em;margin:0 0 20px;text-wrap:balance}
h2{font-size:clamp(26px,3.4vw,38px);font-weight:500;line-height:1.12;letter-spacing:-.016em;margin:0 0 12px;text-wrap:balance}
h3{font-size:18px;font-weight:500;margin:0 0 6px}
p{max-width:64ch;margin:0 0 14px;color:var(--soft)}.lead{font-size:18px}
.field{display:grid;grid-template-columns:repeat(auto-fill,minmax(13px,1fr));gap:5px}
.field i{aspect-ratio:1;border-radius:50%;background:rgba(200,205,255,.2)}
i.w{background:var(--violet)!important}i.c{background:var(--pink)!important}i.u{background:var(--cyan)!important}
figure{margin:0}figcaption{display:grid;gap:4px;margin-top:18px;font-size:14px;color:var(--soft)}
figcaption i{display:inline-block;width:11px;height:11px;border-radius:50%;margin-right:9px;background:rgba(200,205,255,.35)}
section{padding:clamp(36px,5vw,64px) 0;border-top:1px solid var(--line)}
ul{list-style:none;margin:28px 0 0;padding:0}
li{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr) 64px 150px;gap:4px 24px;align-items:center;padding:13px 0;border-top:1px solid var(--line)}
.rule code{font-size:15px}.rule span{display:block;color:var(--muted);font-size:14px;line-height:1.45}
.track{height:10px;border-radius:5px;background:rgba(255,159,216,.42);overflow:hidden}.track i{display:block;height:100%;background:#cfd2f5}
li b{font-size:22px;font-weight:500;text-align:right;font-variant-numeric:tabular-nums}.short{color:var(--pink)}
.n{font-size:14px;font-variant-numeric:tabular-nums}.n span{display:block;color:var(--muted)}
.two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:28px clamp(28px,5vw,64px);margin-top:24px}.two p{margin:0}
.after{margin:22px 0 0;font-size:15px;color:var(--muted)}
footer{border-top:1px solid var(--line);padding:24px 0 44px;font-size:14px;color:var(--muted)}
@media(max-width:760px){.top,.two{grid-template-columns:minmax(0,1fr)}
 li{grid-template-columns:minmax(0,1fr) auto;gap:8px 16px}.rule{grid-column:1/-1}.track{grid-column:1/-1}li b{grid-column:2;grid-row:3}.n{grid-row:3}}
</style>
<script defer data-domain="gel.flisk.si" src="https://flisk.sh/a.js"></script>
</head>
<body>
<script src="https://flisk.si/assets/bar.js" data-product="GEL" data-icon="gel" data-accent="#b49cff" data-siblings="Cilytics,Ranker" data-text="How often GEL's fixes are right the first time." defer></script>
<main>
<header><div class="wrap top">
 <div>
  <h1>GEL gets ${pct(right, done)}% of its fixes right the first time.</h1>
  <p class="lead">GEL finds problems in a repository and opens a pull request that fixes them. In the ${report.days} days to ${day}, ${done} of those fixes were finished. ${right} were right as GEL opened them and ${done - right} were not.</p>
  <p>All ${done} were made in Flisk's own repositories. None was in somebody else's project, so this score does not say how GEL would do in yours.</p>
 </div>
 <figure><div class="field" role="img" aria-label="${done} dots, one per finished fix. ${done - right} are coloured because the fix was not right the first time.">${field.map((k) => (k ? `<i class="${k}"></i>` : "<i></i>")).join("")}</div>
  <figcaption><span><i></i>${right} right the first time</span><span><i class="w"></i>${reworked} merged after rework</span><span><i class="c"></i>${closed} closed without merging</span><span><i class="u"></i>${undone} merged, then undone</span></figcaption></figure>
</div></header>

<section><div class="wrap">
 <h2>Every rule, weakest first</h2>
 <p>These ${judged.length} rules each have at least ${FEW} finished fixes. ${perfect} of them had no misses.</p>
 <ul>${judged.map(row).join("")}</ul>
</div></section>

<section><div class="wrap">
 <h2>Too few fixes to judge</h2>
 <p>These rules have fewer than ${FEW} finished fixes, so one miss moves the score a lot.</p>
 <ul>${few.map(row).join("")}</ul>
 <p class="after">${n(none.length, "more rule")} had no finished fix yet: ${none.map((r) => `<code>${r.name}</code>`).join(", ")}.</p>
</div></section>

<section><div class="wrap">
 <h2>What went wrong, and what changed</h2>
 <div class="two">
  <div><h3>A fix that broke GEL itself</h3><p>On 20 December an <code>html-sanitization</code> fix merged into GEL's own code while its tests were failing. It was <a href="https://github.com/flisk-sh/gel/pull/308">undone ten minutes later</a>. GEL's automatic report missed that at first and counted it as a success. It is counted as a miss now, here and in the report.</p></div>
  <div><h3>The same gap in several repositories</h3><p><code>file-url-path</code> went to many repositories at once. Reviewers kept finding the same gaps: built files left behind and imports out of order.</p></div>
  <div><h3>New rules now start in two repositories</h3><p>Since 27 December a new rule has to get two fixes merged without a correction before it goes anywhere else.</p></div>
  <div><h3>Code fixes now run the project's own checks</h3><p>Also since 27 December, a fix to program code runs that repository's build, lint and tests before the pull request opens. Long test runs can be cut short, and it does not catch everything.</p></div>
 </div>
</div></section>

<section><div class="wrap">
 <h2>How we count</h2>
 <div class="two">
  <div><h3>Right the first time</h3><p>The fix merged, no reviewer asked for a change, nobody but GEL added a commit, and GEL did not have to build it again. Many fixes merge by themselves once the checks pass, so this does not mean that a person reviewed each one.</p></div>
  <div><h3>Where it is too strict</h3><p>GEL sometimes builds a fix again only because the main branch moved, or closes one because the problem was already gone. Both count as misses here.</p></div>
  <div><h3>What is left out</h3><p>${n(open, "fix", "fixes")} still open when we counted, and GEL's routine upkeep, such as moving its own version forward. A mistake that somebody repaired later in a separate pull request does not show up either.</p></div>
  <div><h3>Check it yourself</h3><p>The numbers come from GEL's <a href="https://github.com/flisk-sh/gel/blob/fix-report/fix-report.md">public fix report</a>. The report is rewritten during the day, so it can be newer than this page.</p></div>
 </div>
</div></section>
</main>
<footer><div class="wrap">Counted on ${day}. <a href="/">GEL</a> &middot; <a href="https://github.com/flisk-sh/gel">GitHub</a> &middot; <a href="https://flisk.si/privacy/">Privacy</a> &middot; <a href="https://flisk.si/terms/">Terms</a></div></footer>
</body>
</html>
`;
}
