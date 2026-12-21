const test = require("node:test");
const assert = require("node:assert/strict");
const P = require("../gui/pricing.js");

const flash = { input: 0.15, output: 0.6, cacheRead: 0.003, cacheWrite: 0 };

test("only DeepSeek models on OpenCode Go or the official DeepSeek API activate the plugin", () => {
    assert.equal(P.isDeepSeekGo("opencode-go", "deepseek-v4.1-flash"), true);
    assert.equal(P.isDeepSeekGo("opencode-go", "deepseek-v4.1-flash-fast"), true);
    assert.equal(P.isDeepSeekGo("opencode-go", "deepseek-v4-pro"), true);
    assert.equal(P.isDeepSeekGo("opencode-go", "glm-5.3"), false);
    assert.equal(P.isDeepSeekGo("anthropic", "claude-opus-5-5"), false);
    assert.equal(P.isDeepSeekGo("deepseek", "deepseek-flash"), false);
    assert.equal(P.isDeepSeekGo("opencode", "deepseek-v4.1-flash-free"), false);
    assert.equal(P.isDeepSeekGo(null, "deepseek-v4.1-flash"), false);

    assert.equal(P.isDeepSeekApi("deepseek", "deepseek-flash"), true);
    assert.equal(P.isDeepSeekApi("deepseek", "deepseek-v4-pro"), true);
    assert.equal(P.isDeepSeekApi("deepseek", "some-other-model"), false);
    assert.equal(P.isDeepSeekApi("opencode-go", "deepseek-v4.1-flash"), false);
    assert.equal(P.isDeepSeekApi("opencode", "deepseek-v4.1-flash-free"), false);
    assert.equal(P.isDeepSeekModel("opencode-go", "deepseek-v4.1-flash"), true);
    assert.equal(P.isDeepSeekModel("deepseek", "deepseek-flash"), true);
    assert.equal(P.isDeepSeekModel("deepseek", "deepseek-v4-pro"), true);
    assert.equal(P.isDeepSeekModel("anthropic", "claude-opus-5-5"), false);
    assert.equal(P.isDeepSeekModel("opencode-go", "glm-5.3"), false);
    assert.equal(P.isDeepSeekModel("opencode", "deepseek-v4.1-flash-free"), false);
    assert.equal(P.isDeepSeekModel(null, "deepseek-flash"), false);
});

test("base cost matches OpenCode's direct DeepSeek cost calculation", () => {
    // Same token counts and list prices as a direct DeepSeek turn whose host cost was 0.002342406 USD.
    const tokens = { input: 453, output: 241, reasoning: 376, cache: { read: 634752, write: 0 } };
    assert.ok(Math.abs(P.baseCost(tokens, flash) - 0.002342406) < 1e-12);
});

test("peak multiplier doubles the Go allowance cost", () => {
    const tokens = { input: 1000, output: 500, reasoning: 250, cache: { read: 100000, write: 0 } };
    const base = P.baseCost(tokens, flash);
    assert.equal(P.adjustedCost(tokens, flash, false), base);
    assert.equal(P.adjustedCost(tokens, flash, true), base * 2);
});

test("slot prop token names and API token names give the same cost", () => {
    const apiTokens = { input: 1200, output: 300, reasoning: 100, cache: { read: 50000, write: 0 } };
    const propTokens = {
        inputTokens: 1200,
        outputTokens: 300,
        reasoningTokens: 100,
        cacheReadTokens: 50000,
        cacheWriteTokens: 0,
    };
    assert.ok(Math.abs(P.baseCost(apiTokens, flash) - P.baseCost(propTokens, flash)) < 1e-15);
});

test("priceFor prefers the live catalog and falls back to the built-in table", () => {
    assert.deepEqual(P.priceFor("opencode-go", "deepseek-v4.1-flash", null), {
        input: 0.15,
        output: 0.6,
        cacheRead: 0.003,
        cacheWrite: 0,
    });
    assert.deepEqual(P.priceFor("deepseek", "deepseek-flash", null), {
        input: 0.15,
        output: 0.6,
        cacheRead: 0.003,
        cacheWrite: 0,
    });
    const catalog = {
        data: [
            {
                id: "deepseek-v4.1-flash",
                modelID: "deepseek-v4.1-flash",
                providerID: "opencode-go",
                cost: [{ input: 0.2, output: 0.8, cache: { read: 0.01, write: 0 } }],
            },
            {
                id: "deepseek-flash",
                modelID: "deepseek/flash",
                providerID: "deepseek",
                cost: [{ input: 0.25, output: 0.9, cache: { read: 0.05, write: 0 } }],
            },
        ],
    };
    assert.deepEqual(P.priceFor("opencode-go", "deepseek-v4.1-flash", catalog), {
        input: 0.2,
        output: 0.8,
        cacheRead: 0.01,
        cacheWrite: 0,
    });
    assert.deepEqual(P.priceFor("deepseek", "deepseek-flash", catalog), {
        input: 0.25,
        output: 0.9,
        cacheRead: 0.05,
        cacheWrite: 0,
    });
    assert.equal(P.priceFor("opencode-go", "unknown-model", null), null);
    assert.equal(P.priceFor("anthropic", "claude-opus-5-5", null), null);
});
