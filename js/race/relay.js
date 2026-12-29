// Запасной путь: если телефон и экран не видят друг друга напрямую (разный Wi-Fi, мобильный интернет, VPN),
// всё идёт через постоянное соединение с сервером /api/relay.
const RENEW = 230e3; // сервер рвёт соединения примерно через 5 минут, поэтому меняем их заранее и незаметно

function line(query, ontext, ondown) {
  let ws = null, off = false, fails = 0, renew, again;
  const queue = [];
  const stop = () => { off = true; clearTimeout(renew); clearTimeout(again); ws?.close(); };
  const retry = () => { clearTimeout(again); if (off) return; if (++fails > 6 && !ws) { stop(); ondown("offline"); } else again = setTimeout(open, Math.min(4000, 300 * 2 ** (fails - 1))); };
  function open() {
    if (off) return;
    const s = new WebSocket(`${location.protocol === "http:" ? "ws" : "wss"}://${location.host}/api/relay?${new URLSearchParams(query)}`);
    const slow = setTimeout(() => s.close(), 9000);
    s.onmessage = ({ data }) => {
      if (data === "hi") {
        clearTimeout(slow);
        if (off) return s.close();
        const old = ws; ws = s; fails = 0;
        if (old) old.retired = true, setTimeout(() => old.close(), 1500); // старое ещё чуть-чуть слушаем, чтобы ничего не пропало
        queue.splice(0).forEach((t) => s.send(t));
        clearTimeout(renew); renew = setTimeout(open, RENEW);
      } else if (data.startsWith("no:")) { if (!off) { stop(); ondown(data.slice(3)); } } else if (!off) ontext(data);
    };
    s.onclose = () => {
      clearTimeout(slow);
      if (s.retired) return;
      if (s === ws) { ws = null; clearTimeout(renew); }
      retry();
    };
  }
  open();
  return {
    stop,
    send(text, keep = true) { if (ws?.readyState === 1) { if (keep || ws.bufferedAmount < 2000) ws.send(text); } else if (keep && queue.length < 60) queue.push(text); },
  };
}

// Одинаковый для обоих путей «собеседник»: send, sendFast, close, onmessage, onfast, onclose.
function make(post, limit, bye) {
  let listener = null, early = [], lastKey = "", lastAt = 0;
  const peer = {
    relay: true, onfast: null, onclose: null, closed: false, heard: performance.now(),
    send(msg) { post(JSON.stringify(msg)); },
    // Шлём руль, только когда он изменился, и не чаще 16 раз в секунду.
    sendFast(b) {
      const now = performance.now(), key = b.join(), press = key.split(",").slice(1).join() !== lastKey.split(",").slice(1).join();
      if (key === lastKey ? now - lastAt < 1000 : !press && now - lastAt < 60) return;
      lastKey = key; lastAt = now; post("f" + key, press);
    },
    close(tell = true) { if (peer.closed) return; peer.closed = true; clearInterval(watch); if (tell) post("-"); bye(); peer.onclose?.(); },
    take(text) {
      peer.heard = performance.now();
      if (text === "~") return;
      if (text === "-") return peer.close(false);
      if (text[0] === "f") return peer.onfast?.(new Int8Array(text.slice(1).split(",").map(Number)));
      let m; try { m = JSON.parse(text); } catch { return; }
      listener ? listener(m) : early.push(m);
    },
  };
  Object.defineProperty(peer, "onmessage", { set(fn) { listener = fn; early.splice(0).forEach(fn); } });
  const watch = setInterval(() => { if (performance.now() - peer.heard > limit) peer.close(); }, 1000);
  return peer;
}

/* Телефон: ждём, пока экран откликнется. */
export function joinRelay(code, id, ms = 20000) {
  return new Promise((ok, no) => {
    let peer = null;
    const fail = (why) => { clearTimeout(t); if (peer) return peer.close(false); l.stop(); no(Object.assign(new Error(), { code: why })); };
    const l = line({ code, id }, (text) => {
      if (!peer) { clearTimeout(t); peer = make((s, keep) => l.send(s, keep), 11000, () => setTimeout(l.stop, 200)); ok(peer); }
      peer.take(text);
    }, fail);
    const t = setTimeout(() => fail("no-host"), ms);
  });
}

/* Большой экран: одна линия на всех, перед каждым сообщением стоит номер телефона. */
export function hostRelay({ code, key, onpeer }) {
  const peers = new Map();
  let l = null, beat = 0;
  const end = () => { clearInterval(beat); l?.stop(); l = null; for (const p of [...peers.values()]) p.close(false); };
  function add(id) {
    if (peers.has(id)) return;
    if (!l) {
      l = line({ code, key }, (text) => { const i = text.indexOf(" "); peers.get(text.slice(0, i))?.take(text.slice(i + 1)); }, end);
      beat = setInterval(() => peers.forEach((_, k) => l.send(`${k} ~`, false)), 3000);
    }
    const mine = l, peer = make((s, keep) => mine.send(`${id} ${s}`, keep), 5500, () => { peers.delete(id); if (!peers.size) setTimeout(() => { if (!peers.size) end(); }, 1000); });
    peer.heard += 12000; // первое слово может идти дольше
    peers.set(id, peer); mine.send(`${id} ~`); onpeer(peer);
  }
  return { add, end };
}
