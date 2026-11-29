import { spawnSync } from "node:child_process";
import { writeFileSync, rmSync, mkdtempSync, cpSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const srv = Bun.serve({ port: 0, fetch: async (r) => { const p = new URL(r.url).pathname; const f = Bun.file("dist" + (p === "/" ? "/index.html" : p)); return (await f.exists()) ? new Response(f) : new Response("nf", { status: 404 }); } });
async function dump(flag, q) {
  const proc = Bun.spawn([CHROME, "--headless=new", "--disable-gpu", "--no-sandbox", flag, "--dump-dom", `http://localhost:${srv.port}/${q}`], { stdout: "pipe", stderr: "ignore" });
  const dom = await new Response(proc.stdout).text();
  await proc.exited;
  return dom;
}
// render time: real clock, median of 3 (the first run is a cold Chrome start)
const times = [];
for (let i = 0; i < 3; i++) times.push(Number((await dump("--timeout=6000", "")).match(/data-render-ms="(\d+)"/)?.[1] ?? Number.NaN));
times.sort((a, b) => a - b);
const ms = times[1];
// shortcuts + cards: virtual time so the page's timers all fire before the DOM is read
const dom = await dump("--virtual-time-budget=3000", "?selftest");
srv.stop();
const cards = (dom.match(/data-card="/g) ?? []).length;
const shortcuts = dom.match(/data-shortcuts="(\w+)"/)?.[1] ?? "missing";
// GEL scans git-tracked files only inside a checkout, so scan a plain copy of the board (no node_modules, dist, .git)
const tmp = mkdtempSync(join(tmpdir(), "board-gel-"));
cpSync(".", tmp, { recursive: true, filter: (f) => !/(^|\/)(node_modules|dist|\.git)(\/|$)/.test(f) });
const runGel = () => spawnSync(process.execPath, [new URL("../bin/gel.mjs", import.meta.url).pathname, "run", "--root", tmp], { encoding: "utf8" });
const gel = runGel();
// the GEL check must be able to fail: plant a realistic key, expect a non-zero exit
const KEY = ["AKIA", "Q7X2M9P4R6T8V3N5"].join(""); // joined at runtime so this file holds no key literal
writeFileSync(join(tmp, "src/leak.js"), `const k = "${KEY}";\n`);
const gelCanFail = runGel().status !== 0;
rmSync(tmp, { recursive: true, force: true });
const res = { renderMsMedian: ms, runs: times, renderUnder100: ms < 100, cards, cardsOk: cards === 8, shortcuts, gelExit: gel.status, gelCanFail };
console.log(JSON.stringify(res));
process.exit(res.renderUnder100 && res.cardsOk && shortcuts === "ok" && gel.status === 0 && gelCanFail ? 0 : 1);
