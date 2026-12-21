const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../gui/schedule.js");

const utc = (s) => Date.parse(s + "Z");

test("peak windows on weekdays (01:00–04:00 and 06:00–10:00 UTC)", () => {
    // Monday 2026-12-21
    assert.equal(S.periodAt(utc("2026-12-21T00:59:59")).peak, false);
    assert.equal(S.periodAt(utc("2026-12-21T01:00:00")).peak, true);
    assert.equal(S.periodAt(utc("2026-12-21T03:59:59")).peak, true);
    assert.equal(S.periodAt(utc("2026-12-21T04:00:00")).peak, false);
    assert.equal(S.periodAt(utc("2026-12-21T05:59:59")).peak, false);
    assert.equal(S.periodAt(utc("2026-12-21T06:00:00")).peak, true);
    assert.equal(S.periodAt(utc("2026-12-21T09:59:59")).peak, true);
    assert.equal(S.periodAt(utc("2026-12-21T10:00:00")).peak, false);
});

test("weekends are always off-peak", () => {
    assert.equal(S.periodAt(utc("2026-12-19T02:00:00")).peak, false); // Sat
    assert.equal(S.periodAt(utc("2026-12-20T07:00:00")).peak, false); // Sun
});

test("Chinese public holidays are off-peak", () => {
    // National Day 2026: Oct 1–7 (Thursday–Wednesday)
    assert.equal(S.periodAt(utc("2026-10-01T02:00:00")).peak, false);
    assert.equal(S.periodAt(utc("2026-10-05T07:00:00")).peak, false);
    assert.equal(S.periodAt(utc("2026-10-08T02:00:00")).peak, true);
    // Spring Festival 2027: Feb 5–13
    assert.equal(S.periodAt(utc("2027-02-08T02:00:00")).peak, false);
    assert.equal(S.periodAt(utc("2027-02-15T02:00:00")).peak, true);
});

test("nextChange finds starts and ends", () => {
    const start = S.nextChange(utc("2026-12-21T00:30:00"));
    assert.equal(start.kind, "start");
    assert.equal(start.at, utc("2026-12-21T01:00:00"));

    const end = S.nextChange(utc("2026-12-21T02:00:00"));
    assert.equal(end.kind, "end");
    assert.equal(end.at, utc("2026-12-21T04:00:00"));

    const start2 = S.nextChange(utc("2026-12-21T04:30:00"));
    assert.equal(start2.kind, "start");
    assert.equal(start2.at, utc("2026-12-21T06:00:00"));

    const fridayEnd = S.nextChange(utc("2026-12-18T09:00:00"));
    assert.equal(fridayEnd.kind, "end");
    assert.equal(fridayEnd.at, utc("2026-12-18T10:00:00"));

    const weekend = S.nextChange(utc("2026-12-18T10:00:00"));
    assert.equal(weekend.kind, "start");
    assert.equal(weekend.at, utc("2026-12-21T01:00:00"));
});

test("holidays are skipped by nextChange", () => {
    // Wednesday Sep 30 2026 10:00 UTC -> next start after National Day holidays
    const c = S.nextChange(utc("2026-09-30T10:00:00"));
    assert.equal(c.kind, "start");
    assert.equal(c.at, utc("2026-10-08T01:00:00"));
});

test("computeStatus returns raw timestamps and countdown", () => {
    const s = S.computeStatus(utc("2026-12-21T02:00:00"));
    assert.equal(s.peak, true);
    assert.equal(s.windowEndAt, utc("2026-12-21T04:00:00"));
    assert.equal(s.remainingMs, 2 * 3600 * 1000);

    const off = S.computeStatus(utc("2026-12-21T04:30:00"));
    assert.equal(off.peak, false);
    assert.equal(off.nextKind, "start");
    assert.equal(off.nextChangeAt, utc("2026-12-21T06:00:00"));
});

test("duration parts", () => {
    assert.deepEqual(S.durationParts(30 * 1000), { kind: "lt" });
    assert.deepEqual(S.durationParts(2 * 3600 * 1000), { kind: "h", h: 2 });
    assert.deepEqual(S.durationParts(45 * 60 * 1000), { kind: "m", m: 45 });
    assert.deepEqual(S.durationParts(84 * 60 * 1000), { kind: "hm", h: 1, m: 24 });
});

test("windowInstants gives both UTC windows of the day", () => {
    const w = S.windowInstants(utc("2026-12-21T12:00:00"));
    assert.equal(w.length, 2);
    assert.equal(w[0].startMs, utc("2026-12-21T01:00:00"));
    assert.equal(w[0].endMs, utc("2026-12-21T04:00:00"));
    assert.equal(w[1].startMs, utc("2026-12-21T06:00:00"));
    assert.equal(w[1].endMs, utc("2026-12-21T10:00:00"));
});

test("validating all locales covered by OpenCode", () => {
    const fs = require("node:fs");
    const path = require("node:path");
    const dir = path.join(__dirname, "..", "gui", "locales");
    const expected = "en ru am ar az bg bn br bs ca cs da de dv dz el es et fa fi fo fr he hi hr hu hy id is it ja ka kab km ko lo lt lv mk mn ms my ne nl no pa pl ro si sk sl sq sr sv tg th tk tr uk ur uz vi zh zht".split(" ");
    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
    assert.deepEqual(files.map((f) => f.replace(/\.json$/, "")).sort(), expected.sort());
    const en = JSON.parse(fs.readFileSync(path.join(dir, "en.json"), "utf8"));
    const keys = Object.keys(en).sort();
    const placeholders = (s) => (s.match(/\{\{[a-zA-Z]+\}\}/g) || []).sort().join(",");
    for (const file of files) {
        const data = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
        assert.deepEqual(Object.keys(data).sort(), keys, `${file}: keys mismatch`);
        for (const k of keys) {
            assert.equal(typeof data[k], "string", `${file}: ${k} must be string`);
            assert.equal(placeholders(data[k]), placeholders(en[k]), `${file}: ${k} placeholders mismatch`);
        }
    }
});
