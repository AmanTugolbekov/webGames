// Знакомство телефонов с большим экраном гонок. Здесь проходит только обмен адресами WebRTC:
// управление, имена и фото идут напрямую с телефона на экран. Если напрямую не вышло, телефон
// присылает вместо адреса слово relay, и дальше всё идёт через api/relay.mjs.
import { randomInt } from "node:crypto";
import { Fail, redis, id, pairs, serve } from "./_store.mjs";

const TTL = 4 * 3600, MAX_WAITING = 24, MAX_SDP = 12000;
const room = (code) => { if (!/^\d{5}$/.test(code)) throw new Fail(404, "no-room"); return `race:${code}`; };
const sdpOk = (s) => s === "relay" || (typeof s === "string" && s.startsWith("v=0") && s.length <= MAX_SDP);

async function asHost({ code, key }, ...commands) {
  const r = room(code);
  const [real, ...rest] = await redis(["GET", `${r}:key`], ...commands.map((c) => c(r)));
  if (!real) throw new Fail(404, "no-room");
  if (real !== key) throw new Fail(403, "not-host");
  return rest;
}

export const POST = serve({
  async create() {
    const key = id();
    for (let i = 0; i < 8; i++) {
      const code = String(randomInt(10000, 100000));
      const [ok] = await redis(["SET", `race:${code}:key`, key, "NX", "EX", TTL]);
      if (ok) return { code, key };
    }
    throw new Fail(503, "busy");
  },

  // Телефон оставляет предложение связи и ждёт ответ.
  async offer({ code, sdp }) {
    const r = room(code);
    if (!sdpOk(sdp)) throw new Fail(400, "bad");
    const [open, waiting] = await redis(["GET", `${r}:key`], ["HLEN", `${r}:o`]);
    if (!open) throw new Fail(404, "no-room");
    if (waiting >= MAX_WAITING) throw new Fail(409, "full");
    const who = id();
    await redis(["HSET", `${r}:o`, who, JSON.stringify(sdp)], ["EXPIRE", `${r}:o`, 60]);
    return { id: who };
  },
  async reply({ code, id: who }) {
    if (typeof who !== "string") throw new Fail(400, "bad");
    const [sdp] = await redis(["HGET", `${room(code)}:a`, who]);
    return { sdp: sdp ? JSON.parse(sdp) : null };
  },

  async watch({ code, key }) {
    const [offers] = await asHost({ code, key }, (r) => ["HGETALL", `${r}:o`]);
    return { offers: pairs(offers).map(([who, sdp]) => ({ id: who, sdp })) };
  },
  async answer({ code, key, id: who, sdp }) {
    if (typeof who !== "string" || !sdpOk(sdp)) throw new Fail(400, "bad");
    await asHost({ code, key });
    const r = room(code);
    await redis(["HSET", `${r}:a`, who, JSON.stringify(sdp)], ["EXPIRE", `${r}:a`, 120], ["HDEL", `${r}:o`, who], ["EXPIRE", `${r}:key`, TTL]);
    return {};
  },
});
