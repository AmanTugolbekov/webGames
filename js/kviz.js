import { h, show, btn, load, save, shuffle, plural, options, keepAwake } from "./common.js";
import { TOPICS } from "./questions.js";
import * as voice from "./voice.js";
import { fx, musicButton, musicLevel } from "./sound.js";
import qrcode from "./vendor/qrcode.js";

const SIGNS = [ // Знак и цвет одинаковые на большом экране и на телефонах.
  ["ёлка", "M12 2l6 8h-3l5 7h-6v5h-4v-5H4l5-7H6z"],
  ["звезда", "M12 1.5l3.1 7 7.4.8-5.5 5 1.6 7.400L12 17.9 5.4 21.7 7 14.3 1.5 9.300l7.4-.8z"],
  ["подарок", "M2 7h20v5H2zM3.5 13.500H11V22H3.500zM13 13.500h7.500V22H13zM12 7C8-1 2 3 7 7zM12 7c4-8 10-4 5 0z"],
  ["снежинка", "M10.8 1h2.400v22h-2.400zM1.9 7.500l1.2-2 19 11-1.2 2zM20.9 5.500l1.2 2-19 11-1.2-2z"],
];
const sign = (i) => {
  const box = h("span.sign", { "aria-hidden": "true" });
  box.innerHTML = `<svg viewBox="0 0 24 24"><path fill="currentColor" d="${SIGNS[i][1]}"/></svg>`;
  return box;
};
const LINES = ["k_lobby", "k_board", "k_last", "k_win"];
const ERRORS = {
  "no-room": "Игры с таким кодом нет. Проверьте цифры на большом экране.",
  "name-taken": "Такое имя уже занято. Добавьте букву или прозвище.",
  "no-name": "Введите имя.",
  full: "В игре уже 40 человек, больше не поместится.",
  "no-storage": "Хранилище не подключено",
};
const errorText = (e) => ERRORS[e.code] || "Нет связи с игрой. Проверьте интернет и попробуйте ещё раз.";

/* ---------- Связь ---------- */
let offset = 0, bestTrip = Infinity;
const now = () => Date.now() + offset; // часы сервера, общие для всех устройств
async function call(op, data = {}, tries = 1) {
  for (let i = 1; ; i++) {
    try {
      const t0 = Date.now();
      const res = await fetch("/api/quiz", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op, ...data }), signal: AbortSignal.timeout?.(8000) });
      const body = await res.json().catch(() => { throw Object.assign(new Error(), { code: res.status === 404 ? "no-storage" : "offline" }); });
      const trip = Date.now() - t0;
      if (body.now && trip < bestTrip) { bestTrip = trip; offset = body.now + trip / 2 - Date.now(); }
      if (body.error) throw Object.assign(new Error(body.error), { code: body.error, final: res.status < 500 });
      return body;
    } catch (e) {
      if (e.final || e.code === "no-storage" || i >= tries) throw e;
      await sleep(400 * i);
    }
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let run = 0; // сменился экран — старые циклы останавливаются

/* ---------- Выбор роли ---------- */
function start(message) {
  run++; voice.stop(); musicLevel(0); hostBar(false);
  const old = load("quizHost", null), me = load("quizMe", null);
  const code = h("input", { inputmode: "numeric", pattern: "[0-9]*", maxlength: 5, placeholder: "Код из 5 цифр", "aria-label": "Код игры", autocomplete: "off" });
  show("mid", h("h1", {}, "Новогодняя викторина"), h("p.lead", {}, "Вопросы на большом экране, ответы с телефонов."),
    message && h("p.lead", { role: "alert" }, message),
    h("form.add", { onsubmit: (e) => { e.preventDefault(); const c = code.value.trim(); if (/^\d{5}$/.test(c)) joinForm(c); else code.focus(); } }, code, h("button.btn", { type: "submit" }, "Войти")),
    btn("Вести игру на этом экране", hostSetup, "big"),
    old && Date.now() - old.saved < 3 * 3600e3 && btn(`Вернуться к игре ${old.code} ведущим`, () => { voice.unlock(); resume(old); }, "alt"),
    me && Date.now() - me.saved < 3 * 3600e3 && btn(`Вернуться в игру ${me.code}: ${me.name}`, () => play(me), "alt"));
}

/* ========== Ведущий ========== */
const cfg = { off: [], count: 10, time: 20, read: "yes", ...load("quiz", {}) };
let g;
const remember = () => save("quizHost", { ...g, saved: Date.now() });
const publish = (state) => call("publish", { code: g.code, key: g.key, state }, 5);

// Кнопка музыки в шапке видна только ведущему.
const toggle = musicButton();
function hostBar(visible) {
  if (visible) document.querySelector(".bar-title").before(toggle); else toggle.remove();
}

function hostSetup() {
  run++; musicLevel(0); hostBar(true);
  voice.prefetch(LINES);
  const names = Object.keys(TOPICS);
  const set = (k) => (v) => { cfg[k] = v; save("quiz", cfg); };
  const go = btn("Открыть игру", async () => {
    voice.unlock(); keepAwake();
    go.disabled = true; go.textContent = "Открываем…"; note.textContent = "";
    try {
      const { code, key } = await call("create", {}, 3);
      g = { code, key, deck: deck(), shift: 0, at: -1, players: [], scores: {}, streaks: {} };
      remember();
      voice.prepare(LINES).then(() => voice.play("k_lobby"));
      lobby();
    } catch (e) {
      if (e.code === "no-storage") return noStorage();
      go.disabled = false; go.textContent = "Открыть игру"; note.textContent = errorText(e);
    }
  }, "big");
  const note = h("p.lead", { role: "alert" });
  show("", h("h1", {}, "О чём спросим?"),
    h("fieldset", {}, h("legend", {}, "Темы"), h("div.opts", {}, names.map((t) =>
      h("label", {}, h("input", { type: "checkbox", checked: !cfg.off.includes(t), onchange: (e) => {
        const off = e.target.checked ? cfg.off.filter((x) => x !== t) : [...cfg.off, t];
        if (names.every((x) => off.includes(x))) { e.target.checked = true; return; }
        set("off")(off);
      } }), h("span", {}, t))))),
    options("Сколько вопросов", "count", [[5, "5"], [10, "10"], [15, "15"], [25, "25"]], cfg.count, set("count")),
    options("Время на ответ", "time", [[10, "10 сек"], [20, "20 сек"], [30, "30 сек"]], cfg.time, set("time")),
    options("Читать вопросы вслух", "read", [["yes", "Да"], ["no", "Нет"]], cfg.read, set("read")),
    h("p", {}, "Лучше всего вести с ноутбука или телевизора, чтобы экран видели все. Игроки входят со своих телефонов."),
    note, go, btn("Назад", () => start(), "alt"));
}

function deck() {
  const pool = Object.entries(TOPICS).filter(([t]) => !cfg.off.includes(t)).flatMap(([topic, list]) => list.map((q) => ({ topic, q })));
  let used = load("quizUsed", []);
  const fresh = shuffle(pool.filter((x) => !used.includes(x.q[0]))), old = shuffle(pool.filter((x) => used.includes(x.q[0])));
  const chosen = [...fresh, ...old].slice(0, cfg.count);
  if (fresh.length < cfg.count) used = used.filter((u) => !pool.some((x) => x.q[0] === u));
  save("quizUsed", [...used, ...chosen.map((x) => x.q[0])]);
  return shuffle(chosen).map(({ topic, q: [id, text, right, wrong, fact] }) => {
    const opts = shuffle([right, ...wrong]);
    return { id, topic, text, opts, right: opts.indexOf(right), fact };
  });
}

function noStorage() {
  show("mid", h("h1", {}, "Осталось подключить хранилище"),
    h("p.lead", {}, "Викторине нужна база, через которую телефоны видят друг друга. Это бесплатно и делается один раз."),
    h("ol.credits", {}, h("li", {}, "Откройте проект на vercel.com, раздел Storage."), h("li", {}, "Создайте базу Upstash for Redis и подключите её к проекту."), h("li", {}, "В разделе Deployments у последней сборки нажмите Redeploy.")),
    btn("Проверить ещё раз", hostSetup));
}

function lobby() {
  const me = ++run;
  hostBar(true); musicLevel(1);
  const link = `${location.origin}/kviz?code=${g.code}`;
  const qr = qrcode(0, "M"); qr.addData(link); qr.make();
  const pic = h("div.qr", { role: "img", "aria-label": `QR-код для входа: ${link}` });
  pic.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 8, scalable: true });
  const list = h("ul.names"), count = h("h2", { "aria-live": "polite" }), warn = h("p", { role: "alert" });
  const go = btn("Начать викторину", async () => {
    voice.unlock(); go.disabled = true;
    await voice.prepare(LINES);
    next();
  }, "big");
  const draw = () => {
    count.textContent = g.players.length ? `В игре ${g.players.length}` : "Ждём первого игрока";
    go.disabled = !g.players.length;
    list.replaceChildren(...g.players.map((p) => h("li", {}, h("span", {}, p.name), h("button", { type: "button", "aria-label": `Убрать: ${p.name}`, onclick: async () => {
      await call("kick", { code: g.code, key: g.key, id: p.id }, 2).catch(() => {});
    } }, "×"))));
  };
  draw();
  show("wide.lobby", h("div.door", {}, pic, h("div", {}, h("p.lead", {}, "Наведите камеру телефона или откройте"), h("p.site", {}, `${location.host}/kviz`), h("p.lead", {}, "и введите код"), h("h1.code", {}, g.code))),
    h("div.guests", {}, count, list, warn, go));
  (async () => {
    while (me === run) {
      try {
        const { players } = await call("watch", { code: g.code, key: g.key, n: -1 });
        if (me !== run) return;
        if (JSON.stringify(players) !== JSON.stringify(g.players)) {
          if (players.length > g.players.length) fx.join();
          g.players = players; remember(); draw();
        }
        warn.textContent = "";
      } catch (e) {
        if (me !== run) return;
        if (e.code === "no-room") { save("quizHost", null); return start("Эта игра уже закрылась. Откройте новую."); }
        warn.textContent = "Нет связи, пробуем снова…";
      }
      await sleep(1200);
    }
  })();
}

async function next() {
  g.at++;
  const me = ++run, q = g.deck[g.at], n = g.at;
  if (!q) return final();
  musicLevel(0.35);
  const clip = "q_" + q.id;
  const heading = `Вопрос ${n + 1} из ${g.deck.length}`;
  show("center.mid", h("p.lead", {}, heading), h("h1", {}, q.topic));
  await Promise.race([cfg.read === "yes" ? voice.prepare([clip]) : null, sleep(2500)]);
  if (me !== run) return;
  // Сначала все читают вопрос, варианты открываются у всех одновременно.
  const spoken = cfg.read === "yes" ? voice.duration(clip) * 1000 : 0;
  const startAt = Math.round(now() + Math.max(3500, spoken + 1200)), endAt = startAt + cfg.time * 1000;
  try { await publish({ phase: "question", n: n + g.shift, at: n, total: g.deck.length, text: q.text, opts: q.opts, startAt, endAt }); }
  catch { g.at--; return lost(next); }
  if (me !== run) return;
  remember();
  if (g.deck[n + 1] && cfg.read === "yes") voice.prefetch(["q_" + g.deck[n + 1].id]);
  const clock = h("span.sec", { role: "timer" }), got = h("span"), grid = h("div.answers.wait", {}, q.opts.map((o, i) => h(`div.ans.c${i}`, {}, sign(i), h("span", {}, o))));
  const early = btn("Закончить раньше", () => { finished = true; }, "alt");
  show("wide", h("div.row", {}, h("span", {}, heading), clock, got), h("h1.question", {}, q.text), grid, early);
  if (cfg.read === "yes" && spoken) voice.play(clip);
  let finished = false, answers = [], lastPoll = 0, polling = false, second = null;
  while (!finished) {
    if (me !== run) return;
    const t = now();
    const open = t >= startAt;
    grid.classList.toggle("wait", !open); early.hidden = !open;
    clock.textContent = open ? String(Math.max(0, Math.ceil((endAt - t) / 1000))) : "Читаем вопрос";
    clock.classList.toggle("num", open);
    if (open) {
      const left = Math.ceil((endAt - t) / 1000);
      if (second === null) fx.open();
      else if (left !== second && left > 0) fx.tick(left <= 5, left % 2);
      clock.classList.toggle("hot", left <= 5);
      second = left;
    }
    if (open && !polling && Date.now() - lastPoll > 900) {
      polling = true; lastPoll = Date.now();
      call("watch", { code: g.code, key: g.key, n: n + g.shift }).then((r) => {
        g.players = r.players; answers = r.answers;
        got.textContent = `Ответили ${answers.length} из ${g.players.length}`;
        if (g.players.length && answers.length >= g.players.length) finished = true;
      }).catch(() => {}).finally(() => { polling = false; });
    }
    if (t > endAt + 900) { fx.timeUp(); break; }
    await sleep(100);
  }
  if (me !== run) return;
  settle(q, n);
}

async function settle(q, n) {
  const me = ++run;
  let r;
  try { r = await call("watch", { code: g.code, key: g.key, n: n + g.shift }, 5); } catch { return lost(() => settle(q, n)); }
  if (me !== run) return;
  g.players = r.players;
  // Считаем от сохранённых очков прошлых вопросов, поэтому повтор после сбоя ничего не удвоит.
  const base = g.settled === n ? g.before : { scores: g.scores, streaks: g.streaks };
  const scores = { ...base.scores }, streaks = { ...base.streaks }, results = {};
  const by = new Map(r.answers.map((a) => [a.id, a]));
  for (const p of g.players) {
    const a = by.get(p.id), ok = a?.choice === q.right;
    streaks[p.id] = ok ? (streaks[p.id] || 0) + 1 : 0;
    const add = ok ? Math.round(1000 - 500 * Math.min(1, a.ms / (cfg.time * 1000))) + Math.min(streaks[p.id] - 1, 5) * 100 : 0;
    scores[p.id] = (scores[p.id] || 0) + add;
    results[p.id] = { ok, add, answered: !!a, streak: streaks[p.id] };
  }
  Object.assign(g, { before: base, settled: n, scores, streaks });
  for (const p of g.players) { results[p.id].score = scores[p.id]; results[p.id].place = place(p); }
  remember();
  try { await publish({ phase: "reveal", n: n + g.shift, total: g.deck.length, right: q.right, answer: q.opts[q.right], results }); } catch { return lost(() => settle(q, n)); }
  if (me !== run) return;
  const votes = q.opts.map((_, i) => r.answers.filter((a) => a.choice === i).length);
  const right = votes[q.right];
  if (right) fx.right(); else fx.nobody();
  const last = n + 1 >= g.deck.length;
  show("wide", h("div.row", {}, h("span", {}, `Вопрос ${n + 1} из ${g.deck.length}`), h("span", {}, right ? `Верно ответили: ${right}` : "Никто не угадал")), h("h1.question", {}, q.text),
    h("div.answers", {}, q.opts.map((o, i) => h(`div.ans.c${i}${i === q.right ? ".right" : ".wrong"}`, {}, sign(i), h("span", {}, o, i === q.right && h("span.vh", {}, " (верный ответ)")), h("b", { "aria-label": plural(votes[i], "ответ", "ответа", "ответов") }, String(votes[i]))))),
    q.fact && h("p.lead", {}, q.fact), btn(last ? "Узнать победителя" : "Показать счёт", last ? next : board, "big"));
}
const place = (p) => 1 + g.players.filter((x) => (g.scores[x.id] || 0) > (g.scores[p.id] || 0)).length;
const ranked = () => [...g.players].sort((a, b) => (g.scores[b.id] || 0) - (g.scores[a.id] || 0));

function table(list) {
  return h("ol.score", {}, list.map((p) => h("li", {}, h("span", {}, `${place(p)}. ${p.name}`), h("b", {}, String(g.scores[p.id] || 0)))));
}
function board() {
  run++; musicLevel(1);
  const lastNext = g.at + 2 === g.deck.length;
  show("mid", h("h1", {}, "Счёт"), table(ranked().slice(0, 8)), btn(lastNext ? "Последний вопрос" : "Следующий вопрос", () => { voice.unlock(); next(); }, "big"));
  voice.play(lastNext ? "k_last" : "k_board");
}
async function final() {
  const me = ++run, list = ranked(), results = {};
  for (const p of list) results[p.id] = { score: g.scores[p.id] || 0, place: place(p) };
  try { await publish({ phase: "final", players: list.length, results }); } catch { g.at--; return lost(next); }
  if (me !== run) return;
  musicLevel(0); voice.stop();
  show("center.mid", h("h1", {}, "И победа достаётся…"));
  await sleep(fx.fanfare());
  if (me !== run) return;
  const top = list.filter((p) => place(p) === 1 && g.scores[p.id]);
  show("center.mid", h("h1", {}, top.length ? `${top.length > 1 ? "Победили" : "Победа"}: ${top.map((p) => p.name).join(", ")}!` : "Победила дружба"), h("p.lead", {}, "С Новым годом!"), table(list),
    h("div.stack", {}, btn("Ещё викторина с теми же игроками", again, "big"), btn("Закрыть игру", () => { save("quizHost", null); start(); }, "alt")));
  await sleep(2600);
  if (me !== run) return;
  musicLevel(1);
  voice.play("k_win");
}
async function again() {
  voice.unlock(); voice.stop();
  // Комната та же. Номера ответов сдвигаем, чтобы ответы прошлой викторины не попали в новую.
  g = { ...g, shift: g.shift + g.deck.length, deck: deck(), at: -1, scores: {}, streaks: {}, settled: null, before: null };
  try { await publish({ phase: "lobby" }); } catch { return lost(again); }
  remember(); lobby();
}
function lost(retry) {
  run++; musicLevel(0);
  show("mid", h("h1", {}, "Пропала связь"), h("p.lead", {}, "Игра сохранена. Проверьте интернет и продолжите с этого же места."), btn("Продолжить", retry, "big"));
}
async function resume(old) {
  g = old; hostBar(true); keepAwake(); await voice.prepare(LINES);
  if (g.at < 0) return lobby();
  if (g.at >= g.deck.length) { g.at = g.deck.length - 1; return next(); }
  if (g.settled === g.at) return g.at + 1 >= g.deck.length ? next() : board();
  settle(g.deck[g.at], g.at);
}

/* ========== Игрок ========== */
function joinForm(code) {
  run++;
  const name = h("input", { placeholder: "Имя", maxlength: 16, "aria-label": "Ваше имя", autocomplete: "off", value: load("quizName", "") });
  const note = h("p", { role: "alert" }), go = h("button.btn", { type: "submit" }, "В игру");
  show("mid", h("h1", {}, "Как вас зовут?"), h("p.lead", {}, `Игра ${code}. Имя увидят все на большом экране.`),
    h("form.add", { onsubmit: async (e) => {
      e.preventDefault(); go.disabled = true; note.textContent = "";
      try {
        const me = { ...(await call("join", { code, name: name.value }, 1)), code, saved: Date.now() };
        save("quizMe", me); save("quizName", me.name); play(me);
      } catch (err) { note.textContent = errorText(err); go.disabled = false; }
    } }, name, go), note, btn("Другой код", () => start(), "alt"));
  name.focus();
}

async function play(me) {
  const mine = ++run;
  keepAwake();
  let seen = "", fails = 0;
  show("center.mid", h("h1", {}, "Подключаемся…"));
  while (mine === run) {
    try {
      const { state } = await call("state", { code: me.code });
      if (mine !== run) return;
      if (fails > 2) seen = "";
      fails = 0;
      const key = `${state.phase}:${state.startAt ?? state.n ?? ""}`;
      if (key !== seen) { seen = key; draw(state); }
    } catch (e) {
      if (mine !== run) return;
      if (e.code === "no-room") { save("quizMe", null); return start("Эта игра закончилась."); }
      if (++fails === 3) show("center.mid", h("h1", {}, "Нет связи"), h("p.lead", {}, "Пробуем вернуться в игру…"));
    }
    await sleep(document.hidden ? 3000 : 1000);
  }

  function draw(s) {
    const r = s.results?.[me.id];
    const who = h("p.lead", {}, me.name);
    if (s.phase === "lobby") return show("center.mid", who, h("h1", {}, "Вы в игре!"), h("p.lead", {}, "Найдите своё имя на большом экране. Скоро начнём."));
    if (s.phase === "question") return question(s);
    if (s.results && !r) { save("quizMe", null); run++; return start("Ведущий убрал вас из игры. Можно войти снова."); }
    if (s.phase === "reveal") {
      navigator.vibrate?.(r.ok ? 80 : [40, 60, 40]);
      const el = show("center.mid", who, h("h1", {}, r.ok ? "Верно!" : r.answered ? "Мимо" : "Не успели"),
        h("p.points", {}, `+${r.add}`), !r.ok && h("p.lead", {}, `Правильно: ${s.answer}`), r.streak > 1 && h("p.lead", {}, `${plural(r.streak, "верный ответ", "верных ответа", "верных ответов")} подряд`),
        h("p.lead", {}, `${r.place}-е место, ${plural(r.score, "очко", "очка", "очков")}`));
      el.classList.add(r.ok ? "good" : "miss");
      return;
    }
    show("center.mid", who, h("h1", {}, r.place === 1 && r.score ? "Вы победили!" : `Вы на ${r.place}-м месте`), h("p.lead", {}, `${plural(r.score, "очко", "очка", "очков")}. С Новым годом!`), h("p", {}, "Не закрывайте страницу: ведущий может начать ещё одну викторину."));
  }

  function question(s) {
    const wait = Math.max(0, s.startAt - now());
    const screen = show("wide", h("p.row", {}, h("span", {}, `Вопрос ${s.at + 1} из ${s.total}`), h("span", {}, me.name)), h("h1.question", {}, s.text), h("p.lead", {}, "Варианты сейчас появятся"));
    const note = screen.lastChild;
    setTimeout(() => {
      if (mine !== run || !screen.isConnected) return;
      if (now() > s.endAt) { note.textContent = "Время вышло. Ждём ответ на большом экране."; return; }
      note.textContent = ""; note.setAttribute("role", "status");
      const buttons = s.opts.map((o, i) => h(`button.ans.c${i}`, { type: "button", "aria-label": `${SIGNS[i][0]}: ${o}`, onclick: () => send(i) }, sign(i), h("span", {}, o)));
      const send = async (i) => {
        buttons.forEach((b, j) => { b.disabled = true; b.classList.toggle("wrong", j !== i); });
        note.textContent = "Отправляем…";
        try {
          await call("answer", { code: me.code, secret: me.secret, n: s.n, choice: i }, 3);
          note.textContent = "Ответ принят. Ждём остальных.";
        } catch (e) {
          if (e.code === "not-player") { save("quizMe", null); run++; return start("Ведущий убрал вас из игры. Можно войти снова."); }
          if (e.code === "late") { note.textContent = "Время вышло, ответ не засчитан."; return; }
          note.textContent = "Ответ не ушёл. Нажмите ещё раз.";
          buttons.forEach((b) => { b.disabled = false; b.classList.remove("wrong"); });
        }
      };
      note.before(h("div.answers.pad", {}, buttons));
      setTimeout(() => { if (buttons.some((b) => !b.disabled)) { buttons.forEach((b) => { b.disabled = true; }); note.textContent = "Время вышло. Ждём ответ на большом экране."; } }, s.endAt - now());
    }, wait);
  }
}

const invited = new URLSearchParams(location.search).get("code");
const mine = load("quizMe", null);
if (invited && mine?.code === invited && Date.now() - mine.saved < 3 * 3600e3) play(mine);
else if (/^\d{5}$/.test(invited || "")) joinForm(invited);
else start();
