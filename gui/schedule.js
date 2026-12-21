// Pure peak-hours schedule logic (no host APIs, no locale-dependent text).
// DeepSeek / OpenCode Go: Mon–Fri 01:00–04:00 and 06:00–10:00 UTC, ×2 multiplier,
// Chinese statutory public holidays stay off-peak. Weekends are always off-peak.

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const WEEKDAYS = [1, 2, 3, 4, 5]; // Monday..Friday (UTC)
const PEAK_WINDOWS_UTC = [
    { start: 60, end: 240 }, // 01:00–04:00 UTC
    { start: 360, end: 600 }, // 06:00–10:00 UTC
];

// Official State Council holiday periods (statutory days off). Weekends inside
// the ranges do not matter — weekends are off-peak anyway.
const HOLIDAY_RANGES = [
    // 2026
    ["2026-01-01", "2026-01-03"],
    ["2026-02-15", "2026-02-23"],
    ["2026-04-04", "2026-04-06"],
    ["2026-05-01", "2026-05-05"],
    ["2026-06-19", "2026-06-21"],
    ["2026-09-25", "2026-09-27"],
    ["2026-10-01", "2026-10-07"],
    // 2027
    ["2027-01-01", "2027-01-03"],
    ["2027-02-05", "2027-02-13"],
    ["2027-04-03", "2027-04-05"],
    ["2027-05-01", "2027-05-05"],
    ["2027-06-09", "2027-06-09"],
    ["2027-09-15", "2027-09-15"],
    ["2027-10-01", "2027-10-07"],
];

function dateKey(ms) {
    const d = new Date(ms);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
}

const HOLIDAYS = new Set();
for (const [from, to] of HOLIDAY_RANGES) {
    const start = Date.parse(from + "T00:00:00Z");
    const end = Date.parse(to + "T00:00:00Z");
    for (let t = start; t <= end; t += DAY_MS) HOLIDAYS.add(dateKey(t));
}

function isChineseHoliday(ms) {
    return HOLIDAYS.has(dateKey(ms));
}

function minutesOfDayUTC(ms) {
    const d = new Date(ms);
    return d.getUTCHours() * 60 + d.getUTCMinutes();
}

/** Peak period at an instant: { peak, window?: { start, end } } (minutes after UTC midnight). */
function periodAt(ms) {
    const d = new Date(ms);
    const weekday = d.getUTCDay();
    if (!WEEKDAYS.includes(weekday)) return { peak: false };
    if (isChineseHoliday(ms)) return { peak: false };
    const minutes = minutesOfDayUTC(ms);
    for (const window of PEAK_WINDOWS_UTC) {
        if (minutes >= window.start && minutes < window.end) return { peak: true, window };
    }
    return { peak: false };
}

/** Next schedule transition after an instant, scanning up to 45 days ahead. */
function nextChange(ms) {
    const current = periodAt(ms).peak;
    const d = new Date(ms);
    const dayStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    for (let offset = 0; offset <= 45; offset++) {
        const wall = dayStart + offset * DAY_MS;
        const candidates = [];
        for (const window of PEAK_WINDOWS_UTC) {
            candidates.push(wall + window.start * MINUTE_MS);
            candidates.push(wall + window.end * MINUTE_MS);
        }
        candidates.sort((a, b) => a - b);
        for (const at of candidates) {
            if (at <= ms) continue;
            if (periodAt(at).peak !== current) {
                return { at, kind: current ? "end" : "start" };
            }
        }
    }
    return { at: ms + DAY_MS, kind: current ? "end" : "start" };
}

/** Full status snapshot for an instant (raw timestamps; UI formats them via I18n). */
function computeStatus(nowMs) {
    const period = periodAt(nowMs);
    const change = nextChange(nowMs);
    if (period.peak) {
        const end = nextChange(nowMs);
        return {
            peak: true,
            window: period.window,
            windowEndAt: end.at,
            remainingMs: Math.max(0, end.at - nowMs),
            nextChangeAt: end.at,
            nextKind: "end",
        };
    }
    return {
        peak: false,
        window: null,
        windowEndAt: null,
        remainingMs: 0,
        nextChangeAt: change.at,
        nextKind: "start",
    };
}

/**
 * Instants of the two daily UTC windows for the current UTC calendar day.
 * The host formats them in the system time zone and app language via I18n.Date.
 */
function windowInstants(nowMs) {
    const d = new Date(nowMs);
    const dayStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    return PEAK_WINDOWS_UTC.map((window) => ({
        startMs: dayStart + window.start * MINUTE_MS,
        endMs: dayStart + window.end * MINUTE_MS,
    }));
}

/** Countdown parts: { kind: "lt" } | { kind: "hm", h, m } | { kind: "h", h } | { kind: "m", m }. */
function durationParts(ms) {
    if (ms < MINUTE_MS) return { kind: "lt" };
    const totalMinutes = Math.floor(ms / MINUTE_MS);
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    if (h > 0 && m > 0) return { kind: "hm", h, m };
    if (h > 0) return { kind: "h", h };
    return { kind: "m", m };
}

module.exports = {
    PEAK_WINDOWS_UTC,
    HOLIDAYS,
    WEEKDAYS,
    dateKey,
    isChineseHoliday,
    periodAt,
    nextChange,
    computeStatus,
    windowInstants,
    durationParts,
};
