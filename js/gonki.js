// Новогодние гонки: выбор роли. Большой экран и телефон грузят каждый свою часть.
import { h, show, btn, load } from "./common.js";
import * as voice from "./voice.js";

export const ERRORS = {
  "no-room": "Гонки с таким кодом нет. Проверьте цифры на большом экране.",
  "no-host": "Большой экран не отвечает. Проверьте, что гонка на нём открыта.",
  "no-direct": "Телефон не смог соединиться с большим экраном. Подключите оба устройства к одному Wi-Fi и отключите VPN.",
  full: "Все места заняты: в гонке уже 6 игроков.",
};
export const errorText = (e) => ERRORS[e?.code] || "Нет связи. Проверьте интернет и попробуйте ещё раз.";

export function start(message) {
  const old = load("raceHost", null);
  const code = h("input", { inputmode: "numeric", pattern: "[0-9]*", maxlength: 5, placeholder: "Код из 5 цифр", "aria-label": "Код гонки", autocomplete: "off" });
  const host = async (room) => {
    voice.unlock();
    show("mid center", h("h1", {}, "Готовим трассу…"));
    try { await (await import("./race/host.js")).open(room); } catch (e) { console.error(e); if (e.code === "no-storage") noStorage(); else start(e.code === "no-webgl" ? "Этот браузер не показывает 3D-графику. Откройте гонку на другом устройстве." : errorText(e)); }
  };
  show("mid", h("h1", {}, "Новогодние гонки"), h("p.lead", {}, "Гонка на большом экране, телефоны вместо джойстиков. До 6 игроков."),
    message && h("p.lead", { role: "alert" }, message),
    h("form.add", { onsubmit: (e) => { e.preventDefault(); const c = code.value.trim(); if (/^\d{5}$/.test(c)) phone(c); else code.focus(); } }, code, h("button.btn", { type: "submit" }, "Войти")),
    btn("Открыть гонку на этом экране", () => host(), "big"),
    old && Date.now() - old.saved < 3 * 3600e3 && btn(`Вернуться к гонке ${old.code}`, () => host(old), "alt"));
}
const phone = async (code) => (await import("./race/phone.js")).join(code);

function noStorage() {
  show("mid", h("h1", {}, "Осталось подключить хранилище"),
    h("p.lead", {}, "Гонкам нужна та же база, что и викторине: через неё телефоны находят большой экран."),
    h("ol.credits", {}, h("li", {}, "Откройте проект на vercel.com, раздел Storage."), h("li", {}, "Создайте базу Upstash for Redis и подключите её к проекту."), h("li", {}, "В разделе Deployments у последней сборки нажмите Redeploy.")),
    btn("Проверить ещё раз", () => start()));
}

const invited = new URLSearchParams(location.search).get("code");
if (/^\d{5}$/.test(invited || "")) phone(invited); else start();
