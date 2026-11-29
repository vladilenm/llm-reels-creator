/* Look v2 — the dynamic layer (SCENES.json "look": "v2"). Runs after world.js and adds to its timeline.
 *
 * Wraps #cam into a 3D world, keeps the picture moving all the time, gives the camera a small push on the beats,
 * and plays the look actions that assemble.mjs routed here (window.EXPLAINER.fx):
 *   cam.punch {z, shake}     quick push-in + shake on an accented word
 *   cam.whip {from}          fast pan in from left/right/up/down with motion blur
 *   cam.dive                 zoom through into the light (before a world change)
 *   cam.tilt {rx, ry, z, dur}  a smooth camera move
 *   fx.hero {text, size, y, until, shock, flash}   a giant chrome word over the stage
 *   fx.flash                 a white flash
 *   fx.shock {x, y}          a shockwave ring (canvas coords)
 *   fx.glitch {target}       RGB slices and jitter on a window (chat | term)
 *   fx.sweep {target}        a light sweep across a window
 *   fx.count {to, label, dur, y}   a giant counter over the stage
 *   fx.pill {text, x, y}     a pill slammed in front of the world (stage coords)
 * Deterministic: seeded random, finite tweens only.
 */
(function () {
  const X = window.EXPLAINER;
  if (!X || X.look !== "v2") return;
  const tl = window.__timelines[X.id], END = X.end;
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };

  /* ---------- the 3D stage: #stage > #viewport > #drift > (#floor, #pts, #cam) ; #fx flat on top ---------- */
  const stage = $("#stage"), cam = $("#cam");
  const viewport = el("div"); viewport.id = "viewport"; const drift = el("div"); drift.id = "drift";
  stage.insertBefore(viewport, cam); viewport.appendChild(drift);
  const floor = el("div"); floor.id = "floor"; const pts = el("div"); pts.id = "pts";
  drift.appendChild(floor); drift.appendChild(pts); drift.appendChild(cam);
  // actors this plan never opens stay out of the frame (the 3D camera can see past the stage edge)
  const used = (p) => X.beats.some((b) => b.do.startsWith(p));
  if (!used("phone.")) gsap.set("#phone", { display: "none" });
  const fx = el("div"); fx.id = "fx"; fx.innerHTML = '<div id="lk2Flash"></div>'; stage.appendChild(fx);

  /* ---------- never still ---------- */
  for (let i = 0; i < 70; i++) {                         // particles at depth → parallax on every camera move
    const p = el("div", "pt"); p.style.left = (rnd() * 1500 - 210) + "px"; p.style.top = (rnd() * 1500 - 120) + "px";
    gsap.set(p, { z: -900 + rnd() * 1400, scale: 0.4 + rnd() * 1.2, opacity: 0.25 + rnd() * 0.6 }); pts.appendChild(p);
    tl.fromTo(p, { y: 0 }, { y: -120 - rnd() * 200, duration: END, ease: "none" }, 0);
  }
  tl.fromTo(drift, { rotationY: -8, rotationX: 3 }, { rotationY: 8, rotationX: -2, duration: END / 2, ease: "sine.inOut", yoyo: true, repeat: 1 }, 0);
  tl.fromTo("#leak", { x: 0, y: 0 }, { x: 700, y: -300, duration: END, ease: "sine.inOut" }, 0);
  tl.fromTo(floor, { backgroundPositionY: 0 }, { backgroundPositionY: 960, duration: END, ease: "none" }, 0);
  const gr = { s: 1 };
  tl.fromTo(gr, { s: 1 }, { s: 60, duration: END, ease: "steps(" + Math.round(END * 12) + ")", onUpdate: () => $("#turb").setAttribute("seed", Math.round(gr.s * 13) % 997) }, 0);

  /* the brand opening: the whole frame flies in (0.82 → 1 in 0.5 s, «вжух» in the SFX pass) */
  tl.fromTo(["#bg", "#stage", "#caps"], { scale: 0.82 }, { scale: 1, duration: 0.5, ease: "power3.out", transformOrigin: "540px 960px" }, 0);

  /* ---------- helpers ---------- */
  const whipBlur = (t, horizontal = true, dur = 0.4) => {
    tl.fromTo("#mb", { attr: { stdDeviation: "0 0" } }, { attr: { stdDeviation: horizontal ? "45 0" : "0 45" }, duration: dur * 0.45, ease: "power2.in", immediateRender: false }, t);
    tl.to("#mb", { attr: { stdDeviation: "0 0" }, duration: dur * 0.55, ease: "power2.out" }, t + dur * 0.45);
  };
  const shake = (t, amp = 12) => {
    const o = { k: 0 };
    tl.fromTo(o, { k: 0 }, { k: 1, duration: 0.32, ease: "none", onUpdate: () => { const a = amp * (1 - o.k); gsap.set(viewport, { x: Math.sin(o.k * 60) * a, y: Math.cos(o.k * 47) * a * 0.7 }); } }, t);
    tl.set(viewport, { x: 0, y: 0 }, t + 0.33);
  };
  const shockAt = (x, y, t, scale = 3.2) => {
    const s = el("div", "lk2-shock"); s.style.left = x + "px"; s.style.top = y + "px"; fx.appendChild(s);
    tl.fromTo(s, { scale: 0.2, opacity: 1 }, { scale, opacity: 0, duration: 0.7, ease: "expo.out", immediateRender: false }, t);
  };
  const flash = (t, a = 0.85) => tl.fromTo("#lk2Flash", { opacity: 0 }, { opacity: a, duration: 0.05, immediateRender: false }, t - 0.05).to("#lk2Flash", { opacity: 0, duration: 0.35, ease: "power2.out" }, t);
  const win = (target) => $(target === "term" ? "#term" : "#chat");

  /* ---------- look actions ---------- */
  const camBusy = [];                                    // explicit camera moves: the director stays out of their way
  const L = {
    "cam.punch"(b) {
      camBusy.push([b.t - 0.3, b.t + 1.4]);
      tl.to(cam, { z: b.z ?? 240, duration: 0.28, ease: "expo.out" }, b.t - 0.04);
      tl.to(cam, { z: 0, duration: b.back ?? 1.2, ease: "sine.inOut" }, b.t + 0.45);
      if (b.shake !== 0) shake(b.t, b.shake ?? 10);
    },
    "cam.whip"(b) {
      camBusy.push([b.t - 0.2, b.t + 0.8]);
      const d = { left: [-700, 0], right: [700, 0], up: [0, -700], down: [0, 700] }[b.from || "left"];
      tl.fromTo(cam, { x: d[0], y: d[1] }, { x: 0, y: 0, duration: 0.45, ease: "expo.out", immediateRender: false }, b.t - 0.15);
      whipBlur(b.t - 0.15, d[1] === 0);
    },
    "cam.dive"(b) {
      camBusy.push([b.t - 0.7, b.t + 0.9]);
      tl.to(cam, { z: 900, duration: 0.55, ease: "expo.in" }, b.t - 0.55);
      whipBlur(b.t - 0.45, false, 0.6);
      tl.set(cam, { z: -200 }, b.t); tl.to(cam, { z: 0, duration: 0.7, ease: "expo.out" }, b.t);
    },
    "cam.tilt"(b) {
      camBusy.push([b.t, b.t + (b.dur ?? 1.2)]);
      tl.to(cam, { rotationX: b.rx ?? 0, rotationY: b.ry ?? 0, z: b.z ?? 0, duration: b.dur ?? 1.2, ease: "power2.inOut" }, b.t);
    },
    "fx.hero"(b) {
      const h = el("div", "lk2-hero", esc(b.text).replace(/\n/g, "<br>")); h.style.top = (b.y ?? 1060) + "px"; h.style.fontSize = (b.size ?? 160) + "px"; fx.appendChild(h);
      const glow = "drop-shadow(0 0 50px var(--accent-ring))";
      tl.fromTo(h, { opacity: 0, scale: 2.6, filter: "blur(26px) " + glow }, { opacity: 1, scale: 1, filter: "blur(0px) " + glow, duration: 0.45, ease: "expo.out", immediateRender: false }, b.t - 0.08);
      const out = b.until ?? b.t + 1.4;
      tl.to(h, { opacity: 0, scale: 0.82, y: -50, duration: 0.3, ease: "power2.in" }, out - 0.25);
      if (b.flash) flash(b.t);
      if (b.shock !== false) shockAt(540, (b.y ?? 1060) + (b.size ?? 160) * 0.9, b.t + 0.02);
      shake(b.t + 0.15, b.shake ?? 14);
      tl.to(cam, { opacity: 0.35, duration: 0.25 }, b.t - 0.08).to(cam, { opacity: 1, duration: 0.3 }, out - 0.2);
    },
    "fx.flash"(b) { flash(b.t, b.a ?? 0.85); },
    "fx.shock"(b) { shockAt(b.x ?? 540, b.y ?? 1180, b.t, b.scale ?? 3.2); },
    "fx.glitch"(b) {
      const w = win(b.target); let s = w.querySelector(".lk2-slices"); if (!s) { s = el("div", "lk2-slices"); w.appendChild(s); }
      const cols = ["rgba(255,60,90,.55)", "rgba(60,220,255,.55)", "rgba(255,255,255,.35)"];
      for (let i = 0; i < 7; i++) {
        const d = el("div", "lk2-sl"); d.style.top = (rnd() * 92) + "%"; d.style.height = (6 + rnd() * 50) + "px"; d.style.background = cols[i % 3]; s.appendChild(d);
        tl.fromTo(d, { opacity: 0, x: -60 + rnd() * 120 }, { opacity: 1, x: -200 + rnd() * 400, duration: 0.05, ease: "none", immediateRender: false }, b.t + i * 0.012);
        tl.set(d, { opacity: 0 }, b.t + 0.16 + i * 0.01);
      }
      tl.fromTo(w, { x: 0 }, { x: 24, duration: 0.04, ease: "steps(1)", immediateRender: false }, b.t).to(w, { x: -16, duration: 0.04, ease: "steps(1)" }, b.t + 0.04).to(w, { x: 0, duration: 0.04, ease: "steps(1)" }, b.t + 0.08);
    },
    "fx.sweep"(b) {
      const w = win(b.target); const s = el("div", "lk2-sweep"); w.appendChild(s);
      tl.fromTo(s, { x: 0 }, { x: 2000, duration: 1.1, ease: "power2.inOut", immediateRender: false }, b.t);
    },
    "fx.count"(b) {
      const y = b.y ?? 760, c = el("div", "lk2-count", "0"); c.style.top = y + "px"; fx.appendChild(c);
      const l = el("div", "lk2-countlbl", esc(b.label || "")); l.style.top = (y + 220) + "px"; fx.appendChild(l);
      tl.fromTo(c, { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.35, ease: "back.out(1.8)", immediateRender: false }, b.t - 0.05);
      const o = { v: 0 }; tl.fromTo(o, { v: 0 }, { v: b.to, duration: b.dur ?? 1.1, ease: "power3.out", onUpdate: () => { c.textContent = Math.round(o.v).toLocaleString("ru-RU").replace(/\s/g, " "); } }, b.t);
      tl.fromTo(l, { opacity: 0, y: 30, scaleX: 1.6 }, { opacity: 1, y: 0, scaleX: 1, duration: 0.5, ease: "expo.out", immediateRender: false }, b.t + (b.dur ?? 1.1) - 0.2);
      tl.to(cam, { opacity: 0.35, duration: 0.3 }, b.t - 0.1);
      if (b.until) { tl.to([c, l], { opacity: 0, duration: 0.3 }, b.until - 0.25); tl.to(cam, { opacity: 1, duration: 0.3 }, b.until - 0.2); }
    },
    "fx.pill"(b) {
      const n = pills++, slots = [[-150, 300], [160, 490], [-90, 680], [120, 870]], [dx, y] = slots[n % 4];
      const p = el("div", "lk2-pill", esc(b.text)); p.style.left = ((b.x ?? 540 + dx) - 260) + "px"; p.style.top = (b.y ?? y) + "px"; cam.appendChild(p);
      gsap.set(p, { z: 380, rotationZ: n % 2 ? 4 : -4 });
      tl.fromTo(p, { opacity: 0, scale: 2.2 }, { opacity: 1, scale: 1, duration: 0.3, ease: "expo.out", immediateRender: false }, b.t + 0.05);
      shake(b.t + 0.2, 9);
      if (b.until) tl.to(p, { opacity: 0, scale: 0.9, duration: 0.25 }, b.until - 0.2);
      pillsOut.push(p);
    },
    "fx.clear"(b) { if (pillsOut.length) tl.to(pillsOut, { opacity: 0, scale: 0.85, duration: 0.3, ease: "power2.in" }, b.t); pillsOut = []; },
  };
  let pills = 0, pillsOut = [];
  for (const b of X.fx || []) { const f = L[b.do]; if (!f) throw new Error("look v2: unknown action " + b.do); f(b); }

  /* ---------- the director: a small camera push on every beat that has no explicit camera move ---------- */
  const quiet = (t) => camBusy.some(([a, z]) => t >= a && t <= z);
  let last = -9, k = 0;
  for (const b of X.beats) {
    if (b.t - last < 0.55 || quiet(b.t) || b.t > END - 1.2) continue;
    k++; last = b.t;
    tl.to(cam, { rotationY: (k % 2 ? 1 : -1) * (3 + (k % 3) * 1.5), rotationX: (k % 2 ? -1 : 1) * 1.5, duration: 0.6, ease: "power2.out" }, b.t - 0.05);
  }
})();
