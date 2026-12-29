import { h, show, btn, load, save, pick, getPlayers, playersEditor, options, scoreList, keepAwake } from "./common.js";
import { WORDS } from "./words.js";
import * as voice from "./voice.js";

const cfg = { min: 0, hint: "no", off: [], ...load("spy", {}) };
const LINES = ["s_start", "s_minute", "s_time", "s_caught", "s_missed", "s_spywin", "s_civwin"];
const scores = {};
let g, timer;

function setup() {
  clearInterval(timer); voice.stop(); voice.prefetch(LINES);
  const go = btn("Раздать слова", () => {
    voice.unlock();
    if (!editor.commit() || !editor.ok()) return;
    voice.prepare(LINES); keepAwake(); deal();
  }, "big");
  const editor = playersEditor({ min: 3, max: 12, onchange: () => { go.disabled = !editor?.ok(); } });
  editor.draw(); go.disabled = !editor.ok();
  const set = (k) => (v) => { cfg[k] = v; save("spy", cfg); };
  const topics = h("fieldset", {}, h("legend", {}, "Темы слов"), h("div.opts", {}, Object.keys(WORDS).map((t) =>
    h("label", {}, h("input", { type: "checkbox", checked: !cfg.off.includes(t), onchange: (e) => {
      const off = e.target.checked ? cfg.off.filter((x) => x !== t) : [...cfg.off, t];
      if (off.length >= Object.keys(WORDS).length) { e.target.checked = true; return; } // хотя бы одна тема
      set("off")(off);
    } }), h("span", {}, t)))));
  show("", h("h1", {}, "Кто из вас не знает слово?"), editor.el, topics,
    options("Время на разговор", "min", [[0, "По числу игроков"], [3, "3 мин"], [5, "5 мин"], [8, "8 мин"]], cfg.min, set("min")),
    options("Шпион видит тему слова", "hint", [["no", "Нет"], ["yes", "Да, так ему легче"]], cfg.hint, set("hint")),
    h("details", {}, h("summary", {}, "Правила"), h("ol", {},
      h("li", {}, "Передавайте телефон по кругу. Каждый тайно смотрит слово, а один узнаёт, что он шпион."),
      h("li", {}, "По очереди спрашивайте друг друга про слово. Отвечайте так, чтобы свои поняли, а шпион нет. Само слово и однокоренные называть нельзя."),
      h("li", {}, "Когда время выйдет или все готовы, голосуйте. Подозреваемый с большинством голосов раскрывается."),
      h("li", {}, "Пойманный шпион может спастись, если угадает слово. Угадать он может и раньше, прямо во время разговора."),
      h("li", {}, "Победа шпиона даёт ему 2 очка. Поражение шпиона даёт по 1 очку всем остальным."))),
    go);
}

function deal() {
  const players = getPlayers();
  const topics = Object.keys(WORDS).filter((t) => !cfg.off.includes(t));
  const all = topics.flatMap((topic) => WORDS[topic].map((word) => ({ topic, word })));
  let used = load("spyUsed", []);
  let fresh = all.filter((x) => !used.includes(x.word));
  if (!fresh.length) { used = used.filter((w) => !all.some((x) => x.word === w)); fresh = all; }
  const { topic, word } = pick(fresh);
  save("spyUsed", [...used, word]);
  g = { players, topic, word, spy: pick(players), first: pick(players) };
  pass(0);
}

function pass(i) {
  const p = g.players[i];
  if (!p) return talkReady();
  show("center.mid", h("p.lead", {}, i ? "Передайте телефон" : "Возьмите телефон"), h("h1", {}, p.name), h("p", {}, "Остальные не подглядывают."),
    btn("Показать мою карточку", () => {
      const spy = p.id === g.spy.id;
      show("center.mid", spy
        ? h("div.secret.spy", {}, h("strong", {}, "Вы шпион"), h("p", {}, cfg.hint === "yes" ? `Тема: ${g.topic}. ` : "", "Слово знают все, кроме вас. Слушайте и не выдавайте себя."))
        : h("div.secret", {}, h("p", {}, "Секретное слово"), h("strong", {}, g.word), h("p", {}, "Один из вас его не знает.")),
        btn("Понятно, спрятать", () => pass(i + 1), "big"));
    }, "big"));
}

function talkReady() {
  show("center.mid", h("h1", {}, "Все слова розданы"), h("p.lead", {}, `Начинает ${g.first.name}: задайте вопрос любому игроку. Кто ответил, спрашивает следующего.`),
    btn("Запустить время", () => { voice.unlock(); g.left = (cfg.min || Math.min(10, Math.max(4, g.players.length))) * 60000; voice.play("s_start"); talk(); }, "big"));
}

const fmt = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
function talk() {
  clearInterval(timer);
  let endAt = Date.now() + g.left, paused = false;
  const clock = h("p.clock", { role: "timer" }, fmt(g.left));
  const leave = (next) => () => { voice.unlock(); clearInterval(timer); if (!paused) g.left = endAt - Date.now(); next(); };
  const pause = btn("Пауза", () => {
    paused = !paused;
    if (paused) g.left = endAt - Date.now(); else endAt = Date.now() + g.left;
    pause.textContent = paused ? "Продолжить" : "Пауза";
  }, "alt");
  show("center.mid", h("p.lead", {}, `Первый вопрос: ${g.first.name}`), clock,
    h("div.stack", {}, btn("Голосовать", leave(vote), "big"), pause, btn("Я шпион и знаю слово", leave(() => guess(false)), "alt")));
  timer = setInterval(() => {
    if (paused) return;
    const left = endAt - Date.now();
    clock.textContent = fmt(left);
    clock.classList.toggle("hot", left <= 60000);
    if (left <= 60000 && left > 50000 && !g.warned) { g.warned = true; voice.play("s_minute"); }
    if (left <= 0) { clearInterval(timer); g.left = 0; navigator.vibrate?.(400); voice.play("s_time"); vote(); }
  }, 200);
}

function vote() {
  show("mid", h("h1", {}, "Кто шпион?"), h("p.lead", {}, "На счёт три все показывают пальцем. Выберите того, на кого указало большинство. При ничьей поговорите ещё и повторите."),
    h("div.two", {}, g.players.map((p) => btn(p.name, () => {
      voice.unlock();
      if (p.id === g.spy.id) { voice.play("s_caught"); guess(true); } else { voice.play("s_missed"); result(true, `${p.name} не шпион`); }
    }))),
    btn(g.left > 0 ? "Вернуться к разговору" : "Ещё минута разговора", () => { if (g.left <= 0) { g.left = 60000; g.warned = true; } talk(); }, "alt"));
}

function guess(caught) {
  show("mid", h("h1", {}, caught ? `${g.spy.name}, вас раскрыли!` : "Шпион раскрывается"), h("p.lead", {}, caught ? "Угадаете слово — всё равно победите. Попытка одна." : "Выберите слово. Попытка одна: ошибка означает поражение."),
    h("p", {}, `Тема: ${g.topic}`),
    h("div.wordgrid", {}, [...WORDS[g.topic]].sort().map((w) => btn(w, () => {
      const right = w === g.word;
      voice.unlock(); voice.play(right ? "s_spywin" : "s_civwin");
      result(right, right ? "Шпион угадал слово" : `Мимо, это не «${w}»`);
    }, "alt"))),
    !caught && btn("Я нажал случайно", talk));
}

function result(spyWon, why) {
  if (spyWon) scores[g.spy.id] = (scores[g.spy.id] || 0) + 2;
  else g.players.forEach((p) => { if (p.id !== g.spy.id) scores[p.id] = (scores[p.id] || 0) + 1; });
  show("center.mid", h("h1", {}, spyWon ? "Шпион победил" : "Шпион проиграл"), h("p.lead", {}, why),
    h("div.secret", {}, h("p", {}, "Слово было"), h("strong", {}, g.word), h("p", {}, `Шпион: ${g.spy.name}`)),
    scoreList(g.players, scores),
    h("div.stack", {}, btn("Новое слово", () => { voice.unlock(); voice.stop(); deal(); }, "big"), btn("Изменить настройки", setup, "alt")));
}

setup();
