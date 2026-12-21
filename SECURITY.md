# Security

`opencode-peak-hours` is a local OpenCode Desktop GUI plugin. It runs no server, makes no network requests and
sends no data anywhere.

It declares no capabilities in `plugin.toml` (`capabilities = []`). Everything it does is local:

- reads the system clock (`System.Now`) and the interface language/time zone (`I18n.Locale`, `I18n.Date`);
- draws declarative UI (`ui.*`) in slots, shows a toast and exposes the `/peak` command.

If you find a security issue, please open a private security advisory on GitHub:
https://github.com/morgancheus/opencode-peak-hours/security/advisories/new
