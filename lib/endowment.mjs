// `gel endowment`: does a logged-out visitor of the landing page get something of their own, and is it still there when
// they come back? A fresh browser (so: not signed in) types into the page's first text box, sends it, closes the tab,
// opens the page again and looks for what it typed. No analytics, no key: only what a visitor would see and keep.
import { randomBytes } from "node:crypto";
import { openTab, sleep, withChrome } from "./cdp.mjs";

// the check's own visit must not be counted as a visitor
const ANALYTICS = ["*flisk.sh/a.js*", "*flisk.sh/_f/*", "*analytics.flisk.si/*"];
const PHONE = { width: 375, height: 812, block: ANALYTICS };

// Runs in the page: focuses the first visible box a visitor can type into. An email or password box asks who they are
// before they get anything, so it is not one.
export function focusBox() {
  const boxes = 'textarea,input:not([type]),input[type=text],input[type=url],input[type=search],[contenteditable=""],[contenteditable=true],[role=textbox]';
  for (const el of document.querySelectorAll(boxes)) {
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    if (r.width === 0 || r.height === 0 || s.visibility === "hidden" || s.opacity === "0" || el.disabled || el.readOnly) continue;
    el.scrollIntoView({ block: "center" });
    el.focus();
    return { address: el.type === "url" || el.inputMode === "url" };
  }
  return null;
}

// Runs in the page: what is still in the box is sent with the form's own button, or one that says it sends.
export function pressSend() {
  const el = document.activeElement;
  if (!el || !String(el.value ?? el.textContent).trim()) return false;
  const named = 'button[type=submit],button[aria-label*="send" i],button[aria-label*="submit" i],input[type=submit]';
  for (let box = el.closest("form") ?? el.parentElement, up = 0; box && up < 4; box = box.parentElement, up++) {
    const button = box.querySelector(named);
    if (button && !button.disabled) { button.click(); return true; }
  }
  return false;
}

// Runs in the page: where a text is, among the things a browser still has on a return visit.
export function findKept(text) {
  const want = text.toLowerCase();
  const has = (s) => String(s).toLowerCase().includes(want);
  for (let i = 0; i < localStorage.length; i++) if (has(localStorage.getItem(localStorage.key(i)))) return "saved in the browser";
  if (has(document.cookie)) return "saved in a cookie";
  return has(document.body.innerText) ? "shown on the page" : null;
}

// What to look for: an address may be stored without its scheme or last slash.
export const needle = (typed) => typed.replace(/^https?:\/\//i, "").replace(/\/+$/, "");

export async function measure({ url, type, waitMs = 6000, chrome = withChrome }) {
  if (!/^https?:\/\/|^file:\/\//.test(url ?? "")) throw new Error(`give a page to open, got ${JSON.stringify(url)}`);
  return chrome(async (browser) => {
    const first = await openTab(browser, url, PHONE);
    const box = await first.evaluate(focusBox);
    if (!box) return { page: url, box: false, kept: null };
    const mark = randomBytes(4).toString("hex");
    const typed = type ?? (box.address ? `https://example.com/gel-${mark}` : `gel check ${mark}`);
    // something the page already shows cannot prove it kept what was typed
    if (await first.evaluate(findKept, needle(typed))) throw new Error(`the page already holds "${typed}": set "endowment.type" to a text it does not show`);
    await first.send("Input.insertText", { text: typed });
    for (const t of ["keyDown", "keyUp"]) await first.send("Input.dispatchKeyEvent", { type: t, key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, ...(t === "keyDown" ? { text: "\r" } : {}) });
    await sleep(1000);
    await first.evaluate(pressSend);
    await sleep(waitMs);
    await first.close();
    const back = await openTab(browser, url, PHONE);
    return { page: url, box: true, typed, kept: await back.evaluate(findKept, needle(typed)) };
  }, { limitMs: 90_000 });
}
