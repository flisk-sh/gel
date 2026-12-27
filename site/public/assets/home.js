// The moving parts of the home page. Everything here is extra: without it the page shows the same text, guards and code.
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const seen = (el, at) => { const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { o.disconnect(); el.classList.add("seen"); } }, { threshold: at }); o.observe(el); };
// Only with this class does the CSS hide what is still to appear, so a page where this file never arrives shows it all.
document.documentElement.classList.add("js");
seen($(".duo"), 0.3); seen($("#chart"), 0.25);

// A link such as /#secret-scan opens the group that guard is in.
const openGuard = () => {
  const el = location.hash.length > 1 && document.getElementById(location.hash.slice(1)), group = el && el.closest(".dir details");
  if (group && !group.open) { group.open = true; el.scrollIntoView(); }
};
addEventListener("hashchange", openGuard); openGuard();

// ---- install: the blocks become tabs, with one Copy button
{
  const box = $("#codes"), panels = $$("pre", box), bar = document.createElement("div"), copy = document.createElement("button");
  let now = 0;
  bar.className = "tabs"; bar.setAttribute("role", "tablist"); bar.setAttribute("aria-label", "Ways to install");
  const tabs = $$("h3", box).map((h, i) => {
    const t = document.createElement("button");
    t.type = "button"; t.id = `tab-${i}`; t.textContent = h.textContent; t.setAttribute("role", "tab"); t.setAttribute("aria-controls", `code-${i}`);
    panels[i].id = `code-${i}`; panels[i].setAttribute("role", "tabpanel"); panels[i].setAttribute("aria-labelledby", t.id);
    bar.append(t); return t;
  });
  const pick = (n) => { now = n; tabs.forEach((t, i) => { t.setAttribute("aria-selected", String(i === n)); t.tabIndex = i === n ? 0 : -1; panels[i].hidden = i !== n; }); };
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => pick(i));
    t.addEventListener("keydown", (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); pick((i + d + tabs.length) % tabs.length); tabs[now].focus(); } });
  });
  copy.type = "button"; copy.className = "copybtn"; copy.textContent = "Copy"; copy.setAttribute("aria-live", "polite");
  copy.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(panels[now].textContent); copy.textContent = "Copied"; } catch { copy.textContent = "Select it"; }
    setTimeout(() => { copy.textContent = "Copy"; }, 1400);
  });
  box.prepend(bar); box.append(copy); pick(0);
}

// ---- first screen: one pull request after another, each caught by another guard
{
  const stage = $("#stage"), svg = $(".wires", stage), tileBox = $("#tile"), canvas = $("canvas", tileBox), agent = $("#agent"), need = $("#need"), say = $("#say");
  const lines = JSON.parse($("#lines").textContent), rows = $$(".kind", stage), leds = rows.map((r) => $(".led", r));
  const add = (c) => { const p = document.createElementNS("http://www.w3.org/2000/svg", "path"); if (c) { p.setAttribute("class", "on"); p.style.setProperty("--c", c); } svg.append(p); return p; };
  const line = add(), wires = lines.map(() => add());
  let shield = null, run = 0, shown = true;

  const draw = () => {
    const o = svg.getBoundingClientRect(), at = (e) => { const r = e.getBoundingClientRect(); return { l: r.left - o.left, r: r.right - o.left, b: r.bottom - o.top, x: r.left - o.left + r.width / 2, y: r.top - o.top + r.height / 2 }; };
    const a = at(agent), c = at(tileBox), w = c.r - c.l;
    line.setAttribute("d", `M${a.r} ${a.y}L${c.l + w * 0.2} ${a.y}`);
    leds.forEach((led, i) => {
      const e = at(led);
      if (e.l > c.r - w * 0.25) { const x = c.r - w * 0.14, m = (e.l - x) * 0.55; wires[i].setAttribute("d", `M${x} ${c.y}C${x + m} ${c.y} ${e.l - m - 8} ${e.y} ${e.l - 8} ${e.y}`); }
      else { const x = e.l - 17, y = c.b - w * 0.06; wires[i].setAttribute("d", `M${c.x} ${y}C${c.x} ${y + 40} ${x} ${y + 4} ${x} ${y + 58}L${x} ${e.y - 11}Q${x} ${e.y} ${x + 11} ${e.y}`); }
    });
  };
  // a short bright dash that runs along a wire
  const send = (path, color, live, ms) => new Promise((done) => {
    const n = path.getTotalLength(), d = add(color), L = 34, t0 = performance.now();
    d.classList.add("dash"); d.setAttribute("d", path.getAttribute("d")); d.style.strokeDasharray = `0 ${n}`;
    const step = (now) => {
      const k = Math.min(1, Math.max(0, now - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2;
      if (k === 1 || !live()) { d.remove(); done(); return; }
      d.style.strokeDasharray = `${L} ${n + L}`; d.style.strokeDashoffset = L - e * (n + L); requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  const light = (i) => { rows.forEach((r, n) => r.classList.toggle("on", n === i)); wires.forEach((w, n) => { w.setAttribute("class", n === i ? "on" : ""); w.style.setProperty("--c", lines[n].color); }); if (i >= 0) svg.append(wires[i]); };
  const tell = (i) => { const b = document.createElement("b"); b.textContent = lines[i].guard; say.style.setProperty("--c", lines[i].color); say.replaceChildren(b, ` ${lines[i].line}`); };
  new IntersectionObserver(([e]) => { shown = e.isIntersecting; }).observe(stage);
  const away = () => document.hidden || !shown;
  const go = async (from, stay) => {
    const id = ++run, live = () => run === id;
    if (REDUCED.matches) { light(from); tell(from); return; }
    for (let i = from; live(); i = (i + 1) % lines.length) {
      while (away() && live()) await wait(400);
      if (!live()) return;
      const c = lines[i].color; light(-1);
      agent.classList.add("hit"); await wait(110); agent.classList.remove("hit"); need.classList.add("hit");
      await send(line, c, live, 520); need.classList.remove("hit"); if (!live()) return;
      shield?.kick(c); await wait(170); await send(wires[i], c, live, 620); if (!live()) return;
      light(i); tell(i); await wait(i === from && stay ? 6000 : 3200);
    }
  };
  rows.forEach((r, i) => r.addEventListener("click", () => void go(i, true)));
  canvas.addEventListener("click", () => void go((rows.findIndex((r) => r.classList.contains("on")) + 1) % lines.length));
  new ResizeObserver(draw).observe(stage); void document.fonts?.ready.then(draw); draw(); void go(0);

  // The 3D mark is 600 KB of script, so it comes after the page and never on a data saver. Until then the flat mark stands there.
  const load = (src) => new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });
  const model = async () => {
    if (navigator.connection?.saveData) return;
    try { await load("/assets/three-r128.min.js"); await load("/assets/shield.js"); shield = window.gelShield(canvas, REDUCED); if (shield) tileBox.classList.add("live"); } catch { /* the flat mark stays */ }
  };
  if (document.readyState === "complete") void model(); else addEventListener("load", () => void model(), { once: true });
}
