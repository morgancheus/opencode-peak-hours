// DeepSeek pricing and peak-adjusted cost calculation for OpenCode Go and the
// official DeepSeek API. Both count usage in dollars at each model's token
// price and charge twice as much during peak hours (Mon–Fri 01:00–04:00 and
// 06:00–10:00 UTC, Chinese public holidays excluded). OpenCode reports zero USD
// cost for Go subscription turns, while official DeepSeek API turns carry the
// base (off-peak) cost; in both cases we recalculate the actual peak cost from
// the turn's token counts and the model's price list.

const GO_PROVIDER_ID = "opencode-go";
const API_PROVIDER_ID = "deepseek";

// Base (off-peak) prices in USD per 1M tokens, matching OpenCode's model
// catalog (/api/model). Used when the live catalog is not loaded yet or does
// not list the model.
const FALLBACK_PRICES = {
    // OpenCode Go
    "deepseek-v4.1-flash": { input: 0.15, output: 0.6, cacheRead: 0.003, cacheWrite: 0 },
    "deepseek-v4.1-flash-fast": { input: 0.3, output: 1.2, cacheRead: 0.006, cacheWrite: 0 },
    // Official DeepSeek API
    "deepseek-flash": { input: 0.15, output: 0.6, cacheRead: 0.003, cacheWrite: 0 },
    // Both
    "deepseek-v4-pro": { input: 0.66, output: 1.98, cacheRead: 0.022, cacheWrite: 0 },
};

function isDeepSeekGo(providerId, modelId) {
    return (
        providerId === GO_PROVIDER_ID &&
        typeof modelId === "string" &&
        /^deepseek/i.test(modelId)
    );
}

function isDeepSeekApi(providerId, modelId) {
    return (
        providerId === API_PROVIDER_ID &&
        typeof modelId === "string" &&
        /^deepseek/i.test(modelId)
    );
}

function isDeepSeekModel(providerId, modelId) {
    return isDeepSeekGo(providerId, modelId) || isDeepSeekApi(providerId, modelId);
}

function modelList(payload) {
    if (!payload) return [];
    if (Array.isArray(payload)) return payload;
    if (Array.isArray(payload.data)) return payload.data;
    if (payload.data && Array.isArray(payload.data.data)) return payload.data.data;
    return [];
}

function priceFromCatalog(catalog, providerId, modelId) {
    for (const item of modelList(catalog)) {
        if (!item || item.providerID !== providerId) continue;
        if (item.modelID !== modelId && item.id !== modelId) continue;
        const costs = Array.isArray(item.cost) ? item.cost : item.cost ? [item.cost] : [];
        const cost = costs.find((entry) => entry && !entry.tier) || costs[0];
        if (!cost || typeof cost.input !== "number") continue;
        return {
            input: cost.input || 0,
            output: cost.output || 0,
            cacheRead: (cost.cache && cost.cache.read) || 0,
            cacheWrite: (cost.cache && cost.cache.write) || 0,
        };
    }
    return null;
}

function priceFor(providerId, modelId, catalog) {
    const fallback = isDeepSeekModel(providerId, modelId) ? FALLBACK_PRICES[modelId] : null;
    return priceFromCatalog(catalog, providerId, modelId) || fallback || null;
}

function firstNumber(...values) {
    for (const value of values) {
        if (typeof value === "number" && Number.isFinite(value)) return value;
    }
    return 0;
}

// Accepts either API message tokens ({ input, output, reasoning, cache: { read, write } })
// or slot props ({ inputTokens, outputTokens, reasoningTokens, cacheReadTokens, cacheWriteTokens }).
// Reasoning tokens are billed at the output price (verified against OpenCode's direct DeepSeek cost).
function baseCost(tokens, price) {
    if (!tokens || !price) return 0;
    const input = firstNumber(tokens.input, tokens.inputTokens);
    const output = firstNumber(tokens.output, tokens.outputTokens);
    const reasoning = firstNumber(tokens.reasoning, tokens.reasoningTokens);
    const cacheRead = firstNumber(tokens.cacheRead, tokens.cacheReadTokens, tokens.cache && tokens.cache.read);
    const cacheWrite = firstNumber(tokens.cacheWrite, tokens.cacheWriteTokens, tokens.cache && tokens.cache.write);
    return (
        (input * price.input +
            (output + reasoning) * price.output +
            cacheRead * price.cacheRead +
            cacheWrite * price.cacheWrite) /
        1_000_000
    );
}

function adjustedCost(tokens, price, peak) {
    return baseCost(tokens, price) * (peak ? 2 : 1);
}

module.exports = {
    GO_PROVIDER_ID,
    API_PROVIDER_ID,
    FALLBACK_PRICES,
    isDeepSeekGo,
    isDeepSeekApi,
    isDeepSeekModel,
    modelList,
    priceFromCatalog,
    priceFor,
    baseCost,
    adjustedCost,
};
