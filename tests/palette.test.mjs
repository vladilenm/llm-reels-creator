// Reel palettes: brand.md palettes over the neutral base, the per-reel choice, contrast, JS and Python agree.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { loadBrand, applyPalette, projectPalette, brandFor, ROOT } from "../scripts/ru/lib/brand.mjs";
import { pickPalette } from "../scripts/ru/pick-palette.mjs";

const brand = loadBrand();
const KEYS = Object.keys(brand.palettes ?? {});

const lum = (h) => {
  const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

function project(files = {}) {
  const d = mkdtempSync(join(tmpdir(), "pal-"));
  mkdirSync(join(d, "assets")); mkdirSync(join(d, "fx"));
  for (const [f, v] of Object.entries(files)) writeFileSync(join(d, f), JSON.stringify(v));
  return d;
}

test("brand.md: five palettes, a default, a topic row for each, every topic row names a palette", () => {
  assert.deepEqual(KEYS.sort(), ["champagne", "coral", "indigo", "lime", "violet"]);
  assert.ok(brand.palettes[brand.palette_default], "palette_default exists");
  for (const r of brand.palette_topics) assert.ok(brand.palettes[r.palette], `topic row → ${r.palette}`);
  assert.equal(brand.signature, "#7C3AED");
});

test("applyPalette: the palette overrides the colours, never the violet signature; captions merge", () => {
  const b = applyPalette(brand, "lime");
  assert.equal(b.palette, "lime");
  assert.equal(b.accent_light, brand.palettes.lime.accent_light);
  assert.equal(b.background, brand.palettes.lime.background);
  assert.equal(b.signature, brand.signature);
  assert.equal(b.captions.active_color, brand.palettes.lime.captions.active_color);
  assert.equal(b.captions.font_px, brand.captions.font_px, "other caption settings stay");
  assert.equal(applyPalette(brand).palette, brand.palette_default, "no key → the default");
  assert.throws(() => applyPalette(brand, "pink"), /палитра «pink» не найдена/);
});

test("projectPalette: env > palette.json > PLAN.json > fx/fx.json", () => {
  const p = project({ "palette.json": { palette: "coral" }, "PLAN.json": { palette: "lime" }, "fx/fx.json": { palette: "indigo" } });
  assert.equal(projectPalette(p), "coral");
  assert.equal(projectPalette(project({ "PLAN.json": { palette: "lime" }, "fx/fx.json": { palette: "indigo" } })), "lime");
  assert.equal(projectPalette(project({ "fx/fx.json": { palette: "indigo" } })), "indigo");
  assert.equal(projectPalette(project()), null);
  process.env.REEL_PALETTE = "champagne";
  try { assert.equal(brandFor(p).palette, "champagne"); } finally { delete process.env.REEL_PALETTE; }
});

test("pickPalette: the flag wins, then the topic, else the first palette not used in the last two reels", () => {
  assert.deepEqual(pickPalette(brand, { palette: "lime", topic: "indigo" }).palette, "lime");
  assert.equal(pickPalette(brand, { topic: "champagne" }).palette, "champagne");
  assert.match(pickPalette(brand, { topic: "champagne" }).why, /деньги/);
  const order = brand.palette_topics.map((r) => r.palette);
  assert.equal(pickPalette(brand, { recent: [] }).palette, order[0]);
  assert.equal(pickPalette(brand, { recent: [order[0], order[1]] }).palette, order[2]);
  assert.throws(() => pickPalette(brand, { palette: "pink" }), /--palette/);
});

test("pick-palette.mjs writes palette.json that the loaders read", () => {
  const p = project();
  const r = spawnSync("node", [join(ROOT, "scripts/ru/pick-palette.mjs"), p, "--palette", "indigo"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /палитра: indigo/);
  assert.equal(brandFor(p).palette, "indigo");
});

test("contrast (WCAG): every palette reads on its own backgrounds", () => {
  for (const k of KEYS) {
    const b = applyPalette(brand, k);
    assert.ok(contrast(b.accent_light, b.background) >= 4.5, `${k}: accent_light on background ${contrast(b.accent_light, b.background).toFixed(1)}`);
    assert.ok(contrast(b.captions.active_color, b.background) >= 4.5, `${k}: caption active on background`);
    assert.ok(contrast(b.accent, b.canvas) >= 4.5, `${k}: accent on canvas ${contrast(b.accent, b.canvas).toFixed(1)}`);
    assert.ok(contrast(b.accent, "#FFFFFF") >= 4.5, `${k}: white text on accent`);
    assert.ok(contrast(b.ink, b.background) >= 7, `${k}: ink on background`);
    assert.ok(contrast(b.signature, b.canvas) >= 4.5, `${k}: violet signature on canvas`);
    assert.ok(contrast(b.signature_light, b.background) >= 4.5, `${k}: violet signature on background`);
  }
});

test("palette.py agrees with brand.mjs, and build.py hands the project's palette to the kits", () => {
  const p = project({ "palette.json": { palette: "champagne" } });
  mkdirSync(join(p, "broll", "assets"), { recursive: true });   // broll/ has an assets/ and a plan.json of its own: not the project
  writeFileSync(join(p, "broll", "plan.json"), "{}");
  const py = spawnSync("python3", ["-c", `
import sys, json; sys.path.insert(0, ${JSON.stringify(join(ROOT, "scripts/ru/lib"))}); sys.path.insert(0, ${JSON.stringify(join(ROOT, "scripts/ru/broll"))})
import palette, build
b = palette.brand_for(sys.argv[1])
t = build.brand_tokens(build.brand_json(sys.argv[1] + "/broll/dist"))
print(json.dumps([b["palette"], b["accent_light"], b["background"], t["accent_light"], t["signature"], t["palette"]]))`, p], { encoding: "utf8" });
  assert.equal(py.status, 0, py.stderr);
  const js = brandFor(p);
  assert.deepEqual(JSON.parse(py.stdout), ["champagne", js.accent_light, js.background, js.accent_light, brand.signature, "champagne"]);
});
