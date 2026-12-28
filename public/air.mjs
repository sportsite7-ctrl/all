import { clock, get, threatName } from "./shared.mjs";

const areas = [
  ["Балаклія", "Ізюмський район"],
  ["Чугуїв", "Чугуївський район"],
  ["Харків", "Харківська громада"],
];
const channels = [
  ["tlknewsua", "TLK News"],
  ["monitor1654", "Монітор 1654"],
];
const types = {
  uav: "БпЛА",
  fpv: "Дрон",
  missile: "Ракетна загроза",
  kab: "Авіабомба",
  ballistic: "Балістична загроза",
};
const region = "Харківська область";
const live = {};
let lastRequest = 0;
let running = false;
let market = {};
const recent = (ts, ms) =>
  Number.isFinite(ts) && Date.now() - ts < ms && ts <= Date.now() + 300000;

export function districtStatus(snapshot, i) {
  const broad = snapshot.oblasts.find(
    (a) => a.name === region || a.key === "харківська",
  );
  const area = snapshot.raions.find(
    (a) =>
      a.oblast === region &&
      (a.name === areas[i][1] ||
        (i === 2 &&
          [
            "Харків",
            "м. Харків",
            "м. Харків та Харківська територіальна громада",
          ].includes(a.name))),
  );
  return area || broad;
}
export function observations(snapshot, i) {
  const [city, district] = areas[i];
  const found = new Map();
  for (const item of snapshot.threats) {
    const age = Date.parse(snapshot.serverTime) - Date.parse(item.updatedAt);
    if (
      item.region !== region ||
      item.status !== "active" ||
      !(age >= -30000 && age < 300000)
    )
      continue;
    const local = item.locality === city || item.locality === "м. " + city;
    if (!local && (i === 2 || item.district !== district)) continue;
    const detail = threatName(item.title || "");
    const kind =
      detail && detail !== "Тип не уточнено" && detail !== "БпЛА"
        ? detail
        : Object.hasOwn(types, item.type)
          ? types[item.type]
          : detail || "Тип не уточнено";
    const label =
      (item.advisory ? "Спостереження · " : "") +
      kind +
      (local ? " · місто" : " · район");
    const when = Date.parse(item.updatedAt);
    if (!found.has(label) || when > found.get(label)) found.set(label, when);
  }
  return [...found].map(([label, when]) => label + " · " + clock(when));
}
function row(i) {
  const official = market.air;
  const stamp = Date.parse(official?.value?.time);
  const record =
    navigator.onLine && recent(stamp, 600000) && !official?.failed
      ? official.value.rows[i]
      : null;
  const alerts = recent(live.alerts?.at, 45000) ? live.alerts : null;
  const event = alerts && districtStatus(alerts.data, i);
  const current =
    record?.active && record.level === "red" && event?.level === "yellow"
      ? record
      : event || (record?.active ? record : null);
  const level = current?.level;
  const tone = !current ? "" : level === "yellow" ? "caution" : "alarm";
  const districtFeed = !record && alerts && i !== 2;
  const label = current
    ? level === "yellow"
      ? "Оголошена · жовтий рівень"
      : level === "red"
        ? "Оголошена · червоний рівень"
        : "Оголошена"
    : record || districtFeed
      ? "Не оголошена"
      : "Статус невідомий";
  const fromFeed = (current === event && !!event) || districtFeed;
  const checked = fromFeed ? alerts.at : record ? stamp : null;
  const liveThreats = recent(live.threats?.at, 45000);
  const threats = liveThreats ? observations(live.threats.data, i) : [];
  const links = [];
  if (navigator.onLine && !market.reports?.failed)
    channels.forEach(([channel, name], index) => {
      const post = market.reports?.value?.[index]?.[i];
      if (Number.isInteger(post?.id) && recent(post.time, 600000))
        links.push(
          "<p><b>" +
            (threatName(post.kind || "") || "Тип не уточнено") +
            '</b><small>Неперевірено · <a rel="noopener" target="_blank" href="https://t.me/' +
            channel +
            "/" +
            post.id +
            '">' +
            name +
            " · " +
            clock(post.time) +
            " ↗</a></small></p>",
        );
    });
  return (
    '<section class="air-line"><div class="row"><strong>' +
    areas[i][0] +
    "</strong><small>" +
    areas[i][1] +
    '</small></div><div class="air-detail"><span>Тривога</span><div class="air-status ' +
    tone +
    '">' +
    label +
    "<small>" +
    (checked
      ? (fromFeed ? "NEPTUN" : "Карта") + " · " + clock(checked)
      : "Перевірте карту") +
    "</small></div></div>" +
    '<div class="air-detail"><span>Загрози</span><div>' +
    threats
      .map((t) => "<p><b>" + t + "</b><small>NEPTUN</small></p>")
      .join("") +
    links.join("") +
    (!threats.length && !links.length
      ? liveThreats
        ? "Свіжих повідомлень немає"
        : "Дані недоступні"
      : "") +
    "</div></div></section>"
  );
}
export function drawAir(data = market) {
  market = data;
  if (!navigator.onLine) {
    delete live.alerts;
    delete live.threats;
  }
  const container = document.querySelector("#air");
  if (!container) return;
  const online = recent(live.threats?.at, 45000);
  const footer = online
    ? "Перевірено о " + clock(live.threats.at)
    : "Немає зв’язку з джерелом";
  const html =
    '<div class="row"><h2>Тривоги й загрози</h2><a href="https://map.ukrainealarm.com/" target="_blank" rel="noopener">Карта ↗</a></div>' +
    areas.map((_, i) => row(i)).join("") +
    "<small>" +
    footer +
    ' · <a href="https://neptun.in.ua/" target="_blank" rel="noopener">NEPTUN ↗</a></small>' +
    "<small>Можливі затримки. Орієнтуйтеся на сирени й офіційні сповіщення.</small>";
  if (container.innerHTML !== html) container.innerHTML = html;
}
export async function refreshAir() {
  if (
    running ||
    document.hidden ||
    !document.querySelector("#air") ||
    Date.now() - lastRequest < 5000
  )
    return;
  running = true;
  lastRequest = Date.now();
  try {
    await Promise.all(
      ["alerts", "threats"].map(async (key) => {
        try {
          const data = await get("https://neptun.in.ua/api/v1/" + key);
          if (key === "alerts") {
            if (!Array.isArray(data.raions) || !Array.isArray(data.oblasts))
              throw Error();
          } else if (
            !Array.isArray(data.threats) ||
            !recent(Date.parse(data.serverTime), 60000)
          )
            throw Error();
          live[key] = { data, at: Date.now() };
        } catch {
          delete live[key];
        }
      }),
    );
  } finally {
    running = false;
    drawAir();
  }
}
