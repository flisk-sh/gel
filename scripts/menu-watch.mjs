#!/usr/bin/env node
// Builds the sites with a side menu and opens each menu in headless Chrome, in every state and shape of lib/menu-watch.mjs (ADR 0097).
//   node scripts/menu-watch.mjs look --work <folder with the clones> --only <site> --out <folder> [--assets <clone of flisk.si>] [--bar <bar.js>] [--kit <kit>] [--new-only] [--fail]
//   node scripts/menu-watch.mjs join <folder with the results> [--previous <the last result>]
// look builds one site, answers its calls with made-up data and lets nothing out: a request that this file does not answer fails. It runs
// the site's own code, so its job has no token. It writes <out>/<site>.json and a picture of each run. join reads the results of all
// sites, checks them and prints { at, checked, repos }. --kit <kit/ of the template> builds the site with that kit in place of its own copy,
// --new-only leaves out the faults the site has with its own copy, and --fail makes a fault the exit code (a pull request in the template).
import { execFileSync } from "node:child_process";
import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { openTab, sleep, withChrome } from "../lib/cdp.mjs";
import { answer, byRepo, keepUnseen, readResult, runsOf, SHAPES, siteFaults, SITES, STATES } from "../lib/menu-watch.mjs";
import { press, readMenu, widthWithout } from "../lib/menu-watch-page.mjs";

const TYPES = { ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".html": "text/html; charset=utf-8", ".json": "application/json", ".woff2": "font/woff2", ".png": "image/png", ".webp": "image/webp" };

/** The file of `dir` at an address, or null. Never one outside it. */
export function fileAt(dir, pathname) {
  const file = resolve(dir, `.${decodeURIComponent(pathname)}`);
  return (file === dir || file.startsWith(dir + sep)) && existsSync(file) && statSync(file).isFile() ? file : null;
}

/** Builds a site from its clone and says what to serve: { dir, page }. page: the text every address gets that is not a file. */
function build(site, clone, out, kit) {
  const cwd = join(clone, site.dir ?? ""), env = { PATH: process.env.PATH, HOME: process.env.HOME, CI: "1" };
  const run = (cmd, args, where = cwd) => execFileSync(cmd, args, { cwd: where, env, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], timeout: 300_000, maxBuffer: 1 << 26 });
  if (site.page) return { dir: resolve(clone, site.page, ".."), page: readFileSync(join(clone, site.page), "utf8") };
  run("bun", ["install", "--ignore-scripts"], existsSync(join(cwd, "bun.lock")) ? cwd : clone);
  if (!existsSync(join(cwd, "node_modules"))) run("bun", ["install", "--ignore-scripts"]);
  if (site.render) {
    if (site.before) run("bun", site.before);
    const [file, name, given] = site.render;
    const code = `const m = await import(${JSON.stringify(pathToFileURL(resolve(clone, file)).href)}); process.stdout.write(await m[${JSON.stringify(name)}](${JSON.stringify(given)}));`;
    return { dir: resolve(clone, "public"), page: run("bun", ["-e", code]) };
  }
  // not kit/server: a site's copy of the sign-in file can be newer than the template's
  if (kit) for (const f of readdirSync(kit).filter((n) => n !== "server")) cpSync(join(kit, f), join(cwd, "kit", f), { recursive: true });
  const dist = resolve(out, `${site.repo}-dist`);
  run("bun", ["x", "vite", "build", "--outDir", dist, "--emptyOutDir", "--logLevel", "warn"]);
  return { dir: dist, page: readFileSync(join(dist, "index.html"), "utf8") };
}

/** What one request gets: { status, type, body } or null, which makes it fail. */
export function respond(url, { site, built, state, assets, bar }) {
  const u = new URL(url);
  const file = (f) => (f ? { status: 200, type: TYPES[extname(f)] ?? "application/octet-stream", body: readFileSync(f) } : null);
  if (u.host === "flisk.si") return u.pathname === "/assets/bar.js" ? (bar && !site.kit ? { status: 200, type: TYPES[".js"], body: bar } : null) : assets ? file(fileAt(assets, u.pathname)) : null;
  if (u.host !== site.host) return null;
  if (u.pathname.startsWith("/api/")) { const a = answer(u.pathname, state, site); return { status: a.status, type: TYPES[".json"], body: JSON.stringify(a.json) }; }
  const path = site.base && u.pathname.startsWith(`${site.base}/`) ? u.pathname.slice(site.base.length) : u.pathname;
  return file(fileAt(built.dir, path)) ?? { status: 200, type: TYPES[".html"], body: built.page };
}

async function look(site, { built, assets, bar, out }) {
  const origin = `https://${site.host}`; // its own name, because the menu reads it to say which site this is; nothing is asked of the real one
  const runs = [];
  await withChrome(async (browser) => {
    const states = new Map(), missing = new Map();
    browser.on(({ method, params, sessionId }) => {
      if (method !== "Fetch.requestPaused") return;
      let r = null;
      try { r = respond(params.request.url, { site, built, assets, bar, state: states.get(sessionId) }); } catch (e) { console.error(`${params.request.url}: ${e.message}`); }
      // the kit draws letters in place of a picture that is not there, so the page alone does not show it
      const u = params.request.url;
      if (!r && assets && params.resourceType === "Image" && u.startsWith("https://flisk.si/")) missing.get(sessionId)?.add(new URL(u).pathname);
      const done = r
        ? browser.send("Fetch.fulfillRequest", { requestId: params.requestId, responseCode: r.status, responseHeaders: [{ name: "content-type", value: r.type }, { name: "access-control-allow-origin", value: "*" }], body: Buffer.from(r.body).toString("base64") }, sessionId)
        : browser.send("Fetch.failRequest", { requestId: params.requestId, errorReason: "BlockedByClient" }, sessionId);
      done.catch(() => {}); // the tab closed before the answer
    });
    for (const run of runsOf(site)) {
      const state = STATES[run.state], { width, height } = SHAPES[run.shape];
      const url = `${origin}${state.open && site.project ? site.project.replace("ID", state.open) : site.start ?? "/"}`;
      const tab = await openTab(browser, url, {
        width, height, mobile: false, scale: 1, settleMs: 1200,
        prepare: async (sessionId) => {
          states.set(sessionId, state);
          missing.set(sessionId, new Set());
          await browser.send("Fetch.enable", { patterns: [{ urlPattern: "*" }] }, sessionId);
          await browser.send("Network.enable", {}, sessionId);
          await browser.send("Network.clearBrowserCookies", {}, sessionId);
          await browser.send("Storage.clearDataForOrigin", { origin, storageTypes: "local_storage,session_storage,indexeddb" }, sessionId).catch(() => {});
          if (site.cookie && state.signedIn) { const [name, value] = site.cookie.split("="); await browser.send("Network.setCookie", { name, value, url: `${origin}/`, path: "/", secure: true }, sessionId); }
        },
      });
      // the script menu of a cabinet starts folded, the kit's starts open
      const want = run.noMenu ? null : { wide: site.kit ? null : "unfold", folded: site.kit ? "fold" : null, phone: "open" }[run.shape];
      let isPressed = !want;
      for (let i = 0; i < 10 && !isPressed; i++) if (!(isPressed = await tab.evaluate(press, want))) await sleep(300); // a slow page draws its menu late
      if (want) await sleep(600);
      const shot = { ...(await tab.evaluate(readMenu, run)), missing: [...missing.get(tab.sessionId)] };
      const { data } = await tab.send("Page.captureScreenshot", { format: "jpeg", quality: 60 });
      writeFileSync(join(out, `${site.repo}-${run.state}-${run.shape}.jpg`.replace(/ /g, "-")), Buffer.from(data, "base64"));
      if (run.shape === "phone" && shot.menu) {
        for (const type of ["keyDown", "keyUp"]) await tab.send("Input.dispatchKeyEvent", { type, key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
        await sleep(1000); // the drawer slides out first
        shot.escapeCloses = !(await tab.evaluate(readMenu, run)).menu;
      }
      if (shot.page) shot.page.wider = shot.page.width > shot.page.screen + 1 && shot.page.width > (await tab.evaluate(widthWithout)) + 1;
      if (!isPressed && shot.menu) console.error(`${site.repo} ${run.state} ${run.shape}: no button to ${want} the menu`);
      runs.push({ ...run, shot });
      await tab.close();
    }
  }, { limitMs: 240_000, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--proxy-server=direct://"] }); // no name leads anywhere: a page reaches only what respond() gives it
  return runs;
}

async function main() {
  const [what, ...argv] = process.argv.slice(2);
  const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : undefined; };
  if (what === "join") {
    const dir = argv[0], results = [];
    let before = {};
    try { before = JSON.parse(readFileSync(opt("previous") ?? "/dev/null", "utf8")).repos ?? {}; } catch { /* the first run */ }
    for (const f of readdirSync(dir).filter((n) => n.endsWith(".json"))) results.push(readResult(readFileSync(join(dir, f), "utf8")));
    for (const r of results) console.error(`${r.repo.padEnd(16)} ${r.checked} menus, ${r.faults.length} faults`);
    console.log(JSON.stringify({ at: new Date().toISOString(), checked: results.reduce((n, r) => n + r.checked, 0), repos: keepUnseen(byRepo(results), before, results) }, null, 2));
    if (results.length < SITES.length) console.error(`${SITES.length - results.length} sites have no result: ${SITES.filter((s) => !results.some((r) => r.repo === s.repo)).map((s) => s.repo).join(", ")}`);
    if (!results.length) process.exitCode = 1;
    return;
  }
  const site = SITES.find((s) => s.repo === opt("only"));
  if (what !== "look" || !site) { console.error(`usage: menu-watch.mjs look --work <folder> --only <${SITES.map((s) => s.repo).join("|")}> --out <folder> [--assets <clone of flisk.si>] [--bar <bar.js>], or join <folder> [--previous <menu-watch.json>]`); process.exit(2); }
  const out = resolve(opt("out") ?? "menu-watch");
  mkdirSync(out, { recursive: true });
  const bar = opt("bar") ? readFileSync(opt("bar"), "utf8") : null;
  // the script menu comes through the header; until the header has it, no cabinet can show it
  if (!site.kit && !bar?.includes("/assets/side.js")) {
    console.error(`${site.repo}: not looked at, the shared header does not load the side menu yet`);
    writeFileSync(join(out, `${site.repo}.json`), JSON.stringify({ repo: site.repo, checked: 0, faults: [] }));
    return;
  }
  const open = async (kit) => look(site, { built: build(site, resolve(opt("work") ?? "work", site.repo), out, kit), bar, assets: opt("assets") && resolve(opt("assets")), out });
  // a new kit is judged against the copy the site has now: a fault that was there already is not this change's
  const before = argv.includes("--new-only") ? await open() : null;
  const runs = await open(opt("kit") && resolve(opt("kit")));
  const faults = siteFaults(runs, site, before);
  writeFileSync(join(out, `${site.repo}.json`), JSON.stringify({ repo: site.repo, checked: runs.length, faults }, null, 2));
  console.log(`${site.repo}: ${runs.length} menus, ${faults.length} faults${faults.map((f) => `\n  ${f.key}: ${f.text}`).join("")}`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `**${site.repo}**: ${runs.length} menus, ${faults.length ? faults.map((f) => `\n- ${f.text}`).join("") : "no fault"}\n\n`);
  if (argv.includes("--fail") && faults.length) process.exitCode = 1;
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();
