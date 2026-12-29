// Запасной мост для гонок: пересылает сообщения между телефоном и большим экраном, когда прямой связи нет.
// Если их соединения попали на разные копии сервера, сообщения идут через Redis. Ничего не сохраняется.
import http from "node:http";
import { WebSocketServer } from "ws";
import { redis, subscribe } from "./_store.mjs";

const rooms = new Map(), MAX_PHONES = 24;
const room = (code) => { if (!rooms.has(code)) rooms.set(code, { host: null, phones: new Map() }); return rooms.get(code); };
const open = (ws) => ws?.readyState === 1;

// Публикуем строго по порядку; от руля в очереди остаётся только последнее положение.
function publisher(channel) {
  const queue = []; let busy = false;
  return async (text, fast) => {
    if (fast) { const i = queue.findIndex((q) => q.fast === fast); if (i >= 0) queue.splice(i, 1); }
    queue.push({ text, fast });
    if (busy) return;
    busy = true;
    while (queue.length) await redis(...queue.splice(0, 20).map((q) => ["PUBLISH", channel, q.text])).catch(() => {});
    busy = false;
  };
}

async function meet(ws, req) {
  const q = new URL(req.url, "http://x").searchParams, code = q.get("code") || "", key = q.get("key"), id = q.get("id") || "";
  const no = (why) => { ws.send("no:" + why); ws.close(); };
  if (!/^\d{5}$/.test(code) || (!key && !/^[\w-]{16,40}$/.test(id))) return no("bad");
  const base = `race:${code}`, stop = new AbortController();
  let alive = true, count = 0;
  ws.on("pong", () => { alive = true; });
  const pulse = setInterval(() => { if (!alive) return ws.terminate(); alive = false; ws.ping(); count = 0; }, 20000);
  ws.on("close", () => { clearInterval(pulse); stop.abort(); });
  ws.on("error", () => ws.terminate());

  const [real] = await redis(["GET", `${base}:key`]);
  if (!real) return no("no-room");
  if (key && key !== real) return no("not-host");
  await subscribe(key ? `${base}:h` : `${base}:p:${id}`, (text) => { if (open(ws)) ws.send(text); }, stop.signal);
  if (!open(ws)) return stop.abort();

  const r = room(code), calm = () => ++count < 2000;
  if (key) {
    const out = new Map();
    r.host = ws;
    ws.on("message", (raw) => {
      const text = String(raw), i = text.indexOf(" "), who = text.slice(0, i), body = text.slice(i + 1), phone = r.phones.get(who);
      if (i < 1 || !calm()) return;
      if (open(phone)) return phone.send(body);
      if (!out.has(who)) { if (out.size > 200) out.clear(); out.set(who, publisher(`${base}:p:${who}`)); }
      out.get(who)(body);
    });
    ws.on("close", () => { if (r.host === ws) r.host = null; tidy(); });
  } else {
    if (r.phones.size >= MAX_PHONES && !r.phones.has(id)) return no("full");
    const publish = publisher(`${base}:h`), apart = q.has("apart"); // apart — проверка пути через Redis
    if (!apart) r.phones.set(id, ws);
    ws.on("message", (raw) => {
      const text = `${id} ${raw}`;
      if (!calm()) return;
      if (!apart && open(r.host)) r.host.send(text); else publish(text, raw[0] === 102 && id); // 102 — «f», руль
    });
    ws.on("close", () => { if (r.phones.get(id) === ws) r.phones.delete(id); tidy(); });
  }
  const tidy = () => { if (!r.host && !r.phones.size && rooms.get(code) === r) rooms.delete(code); };
  ws.send("hi");
}

const server = http.createServer((req, res) => { res.writeHead(426, { "Content-Type": "text/plain" }); res.end("WebSocket"); });
const wss = new WebSocketServer({ server, maxPayload: 150_000, verifyClient: ({ req }) => { try { return new URL(req.headers.origin).host === (req.headers["x-forwarded-host"] || req.headers.host); } catch { return false; } } });
wss.on("connection", (ws, req) => meet(ws, req).catch((e) => { console.error(e?.message); ws.close(1011); }));
export default server;
