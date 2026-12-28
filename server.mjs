import http from "node:http";
import fs from "node:fs";
import { refresh } from "./sources.mjs";
import { notify } from "./alerts.mjs";
const file = process.argv.includes("--feed") ? "feed/state.json" : "state.json";
let state = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : {},
  pending;
async function update() {
  state.data = await refresh(state.data);
  try {
    state.base = await notify(state.data, state.base);
  } catch {
    console.error("Telegram недоступний");
    process.exitCode = 1;
  }
  fs.writeFileSync(file, JSON.stringify(state));
}
function run() {
  return (pending ??= update().finally(() => (pending = null)));
}
if (file === "state.json") {
  const types = {
    html: "text/html",
    css: "text/css",
    mjs: "text/javascript",
    js: "text/javascript",
    webmanifest: "application/manifest+json",
    png: "image/png",
    svg: "image/svg+xml",
  };
  http
    .createServer(async (req, res) => {
      const path = req.url.split("?")[0];
      res.setHeader("Cache-Control", "no-cache");
      if (path === "/api/data") {
        await run();
        res.setHeader("Content-Type", "application/json");
        return res.end(JSON.stringify(state.data));
      }
      const name = path === "/" ? "index.html" : path.slice(1);
      if (!/^[\w-]+\.\w+$/.test(name) || !fs.existsSync("public/" + name)) {
        res.writeHead(404);
        return res.end();
      }
      res.setHeader(
        "Content-Type",
        types[name.split(".")[1]] || "application/octet-stream",
      );
      res.end(fs.readFileSync("public/" + name));
    })
    .listen(Number(process.env.PORT || 3030), "0.0.0.0");
  setInterval(run, 300000);
}
await run();
