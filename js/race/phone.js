// Телефон: имя, гонщик, фото лица и джойстик.
import { h, show, mount, btn, load, save, keepAwake } from "../common.js";
import { start, errorText } from "../gonki.js";
import { connect, sleep } from "./net.js";
import { RACERS, ITEMS, icon, FACE_SPOT } from "./cast.js";

const pid = load("racePid", null) || Math.random().toString(36).slice(2) + Date.now().toString(36); save("racePid", pid);
const me = { name: load("raceName", ""), char: load("raceChar", null), assist: load("raceAssist", true), steer: load("raceSteer", load("raceTilt", true) === false ? "finger" : "tap"), photo: null, ready: false };
let peer, code, taken = {}, phase = "lobby", view = "", hud = {}, redraw = () => {};
const input = { steer: 0, drift: 0, use: 0 };

export async function join(room, silent) {
  code = room; keepAwake();
  if (!silent) show("mid.center", h("h1", {}, "Подключаемся…"), h("p.lead", {}, "Телефон ищет большой экран."));
  try { peer = await connect(code); }
  catch (e) {
    if (silent) throw e;
    return show("mid", h("h1", {}, "Не получилось"), h("p.lead", { role: "alert" }, errorText(e)), btn("Попробовать ещё раз", () => join(code), "big"), btn("Ввести другой код", () => { history.replaceState(null, "", location.pathname); start(); }, "alt"));
  }
  peer.onmessage = receive;
  peer.onclose = lost;
  peer.send({ t: "hello", pid });
  if (me.ready) sendMe(); else form();
}
async function lost() {
  const old = view; view = "lost";
  Object.assign(input, { steer: 0, drift: 0 });
  show("mid.center", h("h1", {}, "Связь прервалась"), h("p.lead", {}, "Подключаемся снова. Пока за вас едет компьютер."));
  for (let i = 0; i < 12; i++) { try { await join(code, true); if (me.ready) follow(); return; } catch (e) { if (e.code === "no-room") break; await sleep(1500); } }
  if (old) show("mid", h("h1", {}, "Гонка закрылась"), h("p.lead", {}, "Большой экран больше не отвечает."), btn("Подключиться ещё раз", () => join(code), "big"));
}
const sendMe = () => peer.send({ t: "me", name: me.name, char: me.char, assist: me.assist, ...(me.touched ? { photo: me.photo } : {}) });

function receive(m) {
  if (m.t === "cast") { taken = m.taken; redraw(); }
  if (m.t === "no") { me.ready = false; form(m.why); }
  if (m.t === "ok") { me.ready = true; me.name = m.name; follow(); }
  if (m.t === "phase") { phase = m.phase; hud = { ...hud, ...m }; if (me.ready) follow(); }
  if (m.t === "hud") { Object.assign(hud, m); redraw(); }
  if (m.t === "buzz") navigator.vibrate?.(m.ms);
  if (m.t === "bye") { peer.onclose = null; peer.close(); me.ready = false; show("mid", h("h1", {}, m.why === "full" ? "Мест нет" : "Вас убрали из гонки"), h("p.lead", {}, m.why === "full" ? errorText({ code: "full" }) : "Можно зайти ещё раз."), btn("Подключиться ещё раз", () => join(code), "big")); }
}
function follow() { if (phase === "race" && hud.in) joystick(); else waiting(); }

/* ---------- Наклон телефона ---------- */
// Угол к горизонту вдоль экрана: одинаково работает, держат ли телефон стоя, лёжа или боком.
let lean = 0, leaned = 0;
const turned = () => ((screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI) / 180;
function onlean(e) {
  if (e.beta === null || e.gamma === null) return;
  const b = (e.beta * Math.PI) / 180, g = (e.gamma * Math.PI) / 180, a = turned();
  const side = -Math.cos(b) * Math.sin(g) * Math.cos(a) - Math.sin(b) * Math.sin(a);
  lean = (-Math.asin(Math.max(-1, Math.min(1, side))) * 180) / Math.PI; leaned = performance.now();
}
addEventListener("deviceorientation", onlean);
// iPhone спрашивает разрешение и только в ответ на нажатие.
const allowTilt = () => { const D = window.DeviceOrientationEvent; if (me.steer === "tilt" && D?.requestPermission) return D.requestPermission().then((r) => { if (r !== "granted") me.steer = "tap"; }).catch(() => {}); };
const chooser = (after) => h("div.steer", { role: "group", "aria-label": "Как рулить" }, ...[["tap", "Влево и вправо"], ["tilt", "Наклон телефона"], ["finger", "Палец"]].map(([v, text]) => h(`button.mode${me.steer === v ? ".on" : ""}`, { type: "button", "aria-pressed": String(me.steer === v), onclick: async (e) => {
  me.steer = v; save("raceSteer", v); const box = e.currentTarget.parentNode; await allowTilt(); box.replaceWith(chooser(after)); after?.();
} }, text)));

/* ---------- Кто я ---------- */
const portrait = (char, photo, cls = "") => h(`div.portrait${cls}`, {}, h("img", { src: `/racers/${char}.webp`, alt: "" }),
  photo && h("img.mug", { src: photo, alt: "", style: `left:${(FACE_SPOT.x - FACE_SPOT.w / 2) * 100}%;top:${(FACE_SPOT.y - FACE_SPOT.h / 2) * 100}%;width:${FACE_SPOT.w * 100}%;height:${FACE_SPOT.h * 100}%` }));

function form(error) {
  view = "form"; let shot = 0;
  const name = h("input", { value: me.name, placeholder: "Имя", maxlength: 12, "aria-label": "Ваше имя", autocomplete: "off", enterkeyhint: "done" });
  name.addEventListener("input", () => { me.name = name.value; });
  const preview = h("div"), grid = h("div.cast"), note = h("p.lead", { role: "alert" }), face = h("div.two");
  const free = (id) => !taken[id] || taken[id] === pid;
  const draw = () => {
    if (!me.char || !free(me.char)) me.char = RACERS.find((r) => free(r.id))?.id || RACERS[0].id;
    preview.replaceChildren(portrait(me.char, me.photo, ".large"));
    grid.replaceChildren(...RACERS.map((r) => h(`button.racer${r.id === me.char ? ".on" : ""}`, { type: "button", disabled: !free(r.id), "aria-pressed": String(r.id === me.char), onclick: () => { me.char = r.id; draw(); } }, h("img", { src: `/racers/${r.id}-head.webp`, alt: "" }), h("span", {}, free(r.id) ? r.name : "Занято"))));
    face.replaceChildren(btn(me.photo ? "Переснять" : "Сфотографировать лицо", () => camera(), "alt"), ...(me.photo ? [btn("Убрать фото", () => { me.photo = null; me.touched = true; draw(); }, "alt")] : []));
  };
  redraw = () => { if (view === "form") draw(); };
  note.textContent = { name: "Такое имя уже занято. Добавьте букву или прозвище.", char: "Этого гонщика только что заняли. Выберите другого." }[error] || ""; note.hidden = !note.textContent;
  draw();
  show("", h("h1", {}, "Кто за рулём?"), note, preview,
    h("div.add", {}, name), h("div", {}, face, h("p.small", {}, "Фото попадёт на лицо гонщика. Оно идёт сразу на большой экран и нигде не сохраняется.")), grid,
    h("div.how", {}, h("h2", {}, "Чем рулить?"), chooser()),
    h("label.check", {}, h("input", { type: "checkbox", checked: me.assist, onchange: (e) => { me.assist = e.target.checked; } }), h("span", {}, "Помогать на поворотах")),
    btn("На старт", () => {
      me.name = name.value.trim().replace(/\s+/g, " ");
      if (!me.name) { note.hidden = false; note.textContent = "Введите имя."; name.focus(); return; }
      save("raceName", me.name); save("raceChar", me.char); save("raceAssist", me.assist);
      allowTilt(); full(); sendMe();
    }, "big"));
}
// На Android джойстик занимает весь экран и ложится на бок, iPhone этого не разрешает.
const full = () => { if (matchMedia("(pointer:coarse)").matches) document.documentElement.requestFullscreen?.().then(() => screen.orientation.lock?.("landscape")).catch(() => {}); };

async function camera() {
  view = "camera";
  const video = h("video", { playsinline: true, muted: true, autoplay: true }); video.muted = true;
  let stream;
  const stop = () => stream?.getTracks().forEach((t) => t.stop());
  const take = (src, w, hh, flip) => {
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const s = Math.min(w, hh) * (flip ? 0.78 : 0.9), p = c.getContext("2d");
    p.drawImage(src, (w - s) / 2, (hh - s) / 2, s, s, 0, 0, 256, 256);
    me.photo = c.toDataURL("image/jpeg", 0.82); me.touched = true; stop(); form();
  };
  const file = h("input", { type: "file", accept: "image/*", capture: "user", hidden: true, onchange: async () => {
    const f = file.files[0]; if (!f) return;
    const img = new Image(); img.src = URL.createObjectURL(f);
    try { await img.decode(); take(img, img.naturalWidth, img.naturalHeight); } catch { form(); } finally { URL.revokeObjectURL(img.src); }
  } });
  const snap = btn("Снять", () => { if (video.videoWidth) take(video, video.videoWidth, video.videoHeight, true); }, "big");
  snap.disabled = true;
  const lead = h("p.lead", {}, "Держите лицо внутри круга.");
  show("mid.center.shoot", h("h1", {}, "Улыбнитесь!"), h("div.lens", {}, video), lead, snap, file, btn("Выбрать готовое фото", () => { file.removeAttribute("capture"); file.click(); }, "alt"), btn("Назад", () => { stop(); form(); }, "alt"));
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 720 } }, audio: false });
    if (view !== "camera") return stop();
    video.srcObject = stream; await video.play(); snap.disabled = false;
  } catch { lead.textContent = "Камера не открылась. Разрешите доступ к ней или выберите готовое фото."; }
}

/* ---------- Ждём старта ---------- */
function waiting() {
  view = "wait"; redraw = () => {};
  Object.assign(input, { steer: 0, drift: 0 });
  const end = phase === "end" && hud.in;
  show("mid.center", h("h1", {}, end ? (hud.place === 1 ? "Победа!" : `${hud.place}-е место`) : phase === "race" ? "Гонка уже идёт" : "Вы на старте!"),
    portrait(me.char, me.photo, ".large"), h("p.lead", {}, end ? `Очков за гонку: ${hud.points}` : phase === "race" ? "Вы поедете в следующей." : me.steer === "tap" ? "Держите левую половину экрана, чтобы повернуть налево, правую — направо. Обе сразу — дрифт. Полоса сверху — предмет. Газ сам." : me.steer === "tilt" ? "Держите телефон двумя руками и наклоняйте, как руль. Левая половина экрана — предмет, правая — дрифт. Смотреть на телефон не нужно." : "Слева водите пальцем в любом месте, справа сверху предмет, снизу дрифт. Смотреть на телефон не нужно."),
    !end && phase !== "race" && chooser(() => waiting()),
    btn("Изменить гонщика", () => { form(); }, "alt"));
}

/* ---------- Джойстик ---------- */
function joystick() {
  if (view === "joy") return redraw();
  view = "joy"; input.steer = input.drift = 0;
  const color = RACERS.find((r) => r.id === me.char).color, mode = me.steer, tilt = mode === "tilt", tap = mode === "tap", since = performance.now();
  const knob = h("i"), base = h("div.base", {}, h("span", {}, "‹"), knob, h("span", {}, "›")), pad = h("div.pad-steer", { role: "slider", "aria-label": "Руль", "aria-valuemin": -100, "aria-valuemax": 100, "aria-valuenow": 0 }, base, h("p", {}, "Палец в любом месте слева"));
  const drift = h("button.skid", { type: "button" }, "Дрифт"), use = h("button.use", { type: "button", "aria-label": "Предмет" });
  const bar = h("i"), place = h("b"), lap = h("span"), tip = h("p.tip", { role: "status" });
  let finger = null, from = 0, r = 70;
  const steer = (v) => { v = Math.max(-1, Math.min(1, v)); knob.style.transform = `translateX(${v * r}px)`; input.steer = Math.abs(v) < 0.07 ? 0 : Math.sign(v) * Math.abs(v) ** 1.25; send(); };
  pad.addEventListener("pointerdown", (e) => { if (finger !== null) return; finger = e.pointerId; pad.setPointerCapture(finger); const b = pad.getBoundingClientRect(); from = e.clientX; r = Math.min(80, b.width * 0.24); base.style.left = `${e.clientX - b.left}px`; base.style.top = `${e.clientY - b.top}px`; pad.classList.add("held"); steer(0); });
  pad.addEventListener("pointermove", (e) => { if (e.pointerId !== finger) return;
    // Центр руля тянется за пальцем: чтобы повернуть обратно, не нужно возвращаться через весь экран.
    const d = e.clientX - from; if (Math.abs(d) > r) { from = e.clientX - Math.sign(d) * r; base.style.left = `${from - pad.getBoundingClientRect().left}px`; }
    steer((e.clientX - from) / r); });
  const off = (e) => { if (e.pointerId !== finger) return; finger = null; pad.classList.remove("held"); base.style.left = base.style.top = ""; steer(0); };
  pad.addEventListener("pointerup", off); pad.addEventListener("pointercancel", off);
  // Две половины экрана: держим сторону — поворачиваем, обе вместе — дрифт туда, куда уже поворачивали.
  const fingers = new Map(), sides = ["Влево", "Вправо"].map((t, i) => h("div.turn", {}, h("b", { "aria-hidden": "true" }, i ? "›" : "‹"), h("span", {}, t))), halves = h("div.halves", { role: "group", "aria-label": "Руль: левая и правая половины экрана" }, ...sides, h("p", {}, "Обе вместе — дрифт"));
  let way = 0, both = 0;
  const touch = () => {
    const now = [...fingers.values()], l = now.includes(-1), r2 = now.includes(1);
    sides[0].classList.toggle("held", l); sides[1].classList.toggle("held", r2);
    if (l && r2) { both ||= performance.now(); way ||= now[0]; }
    else { both = 0; way = l ? -1 : r2 ? 1 : 0; input.drift = 0; halves.classList.remove("skids"); if (way * input.steer <= 0) input.steer = way * 0.4; } // первый отклик сразу, дальше плавно
    send();
  };
  const sideOf = (e) => { const b = halves.getBoundingClientRect(); return e.clientX < b.left + b.width / 2 ? -1 : 1; };
  halves.addEventListener("pointerdown", (e) => { halves.setPointerCapture(e.pointerId); fingers.set(e.pointerId, sideOf(e)); touch(); });
  halves.addEventListener("pointermove", (e) => { if (fingers.has(e.pointerId) && fingers.get(e.pointerId) !== sideOf(e)) { fingers.set(e.pointerId, sideOf(e)); touch(); } });
  for (const n of ["pointerup", "pointercancel", "lostpointercapture"]) halves.addEventListener(n, (e) => { if (fingers.delete(e.pointerId)) touch(); });
  // Наклон: 3° в середине ничего не делают, 28° — руль до упора.
  tick = () => {
    if (view !== "joy") return;
    if (tap && fingers.size) {
      input.steer += Math.max(-0.16, Math.min(0.16, way * (input.drift ? 0.45 : 1) - input.steer)); // в дрифте дуга шире, чтобы не разворачивало
      // Короткое касание второй стороны — просто смена руки, а не дрифт.
      if (both && !input.drift && performance.now() - both > 130) { input.drift = 1; halves.classList.add("skids"); navigator.vibrate?.(15); }
    }
    if (!tilt) return;
    if (!leaned || performance.now() - leaned > 3000) { if (performance.now() - since > 1500 && !leaned) { me.steer = "tap"; view = ""; joystick(); } return; }
    const v = Math.max(-1, Math.min(1, (Math.sign(lean) * Math.max(0, Math.abs(lean) - 3)) / 25));
    input.steer += (v - input.steer) * 0.5; bar.style.transform = `translateX(${input.steer * 100}%)`;
  };
  const hold = (el, on, end) => { el.addEventListener("pointerdown", (e) => { el.setPointerCapture(e.pointerId); el.classList.add("held"); on(); }); for (const n of ["pointerup", "pointercancel"]) el.addEventListener(n, () => { el.classList.remove("held"); end?.(); }); };
  hold(drift, () => { input.drift = 1; navigator.vibrate?.(15); send(); }, () => { input.drift = 0; send(); });
  hold(use, () => { input.use = (input.use + 1) % 100; send(); });
  let shown;
  redraw = () => {
    if (view !== "joy") return;
    place.textContent = hud.place ? `${hud.place}-й` : ""; lap.textContent = hud.lap ? `Круг ${Math.min(hud.lap, hud.laps)} из ${hud.laps}` : "";
    const it = hud.roll ? "?" : hud.item || "";
    if (it !== shown) { shown = it; use.className = `use${it ? " full" : ""}${it === "?" ? " roll" : ""}`; use.style.setProperty("--c", ITEMS[it]?.[1] || ""); use.innerHTML = it === "?" ? "<b>?</b>" : it ? `${icon(it)}<span>${ITEMS[it][0]}</span>` : "<span>Предмет</span>"; }
    tip.textContent = hud.tip || "";
  };
  const el = h(`section.joy${tilt ? ".tilt" : tap ? ".tap" : ""}`, { style: `--kart:${color}`, oncontextmenu: (e) => e.preventDefault() }, h("header", {}, place, h("span.who", {}, me.name), lap), tilt ? h("div.level", { "aria-hidden": "true" }, bar) : tap ? null : pad, tip, h("div.pads", {}, use, tap ? null : drift), tap && halves);
  mount(el); redraw();
}
for (const n of ["gesturestart", "dblclick"]) document.addEventListener(n, (e) => { if (view === "joy") e.preventDefault(); }, { passive: false });
document.addEventListener("touchmove", (e) => { if (view === "joy") e.preventDefault(); }, { passive: false });
const keys = {};
for (const n of ["keydown", "keyup"]) addEventListener(n, (e) => { // удобно, когда вместо телефона ноутбук
  if (view !== "joy" || e.repeat) return;
  keys[e.code] = n === "keydown"; input.steer = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0); input.drift = keys.ShiftLeft || keys.ShiftRight ? 1 : 0;
  if (e.code === "Space" && n === "keydown") { e.preventDefault(); input.use = (input.use + 1) % 100; }
  send();
});

const send = () => peer?.sendFast(new Int8Array([Math.round(input.steer * 100), input.drift, input.use]));
let beat = 0, tick = () => {};
setInterval(() => { tick(); if (view === "joy" || beat++ % 15 === 0) send(); }, 40);
