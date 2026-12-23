# opencode-peak-hours

[![npm version](https://img.shields.io/npm/v/opencode-peak-hours)](https://www.npmjs.com/package/opencode-peak-hours)
[![CI](https://github.com/morgancheus/opencode-peak-hours/actions/workflows/ci.yml/badge.svg)](https://github.com/morgancheus/opencode-peak-hours/actions/workflows/ci.yml)
[![license](https://img.shields.io/npm/l/opencode-peak-hours)](LICENSE)

Psychoscript GUI plugin for OpenCode Desktop (Rune, contract 1.22): warns you while DeepSeek V4.1 Flash
and V4 Pro on OpenCode Go or the official DeepSeek API are billed at **×2**, and recalculates the peak cost.
The plugin stays hidden unless a DeepSeek model on OpenCode Go (`opencode-go/deepseek-*`) or the official
DeepSeek API (`deepseek/deepseek-*`) is active in the composer. OpenCode Go prices, peak windows and the
multiplier come from the live Go model catalog, so OpenCode changes apply without a plugin update.

![Demo: the peak-hours banner appears above the composer when a peak window starts, then on the home screen](https://raw.githubusercontent.com/morgancheus/opencode-peak-hours/main/docs/demo.gif)

*Off-peak the plugin draws nothing. When a peak window starts, the banner shows up above the composer and on the home screen, the `Peak ×2` badge appears in the session header, and peak turns show their recalculated ×2 cost under each message.*

![Peak-hours banner above the composer in OpenCode Desktop](https://raw.githubusercontent.com/morgancheus/opencode-peak-hours/main/docs/peak-session.png)

![Peak-hours banner on the home screen](https://raw.githubusercontent.com/morgancheus/opencode-peak-hours/main/docs/peak-home.png)

- **In the session** — a yellow banner above the composer with the countdown, local time and the schedule.
- **Home screen** — the same banner above the session list.
- **Session header** — in Settings › Plugins: a switch for the compact `Peak ×2` badge with a live `H:MM:SS`
  countdown to the end of the peak window (on by default) and a second switch for the session's total
  recalculated spend next to the badge (off by default). The badge stays visible even when the banner is hidden.
- **Hideable banner** — the close (×) button on the banner, the `/peak-banner` command or the `hideBanner` option
  hides the warning banner above the chat input and on the home screen; the choice is saved persistently and
  `/peak-banner` shows the banner again.
- Outside peak hours the plugin draws nothing.
- **`/peak`** — toast with the current status, next change and schedule.
- **Peak cost recalculation** — assistant turns of DeepSeek that ran during peak show the recalculated ×2 cost below the message in the chat (Go limit or DeepSeek API; a `×2` badge plus a plain label, and the line disappears automatically when the peak window ends); with the header mode `full` the session header also shows the session's total recalculated spend (peak turns ×2, off-peak ×1) computed from token counts. OpenCode reports `$0` for Go subscription turns and base off-peak cost for official API turns.
- **DeepSeek only** — banners, badge and cost display never appear when the active model is not a DeepSeek model on OpenCode Go or the official DeepSeek API.
- **Live OpenCode Go catalog** — prices (`cost.text.input/output/cache`), peak windows and the multiplier
  are read from `https://opencode.ai/inference/go/v1/models` (`cost.multipliers`: `utc_days`, `utc_hours`,
  `all`/`any`), cached in the plugin store and refreshed every 10 minutes, with the built-in schedule/prices
  as fallback. The only network capability is used for this catalog request; no user data is sent.
- **System time zone** — local windows and times come from `I18n.Date`, so they follow the OS clock and zone.
- **App language** — 63 OpenCode language catalogs + English; switches with OpenCode's interface language.

## Schedule

OpenCode Go windows come from the live catalog. Current values (DeepSeek V4.1 Flash and V4 Pro):

| Period | UTC | Example (UTC+3) |
| --- | --- | --- |
| Peak ×2 | Mon–Fri 01:00–04:00 and 06:00–10:00 UTC | 04:00–07:00 and 09:00–13:00 |
| Off-peak | all other hours, weekends | — |

Chinese statutory public holidays (2026–2027) are off-peak as well; the catalog does not carry holidays, so
that list stays local (`HOLIDAY_RANGES` in `gui/schedule.js`). The official DeepSeek API provider keeps the
built-in schedule and prices and is not priced from the Go catalog.

## Options

Options are passed through the plugin's `opencode.json(c)` entry:

```jsonc
{
  "plugins": [
    {
      "package": "opencode-peak-hours@latest",
      "options": {
        "hideBanner": false,
        "headerMode": "badge",
        "catalogUrl": "https://opencode.ai/inference/go/v1/models",
        "refreshMinutes": 10
      }
    }
  ]
}
```

| Option | Default | Description |
| --- | --- | --- |
| `hideBanner` | `false` | Hide the warning banner above the chat input and on the home screen. The close (×) button on the banner and the `/peak-banner` command toggle the same setting persistently; it is also in Settings › Plugins. |
| `headerMode` | `badge` | Session header during peak: `off` (nothing), `badge` (`Peak ×2` badge with the countdown to the end of peak) or `full` (badge, countdown and session spend, computed from token counts). In Settings › Plugins this is two switches (badge, session spend); the ×2 cost under each message in the chat stays while peak hours are active. |
| `catalogUrl` | `https://opencode.ai/inference/go/v1/models` | OpenCode Go model catalog URL. Only `http://` and `https://` are accepted. |
| `refreshMinutes` | `10` | How often to refresh the Go catalog (1–1440). Failed requests retry after 1 minute. |

## Install

```sh
opencode plugin add opencode-peak-hours@latest
```

Then fully quit OpenCode Desktop, relaunch and confirm **Enable plugin Peak hours**
(capabilities: `network` — used only to fetch the OpenCode Go model catalog).

Or load a local checkout from `~/.config/opencode/opencode.jsonc`:

```jsonc
{
  "plugins": [
    "/absolute/path/to/opencode-peak-hours"
  ]
}
```

OpenCode also discovers a folder placed at `~/.config/opencode/plugins/peak-hours/` (copy `gui/*` there).

## Slots

| Slot | What |
| --- | --- |
| `composer.before` | Banner above the composer (session and new-session draft); hidden when `hideBanner` is on |
| `home.main` | Banner on the home screen above the session list; hidden when `hideBanner` is on |
| `Settings › Plugins` (`AddSetting`) | Banner on/off switch; header badge switch (`off` / `badge`) and header session-spend switch (`badge` / `full`) |
| `session.header` | During peak: `Peak ×2` badge with a live countdown to the end of the window, plus the recalculated session spend when `headerMode` is `full` (hidden when `off`) |
| `session.message.footer` | Recalculated ×2 cost under each DeepSeek assistant turn that ran during peak, shown only while the peak window is active |

## Package layout

```text
opencode-peak-hours/
├── package.json          exports "./gui-experimental" -> "./gui/plugin.toml"
└── gui/
    ├── plugin.toml       id peak-hours, contract 1.22, version 1.2.2, capabilities ["network"]
    ├── init.js           window half: timer, I18n, slots, commands, Go catalog fetch
    ├── config.js         option normalization (hideBanner, headerMode, catalogUrl, refreshMinutes)
    ├── view.js           declarative banner UI, header badge, footer cost
    ├── schedule.js       default UTC windows, Chinese holidays, catalog rule derivation
    ├── pricing.js        Go catalog parsing/prices, DeepSeek cost, multipliers
    └── locales/          en, ru + 62 more OpenCode language catalogs
```

## Development

```sh
npm test        # schedule, pricing, Go catalog/rules, options, model gating, locale catalog consistency
npm run check   # package.json <-> plugin.toml sanity, node --check, locale keys
```

Load check with OpenCode Desktop:

```sh
RUNE_DIRS_ROOT=/tmp/oc-pkg-test \
  /Applications/OpenCode.app/Contents/MacOS/OpenCode \
  --plugin-dir "$PWD" --plugin-index
```

## Source of truth

- [OpenCode Go model catalog](https://opencode.ai/inference/go/v1/models) — live prices and peak multipliers
  (`cost.text`, `cost.multipliers`) for OpenCode Go models.
- [OpenCode Go docs](https://opencode.ai/docs/console/go/) — peak windows and ×2 multiplier for DeepSeek models on Go.
- [DeepSeek API pricing](https://api-docs.deepseek.com/quick_start/pricing) — peak / off-peak ×2 rule for DeepSeek V4.1 Flash / V4 Pro.
- Chinese public holiday notices (2026, 2027) — State Council General Office (holidays are local in `gui/schedule.js`).

## License

MIT
