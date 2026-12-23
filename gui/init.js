// Peak hours for OpenCode Desktop — Psychoscript GUI plugin, contract 1.22.
// Shows a warning banner in the session (above the composer), on the home
// screen and as a header badge while DeepSeek models on OpenCode Go or the
// official DeepSeek API are billed at ×2. OpenCode Go prices, peak windows and
// the multiplier come from the live OpenCode Go model catalog
// (https://opencode.ai/inference/go/v1/models), cached in the plugin store with
// the built-in schedule/prices as fallback; the official DeepSeek API keeps its
// local schedule/prices. Also recalculates the cost of DeepSeek turns during
// peak hours and only activates for DeepSeek models on those two providers.
// Times are shown in the system time zone and the app's interface language.

const plugin = require("@opencode/plugin");
const ui = require("@opencode/ui");
const schedule = require("./schedule");
const pricing = require("./pricing");
const { normalizeOptions } = require("./config");
const { sessionBanner, homeBanner, headerStatus, footerCost } = require("./view");

const WINDOWS_UTC_TEXT = "01:00–04:00, 06:00–10:00";
const CATALOG_TIMEOUT_SEC = 10;

module.exports = plugin.defineWindow((ctx) => {
    const System = ctx.GetService("System");
    const I18n = ctx.GetService("I18n");
    const Toast = ctx.GetService("Toast");
    const Composer = ctx.GetService("Composer");
    const Sessions = ctx.GetService("Sessions");
    const Server = ctx.GetService("Server");
    const App = ctx.GetService("App");
    const Http = ctx.GetService("Http");
    const Store = ctx.GetService("Store");
    const changed = ctx.CreateSignal();

    const rawOptions =
        (ctx.options && typeof ctx.options === "object" ? ctx.options : null) ||
        (App.PluginOptions ? App.PluginOptions() : {}) ||
        {};
    const options = normalizeOptions(rawOptions);

    let catalogStore = null;
    let bannerPref = null;
    let headerModePref = null;
    try {
        catalogStore = Store.Value("goCatalog", null);
    } catch (e) {}
    try {
        bannerPref = Store.Value("bannerHidden", null);
    } catch (e) {}
    try {
        headerModePref = Store.Value("headerMode", null);
    } catch (e) {}

    let disposed = false;
    let version = 0;
    let lastModel = null;
    let catalog = null;
    let catalogRequested = false;
    let goCatalog = loadCachedCatalog();
    let goCatalogFetching = false;
    let goCatalogLastAttempt = 0;
    let goCatalogLastOk = !!goCatalog;
    const goRuleCache = new Map();
    const spendBySession = new Map();
    let bannerSetting = null;
    let headerSetting = null;
    let snap = buildSnapshot();
    let signature = signatureOf(snap);

    function loadCachedCatalog() {
        try {
            const saved = catalogStore ? catalogStore.Get() : null;
            if (saved && saved.models && typeof saved.models === "object") return saved;
        } catch (e) {}
        return null;
    }

    const HEADER_MODES = ["off", "badge", "full"];

    function bannerHidden() {
        try {
            const value = bannerPref ? bannerPref.Get() : null;
            if (typeof value === "boolean") return value;
        } catch (e) {}
        return options.hideBanner;
    }

    function headerMode() {
        try {
            const value = headerModePref ? headerModePref.Get() : null;
            if (HEADER_MODES.indexOf(value) !== -1) return value;
        } catch (e) {}
        return options.headerMode;
    }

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

    function currentActiveModel() {
        let model = null;
        try {
            model = Composer.Model();
        } catch (e) {}
        if (!model) {
            try {
                const routed = Sessions.Routed();
                if (routed && routed.providerId && routed.modelId) {
                    model = {
                        providerId: routed.providerId,
                        modelId: routed.modelId,
                        variant: routed.variant,
                    };
                }
            } catch (e) {}
        }
        if (model && model.providerId && model.modelId) {
            lastModel = { providerId: model.providerId, modelId: model.modelId, variant: model.variant };
            return lastModel;
        }
        return lastModel;
    }

    function ruleForGoModel(modelId) {
        const entry = pricing.goModel(goCatalog, modelId);
        if (!entry) return schedule.DEFAULT_RULE;
        const key = `${entry.id}:${JSON.stringify(entry.multipliers || [])}`;
        let rule = goRuleCache.get(key);
        if (!rule) {
            rule = schedule.ruleFromMultipliers(entry.multipliers || []);
            goRuleCache.set(key, rule);
        }
        return rule;
    }

    function activeRule(activeModel) {
        if (activeModel && pricing.isDeepSeekGo(activeModel.providerId, activeModel.modelId)) {
            return ruleForGoModel(activeModel.modelId);
        }
        return schedule.DEFAULT_RULE;
    }

    function buildSnapshot() {
        const now = nowMs();
        const activeModel = currentActiveModel();
        const activeKey = activeModel ? `${activeModel.providerId}/${activeModel.modelId}` : "none";
        const activeDeepSeek = !!activeModel && pricing.isDeepSeekModel(activeModel.providerId, activeModel.modelId);
        const rule = activeRule(activeModel);
        const status = schedule.computeStatus(now, rule);
        return {
            now,
            peak: status.peak,
            factor: status.factor || 1,
            windowEndAt: status.windowEndAt || 0,
            remainingMs: status.remainingMs,
            nextChangeAt: status.nextChangeAt,
            nextKind: status.nextKind,
            windows: schedule.windowInstants(now, rule),
            utcText: schedule.utcWindowsText(rule),
            activeModel,
            activeKey,
            activeDeepSeek,
            bannerHidden: bannerHidden(),
            headerMode: headerMode(),
        };
    }

    function signatureOf(s) {
        const model = `|m:${s.activeKey}:${s.activeDeepSeek ? 1 : 0}|f:${s.factor}|w:${s.utcText}|h:${s.bannerHidden ? 1 : 0}|hm:${s.headerMode}`;
        if (!s.peak) return `off:${s.nextChangeAt}${model}`;
        // The banner countdown is shown in whole minutes; the header countdown ticks every second.
        const head = s.headerMode === "off" ? "" : `:${Math.ceil(s.remainingMs / 1000)}`;
        return `peak:${s.windowEndAt}:${Math.ceil(s.remainingMs / 60000)}${head}${model}`;
    }

    function invalidate() {
        if (disposed) return;
        version++;
        changed.Fire();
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
        ensureData();
    }

    function memoVersion() {
        return `${version}:${signature}:${localeId()}:${snap.activeKey}`;
    }

    function formatTime(ms) {
        try {
            return I18n.Date(ms, "time");
        } catch (e) {
            return new Date(ms).toISOString().slice(11, 16);
        }
    }

    function formatCost(cost) {
        try {
            return I18n.Number(cost, { style: "currency", currency: "USD", maxFraction: 5 });
        } catch (e) {
            return "$" + cost.toFixed(5);
        }
    }

    function costText(key, cost) {
        return T(key, { cost: formatCost(cost) });
    }

    function countdownText(ms) {
        const total = Math.max(0, Math.ceil(ms / 1000));
        const h = Math.floor(total / 3600);
        const m = Math.floor((total % 3600) / 60);
        const sec = total % 60;
        const pad = (n) => (n < 10 ? "0" + n : String(n));
        return `${h}:${pad(m)}:${pad(sec)}`;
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
        const utc = s.utcText || WINDOWS_UTC_TEXT;
        const ctxArgs = { time: endTime, zone, remaining, windows, utc };
        const offArgs = { time: nextTime, zone, windows, utc };
        return {
            badge: T("badge"),
            title: T("title"),
            subtitle: T("subtitle", ctxArgs),
            schedule: T("schedule", ctxArgs),
            remaining,
            remainingLabel: T("remainingLabel"),
            headerBadge: T("headerBadge"),
            headerCountdown: countdownText(s.remainingMs),
            headerHelp: T("headerHelp", { time: endTime, zone }),
            statusTitlePeak: T("statusTitlePeak"),
            statusDescPeak: T("statusDescPeak", ctxArgs),
            statusTitleOff: T("statusTitleOff"),
            statusDescOff: T("statusDescOff", offArgs),
            statusTitleModelOff: T("statusTitleModelOff"),
            statusDescModelOff: T("statusDescModelOff"),
            bannerClose: T("bannerClose"),
        };
    }

    function statusToast() {
        refresh(true);
        const t = texts();
        if (snap.peak && snap.activeDeepSeek) {
            Toast.Show({
                title: t.statusTitlePeak,
                description: t.statusDescPeak,
                variant: "warning",
                icon: "clock",
                duration: 10,
            });
            return;
        }
        if (snap.peak && !snap.activeDeepSeek) {
            Toast.Show({
                title: t.statusTitleModelOff,
                description: t.statusDescModelOff,
                variant: "default",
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

    function refreshSettings() {
        try {
            if (bannerSetting && bannerSetting.Refresh) bannerSetting.Refresh();
            if (headerSetting && headerSetting.Refresh) headerSetting.Refresh();
        } catch (e) {}
    }

    function setBannerHidden(hidden) {
        const next = !!hidden;
        if (bannerHidden() === next) return;
        try {
            if (bannerPref) bannerPref.Set(next);
        } catch (e) {}
        refresh(true);
        refreshSettings();
        Toast.Show({
            title: T(next ? "bannerHiddenTitle" : "bannerShownTitle"),
            description: T(next ? "bannerHiddenDesc" : "bannerShownDesc"),
            variant: "default",
            icon: "clock",
            duration: 8,
        });
    }

    function hideBanner() {
        setBannerHidden(true);
    }

    function toggleBanner() {
        setBannerHidden(!bannerHidden());
    }

    function setHeaderMode(value) {
        if (HEADER_MODES.indexOf(value) === -1) return;
        try {
            if (headerModePref) headerModePref.Set(value);
        } catch (e) {}
        refresh(true);
        refreshSettings();
    }

    // ---- Go catalog, local model catalog and per-session spend ------------------

    function maybeFetchGoCatalog() {
        if (disposed || goCatalogFetching) return;
        if (!Http || typeof Http.FetchAsync !== "function") return;
        const nowReal = Date.now();
        const intervalMs = (goCatalogLastOk ? options.refreshMinutes : 1) * 60000;
        if (goCatalogLastAttempt && nowReal - goCatalogLastAttempt < intervalMs) return;
        goCatalogLastAttempt = nowReal;
        goCatalogFetching = true;
        task.spawn(async () => {
            try {
                const res = await Http.FetchAsync({
                    url: options.catalogUrl,
                    method: "GET",
                    timeout: CATALOG_TIMEOUT_SEC,
                });
                let payload = res && res.json;
                if (!payload && res && typeof res.text === "string" && res.text) {
                    try {
                        payload = JSON.parse(res.text);
                    } catch (e) {}
                }
                const parsed = res && res.ok ? pricing.parseGoCatalog(payload, nowMs()) : null;
                if (parsed) {
                    goCatalog = parsed;
                    goCatalogLastOk = true;
                    goRuleCache.clear();
                    try {
                        if (catalogStore) catalogStore.Set(parsed);
                    } catch (e) {}
                    refresh(true);
                } else {
                    goCatalogLastOk = false;
                }
            } catch (e) {
                goCatalogLastOk = false;
            }
            goCatalogFetching = false;
        });
    }

    function ensureCatalog() {
        if (catalog || catalogRequested || !Server.IsLive()) return;
        catalogRequested = true;
        task.spawn(async () => {
            try {
                const res = await Server.RequestAsync("GET", "/api/model");
                if (res && res.ok && res.json) {
                    catalog = pricing.modelList(res.json);
                    invalidate();
                }
            } catch (e) {}
        });
    }

    function ensureSessionSpend(sessionId, requestKey) {
        if (!sessionId || !Server.IsLive()) return;
        const existing = spendBySession.get(sessionId);
        if (existing && existing.requestKey === requestKey) return;
        if (existing && existing.loading) return;
        if (existing && existing.lastAt && Date.now() - existing.lastAt < 3000) return;
        spendBySession.set(sessionId, {
            ...(existing || {}),
            loading: true,
            requestKey,
            lastAt: Date.now(),
        });
        task.spawn(async () => {
            let goCost = 0;
            let goCount = 0;
            let apiCost = 0;
            let apiCount = 0;
            let ok = false;
            let cursor = null;
            try {
                for (let page = 0; page < 20; page++) {
                    const query = cursor
                        ? `?type=assistant&limit=200&cursor=${encodeURIComponent(cursor)}`
                        : "?type=assistant&limit=200&order=desc";
                    const res = await Server.RequestAsync(
                        "GET",
                        `/api/session/${encodeURIComponent(sessionId)}/message${query}`,
                    );
                    if (!res || !res.ok || !res.json) break;
                    ok = true;
                    const data = Array.isArray(res.json.data) ? res.json.data : [];
                    for (const msg of data) {
                        if (!msg || msg.type !== "assistant") continue;
                        const model = msg.model || {};
                        const isGo = pricing.isDeepSeekGo(model.providerID, model.id);
                        const isApi = pricing.isDeepSeekApi(model.providerID, model.id);
                        if (!isGo && !isApi) continue;
                        const price = pricing.priceFor(model.providerID, model.id, catalog, goCatalog);
                        if (!price) continue;
                        const created = msg.time && msg.time.created;
                        let factor = 1;
                        if (typeof created === "number") {
                            const rule = isGo ? ruleForGoModel(model.id) : schedule.DEFAULT_RULE;
                            factor = schedule.factorAt(created, rule);
                        }
                        const cost = pricing.adjustedCost(msg.tokens, price, factor);
                        if (isGo) {
                            goCost += cost;
                            goCount++;
                        } else {
                            apiCost += cost;
                            apiCount++;
                        }
                    }
                    const next = res.json.cursor && res.json.cursor.next;
                    if (!next) break;
                    cursor = next;
                }
            } catch (e) {}
            spendBySession.set(sessionId, {
                requestKey,
                loading: false,
                lastAt: Date.now(),
                ready: ok,
                goCost,
                goCount,
                apiCost,
                apiCount,
            });
            invalidate();
        });
    }

    function ensureData() {
        if (disposed) return;
        try {
            if (!Server.IsLive()) return;
            ensureCatalog();
            maybeFetchGoCatalog();
            if (headerMode() !== "full" || !snap.peak || !snap.activeDeepSeek) return;
            const routed = Sessions.Routed();
            if (routed && routed.id) {
                const key = `${routed.version || 0}:${routed.messagesVersion || 0}`;
                ensureSessionSpend(routed.id, key);
            }
        } catch (e) {}
    }

    function footerCostFor(props) {
        if (!snap.peak) return null;
        const isGo = pricing.isDeepSeekGo(props.provider, props.model);
        const isApi = pricing.isDeepSeekApi(props.provider, props.model);
        if (!isGo && !isApi) return null;
        if (!Server.IsLive()) return null;
        let created = null;
        try {
            const res = Server.Resource(
                `/api/session/${encodeURIComponent(props.sessionId)}/message/${encodeURIComponent(props.messageId)}`,
                props.completed ? "done" : "live",
            );
            if (res && res.json && res.json.data) {
                const time = res.json.data.time;
                if (time && typeof time.created === "number") created = time.created;
            }
        } catch (e) {}
        if (typeof created !== "number") return null;
        const rule = isGo ? ruleForGoModel(props.model) : schedule.DEFAULT_RULE;
        const factor = schedule.factorAt(created, rule);
        if (!(factor > 1)) return null;
        const price = pricing.priceFor(props.provider, props.model, catalog, goCatalog);
        if (!price) return null;
        const cost = pricing.adjustedCost(
            {
                inputTokens: props.inputTokens,
                outputTokens: props.outputTokens,
                reasoningTokens: props.reasoningTokens,
                cacheReadTokens: props.cacheReadTokens,
                cacheWriteTokens: props.cacheWriteTokens,
            },
            price,
            factor,
        );
        if (!(cost > 0)) return null;
        return { cost, text: costText(isGo ? "goCost" : "apiCost", cost) };
    }

    // ---- contributions ---------------------------------------------------------

    // Session alert sits right above the composer (session and new-session draft).
    ctx.AddSlot({
        id: "session-alert",
        at: "composer.before",
        order: 50,
        render: (view) => {
            if (!snap.peak || !snap.activeDeepSeek || snap.bannerHidden) return null;
            return view.Memo("peak-session", memoVersion(), () => sessionBanner(texts(), hideBanner));
        },
    });

    // Home screen alert above the session list.
    ctx.AddSlot({
        id: "home-alert",
        at: "home.main",
        order: 100,
        render: (view) => {
            if (!snap.peak || !snap.activeDeepSeek || snap.bannerHidden) return null;
            return view.Memo("peak-home", memoVersion(), () => homeBanner(texts(), hideBanner));
        },
    });

    // Compact status badge (and recalculated Go allowance cost) in the session header while peak is active.
    ctx.AddSlot({
        id: "session-header-badge",
        at: "session.header",
        order: 50,
        render: (view, props) => {
            if (!snap.peak || !snap.activeDeepSeek || snap.headerMode === "off") return null;
            const withCost = snap.headerMode === "full";
            const spend = withCost && props.sessionId ? spendBySession.get(props.sessionId) : null;
            const isApi = !!snap.activeModel && snap.activeModel.providerId === pricing.API_PROVIDER_ID;
            let costLine = "";
            if (spend && spend.ready) {
                if (isApi && spend.apiCount > 0) costLine = costText("apiCost", spend.apiCost);
                else if (!isApi && spend.goCount > 0) costLine = costText("goCost", spend.goCost);
            }
            return view.Memo("peak-header", `${memoVersion()}:${costLine}`, () => {
                const t = texts();
                return headerStatus(t, costLine);
            });
        },
    });

    // Recalculated cost of each DeepSeek on OpenCode Go assistant turn that ran during peak hours.
    ctx.AddSlot({
        id: "message-footer-cost",
        at: "session.message.footer",
        order: 50,
        render: (view, props) => {
            if (!props || !props.sessionId || !props.messageId) return null;
            const info = footerCostFor(props);
            if (!info) return null;
            const tokensKey = `${props.inputTokens || 0}:${props.outputTokens || 0}:${props.reasoningTokens || 0}:${props.cacheReadTokens || 0}:${props.cacheWriteTokens || 0}`;
            return view.Memo("peak-footer-cost", `${localeId()}:${tokensKey}:${info.cost}`, () =>
                footerCost(info.text),
            );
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

    ctx.AddCommand({
        id: "banner",
        title: T("bannerCommandTitle"),
        description: T("bannerCommandDesc"),
        group: T("commandGroup"),
        slash: { name: "peak-banner" },
        run: toggleBanner,
    });

    // Settings › Plugins rows: banner visibility and what the session header shows during peak.
    bannerSetting = ctx.AddSetting({
        id: "peak-banner",
        title: T("settingBannerTitle"),
        description: T("settingBannerDesc"),
        render: () =>
            ui.switch({
                key: "peak-setting-banner",
                checked: !bannerHidden(),
                onChange: (event) => setBannerHidden(!(event && event.checked === true)),
            }),
    });

    headerSetting = ctx.AddSetting({
        id: "peak-header",
        title: T("settingHeaderTitle"),
        description: T("settingHeaderDesc"),
        render: () =>
            ui.switch({
                key: "peak-setting-header",
                checked: headerMode() !== "off",
                onChange: (event) => setHeaderMode(event && event.checked === true ? "badge" : "off"),
            }),
    });

    ctx.AddSetting({
        id: "peak-header-cost",
        title: T("settingHeaderCostTitle"),
        description: T("settingHeaderCostDesc"),
        render: () =>
            ui.switch({
                key: "peak-setting-header-cost",
                checked: headerMode() === "full",
                disabled: headerMode() === "off",
                onChange: (event) => setHeaderMode(event && event.checked === true ? "full" : "badge"),
            }),
    });

    // Keep the countdown, peak/off-peak boundary and active model fresh.
    task.spawn(async () => {
        while (!disposed) {
            await task.wait(1);
            if (disposed) return;
            refresh(false);
        }
    });

    refresh(false);

    try {
        I18n.Changed.Connect(() => {
            if (!disposed) refresh(true);
        });
    } catch (e) {}

    try {
        Sessions.RoutedChanged.Connect(() => {
            if (!disposed) refresh(true);
        });
    } catch (e) {}

    try {
        Sessions.Changed.Connect(() => {
            if (!disposed) refresh(false);
        });
    } catch (e) {}

    try {
        if (bannerPref) {
            bannerPref.Changed.Connect(() => {
                if (!disposed) refresh(true);
            });
        }
    } catch (e) {}

    try {
        if (headerModePref) {
            headerModePref.Changed.Connect(() => {
                if (!disposed) refresh(true);
            });
        }
    } catch (e) {}

    ctx.Disposing.Connect(() => {
        disposed = true;
    });
});
