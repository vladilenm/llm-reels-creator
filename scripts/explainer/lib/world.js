/* Animated explainer world — actors and actions on one GSAP timeline.
 *
 * assemble.mjs writes window.EXPLAINER = { id, end, words: [{w,s,e}], beats: [{ t, until, do, ...args }] }
 * with every beat already resolved to seconds from the voice's word timings, sorted by t.
 * This file builds the whole DOM up front (synchronously) and registers one paused timeline.
 *
 * Actions (beat.do):
 *   term.open {title}            term.type {text}            term.line {text}   term.lines {items:[…]}
 *   term.permission {title, options:[…]}   term.select {option}   term.glow {tone: warn|ok|accent|none}
 *   chip.show {icon, text}       chip.timer {icon, text, to:"23:41", dur}       chip.hide
 *   phone.open {title, status, log:[…]}    phone.log {text}   phone.push {kind: ask|ok|info, app, title, cmd, body, actions:[…]}
 *   phone.tap {button}           phone.type {text, placeholder}                 phone.send
 *   label.show {text, near: term|phone}    label.hide
 *   settings.open {title, cmd, rows:[{k}]} settings.toggle {row}
 *   cam.push {scale, y, dur}     cam.reset {dur}
 *   chat.open {title, history:[{me,text}]}  chat.reset {title}  chat.glow {tone}  chat.say {text, until}  chat.bubble {me, text}
 *   chat.tool {text}  chat.cite {source, title}  chat.answer {text, links:[…], until}
 *   hub.open {title, sub}  hub.orbit  hub.feed {source}  hub.count {to, label, dur}  hub.dock  hub.link {label}  hub.pulse
 *   list.open  list.strike {text}  list.badge {text}
 *   term.clear  term.away
 *   Mac world: notch.open|mascot|look|tint|back|pop|session|edit|ask|hover|tap|lines|done  app.card|sub  mascot.show|name|wave
 *     mac.open|wake|agent|lock  release.open|download|launch  site.open|fill|ready  lock.open|activity|tap|faceid|done
 * Inline markup in text: [g]green[/g] [r]red[/r] [a]amber[/a] [m]muted[/m] [v]accent[/v] [b]bold[/b].
 */
(function () {
  const X = window.EXPLAINER;
  const END = X.end;
  const tl = gsap.timeline({ paused: true });
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const mark = (s) => esc(s).replace(/\[(g|r|a|m|v|b)\]/g, '<span class="$1">').replace(/\[\/(g|r|a|m|v|b)\]/g, "</span>");
  const plain = (s) => String(s).replace(/\[\/?(g|r|a|m|v|b)\]/g, "");
  const ROW = 44, CAP = 14;
  const glowOf = { warn: "rgba(240,160,32,.45)", ok: "rgba(74,222,128,.4)", accent: "var(--accent-ring)", none: "rgba(255,255,255,.08)" };
  const winShadow = (tone) => `0 0 0 2px ${glowOf[tone] || glowOf.none}, 0 40px 90px rgba(0,0,0,.55)`;
  const typeInto = (node, text, at, dur) => {
    const o = { n: 0 };
    tl.fromTo(o, { n: 0 }, { n: text.length, duration: Math.max(0.15, dur), ease: "none", onUpdate: () => { node.textContent = text.slice(0, Math.round(o.n)); } }, at);
  };
  const span = (b, perChar, max) => Math.min(max ?? 2.4, Math.max(0.3, b.until != null ? b.until - b.t - 0.05 : plain(b.text || "").length * perChar));

  /* ---------- background ---------- */
  tl.fromTo("#plane", { x: 0 }, { x: -360, duration: END, ease: "none" }, 0);

  /* ---------- captions ---------- */
  (function captions() {
    const caps = $("#caps"), W = X.words, groups = []; let cur = [];
    W.forEach((w, i) => { cur.push(i); if (/[.,:!?»]$/.test(w.w) || cur.length === 4 || i === W.length - 1) { groups.push(cur); cur = []; } });
    groups.forEach((g, gi) => {
      const box = el("div", "grp"); caps.appendChild(box);
      const spans = g.map((i) => { const s = el("span", "wd"); s.textContent = W[i].w; const sel = el("span", "sel", "<i></i><i></i>"); s.appendChild(sel); box.appendChild(s); return s; });
      const start = Math.max(0, W[g[0]].s - 0.04);
      const next = gi < groups.length - 1 ? W[groups[gi + 1][0]].s - 0.04 : END - 0.7;
      tl.set(box, { opacity: 1 }, start); tl.set(box, { opacity: 0 }, next);
      g.forEach((wi, k) => {
        const s = spans[k], t = Math.max(start, W[wi].s - 0.02);
        const tNext = k < g.length - 1 ? W[g[k + 1]].s - 0.02 : next;
        tl.fromTo(s, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.16, ease: "power2.out" }, t);
        tl.set(s.querySelector(".sel"), { opacity: 1 }, t);
        if (k < g.length - 1) { tl.set(s.querySelector(".sel"), { opacity: 0 }, tNext); tl.set(s, { color: "#8E8D96" }, tNext); }
      });
    });
  })();

  /* ---------- state ---------- */
  const tbody = $("#tbody"); let rows = 0, termOpen = false, docked = false, camScale = 1;
  const pushRows = (n, t) => { rows += n; if (rows > CAP) tl.to(tbody, { y: -(rows - CAP) * ROW, duration: 0.4, ease: "power3.inOut" }, Math.max(0, t - 0.08)); };
  const addRow = (html, t, cls, enter = true) => { const r = el("div", "ln" + (cls ? " " + cls : ""), html); tbody.appendChild(r); pushRows(1, t);
    if (enter) tl.fromTo(r, { opacity: 0, x: -18 }, { opacity: 1, x: 0, duration: 0.3, ease: rows % 2 ? "power3.out" : "back.out(1.6)" }, t); return r; };
  let perm = null, labels = [], pushes = [], lastAsk = null, plogN = 0, chipVisible = false;
  const cam = (vars, t) => tl.to("#cam", vars, t);
  let chatSeen = false, chatTone = "none", hubDocked = false, feeds = 0, linkTop = 0, linkBottom = 0, page = null, finaleDone = false;
  const SRC = { "claude code": "#E07A4F", codex: "#7DD3FC", github: "#E6E6EA", "почта": "#F0A020", gmail: "#F87171", notion: "#C9C9CF", youtube: "#FF4D4D", telegram: "#38BDF8" };
  const srcColor = (s) => SRC[String(s).toLowerCase()] || "var(--accent-light)";
  // a chat "page": a new one replaces the old (the old slides up and fades — «новый чат»)
  const newPage = (t, instant) => {
    if (page) { if (instant) tl.set(page, { opacity: 0 }, t - 0.02); else tl.to(page, { y: -80, opacity: 0, duration: 0.3, ease: "power2.in" }, t); }
    page = el("div", "page"); $("#cbody").appendChild(page);
  };
  const msg = (me, html, t, how) => {
    const m = el("div", "msg " + (me ? "me" : "ai"), html); page.appendChild(m);
    if (how === "fade") tl.fromTo(m, { opacity: 0 }, { opacity: 1, duration: 0.25 }, t);
    else tl.fromTo(m, { opacity: 0, y: 24, scale: 0.85, transformOrigin: me ? "100% 100%" : "0% 100%" }, { opacity: 1, y: 0, scale: 1, duration: 0.4, ease: "back.out(1.9)" }, t);
    return m;
  };
  // the world blurs away and the final layer (#end: settings card or big list) takes the stage
  const finale = (t) => { if (finaleDone) return; finaleDone = true; tl.to("#cam", { opacity: 0, scale: 0.94, filter: "blur(10px)", duration: 0.55, ease: "power2.in" }, t - 0.3); };

  const A = {
    "term.open"(b) {
      if (b.title) $("#termTitle").textContent = b.title;
      if (b.clear && termOpen) A["term.clear"]({ t: b.t - 0.05 });
      tl.fromTo("#term", { opacity: 0, x: 0, y: 90, scale: 0.94 }, { opacity: 1, x: 0, y: 0, scale: 1, duration: 0.7, ease: "expo.out", immediateRender: !termOpen }, b.t);
      termOpen = true;
      // on the Mac desk the camera belongs to the notch: the first terminal pulls the camera back from the notch close-up
      if (!$("#deskW")) tl.fromTo("#cam", { scale: 1 }, { scale: 1.035, duration: 6, ease: "sine.inOut" }, b.t + 0.05);
    },
    "term.type"(b) {
      const r = addRow('<span class="v">› </span><span class="tx"></span><span class="caret"></span>', b.t, "", true);
      const d = span(b, 0.05);
      typeInto(r.querySelector(".tx"), plain(b.text), b.t + 0.1, d);
      tl.to(r.querySelector(".caret"), { opacity: 0, duration: 0.01 }, b.t + 0.1 + d + 0.6);
      if (b.highlight) tl.fromTo(r, { backgroundColor: "rgba(124,58,237,0)" }, { backgroundColor: "rgba(124,58,237,.22)", duration: 0.3, ease: "power2.out" }, b.t + 0.1 + d);
    },
    "term.line"(b) { addRow(mark(b.text), b.t, b.cls); if (b.tone) tl.to("#term", { boxShadow: winShadow(b.tone), duration: 0.3 }, b.t); },
    "term.lines"(b) { b.items.forEach((s, i) => addRow(mark(s), b.t + i * (b.stagger ?? 0.22))); },
    "term.blank"(b) { addRow("", b.t, "", false); },
    "term.permission"(b) {
      const box = el("div", "perm"); tbody.appendChild(box);
      const items = [`[a]● ${b.title || "Bash(command)"}[/a]`, ...(b.lines || ["This command requires approval", "Do you want to proceed?"])];
      const optRows = [];
      const all = items.map((s) => { const r = el("div", "ln", mark(s)); box.appendChild(r); return r; });
      (b.options || ["Yes", "Yes, and don't ask again", "No"]).forEach((o, i) => {
        const r = el("div", "ln opt", i === 0 ? `<span class="v">❯</span> 1. ${esc(o)}` : `<span class="m">  ${i + 1}. ${esc(o)}</span>`);
        box.appendChild(r); all.push(r); optRows.push(r);
      });
      pushRows(all.length, b.t);
      tl.fromTo(all, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.25, stagger: 0.07, ease: "power2.out" }, b.t);
      tl.fromTo(box, { boxShadow: "inset 0 0 0 2px rgba(240,160,32,0)" }, { boxShadow: "inset 0 0 0 2px rgba(240,160,32,.85), 0 0 40px rgba(240,160,32,.25)", duration: 0.3 }, b.t + 0.05);
      tl.to("#term", { boxShadow: winShadow("warn"), duration: 0.4 }, b.t + 0.15);
      perm = optRows;
    },
    "term.select"(b) {
      const r = perm && perm[b.option || 0]; if (!r) return;
      tl.to(r, { backgroundColor: "rgba(183,156,255,.28)", duration: 0.12 }, b.t).to(r, { backgroundColor: "rgba(183,156,255,0)", duration: 0.5, ease: "power1.out" }, b.t + 0.3);
    },
    "term.glow"(b) { tl.to("#term", { boxShadow: winShadow(b.tone), duration: 0.4 }, b.t); },
    "chip.show"(b) {
      tl.set("#chipIcon", { textContent: b.icon || "" }, b.t); tl.set("#chipText", { textContent: b.text || "", color: "#9A99A3" }, b.t); tl.set("#chipTime", { textContent: "" }, b.t);
      if (!chipVisible) tl.fromTo("#chip", { opacity: 0, y: -14, scale: 0.9 }, { opacity: 1, y: 0, scale: 1, duration: 0.4, ease: "back.out(2)" }, b.t);
      chipVisible = true;
    },
    "chip.timer"(b) {
      if (!chipVisible) tl.fromTo("#chip", { opacity: 0, y: -14 }, { opacity: 1, y: 0, duration: 0.4, ease: "back.out(2)" }, b.t);
      chipVisible = true;
      tl.set("#chipIcon", { textContent: b.icon || "⏳" }, b.t); tl.set("#chipText", { textContent: b.text || "ждёт", color: "#F0A020" }, b.t);
      tl.to("#chip", { boxShadow: "0 0 0 2px rgba(240,160,32,.7)", duration: 0.3 }, b.t);
      const [mm, ss] = String(b.to || "23:41").split(":").map(Number), total = mm * 60 + ss, c = { s: 0 };
      tl.fromTo(c, { s: 0 }, { s: total, duration: b.dur ?? span(b, 0, 3), ease: "power2.in", onUpdate: () => {
        const v = Math.round(c.s); $("#chipTime").textContent = String(Math.floor(v / 60)).padStart(2, "0") + ":" + String(v % 60).padStart(2, "0"); } }, b.t);
    },
    "chip.hide"(b) { if (chipVisible) tl.to("#chip", { opacity: 0, y: -10, duration: 0.3, ease: "power2.in" }, b.t); chipVisible = false; },
    "phone.open"(b) {
      if (b.title) $("#pTitle").textContent = b.title; if (b.status) $("#pStatus").textContent = b.status;
      if (termOpen && !docked) { tl.to("#term", { x: -50, y: 124, scale: 0.72, duration: 1.0, ease: "expo.inOut" }, b.t - 0.35); docked = true; }
      tl.to("#cam", { scale: 1, y: 0, duration: 0.9, ease: "power3.inOut" }, b.t - 0.4);
      tl.fromTo("#phone", { x: 520, rotation: 8 }, { x: 0, rotation: 0, duration: 1.1, ease: "expo.out" }, b.t);
      tl.fromTo("#phead", { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.4, ease: "power2.out" }, b.t + 0.55);
      (b.log || []).forEach((s, i) => A["phone.log"]({ t: b.t + 0.75 + i * 0.12, text: s }));
      tl.fromTo("#pinput", { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.4, ease: "back.out(1.4)" }, b.t + 1.05);
    },
    "phone.log"(b) { const r = el("div", "", mark(b.text)); $("#plog").appendChild(r); plogN++;
      tl.fromTo(r, { opacity: 0, x: -10 }, { opacity: 1, x: 0, duration: 0.3, ease: "power3.out" }, b.t); },
    "phone.push"(b) {
      const kind = b.kind || "info", p = el("div", "push " + kind);
      const btns = kind === "ask" ? `<div class="btns">${(b.actions || ["Deny", "Allow"]).map((a, i, arr) => `<div class="btn${i === arr.length - 1 ? " main" : ""}">${esc(a)}<i class="ring"></i></div>`).join("")}</div>` : "";
      p.innerHTML = `${kind === "ask" ? '<div class="glow"></div>' : ""}<div class="in"><div class="h"><span class="ic">›_</span><span>${esc(b.app || "")}</span></div>
        <div class="tt">${mark(b.title || "")}</div>${b.cmd ? `<span class="cmd">${esc(b.cmd)}</span>` : ""}${b.body ? `<div class="tx">${mark(b.body)}</div>` : ""}${btns}</div>
        ${kind === "ask" ? `<div class="done">${mark(b.done || "✓ Allowed")}</div>` : ""}`;
      $("#screen").insertBefore(p, $("#tap"));
      pushes.forEach((q) => tl.to(q, { y: -300, opacity: 0, duration: 0.4, ease: "power3.in" }, b.t - 0.3));
      pushes.push(p);
      tl.fromTo(p, { y: -260, opacity: 0 }, { y: 0, opacity: 1, duration: 0.55, ease: "back.out(1.5)" }, b.t);
      if (kind === "ask") {
        tl.fromTo(p.querySelectorAll(".btn"), { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.14, stagger: 0.08, ease: "power2.out" }, b.t + 0.38);
        tl.fromTo(p.querySelector(".glow"), { opacity: 0 }, { opacity: 1, duration: 0.3 }, b.t + 0.28);
        tl.fromTo("#phone", { scale: 1 }, { scale: 1.06, duration: 0.9, ease: "power2.inOut", transformOrigin: "50% 15%", immediateRender: false }, b.t + 0.08);
        lastAsk = p;
      }
    },
    "phone.tap"(b) {
      if (!lastAsk) return;
      const btns = [...lastAsk.querySelectorAll(".btn")];
      const target = btns.find((x) => x.textContent.trim() === b.button) || btns[btns.length - 1];
      const t = b.t; // the press lands on the anchor word
      tl.fromTo("#tap", { x: 134, y: 310, opacity: 0, scale: 1.2 }, { x: 0, y: 0, opacity: 1, scale: 1, duration: 0.4, ease: "power3.out" }, t - 0.42);
      tl.to("#tap", { scale: 0.8, duration: 0.08 }, t).to("#tap", { scale: 1, opacity: 0, duration: 0.3 }, t + 0.2);
      tl.to(target, { backgroundColor: "#C9C9CC", scale: 0.95, duration: 0.06 }, t).to(target, { backgroundColor: "#FBFBFB", scale: 1, duration: 0.08 }, t + 0.2);
      tl.to(target.querySelector(".ring"), { opacity: 1, duration: 0.04 }, t + 0.2).to(target.querySelector(".ring"), { opacity: 0, duration: 0.12 }, t + 0.3);
      tl.to(lastAsk.querySelector(".done"), { opacity: 1, duration: 0.25, ease: "power2.out" }, t + 0.5);
      tl.to(lastAsk, { y: -300, opacity: 0, duration: 0.45, ease: "power3.in" }, t + 1.4);
      tl.to("#phone", { scale: 1, duration: 0.7, ease: "power2.inOut" }, t + 1.5);
      pushes = pushes.filter((q) => q !== lastAsk); lastAsk = null;
    },
    "phone.type"(b) {
      tl.to("#pplace", { opacity: 0, duration: 0.15 }, b.t - 0.2);
      tl.to("#pinput", { boxShadow: "0 0 0 2px var(--accent-ring)", duration: 0.3 }, b.t - 0.1);
      typeInto($("#ptext"), plain(b.text), b.t, span(b, 0.06));
    },
    "phone.send"(b) {
      tl.to("#psend", { scale: 0.85, duration: 0.08 }, b.t).to("#psend", { scale: 1, duration: 0.15 }, b.t + 0.08);
      tl.to("#ptext", { opacity: 0, duration: 0.2 }, b.t + 0.1);
      tl.to("#pinput", { boxShadow: "0 0 0 2px rgba(0,0,0,0)", duration: 0.3 }, b.t + 0.1);
    },
    "label.show"(b) {
      const l = el("div", "lbl", `<i></i>${mark(b.text)}`);
      const pos = b.near === "phone" ? { left: 690, top: 1050 } : { left: 40, top: 740 };
      l.style.left = pos.left + "px"; l.style.top = pos.top + "px"; $("#cam").appendChild(l); labels.push(l);
      tl.fromTo(l, { opacity: 0, y: 16, scale: 0.92 }, { opacity: 1, y: 0, scale: 1, duration: 0.45, ease: "back.out(1.8)" }, b.t);
    },
    "label.hide"(b) { if (labels.length) tl.to(labels, { opacity: 0, duration: 0.3 }, b.t); labels = []; },
    "settings.open"(b) {
      $("#cfgTitle").textContent = b.title || "settings"; $("#cfgCmdText").textContent = b.cmd || "";
      const card = $("#cfg");
      (b.rows || []).forEach((r, i) => { const row = el("div", "row", `<span class="k">${esc(r.k)}</span><span class="tog"><i></i></span>`); row.dataset.i = i; card.appendChild(row); });
      finale(b.t);
      tl.fromTo(card, { opacity: 0, y: 80, scale: 0.94 }, { opacity: 1, y: 0, scale: 1, duration: 0.7, ease: "expo.out" }, b.t);
      tl.fromTo("#cfgCmd", { opacity: 0 }, { opacity: 1, duration: 0.25 }, b.t + 0.25);
      tl.fromTo(card.querySelectorAll(".row"), { opacity: 0, x: -20 }, { opacity: 1, x: 0, duration: 0.35, stagger: 0.12, ease: "power3.out" }, b.t + 0.5);
    },
    "settings.toggle"(b) {
      const row = $(`#cfg .row[data-i="${b.row ?? 0}"]`); if (!row) return;
      tl.to(row, { backgroundColor: "rgba(124,58,237,.14)", duration: 0.3 }, b.t - 0.3);
      tl.to(row.querySelector(".tog"), { backgroundColor: "var(--accent)", duration: 0.25 }, b.t);
      tl.to(row.querySelector(".tog i"), { x: 44, duration: 0.3, ease: "back.out(2.2)" }, b.t);
      tl.fromTo("#cfg", { scale: 1 }, { scale: 1.03, duration: Math.max(0.5, END - b.t - 0.8), ease: "sine.inOut", immediateRender: false }, b.t);
    },
    /* ----- chat with an agent ----- */
    "chat.open"(b) {
      const chat = $("#chat");
      if (b.title) tl.set("#chatTitle", { textContent: b.title }, b.t);
      if (hubDocked) tl.set(chat, { top: 430, height: 820 }, b.t - 0.05);
      tl.fromTo(chat, { opacity: 0, y: 80, scale: 0.96 }, { opacity: 1, y: 0, scale: 1, duration: 0.7, ease: "expo.out", immediateRender: !chatSeen }, b.t);
      newPage(b.t, chatSeen); // reopening: the old conversation is gone at once, the window is hidden anyway
      chatSeen = true;
      (b.history || []).forEach((m, i) => msg(m.me, mark(m.text), b.t + 0.25 + i * 0.12, "fade"));
    },
    "chat.reset"(b) {
      if (b.title) tl.set("#chatTitle", { textContent: b.title }, b.t + 0.15);
      tl.fromTo("#chat", { boxShadow: winShadow(chatTone) }, { boxShadow: "0 0 0 3px rgba(255,255,255,.5), 0 40px 90px rgba(0,0,0,.55)", duration: 0.08, yoyo: true, repeat: 1 }, b.t);
      newPage(b.t);
    },
    "chat.glow"(b) { chatTone = b.tone; tl.to("#chat", { boxShadow: winShadow(b.tone), duration: 0.35 }, b.t); },
    "chat.say"(b) {
      const m = msg(true, "", b.t, "pop"); const d = span(b, 0.045, 2.2);
      typeInto(m, plain(b.text), b.t + 0.15, d);
    },
    "chat.bubble"(b) { msg(b.me !== false, mark(b.text), b.t, "pop"); },
    "chat.tool"(b) {
      const r = el("div", "tool", `<span class="v">⚙</span><span>${esc(b.text)}</span><span class="ok">✓</span>`); page.appendChild(r);
      tl.fromTo(r, { opacity: 0, x: -20 }, { opacity: 1, x: 0, duration: 0.3, ease: "power3.out" }, b.t);
      tl.fromTo(r.querySelector(".ok"), { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1, duration: 0.25, ease: "back.out(2.4)" }, b.t + 0.6);
    },
    "chat.cite"(b) {
      const r = el("div", "cite", `<i class="dot" style="background:${srcColor(b.source)}"></i><span class="src">${esc(b.source)}</span><span class="ttl">${mark(b.title || "")}</span>`);
      page.appendChild(r);
      tl.fromTo(r, { opacity: 0, x: -30, scale: 0.96 }, { opacity: 1, x: 0, scale: 1, duration: 0.35, ease: "back.out(1.6)" }, b.t);
    },
    "chat.answer"(b) {
      const m = msg(false, "", b.t, "pop"); const tx = el("span"); m.appendChild(tx);
      const d = span(b, 0.035, 2.4); typeInto(tx, plain(b.text), b.t + 0.15, d);
      const chips = (b.links || []).map((l) => { const c = el("span", "lk", "↗ " + esc(l)); m.appendChild(c); return c; });
      if (chips.length) tl.fromTo(chips, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.25, stagger: 0.12, ease: "power2.out" }, b.t + 0.15 + d);
    },

    /* ----- knowledge hub ----- */
    "hub.open"(b) {
      $("#coreTitle").textContent = b.title || ""; $("#coreSub").textContent = b.sub || "";
      if (chatSeen) tl.to("#chat", { opacity: 0, y: -40, scale: 0.94, filter: "blur(8px)", duration: 0.45, ease: "power2.in" }, b.t - 0.35);
      if (termOpen) tl.to("#term", { opacity: 0, duration: 0.4 }, b.t - 0.35);
      tl.set("#chat", { filter: "blur(0px)" }, b.t + 0.2);
      tl.fromTo("#hub", { opacity: 0 }, { opacity: 1, duration: 0.2 }, b.t);
      tl.fromTo("#core", { scale: 0.5, opacity: 0, rotation: -8 }, { scale: 1, opacity: 1, rotation: 0, duration: 0.8, ease: "back.out(1.7)" }, b.t);
      tl.fromTo("#core", { boxShadow: "0 0 0 2px var(--accent-ring), 0 0 260px var(--accent-light)" }, { boxShadow: "0 0 0 2px var(--accent-ring), 0 0 120px var(--accent-ring)", duration: 1.2, ease: "power2.out" }, b.t + 0.1);
    },
    "hub.orbit"(b) {
      tl.fromTo("#orbit", { opacity: 0, scale: 0.85 }, { opacity: 1, scale: 1, duration: 0.6, ease: "power3.out" }, b.t);
      tl.fromTo("#orbit", { rotation: 0 }, { rotation: 90, duration: Math.max(1, END - b.t), ease: "none" }, b.t);
    },
    "hub.feed"(b) {
      const n = feeds++, ang = (-90 + n * (360 / 7)) * Math.PI / 180, R = 360;
      const x = 540 + R * Math.cos(ang), y = 560 + R * Math.sin(ang);
      const tile = el("div", "srcTile", `<i class="dot" style="background:${srcColor(b.source)}"></i>${esc(b.source)}`);
      tile.style.left = x + "px"; tile.style.top = y + "px"; $("#hub").appendChild(tile);
      const out = 1.6;
      tl.fromTo(tile, { opacity: 0, x: (x - 540) * (out - 1), y: (y - 560) * (out - 1), scale: 0.6 },
        { opacity: 1, x: 0, y: 0, scale: 1, duration: 0.45, ease: "expo.out" }, b.t - 0.05);
      const s = el("div", "spark"); s.style.left = x + "px"; s.style.top = y + "px"; $("#hub").appendChild(s);
      tl.fromTo(s, { opacity: 0, x: 0, y: 0 }, { opacity: 1, duration: 0.05 }, b.t + 0.3);
      tl.to(s, { x: 540 - x, y: 560 - y, duration: 0.35, ease: "power2.in" }, b.t + 0.3);
      tl.to(s, { opacity: 0, duration: 0.05 }, b.t + 0.65);
      tl.fromTo("#core", { scale: 1.06 }, { scale: 1, duration: 0.3, ease: "power2.out", immediateRender: false }, b.t + 0.65);
    },
    "hub.count"(b) {
      const c = $("#coreCount"); const o = { v: 0 }, label = esc(b.label || "");
      tl.fromTo(c, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.3, ease: "power2.out" }, b.t);
      tl.fromTo(o, { v: 0 }, { v: b.to, duration: b.dur ?? 1.4, ease: "power3.out",
        onUpdate: () => { c.innerHTML = Math.round(o.v).toLocaleString("ru-RU").replace(/\s/g, " ") + "<small>" + label + "</small>"; } }, b.t);
    },
    "hub.dock"(b) {
      hubDocked = true;
      tl.to("#hub", { scale: 0.42, y: -380, duration: 0.9, ease: "expo.inOut" }, b.t - 0.2);
    },
    "hub.link"(b) {
      // docked core: center 560 → 560 - 380 = 180 (scale about its own center); bottom edge ≈ 180 + 160*0.42
      const top = 180 + 160 * 0.42 + 6, bottom = 430 - 6;
      Object.assign($("#mcpLine").style, { top: top + "px", height: bottom - top + "px" });
      Object.assign($("#mcpLabel").style, { top: (top + bottom) / 2 + "px" });
      $("#mcpLabel").textContent = b.label || "MCP";
      linkTop = top; linkBottom = bottom;
      tl.to("#mcpLine", { scaleY: 1, duration: 0.4, ease: "power3.out" }, b.t);
      tl.fromTo("#mcpLabel", { opacity: 0, scale: 0.7 }, { opacity: 1, scale: 1, duration: 0.35, ease: "back.out(2.2)" }, b.t + 0.2);
    },
    "hub.pulse"(b) {
      $("#mcpPulse").style.top = linkBottom + "px";
      tl.fromTo("#mcpPulse", { y: 0, opacity: 0 }, { opacity: 1, duration: 0.05 }, b.t);
      tl.to("#mcpPulse", { y: linkTop - linkBottom, duration: 0.45, ease: "power2.in" }, b.t);
      tl.to("#mcpPulse", { opacity: 0, duration: 0.1 }, b.t + 0.45);
      tl.fromTo("#core", { scale: 1.12 }, { scale: 1, duration: 0.4, ease: "power2.out", immediateRender: false }, b.t + 0.45);
    },

    /* ----- big list (final beat) ----- */
    "list.open"(b) { finale(b.t); },
    "list.strike"(b) {
      const li = el("div", "li", `${esc(b.text)}<i class="st"></i>`); $("#list").insertBefore(li, $("#list .badges"));
      tl.fromTo(li, { opacity: 0, y: 40, scale: 0.9 }, { opacity: 1, y: 0, scale: 1, duration: 0.4, ease: "expo.out" }, b.t - 0.1);
      tl.to(li.querySelector(".st"), { scaleX: 1, duration: 0.3, ease: "power2.inOut" }, b.t + 0.35);
      tl.to(li, { color: "#6C6B75", duration: 0.3 }, b.t + 0.4);
    },
    "list.badge"(b) {
      const g = el("div", "badge", mark(b.text)); $("#list .badges").appendChild(g);
      tl.fromTo(g, { opacity: 0, y: 30, scale: 0.8 }, { opacity: 1, y: 0, scale: 1, duration: 0.5, ease: "back.out(1.8)" }, b.t);
    },

    "cam.push"(b) { cam({ scale: b.scale ?? 1.07, y: b.y ?? -20, duration: b.dur ?? 3, ease: "sine.inOut" }, b.t); },
    "cam.reset"(b) { cam({ scale: 1, y: 0, duration: b.dur ?? 0.9, ease: "power3.inOut" }, b.t); },
  };

  /* ---------- Mac world: a desk with a notch companion, an app card, a hero mascot, a laptop,
     a release page with a dock, a browser window and an iPhone lock screen. Built only when a beat uses it. ---------- */
  const uses = (...p) => X.beats.some((b) => p.some((x) => b.do.startsWith(x)));
  const camEl = $("#cam");
  const add = (html, first) => { const w = el("div"); w.innerHTML = html.trim(); const n = w.firstElementChild; if (first) camEl.insertBefore(n, camEl.firstChild); else camEl.appendChild(n); return n; };
  const mochiHTML = (size, cls = "") => `<div class="mochi ${cls}" style="font-size:${size}px"><i class="mb base"></i><i class="mb amber"></i><i class="mb green"></i><i class="eye l"></i><i class="eye r"></i><i class="hand"></i></div>`;
  const DOTS = '<i class="d" style="background:#FF5F57"></i><i class="d" style="background:#FEBC2E"></i><i class="d" style="background:#28C840"></i>';
  const WORLD = { desk: "#deskW", card: "#appcard", hero: "#hero", mac: "#laptop", rel: "#rel", lock: "#lockph" };
  let worldNow = null; const worldSeen = new Set();
  // the world changes: the old one blurs away, the new one comes in
  const world = (name, t) => {
    if (worldNow === name) return;
    const n = WORLD[name];
    if (worldNow) tl.to(WORLD[worldNow], { opacity: 0, scale: 0.92, filter: "blur(12px)", duration: 0.4, ease: "power2.in" }, Math.max(0, t - 0.32));
    if (!worldNow && t < 0.3) tl.set(n, { opacity: 1 }, 0);
    else tl.fromTo(n, { opacity: 0, scale: 1.06, filter: "blur(12px)" }, { opacity: 1, scale: 1, filter: "blur(0px)", duration: 0.55, ease: "expo.out", immediateRender: !worldSeen.has(name) }, Math.max(0, t - 0.04));
    worldSeen.add(name); worldNow = name;
  };
  const tint = (m, tone, t) => { // mochi colour: base | amber | green
    tl.to(m.querySelector(".amber"), { opacity: tone === "amber" ? 1 : 0, duration: 0.3 }, t);
    tl.to(m.querySelector(".green"), { opacity: tone === "green" ? 1 : 0, duration: 0.3 }, t);
  };
  const blink = (m, t) => { const e = m.querySelectorAll(".eye"); tl.to(e, { scaleY: 0.12, duration: 0.07 }, t).to(e, { scaleY: 1, duration: 0.12 }, t + 0.09); };
  const jump = (m, t, h = 46, times = 2) => {
    for (let i = 0; i < times; i++) {
      const s = t + i * 0.46;
      tl.to(m, { y: `-=${h}`, scaleY: 1.08, scaleX: 0.94, duration: 0.2, ease: "power2.out" }, s)
        .to(m, { y: `+=${h}`, scaleY: 0.9, scaleX: 1.08, duration: 0.18, ease: "power2.in" }, s + 0.2)
        .to(m, { scaleY: 1, scaleX: 1, duration: 0.12, ease: "power1.out" }, s + 0.38);
    }
  };
  const burst = (parent, cx, cy, t, n = 12) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.3, r = 120 + (i % 3) * 36;
      const d = el("i", "conf"); d.style.left = cx + "px"; d.style.top = cy + "px";
      d.style.background = ["var(--accent-light)", "var(--green)", "#FFFFFF", "var(--amber)"][i % 4]; parent.appendChild(d);
      tl.fromTo(d, { x: 0, y: 0, opacity: 1, scale: 1 }, { x: Math.cos(a) * r, y: Math.sin(a) * r, opacity: 0, scale: 0.4, duration: 0.8, ease: "power3.out", immediateRender: false }, t);
    }
  };
  // centre of a node in an ancestor's coordinates, from the layout (transforms ignored: measure untransformed actors)
  const centerIn = (node, anc) => { let x = node.offsetWidth / 2, y = node.offsetHeight / 2, n = node;
    while (n && n !== anc) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; } return [x, y]; };
  let cur = null; // the mouse cursor (tip at the element's 0,0)
  const cursorTo = (x, y, t, from) => {
    if (from) tl.fromTo(cur, { x: from[0], y: from[1], opacity: 0 }, { x, y, opacity: 1, duration: 0.45, ease: "power3.out" }, t);
    else tl.to(cur, { x, y, opacity: 1, duration: 0.35, ease: "power3.inOut" }, t);
  };
  const click = (t) => { tl.to(cur, { scale: 0.82, duration: 0.07 }, t).to(cur, { scale: 1, duration: 0.14 }, t + 0.08); };
  if (uses("notch", "app.", "mascot", "mac.", "release", "site", "lock")) {
    add(`<div id="deskW"><div id="desk"><div class="menubar"><i class="lg"></i><b>Terminal</b><span>File</span><span>Edit</span><span>View</span><em>сб 29 нояб. 9:41</em></div></div>
      <div id="site" class="win"><div class="bar">${DOTS}<span class="t" id="siteTitle"></span></div>
        <div class="sb"><div class="h2" id="siteH"></div><div class="fl"><span>Email</span><i></i></div><div class="fl"><span>Пароль</span><i></i></div><div class="fl"><span>Повторите пароль</span><i></i></div><div class="sbtn" id="siteBtn"></div></div></div>
      <div id="isl"><i class="gA"></i><i class="gG"></i><div class="mini" id="islMini"></div>
        <div class="hd" id="islHd"><i></i><b id="islPj"></b><span id="islAg"></span></div>
        <div class="ly" id="islRows"></div>
        <div class="ly" id="islAsk"><div class="q">Нужно разрешение</div><span class="cmd" id="islCmd"></span><div class="ib" id="islBtns"></div><div class="ok" id="islOk">✓ Разрешено</div></div>
        <div class="ly" id="islPass"></div>
        ${mochiHTML(120, "im")}</div>
      <div id="deskLock"><svg viewBox="0 0 120 140" width="120" height="140"><rect x="14" y="58" width="92" height="74" rx="16" fill="#E9E8EE"/><path d="M32 60V40a28 28 0 0 1 56 0v20" fill="none" stroke="#E9E8EE" stroke-width="12"/></svg><div>Мак заблокирован</div></div></div>`, true);
    $("#deskW").insertBefore($("#term"), $("#site")); // the terminal lives on the desk
    add(`<div id="appcard"><div class="icon">${mochiHTML(190)}</div><div class="nm" id="appName"></div><div class="sub" id="appSub"></div></div>`);
    add(`<div id="hero"><i class="halo"></i>${mochiHTML(420, "hm")}<div class="tag" id="heroTag"></div></div>`);
    add(`<div id="laptop"><div class="lid"><div class="disp"><i class="wall"></i><i class="lnotch"></i><div class="pills"></div></div></div><div class="deck"></div><div class="lip"></div></div>`);
    add(`<div id="rel"><div class="win relw"><div class="bar">${DOTS}<span class="t" id="relUrl"></span></div>
        <div class="rb"><div class="repo" id="relRepo"></div><div class="rt"><span id="relTag"></span><span class="latest">Latest</span></div>
          <div class="rs">Assets <span>3</span></div>
          <div class="asset main" id="relAsset"><i class="pk"></i><span id="relFile"></span><div class="prog"><i></i></div></div>
          <div class="asset"><i class="pk z"></i>Source code (zip)</div><div class="asset"><i class="pk z"></i>Source code (tar.gz)</div></div></div>
        <div id="dock"><i style="background:linear-gradient(160deg,#5B9CF6,#2B5FD9)"></i><i style="background:linear-gradient(160deg,#4ADE80,#16A34A)"></i><i style="background:linear-gradient(160deg,#3A3942,#1C1B21)"></i><i style="background:linear-gradient(160deg,#F9A8D4,#DB2777)"></i><i style="background:linear-gradient(160deg,#FCD34D,#F59E0B)"></i><b id="dockApp">${mochiHTML(62)}</b></div></div>`);
    add(`<div id="lockph"><div class="lscr"><i class="lisl"></i><div class="ldate">суббота, 29 ноября</div><div class="ltime" id="lockTime">9:41</div>
        <div class="act" id="act"><i class="gA"></i><i class="gG"></i>${mochiHTML(104, "am")}<div class="at"><b id="actApp"></b><span id="actTitle"></span></div><span class="cmd" id="actCmd"></span>
          <div class="ab" id="actBtns"></div><div class="adone" id="actDone"></div></div>
        <div class="fid" id="fid"><svg viewBox="0 0 100 100" width="130" height="130" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round">
          <g class="fg"><path d="M8 30V18a10 10 0 0 1 10-10h12M70 8h12a10 10 0 0 1 10 10v12M92 70v12a10 10 0 0 1-10 10H70M30 92H18A10 10 0 0 1 8 82V70"/><path d="M34 36v8M66 36v8M50 38v18h-5M36 68c8 7 20 7 28 0"/></g>
          <path class="ck" d="M28 52l15 15 30-32" stroke="var(--green)" stroke-width="9"/></svg></div>
        <div id="ltap"></div></div></div>`);
    cur = add(`<div id="cur"><svg viewBox="0 0 28 40" width="42" height="60"><path d="M2 2v32l9-8 6 13 6-3-6-12h12z" fill="#fff" stroke="#000" stroke-width="2.4" stroke-linejoin="round"/></svg></div>`);
  }
  const IM = () => $("#isl .im"), ISL = { notch: { left: 440, width: 200, height: 48 }, mini: { left: 340, width: 400, height: 104 }, card: { left: 50, width: 980, height: 330 } };
  let islState = "notch", islRows = 0;
  const islTo = (s, t, dur = 0.65, ease = "expo.out") => {
    islState = s; tl.to("#isl", { ...ISL[s], duration: dur, ease }, t);
    const m = s === "card" ? { x: 6, y: 72, scale: 1 } : { x: -8, y: -6, scale: 0.6 };
    tl.to(IM(), { ...m, duration: dur, ease }, t);
  };
  const islLayer = (id, t) => {
    ["#islRows", "#islAsk", "#islPass"].forEach((x) => tl.to(x, { opacity: x === id ? 1 : 0, duration: 0.25 }, t));
  };
  // ask buttons: fixed width 170, gap 18, from x 190 in the card; the card sits at left 50, top 20
  const BTN = (i) => [50 + 190 + 85 + i * 188, 20 + 214 + 32];
  let islOpts = [];
  Object.assign(A, {
    /* ----- notch companion ----- */
    "notch.open"(b) {
      world("desk", b.t);
      tl.fromTo("#cam", { scale: b.zoom ?? 1.42, transformOrigin: "50% 0%" }, { scale: (b.zoom ?? 1.42) - 0.06, duration: 2.5, ease: "sine.inOut" }, 0);
      tl.fromTo("#isl", { ...ISL.notch }, { ...ISL.mini, duration: 0.6, ease: "back.out(1.5)" }, b.t + 0.1);
      tl.fromTo(IM(), { opacity: 0, x: 20, y: -10, scale: 0.3 }, { opacity: 1, x: -8, y: -6, scale: 0.6, duration: 0.55, ease: "back.out(2)" }, b.t + 0.3);
      if (b.mini) { tl.set("#islMini", { textContent: b.mini }, b.t); tl.fromTo("#islMini", { opacity: 0 }, { opacity: 1, duration: 0.3 }, b.t + 0.6); }
      islState = "mini";
    },
    "notch.mascot"(b) {
      tl.fromTo("#isl", { boxShadow: "0 0 0 0 rgba(0,0,0,0)" }, { boxShadow: "0 0 80px var(--accent-ring)", duration: 0.5, ease: "power2.out" }, b.t);
      tl.to(IM(), { scale: 0.7, duration: 0.18, ease: "power2.out" }, b.t).to(IM(), { scale: 0.6, duration: 0.35, ease: "back.out(2)" }, b.t + 0.18);
      blink(IM(), b.t + 0.6);
    },
    "notch.look"(b) { tl.to("#isl .im .eye", { y: b.dir === "up" ? -4 : 5, x: -3, duration: 0.3, ease: "power2.out" }, b.t); },
    "notch.tint"(b) { tint(IM(), b.tone || "base", b.t); if (b.tone === "amber") tl.to("#isl", { boxShadow: "0 0 80px rgba(240,160,32,.45)", duration: 0.3 }, b.t); },
    "notch.back"(b) {
      world("desk", b.t); tint(IM(), "base", b.t - 0.3);
      tl.to("#isl .im .eye", { x: 0, y: 0, duration: 0.01 }, b.t - 0.3); tl.to("#isl", { boxShadow: "0 0 0 0 rgba(0,0,0,0)", duration: 0.01 }, b.t - 0.3);
      if (b.clear && termOpen) A["term.clear"]({ t: b.t - 0.2 });
    },
    "notch.pop"(b) {
      tl.to(IM(), { y: 110, scale: 0.95, duration: 0.3, ease: "power3.out" }, b.t)
        .to(IM(), { y: -6, scale: 0.6, duration: 0.55, ease: "bounce.out" }, b.t + 0.45);
      blink(IM(), b.t + 0.32);
    },
    "notch.session"(b) {
      tl.set("#islPj", { textContent: b.project || "" }, b.t); tl.set("#islAg", { textContent: b.agent || "" }, b.t);
      tl.to("#islMini", { opacity: 0, duration: 0.2 }, b.t);
      islTo("card", b.t, 0.7);
      tl.fromTo("#islHd", { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.35, ease: "power2.out" }, b.t + 0.35);
      islLayer("#islRows", b.t + 0.3);
      tl.to("#cam", { scale: 1.1, duration: 1.4, ease: "power2.inOut" }, b.t);
    },
    "notch.edit"(b) {
      const r = el("div", "ir", `<span class="m">Edit</span> ${esc(b.file)} <span class="g">+${b.add || 0}</span>${b.del ? ` <span class="r">−${b.del}</span>` : ""}`);
      $("#islRows").appendChild(r); islRows++;
      if (islRows > 4) tl.to("#islRows", { y: -(islRows - 4) * 52, duration: 0.3, ease: "power3.inOut" }, b.t - 0.1);
      tl.fromTo(r, { opacity: 0, x: -24 }, { opacity: 1, x: 0, duration: 0.32, ease: "back.out(1.6)" }, b.t);
      tl.fromTo(r, { backgroundColor: "rgba(183,156,255,.25)" }, { backgroundColor: "rgba(183,156,255,0)", duration: 0.8, immediateRender: false }, b.t + 0.1);
      blink(IM(), b.t + 0.15);
    },
    "notch.agent"(b) { A["mac.agent"](b); },
    "notch.ask"(b) {
      tl.set("#islCmd", { textContent: b.cmd || "" }, b.t);
      const box = $("#islBtns"); islOpts = (b.options || ["Deny", "Allow", "Always"]).map((o) => { const x = el("div", "ibtn" + (o === "Allow" ? " main" : ""), `${esc(o)}<i class="ring"></i>`); box.appendChild(x); return x; });
      if (islState !== "card") islTo("card", b.t - 0.2);
      islLayer("#islAsk", b.t);
      tl.to("#isl .gA", { opacity: 1, duration: 0.35 }, b.t);
      tl.to("#isl", { boxShadow: "0 0 90px rgba(240,160,32,.4)", duration: 0.35 }, b.t);
      tint(IM(), "amber", b.t);
      tl.fromTo("#isl", { scale: 1 }, { scale: 1.03, duration: 0.18, yoyo: true, repeat: 1, ease: "power2.out", immediateRender: false }, b.t);
      tl.fromTo(islOpts, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.2, stagger: 0.08, ease: "power2.out" }, b.t + 0.3);
    },
    "notch.hover"(b) {
      const i = Math.max(0, islOpts.findIndex((x) => x.textContent.trim() === b.button));
      const [x, y] = BTN(i);
      if (cur._shown) cursorTo(x, y, b.t - 0.3); else { cursorTo(x, y, b.t - 0.45, [x + 160, y + 260]); cur._shown = true; }
      islOpts.forEach((o, k) => tl.to(o, { boxShadow: k === i ? "0 0 0 3px rgba(255,255,255,.85)" : "0 0 0 0 rgba(255,255,255,0)", duration: 0.15 }, b.t - 0.05));
    },
    "notch.tap"(b) {
      const i = Math.max(0, islOpts.findIndex((x) => x.textContent.trim() === b.button)), o = islOpts[i];
      const [x, y] = BTN(i);
      if (cur._shown) cursorTo(x, y, b.t - 0.3); else { cursorTo(x, y, b.t - 0.45, [x + 160, y + 260]); cur._shown = true; }
      islOpts.forEach((p, k) => tl.to(p, { boxShadow: k === i ? "0 0 0 3px rgba(255,255,255,.85)" : "0 0 0 0 rgba(255,255,255,0)", duration: 0.12 }, b.t - 0.1));
      click(b.t);
      tl.to(o, { scale: 0.93, duration: 0.07 }, b.t).to(o, { scale: 1, duration: 0.12 }, b.t + 0.08);
      tl.to(o.querySelector(".ring"), { opacity: 1, duration: 0.05 }, b.t + 0.1).to(o.querySelector(".ring"), { opacity: 0, duration: 0.2 }, b.t + 0.3);
      tl.to(islOpts, { opacity: 0, duration: 0.2 }, b.t + 0.4);
      tl.fromTo("#islOk", { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.3, ease: "back.out(2)" }, b.t + 0.45);
      tl.to("#isl .gA", { opacity: 0, duration: 0.4 }, b.t + 0.45);
      tl.to("#isl", { boxShadow: "0 0 70px rgba(74,222,128,.3)", duration: 0.4 }, b.t + 0.45);
      tint(IM(), "base", b.t + 0.45);
      tl.to(cur, { opacity: 0, duration: 0.3 }, b.t + 0.7); cur._shown = false;
    },
    "notch.lines"(b) {
      islLayer("#islPass", b.t);
      b.items.forEach((s, i) => { const r = el("div", "ir", mark(s)); $("#islPass").appendChild(r);
        tl.fromTo(r, { opacity: 0, x: -20 }, { opacity: 1, x: 0, duration: 0.28, ease: "power3.out" }, b.t + i * (b.stagger ?? 0.18)); });
    },
    "notch.done"(b) {
      const r = el("div", "ir big", "✓ " + mark(b.text || "Готово")); $("#islPass").appendChild(r);
      tl.fromTo(r, { opacity: 0, scale: 0.7, transformOrigin: "0 50%" }, { opacity: 1, scale: 1, duration: 0.4, ease: "back.out(2.2)" }, b.t);
      tl.to("#isl .gG", { opacity: 1, duration: 0.35 }, b.t);
      tl.to("#isl", { boxShadow: "0 0 100px rgba(74,222,128,.45)", duration: 0.35 }, b.t);
      tint(IM(), "green", b.t);
      jump(IM(), b.t + 0.1, 40, 2);
      burst($("#deskW"), 50 + 66, 20 + 72 + 60, b.t + 0.15);
    },
    /* ----- app card and hero mascot ----- */
    "app.card"(b) {
      world("card", b.t); tl.set("#appName", { textContent: b.name || "" }, b.t);
      tl.fromTo("#appcard .icon", { y: -260, scale: 0.6, rotation: -10 }, { y: 0, scale: 1, rotation: 0, duration: 0.8, ease: "back.out(1.8)" }, b.t);
      tl.fromTo("#appName", { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.45, ease: "power3.out" }, b.t + 0.4);
      blink($("#appcard .mochi"), b.t + 0.9);
    },
    "app.sub"(b) { typeInto($("#appSub"), plain(b.text), b.t, span(b, 0.05)); },
    "mascot.show"(b) {
      world("hero", b.t);
      const m = $("#hero .hm");
      tl.fromTo(m, { y: 240, scale: 0.4 }, { y: 0, scale: 1, duration: 0.8, ease: "back.out(1.6)" }, b.t);
      tl.fromTo("#hero .halo", { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.9, ease: "power2.out" }, b.t + 0.1);
      blink(m, b.t + 0.9);
    },
    "mascot.name"(b) {
      tl.set("#heroTag", { textContent: b.text || "" }, b.t);
      tl.fromTo("#heroTag", { opacity: 0, scale: 0.5, rotation: -8 }, { opacity: 1, scale: 1, rotation: 0, duration: 0.45, ease: "back.out(2.4)" }, b.t);
    },
    "mascot.wave"(b) {
      const h = $("#hero .hm .hand");
      tl.fromTo(h, { opacity: 0, scale: 0.3 }, { opacity: 1, scale: 1, duration: 0.25, ease: "back.out(2)" }, b.t);
      for (let i = 0; i < 3; i++) tl.to(h, { rotation: i % 2 ? 0 : -32, duration: 0.18, ease: "sine.inOut" }, b.t + 0.25 + i * 0.18);
      tl.to("#hero .hm .eye", { scaleY: 0.25, duration: 0.12 }, b.t + 0.1).to("#hero .hm .eye", { scaleY: 1, duration: 0.15 }, b.t + 0.8);
    },
    /* ----- laptop ----- */
    "mac.open"(b) {
      world("mac", b.t);
      tl.fromTo("#laptop .lid", { y: 160, rotationX: -25 }, { y: 0, rotationX: 0, duration: 0.9, ease: "expo.out" }, b.t);
    },
    "mac.wake"(b) {
      tl.fromTo("#laptop .wall", { opacity: 0 }, { opacity: 1, duration: 0.5, ease: "power2.out" }, b.t);
      tl.fromTo("#laptop .lid", { boxShadow: "0 0 0 3px #3b3a41, 0 60px 120px rgba(0,0,0,.6)" }, { boxShadow: "0 0 0 3px #3b3a41, 0 0 120px var(--accent-ring)", duration: 0.6 }, b.t);
    },
    "mac.agent"(b) {
      const k = $("#laptop .pills").children.length, col = srcColor(b.name);
      const p = el("div", "pill", `<i style="background:${col}"></i>${esc(b.name)}`); $("#laptop .pills").appendChild(p);
      const w = el("div", "mw", `<div class="mb2">${DOTS}<span>${esc(b.name)}</span></div><i style="width:70%"></i><i style="width:52%;background:${col}"></i><i style="width:80%"></i><i style="width:40%"></i>`);
      const pos = [[40, 110], [290, 170], [470, 96]][k % 3]; w.style.left = pos[0] + "px"; w.style.top = pos[1] + "px"; $("#laptop .disp").appendChild(w);
      tl.fromTo(p, { opacity: 0, y: -20, scale: 0.7 }, { opacity: 1, y: 0, scale: 1, duration: 0.35, ease: "back.out(2.2)" }, b.t);
      tl.fromTo(w, { opacity: 0, y: 40, scale: 0.85 }, { opacity: 1, y: 0, scale: 1, duration: 0.45, ease: "expo.out" }, b.t + 0.05);
    },
    "mac.lock"(b) {
      tl.to(cur, { opacity: 0, duration: 0.1 }, b.t - 0.1);
      tl.fromTo("#deskLock", { opacity: 0 }, { opacity: 1, duration: 0.5, ease: "power2.out" }, b.t);
      tl.fromTo("#deskLock svg", { scale: 0.6, y: 20 }, { scale: 1, y: 0, duration: 0.5, ease: "back.out(2)" }, b.t + 0.1);
    },
    /* ----- release page + dock ----- */
    "release.open"(b) {
      tl.set("#relUrl", { textContent: `github.com/${(b.repo || "").replace(/\s/g, "")}/releases` }, b.t);
      tl.set("#relRepo", { innerHTML: esc(b.repo || "").replace(/\/\s*(\S+)$/, "/ <b>$1</b>") }, b.t);
      tl.set("#relTag", { textContent: b.title || `Coucou ${String(b.tag || "").replace(/^v/, "")}` }, b.t);
      tl.set("#relFile", { textContent: b.asset || "" }, b.t);
      world("rel", b.t);
      tl.fromTo("#rel .relw", { y: 80 }, { y: 0, duration: 0.7, ease: "expo.out" }, b.t);
      tl.fromTo("#dock", { y: 200 }, { y: 0, duration: 0.7, ease: "expo.out" }, b.t + 0.2);
    },
    "release.download"(b) {
      cursorTo(330, 520, b.t - 0.5, [760, 1000]); cur._shown = true;
      click(b.t);
      tl.to("#relAsset", { backgroundColor: "rgba(183,156,255,.16)", boxShadow: "inset 0 0 0 2px var(--accent-ring)", duration: 0.2 }, b.t);
      tl.fromTo("#relAsset .prog i", { scaleX: 0 }, { scaleX: 1, duration: 0.8, ease: "power2.inOut" }, b.t + 0.1);
      tl.fromTo("#dockApp", { opacity: 0, y: -420, x: -120, scale: 0.6 }, { opacity: 1, y: 0, x: 0, scale: 1, duration: 0.6, ease: "back.out(1.4)" }, b.t + 0.75);
      tl.to(cur, { x: 812, y: 1030, duration: 0.6, ease: "power3.inOut" }, b.t + 0.9);
    },
    "release.launch"(b) {
      click(b.t);
      for (let i = 0; i < 2; i++) tl.to("#dockApp", { y: -46, duration: 0.2, ease: "power2.out" }, b.t + i * 0.42).to("#dockApp", { y: 0, duration: 0.2, ease: "power2.in" }, b.t + 0.2 + i * 0.42);
      tl.to(cur, { opacity: 0, duration: 0.2 }, b.t + 0.6); cur._shown = false;
      blink($("#dockApp .mochi"), b.t + 0.3);
    },
    /* ----- browser window with a form ----- */
    "site.open"(b) {
      tl.set("#siteTitle", { textContent: b.title || "" }, b.t); tl.set("#siteH", { textContent: b.heading || "" }, b.t); tl.set("#siteBtn", { textContent: b.button || b.heading || "" }, b.t);
      if (termOpen) tl.to("#term", { x: -40, y: 70, scale: 0.6, duration: 0.9, ease: "expo.inOut" }, b.t - 0.3);
      tl.fromTo("#site", { opacity: 0, x: 300 }, { opacity: 1, x: 0, duration: 0.8, ease: "expo.out" }, b.t);
    },
    "site.fill"(b) { tl.fromTo("#site .fl", { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.3, stagger: 0.2, ease: "back.out(1.6)" }, b.t); tl.fromTo("#siteBtn", { opacity: 0 }, { opacity: 1, duration: 0.3 }, b.t + 0.6); },
    "site.ready"(b) { tl.to("#siteBtn", { backgroundColor: "var(--accent)", color: "#fff", boxShadow: "0 0 50px var(--accent-ring)", duration: 0.35 }, b.t); },
    /* ----- iPhone lock screen ----- */
    "lock.open"(b) {
      if (b.time) tl.set("#lockTime", { textContent: b.time }, b.t);
      world("lock", b.t);
      tl.fromTo("#lockph", { y: 300 }, { y: 0, duration: 0.8, ease: "expo.out", immediateRender: false }, b.t);
    },
    "lock.activity"(b) {
      tl.set("#actApp", { textContent: b.app || "" }, b.t); tl.set("#actTitle", { textContent: b.title || "" }, b.t); tl.set("#actCmd", { textContent: b.cmd || "" }, b.t);
      tl.set("#actDone", { textContent: "" }, b.t);
      const box = $("#actBtns"); (b.actions || ["Deny", "Allow"]).forEach((o, i, arr) => box.appendChild(el("div", "btn" + (i === arr.length - 1 ? " main" : ""), `${esc(o)}<i class="ring"></i>`)));
      tl.fromTo("#act", { opacity: 0, y: 220, scale: 0.9 }, { opacity: 1, y: 0, scale: 1, duration: 0.6, ease: "back.out(1.5)" }, b.t);
      tl.to("#act .gA", { opacity: 1, duration: 0.4 }, b.t + 0.3);
      tint($("#act .am"), "amber", b.t + 0.3);
      tl.fromTo("#actBtns .btn", { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.2, stagger: 0.1 }, b.t + 0.4);
      tl.to("#lockph", { scale: 1.05, duration: 1, ease: "power2.inOut", transformOrigin: "50% 75%" }, b.t + 0.2);
    },
    "lock.tap"(b) {
      const btns = [...$("#actBtns").children], target = btns.find((x) => x.textContent.trim() === b.button) || btns[btns.length - 1];
      const [cx, cy] = centerIn(target, $("#lockph .lscr")), tx = cx - 37, ty = cy - 37; // #ltap is 74 px, inside .lscr
      tl.fromTo("#ltap", { x: tx + 120, y: ty + 260, opacity: 0, scale: 1.2 }, { x: tx, y: ty, opacity: 1, scale: 1, duration: 0.4, ease: "power3.out" }, b.t - 0.42);
      tl.to("#ltap", { scale: 0.8, duration: 0.08 }, b.t).to("#ltap", { scale: 1, opacity: 0, duration: 0.3 }, b.t + 0.2);
      tl.to(target, { scale: 0.95, duration: 0.06 }, b.t).to(target, { scale: 1, duration: 0.1 }, b.t + 0.15);
      tl.to(target.querySelector(".ring"), { opacity: 1, duration: 0.04 }, b.t + 0.15).to(target.querySelector(".ring"), { opacity: 0, duration: 0.15 }, b.t + 0.3);
    },
    "lock.faceid"(b) {
      tl.fromTo("#fid", { opacity: 0, scale: 0.7 }, { opacity: 1, scale: 1, duration: 0.3, ease: "back.out(2)" }, b.t - 0.1);
      tl.fromTo("#fid .fg", { scale: 1, transformOrigin: "50% 50%" }, { scale: 0.9, duration: 0.25, yoyo: true, repeat: 1, ease: "sine.inOut" }, b.t + 0.2);
      tl.to("#fid .fg", { opacity: 0, duration: 0.15 }, b.t + 0.75);
      tl.fromTo("#fid .ck", { strokeDashoffset: 90 }, { strokeDashoffset: 0, duration: 0.35, ease: "power2.out" }, b.t + 0.8);
      tl.to("#fid", { opacity: 0, scale: 0.9, duration: 0.3, ease: "power2.in" }, b.t + 1.5);
    },
    "lock.done"(b) {
      tl.set("#actDone", { innerHTML: "✓ " + mark(b.text || "Готово") }, b.t);
      if (b.title) tl.set("#actTitle", { textContent: b.title, color: "var(--green)" }, b.t);
      tl.to("#act .gA", { opacity: 0, duration: 0.3 }, b.t); tl.to("#act .gG", { opacity: 1, duration: 0.3 }, b.t);
      tl.to("#actBtns", { opacity: 0, duration: 0.2 }, b.t);
      tl.fromTo("#actDone", { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.35, ease: "back.out(2)" }, b.t + 0.1);
      tint($("#act .am"), "green", b.t);
      jump($("#act .am"), b.t + 0.15, 26, 2);
    },
    "term.clear"(b) {
      tl.set([...tbody.children], { display: "none" }, b.t); tl.set(tbody, { y: 0 }, b.t); rows = 0;
    },
    "term.away"(b) { tl.to("#term", { opacity: 0.22, y: "+=80", duration: 0.6, ease: "power2.inOut" }, b.t); },
  });

  for (const b of X.beats) {
    const f = A[b.do];
    if (!f) throw new Error("unknown action " + b.do);
    f(b);
  }
  tl.to("#fade", { opacity: 1, duration: 0.7, ease: "power1.in" }, END - 0.7);

  window.__timelines = window.__timelines || {};
  window.__timelines[X.id] = tl;
})();
