import { date, get, threatName } from "./public/shared.mjs";

export function officialSnapshot(history) {
  if (
    history.schema !== 1 ||
    history.date !== date() ||
    !Number.isFinite(Date.parse(history.generatedAt))
  )
    throw Error("Дата карти");
  const region = history.states.find((s) => s.regionId === "22");
  const kharkiv = history.states.find((s) => s.regionId === "1293");
  const areas = [
    region.districts.find((s) => s.regionId === "125"),
    region.districts.find((s) => s.regionId === "122"),
    kharkiv,
  ];
  return {
    time: history.generatedAt,
    rows: areas.map((area, i) => {
      if (!Array.isArray(area?.intervals)) return null;
      const events =
        i === 2 ? area.intervals : [...area.intervals, ...region.intervals];
      if (events.some((e) => typeof e.ongoing !== "boolean")) return null;
      const current =
        events.find((e) => e.ongoing && e.level === "red") ||
        events.find((e) => e.ongoing);
      return current
        ? { active: true, level: current.level, since: current.startAt }
        : { active: false };
    }),
  };
}
export async function air() {
  return officialSnapshot(
    await get(
      "https://map.ukrainealarm.com/api/data/alertHistory?date=" + date(),
    ),
  );
}

const names = [
  /(?:^|[^а-яіїєґ])балакл[іие][яюїійеи](?![а-яіїєґ])/iu,
  /(?:^|[^а-яіїєґ])чугу(?:їв|єв|ев|ів|ив)[ауіе]?(?![а-яіїєґ])/iu,
  /(?:^|[^а-яіїєґ])харк[іо]в[ауіе]?(?![а-яіїєґ])/iu,
];
export function mentions(html, channel, now = Date.now()) {
  const posts = html
    .split('data-post="' + channel + "/")
    .slice(1)
    .reverse();
  if (!posts.length) throw Error("Канал недоступний");
  const result = [null, null, null];
  const cleared = new Set();
  for (const post of posts) {
    const id = Number(post.split('"')[0]);
    const time = Date.parse(post.match(/datetime="([^"]+)"/)?.[1]);
    if (
      !Number.isInteger(id) ||
      !Number.isFinite(time) ||
      now - time > 600000 ||
      time > now + 30000
    )
      continue;
    const body =
      post.match(
        /<div class="tgme_widget_message_text[^>]*>(.*?)<\/div>/s,
      )?.[1] || "";
    const text = body
      .replace(
        /<a\b[^>]*>[^<]*(?:TLK MAP|TlkInst|Канал со стримами)[^<]*<\/a>/gis,
        " ",
      )
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]*>/g, " ")
      .replace(/&nbsp;/g, " ")
      .trim();
    if (!text || /вчора|реклам|підсумки|за добу|за ніч/iu.test(text)) continue;
    for (const line of text.split(
      /[\n;]+|,\s*(?=(?:реактив|шах|бпла|бандерол|ракет|каб|дрон))/iu,
    )) {
      const kind = threatName(line);
      names.forEach((re, i) => {
        if (result[i] || cleared.has(i) || !re.test(line)) return;
        if (
          /відбій|отбой|зник|минул|скасован|відсутн|нема|збито|знищено|без загроз|не підтвер|угроз нет|опасность миновала|чисто/iu.test(
            line,
          )
        ) {
          cleared.add(i);
        } else if (kind) {
          const directed = /(?:^|\s)на\s*$/iu.test(
            line.slice(0, line.search(re)),
          );
          result[i] = { id, time, kind, directed };
        }
      });
    }
  }
  return result;
}
export async function reports() {
  const results = await Promise.allSettled(
    ["tlknewsua", "monitor1654"].map(async (channel) =>
      mentions(await get("https://t.me/s/" + channel, false), channel),
    ),
  );
  if (results.every((r) => r.status === "rejected"))
    throw Error("Канали недоступні");
  return results.map((r) => r.value || null);
}
