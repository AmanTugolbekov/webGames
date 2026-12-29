// Большой экран: лобби с QR-кодом, гонка на разделённом экране, пьедестал.
import * as T from "../vendor/three.js";
import { h, mount, btn, load, save, shuffle, keepAwake } from "../common.js";
import * as voice from "../voice.js";
import { fx, motors, musicButton, musicLevel } from "../sound.js";
import qrcode from "../vendor/qrcode.js";
import { RACERS, ITEMS, icon } from "./cast.js";
import { TRACKS, buildTrack } from "./track.js";
import { Race, PARTY } from "./race.js";
import { call, listen, sleep } from "./net.js";

const MAX = 6, POINTS = [10, 8, 6, 5, 4, 3], LINES = ["g_lobby", "g_3", "g_2", "g_1", "g_go", "g_last", "g_win", "g_end", "g_cup"];
const cfg = { track: "alatoo", laps: 3, races: 1, ...load("race", {}) };
let room, renderer, box, ui, phase = "lobby", track, race, engine, views = [], frame = 0, last = 0, paused = false, cup = 0, players = [], camera, slow = 0, ratio = 1.5;
const info = (id) => RACERS.find((r) => r.id === id);
const esc = (el, text) => { if (el.textContent !== text) el.textContent = text; };
const face = (p) => h("img.dot", { src: p.photoUrl || `/racers/${p.char}-head.webp`, alt: "", style: `background:${info(p.char).color}` });

export async function open(old) {
  if (!renderer) {
    try { renderer = new T.WebGLRenderer({ antialias: true, powerPreference: "high-performance" }); } catch { throw Object.assign(new Error(), { code: "no-webgl" }); }
    renderer.setScissorTest(true); renderer.setClearColor("#241736");
    camera = new T.PerspectiveCamera(40, 1, 0.3, 1300);
  }
  if (old) { try { await call("watch", old, 3); room = { code: old.code, key: old.key }; } catch { room = null; } }
  room ||= await call("create", {}, 3);
  save("raceHost", { ...room, saved: Date.now() });
  keepAwake();
  ui = h("div.over"); box = h("section.race", {}, renderer.domElement, ui); mount(box);
  addEventListener("resize", resize); resize();
  await Promise.all(["72px Dela", "700 20px Golos"].map((f) => document.fonts.load(f, "Ёж").catch(() => {})));
  listen({ ...room, busy: () => phase === "race", onpeer: meet, ontrouble: (e) => { trouble = e; const w = ui.querySelector(".trouble"); if (w) w.hidden = !e; if (e === "no-room" || e === "not-host") { save("raceHost", null); location.reload(); } } });
  voice.prepare(LINES).then(() => { if (phase === "lobby" && !players.length) voice.play("g_lobby"); });
  lobby();
  frame = requestAnimationFrame(loop);
}
let trouble = null;

/* ---------- Игроки ---------- */
const active = () => players.filter((p) => p.char);
const tell = (msg) => players.forEach((p) => p.peer?.send(msg));
const cast = () => { const taken = Object.fromEntries(active().map((p) => [p.char, p.pid])); tell({ t: "cast", taken }); };
const about = (p) => p.peer?.send({ t: "phase", phase, in: !!p.kart, laps: cfg.laps, place: p.kart?.place, points: p.last, lap: p.kart?.lap || 1, item: p.kart?.item || null, roll: 0, tip: "" });

function meet(peer) {
  let p;
  peer.onmessage = (m) => {
    if (m?.t === "hello" && !p) {
      const pid = String(m.pid || "").slice(0, 60);
      p = players.find((x) => x.pid === pid);
      if (!p) { p = { pid, name: "", char: null, score: 0 }; players.push(p); }
      if (p.peer && p.peer !== peer) { p.peer.onclose = null; p.peer.close(); }
      p.peer = peer; p.use = null;
      peer.onclose = () => { if (p.peer !== peer) return; p.peer = null; if (p.kart) p.kart.auto = true; if (!p.kart) setTimeout(() => { if (!p.peer && !p.kart && phase !== "race") remove(p); }, 25000); if (phase === "lobby") crowd(); };
      cast(); about(p);
    }
    if (m?.t === "me" && p) signUp(p, m);
  };
  peer.onfast = (b) => {
    if (!p) return;
    p.input = { steer: Math.max(-1, Math.min(1, b[0] / 100)), drift: !!b[1] };
    if (p.kart && p.use !== null && b[2] !== p.use) race.use(p.kart);
    p.use = b[2];
  };
}
async function signUp(p, m) {
  const name = String(m.name || "").trim().replace(/\s+/g, " ").slice(0, 12), others = active().filter((x) => x !== p);
  if (!p.char && others.length >= MAX) { p.peer.send({ t: "bye", why: "full" }); players = players.filter((x) => x !== p); return; }
  if (!name || others.some((x) => x.name.toLowerCase() === name.toLowerCase())) return p.peer.send({ t: "no", why: "name" });
  if (!info(m.char) || others.some((x) => x.char === m.char)) return p.peer.send({ t: "no", why: "char" });
  const fresh = !p.char;
  Object.assign(p, { name, assist: m.assist !== false });
  if (phase !== "race" || !p.kart) p.char = m.char; // во время гонки машину не меняем
  if ("photo" in m) p.photo = p.photoUrl = null; // не прислали — оставляем прежнее
  if (typeof m.photo === "string" && m.photo.length < 90000 && /^data:image\/jpeg;base64,[\w+/=]+$/.test(m.photo)) {
    const img = new Image(); img.src = m.photo;
    try { await img.decode(); p.photo = img; p.photoUrl = m.photo; } catch { /* битое фото: едем с лицом персонажа */ }
  }
  p.peer?.send({ t: "ok", name: p.name });
  if (fresh) fx.join();
  cast(); about(p); if (phase === "lobby") crowd();
}
function remove(p) { p.peer?.send({ t: "bye" }); const peer = p.peer; if (peer) { peer.onclose = null; setTimeout(() => peer.close(), 300); } p.peer = null; players = players.filter((x) => x !== p); cast(); if (phase === "lobby") crowd(); }

/* ---------- Сцена ---------- */
function setTrack(id) {
  if (track?.def.id === id) return;
  race?.dispose(); race = null; track?.dispose();
  track = buildTrack(TRACKS.find((t) => t.id === id) || TRACKS[0]);
}
const racer = (p) => ({ char: p.char, name: p.name, photo: p.photo, human: true, assist: p.assist });
function resize() {
  const w = innerWidth, hh = innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, ratio)); renderer.setSize(w, hh);
  if (phase === "race") layout();
}
// Машины в ряд лицом к зрителям: лобби и пьедестал.
function parade(list, spots) {
  list.forEach((k, i) => { const [lat, up, k0 = 7] = spots[i], p = track.point(k0, lat, up), n = track.near(p.x, p.z); Object.assign(k, { x: p.x, y: p.y, z: p.z, h: track.heading(k0), near: n, air: up ? 0.01 : 0, vy: 0, v: 0, drift: 0, spin: 0, safe: 0, shield: 0, turn: 0 }); });
}
function loop(t) {
  frame = requestAnimationFrame(loop);
  const dt = Math.min(0.1, (t - last) / 1000 || 0); last = t;
  if (!race || !track) return;
  // Если планшет не успевает, слегка снижаем чёткость.
  if (phase === "race" && !paused && dt < 0.1) { slow += ((dt > 0.024 ? 1 : 0) - slow) * 0.02; if (slow > 0.6 && ratio > 0.75) { ratio = Math.max(0.75, Math.min(ratio, devicePixelRatio || 1) - 0.25); slow = 0; resize(); } }
  if (phase === "race") {
    if (!paused) { feed(); race.update(dt); }
    const H = innerHeight; if (track.flakes) track.flakes.px.value = 500;
    for (const v of views) { const { x, y, w, h: hh } = v; renderer.setViewport(x, H - y - hh, w, hh); renderer.setScissor(x, H - y - hh, w, hh); renderer.render(track.scene, race.camera(v.p.kart, paused ? 0 : dt, w / hh)); }
    hudTick(dt);
  } else {
    race.sync(dt);
    const c = track.point(phase === "end" ? 18 : 14 + Math.max(0, active().length - 2) * 1.5, 0), s = Math.sin(t / 3800), w = innerWidth, hh = innerHeight, wide = w > hh, d = track.D[14], look = track.point(7, 0, 1.6);
    camera.aspect = w / hh; camera.fov = wide ? 40 : 58;
    camera.position.set(c.x - d.z * s * 3, c.y + (phase === "end" ? 4.6 : 3.1), c.z + d.x * s * 3); camera.lookAt(look);
    // Сдвигаем картинку, чтобы машины не прятались под панелями.
    if (wide) camera.setViewOffset(w, hh, phase === "end" ? w * 0.18 : -w * 0.15, hh * (phase === "end" ? 0 : 0.09), w, hh); else camera.setViewOffset(w, hh, 0, phase === "end" ? hh * 0.2 : -hh * 0.02, w, hh);
    camera.updateProjectionMatrix();
    if (phase === "end" && Math.random() < 0.25) { const p = track.point(7, (Math.random() - 0.5) * 16, 9); race.spray(p.x, p.y, p.z, PARTY, { n: 3, speed: 3, up: 1, size: 0.32, life: 2 }); }
    renderer.setViewport(0, 0, w, hh); renderer.setScissor(0, 0, w, hh); renderer.render(track.scene, camera); tags();
  }
}
const v3 = new T.Vector3();
function tags() { for (const { el, k } of tagged) { v3.set(k.x, k.y + 3.5, k.z).project(camera); el.style.transform = `translate(-50%,-100%) translate(${((v3.x + 1) / 2) * innerWidth}px,${((1 - v3.y) / 2) * innerHeight}px)`; } }
let tagged = [];

/* ---------- Лобби ---------- */
function lobby() {
  phase = "lobby"; paused = false; cup = 0; engine?.stop(); engine = null; musicLevel(0.8);
  players.forEach((p) => { p.kart = null; p.score = 0; }); players.filter((p) => !p.peer).forEach(remove);
  setTrack(cfg.track);
  const link = `${location.origin}/gonki?code=${room.code}`, qr = qrcode(0, "M"); qr.addData(link); qr.make();
  const pic = h("div.qr", { role: "img", "aria-label": `QR-код для входа: ${link}` }); pic.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 8, scalable: true });
  const choose = (key, items) => h("div.chips", {}, items.map(([v, text]) => h("label", {}, h("input", { type: "radio", name: key, value: v, checked: cfg[key] === v, onchange: () => { cfg[key] = v; save("race", cfg); if (key === "track") { setTrack(v); crowd(); } } }), h("span", {}, text))));
  ui.className = "over lobby3d";
  ui.replaceChildren(
    h("aside.gate", {}, h("a.home", { href: "/" }, "Все игры"), pic, h("p", {}, "Наведите камеру телефона или откройте ", h("b", {}, `${location.host}/gonki`)), h("h1.code", {}, room.code), h("p.trouble", { role: "alert", hidden: !trouble }, "Нет связи, пробуем снова…")),
    h("div.names3d"),
    h("div.panel", {}, h("div.sets", {}, choose("track", TRACKS.map((t) => [t.id, t.name])), h("div.pair", {}, choose("laps", [[2, "2 круга"], [3, "3 круга"], [4, "4 круга"]]), choose("races", [[1, "Одна гонка"], [3, "Кубок: 3 гонки"]]))), h("div.go", {}, h("p.count", { "aria-live": "polite" }), btn("Поехали!", () => { voice.unlock(); begin(); }, "big"))),
    musicButton());
  crowd(); players.forEach(about);
}
function crowd() {
  const list = active().slice(0, MAX);
  race?.dispose(); race = new Race(track, list.map(racer), cfg.laps);
  parade(race.karts, list.map((_, i) => [(i - (list.length - 1) / 2) * Math.min(3.1, 15 / list.length) * -1, 0, 7 + (i % 2) * (list.length > 4 ? 1 : 0)]));
  tagged = list.map((p, i) => ({ k: race.karts[i], el: h("div.tag", { style: `--c:${info(p.char).color}` }, h("span", {}, p.name), h("button", { type: "button", "aria-label": `Убрать: ${p.name}`, onclick: () => remove(p) }, "×")) }));
  ui.querySelector(".names3d").replaceChildren(...tagged.map((x) => x.el));
  esc(ui.querySelector(".count"), list.length ? `На старте ${list.length} из ${MAX}` : "Ждём первого гонщика");
  ui.querySelector(".go .btn").disabled = !list.length;
}

/* ---------- Гонка ---------- */
async function begin() {
  const list = active().filter((p) => p.peer).slice(0, MAX);
  if (!list.length || phase === "race") return;
  const order = [...TRACKS.map((t) => t.id)]; while (order[0] !== cfg.track) order.push(order.shift());
  setTrack(order[cup % order.length]);
  race?.dispose();
  // В кубке соперники-компьютеры одни и те же, пока их гонщика не займёт человек.
  const free = RACERS.filter((r) => !list.some((p) => p.char === r.id)), same = cup ? free.filter((r) => rivals.includes(r.id)) : [];
  const bots = shuffle([...same, ...shuffle(free.filter((r) => !same.includes(r)))].slice(0, MAX - list.length)); rivals = bots.map((b) => b.id);
  // Люди стартуют позади компьютеров в случайном порядке.
  const people = shuffle(list);
  race = new Race(track, [...bots.map((b) => ({ char: b.id, name: b.name, human: false })), ...people.map(racer)], cfg.laps, hear);
  people.forEach((p, i) => { p.kart = race.karts[bots.length + i]; p.kart.who = p; p.sent = ""; });
  phase = "race"; paused = false; slow = 0; tagged = [];
  const mine = race; voice.stop(); musicLevel(0.35);
  engine?.stop(); engine = motors(list.length);
  views = list.map((p) => ({ p })); ratio = Math.min(ratio, list.length > 2 ? 1.25 : 1.5); resize(); players.forEach(about);
  const big = h("div.lights3", { "aria-live": "assertive" }); ui.append(big);
  await sleep(1400);
  for (const [n, line] of [["3", "g_3"], ["2", "g_2"], ["1", "g_1"]]) { while (paused) await sleep(200); if (race !== mine) return; big.replaceChildren(h("b", {}, n)); fx.light(false); voice.play(line); await sleep(1000); }
  if (race !== mine) return;
  big.replaceChildren(h("b.go", {}, "Поехали!")); fx.light(true); voice.play("g_go"); musicLevel(0.55);
  race.start(); people.forEach((p) => { if (p.input?.drift) p.kart.boost = 1; }); // держал дрифт на «три-два-один» — рывок
  await sleep(1100); big.remove();
}
function feed() {
  const now = performance.now();
  for (const { p } of views) { const k = p.kart; k.auto = !p.peer || now - p.peer.heard > 2500; if (p.input) k.input = p.input; }
}
function layout() {
  const w = innerWidth, hh = innerHeight, n = views.length, wide = w >= hh, gap = 6;
  const [cols, rows] = n === 1 ? [1, 1] : n === 2 ? [1, 2] : n === 3 && !wide ? [1, 3] : n <= 4 ? [2, 2] : wide ? [3, 2] : [2, 3];
  const cw = (w - gap * (cols - 1)) / cols, ch = (hh - gap * (rows - 1)) / rows;
  const cell = (i) => ({ x: (i % cols) * (cw + gap), y: Math.floor(i / cols) * (ch + gap), w: cw, h: ch });
  const css = (c) => `left:${c.x}px;top:${c.y}px;width:${c.w}px;height:${c.h}px`;
  renderer.setScissor(0, 0, w, hh); renderer.setViewport(0, 0, w, hh); renderer.clear();
  views.forEach((v, i) => {
    Object.assign(v, cell(i)); const el = {};
    v.root = h(`div.view${cols > 1 && i % cols === cols - 1 ? ".right" : ""}`, { style: css(v) + `;--c:${info(v.p.char).color}` }, h("div.top", {}, (el.item = h("div.slot")), h("div.whoami", {}, face(v.p), h("span", {}, v.p.name))), h("div.low", {}, (el.place = h("div.place")), (el.lap = h("div.lap"))), (el.say = h("div.say", { role: "status" })), (el.frost = h("div.frost")));
    v.el = el; v.item = undefined;
  });
  const spare = cols * rows > n ? cell(n) : null, size = Math.round(Math.min(w, hh) * (n > 2 ? 0.2 : 0.23));
  map = h("canvas.map"); table = null;
  let extra;
  if (spare) { table = h("ol.table"); extra = h("div.sparecell", { style: css(spare) }, map, table); map.style.width = map.style.height = `${Math.min(spare.w * 0.42, spare.h * 0.8)}px`; }
  else { extra = map; map.classList.add("float"); const pos = n === 1 ? "right:1rem;bottom:1rem" : n === 2 ? "right:1rem;top:50%;transform:translateY(-50%)" : n === 3 ? "right:.75rem;top:50%;transform:translateY(-50%)" : `left:${n === 6 && wide ? "66.67%" : "50%"};top:${n === 6 && !wide ? "33.33%" : "50%"};transform:translate(-50%,-50%)`; map.style.cssText = `${pos};width:${size}px;height:${size}px`; }
  map.width = map.height = 320;
  const xs = track.P.map((p) => p.x), zs = track.P.map((p) => p.z), x0 = Math.min(...xs), z0 = Math.min(...zs), s = 270 / Math.max(Math.max(...xs) - x0, Math.max(...zs) - z0);
  toMap = (x, z) => [320 - 25 - (x - x0) * s, 320 - 25 - (z - z0) * s];
  const keep = ui.querySelector(".lights3");
  ui.className = "over racing"; ui.replaceChildren(...views.map((v) => v.root), extra, h("button.menu", { type: "button", "aria-label": "Пауза", style: cols === 3 ? "left:33.33%" : "", onclick: pause }, "II"), ...(keep ? [keep] : []));
}
let map, table, toMap, clock = 0;
function hudTick(dt) {
  views.forEach((v, i) => engine?.set(i, Math.min(1, v.p.kart.v / 34), v.p.kart.boost > 0));
  if ((clock += dt) < 0.08) return; clock = 0;
  for (const v of views) {
    const k = v.p.kart, { el } = v, item = k.roll ? "?" : k.item || "", lap = Math.max(1, Math.min(k.lap, cfg.laps));
    esc(el.place, k.place + "-й"); el.place.classList.toggle("first", k.place === 1); esc(el.lap, `Круг ${lap}/${cfg.laps}`);
    if (item !== v.item) { v.item = item; el.item.className = `slot${item ? " on" : ""}${item === "?" ? " roll" : ""}`; el.item.style.setProperty("--c", ITEMS[item]?.[1] || ""); el.item.innerHTML = item === "?" ? "<b>?</b>" : item ? icon(item) : ""; }
    el.frost.classList.toggle("on", k.slow > 0);
    if (k.done) esc(el.say, `${k.place}-е место!`); else if (k.wrong > 0.6) { esc(el.say, "Не туда!"); v.until = 0; } else if (k.auto) esc(el.say, "Телефон отключился"); else if (!(v.until > performance.now())) esc(el.say, race.left < 15 ? `Осталось ${Math.ceil(Math.max(0, race.left))} сек` : "");
    const msg = { t: "hud", place: k.place, lap, laps: cfg.laps, item: k.item, roll: k.roll > 0 ? 1 : 0, tip: k.done ? `Финиш! ${k.place}-е место` : k.wrong > 0.6 ? "Не туда!" : "" }, key = JSON.stringify(msg);
    if (key !== v.p.sent) { v.p.sent = key; v.p.peer?.send(msg); }
  }
  const p = map.getContext("2d"); p.clearRect(0, 0, 320, 320); p.lineJoin = "round";
  for (const [c, w] of [["#241736", 26], ["#FFFFFF", 15]]) { p.strokeStyle = c; p.lineWidth = w; p.beginPath(); track.P.forEach((q, i) => { if (i % 4) return; const [x, y] = toMap(q.x, q.z); i ? p.lineTo(x, y) : p.moveTo(x, y); }); p.closePath(); p.stroke(); }
  for (const k of [...race.order].reverse()) { const [x, y] = toMap(k.x, k.z); p.beginPath(); p.arc(x, y, k.human ? 17 : 10, 0, 7); p.fillStyle = info(k.char).color; p.fill(); p.lineWidth = 5; p.strokeStyle = k.human ? "#241736" : "#fff"; p.stroke(); }
  if (table) { const key = race.order.map((k) => k.i).join(); if (table.dataset.key !== key) { table.dataset.key = key; table.replaceChildren(...race.order.map((k) => h(`li${k.human ? ".me" : ""}`, {}, face(k.who || k), h("span", {}, k.name)))); } }
}
const say = (k, text, ms = 1300) => { const v = views.find((v) => v.p.kart === k); if (v) { esc(v.el.say, text); v.until = performance.now() + ms; } };
const buzz = (k, ms) => k.who?.peer?.send({ t: "buzz", ms });
let quiet = 0;
// Подсказки показываем на большом экране и только первые два раза, чтобы не отвлекать.
const hint = (k, id, text) => { const p = k.who; if (!p) return; p.hints ||= {}; if ((p.hints[id] = (p.hints[id] || 0) + 1) <= 2) say(k, text, 1500); };
function hear(what, k, more) {
  if (what === "over") return finish(race);
  // Звуки только для живых игроков, чужие удары не шумят.
  if (what === "use" && more === "storm") fx.storm();
  if (!k?.human || k.auto) return;
  const now = performance.now();
  if (what === "use") { ({ snow: fx.throw, pop: fx.pop, shield: fx.shield, ice: fx.hop })[more]?.(); buzz(k, 25); }
  if (what === "hit") { fx.hit(); buzz(k, [120, 40, 160]); say(k, more?.who ? `${more.who.name} попадает в вас!` : "Попали!"); if (more?.human && more !== k) say(more, `Есть! ${k.name} кружится`); }
  if (what === "frozen") { say(k, "Метель!"); buzz(k, 200); }
  if (what === "block") { fx.shield(); say(k, "Щит спас!"); }
  if (what === "box") fx.box(); if (what === "item") { fx.item(); buzz(k, 30); hint(k, "item", "Жмите «Предмет»!"); }
  if (what === "boost" && now - quiet > 250) { quiet = now; fx.boost(); buzz(k, 40); }
  if (what === "charge") { fx.charge(); buzz(k, 15); hint(k, "drift", "Отпустите дрифт!"); } if (what === "drift") fx.hop();
  if ((what === "wall" || what === "bump") && now - quiet > 250) { quiet = now; fx.thud(); buzz(k, 50); }
  if (what === "lap") { fx.open(); if (k.lap === cfg.laps && k.human) { say(k, "Последний круг!", 2200); if (!race.told) { race.told = true; voice.play("g_last"); } } }
  if (what === "finish") { fx.right(); buzz(k, [80, 60, 80, 60, 200]); if (!race.won) { race.won = true; voice.play("g_win"); } }
}
function pause() {
  if (phase !== "race" || paused) return;
  paused = true; engine?.stop(); engine = null; musicLevel(0.25);
  const close = () => { paused = false; w.remove(); engine = motors(views.length); musicLevel(0.55); };
  const w = h("div.veil", {}, h("div.card", {}, h("h2", {}, "Пауза"), btn("Продолжить", close, "big"), btn("Закончить гонку", () => { w.remove(); engine?.stop(); lobby(); }, "alt"))); ui.append(w);
}

/* ---------- Пьедестал ---------- */
async function finish(mine) {
  await sleep(2600);
  while (paused) await sleep(200);
  if (race !== mine || phase !== "race") return;
  engine?.stop(); engine = null; phase = "end"; mine.live = false; cup++;
  const rank = [...race.order], lastRace = cup >= cfg.races;
  race.karts.forEach((k, i) => { k.model.root.visible = true; const s = POINTS[k.place - 1] || 1; if (k.who) { k.who.last = s; k.who.score += s; } else { bots[k.char] = (cup === 1 ? 0 : bots[k.char] || 0) + s; } });
  const rows = race.karts.map((k) => ({ k, total: k.who ? k.who.score : bots[k.char] })).sort((a, b) => (cfg.races > 1 && lastRace ? b.total - a.total || a.k.place - b.k.place : a.k.place - b.k.place));
  const top = cfg.races > 1 && lastRace ? rows.map((r) => r.k) : rank;
  const steps = [[0, 1.9], [3.6, 1.15], [-3.6, 0.6]]; // первый в центре, второй слева от зрителей
  parade(top.slice(0, 3), steps);
  parade(top.slice(3), [[7.4, 0, 5], [-7.4, 0, 5], [0, 0, 1]]);
  for (const [i, [lat, up]] of steps.entries()) { const m = new T.Mesh(new T.RoundedBoxGeometry(3.3, up, 4.4, 2, 0.12), new T.MeshLambertMaterial({ color: ["#FFC21A", "#D9DEEA", "#E08A4A"][i] })); m.position.copy(track.point(7, lat, up / 2)); m.rotation.y = track.heading(7); race.group.add(m); }
  players.forEach(about); musicLevel(0.8);
  const champ = lastRace && cfg.races > 1;
  const wait = fx.fanfare(); setTimeout(() => { if (race === mine && phase === "end") voice.play(champ ? "g_cup" : "g_end"); }, wait + 900);
  tagged = top.slice(0, 3).map((k) => ({ k, el: h("div.tag", { style: `--c:${info(k.char).color}` }, h("span", {}, k.name)) }));
  ui.className = "over ending";
  ui.replaceChildren(h("div.names3d", {}, tagged.map((x) => x.el)),
    h("aside.result", {}, h("h1", {}, champ ? `Чемпион: ${top[0].name}!` : `Победа: ${top[0].name}!`),
      h("ol.table", {}, rows.map(({ k, total }) => h(`li${k.human ? ".me" : ""}`, {}, face(k.who || k), h("span", {}, k.name), cfg.races > 1 && !champ && h("small", {}, `+${POINTS[k.place - 1] || 1}`), h("b", {}, String(total))))),
      lastRace ? btn("Ещё гонку", () => { players.forEach((p) => { p.score = 0; }); cup = 0; begin(); }, "big") : btn(`Гонка ${cup + 1} из ${cfg.races}`, () => begin(), "big"), btn("К выбору трассы", () => lobby(), "alt")));
}
const bots = {};
let rivals = [];
export const debug = () => ({ race, players, phase, ratio, track });
