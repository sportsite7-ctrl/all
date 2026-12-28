import test from "node:test";
import assert from "node:assert/strict";
import { compare } from "./alerts.mjs";
import { date, periods } from "./public/shared.mjs";
import { bank, minfin } from "./sources.mjs";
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
