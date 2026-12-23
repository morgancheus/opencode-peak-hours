// Pure option normalization for the peak-hours plugin (no host APIs).

const DEFAULT_CATALOG_URL = "https://opencode.ai/inference/go/v1/models";

const DEFAULTS = Object.freeze({
    hideBanner: false,
    headerMode: "badge",
    catalogUrl: DEFAULT_CATALOG_URL,
    refreshMinutes: 10,
});

function normalizeHeaderMode(value, fallback) {
    if (typeof value !== "string") return fallback;
    const s = value.trim().toLowerCase();
    if (s === "off" || s === "none" || s === "hidden" || s === "false" || s === "0") return "off";
    if (s === "badge" || s === "badge-only" || s === "only" || s === "true" || s === "1") return "badge";
    if (s === "full" || s === "badge+cost" || s === "all" || s === "both") return "full";
    return fallback;
}

function toBool(value, fallback) {
    if (typeof value === "boolean") return value;
    if (typeof value === "number") return value !== 0;
    if (typeof value === "string") {
        const s = value.trim().toLowerCase();
        if (s === "false" || s === "0" || s === "off" || s === "no") return false;
        if (s === "true" || s === "1" || s === "on" || s === "yes") return true;
    }
    return fallback;
}

function normalizeOptions(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const rawUrl = typeof src.catalogUrl === "string" ? src.catalogUrl.trim() : "";
    const catalogUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : DEFAULTS.catalogUrl;
    const minutes = Number(src.refreshMinutes);
    return {
        hideBanner: toBool(src.hideBanner, DEFAULTS.hideBanner),
        headerMode: normalizeHeaderMode(src.headerMode, DEFAULTS.headerMode),
        catalogUrl,
        refreshMinutes:
            Number.isFinite(minutes) && minutes >= 1 && minutes <= 1440
                ? Math.floor(minutes)
                : DEFAULTS.refreshMinutes,
    };
}

module.exports = { DEFAULT_CATALOG_URL, DEFAULTS, normalizeOptions, normalizeHeaderMode, toBool };
