export const cities = [
  ["Чугуїв", 49.835, 36.686],
  ["Балаклія", 49.46, 36.86],
];
export const zone = "Europe/Kyiv";
export const date = (d = Date.now()) =>
  new Date(d).toLocaleDateString("sv-SE", { timeZone: zone });
export const clock = (d = Date.now()) =>
  new Date(d).toLocaleTimeString("uk-UA", {
    timeZone: zone,
    hour: "2-digit",
    minute: "2-digit",
  });
export const powerURL =
  "https://raw.githubusercontent.com/uapowerguardkit/outage-data-ua/main/data/kharkiv.json";
export const weatherURL = ([, x, y]) =>
  "https://api.open-meteo.com/v1/forecast?latitude=" +
  x +
  "&longitude=" +
  y +
  "&timezone=Europe%2FKyiv&forecast_days=7&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&hourly=temperature_2m,weather_code,precipitation_probability,wind_speed_10m";
export async function get(url, json = true) {
  const r = await fetch(url, {
    signal: AbortSignal.timeout(10500),
    cache: "no-store",
  });
  if (!r.ok) throw Error("HTTP " + r.status);
  return json ? r.json() : r.text();
}
export function periods(row) {
  const codes = {
    yes: "00",
    no: "11",
    first: "10",
    second: "01",
    maybe: "22",
    mfirst: "20",
    msecond: "02",
  };
  let slots = "";
  for (let h = 1; h <= 24; h++) slots += codes[row?.[h]] || "??";
  if (slots.includes("?")) return null;
  return Array.from(slots.matchAll(/1+|2+/g), (m) => [
    m.index * 30,
    (m.index + m[0].length) * 30,
    m[0][0] === "2",
  ]);
}
// Only display a specific model when the source names it explicitly.
const threatNames = [
  [/реактив\p{L}*\s+шах[еіи]д/iu, "Реактивний шахед"],
  [/шах[еіи]д/iu, "Шахед"],
  [/бандерол/iu, "Бандероль"],
  [/реактив\p{L}*\s+(?:бпла|дрон)/iu, "Реактивний БпЛА"],
  [/бпла|бпак|дрон|безпілот|беспилот/iu, "БпЛА"],
  [/(?<!\p{L})каб(?:и|ів|ы|а|ов)?(?!\p{L})/iu, "КАБ"],
  [/бал[іи]ст/iu, "Балістична загроза"],
  [/ракет/iu, "Ракета"],
  [/загроз|угроз|шаболд/iu, "Тип не уточнено"],
];
export function threatName(text) {
  return threatNames.find(([pattern]) => pattern.test(text))?.[1];
}
