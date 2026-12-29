// Общие мелочи: сборка разметки, список участников, хранение настроек.
const app = document.getElementById("app");

export function h(tag, props = {}, ...kids) {
  const [name, ...classes] = tag.split(".");
  const el = document.createElement(name || "div");
  if (classes.length) el.className = classes.join(" ");
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "style") el.style.cssText = v;
    else if (v === true) el.setAttribute(k, "");
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  el.append(...kids.flat().filter((k) => k != null && k !== false));
  return el;
}

export function show(cls, ...kids) {
  const el = h(`section.screen${cls ? "." + cls : ""}`, {}, ...kids);
  app.replaceChildren(el);
  scrollTo(0, 0);
  const title = el.querySelector("h1");
  if (title) {
    title.tabIndex = -1;
    title.style.outline = "none";
    title.focus({ preventScroll: true });
  }
  return el;
}

export const mount = (el) => app.replaceChildren(el);
export const btn = (text, onclick, cls = "") => h(`button.btn${cls ? "." + cls : ""}`, { type: "button", onclick }, text);

export const load = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
export const save = (key, value) => {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* приватный режим */ }
};

export const rnd = (n) => Math.floor(Math.random() * n);
export const pick = (list) => list[rnd(list.length)];
export function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export function plural(n, one, few, many) {
  const d = n % 10, t = n % 100;
  if (d === 1 && t !== 11) return `${n} ${one}`;
  return d >= 2 && d <= 4 && (t < 12 || t > 14) ? `${n} ${few}` : `${n} ${many}`;
}

// Список участников общий для всех игр.
export const getPlayers = () => load("players", []);
export function playersEditor({ min, max, onchange }) {
  const list = h("ul.names");
  const input = h("input", { placeholder: "Имя", maxlength: 16, "aria-label": "Имя участника", autocomplete: "off", enterkeyhint: "done" });
  const note = h("p.note", { role: "status" });
  const add = () => {
    const name = input.value.trim().replace(/\s+/g, " ");
    const players = getPlayers();
    if (!name) return true;
    if (players.length >= max) { draw(`Больше ${max} участников не поместится.`); return false; }
    if (players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      draw(`${name} уже есть. Добавьте букву или прозвище, чтобы не путаться.`);
      return false;
    }
    save("players", [...players, { id: Date.now().toString(36) + rnd(1e6), name }]);
    input.value = "";
    draw();
    return true;
  };
  function draw(message) {
    const players = getPlayers();
    list.replaceChildren(...players.map((p) => h("li", {}, h("span", {}, p.name),
      h("button", { type: "button", "aria-label": `Убрать: ${p.name}`, onclick: () => { save("players", getPlayers().filter((x) => x.id !== p.id)); draw(); input.focus({ preventScroll: true }); } }, "×"))));
    note.textContent = message ?? (players.length < min ? `Нужно хотя бы ${min}. Сейчас ${players.length}.`
      : players.length > max ? `В этой игре максимум ${max}. Уберите лишних.` : "");
    note.hidden = !note.textContent;
    onchange?.(players);
  }
  const el = h("div", {}, h("h2", {}, "Кто играет"), list,
    h("form.add", { onsubmit: (e) => { e.preventDefault(); add(); } }, input, h("button.btn.alt", { type: "submit" }, "Добавить")), note);
  // commit() добавляет имя, которое набрали, но забыли подтвердить.
  return { el, draw, commit: add, ok: () => { const n = getPlayers().length; return n >= min && n <= max; } };
}

export function options(legend, name, items, value, onchange) {
  return h("fieldset", {}, h("legend", {}, legend), h("div.opts", {}, items.map(([v, text]) =>
    h("label", {}, h("input", { type: "radio", name, value: v, checked: v === value, onchange: () => onchange(v) }), h("span", {}, text)))));
}

export function scoreList(players, scores) {
  return h("ul.score", {}, [...players].sort((a, b) => (scores[b.id] || 0) - (scores[a.id] || 0))
    .map((p) => h("li", {}, h("span", {}, p.name), h("b", {}, String(scores[p.id] || 0)))));
}

// Экран не гаснет, пока идёт игра.
let lock = null, wanted = false;
export async function keepAwake() {
  wanted = true;
  try { if (!lock || lock.released) lock = await navigator.wakeLock.request("screen"); } catch { /* не поддерживается */ }
}
document.addEventListener("visibilitychange", () => { if (wanted && !document.hidden) keepAwake(); });
