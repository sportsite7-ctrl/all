import { cities, get, date } from "./public/shared.mjs";
import { air, reports } from "./air-sources.mjs";
const plain = (s) =>
  s
    .replace(/<[^>]*>|&nbsp;|&#160;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
function rate(b, s, d, source) {
  const buy = Number(b),
    sell = Number(s),
    day = d?.split(".").reverse().join("-");
  if (!(buy > 0 && sell >= buy && sell < buy * 1.3 && day && day <= date()))
    throw Error("Невідомий курс");
  return { buy, sell, day, source };
}
export function bank(html) {
  const t = plain(html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ""));
  const body = t.match(
    /Курс валют\s+(\d\d\.\d\d\.\d{4}).{0,350}?Для Мобільного Ощаду\s+Для карток(.{0,700})/,
  );
  if (!body) throw Error("Немає таблиці карток");
  const rows = [
    ...body[2].matchAll(
      /Купівля Продаж Курс НБУ Долар США USD 1 (\d+[.,]\d+) (\d+[.,]\d+)/g,
    ),
  ];
  if (rows.length < 2) throw Error("Неповні таблиці");
  return rate(
    rows[1][1].replace(",", "."),
    rows[1][2].replace(",", "."),
    body[1],
    "Ощадбанк",
  );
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
export async function usd() {
  try {
    return bank(await get("https://www.oschadbank.ua/currency-rate", false));
  } catch {
    return minfin(
      await get("https://minfin.com.ua/ua/company/oschadbank/currency/", false),
    );
  }
}
export function stations(html) {
  const p = JSON.parse(
    html.match(/<script[^>]*>(\{"component".*?)<\/script>/s)[1],
  ).props;
  return [...cities, ["Ізюм", 49.212, 37.257]].map(([name, x, y]) => {
    const list = [];
    for (const a of p.stations) {
      if (a.chain === "marshal" && a.city?.name !== name) continue;
      if (name === "Ізюм" && a.city?.name !== name) continue;
      const rad = Math.PI / 180;
      const km =
        12742 *
        Math.asin(
          Math.sqrt(
            Math.sin(((a.lat - x) * rad) / 2) ** 2 +
              Math.cos(x * rad) *
                Math.cos(a.lat * rad) *
                Math.sin(((a.lng - y) * rad) / 2) ** 2,
          ),
        );
      if (!(km <= 30)) continue;
      const fuels = ["a95", "dp", "lpg"].map((k) => {
        const f = a.fuels[k];
        return f?.available === false
          ? { out: true }
          : f?.price > 0
            ? { price: Number(f.price), scope: f.scope }
            : null;
      });
      list.push({
        id: a.id,
        name: p.chainInfo.find((c) => c.key === a.chain)?.name || a.chain,
        chain: a.chain,
        address: a.address,
        km: +km.toFixed(1),
        fuels,
        time: a.updated_at,
      });
    }
    if (!list.length && name !== "Ізюм") throw Error("Немає АЗС");
    return list.sort((a, b) => a.km - b.km);
  });
}
export const fuel = async () =>
  stations(await get("https://azs-ua.com/region/kharkivska", false));
export async function notice() {
  const posts = (await get("https://t.me/s/kharkivenergy", false))
    .split('data-post="kharkivenergy/')
    .slice(1)
    .reverse();
  if (!posts.length) throw Error("Немає повідомлень");
  for (const post of posts) {
    const id = Number(post.split('"')[0]),
      time = post.match(/datetime="([^"]+)"/)?.[1];
    const text = plain(
      post.match(
        /<div class="tgme_widget_message_text[^>]*>(.*?)<\/div>/s,
      )?.[1] || "",
    );
    if (
      id &&
      time &&
      Date.now() - Date.parse(time) < 86400000 &&
      /аварійних відключень|аварійні відключення|\bГАВ\b/iu.test(text)
    )
      return { id, time };
  }
  return {};
}
export async function refresh(previous = {}) {
  const data = {};
  await Promise.all(
    Object.entries({ usd, fuel, notice, air, reports }).map(async ([key, fn]) => {
      try {
        data[key] = { value: await fn(), at: Date.now() };
      } catch (e) {
        console.warn(key, e.message);
        data[key] = { ...previous[key], failed: true };
      }
    }),
  );
  return data;
}
