// The GEL mark in 3D: a green shield and a disc of frosted glass with a check mark. kick(colour) lights the disc and pushes it forward.
window.gelShield = (canvas, reduced) => {
  const T = window.THREE;
  let renderer;
  try { renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true }); } catch { return null; }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputEncoding = T.sRGBEncoding;
  const world = new T.Scene(), cam = new T.PerspectiveCamera(26, 1, 0.1, 60), root = new T.Group();
  cam.position.set(0, 0, 10.4); world.add(root);

  // soft studio light, baked once into the reflections
  const studio = new T.Scene(); studio.background = new T.Color(0xa9c4b8);
  const panel = (w, h, x, y, z, v) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(v, v, v), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); studio.add(m); };
  panel(9, 7, -2, 9, 3, 3); panel(4, 9, -9, 1, 5, 2.4); panel(3, 8, 9, 1, 2, 1.3); panel(10, 3, 0, -8, 0, 0.6);
  world.environment = new T.PMREMGenerator(renderer).fromScene(studio, 0.05).texture;
  const sun = new T.DirectionalLight(0xffffff, 0.5); sun.position.set(-4, 6, 7); world.add(sun);

  const col = (hex) => new T.Color(hex).convertSRGBToLinear();
  const mat = (o) => new T.MeshPhysicalMaterial({ roughness: 0.24, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.18, envMapIntensity: 0.68, ...o });
  const solid = (shape, depth, b) => { const g = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 6, curveSegments: 40 }); g.translate(0, 0, -depth / 2); return g; };

  // the outline of site/public/icon.svg, 128 units wide with y down
  const P = (x, y) => [(x - 64) / 27, (62 - y) / 27], s = new T.Shape(), go = (f, ...a) => s[f](...a.flatMap(([x, y]) => P(x, y)));
  go("moveTo", [62, 18]); go("lineTo", [96, 30]); go("bezierCurveTo", [99, 31], [100, 33], [100, 36]); go("lineTo", [100, 60]);
  go("bezierCurveTo", [100, 84], [84, 98], [62, 107]); go("bezierCurveTo", [40, 98], [24, 84], [24, 60]); go("lineTo", [24, 36]); go("bezierCurveTo", [24, 33], [25, 31], [28, 30]); go("lineTo", [62, 18]);
  const body = solid(s, 0.62, 0.11), p = body.attributes.position, c = [], A = col("#8eea4d"), B = col("#0fb58a");
  for (let i = 0; i < p.count; i++) { const k = A.clone().lerp(B, Math.min(1, Math.max(0, (p.getX(i) - p.getY(i) + 2.6) / 5.2))); c.push(k.r, k.g, k.b); }
  body.setAttribute("color", new T.Float32BufferAttribute(c, 3));
  root.add(new T.Mesh(body, mat({ color: 0xffffff, vertexColors: true })));

  const disc = new T.Group(), ring = new T.Shape(Array.from({ length: 96 }, (_, i) => new T.Vector2(Math.cos((i / 48) * Math.PI) * 0.98, Math.sin((i / 48) * Math.PI) * 0.98))); // points, not an arc: an arc that ends where it began leaves a crack
  const glass = new T.Mesh(solid(ring, 0.2, 0.09), mat({ color: col("#c4f3dc"), transparent: true, opacity: 0.86, roughness: 0.3 })); glass.renderOrder = 9; disc.add(glass);
  // the check mark: two round bars that meet
  const ink = mat({ color: col("#0b8f6c") }), stroke = (x1, y1, x2, y2) => {
    const L = Math.hypot(x2 - x1, y2 - y1), r = 0.12, q = new T.Shape(); q.absarc(L / 2, 0, r, -Math.PI / 2, Math.PI / 2); q.absarc(-L / 2, 0, r, Math.PI / 2, Math.PI * 1.5);
    const m = new T.Mesh(solid(q, 0.05, 0.02), ink); m.position.set((x1 + x2) / 2, (y1 + y2) / 2, 0.25); m.rotation.z = Math.atan2(y2 - y1, x2 - x1); m.renderOrder = 11; disc.add(m);
  };
  stroke(-0.43, 0, -0.1, -0.33); stroke(-0.1, -0.33, 0.46, 0.34);
  disc.position.set(0.62, -0.68, 0.9); root.add(disc);

  // floor shadow
  const cv = document.createElement("canvas"); cv.width = cv.height = 128;
  const x = cv.getContext("2d"), gr = x.createRadialGradient(64, 64, 4, 64, 64, 62); gr.addColorStop(0, "rgba(10,60,40,.34)"); gr.addColorStop(1, "rgba(10,60,40,0)"); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  const shade = new T.Mesh(new T.PlaneGeometry(3.4, 0.6), new T.MeshBasicMaterial({ map: new T.CanvasTexture(cv), transparent: true, depthWrite: false })); shade.position.set(0.1, -2.08, -0.6); world.add(shade);

  let kick = 0, tx = 0, ty = 0, cx = 0, cy = 0, raf = 0, seen = true, last = 0;
  const t0 = performance.now(), rest = glass.material.color.clone(), hue = rest.clone();
  const draw = (now) => {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    const d = renderer.getPixelRatio(); if (canvas.width !== Math.floor(w * d) || canvas.height !== Math.floor(h * d)) { renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    const still = reduced.matches, t = still ? 0 : (now - t0) / 1000, step = Math.min(3, (now - last) / 16.7); last = now;
    kick = still ? 0 : Math.max(0, kick - 0.012 * step);
    cx += (tx - cx) * 0.06; cy += (ty - cy) * 0.06;
    const on = Math.sin(kick * Math.PI);
    root.rotation.set(0.1 + cy * 0.18 + Math.sin(t * 0.7) * 0.03, -0.42 + cx * 0.32 + Math.sin(t * 0.5) * 0.08, 0);
    root.position.y = 0.08 + Math.sin(t * 0.9) * 0.05;
    disc.position.z = 0.9 + on * 0.55; disc.scale.setScalar(1 + on * 0.06); glass.material.color.copy(rest).lerp(hue, on * 0.35);
    renderer.render(world, cam);
  };
  const loop = (now) => { raf = 0; if (!seen) return; draw(now); if (!reduced.matches) raf = requestAnimationFrame(loop); };
  const wake = () => { if (!raf && seen) raf = requestAnimationFrame(loop); };
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; wake(); }).observe(canvas); new ResizeObserver(wake).observe(canvas); reduced.addEventListener("change", wake);
  addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") { tx = (e.clientX / innerWidth) * 2 - 1; ty = (e.clientY / innerHeight) * 2 - 1; } }, { passive: true });
  return { kick: (hex) => { hue.copy(col(hex)); kick = 1; wake(); } };
};
