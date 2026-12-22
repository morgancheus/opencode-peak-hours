# Contributing

Thanks for helping improve `opencode-peak-hours`!

## Development

Requirements: Node.js 22+ for tests; OpenCode Desktop 2.6.4+ to run the plugin live.

```sh
npm test          # schedule, holidays, countdown parts, locale catalog checks
npm run check     # package.json <-> plugin.toml sanity, node --check, locale key check
npm pack --dry-run
```

Load the local checkout in OpenCode Desktop:

```sh
RUNE_DIRS_ROOT=/tmp/oc-pkg-test \
  /Applications/OpenCode.app/Contents/MacOS/OpenCode \
  --plugin-dir "$PWD" --plugin-index
```

## Guidelines

- Keep the plugin zero-build and dependency-free: only built-in `@opencode/plugin` and `@opencode/ui`.
- The only capability is `network` — used solely for `GET https://opencode.ai/inference/go/v1/models`
  (Go prices, peak windows and multipliers). Do not add other capabilities or send user data.
- Go prices and `cost.multipliers` conditions (`utc_days`, `utc_hours`, `all`/`any`) are read from the live
  Go catalog; `gui/schedule.js` keeps the fallback schedule and `HOLIDAY_RANGES` (the catalog has no holidays).
  Do not hardcode new Go prices or peak windows in the plugin — only update the fallback if necessary.
- UI strings live in `gui/locales/<lang>.json`. When adding a key, add it to `en.json` first, then translate it
  into every locale listed in `test/schedule.test.js` (`OpenCode` language ids, including `zht` for Traditional Chinese).
- Keep placeholders (`{{time}}`, `{{zone}}`, `{{remaining}}`, `{{windows}}`, `{{utc}}`, `{{h}}`, `{{m}}`) intact.
- Update `plugin.toml` version together with `package.json` (see `CHANGELOG.md`).
- Any change to plugin files changes the trust hash — mention the need to re-enable the plugin in the PR.
- Add new Chinese statutory holiday ranges to `gui/schedule.js` when the State Council publishes the next year.

## Reporting issues

Use the GitHub issue templates and include OpenCode version, plugin version, OS, time zone and interface language.
