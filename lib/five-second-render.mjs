// `gel five-second`: open a page in headless Chrome at a phone size, let its scripts draw it, and keep the first screen
// (the headline and what follows it) so the five-second-test guard can judge a page whose source has no headline.
// Only what a visitor can see is kept: hidden, transparent, off-screen and screen-reader-only elements are dropped,
// and a headline that something else is drawn over (a cookie wall, a popup) is reported as covered.
// Chrome is driven over the DevTools protocol (lib/cdp.mjs), so the page's own Content-Security-Policy cannot
// block the measuring script and the viewport is a real phone size (a headless window cannot be narrower than 500px).
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { openTab, withChrome } from "./cdp.mjs";

export function firstScreen(dom) {
  const h1 = /<h1\b[^>]*>[\s\S]*?<\/h1>/i.exec(dom);
  if (!h1) return "";
  return dom.slice(h1.index, h1.index + h1[0].length + 2600);
}

// Runs in the page. Returns the body with everything a visitor cannot see removed, and what covers the headline.
export function visibleScreen() {
  const hidden = (el) => {
    const s = getComputedStyle(el), r = el.getBoundingClientRect();
    if (s.display === "none" || s.visibility === "hidden" || Number(s.opacity) === 0) return true;
    if (s.display === "contents") return false; // draws no box of its own (0x0), its children are judged on their own
    if (r.right <= 0 || r.left >= innerWidth || r.bottom + scrollY <= 0) return true; // pushed off the page
    if ((r.width <= 1 || r.height <= 1) && s.overflow !== "visible") return true; // screen-reader-only
    return /rect\(0(px)?,? 0(px)?,? 0(px)?,? 0(px)?\)/.test(s.clip) || s.clipPath === "inset(50%)";
  };
  scrollTo(0, 0);
  const all = [...document.body.querySelectorAll("*")];
  const drop = new Set();
  for (const el of all) if (!drop.has(el.parentElement) && hidden(el)) drop.add(el);
  for (const el of all) if (drop.has(el.parentElement)) drop.add(el);
  const clone = document.body.cloneNode(true);
  const twins = [...clone.querySelectorAll("*")];
  all.forEach((el, i) => { if (drop.has(el) && !drop.has(el.parentElement)) twins[i].remove(); });
  for (const s of clone.querySelectorAll("script,style,noscript,template")) s.remove();
  const h1 = all.find((el) => el.tagName === "H1" && !drop.has(el));
  let covered = null;
  if (h1) {
    const r = h1.getBoundingClientRect();
    const x = Math.min(Math.max(r.left + r.width / 2, 0), innerWidth - 1), y = Math.min(Math.max(r.top + Math.min(r.height, 40) / 2, 0), innerHeight - 1);
    const hit = r.top < innerHeight ? document.elementFromPoint(x, y) : h1;
    if (hit && hit !== h1 && !h1.contains(hit) && !hit.contains(h1)) covered = hit.tagName.toLowerCase() + (typeof hit.className === "string" && hit.className.trim() ? "." + hit.className.trim().split(/\s+/)[0] : "");
  }
  return { html: clone.outerHTML, covered };
}

async function render(target, width, height, budgetMs) {
  return withChrome(async (browser) => {
    const tab = await openTab(browser, target, { width, height, loadMs: budgetMs, settleMs: Math.min(1500, budgetMs) }); // let scripts that run after load draw the page
    return tab.evaluate(visibleScreen);
  }, { limitMs: budgetMs + 60_000 }); // a cold start on a busy CI runner takes most of this
}

export async function measure({ url, file, size = "375x812", budgetMs = 8000 }) {
  const target = url ?? pathToFileURL(resolve(file)).href;
  const [w, h] = size.split("x").map(Number);
  const v = await render(target, w, h, budgetMs);
  return { page: url ?? file, width: w, height: h, html: firstScreen(v.html ?? ""), ...(v.covered ? { covered: v.covered } : {}) };
}
