# SCENES.json — the montage plan the engine reads

```json
{
  "id": "main",
  "title": "Claude Code с телефона",
  "palette": "violet",
  "text": "Если ты работаешь с Клод Код, ты знаешь эту штуку. …",
  "captions": { "replace": { "Клод Код,": "Claude Code,", "конфиге.": "/config." } },
  "voice": { "provider": "elevenlabs", "voice": "EuYC0ZWzTVxS6oDIHhwb", "model": "eleven_v4", "seed": 7 },
  "music": { "file": "ambient-electronic-backing-track-wav-0965bfd3.mp3", "start": 20, "volume": 0.32 },
  "look": "v2",
  "tail": 1.8,
  "beats": [ { "at": "Если ты", "offset": 0.15, "do": "term.open", "title": "claude · signup-app" } ]
}
```

| Field | Meaning |
|---|---|
| `text` | exactly what the voice says. Write names the way they should sound («Клод Код»). Changing it makes a new paid TTS call. |
| `captions.replace` | spoken → written for the captions, word for word (same number of words on both sides, punctuation included) |
| `palette` | a key of `brand.md` `palettes`: violet, indigo, lime, champagne, coral |
| `voice` | `provider` elevenlabs (default) or openai; `voice`, `model`, `seed`, optional `stability`, `style` |
| `music` | a file in `brand/music/` with a license in `tracks.json`, where to start in it, level before ducking; omit for voice only |
| `tail` | seconds after the last word before the end (the last 0.7 s fade to black) |

## Beats

`at` — a phrase of `text` (1–4 words, case and punctuation ignored, «ё» = «е»). It resolves to the start of its first
word. Phrases are searched forward from the previous beat, so a repeated word resolves to its next occurrence: keep
beats in speech order. `offset` shifts it in seconds (±). `until` — a phrase where a typing action must finish.
A phrase that is not in the voice stops the build with its number.

Inline markup in every `text`/`title`/`items`: `[g]green[/g]`, `[r]red[/r]`, `[a]amber[/a]`, `[m]muted[/m]`, `[v]accent[/v]`, `[b]bold[/b]`.

## Actions

| `do` | Args | What happens |
|---|---|---|
| `term.open` | `title` | the terminal window rises in; the camera starts a slow push |
| `term.type` | `text`, `until`, `highlight` | a new prompt line `› …` typed out; `highlight` tints the line in the accent |
| `term.line` | `text`, `tone` | a line appears; `tone` warn/ok/accent/none recolours the window edge |
| `term.lines` | `items`, `stagger` | several lines one after another (default 0.22 s apart) |
| `term.blank` | — | an empty row (rhythm, separates blocks) |
| `term.permission` | `title`, `lines`, `options` | the amber «Do you want to proceed?» block with numbered options |
| `term.select` | `option` | flashes that option (the «yes» moment) |
| `term.glow` | `tone` | recolours the window edge only |
| `chip.show` | `icon`, `text` | a small status pill above the terminal (☕ отошёл) |
| `chip.timer` | `icon`, `text`, `to`, `dur` | the pill turns amber and counts up to `to` (mm:ss) |
| `chip.hide` | — | the pill leaves |
| `phone.open` | `title`, `status`, `log` | the terminal docks left, the phone slides in from the right with its session and log |
| `phone.log` | `text` | a line in the phone's session log |
| `phone.push` | `kind` ask/ok/info, `app`, `title`, `cmd`, `body`, `actions`, `done` | a notification drops in; `ask` has buttons and an amber glow and zooms the phone |
| `phone.tap` | `button` | a finger presses the button of the last `ask` push on the anchor word; it turns into `done` and leaves |
| `phone.type` | `text`, `until` | text typed into the phone's message field |
| `phone.send` | — | the send button is pressed, the field clears |
| `label.show` | `text`, `near` term/phone | a pill caption under the terminal or the phone |
| `label.hide` | — | all labels leave |
| `settings.open` | `title`, `cmd`, `rows:[{k}]` | final layer: the world blurs away, a settings window with toggles comes in |
| `settings.toggle` | `row` | that toggle switches on |
| `chat.open` | `title`, `history:[{me, text}]` | an agent chat window comes in (after `hub.dock` it opens below the docked hub); reopening starts an empty conversation |
| `chat.reset` | `title` | «новый чат»: the conversation slides away, the title changes, the window flashes |
| `chat.glow` | `tone` bad/warn/ok/accent/none | recolours the chat window edge |
| `chat.say` | `text`, `until` | your message bubble, typed out |
| `chat.bubble` | `me`, `text` | a short bubble pops in (yours by default) |
| `chat.tool` | `text` | a tool-call row `⚙ name(args) ✓` |
| `chat.cite` | `source`, `title` | a source card with a coloured dot (known sources have their colour) |
| `chat.answer` | `text`, `links`, `until` | the agent's answer typed out, then link chips |
| `hub.open` | `title`, `sub` | the world changes: chat/terminal leave, a glowing core card appears in the centre |
| `hub.orbit` | — | a dashed orbit around the core, slowly turning |
| `hub.feed` | `source` | a source tile flies onto the orbit (7 slots, clockwise from the top) and shoots a spark into the core |
| `hub.count` | `to`, `label`, `dur` | a counter on the core rolls up to `to` |
| `hub.dock` | — | the hub shrinks to the top of the stage, room for a chat below |
| `hub.link` | `label` | a line from the docked hub down to the chat, with a label (MCP) |
| `hub.pulse` | — | an impulse runs up the link and the core flashes (the agent asks the base) |
| `stage.clear` | — | the stage empties: chat, terminal and hub leave (blur), the hub undocks; the next `chat.open`/`term.open` starts a clean world |
| `list.open` | — | final layer: the world blurs away, a big centred list takes the stage |
| `list.strike` | `text` | a big word appears and gets struck through in red |
| `list.badge` | `text` | an accent badge under the list |
| `term.clear` | — | empties the terminal (a new session); `term.open {clear: true}` does it on reopening |
| `term.away` | — | the terminal dims and slides down («терминал не нужен») |
| `notch.open` | `zoom`, `mini` | Mac desk world: menu bar and notch; the notch grows into a pill, the mascot glows in; camera starts close on the notch (`zoom`, default 1.42) — follow with `cam.reset` |
| `notch.mascot` | — | the mascot pulses and blinks, the island glows |
| `notch.look` | `dir` down/up | the mascot's eyes look at the terminal |
| `notch.tint` | `tone` base/amber/green | recolours the mascot |
| `notch.back` | — | the world changes back to the Mac desk (mascot reset to base) |
| `notch.pop` | — | the mascot jumps out of the notch and back |
| `notch.session` | `project`, `agent` | the pill grows into a session card under the notch; camera leans to it |
| `notch.edit` | `file`, `add`, `del` | an `Edit file +N −M` row in the card |
| `notch.ask` | `cmd`, `options` | the card turns amber «Нужно разрешение» with the command and buttons |
| `notch.hover` | `button` | the mouse cursor points at that button |
| `notch.tap` | `button` | the cursor clicks it on the anchor word; the card shows «✓ Разрешено» |
| `notch.lines` | `items`, `stagger` | rows in the card (PASS lines) |
| `notch.done` | `text` | green card, big «✓ text», the mascot jumps with confetti |
| `app.card` | `name` | world: a big app icon drops in with a spring, the name below |
| `app.sub` | `text`, `until` | a line typed under the name |
| `mascot.show` | — | world: the mascot big in the centre with a halo |
| `mascot.name` | `text` | a white name tag pops next to it |
| `mascot.wave` | — | the mascot waves a hand and squints |
| `mac.open` | — | world: a laptop rises in, screen off |
| `mac.wake` | — | the laptop screen lights up |
| `mac.agent` | `name` | an agent pill under the laptop notch and its window on the screen |
| `mac.lock` | — | the Mac desk goes dark with a padlock «Мак заблокирован» |
| `release.open` | `repo`, `tag`, `title`, `asset` | world: a release page (repo, version, Latest, assets) and a dock |
| `release.download` | — | the cursor clicks the asset, a progress bar fills, the app icon drops into the dock |
| `release.launch` | — | the dock icon bounces (the app opens) |
| `site.open` | `title`, `heading`, `button` | a browser window slides in on the right of the desk; the terminal docks left |
| `site.fill` | — | the form fields appear |
| `site.ready` | — | the form button lights in the accent |
| `lock.open` | `time` | world: an iPhone lock screen with the clock |
| `lock.activity` | `app`, `title`, `cmd`, `actions` | a live activity card with the mascot (amber) and buttons rises in |
| `lock.tap` | `button` | a finger presses that button on the anchor word |
| `lock.faceid` | — | the Face ID glyph pulses and turns into a green check |
| `lock.done` | `text`, `title` | the card turns green «✓ text», the mascot jumps |
| `cam.push` | `scale`, `y`, `dur` | the camera leans in |
| `cam.reset` | `dur` | the camera returns |

The terminal shows 14 rows and scrolls by whole rows on its own. Captions are automatic from the voice: groups of up to
four words, split on punctuation, the spoken word in the selection frame.

## Look v2 — the dynamic look (`"look": "v2"`, default for new reels since 2026-11-29)

The flat v1 look was rejected as «бедная, супер шаблонно». With `"look": "v2"` the stage becomes a 3D world
(`lib/look.css`, `lib/look.js`; world.js actors unchanged): glass windows, a lit floor grid, particles at depth,
a light leak, grain, the camera drifting all the time and a small director push on every beat, the brand opening
(the whole frame flies in under «вжух»), and an automatic SFX bed (`sfx.mjs`: a sound per action from `brand/sfx`).
These actions exist only with look v2 (the build stops if they appear without it):

| `do` | Args | What happens |
|---|---|---|
| `cam.punch` | `z` (240), `shake` (10), `back` | quick push-in on an accented word, then eases back |
| `cam.whip` | `from` left/right/up/down | fast pan into the shot with motion blur — the cut between ideas |
| `cam.dive` | — | zooms through into the light, landing on the anchor word: before a world change (`hub.open`, the final layer) |
| `cam.tilt` | `rx`, `ry`, `z`, `dur` | a smooth camera move: lean towards what matters (`z` 150–260 brings a window closer) |
| `fx.hero` | `text` (`\n` breaks lines), `size` (160), `y` (canvas, 1060), `until`, `flash`, `shock`, `shake`, `riser` | a giant chrome word slams in from blur; the world dims under it; `riser` builds a sound into it |
| `fx.flash` | `a` | a white flash |
| `fx.shock` | `x`, `y` (canvas), `scale` | a shockwave ring |
| `fx.glitch` | `target` chat/term | RGB slices and jitter on the window — pair with `chat.reset` |
| `fx.sweep` | `target` chat/term | a light sweep across the window |
| `fx.count` | `to`, `label`, `dur`, `y`, `until` | a giant counter rolls up over the stage |
| `fx.pill` | `text`, `x`, `y`, `until` | a white pill slams in front of the world (4 slots, alternate tilt) |
| `fx.clear` | — | the pills leave |

`"sfx": { "volume": 0.45, "off": false, "extra": [{ "t", "kind", "gain" }] }` tunes the bed.
`"motion": { "mean": 1.8, "big": 12 }` is the bar `run.mjs` checks on every preview (mean frame change and the share of
frames with a big change; the reference reel measures 3.28 / 31 %, the flat v1 look 0.55 / 1.8 %). Below the bar the run
fails with code 3: add camera moves, hero words or pills before sending the preview.

Density that passed (second brain, 44 s): a hero word on each of the two key ideas, a `cam.punch` or `cam.whip` on every
new idea, `fx.pill` for lists of short questions, `cam.dive` before each world change, `cam.tilt` towards the window that talks.

## Adding an action

Add it to `scripts/explainer/lib/world.js` (`A["actor.verb"]`, everything on the shared timeline, deterministic, no
`repeat: -1`), its styles to `world.css`, a row to this table. Check it in a test project with `run.mjs` and the beats sheet.
