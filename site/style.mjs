// The look of gel.flisk.si, shared by the home page (home.mjs) and the fix score (score.mjs). It is the look of Fleet, Host and Code:
// docs/adr/0084-the-site-looks-like-the-flisk-developer-sites.md.
export const BASE_CSS = `
@font-face{font-family:Handjet;src:url(/assets/handjet.woff2) format("woff2");font-weight:100 900;font-display:swap}
:root{color-scheme:light dark;--paper:light-dark(#fcfbf8,#10110f);--alt:light-dark(#f4f3ee,#161815);--card:light-dark(#fff,#1c1f1b);--ink:light-dark(#12130f,#f2f2ea);--dim:light-dark(#5b5e54,#a9aca0);--line:light-dark(#e3e1d8,#2b2e29);--dot:light-dark(#d9d6cb,#2c302a);--acc:light-dark(#0b7a5c,#6fe0a4);--red:light-dark(#c2325c,#ff8fb0);--mono:"JetBrains Mono",ui-monospace,Menlo,monospace;--sans:"Flisk Sans",system-ui,-apple-system,"Segoe UI",Helvetica,Arial,sans-serif;--ease:cubic-bezier(.2,.8,.2,1);--pad:clamp(20px,5.6vw,72px)}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%;scroll-behavior:smooth}
body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.5 var(--sans);-webkit-font-smoothing:antialiased;overflow-x:clip}
a{color:inherit;text-underline-offset:3px}code{font-family:var(--mono);font-size:max(14px,.92em);overflow-wrap:anywhere}:focus-visible{outline:2px solid var(--acc);outline-offset:3px}
.skip{position:absolute;left:-9999px;top:8px;z-index:99;padding:8px 14px;background:var(--ink);color:var(--paper);text-decoration:none;font-weight:600}.skip:focus{left:8px}
.hd{position:relative;z-index:20;background:color-mix(in srgb,var(--paper) 84%,transparent);border-bottom:1px solid var(--line)}
.top{display:flex;align-items:center;gap:8px;height:64px;max-width:1280px;margin:0 auto;padding:0 calc(var(--pad) - 8px);font-size:14px}
.top .brand{padding:12px 12px 12px 8px;text-decoration:none;font:600 17px/1 var(--sans);letter-spacing:-.02em}
.top nav{display:flex;gap:22px;align-items:center;padding:0 20px;margin-left:auto;min-width:0;overflow-x:auto;scrollbar-width:none}
.top nav a{text-decoration:none;padding:20px 0;white-space:nowrap;box-shadow:inset 0 0 0 var(--acc);transition:box-shadow .18s}.top nav a:hover,.top nav a[aria-current]{box-shadow:inset 0 -2px 0 var(--acc)}.top nav a:focus-visible{outline-offset:-3px}
.top .cta{padding:10px 16px;border-radius:9px;background:var(--ink);color:var(--paper);font-weight:500;text-decoration:none;white-space:nowrap}
.btn,.quiet{display:inline-flex;align-items:center;gap:12px;min-height:52px;padding:10px 24px;border:1px solid var(--line);border-radius:11px;background:var(--card);font-size:17px;font-weight:500;text-decoration:none}.quiet:hover{border-color:var(--ink)}
.btn{background:var(--ink);color:var(--paper);border-color:var(--ink);transition:transform .25s var(--ease)}.btn::after{content:"\\2192"}.btn:hover{transform:translateY(-2px)}
@media(min-width:981px){html{scroll-padding-top:88px}.hd{position:sticky;top:0;backdrop-filter:blur(16px)}}
@media(max-width:640px){.top{height:auto;flex-wrap:wrap;padding:8px 12px 0}.top .cta{margin-left:auto}.top nav{order:4;width:calc(100% + 24px);margin:8px -12px 0;padding:0 20px;gap:20px;border-top:1px solid var(--line)}.top nav a{padding:12px 0}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}*,*::before,*::after{animation:none!important;transition:none!important}}
`;

const THEME = '<meta name="theme-color" content="#fcfbf8" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#10110f" media="(prefers-color-scheme: dark)">';
// ?v=2 also has the code font (JetBrains Mono).
export const HEAD = `${THEME}
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="stylesheet" href="https://flisk.si/assets/fonts/flisk-sans.css?v=2">`;

const NAV = [["/#guards", "Guards"], ["/#prs", "Real PRs"], ["/#bench", "Bench"], ["/#limits", "Limits"], ["/score/", "Fix score"], ["https://github.com/flisk-sh/gel", "GitHub"]];
export const header = (current = "") => `<div class="hd"><div class="top"><a class="brand" href="/" aria-label="GEL home">GEL</a><nav aria-label="GEL">${NAV.map(([href, label]) => `<a href="${href}"${href === current ? ' aria-current="page"' : ""}>${label}</a>`).join("")}</nav><a class="cta" href="/#install">Install</a></div></div>`;

export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
