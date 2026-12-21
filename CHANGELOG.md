# Changelog

## 1.1.0

- Only activate for DeepSeek models on OpenCode Go (`opencode-go/deepseek-*`) and the official DeepSeek API
  (`deepseek/deepseek-*`): banners, header badge and cost are hidden for Claude, GPT, GLM, Kimi and other models.
  `/peak` also reports when peak hours are active but the current model is not a supported DeepSeek model.
- Recalculate peak cost from token counts: OpenCode reports `$0` for Go subscription turns and base off-peak
  cost for official DeepSeek API turns. Peak-hour DeepSeek assistant turns show the ×2 cost in
  `session.message.footer` (Go limit or DeepSeek API), and during peak the session header badge shows the
  recalculated session spend (peak turns ×2, off-peak ×1). Prices come from the live `/api/model` catalog with
  a built-in fallback table.
- New keys in all locale catalogs (`goCost`, `goCostPeak`, `apiCost`, `apiCostPeak`, `statusTitleModelOff`, `statusDescModelOff`).

## 1.0.0

- Initial release: peak-hours alert banner in the session (`composer.before`) and on the home screen
  (`home.main`), compact `session.header` badge, `/peak` status command.
- Schedule: Mon–Fri 01:00–04:00 and 06:00–10:00 UTC, ×2 for DeepSeek V4.1 Flash / V4 Pro on OpenCode Go;
  Chinese public holidays 2026–2027 off-peak.
- UI strings localized to all 63 languages available in OpenCode Desktop settings plus English; local times
  and time zone follow the system clock/time zone and interface language.
