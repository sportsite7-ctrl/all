import { date } from "./public/shared.mjs";
export function compare(data, base = {}) {
  const lines = [],
    next = { ...base },
    seen = new Set();
  function check(key, title, value, limit) {
    if (seen.has(key)) return;
    seen.add(key);
    const n = Math.round(value * 100),
      last = base[key];
    if (last == null) next[key] = n;
    else if (Math.abs(n - last) >= limit) {
      lines.push(
        title +
          " " +
          (last / 100).toFixed(2) +
          " → " +
          (n / 100).toFixed(2) +
          " грн",
      );
      next[key] = n;
    }
  }
  const u = data.usd?.value;
  if (!data.usd?.failed && u?.day === date()) {
    check("buy", "Ощадбанк · USD купівля", u.buy, 50);
    check("sell", "Ощадбанк · USD продаж", u.sell, 50);
  }
  if (!data.fuel?.failed)
    for (const a of data.fuel?.value?.flat() || []) {
      const f = a.fuels[0];
      if (f?.price && a.time && date(a.time) === date()) {
        const network = f.scope === "chain";
        check(
          "fuel-" + (network ? a.chain : a.id),
          a.name + " · А-95 · " + (network ? "мережа" : a.address),
          f.price,
          201,
        );
      }
    }
  return { next, lines };
}
export async function notify(data, base) {
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chat_id } = process.env;
  if (!token || !chat_id) return base;
  const { next, lines } = compare(data, base);
  if (lines.length) {
    const r = await fetch(
      "https://api.telegram.org/bot" + token + "/sendMessage",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id, text: lines.join("\n") }),
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!(await r.json()).ok) throw Error("Telegram");
  }
  return next;
}
