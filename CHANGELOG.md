# Changelog

## 1.2.3

- The recalculated cost line under chat messages now disappears automatically when the peak window ends
  (no window refresh needed): the footer is shown only while peak hours are active.
- Drop the redundant `×2` from the message footer label (`Go limit: $…` / `DeepSeek API: $…`); the warning
  `×2` badge at the start of the line already carries the multiplier. Removed the now-unused `goCostPeak`
  and `apiCostPeak` locale keys.

## 1.2.2

- Fix the session header setting in Settings › Plugins: the dropdown did not open (`ui.select` popped an empty
  menu inside a plugin settings row). Replaced with two switches: show the `Peak ×2` badge with the live
  countdown (on by default) and show the session's recalculated spend next to the badge (off by default).

## 1.2.1

- Add a close (×) button to the warning banner above the chat input and on the home screen: it hides the banner
  persistently (same store flag as `/peak-banner`, which restores it).
- Session header during peak is now configurable in Settings › Plugins: `headerMode` — `off` (nothing),
  `badge` (compact `Peak ×2` badge with a live `H:MM:SS` countdown to the end of the peak window, default) or
  `full` (badge, countdown and the recalculated session spend). The ×2 cost under each message in the chat
  always stays. The banner switch is in Settings › Plugins too.
- Localize every UI string into all 64 OpenCode language catalogs (new keys `bannerClose`, `settingBannerTitle`,
  `settingBannerDesc`, `settingHeaderTitle`, `settingHeaderDesc`, `headerModeOff`, `headerModeBadge`,
  `headerModeFull`, and the updated banner/status/cost strings).

## 1.2.0

- Use the live OpenCode Go model catalog (`https://opencode.ai/inference/go/v1/models`) for the Go provider:
  prices come from each model's `cost.text`, and peak windows/multipliers are derived from its
  `cost.multipliers` conditions (`utc_days`, `utc_hours`, `all`/`any`). The catalog is cached in the plugin
  store, refreshed every 10 minutes (option `refreshMinutes`) and kept with the built-in fallback schedule/table.
  New Go models and price/schedule changes apply without a plugin update. The official DeepSeek API provider
  keeps its own local prices and schedule. The plugin now declares `capabilities = ["network"]` for this request.
- Add option `hideBanner` and command `/peak-banner`: hide the warning banner above the composer and on the home
  screen, leaving only the session header badge in the top-right corner. The choice is saved persistently.
- New keys in all locale catalogs (`bannerCommandTitle`, `bannerCommandDesc`, `bannerHiddenTitle`,
  `bannerHiddenDesc`, `bannerShownTitle`, `bannerShownDesc`).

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
