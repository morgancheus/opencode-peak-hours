# Security

`opencode-peak-hours` is a local OpenCode Desktop GUI plugin. It runs no server and sends no user data anywhere.

It declares one capability in `plugin.toml` (`capabilities = ["network"]`), used only for a read-only
`GET https://opencode.ai/inference/go/v1/models` request (configurable via `catalogUrl`) to load current
OpenCode Go prices, peak windows and multipliers. The parsed catalog is cached in OpenCode's plugin store.
Everything else is local:

- reads the system clock (`System.Now`) and the interface language/time zone (`I18n.Locale`, `I18n.Date`);
- reads the active model and local session messages through OpenCode's `Composer`, `Sessions` and `Server` services;
- saves the `hideBanner` toggle in OpenCode's plugin store (`Store`);
- draws declarative UI (`ui.*`) in slots, shows toasts and exposes the `/peak` and `/peak-banner` commands.

If you find a security issue, please open a private security advisory on GitHub:
https://github.com/morgancheus/opencode-peak-hours/security/advisories/new
