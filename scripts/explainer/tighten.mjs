#!/usr/bin/env node
// Shorten long pauses in a voice-over: every silence longer than --max becomes --keep seconds.
//   node scripts/explainer/tighten.mjs <in.mp3> --out <out.wav> [--max 0.3] [--keep 0.2] [--db -35]
//        [--words in.words.json --words-out out.words.json]   remap word timings onto the shortened audio
// Prints the kept/removed time so the word timing can be taken from the output file.
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const a = process.argv.slice(2);
const o = { in: a[0], max: 0.3, keep: 0.2, db: -35 };
for (let i = 1; i < a.length; i++) {
  if (a[i] === "--out") o.out = a[++i];
  else if (a[i] === "--max") o.max = +a[++i];
  else if (a[i] === "--keep") o.keep = +a[++i];
  else if (a[i] === "--db") o.db = +a[++i];
  else if (a[i] === "--words") o.words = a[++i];
  else if (a[i] === "--words-out") o.wordsOut = a[++i];
}
if (!o.in || !o.out) { console.error("Usage: tighten.mjs <in> --out <out.wav> [--max 0.3] [--keep 0.2] [--db -35]"); process.exit(1); }

const det = spawnSync("ffmpeg", ["-hide_banner", "-i", o.in, "-af", `silencedetect=n=${o.db}dB:d=${o.max}`, "-f", "null", "-"], { encoding: "utf8" }).stderr;
const dur = +/Duration: (\d+):(\d+):([\d.]+)/.exec(det).slice(1).reduce((s, x, i) => s + x * [3600, 60, 1][i], 0);
const sil = [];
for (const m of det.matchAll(/silence_start: ([\d.]+)[\s\S]*?silence_end: ([\d.]+)/g)) sil.push([+m[1], +m[2]]);

// keep half of --keep on each side of a pause
const segs = []; let t = 0;
for (const [s, e] of sil) {
  const cutA = s + o.keep / 2, cutB = e - o.keep / 2;
  if (cutB <= cutA) continue;
  segs.push([t, cutA]); t = cutB;
}
segs.push([t, dur]);
const parts = segs.map(([s, e], i) => `[0:a]atrim=${s.toFixed(3)}:${e.toFixed(3)},asetpts=PTS-STARTPTS[a${i}]`);
const graph = parts.join(";") + ";" + segs.map((_, i) => `[a${i}]`).join("") + `concat=n=${segs.length}:v=0:a=1[out]`;
const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", o.in, "-filter_complex", graph, "-map", "[out]", "-ar", "48000", o.out], { encoding: "utf8" });
if (r.status) { console.error(r.stderr); process.exit(1); }
if (o.words) {
  // time in the original → time in the output; a time inside a removed gap lands on the cut
  const starts = []; let acc = 0; for (const [s, e] of segs) { starts.push(acc); acc += e - s; }
  const map = (t) => { for (let i = 0; i < segs.length; i++) { const [s, e] = segs[i]; if (t <= e) return +(starts[i] + Math.max(0, t - s)).toFixed(3); } return +acc.toFixed(3); };
  const j = JSON.parse(readFileSync(o.words, "utf8"));
  for (const w of j.words) { w.start = map(w.start); w.end = map(w.end); }
  writeFileSync(o.wordsOut || o.words.replace(/\.words\.json$/, "-tight.words.json"), JSON.stringify(j, null, 1));
}
const kept = segs.reduce((s, [a, b]) => s + b - a, 0);
console.log(JSON.stringify({ out: o.out, before: +dur.toFixed(2), after: +kept.toFixed(2), pausesShortened: segs.length - 1 }));
