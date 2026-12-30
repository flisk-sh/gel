// templates/shared/voice-mic/voice-mic.js in a small stand-in for a page: who it listens to, what it writes, and that nothing loads early.
// With a real microphone it is tried in the repositories that use it (flisk-sh/search).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const SOURCE = readFileSync(new URL("../templates/shared/voice-mic/voice-mic.js", import.meta.url), "utf8");
const VOICE = "https://inference.flisk.si";
const settle = () => new Promise((ok) => setTimeout(ok, 5));

class El {
  constructor(tag) { this.tag = tag; this.dataset = {}; this.style = {}; this.attrs = {}; this.on = {}; this.children = []; this.hidden = false; this.value = ""; }
  setAttribute(k, v) { this.attrs[k] = v; }
  append(...x) { this.children.push(...x); }
  remove() { this.removed = true; }
  addEventListener(k, f) { (this.on[k] ??= []).push(f); }
  fire(k, e = {}) { for (const f of this.on[k] ?? []) f({ type: k, ...e }); }
  dispatchEvent(e) { this.fire(e.type, { isTrusted: false }); }
  getBoundingClientRect() { return { left: 0, bottom: 40 }; }
  focus() { this.focused = true; }
}
function page({ microphone = true, words } = {}) {
  const button = new El("button"), box = new El("input"), form = new El("form"), body = new El("body"), win = new El("window");
  const frames = [], told = [];
  button.hidden = true;
  if (words) button.dataset.voiceWords = JSON.stringify(words);
  button.closest = () => form;
  form.querySelector = () => box;
  const document = {
    body, documentElement: { lang: "uk" }, querySelectorAll: () => [button], querySelector: () => null,
    createElement: (tag) => { const e = new El(tag); if (tag === "iframe") { e.contentWindow = { postMessage: (m, to) => told.push([m, to]) }; frames.push(e); } return e; },
  };
  vm.runInNewContext(SOURCE, {
    window: win, innerHeight: 800, document, navigator: microphone ? { mediaDevices: { getUserMedia() {} } } : {}, addEventListener: win.addEventListener.bind(win), removeEventListener() {},
    setTimeout: () => 0, clearTimeout() {}, scrollX: 0, scrollY: 0, Event: class { constructor(type) { this.type = type; } },
  });
  const hear = (data, from = {}) => win.fire("message", { source: frames[0]?.contentWindow, origin: VOICE, data: { from: "flisk-voice", ...data }, ...from });
  const press = async () => { button.fire("click"); if (frames[0] && !frames[0].ready) { frames[0].ready = true; frames[0].onload(); hear({ ev: "ready" }); } await settle(); };
  return { button, box, form, body, win, frames, told, hear, press, note: () => body.children[0] };
}

test("nothing of the voice loads before the first press, and the button stays hidden without a microphone", async () => {
  const p = page();
  assert.equal(p.frames.length, 0);
  assert.equal(p.button.hidden, false);
  assert.equal(page({ microphone: false }).button.hidden, true);
  await p.press();
  assert.equal(p.frames[0].src, `${VOICE}/voice/frame`);
  assert.deepEqual({ ...p.told.at(-1)[0] }, { cmd: "start", id: "1", lang: "uk", download: true });
  assert.ok(p.told.every(([, to]) => to === VOICE));
});

test("the words go in the box behind what was there, with one input event at the end", async () => {
  const p = page();
  let events = 0;
  p.box.value = "coffee ";
  p.box.addEventListener("input", () => { events++; });
  await p.press();
  p.hear({ id: "1", ev: "partial", text: "near" });
  assert.equal(p.box.value, "coffee near");
  assert.equal(events, 0);
  p.hear({ id: "1", ev: "final", text: "near me" });
  assert.equal(p.box.value, "coffee near me");
  assert.equal(events, 1);
  assert.equal(p.button.attrs["aria-pressed"], "false");
});

test("a message from anybody else, or of another recording, writes nothing", async () => {
  const p = page();
  await p.press();
  p.hear({ id: "1", ev: "final", text: "bad" }, { origin: "https://evil.example" });
  p.hear({ id: "1", ev: "final", text: "bad" }, { source: {} });
  p.hear({ id: "7", ev: "final", text: "bad" });
  assert.equal(p.box.value, "");
});

test("the second press stops; typing, sending the form and Escape cancel", async () => {
  const p = page();
  await p.press();
  await p.press();
  assert.equal(p.told.at(-1)[0].cmd, "stop");
  p.hear({ id: "1", ev: "final", text: "one" });
  for (const [cancel, left] of [[() => p.box.fire("input", { isTrusted: true }), "one two"], [() => p.form.fire("submit"), "one two two"], [() => p.win.fire("keydown", { key: "Escape" }), "one two two"]]) {
    await p.press();
    p.hear({ id: String(p.told.at(-1)[0].id), ev: "partial", text: "two" });
    cancel();
    assert.equal(p.told.at(-1)[0].cmd, "cancel");
    assert.equal(p.box.value, left);
    assert.equal(p.button.attrs["aria-pressed"], "false");
  }
});

test("an error leaves the box as it was, and says why in the page's language", async () => {
  const p = page({ words: { "No microphone was found.": "Мікрофон не знайдено." } });
  p.box.value = "x";
  await p.press();
  p.hear({ id: "1", ev: "error", code: "no_microphone" });
  assert.equal(p.box.value, "x");
  assert.equal(p.note().children[0].textContent, "Мікрофон не знайдено.");
});

test("a box the page changes itself stays as the page left it, and Enter in the box cancels", async () => {
  const p = page();
  p.box.value = "old";
  await p.press();
  p.hear({ id: "1", ev: "partial", text: "new" });
  p.box.value = ""; // the page's own Clear button
  p.hear({ id: "1", ev: "final", text: "new words" });
  assert.equal(p.box.value, "");
  assert.equal(p.told.at(-1)[0].cmd, "cancel");
  await p.press();
  p.box.fire("keydown", { key: "Enter" });
  assert.equal(p.told.at(-1)[0].cmd, "cancel");
  assert.equal(p.button.attrs["aria-pressed"], "false");
});

test("a box a framework holds: wired by hand, once, written through its own setter, with an event for each word", async () => {
  const p = page();
  const seen = [];
  let held = "";
  class Held extends El {
    get value() { return held; }
    set value(v) { held = v; }
  }
  const box = new Held("input");
  Object.defineProperty(box, "value", { get: () => held, set: () => assert.fail("set past the element's own setter"), configurable: true });
  const button = new El("button");
  button.dataset.voiceLive = "";
  button.closest = () => null;
  box.addEventListener("input", () => seen.push(held));
  const stop = p.win.voiceMic(button, box);
  assert.equal(typeof stop, "function");
  assert.equal(p.win.voiceMic(button, box), undefined);
  button.fire("click");
  p.frames[0].onload();
  p.hear({ ev: "ready" });
  await settle();
  const { id } = p.told.at(-1)[0];
  p.hear({ id, ev: "partial", text: "near" });
  p.hear({ id, ev: "final", text: "near me" });
  assert.deepEqual(seen, ["near", "near me"]);
});
