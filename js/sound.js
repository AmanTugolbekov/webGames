// Музыка и звуки викторины. Всё синтезируется на лету, файлов нет.
// Мелодии в общественном достоянии: Jingle Bells, We Wish You a Merry Christmas, Deck the Halls.
import { context, onSpeak } from "./voice.js";
import { load, save } from "./common.js";

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const freq = (n) => {
  const m = /^([A-G])(#?)(\d)$/.exec(n);
  return 440 * 2 ** ((NOTE[m[1]] + (m[2] ? 1 : 0) + (Number(m[3]) + 1) * 12 - 69) / 12);
};
// Мелодия: «нота:доли». Гармония: аккорд на каждые beats долей.
const SONGS = [
  { bpm: 176, beats: 4, pickup: 0,
    tune: "E5:1 E5:1 E5:2 E5:1 E5:1 E5:2 E5:1 G5:1 C5:1.5 D5:.5 E5:4 F5:1 F5:1 F5:1.5 F5:.5 F5:1 E5:1 E5:1 E5:.5 E5:.5 E5:1 D5:1 D5:1 E5:1 D5:2 G5:2 E5:1 E5:1 E5:2 E5:1 E5:1 E5:2 E5:1 G5:1 C5:1.5 D5:.5 E5:4 F5:1 F5:1 F5:1.5 F5:.5 F5:1 E5:1 E5:1 E5:.5 E5:.5 G5:1 G5:1 F5:1 D5:1 C5:4",
    chords: "C C C C F C D G C C C C F C G C" },
  { bpm: 168, beats: 3, pickup: 1,
    tune: "G4:1 C5:1 C5:.5 D5:.5 C5:.5 B4:.5 A4:1 A4:1 A4:1 D5:1 D5:.5 E5:.5 D5:.5 C5:.5 B4:1 G4:1 G4:1 E5:1 E5:.5 F5:.5 E5:.5 D5:.5 C5:1 A4:1 G4:.5 G4:.5 A4:1 D5:1 B4:1 C5:2",
    chords: "C F D G E Am G C", repeat: 2 },
  { bpm: 168, beats: 4, pickup: 0,
    tune: "G5:1.5 F5:.5 E5:1 D5:1 C5:1 D5:1 E5:1 C5:1 D5:.5 E5:.5 F5:.5 D5:.5 E5:1.5 D5:.5 C5:1 B4:1 C5:2 G5:1.5 F5:.5 E5:1 D5:1 C5:1 D5:1 E5:1 C5:1 D5:.5 E5:.5 F5:.5 D5:.5 E5:1.5 D5:.5 C5:1 B4:1 C5:2 D5:1.5 E5:.5 F5:1 D5:1 E5:1.5 F5:.5 G5:1 D5:1 E5:.5 F#5:.5 G5:1 A5:.5 B5:.5 C6:1 B5:1 A5:1 G5:2 G5:1.5 F5:.5 E5:1 D5:1 C5:1 D5:1 E5:1 C5:1 A5:.5 A5:.5 A5:.5 A5:.5 G5:1.5 F5:.5 E5:1 D5:1 C5:2",
    chords: "C C G C C C G C G C C G C C F C" },
];
const CHORD = { C: ["C3", "E4", "G4"], F: ["F3", "A3", "C4"], G: ["G3", "B3", "D4"], D: ["D3", "F#4", "A3"], E: ["E3", "G#3", "B3"], Am: ["A3", "C4", "E4"] };

let bus, music, on = load("quizMusic", true), level = 0, speaking = false, timer = 0, playing = false;
function graph() {
  const ctx = context();
  if (!ctx) return null;
  if (!bus) {
    bus = ctx.createGain(); bus.gain.value = 0.5; bus.connect(ctx.destination);
    music = ctx.createGain(); music.gain.value = 0; music.connect(ctx.destination);
  }
  return ctx;
}
function bell(ctx, to, f, at, len, vol) {
  // Колокольчик: основной тон и два обертона с быстрым затуханием.
  for (const [k, v, d] of [[1, 1, 1], [2.76, 0.28, 0.45], [5.4, 0.1, 0.2]]) {
    const o = ctx.createOscillator(), g = ctx.createGain(), end = at + Math.max(0.12, len * d);
    o.frequency.value = f * k;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol * v, at + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0008, end);
    o.connect(g).connect(to); o.start(at); o.stop(end + 0.02);
  }
}
function tone(ctx, f, at, len, vol, type = "triangle", to = bus, slide) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, at);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, at + len);
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(vol, at + 0.012);
  g.gain.setValueAtTime(vol, at + len * 0.6);
  g.gain.exponentialRampToValueAtTime(0.0008, at + len);
  o.connect(g).connect(to); o.start(at); o.stop(at + len + 0.02);
}
let hiss;
function noise(ctx, at, len, vol, band, to = bus) {
  if (!hiss) {
    hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = hiss.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = hiss; f.type = "bandpass"; f.frequency.value = band; f.Q.value = 1.2;
  g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.0008, at + len);
  s.connect(f).connect(g).connect(to); s.start(at, Math.random() * 0.5, len + 0.02);
}

/* ---------- Музыка ---------- */
let queue = [], cursor = 0, songAt = 0, song = 0;
function compose(s) {
  const beat = 60 / s.bpm, out = [], times = s.repeat || 1;
  const tune = s.tune.split(" ").map((x) => x.split(":")), chords = s.chords.split(" ");
  const len = (chords.length * s.beats) * beat;
  for (let r = 0; r < times; r++) {
    let t = r * len;
    for (const [n, d] of tune) { out.push([t, "bell", freq(n), Math.max(0.5, d * beat * 1.8)]); t += d * beat; }
    chords.forEach((c, i) => {
      const [root, a, b] = CHORD[c], base = r * len + (s.pickup + i * s.beats) * beat;
      out.push([base, "bass", freq(root), beat * 1.6]);
      for (let k = 1; k < s.beats; k++) out.push([base + k * beat, "soft", freq(k % 2 ? a : b), beat]);
      for (let k = 0; k < s.beats; k++) out.push([base + k * beat, "jingle"]);
    });
  }
  out.sort((x, y) => x[0] - y[0]);
  return { out, len: times * len + s.pickup * beat + 1.2 };
}
let current;
function pump() {
  const ctx = graph();
  if (!ctx || ctx.state !== "running") return;
  // Вкладка спала: продолжаем с текущего момента, а не догоняем пропущенное.
  if (ctx.currentTime - songAt > current.len + 1) { songAt = ctx.currentTime + 0.1; cursor = 0; }
  while (cursor < current.out.length && songAt + current.out[cursor][0] < ctx.currentTime + 0.4) {
    const [t, kind, f, len] = current.out[cursor++], at = songAt + t;
    if (at < ctx.currentTime - 0.05) continue;
    if (kind === "bell") bell(ctx, music, f, at, len, 0.2);
    else if (kind === "bass") tone(ctx, f / 2, at, len, 0.2, "triangle", music);
    else if (kind === "soft") tone(ctx, f, at, len * 0.7, 0.05, "triangle", music);
    else noise(ctx, at, 0.07, 0.05, 7500, music);
  }
  if (cursor >= current.out.length && ctx.currentTime > songAt + current.len - 0.3) {
    songAt += current.len; song = (song + 1) % SONGS.length; current = compose(SONGS[song]); cursor = 0;
  }
}
const apply = () => {
  const ctx = graph();
  if (ctx) music.gain.setTargetAtTime(on ? level * (speaking ? 0.22 : 1) : 0, ctx.currentTime, 0.15);
};
onSpeak((v) => { speaking = v; if (music) apply(); });

// Громкость: 1 — лобби и счёт, меньше — под вопросом, 0 — тишина.
export function musicLevel(v) {
  level = v;
  const ctx = graph();
  if (!ctx) return;
  apply();
  if (v && !playing) {
    playing = true; current = compose(SONGS[song]); cursor = 0; songAt = ctx.currentTime + 0.2;
    timer = setInterval(pump, 120); pump();
  } else if (!v && playing) {
    playing = false; clearInterval(timer);
  }
}
export function musicButton() {
  const b = document.createElement("button");
  b.type = "button"; b.className = "toggle";
  const draw = () => { b.textContent = on ? "Музыка включена" : "Музыка выключена"; b.setAttribute("aria-pressed", String(on)); };
  b.addEventListener("click", () => { on = !on; save("quizMusic", on); draw(); if (music) apply(); });
  draw();
  return b;
}

/* ---------- Звуки ---------- */
export const fx = {
  tick(hot, odd) {
    const ctx = graph(); if (!ctx) return;
    const t = ctx.currentTime;
    noise(ctx, t, 0.045, hot ? 0.9 : 0.4, odd ? 1900 : 2600);
    if (hot) tone(ctx, 880, t, 0.09, 0.22, "square");
  },
  join() { const ctx = graph(); if (ctx) ["G5", "C6"].forEach((n, i) => bell(ctx, bus, freq(n), ctx.currentTime + i * 0.09, 0.5, 0.35)); },
  open() { const ctx = graph(); if (ctx) ["C5", "E5", "G5", "C6"].forEach((n, i) => bell(ctx, bus, freq(n), ctx.currentTime + i * 0.06, 0.5, 0.3)); },
  timeUp() { const ctx = graph(); if (ctx) [0, 0.22].forEach((d) => tone(ctx, 196, ctx.currentTime + d, 0.18, 0.28, "sawtooth")); },
  right() { const ctx = graph(); if (ctx) ["C5", "E5", "G5", "C6", "E6"].forEach((n, i) => bell(ctx, bus, freq(n), ctx.currentTime + i * 0.08, 0.9, 0.35)); },
  nobody() { const ctx = graph(); if (ctx) ["E4", "D#4", "D4"].forEach((n, i) => tone(ctx, freq(n), ctx.currentTime + i * 0.28, i === 2 ? 0.7 : 0.25, 0.25, "sawtooth", bus, i === 2 ? freq("C4") : undefined)); },
  // Дробь и фанфары. Возвращает длину дроби, чтобы имя появилось вместе с аккордом.
  fanfare() {
    const ctx = graph(); if (!ctx) return 0;
    const t = ctx.currentTime, roll = 1.5;
    for (let d = 0; d < roll; d += 0.05) noise(ctx, t + d, 0.06, 0.15 + 0.45 * (d / roll), 260);
    const s = t + roll;
    [["G4", 0, 0.14], ["G4", 0.16, 0.14], ["G4", 0.32, 0.14], ["C5", 0.48, 0.42], ["G4", 0.94, 0.2], ["C5", 1.16, 1.3]].forEach(([n, d, l]) => { tone(ctx, freq(n), s + d, l, 0.16, "sawtooth"); tone(ctx, freq(n) * 1.26, s + d, l, 0.1, "sawtooth"); tone(ctx, freq(n) * 1.5, s + d, l, 0.1, "sawtooth"); });
    noise(ctx, s, 1.4, 0.5, 6000); noise(ctx, s + 1.16, 1.8, 0.5, 6000);
    return roll * 1000;
  },
  // Гонки
  light(go) { const ctx = graph(); if (ctx) tone(ctx, go ? 1047 : 523, ctx.currentTime, go ? 0.6 : 0.22, 0.2, "square"); },
  box() { const ctx = graph(); if (ctx) for (let i = 0; i < 8; i++) tone(ctx, 700 + (i % 4) * 160, ctx.currentTime + i * 0.1, 0.06, 0.07, "square"); },
  item() { const ctx = graph(); if (ctx) ["E5", "B5"].forEach((n, i) => bell(ctx, bus, freq(n), ctx.currentTime + i * 0.07, 0.35, 0.22)); },
  boost() { const ctx = graph(); if (ctx) { noise(ctx, ctx.currentTime, 0.5, 0.35, 900); tone(ctx, 180, ctx.currentTime, 0.45, 0.1, "sawtooth", bus, 720); } },
  charge() { const ctx = graph(); if (ctx) tone(ctx, 1320, ctx.currentTime, 0.1, 0.07, "square"); },
  hop() { const ctx = graph(); if (ctx) tone(ctx, 260, ctx.currentTime, 0.12, 0.07, "triangle", bus, 520); },
  thud() { const ctx = graph(); if (ctx) { noise(ctx, ctx.currentTime, 0.16, 0.45, 180); tone(ctx, 120, ctx.currentTime, 0.14, 0.16, "sine", bus, 50); } },
  hit() { const ctx = graph(); if (ctx) { noise(ctx, ctx.currentTime, 0.35, 0.6, 1400); tone(ctx, 620, ctx.currentTime, 0.7, 0.12, "triangle", bus, 140); } },
  throw() { const ctx = graph(); if (ctx) { noise(ctx, ctx.currentTime, 0.22, 0.4, 2400); tone(ctx, 300, ctx.currentTime, 0.2, 0.1, "triangle", bus, 900); } },
  pop() { const ctx = graph(); if (ctx) { noise(ctx, ctx.currentTime, 0.25, 1, 700); noise(ctx, ctx.currentTime + 0.05, 0.8, 0.25, 6500); } },
  storm() { const ctx = graph(); if (ctx) for (let i = 0; i < 4; i++) noise(ctx, ctx.currentTime + i * 0.22, 0.6, 0.25, 500 + i * 250); },
  shield() { const ctx = graph(); if (ctx) ["C5", "G5", "C6"].forEach((n, i) => tone(ctx, freq(n), ctx.currentTime + i * 0.06, 0.3, 0.09, "sine")); },
};

// Моторы: по одному на игрока. Возвращает set(номер, скорость 0…1, ускорение) и stop().
export function motors(n) {
  const ctx = graph(); if (!ctx) return { set() {}, stop() {} };
  const all = Array.from({ length: n }, (_, i) => {
    const a = ctx.createOscillator(), b = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    a.type = "sawtooth"; b.type = "square"; f.type = "lowpass"; f.frequency.value = 420; g.gain.value = 0;
    a.connect(f); b.connect(f); f.connect(g).connect(bus); a.start(); b.start();
    return { a, b, f, g, k: 1 + i * 0.07 };
  });
  return {
    set(i, v, boost) { const m = all[i], t = ctx.currentTime, hz = (46 + v * 92 + (boost ? 26 : 0)) * m.k; if (!m) return; m.a.frequency.setTargetAtTime(hz, t, 0.06); m.b.frequency.setTargetAtTime(hz / 2, t, 0.06); m.f.frequency.setTargetAtTime(300 + v * 700, t, 0.08); m.g.gain.setTargetAtTime((0.05 + v * 0.05) / Math.sqrt(n), t, 0.08); },
    stop() { for (const m of all) { m.g.gain.setTargetAtTime(0, ctx.currentTime, 0.08); m.a.stop(ctx.currentTime + 0.5); m.b.stop(ctx.currentTime + 0.5); } },
  };
}
