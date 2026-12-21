// Declarative UI for the peak-hours alert banner (contract 1.22).
// All strings arrive already localized from init.js (I18n.T / I18n.Date).

const ui = require("@opencode/ui");

function banner(props) {
    const { text, home } = props;
    return ui.frame(
        {
            key: home ? "peak-home-banner" : "peak-session-banner",
            w: "full",
            direction: "row",
            align: "center",
            gap: 12,
            px: 14,
            py: 10,
            fill: "status-warning-bg",
            border: "status-warning",
            borderWidth: 1,
            radius: 10,
            role: "status",
            label: text.statusTitlePeak,
        },
        [
            ui.icon("clock", {
                key: "peak-icon",
                size: 20,
                color: "status-warning",
            }),
            ui.col({ key: "peak-text", grow: 1, minW: 0, gap: 2 }, [
                ui.row({ key: "peak-title-row", align: "center", gap: 8, minW: 0 }, [
                    ui.badge({
                        key: "peak-badge",
                        text: text.badge,
                        variant: "warning",
                        highContrast: true,
                    }),
                    ui.text(text.title, {
                        key: "peak-title",
                        size: 13,
                        weight: "medium",
                        color: "text-strong",
                        noWrap: true,
                        truncate: true,
                    }),
                ]),
                ui.text(text.subtitle, {
                    key: "peak-subtitle",
                    size: 12,
                    color: "text-base",
                    wrap: true,
                }),
                ui.text(text.schedule, {
                    key: "peak-schedule",
                    size: 11,
                    color: "text-weak",
                    wrap: true,
                }),
            ]),
            ui.col({ key: "peak-countdown", align: "end", justify: "center", gap: 1, shrink: false }, [
                ui.text(text.remaining, {
                    key: "peak-remaining",
                    size: 15,
                    weight: "medium",
                    mono: true,
                    tabular: true,
                    color: "status-warning",
                    noWrap: true,
                }),
                ui.text(text.remainingLabel, {
                    key: "peak-remaining-label",
                    size: 10,
                    color: "text-weak",
                    noWrap: true,
                }),
            ]),
        ],
    );
}

function sessionBanner(text) {
    return ui.box({ key: "peak-session-wrap", w: "full", pb: 8 }, [banner({ text, home: false })]);
}

function homeBanner(text) {
    return ui.box(
        { key: "peak-home-wrap", w: "full", align: "center", px: 24, pb: 12 },
        [ui.box({ key: "peak-home-inner", w: "full", maxW: 760 }, [banner({ text, home: true })])],
    );
}

module.exports = { banner, sessionBanner, homeBanner };
