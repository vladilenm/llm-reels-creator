#!/usr/bin/env node
// The automatic half of the animated-explainer cycle: SCENES.json → voice → music → index.html → check → preview.
//
//   node scripts/explainer/run.mjs <project> [--stages voice,music,build,check,preview] [--final]
//
// voice   SCENES.text → TTS (ElevenLabs with word timings; OpenAI + transcription as fallback) → assets/audio/voice.wav,
//         assets/voice/voice.words.json. Cached by text + voice settings: an unchanged text makes no paid call.
// music   brand/music/<SCENES.music.file> from SCENES.music.start, faded, ducked under the voice → assets/audio/music.wav.
// build   scripts/explainer/assemble.mjs → index.html, BEATS.json.
// check   hyperframes lint (errors stop the run).
// preview hyperframes render --quality draft → renders/preview-vN.mp4 + renders/preview-vN-beats.jpg (a frame per beat).
// --final renders renders/final.mp4 at delivery quality instead of a preview.

import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, copyFileSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const a = process.argv.slice(2);
const proj = resolve(a[0] || ".");
const stages = (a.includes("--stages") ? a[a.indexOf("--stages") + 1] : "voice,music,build,sfx,check,preview").split(",");
const final = a.includes("--final");
const S = JSON.parse(readFileSync(join(proj, "SCENES.json"), "utf8"));
const log = (m) => console.log(`[explainer] ${m}`);
const sh = (cmd, args, opts = {}) => {
  const r = spawnSync(cmd, args, { encoding: "utf8", cwd: opts.cwd || ROOT, maxBuffer: 64 << 20 });
  if (r.status !== 0 && !opts.allowFail) { console.error(r.stdout?.slice(-2000), r.stderr?.slice(-2000)); throw new Error(`${cmd} ${args.slice(0, 3).join(" ")} failed`); }
  return r;
};
const ff = (args) => sh("ffmpeg", ["-v", "error", "-y", ...args]);
const dur = (f) => +sh("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).stdout.trim();
const lufs = (f) => (sh("ffmpeg", ["-hide_banner", "-i", f, "-af", "ebur128=framelog=quiet", "-f", "null", "-"]).stderr.match(/I:\s+(-?[\d.]+) LUFS/g) || []).pop();

mkdirSync(join(proj, "assets/voice"), { recursive: true });
mkdirSync(join(proj, "assets/audio"), { recursive: true });
mkdirSync(join(proj, "renders"), { recursive: true });

/* ---------- voice ---------- */
if (stages.includes("voice")) {
  const v = S.voice || {};
  const txt = join(proj, "assets/voice/voice.txt");
  writeFileSync(txt, S.text.trim() + "\n");
  const mp3 = join(proj, "assets/voice/voice.mp3");
  const tts = [join(ROOT, "scripts/explainer/tts.mjs"), txt, "--out", mp3, "--provider", v.provider || "elevenlabs"];
  if (v.voice) tts.push("--voice", v.voice);
  if (v.model) tts.push("--model", v.model);
  if (v.seed != null) tts.push("--seed", String(v.seed));
  if (v.stability != null) tts.push("--stability", String(v.stability));
  if (v.style != null) tts.push("--style", String(v.style));
  const r = sh("node", tts); log("voice: " + r.stdout.trim().split("\n").pop());
  const words = join(proj, "assets/voice/voice.words.json");
  if ((v.provider || "elevenlabs") === "openai") {
    // OpenAI gives no timings: shorten its long pauses, then transcribe without the style prompt (it loops on clean TTS).
    const tight = join(proj, "assets/voice/voice-tight.wav");
    sh("node", [join(ROOT, "scripts/explainer/tighten.mjs"), mp3, "--out", tight]);
    sh("node", [join(ROOT, "scripts/ru/transcribe.mjs"), tight, "--out", join(proj, "assets/voice/voice.raw.json"), "--language", "auto"]);
    sh("node", [join(ROOT, "scripts/ru/normalize-transcript.mjs"), join(proj, "assets/voice/voice.raw.json"), "--out", words]);
    copyFileSync(tight, mp3.replace(/\.mp3$/, "-src.wav"));
    ff(["-i", tight, "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-ar", "48000", join(proj, "assets/audio/voice.wav")]);
  } else {
    ff(["-i", mp3, "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-ar", "48000", join(proj, "assets/audio/voice.wav")]);
  }
  log(`voice: ${dur(join(proj, "assets/audio/voice.wav")).toFixed(2)} s, ${lufs(join(proj, "assets/audio/voice.wav"))}`);
}

/* ---------- music ---------- */
const wordsJson = () => JSON.parse(readFileSync(join(proj, "assets/voice/voice.words.json"), "utf8")).words.filter((w) => (w.type ?? "word") === "word");
if (stages.includes("music") && S.music?.file) {
  const src = join(ROOT, "brand/music", S.music.file);
  if (!existsSync(src)) throw new Error(`music: ${src} not found`);
  const ws = wordsJson(), END = +(ws[ws.length - 1].end + (S.tail ?? 1.8)).toFixed(2);
  const vol = S.music.volume ?? 0.32;
  ff(["-ss", String(S.music.start ?? 0), "-t", String(END), "-i", src, "-i", join(proj, "assets/audio/voice.wav"), "-filter_complex",
    `[0:a]aformat=sample_rates=48000:channel_layouts=stereo,afade=t=in:d=0.8,afade=t=out:st=${(END - 1.4).toFixed(2)}:d=1.4,volume=${vol}[m];` +
    `[1:a]aformat=sample_rates=48000:channel_layouts=stereo,apad=whole_dur=${END},volume=0.5[v];` +
    `[m][v]sidechaincompress=threshold=0.03:ratio=6:attack=40:release=450:makeup=1,volume=-1.5dB[out]`,
    "-map", "[out]", "-ar", "48000", join(proj, "assets/audio/music.wav")]);
  log(`music: ${S.music.file} from ${S.music.start ?? 0}s, ${END}s, ${lufs(join(proj, "assets/audio/music.wav"))}`);
}

/* ---------- build ---------- */
if (stages.includes("build")) log("build: " + sh("node", [join(ROOT, "scripts/explainer/assemble.mjs"), proj]).stdout.trim());

/* ---------- sfx (look v2, or SCENES.sfx): a sound on every beat from brand/sfx ---------- */
if (stages.includes("sfx") && (S.look === "v2" || S.sfx) && S.sfx?.off !== true)
  log("sfx: " + sh("node", [join(ROOT, "scripts/explainer/sfx.mjs"), proj]).stdout.trim());

/* ---------- check ---------- */
if (stages.includes("check")) {
  const r = sh("npx", ["hyperframes", "lint"], { cwd: proj, allowFail: true });
  const out = (r.stdout + r.stderr).replace(/\x1b\[[0-9;]*m/g, "");
  const summary = (out.match(/◇\s+(\d+) error\(s\), (\d+) warning\(s\)/) || [])[0] || "lint: no summary";
  log("check: " + summary);
  if (/(\d+) error/.test(summary) && +summary.match(/(\d+) error/)[1] > 0) { console.error(out.slice(-3000)); process.exit(1); }
}

/* ---------- preview / final ---------- */
if (stages.includes("preview")) {
  let out;
  if (final) out = join(proj, "renders/final.mp4");
  else {
    const n = readdirSync(join(proj, "renders")).map((f) => +(f.match(/^preview-v(\d+)\.mp4$/) || [])[1] || 0).reduce((x, y) => Math.max(x, y), 0) + 1;
    out = join(proj, `renders/preview-v${n}.mp4`);
  }
  const t0 = Date.now();
  sh("npx", ["hyperframes", "render", "--quality", final ? "delivery" : "draft", "--output", out, "--quiet"], { cwd: proj });
  log(`render: ${out} (${dur(out).toFixed(1)} s video, ${((Date.now() - t0) / 1000).toFixed(0)} s to render, mix ${lufs(out)})`);
  // how much the picture moves: mean frame-to-frame change and the share of frames with a big change (the same measure
  // that put the reference reel at 3.28 / 31 % and the flat v1 look at 0.55 / 1.8 %). Look v2 must clear the bar.
  const fd = sh("ffmpeg", ["-v", "error", "-i", out, "-vf", "fps=15,scale=180:-1,format=gray,tblend=all_mode=difference,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-", "-f", "null", "-"]).stdout;
  const vals = [...fd.matchAll(/YAVG=([\d.]+)/g)].map((m) => +m[1]);
  const motion = { mean: +(vals.reduce((x, y) => x + y, 0) / vals.length).toFixed(2), big: +(100 * vals.filter((v) => v > 3).length / vals.length).toFixed(1) };
  const bar = S.motion ?? { mean: 1.8, big: 12 };
  const pass = motion.mean >= bar.mean && motion.big >= bar.big;
  writeFileSync(out.replace(/\.mp4$/, "-motion.json"), JSON.stringify({ ...motion, bar, pass }, null, 1));
  log(`motion: mean ${motion.mean} (bar ${bar.mean}), big-change frames ${motion.big}% (bar ${bar.big}%) → ${pass ? "PASS" : "BELOW THE BAR"}`);
  // a frame shortly after every beat → one sheet to eyeball the choreography
  const beats = JSON.parse(readFileSync(join(proj, "BEATS.json"), "utf8"));
  const dir = join(proj, "renders/beats"); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  beats.forEach((b, i) => ff(["-ss", String(b.t + 0.45), "-i", out, "-frames:v", "1", "-vf", "scale=216:-1", join(dir, `b${String(i).padStart(3, "0")}.png`)]));
  const cols = 8, sheet = out.replace(/\.mp4$/, "-beats.jpg");
  ff(["-pattern_type", "glob", "-i", join(dir, "b*.png"), "-vf", `tile=${cols}x${Math.ceil(beats.length / cols)}`, "-frames:v", "1", "-update", "1", sheet]);
  log(`beats sheet: ${sheet}`);
  if (S.look === "v2" && !pass) { console.error("[explainer] the preview moves less than the bar: add camera moves / hero words / pills to the plan before sending it"); process.exitCode = 3; }
}
