// Голос ведущего: заранее записанные фразы через Web Audio (точный старт, без задержек).
import { LINES } from "./lines.js";
import { PACKS, VERSION } from "./packs.js";

let ctx, current;
const buffers = new Map();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Вызывать прямо в обработчике нажатия, иначе iPhone не разрешит звук.
export function unlock() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx ??= new AC();
  if (ctx.state !== "running") ctx.resume().catch(() => {});
}
document.addEventListener("visibilitychange", () => { if (ctx && !document.hidden) ctx.resume().catch(() => {}); });

const files = new Map();
const download = async (url) => {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(r.status);
      return await r.arrayBuffer();
    } catch (e) {
      if (i === 2) throw e;
      await wait(1000 * (i + 1));
    }
  }
};
const once = (url) => {
  if (!files.has(url)) files.set(url, download(url).catch(() => { files.delete(url); return null; }));
  return files.get(url);
};
const fetchFile = async (id) => {
  const [pack, from, to] = PACKS[id] || [];
  const data = await once(pack ? `/audio/${pack}.pack?v=${VERSION}` : `/audio/${id}.mp3?v=${VERSION}`);
  return data && (pack ? data.slice(from, to) : data.slice(0));
};
export const prefetch = (ids) => ids.forEach(fetchFile);

// Возвращает число фраз, которые не загрузились.
export async function prepare(ids) {
  if (!ctx) return ids.length;
  let failed = 0;
  await Promise.all(ids.map(async (id) => {
    if (buffers.has(id)) return;
    const data = await fetchFile(id);
    try { buffers.set(id, await new Promise((ok, no) => ctx.decodeAudioData(data, ok, no))); } catch { failed++; }
  }));
  return failed;
}

export const context = () => ctx;
let speak = () => {};
export const onSpeak = (fn) => { speak = fn; };
export const duration = (id) => buffers.get(id)?.duration || 0;

export function stop() {
  const c = current;
  current = null;
  speak(false);
  if (c) { try { c.src.stop(); } catch { /* уже закончилась */ } c.done(); }
}

// onstart срабатывает, когда звук реально слышен (с учётом Bluetooth-колонки).
export async function play(id, onstart) {
  stop();
  const buffer = buffers.get(id);
  if (!ctx || ctx.state !== "running" || !buffer) {
    onstart?.();
    await wait(600 + (LINES[id]?.length || 0) * 55);
    return;
  }
  await new Promise((done) => {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    const me = (current = { src, done });
    speak(true);
    const late = Math.min(1, ctx.outputLatency || ctx.baseLatency || 0) * 1000;
    if (onstart) setTimeout(() => { if (current === me) onstart(); }, late);
    src.onended = () => setTimeout(() => { if (current === me) { current = null; speak(false); } done(); }, late);
    src.start();
  });
}
