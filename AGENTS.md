# AGENTS.md — opencode-peak-hours

Psychoscript GUI-плагин OpenCode Desktop (contract 1.22): алерт часов пик ×2 для
DeepSeek V4.1 Flash / V4 Pro на OpenCode Go и официальном DeepSeek API; пересчёт стоимости в пиковые часы.
Активен только при модели `opencode-go/deepseek-*` или `deepseek/deepseek-*` в композере; другие модели — слоты пустые.
Цены OpenCode Go и окна/множитель пика берутся из живого каталога Go (`https://opencode.ai/inference/go/v1/models`),
официальный DeepSeek API — локальные цены/расписание; баннер можно скрыть (`hideBanner` / `/peak-banner`).

## Где что лежит

- Исходники: `~/AI/opencode-peak-hours/` (`package.json`, `gui/{plugin.toml,init.js,config.js,schedule.js,pricing.js,view.js,locales/*.json}`, `test/`, `scripts/`, `docs/`)
- Установленная копия (auto-discovery): `~/.config/opencode/plugins/peak-hours/` (`rsync -a --delete gui/ ...`)
- Публикация: GitHub `morgancheus/opencode-peak-hours`, npm `opencode-peak-hours`
- Заметка: `~/Documents/Second Brain/Система/Плагин OpenCode — часы пик (peak-hours).md`

## Команды

- Синтаксис/пакет/локали: `npm run check`
- Тесты: `npm test` (21 тест: расписание, Go-каталог и правила, цены/стоимость, опции, гейт по модели, сверка 64 каталогов локалей и плейсхолдеров)
- Проверка загрузки: `RUNE_DIRS_ROOT=/private/tmp/oc_peak_index /Applications/OpenCode.app/Contents/MacOS/OpenCode --plugin-dir ~/AI/opencode-peak-hours --plugin-index`
- Установка: `rsync -a --delete ~/AI/opencode-peak-hours/gui/ ~/.config/opencode/plugins/peak-hours/`
- Публикация: git push origin main, `gh release create v1.2.2`, `npm publish --access public`

## Правила и грабли

- Capabilities: только `["network"]` — для `GET` каталога Go (`config.js`: `catalogUrl`, `refreshMinutes`, `hideBanner`).
  Каталог кэшируется в `Store` (`goCatalog`), повтор при ошибке через 1 мин; парсер — `pricing.parseGoCatalog`.
- Расписание Go: окна/множитель выводятся из `cost.multipliers` каталога (`schedule.ruleFromMultipliers`:
  `utc_days`, `utc_hours`, `all`/`any`, `factor`); запасное жёсткое расписание — `DEFAULT_RULE` в `schedule.js`
  (пн–пт 01:00–04:00 и 06:00–10:00 UTC, ×2). Праздники КНР в каталоге не заданы — остаются `HOLIDAY_RANGES`
  в `schedule.js`; добавлять новые годы по постановлениям Госсовета КНР. Официальный `deepseek/*` всегда на
  `DEFAULT_RULE` и локальных ценах, Go-каталог его не ценит.
- Время/зона — только `System.Now()` и `I18n.Date(ms, "time"|"timeZone")`, без захардкоженной Москвы.
- Модель/стоимость: `Composer.Model()` + `Sessions.Routed()` (гейт `isDeepSeekGo`), цены Go — из живого каталога
  (`priceFor(..., goCatalog)`), официальный API — `/api/model` + запасная таблица в `pricing.js`; стоимость шага =
  input×input + (output+reasoning)×output + cache.read×cacheRead × множитель `schedule.factorAt(time.created, rule)`.
  `session.message.footer` берёт время шага через `Server.Resource(/api/session/<id>/message/<messageId>)`;
  итог сессии — пагинация `Server.RequestAsync`.
- Баннер над композером и на Home скрывается при `snap.bannerHidden` (кнопка × на баннере, опция `hideBanner`
  или `/peak-banner`, хранится в `Store` `bannerHidden`).
  Кнопка × зовёт `hideBanner()` (тот же тост, что и `/peak-banner`; вернуть — `/peak-banner`).
- Шапка сессии (`session.header`): режим из `Store` `headerMode` / опции `headerMode` (`config.js`):
  `off` — ничего, `badge` (по умолчанию) — бейдж `Пик ×2` + таймер обратного отсчёта `H:MM:SS` до конца окна,
  `full` — бейдж с таймером + расход сессии (`ensureSessionSpend`, пагинация `/api/session/<id>/message`
  только при `full`). Сигнатура пика в `signatureOf` включает секунды, когда шапка не `off` (таймер тикает
  раз в секунду); подписи баннера по-прежнему в минутах. Стоимость ×2 под каждым сообщением
  (`session.message.footer`) показывается только пока `snap.peak` (исчезает сама на границе пика по тику
  `refresh`/`changed.Fire`, без обновления окна) и использует подписи `goCost`/`apiCost` без «×2» —
  множитель даёт бейдж `×2` в начале строки (ключи `goCostPeak`/`apiCostPeak` удалены из всех локалей).
  Выбор в Settings › Plugins (`ctx.AddSetting`) — только
  переключатели `ui.switch`: плашка (`peak-banner`), бейдж шапки (`peak-header`: on=`badge`/off=`off`) и
  расход в шапке (`peak-header-cost`: on=`full`/off=`badge`, disabled при `off`). **Грабли:** `ui.select` в
  `AddSetting`-строке не раскрывается (popup-menu в дереве с нулевым rect, пункты не видны) — 1.2.2 заменил
  select на два `ui.switch`. После смены — `Refresh()` строк.
- Все UI-строки переведены во все 64 локали (`ru`/`en` вручную, остальные Google Translate / MyMemory для `kab`).
- Строки UI — в `gui/locales/<id>.json`: `en`, `ru` и 62 языка OpenCode Desktop (id из
  `Settings → Language`, включая `zht`). Ключи и плейсхолдеры обязаны совпадать с `en.json`.
- `I18n.Date` для локальных окон, `I18n.List` для перечисления окон, подписи — `I18n.T`.
- Правка файлов плагина меняет trust-хэш: после установки — `Cmd+Q` OpenCode и **Enable plugin Peak hours**.
- Изолированный UI-тест: в копии подменять `nowMs()` на пиковое время (`System.Now()` в `--inspect-socket`
  отдаёт виртуальное время, не реальное); изолированный root по умолчанию может быть на английском даже при ru-системе.
