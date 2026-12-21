// Peak hours for OpenCode Desktop — Psychoscript GUI plugin, contract 1.22.
// Shows a warning banner in the session (above the composer) and on the home
// screen while DeepSeek V4.1 Flash / V4 Pro on OpenCode Go are billed at ×2:
// Mon–Fri 01:00–04:00 and 06:00–10:00 UTC, excluding Chinese public holidays.
// Times are shown in the system time zone and the app's interface language.

const plugin = require("@opencode/plugin");
const ui = require("@opencode/ui");
const schedule = require("./schedule");
const { sessionBanner, homeBanner } = require("./view");

const WINDOWS_UTC_TEXT = "01:00–04:00, 06:00–10:00";

module.exports = plugin.defineWindow((ctx) => {
    const System = ctx.GetService("System");
    const I18n = ctx.GetService("I18n");
    const Toast = ctx.GetService("Toast");
    const changed = ctx.CreateSignal();

    let disposed = false;
    let version = 0;
    let snap = buildSnapshot();
    let signature = signatureOf(snap);

    function nowMs() {
        return System.Now();
    }

    function localeId() {
        try {
            const loc = I18n.Locale();
            return loc && loc.id ? loc.id : "en";
        } catch (e) {
            return "en";
        }
    }

    function T(key, args) {
        try {
            return I18n.T(key, args);
        } catch (e) {
            return key;
        }
    }

    function buildSnapshot() {
        const now = nowMs();
        const status = schedule.computeStatus(now);
        return {
            now,
            peak: status.peak,
            windowEndAt: status.windowEndAt || 0,
            remainingMs: status.remainingMs,
            nextChangeAt: status.nextChangeAt,
            nextKind: status.nextKind,
            windows: schedule.windowInstants(now),
        };
    }

    function signatureOf(s) {
        if (!s.peak) return `off:${s.nextChangeAt}`;
        // Countdown is shown in whole minutes; rebuild only when the minute ticks.
        return `peak:${s.windowEndAt}:${Math.ceil(s.remainingMs / 60000)}`;
    }

    function refresh(force) {
        if (disposed) return;
        const next = buildSnapshot();
        const nextSig = signatureOf(next);
        if (force || nextSig !== signature) {
            snap = next;
            signature = nextSig;
            version++;
            changed.Fire();
        }
    }

    function memoVersion() {
        return `${version}:${signature}:${localeId()}`;
    }

    function formatTime(ms) {
        try {
            return I18n.Date(ms, "time");
        } catch (e) {
            return new Date(ms).toISOString().slice(11, 16);
        }
    }

    function durationText(ms) {
        const parts = schedule.durationParts(ms);
        if (parts.kind === "lt") return T("durLt");
        if (parts.kind === "hm") return T("durHm", { h: parts.h, m: parts.m });
        if (parts.kind === "h") return T("durH", { h: parts.h });
        return T("durM", { m: parts.m });
    }

    function texts() {
        const s = snap;
        const zone = (() => {
            try {
                return I18n.Date(s.now, "timeZone");
            } catch (e) {
                return "UTC";
            }
        })();
        const localWindows = s.windows.map((w) => `${formatTime(w.startMs)}–${formatTime(w.endMs)}`);
        let windows;
        try {
            windows = I18n.List(localWindows);
        } catch (e) {
            windows = localWindows.join(" / ");
        }
        const remaining = durationText(s.remainingMs);
        const endTime = s.windowEndAt ? formatTime(s.windowEndAt) : "";
        const nextTime = formatTime(s.nextChangeAt);
        const ctxArgs = { time: endTime, zone, remaining, windows, utc: WINDOWS_UTC_TEXT };
        const offArgs = { time: nextTime, zone, windows, utc: WINDOWS_UTC_TEXT };
        return {
            badge: T("badge"),
            title: T("title"),
            subtitle: T("subtitle", ctxArgs),
            schedule: T("schedule", ctxArgs),
            remaining,
            remainingLabel: T("remainingLabel"),
            headerBadge: T("headerBadge"),
            headerHelp: T("headerHelp", { time: endTime, zone }),
            statusTitlePeak: T("statusTitlePeak"),
            statusDescPeak: T("statusDescPeak", ctxArgs),
            statusTitleOff: T("statusTitleOff"),
            statusDescOff: T("statusDescOff", offArgs),
        };
    }

    function statusToast() {
        refresh(true);
        const t = texts();
        if (snap.peak) {
            Toast.Show({
                title: t.statusTitlePeak,
                description: t.statusDescPeak,
                variant: "warning",
                icon: "clock",
                duration: 10,
            });
            return;
        }
        Toast.Show({
            title: t.statusTitleOff,
            description: t.statusDescOff,
            variant: "default",
            icon: "clock",
            duration: 10,
        });
    }

    // ---- contributions ---------------------------------------------------------

    // Session alert sits right above the composer (session and new-session draft).
    ctx.AddSlot({
        id: "session-alert",
        at: "composer.before",
        order: 50,
        render: (view) => {
            if (!snap.peak) return null;
            return view.Memo("peak-session", memoVersion(), () => sessionBanner(texts()));
        },
    });

    // Home screen alert above the session list.
    ctx.AddSlot({
        id: "home-alert",
        at: "home.main",
        order: 100,
        render: (view) => {
            if (!snap.peak) return null;
            return view.Memo("peak-home", memoVersion(), () => homeBanner(texts()));
        },
    });

    // Compact status badge in the session header while peak is active.
    ctx.AddSlot({
        id: "session-header-badge",
        at: "session.header",
        order: 50,
        render: (view) => {
            if (!snap.peak) return null;
            return view.Memo("peak-header", memoVersion(), () => {
                const t = texts();
                return ui.badge({
                    key: "peak-header-badge",
                    text: t.headerBadge,
                    variant: "warning",
                    highContrast: true,
                    icon: "clock",
                    help: t.headerHelp,
                });
            });
        },
    });

    ctx.AddCommand({
        id: "status",
        title: T("commandTitle"),
        description: T("commandDesc"),
        group: T("commandGroup"),
        slash: { name: "peak" },
        run: statusToast,
    });

    // Keep the countdown and the peak/off-peak boundary fresh.
    task.spawn(async () => {
        while (!disposed) {
            await task.wait(1);
            if (disposed) return;
            refresh(false);
        }
    });

    try {
        I18n.Changed.Connect(() => {
            if (!disposed) refresh(true);
        });
    } catch (e) {}

    ctx.Disposing.Connect(() => {
        disposed = true;
    });
});
