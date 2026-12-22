// Pure peak-hours schedule logic (no host APIs, no locale-dependent text).
// Default rule: DeepSeek / OpenCode Go: Mon–Fri 01:00–04:00 and 06:00–10:00 UTC,
// ×2 multiplier, Chinese statutory public holidays stay off-peak. Weekends are
// always off-peak.
// When the live OpenCode Go catalog is available, the weekly peak windows and
// multipliers are derived from each model's `cost.multipliers` conditions
// (`utc_days`, `utc_hours`, `all`/`any`), so schedule changes apply without a
// plugin update. Chinese public holidays are not part of that catalog and stay
// in HOLIDAY_RANGES below.

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const WEEKDAYS = [1, 2, 3, 4, 5]; // Monday..Friday (UTC)
const PEAK_WINDOWS_UTC = [
    { start: 60, end: 240 }, // 01:00–04:00 UTC
    { start: 360, end: 600 }, // 06:00–10:00 UTC
];

const DAY_NAMES = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };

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

function defaultDays() {
    const weekdays = [
        { start: 60, end: 240, factor: 2 },
        { start: 360, end: 600, factor: 2 },
    ];
    return [
        [], // Sunday
        weekdays.map((w) => ({ ...w })), // Monday
        weekdays.map((w) => ({ ...w })),
        weekdays.map((w) => ({ ...w })),
        weekdays.map((w) => ({ ...w })),
        weekdays.map((w) => ({ ...w })), // Friday
        [], // Saturday
    ];
}

const DEFAULT_RULE = Object.freeze({
    days: Object.freeze(defaultDays().map((day) => Object.freeze(day.map((w) => Object.freeze(w))))),
    holidays: true,
    multiplier: 2,
    source: "default",
});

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

// ---- Live catalog condition evaluation -------------------------------------

function parseClock(value) {
    if (typeof value === "number" && Number.isFinite(value)) {
        // Hours if 0..24, otherwise minutes after UTC midnight.
        return value <= 24 ? value * 60 : value;
    }
    if (typeof value === "string") {
        const m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(value.trim());
        if (m) return Number(m[1]) * 60 + Number(m[2]);
        const n = Number(value);
        if (Number.isFinite(n)) return n <= 24 ? n * 60 : n;
    }
    return NaN;
}

function parseDay(value) {
    if (typeof value === "number" && Number.isFinite(value)) return ((Math.floor(value) % 7) + 7) % 7;
    if (typeof value === "string") {
        const key = value.trim().toLowerCase().slice(0, 3);
        if (Object.prototype.hasOwnProperty.call(DAY_NAMES, key)) return DAY_NAMES[key];
        const n = Number(value);
        if (Number.isFinite(n)) return ((Math.floor(n) % 7) + 7) % 7;
    }
    return NaN;
}

function compareNumber(actual, descriptor, parser) {
    if (descriptor === null || descriptor === undefined) return false;
    if (typeof descriptor !== "object") {
        const expected = parser ? parser(descriptor) : Number(descriptor);
        return Number.isFinite(expected) && actual === expected;
    }
    const values = (list) => (Array.isArray(list) ? list : []).map(parser || Number).filter(Number.isFinite);
    const eqValue = (v) => {
        const expected = parser ? parser(v) : Number(v);
        return Number.isFinite(expected) && actual === expected;
    };
    let matched = true;
    let recognized = false;
    for (const key of Object.keys(descriptor)) {
        const value = descriptor[key];
        if (key === "in") {
            recognized = true;
            if (!values(value).includes(actual)) matched = false;
        } else if (key === "nin" || key === "not_in") {
            recognized = true;
            if (values(value).includes(actual)) matched = false;
        } else if (key === "eq") {
            recognized = true;
            if (!eqValue(value)) matched = false;
        } else if (key === "ne") {
            recognized = true;
            if (eqValue(value)) matched = false;
        } else if (key === "gt") {
            recognized = true;
            const expected = parser ? parser(value) : Number(value);
            if (!(Number.isFinite(expected) && actual > expected)) matched = false;
        } else if (key === "gte" || key === "ge") {
            recognized = true;
            const expected = parser ? parser(value) : Number(value);
            if (!(Number.isFinite(expected) && actual >= expected)) matched = false;
        } else if (key === "lt") {
            recognized = true;
            const expected = parser ? parser(value) : Number(value);
            if (!(Number.isFinite(expected) && actual < expected)) matched = false;
        } else if (key === "lte" || key === "le") {
            recognized = true;
            const expected = parser ? parser(value) : Number(value);
            if (!(Number.isFinite(expected) && actual <= expected)) matched = false;
        } else {
            // Unknown operator: do not treat the condition as matching.
            return false;
        }
    }
    return recognized && matched;
}

function evalCondition(cond, ctx) {
    if (cond === true) return true;
    if (!cond || typeof cond !== "object") return false;
    for (const key of Object.keys(cond)) {
        const spec = cond[key];
        if (key === "any") {
            if (!Array.isArray(spec) || !spec.some((item) => evalCondition(item, ctx))) return false;
        } else if (key === "all") {
            if (!Array.isArray(spec) || !spec.every((item) => evalCondition(item, ctx))) return false;
        } else if (key === "not") {
            if (evalCondition(spec, ctx)) return false;
        } else if (key === "utc_days") {
            if (!compareNumber(ctx.day, spec, parseDay)) return false;
        } else if (key === "utc_hours") {
            if (!compareNumber(ctx.minutes, spec, parseClock)) return false;
        } else if (key === "utc_minutes") {
            if (!compareNumber(ctx.minutes, spec, Number)) return false;
        } else {
            // Unknown condition keys never match, so a future catalog feature
            // degrades to off-peak instead of inventing a peak window.
            return false;
        }
    }
    return true;
}

function cleanMultipliers(multipliers) {
    if (!Array.isArray(multipliers)) return [];
    const out = [];
    for (const m of multipliers) {
        if (!m || typeof m !== "object") continue;
        if (typeof m.factor !== "number" || !Number.isFinite(m.factor) || m.factor === 1) continue;
        if (!m.when || typeof m.when !== "object") continue;
        out.push({ when: m.when, factor: m.factor });
    }
    return out;
}

function factorFor(multipliers, day, minutes) {
    let factor = 1;
    const ctx = { day, minutes };
    for (const m of multipliers) {
        if (evalCondition(m.when, ctx)) factor *= m.factor;
    }
    return factor;
}

/**
 * Derive a weekly rule from OpenCode Go catalog `cost.multipliers`.
 * Each day gets non-overlapping minute segments with a non-1 factor.
 */
function ruleFromMultipliers(rawMultipliers) {
    const multipliers = cleanMultipliers(rawMultipliers);
    const days = [];
    for (let day = 0; day < 7; day++) {
        const segments = [];
        let openStart = -1;
        let openFactor = 1;
        for (let minute = 0; minute < 1440; minute++) {
            const factor = multipliers.length ? factorFor(multipliers, day, minute) : 1;
            if (openStart < 0) {
                if (factor !== 1) {
                    openStart = minute;
                    openFactor = factor;
                }
            } else if (factor !== openFactor) {
                segments.push({ start: openStart, end: minute, factor: openFactor });
                if (factor !== 1) {
                    openStart = minute;
                    openFactor = factor;
                } else {
                    openStart = -1;
                    openFactor = 1;
                }
            }
        }
        if (openStart >= 0) segments.push({ start: openStart, end: 1440, factor: openFactor });
        days.push(segments);
    }
    const factors = new Set();
    for (const day of days) for (const seg of day) if (seg.factor > 1) factors.add(seg.factor);
    const multiplier = factors.size ? Math.max(...factors) : 1;
    return { days, holidays: true, multiplier, source: "catalog" };
}

function normalizeRule(rule) {
    if (!rule || !Array.isArray(rule.days) || rule.days.length !== 7) return DEFAULT_RULE;
    return rule;
}

function segmentsForDay(rule, weekday) {
    const r = normalizeRule(rule);
    const day = r.days[weekday];
    return Array.isArray(day) ? day : [];
}

/** Peak period at an instant: { peak, factor, window? } (minutes after UTC midnight). */
function periodAt(ms, rule) {
    const r = normalizeRule(rule);
    if (r.holidays !== false && isChineseHoliday(ms)) return { peak: false, factor: 1 };
    const d = new Date(ms);
    const minutes = minutesOfDayUTC(ms);
    for (const seg of segmentsForDay(r, d.getUTCDay())) {
        if (minutes >= seg.start && minutes < seg.end) {
            return {
                peak: seg.factor > 1,
                factor: seg.factor,
                window: { start: seg.start, end: seg.end, factor: seg.factor },
            };
        }
    }
    return { peak: false, factor: 1 };
}

/** Effective price multiplier at an instant (1 off-peak). */
function factorAt(ms, rule) {
    const period = periodAt(ms, rule);
    return typeof period.factor === "number" && Number.isFinite(period.factor) ? period.factor : 1;
}

/** Next peak/off-peak transition after an instant, scanning up to 45 days ahead. */
function nextChange(ms, rule) {
    const r = normalizeRule(rule);
    const current = periodAt(ms, r).peak;
    const d = new Date(ms);
    const dayStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    for (let offset = 0; offset <= 45; offset++) {
        const wall = dayStart + offset * DAY_MS;
        const weekday = new Date(wall).getUTCDay();
        const candidates = [wall];
        for (const seg of segmentsForDay(r, weekday)) {
            candidates.push(wall + seg.start * MINUTE_MS);
            candidates.push(wall + seg.end * MINUTE_MS);
        }
        candidates.sort((a, b) => a - b);
        for (const at of candidates) {
            if (at <= ms) continue;
            if (periodAt(at, r).peak !== current) {
                return { at, kind: current ? "end" : "start" };
            }
        }
    }
    return { at: ms + DAY_MS, kind: current ? "end" : "start" };
}

/** Full status snapshot for an instant (raw timestamps; UI formats them via I18n). */
function computeStatus(nowMs, rule) {
    const r = normalizeRule(rule);
    const period = periodAt(nowMs, r);
    const change = nextChange(nowMs, r);
    if (period.peak) {
        return {
            peak: true,
            factor: period.factor,
            window: period.window,
            windowEndAt: change.at,
            remainingMs: Math.max(0, change.at - nowMs),
            nextChangeAt: change.at,
            nextKind: "end",
        };
    }
    return {
        peak: false,
        factor: period.factor,
        window: null,
        windowEndAt: null,
        remainingMs: 0,
        nextChangeAt: change.at,
        nextKind: "start",
    };
}

/** Unique peak windows across the week (used for schedule text). */
function ruleWindows(rule) {
    const r = normalizeRule(rule);
    const seen = new Map();
    for (const day of r.days) {
        if (!Array.isArray(day)) continue;
        for (const seg of day) {
            if (!(seg.factor > 1)) continue;
            const key = `${seg.start}:${seg.end}:${seg.factor}`;
            if (!seen.has(key)) seen.set(key, { start: seg.start, end: seg.end, factor: seg.factor });
        }
    }
    return Array.from(seen.values()).sort((a, b) => a.start - b.start || a.end - b.end);
}

/**
 * Instants of the daily UTC peak windows for the current UTC calendar day.
 * The host formats them in the system time zone and app language via I18n.Date.
 */
function windowInstants(nowMs, rule) {
    const d = new Date(nowMs);
    const dayStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    return ruleWindows(rule).map((window) => ({
        startMs: dayStart + window.start * MINUTE_MS,
        endMs: dayStart + window.end * MINUTE_MS,
    }));
}

function formatClock(minutes) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** "01:00–04:00, 06:00–10:00" in UTC from the active rule. */
function utcWindowsText(rule) {
    const windows = ruleWindows(rule);
    if (!windows.length) return "";
    return windows.map((w) => `${formatClock(w.start)}–${formatClock(w.end)}`).join(", ");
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
    DEFAULT_RULE,
    PEAK_WINDOWS_UTC,
    HOLIDAYS,
    HOLIDAY_RANGES,
    WEEKDAYS,
    dateKey,
    isChineseHoliday,
    evalCondition,
    ruleFromMultipliers,
    ruleWindows,
    periodAt,
    factorAt,
    nextChange,
    computeStatus,
    windowInstants,
    utcWindowsText,
    formatClock,
    durationParts,
};
