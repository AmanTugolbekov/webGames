import { h, show } from "./common.js";
import { FACES } from "./faces.js";

const link = (href, text) => h("a", { href, target: "_blank", rel: "noopener" }, text);
show("", h("h1", {}, "Авторы фотографий и озвучка"),
  h("p", {}, "Фотографии взяты с Wikimedia Commons. Для игры они уменьшены, а на карточках выровнены и обрезаны до лица."),
  h("ul.credits", {}, FACES.map((f) => h("li", {}, `${f.name}: `, link(f.page, "фото"), `, ${f.artist || "автор не указан"}, `, f.licurl ? link(f.licurl, f.lic) : f.lic))),
  h("p", {}, "Голос ведущей синтезирован моделью ", link("https://github.com/QwenLM/Qwen3-TTS", "Qwen3-TTS"), " (Apache 2.0). Шрифты Dela Gothic One и Golos Text распространяются по лицензии SIL Open Font License."));
