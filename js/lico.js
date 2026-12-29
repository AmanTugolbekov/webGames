import { h, show, btn, load, save, rnd, shuffle, plural, getPlayers, playersEditor, options, scoreList, keepAwake } from "./common.js";
import { FACES } from "./faces.js";
import * as voice from "./voice.js";

const cfg = { count: 10, off: [], ...load("face", {}) };
const PARTS = [["eyes", "Открыть глаза", "Чьи это глаза?"], ["nose", "Открыть нос", "Чей это нос?"], ["mouth", "Открыть улыбку", "Чья это улыбка?"]];
const LINES = ["f_eyes", "f_nose", "f_mouth", "f_answer", "f_end"];
const GROUPS = [...new Set(FACES.map((f) => f.group))];
let g;

function setup() {
  voice.stop(); voice.prefetch(LINES);
  const go = btn("Показать первое лицо", () => {
    voice.unlock();
    if (!editor.commit() || !editor.ok()) return;
    keepAwake(); start();
  }, "big");
  const editor = playersEditor({ min: 1, max: 12, onchange: () => { go.disabled = !editor?.ok(); } });
  editor.draw(); go.disabled = !editor.ok();
  const set = (k) => (v) => { cfg[k] = v; save("face", cfg); };
  show("", h("h1", {}, "Узнаете звезду по глазам?"), editor.el,
    h("fieldset", {}, h("legend", {}, "Кого показывать"), h("div.opts", {}, GROUPS.map((t) =>
      h("label", {}, h("input", { type: "checkbox", checked: !cfg.off.includes(t), onchange: (e) => {
        const off = e.target.checked ? cfg.off.filter((x) => x !== t) : [...cfg.off, t];
        if (off.length >= GROUPS.length) { e.target.checked = true; return; }
        set("off")(off);
      } }), h("span", {}, t))))),
    options("Сколько лиц", "count", [[5, "5"], [10, "10"], [20, "20"], [99, "Все"]], cfg.count, set("count")),
    h("details", {}, h("summary", {}, "Правила"), h("ol", {},
      h("li", {}, "Сначала открыта одна часть лица. Угадали сразу — 3 очка."),
      h("li", {}, "Не узнали? Откройте вторую часть и получите подсказку: 2 очка. Третья часть: 1 очко."),
      h("li", {}, "Знаете ответ — крикните имя. Засчитывается первый, кто крикнул, и попытка на лицо одна."))),
    go);
}

async function start() {
  const pool = FACES.filter((f) => !cfg.off.includes(f.group));
  let seen = load("faceSeen", []);
  // Сначала те, кого ещё не показывали.
  const fresh = shuffle(pool.filter((f) => !seen.includes(f.id))), old = shuffle(pool.filter((f) => seen.includes(f.id)));
  g = { deck: [...fresh, ...old].slice(0, cfg.count), at: 0, scores: {}, players: getPlayers() };
  await Promise.race([voice.prepare(LINES), new Promise((r) => setTimeout(r, 1500))]);
  card();
}

function card() {
  const f = g.deck[g.at];
  if (!f) return finish();
  const next = g.deck[g.at + 1];
  if (next) new Image().src = `/faces/${next.id}-crop.jpg`;
  new Image().src = `/faces/${f.id}.jpg`;
  let opened = 0;
  const [b1, b2] = f.bands, tops = [0, b1, b2, 1];
  const worth = h("span"), hint = h("p.lead", { "aria-live": "polite" });
  const lids = PARTS.map(([, label], i) => h("button.lid", { type: "button", style: `top:${tops[i] * 100}%;height:${(tops[i + 1] - tops[i]) * 100}%`, onclick: () => open(i) }, label));
  const open = (i) => {
    if (lids[i].classList.contains("open")) return;
    lids[i].classList.add("open"); lids[i].disabled = true;
    opened++;
    worth.textContent = plural(4 - opened, "очко", "очка", "очков");
    if (opened > 1) hint.textContent = `Подсказка: ${f.job.toLowerCase()}`;
  };
  const first = rnd(3);
  const img = h("img", { alt: "Часть лица знаменитости" });
  img.addEventListener("load", () => { open(first); voice.play("f_" + PARTS[first][0]); }, { once: true });
  img.addEventListener("error", () => { g.deck.splice(g.at, 1); card(); }, { once: true });
  const title = h("h1", {}, PARTS[first][2]);
  show("facecard",
    h("div.head", {}, h("div.row", {}, h("span", {}, `Лицо ${g.at + 1} из ${g.deck.length}`), worth), title),
    h("div.photo", { style: `--ratio:${f.ratio}` }, h("div.face", {}, img, lids)),
    h("div.side", {}, hint, btn("Есть ответ!", () => { voice.unlock(); voice.play("f_answer"); answer(f, 4 - opened, true); }, "big"), btn("Сдаёмся", () => { voice.stop(); answer(f, 0, false); }, "alt")));
  img.src = `/faces/${f.id}-crop.jpg`;
}

function answer(f, worth, guessed) {
  const seen = load("faceSeen", []).filter((id) => id !== f.id && FACES.some((x) => x.id === id));
  save("faceSeen", seen.length + 1 >= FACES.length ? [] : [...seen, f.id]);
  const next = (p) => () => { voice.unlock(); if (p) g.scores[p.id] = (g.scores[p.id] || 0) + worth; g.at++; card(); };
  const last = g.at + 1 >= g.deck.length;
  show("facecard",
    h("div.photo.whole", {}, h("img.reveal", { src: `/faces/${f.id}.jpg`, alt: f.name })),
    h("div.head", {}, h("h1", {}, f.name), h("p.lead", {}, f.job)),
    h("div.side", {}, guessed
      ? [h("h2", { style: "margin:0" }, `Кто угадал? ${plural(worth, "очко", "очка", "очков")}`), h("div.two", {}, g.players.map((p) => btn(p.name, next(p)))), btn("Никто", next(), "alt")]
      : btn(last ? "Показать итоги" : "Следующее лицо", next(), "big")));
}

function finish() {
  const best = Math.max(...g.players.map((p) => g.scores[p.id] || 0));
  const top = g.players.filter((p) => (g.scores[p.id] || 0) === best);
  show("center.mid", h("h1", {}, !best ? "В этот раз звёзды победили" : g.players.length === 1 ? plural(best, "очко", "очка", "очков") : top.length > 1 ? `Ничья: ${top.map((p) => p.name).join(", ")}` : `Победа: ${top[0].name}!`),
    scoreList(g.players, g.scores),
    h("div.stack", {}, btn("Сыграть ещё раз", () => { voice.unlock(); voice.stop(); start(); }, "big"), btn("Изменить настройки", setup, "alt")));
  if (best) voice.play("f_end");
}

setup();
