---
description: Смонтировать сырой вертикальный рилс (Reels Studio)
argument-hint: <файл> [— бриф одной строкой] [--mode kit|full] [--review-cuts] [--density light|medium|heavy] [--slug name] [--remake video-projects/<date>-remake-<slug>] [--principles] [--palette violet|indigo|lime|champagne|coral]
---

Запусти скилл `vladilen-reels` для этого рилса и веди его по стадиям S0–S8 строго по
`.claude/skills/vladilen-reels/SKILL.md`.

Аргументы: $ARGUMENTS

- `--palette <ключ>` — палитра ролика (второй цвет графики; фиолетовое слово бренда остаётся). Без флага палитра подбирается по теме ролика (`brand.md` → `palette_topics`), а если тема не из таблицы — та, которой не было в двух последних рилсах. Правила: `.claude/skills/vladilen-reels/references/palettes.md`.
- Первый аргумент — путь к сырому файлу (обычно в `inbox/`). Текст после `—` — бриф.
- `--remake <проект ремейка>` — сырьё снято по сценарию из `/remake`: передай флаг в
  `intake.mjs`, сценарий `SCRIPT.md` — основа для S2 и S3 (раздел «Ремейк» в скилле).
- `--principles` — проверить снятую речь по принципам удержания (`.claude/skills/reel-remake/references/script-principles.md`): вердикт по каждому принципу «уместно / спорно / не здесь» и правки номерами (вырезать, переставить, показать в кадре — речь не дописывается). По умолчанию выключено; правки вносятся только те, что я выберу.
- По умолчанию: `--mode kit`, `--density medium`, ГЕЙТ A выключен, принципы выключены.
- Если проект этого рилса уже существует — продолжи с первой незавершённой стадии
  (`node scripts/ru/status.mjs <project> --next`), без повторных платных вызовов.
- Остановки: ГЕЙТ B (хук и план графики) и ГЕЙТ C (правки по превью) — всегда;
  ГЕЙТ A — только с `--review-cuts`; S1 — только если транскрипт мусор.
