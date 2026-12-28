import { drawAir, refreshAir } from "./air.mjs";
import {
  date,
  clock,
  zone,
  periods,
  cities,
  weatherURL,
  powerURL,
  get,
} from "./shared.mjs";
const $ = (s) => document.querySelector(s),
  main = $("main");
const labels = ["Огляд", "Пальне", "Погода", "Світло"];
const icons = [
  "M3 10 12 3 21 10v11H3z M9 21v-8h6v8",
  "M3 21V4h11v17M2 21h13M3 11h11m0 2h2q2 0 2 2v2a2 2 0 0 0 4 0V9l-4-5",
  "M7 20a5 5 0 1 1 1-10 6 6 0 1 1 11 4 3 3 0 0 1-1 6z M4 3l1 2m6-4v2M1 7l2 1",
  "M14 2 4 14h7l-1 8 10-12h-7z",
];
const esc = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const money = (n) => (n == null ? "—" : n.toFixed(2).replace(".", ","));
const fmt = (d) => d?.split("-").reverse().join(".");
const time = (m) =>
  String(Math.floor(m / 60)).padStart(2, "0") +
  ":" +
  String(m % 60).padStart(2, "0");
const warn = (s) => '<div class="warn">' + s + "</div>";
const link = (url, s) =>
  '<a target="_blank" rel="noopener" href="' + url + '">' + s + " ↗</a>";
function readCache() {
  try {
    const saved = JSON.parse(localStorage.poruch || "{}");
    if (saved && typeof saved === "object" && !Array.isArray(saved))
      return saved;
  } catch {
    // A damaged cache can be replaced on the next refresh.
  }
  return {};
}
let data = readCache(),
  fuelCity = 0,
  busy = false,
  page = 0,
  city = 0,
  day = 0,
  lightDay = 0,
  radius = 30,
  network = "",
  available = false;
const header = (s, i) =>
  '<div class="section row"><h2>' +
  s +
  '</h2><button class="link" data-page="' +
  i +
  '">' +
  ["", "Усі АЗС", "На тиждень", "Графік"][i] +
  " →</button></div>";
const missing = (k) =>
  data[k]?.failed ? "Не вдалося отримати дані" : "Оновлення…";
const stale = (x, limit = 900000) =>
  x?.failed || Date.now() - x?.at > limit
    ? warn(
        "Збережені дані · " +
          (x.at ? fmt(date(x.at)) + " " + clock(x.at) : "оновлення недоступне"),
      )
    : "";
function currency() {
  const x = data.usd,
    u = x?.value;
  return (
    '<article class="money card"><div class="row"><h3>Ощадбанк · USD</h3><span>Для карток</span></div>' +
    '<div class="grid twins"><div><small>Купівля</small><b>' +
    money(u?.buy) +
    " ₴</b></div><div><small>Продаж</small><b>" +
    money(u?.sell) +
    " ₴</b></div></div>" +
    (u
      ? stale(x) +
        (u.day !== date() ? warn("Курс за " + fmt(u.day)) : "") +
        '<div class="row"><small>Перевірено о ' +
        clock(x.at) +
        " · " +
        esc(u.source) +
        "</small>" +
        link("https://www.oschadbank.ua/currency-rate", "Курс банку") +
        "</div>"
      : warn(missing("usd"))) +
    "</article>"
  );
}
function weather(c) {
  if ([66, 67].includes(c)) return ["🌧️", "Крижаний дощ"];
  if ([56, 57].includes(c)) return ["🌧️", "Крижана мряка"];
  if ([96, 99].includes(c)) return ["⛈️", "Гроза з градом"];
  return c == null
    ? ["", "—"]
    : c === 0
      ? ["☀️", "Ясно"]
      : c < 3
        ? ["🌤️", "Мінлива хмарність"]
        : c === 3
          ? ["☁️", "Хмарно"]
          : c <= 48
            ? ["🌫️", "Туман"]
            : c >= 95
              ? ["⛈️", "Гроза"]
              : (c >= 71 && c < 80) || c >= 85
                ? ["🌨️", "Сніг"]
                : c < 60
                  ? ["🌦️", "Мряка"]
                  : ["🌧️", "Дощ"];
}
const temp = (n) => (n == null ? "—" : Math.round(n) + "°");
function sky(i, d = 0) {
  const x = data["w" + i],
    w = x?.value,
    j = w?.daily.time.indexOf(days()[d]),
    ok = j >= 0;
  const now = !d && w?.current?.time?.startsWith(date()),
    [icon, label] = weather(
      now ? w.current.weather_code : ok ? w.daily.weather_code[j] : null,
    );
  return (
    '<button data-weather="' +
    i +
    '" class="sky ' +
    (i ? "alt" : "") +
    '"><h3>' +
    cities[i][0] +
    '</h3><span class="symbol">' +
    icon +
    "</span><b>" +
    temp(
      now
        ? w.current.temperature_2m
        : ok
          ? w.daily.temperature_2m_max[j]
          : null,
    ) +
    "</b><small>" +
    (ok ? label : missing("w" + i)) +
    "</small>" +
    (ok
      ? "<small>↓ " +
        temp(w.daily.temperature_2m_min[j]) +
        "　↑ " +
        temp(w.daily.temperature_2m_max[j]) +
        "</small>"
      : "") +
    stale(x) +
    "</button>"
  );
}
const days = () =>
  Array.from({ length: 7 }, (_, i) =>
    new Date(Date.parse(date() + "T12:00Z") + i * 86400000)
      .toISOString()
      .slice(0, 10),
  );
function week(light = false) {
  const w = data["w" + city]?.value?.daily;
  return (
    '<div class="week">' +
    days()
      .map(
        (d, i) =>
          "<button data-" +
          (light ? "light" : "day") +
          '="' +
          i +
          '" class="' +
          (i === (light ? lightDay : day) ? "active" : "") +
          '">' +
          new Date(d).toLocaleDateString("uk-UA", {
            weekday: "short",
            timeZone: zone,
          }) +
          "<b>" +
          d.slice(-2) +
          "</b>" +
          (light
            ? ""
            : "<span>" +
              weather(w?.weather_code[w.time.indexOf(d)])[0] +
              "</span>" +
              temp(w?.temperature_2m_max[w.time.indexOf(d)])) +
          "</button>",
      )
      .join("") +
    "</div>"
  );
}
const tabs = (options = cities, selected = city) =>
  '<div class="group">' +
  options
    .map(
      ([name], i) =>
        '<button data-city="' +
        i +
        '" class="' +
        (i === selected ? "active" : "") +
        '">' +
        name +
        "</button>",
    )
    .join("") +
  "</div>";
function forecast() {
  const w = data["w" + city]?.value,
    h = w?.hourly,
    d = days()[day];
  return (
    tabs() +
    week() +
    '<div class="row section"><h3>' +
    fmt(d) +
    "</h3>" +
    link("https://open-meteo.com/", "Open-Meteo") +
    '</div><div class="grid">' +
    sky(city, day) +
    '<article class="card"><h3>Погодинний прогноз</h3><div class="hour"><small>Час</small><small>Небо</small><small>°C</small><small>Опади</small><small>км/год</small></div>' +
    (h?.time
      .map((t, i) =>
        t.startsWith(d)
          ? '<div class="hour"><b>' +
            t.slice(-5) +
            '</b><span title="' +
            weather(h.weather_code[i])[1] +
            '">' +
            weather(h.weather_code[i])[0] +
            "</span><b>" +
            temp(h.temperature_2m[i]) +
            "</b><span>" +
            (h.precipitation_probability?.[i] == null
              ? "—"
              : h.precipitation_probability[i] + "%") +
            "</span><span>" +
            (h.wind_speed_10m?.[i] == null
              ? "—"
              : Math.round(h.wind_speed_10m[i])) +
            "</span></div>"
          : "",
      )
      .join("") || missing("w" + city)) +
    "</article></div>"
  );
}
const fuelCities = [...cities, ["Ізюм"]];
function price(f) {
  return f?.out ? "Немає" : money(f?.price);
}
function fuelRow(station, cityIndex) {
  return (
    '<button class="fuel-row" data-fuel="' +
    cityIndex +
    '" data-network="' +
    esc(station.name) +
    '"><strong>' +
    esc(station.name) +
    "</strong>" +
    station.fuels.map((f) => "<b>" + price(f) + "</b>").join("") +
    "</button>"
  );
}
const fuelHead =
  '<div class="fuel-row fuel-head"><span>Мережа</span><span>А-95</span><span>Дизель</span><span>Газ</span></div>';
function fuelOverview(lists) {
  const stations = lists.flatMap((list, cityIndex) =>
    list.map((station) => ({ station, cityIndex })),
  );
  const rows = [];
  for (const chain of ["marshal", "ukrnafta", "okko"]) {
    const matches = stations.filter(({ station }) => station.chain === chain);
    const priced = matches.filter(({ station }) =>
      station.fuels.some((f) => f?.price),
    );
    const selected =
      priced.find((m) => m.cityIndex === fuelCity) || priced[0] || matches[0];
    if (!selected) continue;
    const { station, cityIndex } = selected;
    const prices = station.fuels.map((fuel, index) => {
      const tariffs = matches
        .map((m) => m.station.fuels[index])
        .filter((f) => f?.scope === "chain" && f.price);
      if (!tariffs.length || tariffs.some((f) => f.price !== tariffs[0].price))
        return null;
      return tariffs[0];
    });
    rows.push(fuelRow({ ...station, fuels: prices }, cityIndex));
  }
  return (
    '<article class="card board">' +
    (rows.length ? fuelHead + rows.join("") : "Немає цін") +
    "<small>Ціни мереж у ₴/л. «—» означає, що спільної ціни немає.</small>" +
    "</article>"
  );
}
function stationGroup(group) {
  const s = group[0];
  const addresses = group
    .map(
      (a) => "<p><strong>" + a.km + " км</strong> · " + esc(a.address) + "</p>",
    )
    .join("");
  const location =
    group.length === 1
      ? addresses
      : "<details><summary>Адреси АЗС (" +
        group.length +
        ")</summary>" +
        addresses +
        "</details>";
  return (
    '<article class="station"><h3>' +
    esc(s.name) +
    "</h3>" +
    '<div class="metrics">' +
    ["А-95", "Дизель", "Газ"]
      .map(
        (title, i) =>
          "<div><small>" +
          title +
          "</small><b>" +
          price(s.fuels[i]) +
          "</b></div>",
      )
      .join("") +
    "</div>" +
    location +
    "<small>" +
    scope(s) +
    (s.time ? " · " + fmt(date(s.time)) + " " + clock(s.time) : "") +
    "</small></article>"
  );
}
function fuel(short) {
  const x = data.fuel,
    lists = x?.value;
  if (!lists) return warn(missing("fuel"));
  if (short) return stale(x) + fuelOverview(lists);
  const stations = lists[fuelCity] || [];
  const names = [...new Set(stations.map((s) => s.name))];
  if (!names.includes(network)) network = "";
  const groups = new Map();
  for (const s of stations) {
    if (s.km > radius || (network && network !== s.name)) continue;
    if (available && !s.fuels.some((f) => f?.price)) continue;
    const key = JSON.stringify([s.chain, s.fuels]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(s);
  }
  const options = names
    .map(
      (n) =>
        "<option " +
        (network === n ? "selected" : "") +
        ">" +
        esc(n) +
        "</option>",
    )
    .join("");
  const radii = [5, 10, 20, 30]
    .map(
      (r) =>
        '<option value="' +
        r +
        '" ' +
        (r === radius ? "selected" : "") +
        ">До " +
        r +
        " км</option>",
    )
    .join("");
  return (
    stale(x) +
    tabs(fuelCities, fuelCity) +
    '<div class="filters"><select aria-label="Відстань" id="radius">' +
    radii +
    '</select><select aria-label="Мережа" id="network"><option value="">Усі АЗС</option>' +
    options +
    '</select></div><label><input type="checkbox" id="available" ' +
    (available ? "checked" : "") +
    "> Тільки АЗС із цінами</label>" +
    '<div class="row section"><h3>Ціни · ₴/л</h3>' +
    link("https://azs-ua.com/region/kharkivska", "azs-ua.com") +
    "</div><small>Відстань від центру по прямій. «—» означає, що ціна невідома. Тариф мережі може відрізнятися на АЗС.</small>" +
    '<div class="card section">' +
    ([...groups.values()].map(stationGroup).join("") ||
      "За цими умовами АЗС не знайдено") +
    "</div>"
  );
}
function scope(s) {
  return (
    [
      ...new Set(
        s.fuels
          .filter((f) => f?.price)
          .map((f) =>
            f.scope === "chain"
              ? "Ціна мережі"
              : f.scope === "station"
                ? "Ціна АЗС"
                : "Ціна джерела",
          ),
      ),
    ].join(", ") || "Немає даних про ціни"
  );
}
function power(d) {
  const news = data.notice?.value;
  const banner =
    d === 0 &&
    Number.isInteger(news?.id) &&
    Date.now() - Date.parse(news.time) < 86400000
      ? warn(
          "Повідомлення про аварійні відключення · " +
            fmt(date(news.time)) +
            " " +
            clock(news.time) +
            ". " +
            link(
              "https://t.me/kharkivenergy/" + news.id,
              "Уточнити в оператора",
            ),
        )
      : "";
  const x = data.power,
    p = x?.value,
    all = p?.fact.data || {},
    key = Object.keys(all).find((k) => date(+k * 1000) === days()[d]);
  const groups = [...new Set(Object.values(all).flatMap((o) => Object.keys(o)))]
    .filter((k) => /^GPV\d+\.\d+$/.test(k))
    .sort();
  return (
    banner +
    stale(x) +
    '<div class="grid">' +
    cities
      .map(([name], i) => {
        const g = localStorage["queue" + i] || "",
          slots = periods(all[key]?.[g]);
        let detail = !p
          ? missing("power")
          : !key
            ? "Графік на цей день ще не опубліковано"
            : !g
              ? "Виберіть свою чергу"
              : "Немає даних для цієї черги";
        if (slots) {
          const total = slots.reduce((n, [a, b, m]) => (m ? n : n + b - a), 0);
          const now = clock().split(":").map(Number),
            minute = now[0] * 60 + now[1],
            next = slots.find(([a, b, m]) => !m && b > minute);
          detail =
            "<b>" +
            (total
              ? Math.floor(total / 60) +
                " год " +
                (total % 60) +
                " хв без світла"
              : "Планових вимкнень немає") +
            "</b>" +
            (d === 0 && next
              ? "<p>" +
                (next[0] > minute
                  ? "Вимкнення о " + time(next[0])
                  : "За графіком без світла до " + time(next[1])) +
                "</p>"
              : "") +
            '<div class="bar">' +
            slots
              .map(
                ([a, b, m], j) =>
                  '<div class="' +
                  (m ? "maybe" : "") +
                  '" style="margin-left:' +
                  (a - (slots[j - 1]?.[1] || 0)) / 14.4 +
                  "%;width:" +
                  (b - a) / 14.4 +
                  '%"></div>',
              )
              .join("") +
            '</div><small class="row"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></small>' +
            slots
              .map(
                ([a, b, m]) =>
                  '<div class="interval">' +
                  time(a) +
                  " – " +
                  time(b) +
                  (m ? " · можливе" : "") +
                  "</div>",
              )
              .join("");
        }
        return (
          '<article class="card power"><div class="row"><h3>' +
          name +
          '</h3><select aria-label="Черга ' +
          name +
          '" data-queue="' +
          i +
          '"><option value="">Черга</option>' +
          groups
            .map(
              (k) =>
                '<option value="' +
                k +
                '" ' +
                (g === k ? "selected" : "") +
                ">Черга " +
                k.slice(3) +
                "</option>",
            )
            .join("") +
          "</select></div><p>" +
          detail +
          "</p></article>"
        );
      })
      .join("") +
    '</div><div class="sub">Обласний графік' +
    (p ? " · " + esc(p.fact.update) : "") +
    ". Аварійні відключення можуть змінити час. " +
    link("https://t.me/s/kharkivenergy", "Харківобленерго") +
    "</div>"
  );
}
function render() {
  $("#today").textContent = new Date().toLocaleDateString("uk-UA", {
    timeZone: zone,
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  $("nav").innerHTML = labels
    .map(
      (s, i) =>
        '<button data-page="' +
        i +
        '" class="' +
        (page === i ? "active" : "") +
        '"><svg viewBox="0 0 24 24"><path d="' +
        icons[i] +
        '"/></svg>' +
        s +
        "</button>",
    )
    .join("");
  main.innerHTML =
    page === 0
      ? '<section id="air" class="card" aria-label="Повітряні тривоги"></section>' +
        currency() +
        header("Погода зараз", 2) +
        '<div class="grid twins">' +
        sky(0) +
        sky(1) +
        "</div>" +
        header("Пальне", 1) +
        fuel(true) +
        header("Світло сьогодні", 3) +
        power(0)
      : page === 1
        ? fuel(false)
        : page === 2
          ? forecast()
          : '<h2 class="section">Графік відключень</h2>' +
            week(true) +
            power(lightDay);
  if (page === 0) {
    drawAir(data);
    refreshAir();
  }
}
document.onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const d = b.dataset;
  if (b.id === "info") return $("dialog").showModal();
  if (b.id === "reload") {
    refreshAir();
    return refresh();
  }
  if (d.page != null) {
    if (+d.page === 1) {
      network = "";
      radius = 30;
      available = false;
    }
    page = +d.page;
    day = lightDay = 0;
  } else if (d.city != null) {
    if (page === 1) fuelCity = +d.city;
    else city = +d.city;
    network = "";
  } else if (d.weather != null) {
    if (page === 2) return;
    page = 2;
    city = +d.weather;
    day = 0;
  } else if (d.fuel != null) {
    page = 1;
    fuelCity = +d.fuel;
    network = d.network;
    radius = 30;
    available = false;
  } else if (d.day != null) day = +d.day;
  else if (d.light != null) lightDay = +d.light;
  else return;
  render();
  scrollTo(0, 0);
};
document.onchange = ({ target: t }) => {
  if (t.dataset.queue != null)
    localStorage["queue" + t.dataset.queue] = t.value;
  if (t.id === "radius") radius = +t.value;
  if (t.id === "network") network = t.value;
  if (t.id === "available") available = t.checked;
  render();
};
async function refresh() {
  if (busy) return;
  busy = true;
  $("#reload").className = "loading";
  const jobs = {
    power: powerURL,
    w0: weatherURL(cities[0]),
    w1: weatherURL(cities[1]),
  };
  await Promise.all(
    [
      ...Object.entries(jobs),
      [
        "market",
        location.hostname.endsWith("github.io")
          ? "https://raw.githubusercontent.com/sportsite7-ctrl/all/refs/heads/feed/state.json?t=" +
            Math.floor(Date.now() / 300000)
          : "./api/data",
      ],
    ].map(async ([k, url]) => {
      try {
        const r = await get(url);
        if (k === "market") {
          let m = r.data || r;
          if (
            location.hostname.endsWith("github.io") &&
            (!m.air?.at || Date.now() - m.air.at > 300000)
          ) {
            try {
              const latest = await fetch(
                "https://api.github.com/repos/sportsite7-ctrl/all/contents/state.json?ref=feed",
                {
                  headers: { Accept: "application/vnd.github.raw+json" },
                  signal: AbortSignal.timeout(5000),
                  cache: "no-store",
                },
              );
              if (latest.ok) {
                const fresh = (await latest.json()).data;
                if (fresh?.air?.at > (m.air?.at || 0)) m = fresh;
              }
            } catch {
              // Keep the timestamped snapshot when the second source is unavailable.
            }
          }
          if (!m.usd || !m.fuel) throw Error();
          for (const id of ["usd", "fuel", "notice", "air", "reports"])
            data[id] = m[id]?.value ? m[id] : { ...data[id], failed: true };
        } else {
          if (k === "power" ? !r.fact?.data : !r.daily?.time || !r.hourly?.time)
            throw Error();
          data[k] = { value: r, at: Date.now() };
        }
      } catch {
        for (const id of k === "market"
          ? ["fuel", "usd", "air", "reports"]
          : [k])
          data[id] = { ...data[id], failed: true };
      }
      if (!document.activeElement.matches("select")) render();
    }),
  );
  busy = false;
  $("#reload").className = "";
  localStorage.poruch = JSON.stringify(data);
}
render();
refresh();
setInterval(refreshAir, 15000);
window.addEventListener("offline", () => drawAir());
window.addEventListener("online", () => {
  refreshAir();
  refresh();
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    drawAir();
    refreshAir();
  }
});
setInterval(() => {
  if (!document.hidden) refresh();
}, 300000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refresh();
});
if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js");
