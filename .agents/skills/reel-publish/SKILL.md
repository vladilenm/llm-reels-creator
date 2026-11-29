---
name: reel-publish
description: Use for /reel-publish and whenever Vladilen asks to post a finished reel to Instagram («выложи рилс», «опубликуй в инсту», «залей в Instagram»). Builds the publication card (file, CAPTION.txt, account, checks), waits for «да», loads the reel into Edits for Mac through its MCP server, opens Share to Instagram, types the caption, shows the window and presses Share only after a second «да». Never publishes on its own.
---

# reel-publish — выложить готовый рилс в Instagram

Вход: проект `video-projects/<date>-<slug>/` с `renders/final.mp4` и `CAPTION.txt` (из `/reel-package`).
Выход: опубликованный рилс и `publish/PUBLISH.md` со статусом и ссылкой. Подробности и подводные камни —
`scripts/publish/README.md`.

```
/reel-publish <проект> [--account <ник>] [--cover] [--file renders/final.mp4]
```

## Два «да» — всегда

Публикация необратима для охвата: удалённый пост уже видели. Поэтому:
1. «да» на карточку (файл, подпись целиком, обложка, аккаунт) — до загрузки в Edits;
2. «да» на скриншот окна Share to Instagram — до нажатия Share.
Разрешение на один рилс не переносится на следующий. Вход в Instagram, пароли и коды — только он сам.

## Шаги

0. **Edits готов.** `node scripts/publish/edits-mcp.mjs tools | wc -l` → число инструментов. Ошибка
   «MCP Edits не подключён» — попросить его выполнить команду из Edits → Settings → Automation (токен в чат
   не просить и не печатать).
1. **Карточка.** `node scripts/publish/prepare.mjs <проект> [--account <ник>]` (аккаунт иначе из
   `IG_PUBLISH_ACCOUNT` в `.env`). Код 1 — показать блокеры и остановиться (нет `CAPTION.txt` → `/reel-package`).
   Отправить ему `publish/PUBLISH.md` и `cover/cover.png` (если есть), ждать «да».
2. **Загрузка в Edits (MCP, без экрана).** `node scripts/publish/edits-mcp.mjs import <проект>`: копии в
   `~/Movies/Reels Studio/publish/`, новый проект с именем проекта, 30 fps, клип на таймлайне, длительность
   сверена, проект сохранён.
3. **Экспорт (фоновый клик).** `request_access` → Edits. Если окно не показывает клип: MCP `closeProject` →
   `openProject {id}`. `app_ax_find` "Export" → клик. Ждать `node scripts/publish/edits-mcp.mjs export-status --wait`
   → `complete`. Экран «Ready to share».
4. **Окно публикации.** Клик **Share to Instagram**. Если висит старое окно Share другого ролика — закрыть
   крестиком, ничего в нём не меняя.
5. **Аккаунт.** «Sharing as <ник>» должен совпасть с карточкой; иначе закрыть окно и остановиться.
6. **Подпись.** `app_type` в AXTextArea, `CAPTION.txt` дословно, `disable_substitutions: true`. Счётчик
   `N/2200` = числу символов из карточки. Остальные поля не трогать.
7. **Обложка** (только с `--cover` или по его просьбе): Edit cover → **Import** открывает окно выбора файла,
   оно работает только с `request_full_control` (~15 с): `cmd+shift+g` → путь `…-cover.png` из шага 2 →
   Return → Return → Done → `release_full_control`. Отказ в полном контроле — стандартная обложка, сказать ему.
8. **Второе «да».** `app_screenshot` окна Share, отправить ему (аккаунт, подпись, обложка видны). Ждать «да».
9. **Share.** Ещё раз скриншот: аккаунт и счётчик те же → клик Share. «Uploading video…» → «Waiting for
   processing…» → окно закрывается само (~1 мин). Ошибка в окне — показать её дословно, не повторять.
10. **Проверка.** Встроенный браузер: `instagram.com/<ник>/reels/` (cookie — отклонить необязательные,
    окно входа закрыть), ссылки `a[href*="/reel/"]`, у верхней — `og:description` = подпись. В `PUBLISH.md`
    заменить «Статус: ждёт «да»» на «опубликовано <дата время> через Edits» и ссылку.
11. `app_release`, отчёт.

## Отчёт

Коротко: ссылка на пост, время, аккаунт, обложка (своя/стандартная), что не проверено. Если в профиле
появилось что-то, чего он не просил, — сказать, не удалять. Звук не прослушан — фраза из CLAUDE.md.
