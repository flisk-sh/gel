// `gel endowment`: does a visitor get something of their own, and keep it? Two ways to find out, and a repo picks what
// fits its product. The visit (`measure`): a fresh browser (so: not signed in) types into the landing page's first text
// box, sends it, closes the tab, opens the page again and looks for what it typed. The count (`countUnits`): what
// visitors have made, in the product's own unit, from a link or a command of the repo.
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { authHeaders } from "./click-map.mjs";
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

// `source` is a link that answers {"made": N, "kept": M} (Flisk Analytics /api/endowment calls made "endowed"), or a
// command that prints that on its last line, run at the root of the repo. The token goes over https only, as for clicks.
export async function countUnits({ unit, source, root, token, fetchImpl = globalThis.fetch }) {
  let j;
  if (/^https?:\/\//.test(source)) {
    let headers;
    try { headers = authHeaders(source, token); } catch (e) { throw new Error(String(e.message).replace("GEL_CLICKS_TOKEN", "GEL_ENDOWMENT_TOKEN")); }
    const res = await fetchImpl(source, { headers: { accept: "application/json", ...headers }, signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`${source} answered ${res.status}${res.status === 401 || res.status === 403 ? ": set the workflow's measure_secret (GEL_ENDOWMENT_TOKEN)" : ""}`);
    j = await res.json();
  } else {
    j = JSON.parse(execSync(source, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], timeout: 600_000 }).trim().split("\n").pop());
  }
  const made = j?.made ?? j?.endowed, kept = j?.kept;
  const whole = (v) => Number.isInteger(v) && v >= 0;
  if (!whole(made) || (kept != null && (!whole(kept) || kept > made))) throw new Error(`the count of ${unit} must be {"made": N, "kept": M} with kept no larger than made`);
  return { unit, made, ...(kept == null ? {} : { kept }) };
}
