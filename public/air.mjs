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

const destinations = ["Балаклію", "Чугуїв", "Харків"];

export function signal(record, event) {
  if (event || record?.active) {
    const levels = [event?.level, record?.active ? record.level : null];
    if (levels.includes("red")) return ["alarm", "Є · червоний рівень"];
    if (levels.includes("yellow")) return ["caution", "Є · дронова"];
    return ["alarm", "Є тривога"];
  }
  if (record?.active === false) return ["clear", "Тривоги немає"];
  return ["unknown", "Немає даних"];
}

function telegramCell(i) {
  const reports = market.reports;
  if (
    !navigator.onLine ||
    reports?.failed ||
    !recent(reports?.at, 600000) ||
    !Array.isArray(reports.value)
  )
    return "Дані недоступні";
  const links = [];
  for (const [index, [channel, name]] of channels.entries()) {
    const post = reports.value[index]?.[i];
    if (!Number.isInteger(post?.id) || !recent(post.time, 600000)) continue;
    const kind = threatName(post.kind || "") || "Тип не уточнено";
    const text =
      post.directed === true && kind !== "Тип не уточнено"
        ? kind + " на " + destinations[i]
        : kind;
    links.push(
      "<p><b>" +
        text +
        '</b><a rel="noopener" target="_blank" href="https://t.me/' +
        channel +
        "/" +
        post.id +
        '">' +
        name +
        " · " +
        clock(post.time) +
        " ↗</a></p>",
    );
  }
  if (!reports.value.every(Array.isArray))
    links.push("<small>Частина каналів недоступна</small>");
  return links.join("") || "Свіжих згадок немає";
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
  const [tone, label] = signal(record, event);
  const fromFeed =
    event &&
    !(record?.active && record.level === "red" && event.level !== "red");
  const source = fromFeed
    ? "NEPTUN · " + clock(alerts.at)
    : record
      ? "Карта · " + clock(stamp)
      : "Перевірте карту";
  return (
    '<tr class="air-city"><th colspan="2" scope="rowgroup"><div class="row"><strong>' +
    areas[i][0] +
    "</strong><small>" +
    areas[i][1] +
    "</small></div></th></tr>" +
    '<tr class="air-line"><td><span class="air-status ' +
    tone +
    '">' +
    label +
    "</span><small>" +
    source +
    "</small></td><td>" +
    telegramCell(i) +
    "</td></tr>"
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

  const reports = market.reports;
  const lastCheck =
    navigator.onLine && recent(reports?.at, 600000) && !reports?.failed
      ? " · перевірено о " + clock(reports.at)
      : "";
  const extra = recent(live.threats?.at, 45000)
    ? areas.flatMap(([city], i) =>
        observations(live.threats.data, i).map(
          (t) => "<p>" + city + " · " + t + "</p>",
        ),
      )
    : [];
  const html =
    '<div class="row"><h2>Повітряні тривоги</h2><a href="https://map.ukrainealarm.com/" target="_blank" rel="noopener">Карта ↗</a></div>' +
    '<table class="air-table"><thead><tr><th scope="col">Тривога</th><th scope="col">Загрози в Telegram</th></tr></thead>' +
    areas.map((_, i) => "<tbody>" + row(i) + "</tbody>").join("") +
    "</table>" +
    "<small>Telegram · неперевірені згадки за 10 хв" +
    lastCheck +
    "</small>" +
    "<small>Червоний рівень — ракети, комбінована або масована дронова загроза.</small>" +
    '<small>Орієнтуйтеся на сирени й офіційні сповіщення. <a href="https://neptun.in.ua/" target="_blank" rel="noopener">NEPTUN ↗</a></small>' +
    (extra.length
      ? "<details><summary>Повідомлення NEPTUN</summary>" +
        extra.join("") +
        "</details>"
      : "");
  if (container.innerHTML !== html) {
    const expanded = container.querySelector("details")?.open;
    container.innerHTML = html;
    if (expanded && container.querySelector("details"))
      container.querySelector("details").open = true;
  }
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
