import { h, show, mount, btn, load, save, rnd, pick, shuffle, getPlayers, playersEditor, options, scoreList, keepAwake } from "./common.js";
import { LINES, PARTS, TRICKS, SPLITS, PRIZES, TASKS, SPLIT_AT } from "./lines.js";
import * as voice from "./voice.js";

const cfg = { format: "circle", grab: "real", wins: 2, host: "sly", foul: "point", ...load("priz", {}) };
const HOST = {
  kind: { trick: 0.1, split: 0, gap: [1700, 1100], len: [5, 8] },
  sly: { trick: 0.3, split: 0.14, gap: [1500, 650], len: [6, 11] },
  evil: { trick: 0.35, split: 0.28, gap: [1200, 350], len: [5, 15] },
};
// Человек не успевает отреагировать быстрее: касание раньше считаем угадыванием.
const HUMAN_MS = 100;
const NEXT = ["p_next1", "p_next2", "p_next3"], FALSE = ["p_false1", "p_false2", "p_false3"], POINT = ["p_point1", "p_point2", "p_point3"];
const ALL = Object.keys(LINES).filter((id) => !/^[sfk]_/.test(id));

let run = 0; // Меняется при каждом переходе: старые таймеры и озвучка видят это и замолкают.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let game;

/* ---------- Настройка ---------- */
function setup() {
  run++; voice.stop();
  voice.prefetch(ALL);
  const extra = h("div.stack", { style: "gap:1.5rem" });
  const go = btn("Позвать ведущего", start, "big");
  const set = (k) => (v) => { cfg[k] = v; save("priz", cfg); drawExtra(); };
  const editor = playersEditor({ min: 2, max: 16, onchange: () => { drawExtra(); go.disabled = !editor?.ok(); } });
  function drawExtra() {
    const focused = document.activeElement?.name;
    const many = getPlayers().length > 2, circle = many && cfg.format === "circle";
    extra.replaceChildren(...[
      many && options("Как играем", "format", [["circle", "Все сразу, в кругу"], ["cup", "Турнир парами"]], cfg.format, set("format")),
      !circle && options("Что хватаем", "grab", [["real", "Настоящий приз"], ["phone", "Этот экран"]], cfg.grab, set("grab")),
      !circle && cfg.grab === "phone" && h("p", {}, "Планшет или телефон кладём между игроками, у каждого своя половина экрана. Он сам заметит, кто был первым и кто поспешил."),
      options("Побед для выигрыша", "wins", [[1, "1"], [2, "2"], [3, "3"], [5, "5"]], cfg.wins, set("wins")),
      options("Характер ведущего", "host", [["kind", "Добрый"], ["sly", "Хитрый"], ["evil", "Безжалостный"]], cfg.host, set("host")),
      !circle && options("За фальстарт", "foul", [["point", "Балл сопернику"], ["task", "Смешное задание"]], cfg.foul, set("foul")),
      circle && h("p", {}, "За фальстарт в кругу ведущий даёт смешное задание."),
    ].filter(Boolean));
    if (focused) extra.querySelector(`input[name="${focused}"]:checked`)?.focus();
  }
  editor.draw(); go.disabled = !editor.ok();
  show("", h("h1", {}, "Кто быстрее схватит приз?"), editor.el, extra,
    h("details", {}, h("summary", {}, "Правила"), h("ol", {},
      h("li", {}, "Положите приз на стул между игроками, телефон с колонкой рядом."),
      h("li", {}, "Ведущий называет часть тела. Сразу коснитесь её обеими руками и держите до следующей команды."),
      h("li", {}, "Прозвучало не про тело («привет», «приятель»)? Замрите. «Присели» выполняйте."),
      h("li", {}, "На слово «Приз!» хватайте подарок. Первый забирает раунд."),
      h("li", {}, "Схватили раньше? Это фальстарт и штраф."))),
    go);

  async function start() {
    voice.unlock();
    if (!editor.commit() || !editor.ok()) return;
    go.disabled = true; go.textContent = "Зовём…";
    keepAwake();
    const me = ++run;
    const failed = await voice.prepare(ALL);
    if (me !== run) return;
    const players = getPlayers();
    const mode = players.length === 2 ? "pair" : cfg.format;
    game = { players, mode, scores: {}, phone: mode !== "circle" && cfg.grab === "phone", foul: mode === "circle" ? "task" : cfg.foul, tasks: [] };
    if (mode === "cup") newCupRound(shuffle(players)); else game.duel = players;
    if (failed > 3) return noSound();
    intro();
  }
}

function noSound() {
  show("mid", h("h1", {}, "Голос не загрузился"), h("p.lead", {}, "Проверьте интернет и попробуйте ещё раз. Без голоса ведущего команды будут только на экране."),
    btn("Загрузить снова", async (e) => { voice.unlock(); e.target.disabled = true; (await voice.prepare(ALL)) > 3 ? noSound() : intro(); }), btn("Играть без голоса", intro, "alt"));
}

/* ---------- Турнир ---------- */
function newCupRound(players) {
  const pairs = [], list = [...players];
  // Лишний проходит дальше сам и в следующем круге играет первым, чтобы не отдыхать дважды.
  const bye = list.length % 2 ? list.pop() : null;
  while (list.length) pairs.push(list.splice(0, 2));
  Object.assign(game, { pairs, bye, winners: [], at: 0, duel: pairs[0], scores: {} });
}
const isFinal = () => game.mode === "cup" && game.pairs.length === 1 && !game.bye;

/* ---------- Подводка ---------- */
async function intro() {
  const me = ++run;
  const lines = ["p_intro", game.mode === "circle" ? "p_circle" : "p_pair", game.phone ? "p_trophy_phone" : "p_trophy", "p_rules1", "p_rules2", game.phone ? "p_rules_phone" : "p_rules3", "p_rules4"];
  const text = h("p.caption", { "aria-live": "polite" });
  show("mid", h("div", { style: "min-height:14rem;display:grid;align-content:center" }, text),
    btn("Пропустить, сразу к игре", () => { voice.unlock(); voice.stop(); ready(true); }, "alt"));
  for (const id of lines) {
    text.textContent = LINES[id];
    await voice.play(id);
    if (me !== run) return;
    await sleep(350);
    if (me !== run) return;
  }
  ready(true);
}

/* ---------- Перед раундом ---------- */
function ready(first, line) {
  run++;
  const { mode, duel, scores } = game;
  const title = mode === "cup" ? (isFinal() ? "Финал" : game.at || game.players.length > game.pairs.length * 2 + 1 ? "Следующая пара" : "Первая пара") : first ? "Все на местах?" : "Следующий раунд";
  const board = mode === "circle" ? (first ? null : scoreList(duel, scores)) : versus();
  show("center.mid", h("h1", {}, title), board,
    mode === "cup" && first && h("ul.bracket", {}, game.pairs.map((p, i) => h(`li${i === game.at ? ".now" : ""}`, {}, `${p[0].name} и ${p[1].name}`, i < game.at ? `, дальше идёт ${game.winners[i].name}` : "")),
      game.bye && h("li", {}, `${game.bye.name} проходит дальше без игры`)),
    h("p.lead", {}, game.phone ? "Положите планшет или телефон между игроками. Половина экрана ближе к вам — ваша." : "Верните приз на стул. Руки пустые и на виду."),
    btn("Начать раунд", () => { voice.unlock(); round(first); }, "big"));
  if (line) voice.play(line);
}
const versus = () => {
  const [a, b] = game.duel;
  return h("div.versus", {}, h("span", {}, a.name), h("b", {}, `${game.scores[a.id] || 0}:${game.scores[b.id] || 0}`), h("span", {}, b.name));
};

/* ---------- Раунд ---------- */
export function sequence(host) {
  const c = HOST[host], n = c.len[0] + rnd(c.len[1] - c.len[0] + 1), out = [];
  while (out.length < n) {
    const r = Math.random(), warm = out.length < 3;
    const pool = warm || r > c.trick + c.split ? PARTS : r < c.split ? SPLITS : TRICKS;
    const id = pick(pool);
    if (!out.slice(-4).includes(id)) out.push(id);
  }
  return out;
}

async function round(first) {
  const me = ++run, alive = () => me === run;
  const c = HOST[cfg.host], seq = sequence(cfg.host);
  const [a, b] = game.duel;
  let armed = 0, over = false, tone = 0;
  const words = [];
  const word = () => { const w = h("div.word", {}, h("span")); words.push(w); return w; };
  const under = h("div.under");
  let stage;

  if (game.phone) {
    const half = (p, flip) => {
      const el = h(`button.half${flip ? ".flip" : ""}`, { type: "button" }, word(), h("span.who", {}, p.name));
      const hit = () => {
        if (over || !alive()) return;
        over = true;
        const fair = armed && performance.now() - armed >= HUMAN_MS;
        el.classList.add(fair ? "won" : "bad");
        el.querySelector(".word span").textContent = fair ? "Первый!" : "Рано!";
        el.querySelector(".word").style.setProperty("--fs", "13vw");
        navigator.vibrate?.(fair ? 80 : [60, 60, 60]);
        run++; voice.stop();
        const now = run;
        setTimeout(() => { if (now === run) fair ? point(p) : foul(p); }, 1300);
      };
      el.addEventListener("pointerdown", hit);
      el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") hit(); });
      return el;
    };
    stage = h("div.stage.halves", {}, half(a, true), half(b, false));
  } else {
    under.append(btn("Фальстарт!", () => { over = true; run++; voice.stop(); whoFoul(); }, "stop"));
    stage = h("div.stage", {}, word(), under);
  }
  mount(stage);

  const put = (text) => {
    const longest = Math.max(...text.split(" ").map((w) => w.length));
    for (const w of words) {
      w.style.setProperty("--fs", `min(${(game.phone ? 100 : 118) / Math.max(longest, 4)}vw, ${game.phone ? 17 : 34}vh)`);
      w.firstChild.textContent = text;
      w.classList.remove("pop"); void w.offsetWidth; w.classList.add("pop");
    }
  };

  const open = first ? "p_ready" : pick(NEXT);
  put("Внимание…");
  await voice.play(open);
  if (!alive()) return;
  await sleep(700);

  for (let i = 0; i < seq.length; i++) {
    if (!alive()) return;
    const id = seq[i];
    tone = (tone + 1 + rnd(3)) % 4;
    await voice.play(id, () => {
      if (!alive()) return;
      stage.dataset.tone = tone;
      if (SPLITS.includes(id)) {
        put("При…");
        setTimeout(() => { if (alive()) put(LINES[id].replace("…", "")); }, SPLIT_AT * 1000);
      } else put(LINES[id]);
    });
    if (!alive()) return;
    const t = seq.length > 1 ? i / (seq.length - 1) : 1;
    await sleep((c.gap[0] + (c.gap[1] - c.gap[0]) * t) * (0.8 + Math.random() * 0.5));
  }
  if (!alive()) return;
  await voice.play(pick(PRIZES), () => {
    if (!alive()) return;
    armed = performance.now();
    delete stage.dataset.tone;
    stage.classList.add("prize");
    put("Приз!");
    if (!game.phone) under.replaceChildren(h("div.two", {}, game.duel.map((p) => btn(p.name, () => {
        if (performance.now() - armed < 500) return; // палец ещё целился в «Фальстарт!»
        over = true; point(p);
      }))),
      btn("Спорный момент, переиграть", () => ready(false), "alt"));
  });
}

/* ---------- Итоги раунда ---------- */
function whoFoul() {
  show("mid", h("h1", {}, "Кто поспешил?"), h("div.two", {}, game.duel.map((p) => btn(p.name, () => foul(p)))), btn("Никто, продолжаем", () => ready(false), "alt"));
}

async function foul(p) {
  const me = ++run;
  const line = pick(FALSE);
  if (game.foul === "point") {
    const rival = game.duel.find((x) => x.id !== p.id);
    return addPoint(rival, `Фальстарт! ${rival.name} получает балл`, line);
  }
  if (!game.tasks.length) game.tasks = shuffle(TASKS);
  const task = game.tasks.pop();
  show("mid", h("h1", {}, `Фальстарт! ${p.name}, это вам:`), h("p.caption", {}, LINES[task].replace(/^[^:]+: /, "").replace(/^./, (s) => s.toUpperCase())),
    btn("Готово, играем дальше", () => { voice.unlock(); voice.stop(); ready(false); }));
  await voice.play(line);
  if (me === run) voice.play(task);
}

const point = (p) => addPoint(p, `Раунд забирает ${p.name}`, pick(POINT));

function addPoint(p, title, line) {
  run++;
  game.scores[p.id] = (game.scores[p.id] || 0) + 1;
  if (game.scores[p.id] >= cfg.wins) return matchWon(p);
  show("center.mid", h("h1", {}, title), game.mode === "circle" ? scoreList(game.duel, game.scores) : versus(),
    btn("Следующий раунд", () => { voice.unlock(); voice.stop(); ready(false); }, "big"));
  voice.play(line);
}

function matchWon(p) {
  if (game.mode !== "cup") return finish(p, "p_win");
  if (isFinal()) return finish(p, "p_champ");
  game.winners.push(p);
  game.scores = {};
  if (++game.at < game.pairs.length) game.duel = game.pairs[game.at];
  else newCupRound([...(game.bye ? [game.bye] : []), ...game.winners]);
  run++;
  show("center.mid", h("h1", {}, `${p.name} проходит дальше!`), btn("Позвать следующую пару", () => { voice.unlock(); ready(true, isFinal() ? "p_final" : "p_nextpair"); }, "big"));
  voice.play("p_win");
}

function finish(p, line) {
  run++;
  show("center.mid", h("h1", {}, game.mode === "cup" ? `Чемпион турнира: ${p.name}!` : `Победа: ${p.name}!`), h("p.lead", {}, "Приз ваш по праву."),
    game.mode !== "cup" && scoreList(game.duel, game.scores),
    h("div.stack", {}, btn("Сыграть ещё раз", () => {
      voice.unlock(); voice.stop(); game.scores = {};
      if (game.mode === "cup") newCupRound(shuffle(game.players));
      ready(true);
    }, "big"), btn("Изменить настройки", setup, "alt")));
  voice.play(line);
}

setup();
