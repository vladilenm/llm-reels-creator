#!/usr/bin/env node
// Voice-over for the animated explainer flow: text file → audio (+ word timings with ElevenLabs).
//
//   node scripts/explainer/tts.mjs <voice.txt> --out voice.mp3 [--provider openai|elevenlabs]
//        [--voice <name|voice_id>] [--model <id>] [--instructions "…"] [--seed N] [--no-cache]
//        ElevenLabs only: [--stability 0..1] [--style 0..1] [--speed 0.7..1.2] [--pvc-as-ivc]
//   node scripts/explainer/tts.mjs --list-voices   (ElevenLabs: voices on the account)
//   node scripts/explainer/tts.mjs --list-models   (ElevenLabs: models that do TTS, with languages)
//
// openai     — /v1/audio/speech, gpt-4o-mini-tts; word timings come later from transcription.
// elevenlabs — /v1/text-to-speech/{voice}/with-timestamps; also writes <out>.words.json
//              ({ text, words: [{ text, start, end, type: "word", key }] }), no transcription needed.
// Keys: OPENAI_API_KEY / ELEVENLABS_API_KEY in env or root .env. Never printed.
// Cache: .cache/tts/<sha256(provider, text, voice, model, settings)> — a hit makes no paid call.

import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { readEnv } from "../ru/transcribe.mjs";

// Node's fetch ignores HTTPS_PROXY unless NODE_USE_ENV_PROXY=1 is set at startup. ElevenLabs answers 302 → geo-restriction
// on the direct route from this machine, so re-run once with the proxy enabled when one is configured.
if ((process.env.HTTPS_PROXY || process.env.https_proxy) && !process.env.NODE_USE_ENV_PROXY) {
  const { spawnSync } = await import("node:child_process");
  const r = spawnSync(process.execPath, process.argv.slice(1), { stdio: "inherit", env: { ...process.env, NODE_USE_ENV_PROXY: "1" } });
  process.exit(r.status ?? 1);
}
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const EL = "https://api.elevenlabs.io/v1";
export const DEFAULT_INSTRUCTIONS =
  "Говори по-русски, как программист-блогер рассказывает другу: спокойно, разговорно, с лёгкой иронией. " +
  "Живой темп, естественные паузы на точках и тире, без дикторского пафоса и без рекламной интонации.";

const a = process.argv.slice(2);
const o = { provider: "openai", cache: true, instructions: DEFAULT_INSTRUCTIONS };
for (let i = 0; i < a.length; i++) {
  if (a[i] === "--out") o.out = a[++i];
  else if (a[i] === "--provider") o.provider = a[++i];
  else if (a[i] === "--voice") o.voice = a[++i];
  else if (a[i] === "--model") o.model = a[++i];
  else if (a[i] === "--instructions") o.instructions = a[++i];
  else if (a[i] === "--seed") o.seed = +a[++i];
  else if (a[i] === "--stability") o.stability = +a[++i];
  else if (a[i] === "--style") o.style = +a[++i];
  else if (a[i] === "--speed") o.speed = +a[++i];
  else if (a[i] === "--pvc-as-ivc") o.pvcAsIvc = true;
  else if (a[i] === "--no-cache") o.cache = false;
  else if (a[i] === "--list-voices") o.list = "voices";
  else if (a[i] === "--list-models") o.list = "models";
  else if (a[i] === "--help") o.help = true;
  else if (!a[i].startsWith("--")) o.in = a[i];
}
if (o.help || (!o.list && (!o.in || !o.out))) {
  console.log("Usage: node scripts/explainer/tts.mjs <voice.txt> --out voice.mp3 [--provider openai|elevenlabs] [--voice …] [--model …] | --list-voices | --list-models");
  process.exit(o.help ? 0 : 1);
}

const elKey = () => { const k = readEnv("ELEVENLABS_API_KEY"); if (!k) { console.error("ELEVENLABS_API_KEY is not set (root .env)"); process.exit(1); } return k; };
async function elGet(path) {
  const r = await fetch(EL + path, { headers: { "xi-api-key": elKey() }, redirect: "manual" });
  if (r.status >= 300 && r.status < 400) { console.error(`ElevenLabs redirected to ${r.headers.get("location")} (geo-restriction?)`); process.exit(1); }
  if (!r.ok) { console.error(`ElevenLabs ${r.status}: ${(await r.text()).slice(0, 300)}`); process.exit(1); }
  return r.json();
}

if (o.list === "voices") {
  const j = await elGet("/voices");
  for (const v of j.voices) console.log([v.voice_id, v.name, v.category, Object.values(v.labels || {}).join("/")].join(" | "));
  process.exit(0);
}
if (o.list === "models") {
  const j = await elGet("/models");
  for (const m of j) if (m.can_do_text_to_speech)
    console.log([m.model_id, m.name, (m.languages || []).some((l) => l.language_id === "ru") ? "ru" : "no-ru", m.max_characters_request_free_user ?? ""].join(" | "));
  process.exit(0);
}

const text = readFileSync(o.in, "utf8").trim();
if (o.provider === "openai") { o.voice ??= "ash"; o.model ??= "gpt-4o-mini-tts"; }
else if (o.provider === "elevenlabs") { if (!o.voice) { console.error("--voice <voice_id> is required for elevenlabs (see --list-voices)"); process.exit(1); } o.model ??= "eleven_multilingual_v2"; }
else { console.error(`unknown provider ${o.provider}`); process.exit(1); }

const settings = o.provider === "openai" ? { instructions: o.instructions } : { seed: o.seed, stability: o.stability, style: o.style, speed: o.speed, pvcAsIvc: o.pvcAsIvc };
const key = createHash("sha256").update(JSON.stringify([o.provider, text, o.voice, o.model, settings])).digest("hex");
const cacheDir = join(ROOT, ".cache/tts");
const cAudio = join(cacheDir, `${key}.mp3`), cWords = join(cacheDir, `${key}.words.json`);
const wordsOut = o.out.replace(/\.[^.]+$/, "") + ".words.json";
mkdirSync(dirname(resolve(o.out)), { recursive: true });
mkdirSync(cacheDir, { recursive: true });

if (o.cache && existsSync(cAudio)) {
  copyFileSync(cAudio, o.out);
  if (existsSync(cWords)) copyFileSync(cWords, wordsOut);
  console.log(JSON.stringify({ out: o.out, provider: o.provider, voice: o.voice, cache: "hit" }));
  process.exit(0);
}

// characters + per-char times → words (whitespace-separated, punctuation kept on the word)
export function charsToWords(al) {
  const words = []; let cur = null;
  al.characters.forEach((ch, i) => {
    if (/\s/.test(ch)) { if (cur) { words.push(cur); cur = null; } return; }
    if (!cur) cur = { text: "", start: al.character_start_times_seconds[i], end: 0, type: "word" };
    cur.text += ch; cur.end = al.character_end_times_seconds[i];
  });
  if (cur) words.push(cur);
  for (const w of words) { w.start = +w.start.toFixed(3); w.end = +w.end.toFixed(3); w.key = w.text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""); }
  return words;
}

let buf, words;
if (o.provider === "openai") {
  const apiKey = readEnv("OPENAI_API_KEY");
  if (!apiKey) { console.error("OPENAI_API_KEY is not set"); process.exit(1); }
  const res = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: o.model, voice: o.voice, input: text, instructions: o.instructions, response_format: "mp3" }),
  });
  if (!res.ok) { console.error(`OpenAI TTS ${res.status}: ${(await res.text()).slice(0, 300)}`); process.exit(1); }
  buf = Buffer.from(await res.arrayBuffer());
} else {
  const vs = {};
  if (o.stability != null) vs.stability = o.stability;
  if (o.style != null) vs.style = o.style;
  if (o.speed != null) vs.speed = o.speed;
  const body = { text, model_id: o.model };
  if (Object.keys(vs).length) body.voice_settings = vs;
  if (o.seed != null) body.seed = o.seed;
  if (o.pvcAsIvc) body.use_pvc_as_ivc = true; // professional voice still training → use its instant-clone version
  const res = await fetch(`${EL}/text-to-speech/${encodeURIComponent(o.voice)}/with-timestamps?output_format=mp3_44100_192`, {
    method: "POST", headers: { "xi-api-key": elKey(), "Content-Type": "application/json" }, body: JSON.stringify(body), redirect: "manual",
  });
  if (res.status >= 300 && res.status < 400) { console.error(`ElevenLabs redirected to ${res.headers.get("location")} (geo-restriction?)`); process.exit(1); }
  if (!res.ok) { console.error(`ElevenLabs TTS ${res.status}: ${(await res.text()).slice(0, 300)}`); process.exit(1); }
  const j = await res.json();
  buf = Buffer.from(j.audio_base64, "base64");
  const al = j.alignment || j.normalized_alignment;
  if (al) words = { text, words: charsToWords(al), _provider: "elevenlabs-alignment" };
}

writeFileSync(o.out, buf); writeFileSync(cAudio, buf);
if (words) { writeFileSync(wordsOut, JSON.stringify(words, null, 1)); writeFileSync(cWords, JSON.stringify(words, null, 1)); }
console.log(JSON.stringify({ out: o.out, words: words ? wordsOut : null, provider: o.provider, voice: o.voice, model: o.model, bytes: buf.length, chars: text.length, cache: "miss" }));
