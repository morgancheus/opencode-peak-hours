// Declarative UI for the peak-hours alert banner (contract 1.22).
// All strings arrive already localized from init.js (I18n.T / I18n.Date).

const ui = require("@opencode/ui");

function banner(props) {
    const { text, home, onClose } = props;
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
            ui.iconButton({
                key: "peak-close",
                icon: "close",
                variant: "ghost",
                size: "small",
                color: "text-base",
                label: text.bannerClose,
                help: text.bannerClose,
                onPress: onClose,
            }),
        ],
    );
}

function headerStatus(text, costLine) {
    const children = [
        ui.badge({
            key: "peak-header-badge",
            text: text.headerBadge,
            variant: "warning",
            highContrast: true,
            icon: "clock",
            help: text.headerHelp,
        }),
        ui.text(text.headerCountdown, {
            key: "peak-header-countdown",
            size: 12,
            color: "status-warning",
            mono: true,
            tabular: true,
            noWrap: true,
        }),
    ];
    if (costLine) {
        children.push(
            ui.text(costLine, {
                key: "peak-header-cost",
                size: 11,
                color: "status-warning",
                mono: true,
                tabular: true,
                noWrap: true,
            }),
        );
    }
    return ui.row({ key: "peak-header-row", align: "center", gap: 6 }, children);
}

function footerCost(text) {
    return ui.row({ key: "peak-footer-row", align: "center", gap: 6, py: 2 }, [
        ui.badge({
            key: "peak-footer-badge",
            text: "×2",
            variant: "warning",
            highContrast: true,
            mono: true,
        }),
        ui.text(text, {
            key: "peak-footer-text",
            size: 11,
            color: "status-warning",
            mono: true,
            tabular: true,
            noWrap: true,
        }),
    ]);
}

function sessionBanner(text, onClose) {
    return ui.box({ key: "peak-session-wrap", w: "full", pb: 8 }, [banner({ text, home: false, onClose })]);
}

function homeBanner(text, onClose) {
    return ui.box(
        { key: "peak-home-wrap", w: "full", align: "center", px: 24, pb: 12 },
        [ui.box({ key: "peak-home-inner", w: "full", maxW: 760 }, [banner({ text, home: true, onClose })])],
    );
}

module.exports = { banner, sessionBanner, homeBanner, headerStatus, footerCost };
