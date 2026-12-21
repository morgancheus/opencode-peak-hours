# AGENTS.md — opencode-peak-hours

Psychoscript GUI-плагин OpenCode Desktop (contract 1.22): алерт часов пик ×2 для
DeepSeek V4.1 Flash / V4 Pro на OpenCode Go и официальном DeepSeek API; пересчёт стоимости в пиковые часы.
Активен только при модели `opencode-go/deepseek-*` или `deepseek/deepseek-*` в композере; другие модели — слоты пустые.

## Где что лежит

- Исходники: `~/AI/opencode-peak-hours/` (`package.json`, `gui/{plugin.toml,init.js,schedule.js,pricing.js,view.js,locales/*.json}`, `test/`, `scripts/`, `docs/`)
- Установленная копия (auto-discovery): `~/.config/opencode/plugins/peak-hours/` (`rsync -a --delete gui/ ...`)
- Публикация: GitHub `morgancheus/opencode-peak-hours`, npm `opencode-peak-hours`
- Заметка: `~/Documents/Second Brain/Система/Плагин OpenCode — часы пик (peak-hours).md`

## Команды

- Синтаксис/пакет/локали: `npm run check`
- Тесты: `npm test` (14 тестов: расписание, цены/стоимость, гейт по модели, сверка 64 каталогов локалей и плейсхолдеров)
- Проверка загрузки: `RUNE_DIRS_ROOT=/private/tmp/oc_peak_index /Applications/OpenCode.app/Contents/MacOS/OpenCode --plugin-dir ~/AI/opencode-peak-hours --plugin-index`
- Установка: `rsync -a --delete ~/AI/opencode-peak-hours/gui/ ~/.config/opencode/plugins/peak-hours/`
- Публикация: git push origin main, `gh release create v1.0.0`, `npm publish --access public`

## Правила и грабли

- Расписание: пн–пт 01:00–04:00 и 06:00–10:00 UTC, ×2, праздники КНР off-peak (список `HOLIDAY_RANGES` в `schedule.js`);
  добавлять новые годы по постановлениям Госсовета КНР.
- Время/зона — только `System.Now()` и `I18n.Date(ms, "time"|"timeZone")`, без захардкоженной Москвы.
- Модель/стоимость: `Composer.Model()` + `Sessions.Routed()` (гейт `isDeepSeekGo`), цены — `/api/model` с запасной
  таблицей в `pricing.js`; стоимость шага = input×input + (output+reasoning)×output + cache.read×cacheRead,
  ×2 если `schedule.periodAt(time.created).peak`. Go — `isDeepSeekGo`, офиц. API — `isDeepSeekApi` (оба в `isDeepSeekModel`).
  `session.message.footer` берёт время шага через
  `Server.Resource(/api/session/<id>/message/<messageId>)`; итог сессии — пагинация `Server.RequestAsync`.
- Строки UI — в `gui/locales/<id>.json`: `en`, `ru` и 62 языка OpenCode Desktop (id из
  `Settings → Language`, включая `zht`). Ключи и плейсхолдеры обязаны совпадать с `en.json`.
- `I18n.Date` для локальных окон, `I18n.List` для перечисления окон, подписи — `I18n.T`.
- Правка файлов плагина меняет trust-хэш: после установки — `Cmd+Q` OpenCode и **Enable plugin Peak hours**.
- Изолированный UI-тест: в копии подменять `nowMs()` на пиковое время (`System.Now()` в `--inspect-socket`
  отдаёт виртуальное время, не реальное); изолированный root по умолчанию может быть на английском даже при ru-системе.
