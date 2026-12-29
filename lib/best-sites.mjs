// What our best sites have and many others lack, for a visitor (docs/adr/0103). On 2026-12-28 the three products nearest to gold (flisk.sh,
// ranker.flisk.si, flisk.si) had all of this. scripts/site-watch.mjs looks, and what is missing goes on the list of the cloud fixer.
// Counting visits is left out on purpose: the shared privacy page promises for some sites that nothing is counted.

/** A line of bestGaps. It takes its turn after what is broken (inTurn in lib/red-defaults.mjs). */
export const BEST = "for visitors, it lacks what our best sites have";
export const PHONE = { width: 390, height: 844, mobile: true, scale: 1 };
/** An address no site has. */
export const NOWHERE = "gel-no-such-page";
const WORDS = 50;

const HIDDEN = ["script", "style", "template", "svg", "head"];

/** `html` without comments and without the elements nobody reads. One pass: a page of unclosed tags must not make this slow. */
function readable(html) {
  const low = html.replace(/[A-Z]/g, (c) => c.toLowerCase()); // letters of A to Z only, so that every position stays the same
  let out = "", at = 0;
  while (at < html.length) {
    const open = html.indexOf("<", at);
    if (open < 0) return out + html.slice(at);
    out += `${html.slice(at, open)} `;
    const name = HIDDEN.find((n) => low.startsWith(n, open + 1) && !/[a-z0-9-]/.test(low[open + 1 + n.length] ?? ""));
    const end = low.startsWith("<!--", open) ? "-->" : name ? `</${name}` : ">";
    const close = low.indexOf(end, open + 1);
    if (close < 0) return out; // never closed: a browser shows nothing of it either
    at = name ? low.indexOf(">", close) + 1 || html.length : close + end.length;
  }
  return out;
}

/** Pure: how many words the server's HTML shows before any script ran. A <noscript> counts: who reads without scripts sees it. */
export const wordsOf = (html) => (readable(String(html)).replace(/&\w+;/g, " ").match(/[\p{L}\p{N}]+/gu) ?? []).length;

// Runs in the page at phone width. Can a person push it sideways, and what sticks out? A page that hides its overflow stays where it is.
export function sideways(width) {
  const held = [document.documentElement, document.body].some((el) => /hidden|clip/.test(getComputedStyle(el).overflowX));
  const over = Math.max(document.documentElement.scrollWidth, innerWidth) - width;
  if (held || over <= 2) return null;
  // Inside a box that scrolls or cuts by itself, a wide table is fine.
  const boxed = (el) => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowX !== "visible") return true; return false; };
  const out = [...document.querySelectorAll("body *")].find((el) => { const r = el.getBoundingClientRect(); return r.width > 1 && r.right > width + 2 && !boxed(el); });
  return { over: Math.round(over), what: out ? out.tagName.toLowerCase() + (out.id ? `#${out.id}` : out.classList[0] ? `.${out.classList[0]}` : "") : "" };
}

// Runs in the page at phone width (docs/adr/0130). The box the page is there for: the first empty text box after the title, all of it on the first
// screen. Returns its name when the page opened without the cursor in it. A box in the header, for an email, or with data-autofocus="off" is no such box.
export function waitsForClick() {
  // A tab in the background is not drawn, and Chrome gives the cursor only while it draws: so the word on the page counts too.
  const at = document.activeElement;
  if (document.querySelector("[autofocus]") || at && at !== document.body && at !== document.documentElement) return null;
  const h1 = document.querySelector("h1");
  if (!h1) return null;
  const box = [...document.querySelectorAll("input, textarea, select")].find((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && el.type !== "hidden" && !el.closest("header, nav, footer, dialog, aside") && h1.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING && el.checkVisibility();
  });
  if (!box || !["text", "search", "url", "textarea"].includes(box.type) || box.value || box.disabled || box.readOnly || box.dataset.autofocus === "off") return null;
  if (/e-?mail|password/i.test(`${box.name} ${box.autocomplete}`) || box.getBoundingClientRect().bottom + scrollY > innerHeight) return null;
  return (box.id && `#${box.id}`) || (box.name && `${box.localName}[name=${box.name}]`) || box.placeholder.slice(0, 40) || box.localName;
}

/**
 * Pure: a front page that works → problems like judge's, one line a site. `home` and `nowhere` are plain answers { status, headers, text } of the front
 * page and of an address that does not exist; `phone` is what sideways() returned and `box` what waitsForClick() did. What could not be read is not judged.
 */
export function bestGaps({ host, home, nowhere, phone, box }) {
  const html = (r) => /html/.test(r?.headers?.["content-type"] ?? "");
  const words = home?.status === 200 && html(home) ? wordsOf(home.text) : null;
  const gaps = [
    nowhere?.status === 200 && html(nowhere) && `a "not found" page (https://${host}/${NOWHERE} answers 200: answer 404 there, and keep 200 for every real address, also the ones only the app's own router knows)`,
    nowhere?.status === 404 && !/<a\b[^>]*\bhref|<script\b[^>]*\bsrc/i.test(nowhere.text) && `a way back from a wrong address (https://${host}/${NOWHERE} shows a bare message: answer 404 with a page that has the shared header and a link to the front page)`,
    phone && `a front page that fits a phone (at ${PHONE.width} pixels it moves sideways by ${phone.over}${phone.what ? `, first past the edge: ${phone.what}` : ""})`,
    box && `the cursor in its main box (${box}: a visitor has to click before typing, so give it autofocus while it is empty, hasAutoFocus in Astryx, and only it; data-autofocus="off" on it if the page is not there for that box)`,
    words !== null && words < WORDS && `text in the HTML the server sends (${words} words, and at least ${WORDS} are needed: say what the site is for and link its main pages, so that who reads without scripts sees more than an empty page)`,
  ].filter(Boolean);
  return gaps.length ? [{ host, text: `${BEST}: ${gaps.join("; ")}. Each repair brings its test` }] : [];
}
