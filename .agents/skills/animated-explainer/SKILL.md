---
name: animated-explainer
description: Fully animated vertical reel (9:16) for Vladilen with no footage and no presenter — a world of UI (terminal, phone, push notifications, settings) that moves word by word under his ElevenLabs voice, with captions, music and a preview. Use for /explainer and whenever he gives a topic or a ready script and asks for «анимационный ролик», «ролик без съёмки», «сделай анимацию по сценарию», «прогони цикл», «как тот ролик с интерфейсами». Not for raw footage: talking-head reels go to vladilen-reels, wide OBS recordings to reel-wide, YouTube to vladilen-youtube.
---

# animated-explainer

A topic or a script in, an animated reel out. Two stops, both on text: the montage plan, then the preview.
Everything between them is automatic: `node scripts/explainer/run.mjs <project>`.

Engine: `scripts/explainer/` — `tts.mjs` (voice + word timings), `tighten.mjs` (pauses, OpenAI fallback only),
`assemble.mjs` (SCENES.json + timings → index.html), `run.mjs` (the whole automatic half), `lib/world.css|js`
(actors and actions). Plan format: `references/scenes-format.md`. Design and history:
`docs/superpowers/specs/2026-11-29-animated-explainer-demo-design.md`. Worked example (local, gitignored):
`video-projects/2026-11-29-claude-code-auto/` — its `SCENES.json` is the reference for density and rhythm.

## Invocation

```
/explainer <тема | путь к сценарию> [— бриф] [--slug name] [--palette key] [--voice openai]
```

Project: `video-projects/<YYYY-MM-DD>-ex-<slug>/`. If it exists, continue from the first stage whose output is missing.

## Before anything creative

Read `brand/brand.md`, `lessons.md`, `~/.agents/brand/voice.md`, `MOTION_PHILOSOPHY.md` and the format
reference. Priority: the customer's words → `lessons.md` → `brand/brand.md` → this skill.

Hard rules:
- Never invent a fact, number, quote or result. Every checkable claim of the script is checked (E1, `FACTS.md`).
  Demo values on screen (test counts, file names) are allowed only as an obviously illustrative project, and the
  report says so.
- His text is his: when he gives a script, change only factual errors (each with its source) and spelling for the TTS.
- One palette per reel (`brand.md` `palettes`), picked by topic or `--palette`; violet is the default.
- UI is drawn generic: no copied app screens, no third-party logos unless the topic is that product and the logo is real.
- Paid calls: the TTS only after the plan is approved (E2 «ок»), one call per text (cache in `.cache/tts`).
- Claude cannot hear: every report ends with «Звук мной не прослушан: громкость, музыку и склейки по интонации проверь на слух».

## Stages

### E0 Приём
Topic or script, brief, slug. Create the project folder. If the input is a file, copy it to `SCRIPT.md` (sources are read-only).

### E1 Сценарий и факты
- Topic → write `SCRIPT.md` in his voice: short spoken sentences, his words (voice.md), the reel formula when it fits
  (audience → pain → turn → content → CTA, memory «Reel text formula»). 25–45 s ≈ 75–125 words at ~165 wpm (his clone on v4).
- Every claim → `FACTS.md`: claim, source, status. A claim without a source leaves the text.
- The CTA is his decision: leave `{{призыв}}` if he has not given one.

### E2 Монтажный план — СТОП
Write two files:
- `CUT.md` for him: a table, one row per phrase — what is on screen, what moves and on which word, the hook of the
  first 2 s, where the rhythm speeds up and where it holds. Plain Russian, no code.
- `SCENES.json` for the engine (format reference): `text` = exactly what the voice says (spell product names as they
  should sound: «Клод Код»), `captions.replace` = how they are written on screen, `beats` in speech order, each
  anchored to a phrase of `text`.

Look: always `"look": "v2"` (the dynamic look). The flat v1 look was rejected («бедная, супер шаблонно», lessons.md
2026-11-29); keep it only for an old project that already uses it.

Rules for a good plan (the demo's rhythm):
- Something changes on screen every 1–2.5 s; the first change lands in the first 0.5 s.
- Every action sits on the word that names it («прилетает пуш» → `phone.push` on «прилетает»).
- One idea per stretch of speech; when the idea changes, the world changes (a new actor enters, the camera moves).
- The last beat holds ≥ 1.5 s before the fade.
- A big visual change at least every 1.5 s, not just a line appearing: `cam.punch`/`cam.whip` on every new idea,
  `fx.hero` on the one or two words that carry the reel, `cam.dive` before each world change, `fx.pill` for short
  lists, `fx.count` for a number, `cam.tilt` towards the window that talks.
- Only actions from the vocabulary. If the script needs one that does not exist, say so in `CUT.md` and propose it:
  a new action goes into `lib/world.js` once, for every future reel, never as a one-off hack in index.html.

Show `CUT.md` (and `SCRIPT.md` if it was written here). Wait for «ок» or edits.

### E3 Автоматически: голос → музыка → сборка → превью
```
node scripts/explainer/run.mjs video-projects/<slug>
```
Stages (`--stages` to rerun some): voice (ElevenLabs, his clone, word timings from `/with-timestamps`), music
(`SCENES.music`, ducked under the voice), build (`assemble.mjs`; a phrase that is not in the voice stops the run),
sfx (a sound per action from `brand/sfx`, opening «вжух»), check (`hyperframes lint`), preview
(`renders/preview-vN.mp4` + `renders/preview-vN-beats.jpg` + `-motion.json`). The run measures how much the picture moves;
below the bar (`SCENES.motion`, default mean 1.8 / big changes 12 %) it fails with code 3 — never send such a preview:
add camera moves, hero words or pills to the plan and rerun `build,sfx,check,preview`.

Then look before sending: read the beats sheet, extract and inspect the frames at the scene changes, check overflow,
clipped text, overlaps, readability at phone size. Fix the plan (not the generated index.html) and rerun `build,check,preview`.
Write `VERIFY.md`: what was checked, what was fixed, loudness numbers.

### E4 Превью — СТОП → финал
Send the preview. On «ок»: `node scripts/explainer/run.mjs <project> --stages build,check,preview --final` → `renders/final.mp4`.
Taste edits that apply to every future reel go to `lessons.md`; do not re-render a reel he has already accepted.

## Voice

Default: `{ "provider": "elevenlabs", "voice": "EuYC0ZWzTVxS6oDIHhwb", "model": "eleven_v4", "seed": 7 }` — his professional
clone «Vladilen». On 2026-11-29 it was trained for the v4 family only (multilingual v2 still «Creating dataset…»);
`eleven_v4_hq` is not on his plan and `speed` is ignored by v4. If ElevenLabs refuses (`voice_not_fine_tuned`, geo
redirect), say so and offer the fallback `"provider": "openai"` (synthetic voice, transcription for timings).
Node reaches ElevenLabs only through the configured proxy; `tts.mjs` re-runs itself with `NODE_USE_ENV_PROXY=1`.

## Report (short, by stage)

Done — decided — needs him. Paths to `CUT.md`, the preview and the beats sheet. Paid calls made (characters). The audio line.
