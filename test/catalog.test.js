const test = require("node:test");
const assert = require("node:assert/strict");
const P = require("../gui/pricing.js");
const S = require("../gui/schedule.js");
const { DEFAULTS, DEFAULT_CATALOG_URL, normalizeOptions } = require("../gui/config.js");

const utc = (s) => Date.parse(s + "Z");

const sampleCatalog = {
    object: "list",
    data: [
        {
            id: "deepseek-v4.1-flash",
            canonical_id: "deepseek/deepseek-v4.1-flash-1214",
            cost: {
                text: {
                    input: { price: 0.15, cache: { read: 0.003 } },
                    output: { price: 0.6 },
                },
                multipliers: [
                    {
                        when: {
                            utc_days: { in: ["mon", "tue", "wed", "thu", "fri"] },
                            any: [
                                {
                                    all: [
                                        { utc_hours: { gte: "01:00" } },
                                        { utc_hours: { lt: "04:00" } },
                                    ],
                                },
                                {
                                    all: [
                                        { utc_hours: { gte: "06:00" } },
                                        { utc_hours: { lt: "10:00" } },
                                    ],
                                },
                            ],
                        },
                        factor: 2,
                    },
                ],
            },
        },
        {
            id: "deepseek-v4.1-flash-fast",
            canonical_id: "deepseek/deepseek-v4.1-flash-fast",
            cost: {
                text: {
                    input: { price: 0.3, cache: { read: 0.006 } },
                    output: { price: 1.2 },
                },
                multipliers: [
                    {
                        when: {
                            utc_days: { in: ["sat", "sun"] },
                            utc_hours: { gte: "14:00", lt: "16:00" },
                        },
                        factor: 3,
                    },
                ],
            },
        },
        {
            id: "glm-5.3",
            cost: {
                text: {
                    input: { price: 1.4, cache: { read: 0.26 } },
                    output: { price: 4.4 },
                },
            },
        },
        { id: "no-cost-model" },
    ],
};

test("parseGoCatalog extracts Go prices and multipliers", () => {
    const catalog = P.parseGoCatalog(sampleCatalog, 123);
    assert.ok(catalog);
    assert.equal(catalog.fetchedAt, 123);
    assert.equal(Object.keys(catalog.models).length, 3);

    const flash = P.goModel(catalog, "deepseek-v4.1-flash");
    assert.deepEqual(flash.price, { input: 0.15, output: 0.6, cacheRead: 0.003, cacheWrite: 0 });
    assert.equal(flash.multipliers.length, 1);
    assert.equal(flash.multipliers[0].factor, 2);
    assert.deepEqual(P.priceFromGoCatalog(catalog, "deepseek/deepseek-v4.1-flash-1214"), flash.price);

    const glm = P.goModel(catalog, "glm-5.3");
    assert.deepEqual(glm.price, { input: 1.4, output: 4.4, cacheRead: 0.26, cacheWrite: 0 });
    assert.deepEqual(glm.multipliers, []);
    assert.equal(P.goModel(catalog, "unknown"), null);
    assert.equal(P.parseGoCatalog({ data: [] }), null);
    assert.equal(P.parseGoCatalog(null), null);
});

test("ruleFromMultipliers derives weekday windows, factor and holidays", () => {
    const catalog = P.parseGoCatalog(sampleCatalog, 1);
    const multiplierRule = S.ruleFromMultipliers(P.goModel(catalog, "deepseek-v4.1-flash").multipliers);

    assert.equal(S.periodAt(utc("2026-12-21T01:00:00"), multiplierRule).peak, true);
    assert.equal(S.periodAt(utc("2026-12-21T01:00:00"), multiplierRule).factor, 2);
    assert.equal(S.periodAt(utc("2026-12-21T03:59:00"), multiplierRule).peak, true);
    assert.equal(S.periodAt(utc("2026-12-21T04:00:00"), multiplierRule).peak, false);
    assert.equal(S.periodAt(utc("2026-12-21T09:59:00"), multiplierRule).peak, true);
    assert.equal(S.periodAt(utc("2026-12-21T10:00:00"), multiplierRule).peak, false);
    assert.equal(S.periodAt(utc("2026-12-19T02:00:00"), multiplierRule).peak, false); // Saturday
    assert.equal(S.periodAt(utc("2026-10-01T02:00:00"), multiplierRule).peak, false); // holiday
    assert.equal(S.utcWindowsText(multiplierRule), "01:00–04:00, 06:00–10:00");
    assert.equal(S.nextChange(utc("2026-12-21T00:30:00"), multiplierRule).at, utc("2026-12-21T01:00:00"));
    assert.equal(S.factorAt(utc("2026-12-21T02:00:00"), multiplierRule), 2);
    assert.equal(S.factorAt(utc("2026-12-21T04:30:00"), multiplierRule), 1);
});

test("ruleFromMultipliers handles a changed weekly schedule and factor", () => {
    const catalog = P.parseGoCatalog(sampleCatalog, 1);
    const rule = S.ruleFromMultipliers(P.goModel(catalog, "deepseek-v4.1-flash-fast").multipliers);

    assert.equal(S.periodAt(utc("2026-12-26T14:00:00"), rule).peak, true); // Saturday
    assert.equal(S.periodAt(utc("2026-12-26T14:00:00"), rule).factor, 3);
    assert.equal(S.periodAt(utc("2026-12-26T15:59:00"), rule).peak, true);
    assert.equal(S.periodAt(utc("2026-12-26T16:00:00"), rule).peak, false);
    assert.equal(S.periodAt(utc("2026-12-21T14:00:00"), rule).peak, false); // Monday
    assert.equal(S.utcWindowsText(rule), "14:00–16:00");
    const start = S.nextChange(utc("2026-12-25T10:00:00"), rule);
    assert.equal(start.kind, "start");
    assert.equal(start.at, utc("2026-12-26T14:00:00"));
});

test("ruleFromMultipliers with no multipliers means no peak window", () => {
    const rule = S.ruleFromMultipliers([]);
    assert.equal(S.periodAt(utc("2026-12-21T02:00:00"), rule).peak, false);
    assert.equal(S.utcWindowsText(rule), "");
    assert.deepEqual(S.ruleWindows(rule), []);
});

test("Go prices come from the Go catalog, official DeepSeek API stays independent", () => {
    const catalog = P.parseGoCatalog(sampleCatalog, 1);
    const local = {
        data: [
            {
                id: "deepseek-v4.1-flash",
                modelID: "deepseek-v4.1-flash",
                providerID: "opencode-go",
                cost: [{ input: 9, output: 9, cache: { read: 9, write: 0 } }],
            },
            {
                id: "deepseek-flash",
                modelID: "deepseek-flash",
                providerID: "deepseek",
                cost: [{ input: 0.25, output: 0.9, cache: { read: 0.05, write: 0 } }],
            },
        ],
    };
    assert.deepEqual(P.priceFor("opencode-go", "deepseek-v4.1-flash", local, catalog), {
        input: 0.15,
        output: 0.6,
        cacheRead: 0.003,
        cacheWrite: 0,
    });
    // The Go catalog never prices the official DeepSeek API provider.
    assert.deepEqual(P.priceFor("deepseek", "deepseek-flash", local, catalog), {
        input: 0.25,
        output: 0.9,
        cacheRead: 0.05,
        cacheWrite: 0,
    });
    assert.deepEqual(P.priceFor("deepseek", "deepseek-v4.1-flash", local, catalog), {
        input: 0.15,
        output: 0.6,
        cacheRead: 0.003,
        cacheWrite: 0,
    });
    // New Go model present only in the live catalog gets its price automatically.
    assert.deepEqual(P.priceFor("opencode-go", "deepseek-v4.1-flash-fast", null, catalog), {
        input: 0.3,
        output: 1.2,
        cacheRead: 0.006,
        cacheWrite: 0,
    });
});

test("adjustedCost applies numeric catalog multipliers", () => {
    const price = { input: 0.15, output: 0.6, cacheRead: 0.003, cacheWrite: 0 };
    const tokens = { input: 1000, output: 500, reasoning: 250, cache: { read: 100000, write: 0 } };
    const base = P.baseCost(tokens, price);
    assert.equal(P.adjustedCost(tokens, price, 1), base);
    assert.equal(P.adjustedCost(tokens, price, 2), base * 2);
    assert.equal(P.adjustedCost(tokens, price, 3), base * 3);
});

test("plugin options normalize safely", () => {
    assert.deepEqual(normalizeOptions(null), DEFAULTS);
    assert.equal(DEFAULT_CATALOG_URL, "https://opencode.ai/inference/go/v1/models");
    const opts = normalizeOptions({
        hideBanner: "true",
        catalogUrl: "http://127.0.0.1:9999/models",
        refreshMinutes: "5",
    });
    assert.equal(opts.hideBanner, true);
    assert.equal(opts.catalogUrl, "http://127.0.0.1:9999/models");
    assert.equal(opts.refreshMinutes, 5);
    const bad = normalizeOptions({ hideBanner: "nope", catalogUrl: "file:///etc/passwd", refreshMinutes: 0 });
    assert.equal(bad.hideBanner, false);
    assert.equal(bad.headerMode, "badge");
    assert.equal(bad.catalogUrl, DEFAULT_CATALOG_URL);
    assert.equal(bad.refreshMinutes, DEFAULTS.refreshMinutes);
    assert.equal(normalizeOptions({ headerMode: "OFF" }).headerMode, "off");
    assert.equal(normalizeOptions({ headerMode: "full" }).headerMode, "full");
    assert.equal(normalizeOptions({ headerMode: "badge+cost" }).headerMode, "full");
    assert.equal(normalizeOptions({ headerMode: "weird" }).headerMode, "badge");
});
