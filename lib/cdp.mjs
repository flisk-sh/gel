// Headless Chrome driven over --remote-debugging-pipe (no dependencies), with a private profile that is deleted after.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findChrome } from "./input-viewport.mjs";

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// use({ send, events }) drives the browser; send(method, params, sessionId) is one DevTools protocol call, events holds
// everything Chrome sent unasked, and on(listener) hears each of those as it comes. JSON messages ended by a NUL byte go to Chrome on fd 3 and come back on fd 4.
export async function withChrome(use, { limitMs = 60_000, args = [] } = {}) {
  const chrome = findChrome();
  if (!chrome) throw new Error("no Chrome found: install Google Chrome or set CHROME=/path/to/chrome");
  const dir = mkdtempSync(join(tmpdir(), "gel-cdp-"));
  const proc = spawn(chrome, ["--headless=new", "--disable-gpu", "--no-sandbox", "--no-first-run", "--remote-debugging-pipe", ...args, `--user-data-dir=${join(dir, "profile")}`, "about:blank"], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"], detached: true });
  // its own process group: the helpers go with it, or they keep writing into the profile while it is deleted
  const stop = () => { try { process.kill(-proc.pid, "SIGKILL"); } catch { proc.kill("SIGKILL"); } };
  const exited = new Promise((ok) => { proc.once("exit", ok); proc.once("error", ok); });
  let id = 0, buf = "";
  const waiting = new Map(), events = [], listeners = [];
  proc.stdio[4].on("data", (d) => {
    buf += d.toString("utf8");
    let i;
    while ((i = buf.indexOf("\0")) >= 0) {
      const msg = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1);
      if (msg.id && waiting.has(msg.id)) { const [ok, bad] = waiting.get(msg.id); waiting.delete(msg.id); msg.error ? bad(new Error(msg.error.message)) : ok(msg.result); }
      else { events.push(msg); for (const hear of listeners) hear(msg); }
    }
  });
  // A Chrome that is gone (killed at limitMs, crashed, not startable) answers nothing: fail every call, or the caller hangs.
  let gone = null;
  const fail = () => { gone ??= new Error(`Chrome stopped before it answered (it is killed after ${limitMs} ms)`); for (const [, bad] of waiting.values()) bad(gone); waiting.clear(); };
  proc.once("exit", fail);
  proc.once("error", fail);
  proc.stdio[3].on("error", () => {}); // a write to a dead Chrome: the exit above reports it
  const send = (method, params = {}, sessionId) => new Promise((ok, bad) => { if (gone) return bad(gone); const n = ++id; waiting.set(n, [ok, bad]); proc.stdio[3].write(JSON.stringify({ id: n, method, params, ...(sessionId ? { sessionId } : {}) }) + "\0"); });
  const killer = setTimeout(stop, limitMs);
  try {
    const value = await use({ send, events, on: (hear) => listeners.push(hear) });
    await send("Browser.close").catch(() => {});
    return value;
  } finally {
    clearTimeout(killer);
    stop();
    await exited;
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

// `prepare(sessionId)` runs before the page opens.
// A tab at a viewport size, with the page loaded and given `settleMs` for the scripts that draw it after load.
export async function openTab({ send, events }, url, { width, height, mobile = true, scale = 2, settleMs = 1500, loadMs = 15_000, block = [], enable = [], prepare }) {
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile }, sessionId);
  await send("Page.enable", {}, sessionId);
  for (const domain of enable) await send(`${domain}.enable`, {}, sessionId); // before the page opens, so nothing it reports is missed
  if (block.length) { await send("Network.enable", {}, sessionId); await send("Network.setBlockedURLs", { urls: block }, sessionId); }
  await prepare?.(sessionId);
  const nav = await send("Page.navigate", { url }, sessionId);
  if (nav.errorText) throw new Error(`Chrome could not open ${url}: ${nav.errorText}`);
  const until = Date.now() + loadMs;
  while (Date.now() < until && !events.some((e) => e.sessionId === sessionId && e.method === "Page.loadEventFired")) await sleep(100);
  await sleep(settleMs);
  const evaluate = async (fn, arg) => {
    const { result, exceptionDetails } = await send("Runtime.evaluate", { expression: `(${fn})(${JSON.stringify(arg) ?? ""})`, returnByValue: true, awaitPromise: true }, sessionId);
    if (exceptionDetails) throw new Error(`measuring ${url} failed: ${exceptionDetails.text}`);
    return result.value;
  };
  return { sessionId, evaluate, send: (method, params) => send(method, params, sessionId), close: () => send("Target.closeTarget", { targetId }) };
}
