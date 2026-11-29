#!/usr/bin/env node
// Build index.html for an animated explainer from SCENES.json + the voice's word timings.
//
//   node scripts/explainer/assemble.mjs <project> [--words assets/voice/voice.words.json]
//
// SCENES.json (see .claude/skills/animated-explainer/references/scenes-format.md):
//   { id, palette, text, captions: { replace: { "Клод Код,": "Claude Code," } }, voice: {…}, music: {…}, tail,
//     beats: [ { at: "фраза из текста" | seconds, offset, until: "фраза", do: "term.type", …args } ] }
// Each beat's `at` is a phrase of the spoken text; it resolves to the start of its first word (+offset).
// Phrases are searched forward from the previous beat, so list beats in speech order.
// Writes: index.html, meta.json, assets/lib (world.js), assets/fonts, assets/gsap.min.js, BEATS.json (resolved times).

import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync } from "node:fs";
import { resolve, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const LIB = join(ROOT, "scripts/explainer/lib");
const args = process.argv.slice(2);
const proj = resolve(args[0] || ".");
const wordsPath = args.includes("--words") ? resolve(proj, args[args.indexOf("--words") + 1]) : join(proj, "assets/voice/voice.words.json");
const S = JSON.parse(readFileSync(join(proj, "SCENES.json"), "utf8"));
const fail = (m) => { console.error("assemble: " + m); process.exit(1); };

/* ---------- words → caption tokens ---------- */
const norm = (s) => s.toLowerCase().replace(/ё/g, "е").replace(/[^\p{L}\p{N}]/gu, "");
const raw = JSON.parse(readFileSync(wordsPath, "utf8")).words.filter((w) => (w.type ?? "word") === "word" && norm(w.text) !== "");
const W = raw.map((w) => ({ w: w.text, s: +(+w.start).toFixed(3), e: +(+w.end).toFixed(3), k: norm(w.text) }));
for (const [from, to] of Object.entries(S.captions?.replace || {})) {
  const f = from.split(/\s+/).map(norm), t = to.split(/\s+/);
  if (f.length !== t.length) fail(`captions.replace "${from}" → "${to}": same number of words required`);
  for (let i = 0; i + f.length <= W.length; i++)
    if (f.every((x, j) => W[i + j].k === x)) t.forEach((x, j) => { W[i + j].w = x; W[i + j].k2 = norm(x); });
}

/* ---------- anchors ---------- */
let cursor = 0;
function find(phrase, from) {
  const p = phrase.split(/\s+/).map(norm).filter(Boolean);
  const hit = (i) => p.every((x, j) => W[i + j] && (W[i + j].k === x || W[i + j].k2 === x));
  for (let i = from; i < W.length; i++) if (hit(i)) return i;
  for (let i = 0; i < from; i++) if (hit(i)) return i;
  return -1;
}
const beats = S.beats.map((b, n) => {
  const { at, offset = 0, until, ...rest } = b;
  let t, idx = null;
  if (typeof at === "number") t = at;
  else { idx = find(at, cursor); if (idx < 0) fail(`beat ${n + 1} (${b.do}): phrase not found in the voice: "${at}"`); t = W[idx].s; cursor = idx; }
  const out = { ...rest, t: +(t + offset).toFixed(3), anchor: at };
  if (until != null) {
    if (typeof until === "number") out.until = until;
    else { const j = find(until, idx ?? cursor); if (j < 0) fail(`beat ${n + 1}: until-phrase not found: "${until}"`); out.until = W[j].s; }
  }
  return out;
}).sort((a, b) => a.t - b.t);

// look v2: camera and FX actions go to lib/look.js; everything else stays with world.js
const LOOK = S.look === "v2";
const isLook = (d) => /^(cam\.(punch|whip|dive|tilt)|fx\.)/.test(d);
const fxBeats = LOOK ? beats.filter((b) => isLook(b.do)) : [];
if (!LOOK && beats.some((b) => isLook(b.do))) fail(`actions ${[...new Set(beats.filter((b) => isLook(b.do)).map((b) => b.do))].join(", ")} need "look": "v2"`);
const lastWord = W[W.length - 1];
const END = +(lastWord.e + (S.tail ?? 1.8)).toFixed(2);
const settings = beats.find((b) => b.do === "settings.open" || b.do === "list.open"); // the final layer, whichever comes
const stageEnd = settings && S.look !== "v2" ? +(settings.t + 0.5).toFixed(2) : END; // look v2: its FX layer lives on the stage to the end

/* ---------- palette ---------- */
const brand = readFileSync(join(ROOT, "brand/brand.md"), "utf8");
const tokens = JSON.parse(brand.match(/```json\n([\s\S]*?)\n```/)[1]);
const pal = tokens.palettes[S.palette || tokens.palette_default] || fail(`palette ${S.palette} not in brand.md`);
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgba = (h, a) => `rgba(${hex(h).join(",")},${a})`;
const mix = (h1, h2, k) => "#" + hex(h1).map((v, i) => Math.round(v + (hex(h2)[i] - v) * k).toString(16).padStart(2, "0")).join("");
const vars = {
  "--bg": pal.background, "--ink": pal.ink, "--accent": pal.accent, "--accent-light": pal.accent_light,
  "--glow-strong": mix(pal.glow, pal.accent, 0.12), "--glow-soft": rgba(pal.glow, 0.55), "--line": rgba(pal.accent, 0.3),
  "--accent-ring": rgba(pal.accent_light, 0.35), "--win": "#111014", "--bar": "#1A191F", "--push": "#26232D",
};

/* ---------- assets ---------- */
mkdirSync(join(proj, "assets/fonts"), { recursive: true });
for (const f of ["GolosText-Variable.ttf", "IBMPlexMono-Regular.ttf", "IBMPlexMono-Medium.ttf"]) copyFileSync(join(ROOT, "brand/fonts", f), join(proj, "assets/fonts", f));
if (!existsSync(join(proj, "assets/gsap.min.js"))) copyFileSync(join(ROOT, "node_modules/gsap/dist/gsap.min.js"), join(proj, "assets/gsap.min.js"));
const css = (readFileSync(join(LIB, "world.css"), "utf8") + (LOOK ? "\n" + readFileSync(join(LIB, "look.css"), "utf8") : "")).replace(/url\(\.\.\/fonts\//g, "url(assets/fonts/");
const js = readFileSync(join(LIB, "world.js"), "utf8") + (LOOK ? "\n" + readFileSync(join(LIB, "look.js"), "utf8") : "");
const hasSfx = LOOK || existsSync(join(proj, "assets/audio/sfx.wav")); // look v2: run.mjs writes sfx.wav after the build
const hasMusic = existsSync(join(proj, "assets/audio/music.wav"));
const voiceDur = +(lastWord.e + 0.1).toFixed(2);
const id = S.id || "main";
const plan = { id, end: END, words: W.map(({ w, s, e }) => ({ w, s, e })), beats: beats.filter((b) => !LOOK || !isLook(b.do)), fx: fxBeats, look: LOOK ? "v2" : undefined };

const html = `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<title>${(S.title || "explainer").replace(/</g, "")}</title>
<script src="assets/gsap.min.js"></script>
<style>
:root { ${Object.entries(vars).map(([k, v]) => `${k}: ${v};`).join(" ")} }
${css}
</style>
</head>
<body>
${LOOK ? `<svg width="0" height="0" style="position:absolute"><filter id="mblur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur id="mb" stdDeviation="0 0"/></filter><filter id="noise"><feTurbulence id="turb" type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="1"/></filter></svg>\n` : ""}<div id="root" data-composition-id="${id}" data-start="0" data-duration="${END}" data-width="1080" data-height="1920">
  <audio id="voice" src="assets/audio/voice.wav" data-start="0" data-duration="${voiceDur}" data-track-index="10" data-volume="1"></audio>
${hasSfx ? `  <audio id="sfx" src="assets/audio/sfx.wav" data-start="0" data-duration="${END}" data-track-index="12" data-volume="${S.sfx?.volume ?? 0.45}"></audio>\n` : ""}${hasMusic ? `  <audio id="music" src="assets/audio/music.wav" data-start="0" data-duration="${END}" data-track-index="11" data-volume="1"></audio>\n` : ""}
  <div id="bg" class="clip" data-start="0" data-duration="${END}" data-track-index="0">
    ${LOOK ? `<div id="back"></div><div id="leak"></div>` : ""}<div id="planeWrap"><div id="plane"></div></div><div id="vignette"></div>
  </div>

  <div id="stage" class="clip" data-start="0" data-duration="${stageEnd}" data-track-index="1">
    <div id="cam">
      <div id="chip"><span id="chipIcon"></span><span id="chipText"></span><b id="chipTime"></b></div>
      <div id="term" class="win">
        <div class="bar"><i class="d" style="background:#FF5F57"></i><i class="d" style="background:#FEBC2E"></i><i class="d" style="background:#28C840"></i><span class="t" id="termTitle">terminal</span></div>
        <div id="tview"><div id="tbody"></div></div>
      </div>
      <div id="chat" class="win">
        <div class="bar"><i class="d" style="background:#FF5F57"></i><i class="d" style="background:#FEBC2E"></i><i class="d" style="background:#28C840"></i><span class="t" id="chatTitle">chat</span></div>
        <div id="cbody"></div>
      </div>
      <div id="hub"><div id="orbit"></div><div id="core"><div id="coreTitle"></div><div id="coreSub"></div><div id="coreCount"></div></div></div>
      <div id="mcpLine"></div><div id="mcpLabel"></div><div id="mcpPulse"></div>
      <div id="phone"><div id="screen">
        <div id="island"></div><div id="sbar"><span>9:41</span><span>●●● ▮</span></div>
        <div id="phead"><div class="n" id="pTitle"></div><div class="s"><i></i><span id="pStatus"></span></div></div>
        <div id="plog"></div>
        <div id="pinput"><span id="pplace">Сообщение…</span><span id="ptext"></span><span id="psend"></span></div>
        <div id="tap"></div>
      </div></div>
    </div>
  </div>
${settings ? `
  <div id="end" class="clip" data-start="${+(settings.t - 0.3).toFixed(2)}" data-duration="${+(END - settings.t + 0.3).toFixed(2)}" data-track-index="2">
    <div id="cfg" class="win">
      <div class="bar"><i class="d" style="background:#FF5F57"></i><i class="d" style="background:#FEBC2E"></i><i class="d" style="background:#28C840"></i><span class="t" id="cfgTitle"></span></div>
      <div id="cfgCmd"><span class="v">› </span><span id="cfgCmdText"></span></div>
    </div>
    <div id="list"><div class="badges"></div></div>
  </div>
` : ""}
  <div id="caps" class="clip" data-start="0" data-duration="${END}" data-track-index="3">${LOOK ? `<div id="capBand"></div>` : ""}<div id="capLine"></div></div>${LOOK ? `\n  <svg id="grain" width="1080" height="1920"><rect width="1080" height="1920" filter="url(#noise)"/></svg>` : ""}
  <div id="fade"></div>
</div>
<script>
window.EXPLAINER = ${JSON.stringify(plan)};
</script>
<script>
${js}
</script>
</body>
</html>
`;
writeFileSync(join(proj, "index.html"), html);
writeFileSync(join(proj, "meta.json"), JSON.stringify({ id, name: proj.split("/").pop(), width: 1080, height: 1920, fps: 30 }, null, 2) + "\n");
writeFileSync(join(proj, "BEATS.json"), JSON.stringify(beats, null, 1)); // full beats: the SFX pass reads their args
console.log(JSON.stringify({ index: join(proj, "index.html"), end: END, beats: beats.length, words: W.length, palette: S.palette || tokens.palette_default }));
