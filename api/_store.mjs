// Общее хранилище комнат: Upstash Redis (в Vercel подключается через Storage).
import { randomBytes } from "node:crypto";

const url = () => process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = () => process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

export class Fail extends Error { constructor(status, code) { super(code); this.status = status; } }

export async function redis(...commands) {
  if (!url() || !token()) throw new Fail(503, "no-storage");
  const res = await fetch(`${url().replace(/\/$/, "")}/pipeline`, {
    method: "POST", headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" }, body: JSON.stringify(commands),
  });
  if (!res.ok) throw new Fail(502, "storage");
  return (await res.json()).map((r) => { if (r.error) throw new Fail(502, "storage"); return r.result; });
}
export const id = (n = 16) => randomBytes(n).toString("base64url");
export const pairs = (flat) => { const out = []; for (let i = 0; i < (flat?.length || 0); i += 2) out.push([flat[i], JSON.parse(flat[i + 1])]); return out; };

// Один адрес на игру: { op: "имя", ...данные } → ответ с часами сервера.
export const serve = (ops) => async function POST(request) {
  const reply = (body, status = 200) => Response.json({ ...body, now: Date.now() }, { status, headers: { "Cache-Control": "no-store" } });
  try {
    const body = await request.json().catch(() => ({}));
    if (!body || !Object.hasOwn(ops, body.op)) throw new Fail(400, "bad");
    return reply(await ops[body.op]({ ...body, code: String(body.code ?? "") }));
  } catch (e) {
    if (!(e instanceof Fail)) console.error(e);
    return reply({ error: e instanceof Fail ? e.message : "server" }, e.status || 500);
  }
};
