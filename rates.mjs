import { date, get } from "./shared.mjs";
export const plain = (s) =>
  s
    .replace(/<[^>]*>|&nbsp;|&#160;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
export function rate(b, s, d, source) {
  const buy = Number(b),
    sell = Number(s),
    day = d?.split(".").reverse().join("-");
  if (!(
    buy > 0 &&
    sell >= buy &&
    sell < buy * 1.3 &&
    /^\d{4}-\d{2}-\d{2}$/.test(day) &&
    day <= date() &&
    date(day) === day
  ))
    throw Error("Невідомий курс");
  return { buy, sell, day, source };
}
export function minfin(html) {
  const table = html.match(
    /Карткові курси\s*<\/h3>\s*<table[^>]*>([\s\S]*?)<\/table>/,
  )?.[1];
  const row = table?.match(/<tr>\s*<td>USD<\/td>([\s\S]*?)<\/tr>/)?.[1];
  if (!row) throw Error("Немає USD");
  const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(
    (m) => plain(m[1]).split(" ")[0],
  );
  return rate(...cells.slice(0, 3), "Мінфін");
}
export async function fallbackRate() {
  return minfin(
    await get("https://minfin.com.ua/ua/company/oschadbank/currency/", false),
  );
}
