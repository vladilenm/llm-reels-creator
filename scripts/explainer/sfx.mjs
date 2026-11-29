#!/usr/bin/env node
// SFX bed from the plan: every beat gets the sound of its action, from the brand library (brand/sfx).
//
//   node scripts/explainer/sfx.mjs <project>     reads BEATS.json (assemble.mjs) → assets/audio/sfx.wav
//
// Opening: the brand «вжух» (brand/sfx/open.json, chosen), its peak on the end of the 0.5 s fly-in.
// Leading silence of every sample is trimmed so the hit lands on the frame. Level is set later by the
// <audio data-volume> (SCENES.sfx.volume, default 0.45 ≈ −7 dB).
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { resolve, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const proj = resolve(process.argv[2] || ".");
const beats = JSON.parse(readFileSync(join(proj, "BEATS.json"), "utf8"));
const S = JSON.parse(readFileSync(join(proj, "SCENES.json"), "utf8"));
const words = JSON.parse(readFileSync(join(proj, "assets/voice/voice.words.json"), "utf8")).words;
const END = +(words[words.length - 1].end + (S.tail ?? 1.8)).toFixed(2);

const libDir = (k) => join(ROOT, "brand/sfx/library", k);
const lib = (k, n = 0) => { const d = libDir(k); if (!existsSync(d)) return null; const f = readdirSync(d).filter((x) => /\.(mp3|wav)$/.test(x)).sort(); return f.length ? join(d, f[n % f.length]) : null; };
const kit = (k) => { const f = join(ROOT, "brand/sfx", k + ".wav"); return existsSync(f) ? f : null; };
const openJson = JSON.parse(readFileSync(join(ROOT, "brand/sfx/open.json"), "utf8"));
const OPEN = join(ROOT, openJson.candidates[openJson.chosen].file);
const dur = (f) => +spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f], { encoding: "utf8" }).stdout;

const ev = [];
const add = (t, file, gain = 0.5, rate = 1, endAt = false) => { if (file && t >= 0 && t < END) ev.push({ t, file, gain, rate, endAt }); };
add(0.5, OPEN, 0.7, 1, true);
let pop = 0, feed = 0;
const P = () => 1 + ((pop++ % 6) * 0.06);
const SOUND = {
  "term.open": (b) => add(b.t, lib("whoosh_small"), 0.35),
  "term.type": (b) => add(b.t + 0.1, lib("keyboard"), 0.16),
  "term.line": (b) => add(b.t, lib("click_tick"), 0.14, 1.3),
  "term.lines": (b) => (b.items || []).forEach((_, i) => add(b.t + i * (b.stagger ?? 0.22), lib("click_tick"), 0.16, 1.2 + i * 0.05)),
  "term.permission": (b) => { add(b.t, lib("glass"), 0.3); add(b.t, lib("subdrop", 1), 0.3, 1.3); },
  "term.select": (b) => add(b.t, kit("click"), 0.5),
  "chip.show": (b) => add(b.t, kit("pop"), 0.35, P()),
  "chip.timer": (b) => { for (let i = 0; i < 8; i++) add(b.t + i * 0.3, lib("click_tick"), 0.14, 1.4); },
  "phone.open": (b) => add(b.t, lib("whoosh"), 0.45),
  "phone.push": (b) => { add(b.t, lib("whoosh_small"), 0.3, 1.2); add(b.t + 0.3, b.kind === "ok" ? kit("chime") : kit("pop"), 0.45, 1); },
  "phone.tap": (b) => add(b.t, kit("click"), 0.6),
  "phone.type": (b) => add(b.t, lib("keyboard", 1), 0.15),
  "phone.send": (b) => add(b.t, lib("whoosh_small", 1), 0.3, 1.4),
  "label.show": (b) => add(b.t, kit("pop"), 0.3, P()),
  "settings.open": (b) => add(b.t - 0.3, lib("whoosh_big"), 0.5),
  "settings.toggle": (b) => { add(b.t, kit("click"), 0.6); add(b.t + 0.1, kit("chime"), 0.35); },
  "chat.open": (b) => add(b.t, lib("whoosh_small"), 0.35),
  "chat.reset": (b) => { add(b.t, lib("click_tick"), 0.5, 1.4); add(b.t + 0.03, lib("glass"), 0.25, 1.6); add(b.t, lib("whoosh_small", 1), 0.3, 1.3); },
  "chat.say": (b) => add(b.t + 0.1, lib("keyboard"), 0.16),
  "chat.bubble": (b) => add(b.t, kit("pop"), 0.4, P()),
  "chat.tool": (b) => add(b.t, lib("click_tick"), 0.3, 1.1),
  "chat.cite": (b) => add(b.t, kit("pop"), 0.35, P()),
  "chat.answer": (b) => add(b.t + 0.15, lib("keyboard", 1), 0.14),
  "hub.open": (b) => add(b.t, lib("whoosh_big"), 0.45),
  "hub.orbit": (b) => add(b.t, lib("whoosh"), 0.3, 0.9),
  "hub.feed": (b) => { add(b.t - 0.1, lib("whoosh_small", feed % 2), 0.22, 1.2); add(b.t + 0.6, kit("pop"), 0.45, 1 + (feed++) * 0.07); },
  "hub.count": (b) => { for (let k = 0; k < 10; k++) add(b.t + (b.dur ?? 1.4) * (1 - Math.pow(1 - k / 10, 2)), lib("click_tick"), 0.18, 1.5); },
  "hub.dock": (b) => add(b.t - 0.2, lib("whoosh"), 0.35),
  "hub.link": (b) => add(b.t, lib("glass"), 0.25, 1.3),
  "hub.pulse": (b) => add(b.t, lib("whoosh_small"), 0.3, 1.5),
  "stage.clear": (b) => add(b.t - 0.3, lib("whoosh_small", 1), 0.3, 0.9),
  "list.open": (b) => add(b.t - 0.3, lib("whoosh_big"), 0.45),
  "list.strike": (b) => { add(b.t - 0.1, kit("pop"), 0.35, 0.9); add(b.t + 0.35, lib("subdrop"), 0.45, 1.3); },
  "list.badge": (b) => add(b.t, kit("pop"), 0.5, P()),
  "cam.punch": (b) => add(b.t, lib("subdrop"), 0.6),
  "cam.whip": (b) => add(b.t - 0.2, lib("whoosh"), 0.55),
  "cam.dive": (b) => { add(b.t - 0.55, lib("whoosh_big"), 0.55); },
  "fx.hero": (b) => { add(b.t - 0.08, kit("hit"), 0.8); if (b.riser) add(b.t, lib("riser"), 0.45, 1, true); },
  "fx.flash": (b) => add(b.t, kit("hit"), 0.6),
  "fx.glitch": (b) => { add(b.t, lib("click_tick"), 0.45, 1.5); add(b.t + 0.03, lib("glass"), 0.2, 1.7); },
  "fx.sweep": (b) => add(b.t, lib("whoosh_small"), 0.2, 1.1),
  "fx.count": (b) => { for (let k = 0; k < 10; k++) add(b.t + (b.dur ?? 1.1) * (1 - Math.pow(1 - k / 10, 2)), lib("click_tick"), 0.2, 1.5); add(b.t + (b.dur ?? 1.1) - 0.15, kit("chime"), 0.45); },
  // docs world
  "repo.open": (b) => add(b.t + 0.1, lib("whoosh_small"), 0.35),
  "repo.rows": (b) => add(b.t, lib("whoosh_small", 1), 0.2, 1.3),
  "repo.sticker": (b) => { add(b.t, kit("hit"), 0.45); add(b.t, kit("pop"), 0.35, 0.8); },
  "badge.drop": (b) => (b.items || []).forEach((_, i) => add(b.t + i * (b.stagger ?? 0.12) + 0.3, kit("pop"), 0.32, 0.9 + i * 0.07)),
  "badge.row": (b) => add(b.t - 0.3, lib("whoosh"), 0.35),
  "star.show": (b) => { add(b.t, lib("whoosh_small"), 0.3); add(b.t + 0.35, kit("chime"), 0.35); },
  "star.count": (b) => { for (let k = 0; k < 10; k++) add(b.t + (b.dur ?? 1) * (1 - Math.pow(1 - k / 10, 2)), lib("click_tick"), 0.18, 1.5); },
  "book.row": (b) => (b.items || []).forEach((_, i) => add(b.t + i * 0.1 + 0.2, lib("click_tick"), 0.25, 0.9 + i * 0.05)),
  "doc.open": (b) => add(b.t - 0.1, lib("whoosh"), 0.4),
  "doc.tabs": (b) => { for (let i = 0; i < (b.n || 8); i++) add(b.t + i * 0.05 + 0.1, lib("click_tick"), 0.14, 1.3 + i * 0.03); },
  "doc.traps": (b) => { add(b.t, lib("whoosh_small"), 0.3); add(b.t + 0.6, lib("subdrop"), 0.35, 1.2); },
  "doc.plan": (b) => { add(b.t, lib("whoosh_small", 1), 0.3); (b.checks || []).forEach((_, i) => add(b.t + 0.85 + i * (b.stagger ?? 0.3), kit("click"), 0.4)); },
  "quiz.fan": (b) => { add(b.t - 0.3, lib("whoosh_big"), 0.4); for (let k = 0; k < 8; k++) add(b.t + (b.delay ?? 0) + (b.dur ?? 0.9) * (1 - Math.pow(1 - k / 8, 2)), lib("click_tick"), 0.16, 1.5); },
  "quiz.open": (b) => add(b.t, lib("whoosh"), 0.35),
  "quiz.correct": (b) => { add(b.t, kit("click"), 0.45); add(b.t + 0.1, kit("chime"), 0.4); },
  "quiz.timer": (b) => { add(b.t + 0.3, kit("hit"), 0.3); for (let i = 0; i < 6; i++) add(b.t + 0.5 + i * 0.3, lib("click_tick"), 0.13, 1.4); },
  "score.show": (b) => { add(b.t, lib("whoosh_small"), 0.3); add(b.t + 0.35, kit("pop"), 0.4); },
  "paper.fan": (b) => add(b.t - 0.1, lib("whoosh"), 0.35, 1.1),
  "paper.open": (b) => add(b.t, lib("whoosh_small", 1), 0.3, 0.9),
  "tablet.open": (b) => { add(b.t, lib("whoosh_small"), 0.3); add(b.t + 0.4, kit("pop"), 0.35); },
  "cal.open": (b) => add(b.t, lib("whoosh"), 0.35),
  "cal.flip": (b) => { add(b.t - 0.1, lib("whoosh_small", 1), 0.3, 1.3); add(b.t + 0.15, kit("hit"), 0.45); (b.tags || []).forEach((_, j) => add(b.t + 0.5 + j * 0.14, kit("pop"), 0.3, 1 + j * 0.08)); },
  "link.card": (b) => add(b.t, lib("whoosh"), 0.4),
  "link.hint": (b) => add(b.t, kit("pop"), 0.45),
  "fx.pill": (b) => { add(b.t + 0.05, kit("pop"), 0.6, 0.8 + (pop++ % 4) * 0.12); add(b.t + 0.05, lib("subdrop", 1), 0.3, 1.4); },
};
for (const b of beats) (SOUND[b.do] || (() => {}))(b);
for (const x of S.sfx?.extra || []) add(x.t, x.kind in { hit: 1, pop: 1, click: 1, chime: 1 } ? kit(x.kind) : lib(x.kind), x.gain ?? 0.5, x.rate ?? 1, !!x.endAt);

const args = ["-v", "error", "-y"], fl = [];
ev.forEach((e, i) => {
  args.push("-i", e.file);
  const lead = e.endAt ? Math.max(0, e.t - dur(e.file) / e.rate) : e.t;
  const pitch = e.rate !== 1 ? `asetrate=44100*${e.rate},aresample=48000,` : "aresample=48000,";
  const trim = e.endAt ? "" : "silenceremove=start_periods=1:start_threshold=-45dB,";
  const ms = Math.round(lead * 1000);
  fl.push(`[${i}:a]aformat=channel_layouts=stereo,${trim}${pitch}volume=${e.gain},adelay=${ms}|${ms}[a${i}]`);
});
fl.push(ev.map((_, i) => `[a${i}]`).join("") + `amix=inputs=${ev.length}:normalize=0,atrim=0:${END},apad=whole_dur=${END},alimiter=limit=0.9[out]`);
args.push("-filter_complex", fl.join(";"), "-map", "[out]", "-ar", "48000", join(proj, "assets/audio/sfx.wav"));
const r = spawnSync("ffmpeg", args, { encoding: "utf8", maxBuffer: 64 << 20 });
if (r.status) { console.error(r.stderr.slice(-1500)); process.exit(1); }
console.log(JSON.stringify({ sfx: join(proj, "assets/audio/sfx.wav"), events: ev.length, end: END }));
