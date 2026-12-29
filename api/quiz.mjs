// Комнаты викторины. Ведущий хранит ход игры у себя и публикует его сюда, игроки читают и отвечают.
// Хранилище: Upstash Redis (в Vercel подключается через Storage).
import { randomBytes, randomInt } from "node:crypto";

const TTL = 4 * 3600, MAX_PLAYERS = 40, GRACE = 800;
const url = () => process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = () => process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

class Fail extends Error { constructor(status, code) { super(code); this.status = status; } }

async function redis(...commands) {
  if (!url() || !token()) throw new Fail(503, "no-storage");
  const res = await fetch(`${url().replace(/\/$/, "")}/pipeline`, {
    method: "POST", headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" }, body: JSON.stringify(commands),
  });
  if (!res.ok) throw new Fail(502, "storage");
  return (await res.json()).map((r) => { if (r.error) throw new Fail(502, "storage"); return r.result; });
}
const id = (n = 16) => randomBytes(n).toString("base64url");
const pairs = (flat) => { const out = []; for (let i = 0; i < (flat?.length || 0); i += 2) out.push([flat[i], JSON.parse(flat[i + 1])]); return out; };
const room = (code) => { if (!/^\d{5}$/.test(code)) throw new Fail(404, "no-room"); return `quiz:${code}`; };

async function asHost({ code, key }, ...commands) {
  const r = room(code);
  const [real, ...rest] = await redis(["GET", `${r}:key`], ...commands.map((c) => c(r)));
  if (!real) throw new Fail(404, "no-room");
  if (real !== key) throw new Fail(403, "not-host");
  return rest;
}

const ops = {
  async create() {
    const key = id();
    for (let i = 0; i < 8; i++) {
      const code = String(randomInt(10000, 100000)), r = `quiz:${code}`;
      const [ok] = await redis(["SET", `${r}:key`, key, "NX", "EX", TTL]);
      if (!ok) continue;
      await redis(["SET", r, JSON.stringify({ phase: "lobby" }), "EX", TTL]);
      return { code, key };
    }
    throw new Fail(503, "busy");
  },

  async join({ code, name }) {
    const r = room(code);
    name = String(name ?? "").trim().replace(/\s+/g, " ").slice(0, 16);
    if (!name) throw new Fail(400, "no-name");
    const [state, flat] = await redis(["GET", r], ["HGETALL", `${r}:p`]);
    if (!state) throw new Fail(404, "no-room");
    const players = pairs(flat);
    if (players.length >= MAX_PLAYERS) throw new Fail(409, "full");
    if (players.some(([, p]) => p.name.toLowerCase() === name.toLowerCase())) throw new Fail(409, "name-taken");
    const secret = id(), me = { id: id(6), name };
    await redis(["HSET", `${r}:p`, secret, JSON.stringify(me)], ["EXPIRE", `${r}:p`, TTL]);
    return { ...me, secret };
  },

  async state({ code }) {
    const [state] = await redis(["GET", room(code)]);
    if (!state) throw new Fail(404, "no-room");
    return { state: JSON.parse(state) };
  },

  async answer({ code, secret, n, choice }) {
    const at = Date.now(), r = room(code);
    if (!Number.isInteger(choice) || choice < 0 || choice > 3 || typeof secret !== "string") throw new Fail(400, "bad");
    const [raw, player] = await redis(["GET", r], ["HGET", `${r}:p`, secret]);
    if (!raw) throw new Fail(404, "no-room");
    if (!player) throw new Fail(403, "not-player");
    const s = JSON.parse(raw);
    if (s.phase !== "question" || s.n !== n || at < s.startAt - 300 || at > s.endAt + GRACE) throw new Fail(409, "late");
    const a = { id: JSON.parse(player).id, choice, ms: Math.min(Math.max(0, at - s.startAt), s.endAt - s.startAt) };
    // HSETNX: засчитывается только первый ответ.
    const [first] = await redis(["HSETNX", `${r}:a:${n}`, secret, JSON.stringify(a)], ["EXPIRE", `${r}:a:${n}`, TTL]);
    return { saved: !!first };
  },

  async publish({ code, key, state }) {
    const text = JSON.stringify(state);
    if (!state || typeof state !== "object" || text.length > 20000) throw new Fail(400, "bad");
    await asHost({ code, key });
    const r = room(code);
    await redis(["SET", r, text, "EX", TTL], ["EXPIRE", `${r}:key`, TTL], ["EXPIRE", `${r}:p`, TTL]);
    return {};
  },

  async watch({ code, key, n }) {
    const [players, answers] = await asHost({ code, key }, (r) => ["HGETALL", `${r}:p`], (r) => ["HGETALL", `${r}:a:${Number(n) || 0}`]);
    return { players: pairs(players).map(([, p]) => p), answers: pairs(answers).map(([, a]) => a) };
  },

  async kick({ code, key, id: who }) {
    const [players] = await asHost({ code, key }, (r) => ["HGETALL", `${r}:p`]);
    const found = pairs(players).find(([, p]) => p.id === who);
    if (found) await redis(["HDEL", `${room(code)}:p`, found[0]]);
    return {};
  },
};

export async function POST(request) {
  const reply = (body, status = 200) => Response.json({ ...body, now: Date.now() }, { status, headers: { "Cache-Control": "no-store" } });
  try {
    const body = await request.json().catch(() => ({}));
    if (!body || !Object.hasOwn(ops, body.op)) throw new Fail(400, "bad");
    return reply(await ops[body.op]({ ...body, code: String(body.code ?? "") }));
  } catch (e) {
    if (!(e instanceof Fail)) console.error(e);
    return reply({ error: e instanceof Fail ? e.message : "server" }, e.status || 500);
  }
}
