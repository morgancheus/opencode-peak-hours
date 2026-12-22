// DeepSeek pricing and peak-adjusted cost calculation for OpenCode Go and the
// official DeepSeek API. Both count usage in dollars at each model's token
// price and apply the peak multiplier (×2 on OpenCode Go, from the live
// OpenCode Go catalog `cost.multipliers`; Mon–Fri 01:00–04:00 and 06:00–10:00
// UTC excluding Chinese public holidays for the official DeepSeek API and as
// fallback). OpenCode reports zero USD cost for Go subscription turns, while
// official DeepSeek API turns carry the base (off-peak) cost; in both cases we
// recalculate the actual peak cost from the turn's token counts and the model's
// price list.

const GO_PROVIDER_ID = "opencode-go";
const API_PROVIDER_ID = "deepseek";

// Base (off-peak) prices in USD per 1M tokens, matching OpenCode's model
// catalogs. Used for the official DeepSeek API and as a fallback when the live
// OpenCode Go catalog is not loaded yet or does not list the model.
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

function finiteNumber(value) {
    return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function cacheWriteNumber(value) {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (value && typeof value === "object") {
        for (const key of Object.keys(value)) {
            const n = finiteNumber(value[key]);
            if (n !== null) return n;
        }
    }
    return null;
}

/**
 * Parse the live OpenCode Go catalog (GET https://opencode.ai/inference/go/v1/models)
 * into compact per-model prices and cost multipliers.
 */
function parseGoCatalog(payload, now) {
    const list = modelList(payload);
    const models = {};
    let count = 0;
    for (const item of list) {
        if (!item || typeof item !== "object" || typeof item.id !== "string" || !item.id) continue;
        const cost = item.cost;
        const text = cost && cost.text;
        const inputEntry = text && text.input;
        const outputEntry = text && text.output;
        if (!inputEntry || !outputEntry) continue;
        const input = finiteNumber(inputEntry.price);
        const output = finiteNumber(outputEntry.price);
        if (input === null || output === null) continue;
        const cache = inputEntry.cache && typeof inputEntry.cache === "object" ? inputEntry.cache : {};
        const cacheRead = finiteNumber(cache.read);
        const cacheWrite = cacheWriteNumber(cache.write);
        const multipliers = [];
        if (cost && Array.isArray(cost.multipliers)) {
            for (const entry of cost.multipliers) {
                if (!entry || typeof entry !== "object") continue;
                const factor = finiteNumber(entry.factor);
                if (factor === null || factor === 1) continue;
                if (!entry.when || typeof entry.when !== "object") continue;
                multipliers.push({ when: entry.when, factor });
            }
        }
        models[item.id] = {
            id: item.id,
            canonicalId: typeof item.canonical_id === "string" ? item.canonical_id : "",
            price: {
                input,
                output,
                cacheRead: cacheRead === null ? 0 : cacheRead,
                cacheWrite: cacheWrite === null ? 0 : cacheWrite,
            },
            multipliers,
        };
        count++;
    }
    if (!count) return null;
    return { models, fetchedAt: finiteNumber(now) === null ? Date.now() : now };
}

function goModel(catalog, modelId) {
    if (!catalog || !catalog.models || typeof catalog.models !== "object") return null;
    if (typeof modelId !== "string" || !modelId) return null;
    const models = catalog.models;
    if (models[modelId]) return models[modelId];
    const slash = modelId.lastIndexOf("/");
    const tail = slash >= 0 ? modelId.slice(slash + 1) : modelId;
    if (tail && models[tail]) return models[tail];
    for (const key of Object.keys(models)) {
        const entry = models[key];
        if (!entry) continue;
        if (entry.id === modelId || entry.canonicalId === modelId) return entry;
        if (tail && (entry.id === tail || (entry.canonicalId && entry.canonicalId.endsWith("/" + tail)))) {
            return entry;
        }
    }
    return null;
}

function priceFromGoCatalog(catalog, modelId) {
    const entry = goModel(catalog, modelId);
    return entry && entry.price ? entry.price : null;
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

function priceFor(providerId, modelId, catalog, goCatalog) {
    if (isDeepSeekGo(providerId, modelId)) {
        const fromGo = priceFromGoCatalog(goCatalog, modelId);
        if (fromGo) return fromGo;
        const fromLocal = priceFromCatalog(catalog, providerId, modelId);
        if (fromLocal) return fromLocal;
        return FALLBACK_PRICES[modelId] || null;
    }
    if (isDeepSeekApi(providerId, modelId)) {
        const fromLocal = priceFromCatalog(catalog, providerId, modelId);
        if (fromLocal) return fromLocal;
        return FALLBACK_PRICES[modelId] || null;
    }
    return null;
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

function multiplierOf(value) {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    return value ? 2 : 1;
}

function adjustedCost(tokens, price, multiplier) {
    return baseCost(tokens, price) * multiplierOf(multiplier);
}

module.exports = {
    GO_PROVIDER_ID,
    API_PROVIDER_ID,
    FALLBACK_PRICES,
    isDeepSeekGo,
    isDeepSeekApi,
    isDeepSeekModel,
    modelList,
    parseGoCatalog,
    goModel,
    priceFromGoCatalog,
    priceFromCatalog,
    priceFor,
    baseCost,
    adjustedCost,
};
