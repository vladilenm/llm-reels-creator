#!/usr/bin/env node
// Picks the reel's palette and writes <project>/palette.json {"palette", "why"}.
//
//   node scripts/ru/pick-palette.mjs <project> --palette lime     the customer's flag: always wins
//   node scripts/ru/pick-palette.mjs <project> --topic indigo     Claude matched the reel's topic to a row of
//                                                                 brand.md palette_topics (pass that row's palette)
//   node scripts/ru/pick-palette.mjs <project>                    no row fits: the first palette (palette_topics order)
//                                                                 not used in the last two runs (runs.log.jsonl)
//   node scripts/ru/pick-palette.mjs --list                       palettes and the topic table
// One palette per reel. Re-running with another palette changes only the graphics colours (rebuild clips + picture).

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadBrand, ROOT } from "./lib/brand.mjs";

export function recentPalettes(logPath = join(ROOT, "runs.log.jsonl"), n = 2) {
  if (!existsSync(logPath)) return [];
  const rows = readFileSync(logPath, "utf8").split("\n").filter(Boolean)
    .map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter((r) => r?.palette);
  return rows.slice(-n).map((r) => r.palette);
}

export function pickPalette(brand, { palette, topic, recent = [] } = {}) {
  const pals = brand.palettes ?? {};
  const keys = Object.keys(pals);
  const check = (k, how) => {
    if (!pals[k]) throw new Error(`${how}: палитры «${k}» нет в brand.md; есть: ${keys.join(", ")}`);
    return k;
  };
  if (palette) return { palette: check(palette, "--palette"), why: "указана флагом --palette" };
  if (topic) {
    const row = (brand.palette_topics ?? []).find((r) => r.palette === topic);
    return { palette: check(topic, "--topic"), why: row ? `тема ролика: ${row.topic}` : "по теме ролика" };
  }
  const order = [...new Set([...(brand.palette_topics ?? []).map((r) => r.palette), ...keys])].filter((k) => pals[k]);
  const fresh = order.find((k) => !recent.includes(k)) ?? order[0];
  if (!fresh) throw new Error("в brand.md нет палитр (palettes)");
  return { palette: fresh, why: recent.length ? `тема не из таблицы; не было в двух последних рилсах (${recent.join(", ")})` : "тема не из таблицы" };
}

function main(argv) {
  const brand = loadBrand();
  if (argv.includes("--list")) {
    for (const [k, p] of Object.entries(brand.palettes ?? {})) console.log(`${k.padEnd(10)} ${p.name} · ${p.accent_light} · ${p.scheme ?? ""}`);
    console.log("\nтема → палитра:");
    for (const r of brand.palette_topics ?? []) console.log(`  ${r.topic} → ${r.palette}`);
    return;
  }
  const project = argv.find((a) => !a.startsWith("--") && argv[argv.indexOf(a) - 1] !== "--palette" && argv[argv.indexOf(a) - 1] !== "--topic");
  if (!project) { console.error("usage: pick-palette.mjs <project> [--palette <key> | --topic <key>] | --list"); process.exit(1); }
  const val = (f) => (argv.includes(f) ? argv[argv.indexOf(f) + 1] : undefined);
  const res = pickPalette(brand, { palette: val("--palette"), topic: val("--topic"), recent: recentPalettes() });
  writeFileSync(join(resolve(project), "palette.json"), JSON.stringify(res, null, 2) + "\n");
  console.log(`палитра: ${res.palette} (${brand.palettes[res.palette].name}) — ${res.why}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(1); }
}
