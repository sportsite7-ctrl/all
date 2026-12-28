import test from "node:test";
import assert from "node:assert/strict";
import { compare } from "./alerts.mjs";
import { date, periods } from "./public/shared.mjs";
import { bank, minfin } from "./sources.mjs";
import { officialSnapshot, mentions } from "./air-sources.mjs";
import { districtStatus, observations, signal } from "./public/air.mjs";

test("Only explicit inactive status goes green, and red takes precedence", () => {
  assert.equal(signal(null, null)[0], "unknown");
  assert.equal(signal({ active: false }, null)[0], "clear");
  assert.equal(signal({ active: false }, { level: "yellow" })[0], "caution");
  assert.equal(
    signal({ active: true, level: "red" }, { level: "yellow" })[0],
    "alarm",
  );
});

test("Keep Kharkiv city separate from Kharkiv district and map the two districts", () => {
  const district = {
    regionId: "124",
    intervals: [{ ongoing: true, level: "red" }],
  };
  const area = {
    regionId: "22",
    intervals: [],
    districts: [
      district,
      { regionId: "125", intervals: [{ ongoing: true, level: "yellow" }] },
      { regionId: "122", intervals: [] },
    ],
  };
  const history = {
    schema: 1,
    date: date(),
    generatedAt: new Date().toISOString(),
    states: [area, { regionId: "1293", intervals: [] }],
  };
  assert.deepEqual(
    officialSnapshot(history).rows.map((r) => r.active),
    [true, false, false],
  );
  const snapshot = {
    oblasts: [],
    raions: [{ name: "Харківський район", oblast: "Харківська область" }],
  };
  assert.equal(districtStatus(snapshot, 2), undefined);
});
test("Keep reported types separate by city and discard a superseded mention", () => {
  const post = (id, body) =>
    '<div data-post="monitor1654/' +
    id +
    '"><div class="tgme_widget_message_text">' +
    body +
    '</div><time datetime="' +
    new Date().toISOString() +
    '"></time></div>';
  const html = post(
    1,
    "Реактивний Шахед на Балаклію<br>Бандероль Чугуїв<br>Шахед Харків",
  );
  const types = (text) => mentions(text, "monitor1654").map((p) => p?.kind);
  const split = mentions(
    post(4, "Шахед на Балаклію, реактивний шахед на Чугуїв"),
    "monitor1654",
  );
  assert.deepEqual(
    split.map((p) => p?.kind),
    ["Шахед", "Реактивний шахед", undefined],
  );
  assert.ok(split[0].directed && split[1].directed);
  assert.deepEqual(types(html), ["Реактивний шахед", "Бандероль", "Шахед"]);
  assert.deepEqual(types(html + post(2, "Чугуїв відбій")), [
    "Реактивний шахед",
    undefined,
    "Шахед",
  ]);
  assert.equal(
    types(post(3, "Реактивний БпЛА на Чугуїв"))[1],
    "Реактивний БпЛА",
  );
});
test("Only show recent mentions and observations for the relevant city", () => {
  const time = new Date().toISOString();
  const html =
    '<div data-post="monitor1654/123"><div class="tgme_widget_message_text">БпЛА Чугуїв</div><time datetime="' +
    time +
    '"></time></div>';
  assert.deepEqual(mentions(html, "monitor1654").map(Boolean), [
    false,
    true,
    false,
  ]);
  assert.ok(
    mentions(html, "monitor1654", Date.now() + 700000).every((x) => !x),
  );
  const snapshot = {
    serverTime: time,
    threats: [
      {
        region: "Харківська область",
        locality: "Балаклія",
        status: "active",
        type: "uav",
        updatedAt: time,
      },
    ],
  };
  assert.equal(observations(snapshot, 0).length, 1);
  assert.equal(observations(snapshot, 1).length, 0);
});
const data = (buy, price) => ({
  usd: { value: { day: date(), buy, sell: 47 } },
  fuel: { value: [[{ time: Date.now(), id: 5, fuels: [{ price }] }]] },
});
test("Thresholds and accumulation", () => {
  const a = compare(data(44, 70));
  assert.deepEqual(a.lines, []);
  const b = compare(data(44.49, 72), a.next);
  assert.deepEqual(b.lines, []);
  const c = compare(data(44.5, 72.01), b.next);
  assert.equal(c.lines.length, 2);
  assert.equal(compare(data(44, 70), c.next).lines.length, 2);
  assert.equal(compare(data(44.5, 72.01), c.next).lines.length, 0);
});
test("Half-hour intervals and missing hours", () => {
  const row = Object.fromEntries(
    Array.from({ length: 24 }, (_, i) => [i + 1, "yes"]),
  );
  assert.deepEqual(
    periods({ ...row, 1: "second", 2: "no", 3: "first", 24: "maybe" }),
    [
      [30, 150, false],
      [1380, 1440, true],
    ],
  );
  assert.equal(periods({}), null);
});
test("Card section only", () => {
  const table = " Купівля Продаж Курс НБУ Долар США USD 1 ";
  const page =
    "Курс валют 01.01.2025 Для Мобільного Ощаду Для карток" +
    table +
    "41.00 42.00";
  assert.throws(() => bank(page));
  assert.equal(bank(page + table + "42.50 43.00").buy, 42.5);
  assert.throws(() => minfin("<td>USD</td>"));
});
