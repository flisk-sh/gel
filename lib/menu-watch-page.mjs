// Runs inside the page the Menu watch opened (scripts/menu-watch.mjs): reads the side menu as a person sees it. Each function is sent to
// the page as text, so it uses nothing from outside itself.

/** The menu of the kit, or of the script (flisk.si/assets/side.js), in the shape it was brought to, as { menu, rows, path, page } for judge() in lib/menu-watch.mjs. */
export function readMenu({ shape }) {
  const script = document.querySelector("flisk-side")?.shadowRoot;
  const seen = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 2 && r.height > 2 && s.visibility !== "hidden" && s.opacity !== "0"; };
  const drawer = [...document.querySelectorAll("dialog[open],[role=dialog]")].find((d) => d.querySelectorAll("a").length > 4);
  let nav = script ? script.querySelector("nav") : shape === "phone" ? drawer : document.querySelector(".astryx-side-nav");
  // a drawer is as wide as the screen, with the dimmed page in it: the menu is the smallest part that still holds every link
  const links = nav?.querySelectorAll("a[href]").length;
  for (let inner = nav; drawer && nav === drawer && inner;) {
    inner = [...inner.children].find((c) => c.querySelectorAll("a[href]").length === links);
    if (!inner) break;
    if (inner.getBoundingClientRect().width < nav.getBoundingClientRect().width - 20) nav = inner;
  }
  const path = location.pathname + location.search;
  if (!nav || !seen(nav)) return { menu: null, rows: [], path };
  const box = nav.getBoundingClientRect(), round = Math.round;
  const textAt = (e) => {
    const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (!n.textContent.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      const r = range.getBoundingClientRect();
      if (r.width > 1 && !n.parentElement.closest("[aria-hidden=true]")) return round(r.x - box.x);
    }
  };
  const isCut = (e) => [...e.querySelectorAll("*"), e].some((x) => {
    if (x.children.length || !x.textContent.trim() || !seen(x) || x.scrollWidth <= x.clientWidth + 1) return false;
    const s = getComputedStyle(x);
    return s.overflowX !== "visible" && s.display !== "inline" && s.textOverflow !== "ellipsis";
  });
  const level = (e) => { let n = 1; for (let p = e.parentElement; p && p !== nav; p = p.parentElement) if (p.matches("li ul, li ol, li [role=group]")) n++; return n; };
  const rows = [...nav.querySelectorAll("a[href],button,[role=combobox]")].filter(seen).map((e) => {
    // the button of a select is smaller than the box a person presses, and the whole box opens it
    const r = (e.closest(".astryx-selector") ?? e).getBoundingClientRect(), img = e.querySelector("img"), front = img ?? e.querySelector("svg");
    const text = (e.innerText || "").replace(/\s+/g, " ").trim(), label = e.getAttribute("aria-label") ?? e.getAttribute("title") ?? "";
    const url = e.href ? new URL(e.href, location.href) : null;
    return {
      text, name: label || text || img?.alt || "", href: e.getAttribute("href") ?? undefined, path: url?.origin === location.origin ? url.pathname + url.search : undefined,
      x: round(r.x - box.x), w: round(r.width), h: round(r.height), textX: textAt(e), current: ["page", "true"].includes(e.getAttribute("aria-current")),
      picture: img ? (img.complete && !img.naturalWidth ? "broken" : "ok") : e.querySelector("svg") ? "drawing" : "none",
      isButton: e.tagName === "BUTTON", pictureX: front ? round(front.getBoundingClientRect().x - r.x) : undefined, level: level(e), cut: isCut(e), out: r.right > box.right + 1 || r.left < box.left - 1,
    };
  });
  // the script menu takes room from a page that was made without it, so the page is looked at too
  const covered = !script || innerWidth <= 900 ? [] : [...document.body.querySelectorAll("a[href],button,input,select,textarea")].filter((e) => {
    const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
    return seen(e) && !e.closest("flisk-bar") && x > 0 && y > 0 && x < innerWidth && y < innerHeight && document.elementFromPoint(x, y)?.tagName === "FLISK-SIDE";
  }).map((e) => (e.innerText || e.getAttribute("aria-label") || e.name || e.tagName).trim());
  return { menu: { w: round(box.width), h: round(box.height) }, rows, path, page: script ? { covered, width: document.documentElement.scrollWidth, screen: document.documentElement.clientWidth } : undefined };
}

/** Presses the button that opens, folds or unfolds the menu. Returns false when there is none. */
export function press(want) {
  const names = { open: /^(open navigation|open menu|open flisk menu)$/i, fold: /^(collapse sidebar|fold menu)$/i, unfold: /^(expand sidebar|open menu)$/i }[want];
  const all = [...document.querySelectorAll("button"), ...(document.querySelector("flisk-side")?.shadowRoot?.querySelectorAll("button") ?? [])];
  const button = all.find((b) => b.getBoundingClientRect().width > 0 && names.test(b.getAttribute("aria-label") ?? b.innerText));
  button?.click();
  return Boolean(button);
}

/** The width of the page once the script menu is taken away again. */
export function widthWithout() {
  window.fliskMenu = null;
  dispatchEvent(new Event("flisk:menu"));
  return document.documentElement.scrollWidth;
}
