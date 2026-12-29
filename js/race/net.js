// Связь телефона с большим экраном: сначала пробуем напрямую (WebRTC), не вышло — через сервер (relay.js).
import { joinRelay, hostRelay } from "./relay.js";
const ICE = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }];
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function call(op, data = {}, tries = 1) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch("/api/gonki", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op, ...data }), signal: AbortSignal.timeout?.(8000) });
      const body = await res.json().catch(() => { throw Object.assign(new Error(), { code: res.status === 404 ? "no-storage" : "offline" }); });
      if (body.error) throw Object.assign(new Error(body.error), { code: body.error, final: res.status < 500 });
      return body;
    } catch (e) {
      if (e.final || e.code === "no-storage" || i >= tries) throw e;
      await sleep(400 * i);
    }
  }
}

// Ждём, пока браузер соберёт все свои адреса, и отправляем их одним письмом.
const gathered = (pc) => new Promise((done) => {
  if (pc.iceGatheringState === "complete") return done();
  const t = setTimeout(done, 2500);
  pc.addEventListener("icegatheringstatechange", () => { if (pc.iceGatheringState === "complete") { clearTimeout(t); done(); } });
});

// Первые сообщения могут прийти раньше, чем их начнут слушать: копим, а не теряем.
const tap = (ch) => { ch.early = []; ch.onmessage = (e) => ch.early.push(e); return ch; };

function wire(pc, slow, fast) {
  const peer = {
    onfast: null, onclose: null, closed: false, heard: performance.now(),
    send(msg) { if (slow.readyState === "open") try { slow.send(JSON.stringify(msg)); } catch { /* канал закрывается */ } },
    sendFast(bytes) { if (fast.readyState === "open" && fast.bufferedAmount < 2000) try { fast.send(bytes); } catch { /* канал закрывается */ } },
    close() { if (peer.closed) return; peer.closed = true; pc.close(); peer.onclose?.(); },
  };
  fast.binaryType = "arraybuffer";
  let listener = null;
  const got = (e) => { peer.heard = performance.now(); let m; try { m = JSON.parse(e.data); } catch { return; } listener(m); };
  Object.defineProperty(peer, "onmessage", { set(fn) { listener = fn; slow.onmessage = got; slow.early.splice(0).forEach(got); } });
  fast.onmessage = (e) => { peer.heard = performance.now(); peer.onfast?.(new Int8Array(e.data)); };
  slow.onclose = () => peer.close();
  pc.addEventListener("connectionstatechange", () => { if (pc.connectionState === "failed") peer.close(); });
  return peer;
}
const opened = (ch, ms) => new Promise((ok, no) => {
  if (ch.readyState === "open") return ok();
  const t = setTimeout(() => no(Object.assign(new Error(), { code: "no-direct" })), ms);
  ch.addEventListener("open", () => { clearTimeout(t); ok(); });
});

/* ---------- Телефон ---------- */
async function direct(code, drop) {
  const pc = new RTCPeerConnection({ iceServers: ICE });
  drop.push(() => pc.close());
  const slow = tap(pc.createDataChannel("slow")), fast = pc.createDataChannel("fast", { ordered: false, maxRetransmits: 0 });
  await pc.setLocalDescription(await pc.createOffer());
  await gathered(pc);
  const { id } = await call("offer", { code, sdp: pc.localDescription.sdp }, 3);
  let sdp = null;
  for (let i = 0; i < 25 && !sdp; i++) { await sleep(700); sdp = (await call("reply", { code, id }, 3)).sdp; }
  if (!sdp) throw Object.assign(new Error(), { code: "no-host" });
  await pc.setRemoteDescription({ type: "answer", sdp });
  await opened(slow, 4500); // в одной сети хватает доли секунды
  return wire(pc, slow, fast);
}
let far = 0; // до какого времени сразу идём через сервер, без попытки напрямую
export async function connect(code) {
  const drop = [];
  if (Date.now() > far) {
    try { return await direct(code, drop); } catch (e) { drop.forEach((f) => f()); if (["no-room", "no-storage", "full", "no-host"].includes(e.code)) throw e; }
  }
  const { id } = await call("offer", { code, sdp: "relay" }, 3);
  const peer = await joinRelay(code, id);
  far = Date.now() + 20 * 60e3;
  return peer;
}

/* ---------- Большой экран ---------- */
export function listen({ code, key, onpeer, ontrouble, busy }) {
  let on = true;
  const seen = new Set(), bridge = hostRelay({ code, key, onpeer });
  async function accept({ id, sdp }) {
    if (sdp === "relay") { bridge.add(id); return call("answer", { code, key, id, sdp }, 3).catch(() => {}); }
    const pc = new RTCPeerConnection({ iceServers: ICE });
    try {
      const got = {};
      const both = new Promise((ok) => pc.addEventListener("datachannel", ({ channel }) => { got[channel.label] = tap(channel); if (got.slow && got.fast) ok(); }));
      await pc.setRemoteDescription({ type: "offer", sdp });
      await pc.setLocalDescription(await pc.createAnswer());
      await gathered(pc);
      await call("answer", { code, key, id, sdp: pc.localDescription.sdp }, 3);
      await Promise.race([both, sleep(20000).then(() => { throw new Error("timeout"); })]);
      const peer = wire(pc, got.slow, got.fast);
      await opened(got.slow, 5000);
      onpeer(peer);
    } catch { pc.close(); }
  }
  (async () => {
    while (on) {
      try {
        const { offers } = await call("watch", { code, key });
        if (!on) return;
        ontrouble?.(null);
        for (const o of offers) if (!seen.has(o.id)) { seen.add(o.id); accept(o); }
      } catch (e) { if (on) ontrouble?.(e.code || "offline"); }
      await sleep(busy?.() ? 4000 : 1200);
    }
  })();
  return () => { on = false; bridge.end(); };
}
