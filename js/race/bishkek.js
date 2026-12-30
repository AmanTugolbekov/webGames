// Ночной Бишкек: площадь Ала-Тоо, Белый дом, мечеть, площадь Победы, филармония, цирк, базар и дома вдоль улиц.
import * as T from "../vendor/three.js";
import { Atlas, kit, words, plate, gantry, mountains, wheelParts, clamp } from "./scenery.js";

const X = Math.PI / 2, PI = Math.PI, MARBLE = "#F4F1EA", SNOW = "#EEF1FF", GLASS = "#22305E", GRANITE = "#A8452F", BRONZE = "#C2A468", GOLD = "#FFC93C";
// Ровные площадки: [x, z, радиус, высота]
export const FLATS = [[32, -65, 38, 0.2], [92, 13, 17, 0.6], [66, 86, 22, 0.4], [-98, 17, 18, 0.4], [-6, 16, 24, 1.6]];

export function build(ctx) {
  const { track, scene, rnd, place, scatter, busy, D, N, HALF, WALL, clock } = ctx, at = new Atlas(2048), K = kit(at, false), { box, tube, cone, ball, dome, ring, face, beam, house, solid, tree } = K;
  const F = { flood: 9 }, G = { glow: true };

  /* ---------- Рисуем фасады ---------- */
  const LIT = ["#FFDF8C", "#FFC766", "#FFEFC0", "#FFD27A", "#BFE6FF"], pick = (l) => l[Math.floor(rnd() * l.length)];
  const facade = (w, h, o) => at.add(w, h, (p) => {
    p.fillStyle = o.wall; p.fillRect(0, 0, w, h);
    const base = o.shop ? 30 : 8, top = o.top ?? 10, fh = (h - base - top) / o.floors, cw = w / o.cols;
    if (o.seams) { p.strokeStyle = "rgba(20,16,60,.28)"; p.lineWidth = 1.5; for (let i = 0; i <= o.floors; i++) { p.beginPath(); p.moveTo(0, top + i * fh); p.lineTo(w, top + i * fh); p.stroke(); } for (let i = 1; i < o.cols; i++) { p.beginPath(); p.moveTo(i * cw, top); p.lineTo(i * cw, h - base); p.stroke(); } }
    for (let y = 0; y < o.floors; y++) for (let x = 0; x < o.cols; x++) {
      const X0 = x * cw + cw * 0.2, Y0 = top + y * fh + fh * 0.2, W = cw * 0.6, H = fh * 0.56, on = rnd() < (o.lit ?? 0.58);
      p.fillStyle = o.frame || "#D9DCF0"; if (o.arch) { p.beginPath(); p.arc(X0 + W / 2, Y0 + 1, W / 2 + 2, PI, 0); p.fill(); } p.fillRect(X0 - 2, Y0 - 2, W + 4, H + 4);
      p.fillStyle = on ? pick(LIT) : "#1C2350"; if (o.arch) { p.beginPath(); p.arc(X0 + W / 2, Y0 + 1, W / 2, PI, 0); p.fill(); } p.fillRect(X0, Y0, W, H);
      if (on && rnd() < 0.3) { p.fillStyle = "rgba(190,70,60,.45)"; p.fillRect(X0, Y0, W * 0.3, H); p.fillRect(X0 + W * 0.7, Y0, W * 0.3, H); }
      p.fillStyle = o.frame || "#D9DCF0"; p.fillRect(X0 + W / 2 - 1, Y0, 2, H);
      if (o.balcony && x % o.balcony[0] === o.balcony[1]) { const b = o.balcony[2]; p.fillStyle = b[(x * 3 + y * 5) % b.length]; p.fillRect(X0 - 6, Y0 + H * 0.52, W + 12, H * 0.62); p.fillStyle = "rgba(255,255,255,.75)"; p.fillRect(X0 - 6, Y0 + H * 0.46, W + 12, 3); if (rnd() < 0.18) { for (let i = 0; i < 5; i++) { p.fillStyle = ["#FF4B5F", "#FFE14A", "#3FE0B0", "#7FB2FF"][i % 4]; p.fillRect(X0 - 4 + i * (W + 8) / 5, Y0 + H * 0.75, 3, 3); } } }
    }
    if (o.shop) { p.fillStyle = "#1A1C44"; p.fillRect(0, h - base, w, base); let x = 4; while (x < w - 30) { const s = 40 + rnd() * 46; p.fillStyle = pick(LIT); p.fillRect(x, h - base + 11, s - 6, base - 13); p.fillStyle = pick(["#E3203C", "#1E8A5A", "#1F5FC4", "#8C3BB8", "#E07B1C"]); p.fillRect(x, h - base + 1, s - 6, 10); words(p, pick(["АПТЕКА", "НАН", "САМСЫ", "ДҮКӨН", "КОФЕ", "ЧАЙКАНА", "ГҮЛДӨР", "ЛАГМАН"]), x + (s - 6) / 2, h - base + 6.5, 8, "#fff", "center", s - 10); x += s; } }
    const light = p.createLinearGradient(0, h * 0.35, 0, h); light.addColorStop(0, "rgba(255,170,80,0)"); light.addColorStop(1, "rgba(255,170,80,.26)"); p.fillStyle = light; p.fillRect(0, 0, w, h);
    if (o.top !== 0) { p.fillStyle = "rgba(255,255,255,.5)"; p.fillRect(0, 0, w, 3); }
  });
  // Кыргызский орнамент на торцах панельных домов
  const horn = (p, x, y, s, c) => { p.strokeStyle = c; p.lineWidth = s * 0.17; p.lineCap = "round"; for (const d of [-1, 1]) { p.beginPath(); p.moveTo(x, y + s * 0.5); p.lineTo(x, y); p.arc(x + d * s * 0.28, y, s * 0.28, d > 0 ? PI : 0, d > 0 ? PI * 2.6 : -PI * 1.6, d < 0); p.stroke(); } };
  const gable = (w, h, wall, c) => at.add(w, h, (p) => { p.fillStyle = wall; p.fillRect(0, 0, w, h); p.strokeStyle = "rgba(20,16,60,.25)"; for (let y = 0; y < h; y += h / 9) { p.beginPath(); p.moveTo(0, y); p.lineTo(w, y); p.stroke(); } p.strokeStyle = c; p.lineWidth = 4; p.strokeRect(w * 0.2, h * 0.08, w * 0.6, h * 0.84); for (let i = 0; i < 4; i++) { horn(p, w / 2, h * (0.17 + i * 0.21), w * 0.34, c); p.save(); p.translate(w / 2, h * (0.25 + i * 0.21)); p.rotate(PI / 4); p.fillStyle = c; p.fillRect(-4, -4, 8, 8); p.restore(); } });
  const M = {
    five: facade(500, 180, { wall: "#8C86A8", floors: 5, cols: 15, seams: true, balcony: [3, 1, ["#5E7FC0", "#B9A06A", "#7C9C86", "#A86A6A"]] }),
    fiveShop: facade(500, 190, { wall: "#A08C8C", floors: 5, cols: 15, seams: true, shop: true, balcony: [3, 1, ["#4F86B8", "#C9B27C"]] }),
    nine: facade(400, 330, { wall: "#8590BC", floors: 9, cols: 12, seams: true, shop: true, balcony: [4, 1, ["#C8CCE4", "#5B8FD6", "#C8CCE4"]] }),
    tall: facade(230, 480, { wall: "#A7705E", floors: 15, cols: 7, frame: "#F0E2D0", balcony: [3, 1, ["#E9DCC8"]], shop: true }),
    tower: facade(230, 480, { wall: "#2C447F", floors: 18, cols: 9, frame: "#46639F", lit: 0.5 }),
    stalin: facade(460, 200, { wall: "#C9A873", floors: 4, cols: 13, frame: "#FFF3DC", arch: true, shop: true, top: 16 }),
    end5: gable(130, 180, "#8C86A8", "#5F5A86"), end9: gable(170, 330, "#8590BC", "#E8EBFF"), endTall: facade(230, 480, { wall: "#A7705E", floors: 15, cols: 7, frame: "#F0E2D0" }), endStalin: facade(160, 200, { wall: "#C9A873", floors: 4, cols: 4, frame: "#FFF3DC", arch: true, top: 16 }),
    arcade: at.add(460, 130, (p, w, h) => { p.fillStyle = "#F3F0EA"; p.fillRect(0, 0, w, h); for (let i = 0; i < 12; i++) for (const [y, H] of [[14, 42], [70, 56]]) { const x = 10 + i * 37.2; p.fillStyle = "#4C8FD8"; p.beginPath(); p.arc(x + 14, y + 14, 15, PI, 0); p.fill(); p.fillRect(x - 1, y + 14, 30, H - 14); p.fillStyle = pick(LIT); p.beginPath(); p.arc(x + 14, y + 15, 11, PI, 0); p.fill(); p.fillRect(x + 3, y + 15, 22, H - 15); p.fillStyle = "#F3F0EA"; p.fillRect(x + 13, y + 4, 2, H - 4); } p.fillStyle = "#4C8FD8"; p.fillRect(0, 62, w, 3); p.fillRect(0, 3, w, 3); }),
    hall: at.add(300, 170, (p, w, h) => { p.fillStyle = "#18204C"; p.fillRect(0, 0, w, h); for (let x = 0; x < 12; x++) for (let y = 0; y < 5; y++) { p.fillStyle = y === 2 ? "#F1E4C8" : rnd() < 0.75 ? "#FFD98A" : "#C98F4A"; p.fillRect(x * 25 + 2, y * 34 + 3, 21, y === 2 ? 26 : 29); } p.fillStyle = "#6B3B22"; p.fillRect(w / 2 - 42, h - 38, 84, 38); p.fillStyle = "#FFE9B0"; for (const i of [0, 1, 2]) p.fillRect(w / 2 - 36 + i * 25, h - 32, 20, 32); }),
    gov: facade(330, 250, { wall: "#F0ECE2", floors: 7, cols: 15, frame: "#DAD3C4", lit: 0.55, top: 14 }),
    ruler: at.add(220, 60, (p, w, h) => { p.fillStyle = "#23305F"; p.fillRect(0, 0, w, h); for (let i = 0; i < 18; i++) { p.fillStyle = "#FFD98A"; p.fillRect(i * 12.3 + 2, 6, 8, h - 10); } }),
    flag: at.add(300, 180, (p, w, h) => { p.fillStyle = "#E8112D"; p.fillRect(0, 0, w, h); p.translate(w / 2, h / 2); p.fillStyle = "#FFEF00"; for (let i = 0; i < 40; i++) { p.rotate(PI / 20); p.beginPath(); p.moveTo(-3.2, -30); p.lineTo(0, -58); p.lineTo(3.2, -30); p.fill(); } p.beginPath(); p.arc(0, 0, 34, 0, 7); p.fill(); p.strokeStyle = "#E8112D"; p.lineWidth = 3.4; p.beginPath(); p.arc(0, 0, 24, 0, 7); p.stroke(); p.beginPath(); p.arc(0, 0, 23, 0, 7); p.clip(); p.lineWidth = 2.6; for (const r of [0, X]) { p.save(); p.rotate(r + PI / 4); for (const d of [-6, 0, 6]) { p.beginPath(); p.ellipse(0, d + 26, 34, 27, 0, PI, 0); p.stroke(); } p.restore(); } }),
    love: at.add(620, 120, (p, w, h) => { words(p, "БИШКЕК", 385, 64, 104, "#fff", "center", 460); p.fillStyle = "#FF2F4A"; p.beginPath(); p.moveTo(75, 110); p.bezierCurveTo(-20, 50, 30, -12, 75, 34); p.bezierCurveTo(120, -12, 170, 50, 75, 110); p.fill(); }),
    circus: plate(at, 260, 70, "ЦИРК", "", "#C2122E"), bazaar: plate(at, 380, 80, "ОШ БАЗАРЫ", "", "#1E8A5A"),
    bus: at.add(360, 90, (p, w, h) => { p.fillStyle = "#F2F4FF"; p.fillRect(0, 0, w, h); p.fillStyle = "#D7263D"; p.fillRect(0, 52, w, 38); p.fillStyle = "#FFC93C"; p.fillRect(0, 49, w, 4); for (let i = 0; i < 9; i++) { const door = i === 1 || i === 5 || i === 8; p.fillStyle = "#FFE9A8"; p.fillRect(8 + i * 39, 10, 33, door ? 72 : 36); p.fillStyle = "#28305F"; if (door) p.fillRect(23 + i * 39, 10, 3, 72); else { p.beginPath(); p.arc(24 + i * 39, 34, 7, PI, 0); p.fill(); p.fillRect(17 + i * 39, 34, 14, 12); } } }),
    van: at.add(200, 80, (p, w, h) => { p.fillStyle = "#F4F5FF"; p.fillRect(0, 0, w, h); p.fillStyle = "#FFE3A0"; for (let i = 0; i < 4; i++) p.fillRect(10 + i * 46, 12, 40, 26); p.fillStyle = "#2F6BD0"; p.fillRect(0, 48, w, 6); }),
    front: at.add(90, 90, (p, w, h) => { p.fillStyle = "#F2F4FF"; p.fillRect(0, 0, w, h); p.fillStyle = "#2B3A70"; p.fillRect(7, 24, w - 14, 34); p.fillStyle = "#111433"; p.fillRect(14, 5, w - 28, 15); words(p, "4 ЦУМ", w / 2, 13, 11, "#FFC93C"); p.fillStyle = "#FFF6C9"; for (const x of [16, 74]) { p.beginPath(); p.arc(x, 72, 7, 0, 7); p.fill(); } }),
  };
  const signs = [[0.1, "пр. ЧҮЙ", "Площадь Ала-Тоо"], [0.27, "ЖЕҢИШ АЯНТЫ", "Площадь Победы"], [0.44, "ФИЛАРМОНИЯ", "пр. Манаса"], [0.7, "ОШ БАЗАРЫ", "ул. Киевская"], [0.93, "ЦИРК", "ул. Фрунзе"]].map(([f, a, b]) => [f, plate(at, 420, 105, a, b)]);
  const mat = at.material();
  const stand = (parts, x, z, turn = 0, size = 1, up = 0) => { const m = new T.Mesh(tree(parts), mat); m.position.set(x, track.ground(x, z) + up, z); m.rotation.y = turn; m.scale.setScalar(size); scene.add(m); return m; };
  const take = (x, z, r) => busy.push({ x, z, r });

  /* ---------- Площадь Ала-Тоо ---------- */
  const pave = (w, d) => { const out = [box(w, 1.2, d, "#8E8CB8", [0, -0.95, 0])]; for (let x = -w / 2 + 3; x < w / 2; x += 6) out.push(box(0.25, 0.04, d, "#B9B8DC", [x, 0.25, 0])); for (let z = -d / 2 + 3; z < d / 2; z += 6) out.push(box(w, 0.04, 0.25, "#B9B8DC", [0, 0.26, z])); return out; };
  // Исторический музей: белый мраморный куб с огромным проёмом
  const museum = [box(46, 1.2, 30, "#CFCBD8", [0, 0, 0]), box(42, 1, 27, "#E4E0E8", [0, 1.2, 0])];
  for (const s of [-1, 1]) museum.push(box(8, 15, 24, MARBLE, [s * 15, 2.2, 0], undefined, F), box(0.5, 13, 0.3, "#D9D2C6", [s * 13.4, 2.6, 12.1]), box(0.5, 13, 0.3, "#D9D2C6", [s * 16.4, 2.6, 12.1]));
  museum.push(box(38, 5, 24, MARBLE, [0, 16.2, 0], undefined, { flood: 22 }), box(39.2, 0.9, 25.2, SNOW, [0, 21.2, 0]), box(22, 14, 20, GLASS, [0, 2.2, -1]), face(22, 14, M.hall, [0, 2.2, 9.1], 0, G), face(22, 14, M.hall, [0, 2.2, -11.1], PI, G), box(12, 2.4, 6, "#DAD6E2", [0, 22, -3]));
  for (let i = 0; i < 6; i++) museum.push(box(0.8, 14, 0.8, MARBLE, [-9.5 + i * 3.8, 2.2, 10.6], undefined, F), box(0.8, 14, 0.8, MARBLE, [-9.5 + i * 3.8, 2.2, -11.6], undefined, F));
  for (let i = 0; i < 4; i++) museum.push(box(20 - i, 0.4, 1.2, "#E9E6EE", [0, 1.9 - i * 0.45, 13.6 + i * 1.1]));
  stand(pave(76, 42), 30, -70); stand(museum, 34, -58, PI, 0.86, 0.2);
  // Манас на коне
  const rider = (c) => [solid(new T.CapsuleGeometry(1.05, 2.6, 4, 10), c, [0, 3.5, 0], [X, 0, 0]), beam([0, 4, 1.6], [0, 6, 2.9], 1.1, c), beam([0, 6.1, 2.6], [0, 5.3, 4.2], 0.8, c), cone(0.25, 0.7, c, [0, 6.4, 2.7], 5), beam([0, 4, -2], [0, 2.2, -3.2], 0.55, c), ...[[-0.6, 1.6], [0.6, -1.5], [-0.6, -1.5]].map(([x, z]) => tube(0.32, 0.24, 3, c, [x, 0, z], 7)), beam([0.6, 3, 1.7], [0.6, 2, 3], 0.55, c), beam([0.6, 2, 3], [0.6, 0.9, 2.5], 0.4, c), solid(new T.CapsuleGeometry(0.75, 1.4, 4, 10), c, [0, 5.8, -0.3]), ball(0.62, c, [0, 7.6, -0.2]), cone(0.66, 1.3, c, [0, 7.8, -0.2], 8), beam([0.6, 6.4, 0], [2.2, 7, 1.3], 0.42, c), beam([-0.6, 6.4, -0.2], [-1.5, 5.2, 0.8], 0.42, c), solid(new T.ConeGeometry(1.5, 3.6, 6, 1, true), c, [0, 5.4, -1.3], [0.5, 0, 0]), ...[-1, 1].map((s) => beam([s * 0.9, 4.6, 0], [s * 1.2, 2.6, 0.5], 0.5, c))];
  stand([box(9, 0.8, 11, "#8A3A2A", [0, 0, 0], undefined, F), box(5, 11, 6.4, GRANITE, [0, 0.8, 0], undefined, F), box(5.6, 0.7, 7, "#8A3A2A", [0, 11.8, 0]), ...rider(BRONZE).map((g) => g.scale(1.25, 1.25, 1.25).translate(0, 12.5, 0))], 30, -84, PI, 0.78, 0.2);
  // Флагшток и живой флаг
  stand([box(5, 0.9, 5, MARBLE), tube(0.18, 0.42, 34, "#E6E9FA", [0, 0.9, 0], 8, undefined, { flood: 14 }), ball(0.55, GOLD, [0, 35.2, 0], undefined, G), ...[-3.6, 3.6].map((x) => box(1.7, 3.2, 1.7, "#D8E6FF", [x, 0, 1]))], 56, -84, PI, 0.9, 0.2);
  const cloth = new T.PlaneGeometry(13, 7.8, 16, 4).translate(6.5, 0, 0), uv = cloth.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, M.flag[0] + uv.getX(i) * M.flag[2], M.flag[1] + uv.getY(i) * M.flag[3]);
  const flag = new T.Mesh(cloth, new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { t: clock, map: { value: mat.map } }, vertexShader: "uniform float t;varying vec2 u;varying float s;void main(){u=uv;vec3 p=position;float a=p.x*.55-t*4.2;p.z+=sin(a)*p.x*.11;p.y-=p.x*p.x*.012;s=.9+cos(a)*.16;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}", fragmentShader: "uniform sampler2D map;varying vec2 u;varying float s;void main(){gl_FragColor=vec4(texture2D(map,u).rgb*s,1.);\n#include <colorspace_fragment>\n}" }));
  flag.position.set(56, track.ground(56, -84) + 27, -84); flag.rotation.y = -0.35; scene.add(flag);
  stand([box(16.4, 3.9, 0.5, "#2A2F78", [0, 0.4, 0]), box(17, 0.4, 0.9, GOLD, [0, 0, 0]), box(17, 0.3, 0.9, SNOW, [0, 4.3, 0]), face(15, 2.9, M.love, [0, 0.9, 0.3], 0, G), face(15, 2.9, M.love, [0, 0.9, -0.3], PI, G)], 10, -90, PI, 1, 0.25);
  // Фонтаны с подсветкой
  for (const x of [18, 43]) stand([tube(4, 4.2, 0.9, "#D8D6EA", [0, 0, 0], 20), tube(3.5, 3.5, 0.1, "#58C6FF", [0, 0.9, 0], 20, undefined, G), ...Array.from({ length: 9 }, (_, i) => { const a = i * 0.698; return solid(new T.ConeGeometry(0.28, i ? 2.6 : 4.6, 6), i ? "#A9E6FF" : "#FFFFFF", [i ? Math.sin(a) * 2.4 : 0, i ? 2.1 : 3.2, i ? Math.cos(a) * 2.4 : 0], [0, 0, 0], G); })], x, -82, 0, 0.8, 0.2);
  take(32, -65, 40);
  // Аркады напротив площади
  for (const [x, s] of [[2, 1], [60, -1]]) { stand([...house(44, 11, 11, M.arcade, M.arcade, SNOW, F), ...[-1, 1].flatMap((d) => [box(7, 14, 12.6, MARBLE, [d * 20, 0, 0], undefined, F), ...[0, X, PI, -X].map((r, i) => face(i % 2 ? 11 : 5.6, 11, [M.arcade[0], M.arcade[1], M.arcade[2] * (i % 2 ? 0.335 : 0.172), M.arcade[3]], [d * 20 + Math.sin(r) * 3.56, 1, Math.cos(r) * 6.36], r, F)), tube(2.6, 2.8, 2.4, "#4C8FD8", [d * 20, 14, 0], 12), dome(2.7, 3.2, GOLD, [d * 20, 16.4, 0], F), cone(0.2, 1.6, GOLD, [d * 20, 19.4, 0], 6)])], x, -147, 0); for (const d of [-14, 0, 14]) take(x + d, -147, 9); }

  /* ---------- Белый дом ---------- */
  const gov = [box(66, 1.4, 26, "#D8D4DE")];
  gov.push(...house(30, 25, 15, M.gov, M.gov, SNOW, F, [0, 1.4, 0])); for (const s of [-1, 1]) gov.push(...house(13, 18, 14, M.gov, M.gov, SNOW, F, [s * 21, 1.4, 0]), ...house(8, 11, 13, M.gov, M.gov, SNOW, F, [s * 31, 1.4, 0]));
  for (let i = 0; i < 9; i++) gov.push(box(0.8, 25, 1.4, MARBLE, [-14.4 + i * 3.6, 1.4, 8], undefined, F));
  gov.push(box(32, 2.6, 17, MARBLE, [0, 26.4, 0], undefined, { flood: 30 }), box(14, 4, 5, MARBLE, [0, 1.4, 10], undefined, F), ...[0, 1, 2].map((i) => box(18 + i * 3, 0.5, 1.4, "#E9E6EE", [0, 0.9 - i * 0.4, 13.6 + i * 1.3])), tube(0.12, 0.16, 8, "#fff", [0, 29, 0], 6), face(5, 3, M.flag, [2.6, 34, 0], 0, G));
  stand(gov, -78, -154, 0.42, 0.95); for (const d of [-24, -8, 8, 24]) take(-78 + d * 0.91, -154 - d * 0.41, 14);

  /* ---------- Центральная мечеть ---------- */
  const DOME = "#8FA9D9", mosque = [box(40, 1, 40, "#C9CDE6"), box(30, 10, 30, MARBLE, [0, 1, 0], undefined, F), box(24, 5, 24, MARBLE, [0, 11, 0], undefined, { flood: 18 }), tube(9.4, 9.4, 3.2, MARBLE, [0, 16, 0], 20, undefined, { flood: 25 }), dome(9.6, 8.6, DOME, [0, 19.2, 0], { flood: 28 }, 24), tube(0.12, 0.2, 3.4, GOLD, [0, 27.6, 0], 6, undefined, G), ring(0.8, 0.18, GOLD, [0, 31.6, 0], undefined, G)];
  for (const [x, z] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) mosque.push(dome(6, 5, DOME, [x * 9.6, 11, z * 9.6], { flood: 20 }));
  for (const x of [-1, 1]) for (const z of [-1, 1]) { mosque.push(dome(3, 2.8, DOME, [x * 11.4, 11, z * 11.4], { flood: 20 })); mosque.push(box(3.4, 12, 3.4, MARBLE, [x * 17, 1, z * 17], undefined, F), tube(1.15, 1.4, 27, MARBLE, [x * 17, 13, z * 17], 10, undefined, { flood: 34 }), ...[22, 30, 38].map((y) => tube(1.9, 1.4, 0.9, "#FFF3D6", [x * 17, y, z * 17], 10, undefined, G)), cone(1.5, 7, DOME, [x * 17, 40, z * 17], 10), ball(0.35, GOLD, [x * 17, 47.4, z * 17], undefined, G)); }
  for (let i = 0; i < 7; i++) mosque.push(box(1.9, 5.6, 0.3, "#FFD98A", [-10.5 + i * 3.5, 2.6, 15.1], undefined, G), solid(new T.CircleGeometry(0.95, 12), "#FFD98A", [-10.5 + i * 3.5, 8.2, 15.26], undefined, G), box(1.6, 3, 0.3, "#FFD98A", [-10.5 + i * 3.5, 12, 12.1], undefined, G));
  stand(mosque, 186, -96, -X, 1.05); take(186, -96, 32);

  /* ---------- Площадь Победы: три ребра держат тундук ---------- */
  const win = [tube(14, 14.6, 0.7, "#9C99C6", [0, -0.2, 0], 28), tube(10, 10.4, 0.5, "#B7B4DC", [0, 0.5, 0], 28)];
  for (let j = 0; j < 3; j++) { const a = j * 2.094 + 0.5, pt = (t) => { const r = 9.6 * Math.max(0, 1 - t) ** 1.7 + 2.6, y = 21 * t ** 0.85; return [Math.sin(a) * r, y + 0.8, Math.cos(a) * r]; }; for (let i = 0; i < 9; i++) win.push(beam(pt(i / 9), pt((i + 1.12) / 9), 2.1 - i * 0.13, GRANITE, { flood: 14 })); }
  win.push(ring(3.3, 0.55, "#C65A3E", [0, 22, 0], [X, 0, 0], { flood: 40 }, 26), ...[-1.1, 0, 1.1].flatMap((d) => [beam([-3, 22, d], [3, 22, d], 0.22, "#C65A3E", G), beam([d, 22, -3], [d, 22, 3], 0.22, "#C65A3E", G)]));
  win.push(tube(1.8, 2.2, 0.6, "#3A2A4A", [0, 1, 0], 10), cone(0.9, 2.6, "#FF8A1F", [0, 1.6, 0], 7, G), cone(0.5, 1.7, "#FFE98A", [0, 1.6, 0.2], 6, G), solid(new T.CapsuleGeometry(0.6, 2.6, 4, 8), BRONZE, [0, 3, -3.4]), ball(0.5, BRONZE, [0, 5.3, -3.4]), cone(1.2, 3, BRONZE, [0, 1, -3.4], 8));
  stand(win, 92, 13, 0, 1.12); take(92, 13, 19);

  /* ---------- Филармония ---------- */
  const phil = [box(48, 1, 28, "#C9C6DA"), box(40, 6, 20, GLASS, [0, 1, 0]), face(40, 6, M.ruler, [0, 1, 10.1], 0, G), face(40, 6, M.ruler, [0, 1, -10.1], PI, G), box(44, 10, 24, MARBLE, [0, 7, 0], undefined, { flood: 13 }), box(45, 0.9, 25, SNOW, [0, 17, 0]), box(24, 5, 14, MARBLE, [0, 17.6, -3], undefined, { flood: 26 }), box(25, 0.8, 15, SNOW, [0, 22.6, -3])];
  for (const s of [-1, 1]) { for (let i = 0; i < 31; i++) phil.push(box(0.55, 7.4, 0.8, "#FFFDF6", [-21 + i * 1.4, 8.6, s * 12.3], undefined, { flood: 15 })); for (let i = 0; i < 11; i++) phil.push(box(0.9, 6, 0.9, MARBLE, [-20 + i * 4, 1, s * 11.2], undefined, F)); }
  // Манас верхом на высокой каменной колонне
  phil.push(tube(8, 8.4, 0.8, "#A7A4C4", [13, 0, 21], 8), solid(new T.CylinderGeometry(2, 3.4, 22, 4), "#BDB9CC", [13, 11.6, 21], [0, PI / 4, 0], { flood: 16 }), ...rider(BRONZE).map((g) => g.scale(1.25, 1.25, 1.25).translate(13, 22.4, 21)), solid(new T.CylinderGeometry(1, 1.5, 7, 4), "#BDB9CC", [2, 4, 22], [0, PI / 4, 0], F), solid(new T.CapsuleGeometry(0.7, 2.4, 4, 8), BRONZE, [2, 9.2, 22]));
  stand(phil, 64, 82, 0.1, 0.8, 0.1); take(64, 84, 27);

  /* ---------- Цирк ---------- */
  const circ = [tube(21, 22, 1, "#C9C6DA", [0, 0, 0], 28), tube(14, 14, 6, GLASS, [0, 1, 0], 24)];
  for (let i = 0; i < 24; i++) { const a = (i / 24) * PI * 2, s = Math.sin(a), c = Math.cos(a); circ.push(box(2.4, 4.6, 0.3, "#FFD98A", [s * 14.05, 1.6, c * 14.05], [0, a, 0], G), beam([s * 14.8, 1, c * 14.8], [s * 19, 9.6, c * 19], 0.7, MARBLE, F), beam([s * 19, 10.6, c * 19], [s * 2.5, 17, c * 2.5], 0.45, "#E3203C", { flood: 30 }), ball(0.45, i % 2 ? "#FFE14A" : "#FF5C93", [s * 19.3, 10, c * 19.3], undefined, G, 6)); }
  circ.push(tube(19, 15, 3.4, MARBLE, [0, 7, 0], 24, undefined, F), solid(new T.ConeGeometry(19.2, 6.4, 24), SNOW, [0, 13.6, 0]), tube(2.6, 2.9, 2, "#E3203C", [0, 16, 0], 12), cone(3, 3, "#FFC93C", [0, 18, 0], 12, G), face(11, 3, M.circus, [0, 9.6, 19.2], 0, G));
  stand(circ, -138, -92, 1.35, 0.95); take(-138, -92, 25);

  /* ---------- Ошский базар ---------- */
  const mar = ["#FF9A1F", "#FFB64A", "#E3203C", "#8CC63F", "#FFE14A"], stall = (c) => [...[-2.3, 2.3].flatMap((x) => [-1.3, 1.3].map((z) => box(0.14, 3, 0.14, "#D9DCF0", [x, 0, z]))), ...[0, 1, 2, 3, 4].map((i) => box(1.02, 0.14, 3.6, i % 2 ? "#FFFFFF" : c, [-2.04 + i * 1.02, 3 + (i % 2) * 0.02, 0], [0.16, 0, 0])), box(4.6, 1.1, 1.5, "#9A6B45", [0, 0, 0.4]), ...Array.from({ length: 15 }, (_, i) => ball(0.27, mar[Math.floor(i / 3)], [-1.9 + (i % 15) * 0.27, 1.3 + (i % 3) * 0.12, 0.2 + (i % 3) * 0.3], undefined, G, 5)), ball(0.2, "#FFF3C4", [0, 2.6, 0.6], undefined, G, 6)];
  const stalls = [[], []]; for (let i = 0; i < 12; i++) { const x = -114 + (i % 6) * 6.4, z = 12 + Math.floor(i / 6) * 11; if (track.near(x, z).dist > WALL + 5) stalls[i % 2].push({ at: new T.Vector3(x, track.ground(x, z), z), turn: i < 6 ? PI : 0 }); }
  place(tree(stall("#E3203C")), mat, stalls[0]); place(tree(stall("#2F6BD0")), mat, stalls[1]);
  stand([...[-8, 8].flatMap((x) => [box(2.4, 8, 2.4, "#E6D9B8", [x, 0, 0], undefined, F), dome(1.5, 1.8, "#35B0C9", [x, 8, 0], F)]), box(18, 2.4, 1.6, "#E6D9B8", [0, 6, 0], undefined, F), face(14, 2.9, M.bazaar, [0, 6.2, 1], 0, G), face(14, 2.9, M.bazaar, [0, 6.2, -1], PI, G)], -88, 18, X, 0.9); take(-98, 17, 20);

  /* ---------- Парк с колесом обозрения ---------- */
  const wheel = new T.Mesh(tree(wheelParts(K, 17, ["#FF5C93", "#FFD84A", "#3FE0B0", "#6FA8FF"], true)), mat), y0 = track.ground(-6, 16); wheel.position.set(-6, y0 + 21, 16); wheel.rotation.y = 0.5; wheel.rotation.order = "YXZ"; scene.add(wheel); track.wheel = wheel;
  stand([...[-1, 1].flatMap((s) => [-1, 1].map((d) => beam([d * 8, 0, s * 3], [0, 21, s * 2.4], 0.8, "#D8E0FF", F))), box(20, 0.8, 9, "#A9A6D2", [0, -0.3, 0]), box(3, 3, 3, "#E3203C", [7.5, 0.4, 5])], -6, 16, 0.5); take(-6, 16, 22);

  /* ---------- Дома вдоль улиц ---------- */
  const types = [
    { w: 40, d: 11, geo: tree([...house(40, 14, 11, M.five, M.end5, SNOW), ...[-13, 0, 13].map((x) => box(3, 0.3, 1.6, SNOW, [x, 3, 6]))]) },
    { w: 40, d: 11, geo: tree([...house(40, 15, 11, M.fiveShop, M.end5, SNOW), box(41, 0.3, 2, SNOW, [0, 2.7, 6.2])]) },
    { w: 31, d: 13, geo: tree([...house(31, 26, 13, M.nine, M.end9, SNOW), box(5, 2.4, 5, "#7A83AE", [-7, 26.4, 0]), box(5, 2.4, 5, "#7A83AE", [8, 26.4, 0])]) },
    { w: 36, d: 13, geo: tree([...house(36, 16, 13, M.stalin, M.endStalin, SNOW, F), box(38, 1, 15, "#FFF3DC", [0, 15.2, 0], undefined, { flood: 25 }), box(8, 4, 13.6, "#C9A873", [0, 16.6, 0]), box(9, 0.6, 14.4, SNOW, [0, 20.6, 0])]) },
    { w: 18, d: 18, geo: tree([...house(18, 42, 18, M.tall, M.endTall, SNOW), box(11, 4, 11, "#A7705E", [0, 42.6, 0]), box(12, 0.6, 12, SNOW, [0, 46.6, 0]), ...[-1, 1].flatMap((a) => [-1, 1].map((b) => box(0.5, 42, 0.5, "#FFD98A", [a * 9, 0, b * 9], undefined, G)))]) },
    { w: 18, d: 18, geo: tree([...house(18, 48, 18, M.tower, M.tower, "#3A5596"), box(1, 9, 1, "#9FB4E8", [0, 48, 0]), ball(0.7, "#FF3B55", [0, 57.6, 0], undefined, G)]) },
  ];
  const lists = types.map(() => []), fits = (x, z, t, turn, gap) => { const n = Math.max(1, Math.round(t.w / t.d)), out = []; for (let i = 0; i < n; i++) { const s = ((i + 0.5) / n - 0.5) * t.w, px = x + Math.cos(turn) * s, pz = z - Math.sin(turn) * s, r = t.d * 0.62; if (track.near(px, pz).dist < WALL + gap + r || busy.some((b) => Math.hypot(b.x - px, b.z - pz) < b.r + r)) return null; out.push({ x: px, z: pz, r }); } return out; };
  const put = (i, x, z, turn, gap) => { const cells = fits(x, z, types[i], turn, gap); if (!cells) return false; busy.push(...cells); lists[i].push({ at: new T.Vector3(x, track.ground(x, z) - 0.8, z), turn, color: ["#FFFFFF", "#E9E2FF", "#FFEBD9", "#DDE9FF"][Math.floor(rnd() * 4)] }); return true; };
  const order = [1, 3, 0, 1, 2, 3, 4];
  for (const [off, set, gap] of [[24, order, 9], [58, [2, 4, 5, 0, 2, 5], 26], [96, [5, 4, 2, 4], 50]]) for (const side of [1, -1]) for (let k = 0, j = 0; k < N; k += 5) for (let n = 0; n < 2; n++) { const i = set[(j + n * 2) % set.length], lat = side * (off + types[i].d / 2), p = track.point(k, lat), d = D[k], turn = Math.atan2(d.z * side, -d.x * side); if (put(i, p.x, p.z, turn, gap)) { j++; break; } }
  types.forEach((t, i) => place(t.geo, mat, lists[i]));

  /* ---------- Улица: троллейбусы, маршрутки, такси, остановки, фонари, деревья ---------- */
  const wheels = (xs, w, r) => xs.flatMap((z) => [-1, 1].map((s) => tube(r, r, 0.4, "#191A3A", [s * w, r - 0.2, z], 10, [0, 0, X])));
  const trolley = [face(11, 2.8, M.bus, [1.3, 0.6, 0], X), face(11, 2.8, M.bus, [-1.3, 0.6, 0], -X), face(2.6, 2.8, M.front, [0, 0.6, 5.5], 0), face(2.6, 2.8, M.front, [0, 0.6, -5.5], PI), box(2.7, 0.35, 11.1, SNOW, [0, 3.4, 0]), beam([-0.4, 3.8, -1], [-0.6, 6.4, -6.6], 0.1, "#3A3F6A"), beam([0.4, 3.8, -1], [0.6, 6.4, -6.6], 0.1, "#3A3F6A"), ...wheels([-3.4, 3.4], 1.2, 0.55)];
  const van = [face(6.4, 2.1, M.van, [1, 0.5, -0.4], X), face(6.4, 2.1, M.van, [-1, 0.5, -0.4], -X), face(2, 2.1, M.front, [0, 0.5, 2.8]), face(2, 2.1, M.front, [0, 0.5, -3.6], PI), box(2.1, 0.3, 6.5, SNOW, [0, 2.6, -0.4]), box(1.9, 0.9, 1.1, "#F2F4FF", [0, 0.5, 3.3]), ...wheels([-2.4, 2.4], 0.95, 0.42)];
  const taxi = [box(1.9, 0.75, 4.4, "#FFC21A", [0, 0.4, 0]), box(1.7, 0.7, 2.3, "#2B3A70", [0, 1.15, -0.2]), box(1.6, 0.14, 2.1, SNOW, [0, 1.85, -0.2]), box(0.7, 0.3, 0.35, "#FFF6C9", [0, 1.98, 0], undefined, G), ...[-0.65, 0.65].flatMap((x) => [box(0.4, 0.25, 0.1, "#FFF6C9", [x, 0.7, 2.2], undefined, G), box(0.4, 0.2, 0.1, "#FF3B55", [x, 0.7, -2.2], undefined, G)]), ...wheels([-1.4, 1.4], 0.9, 0.38)];
  const stop = [box(6, 0.2, 2.4, "#1F5FC4", [0, 2.8, 0]), box(6, 0.2, 2.5, SNOW, [0, 3, 0]), box(6, 2.6, 0.12, "#9FC7FF", [0, 0.2, -1.1]), box(4, 0.2, 0.7, "#B9793F", [0, 0.7, -0.6]), box(0.14, 3, 0.14, "#C9CEE8", [2.8, 0, 1]), box(0.14, 3, 0.14, "#C9CEE8", [-2.8, 0, 1]), box(1.2, 2, 0.14, "#FFE9A8", [2.2, 0.6, -1], undefined, G)];
  const side = (n, lat, gap, dir) => scatter(n, lat, lat + 1.5, gap).map((o) => { const d = D[o.k], p = ctx.P[o.k], s = Math.sign((o.at.x - p.x) * -d.z + (o.at.z - p.z) * d.x), along = Math.atan2(d.x, d.z); return { ...o, turn: dir === "road" ? Math.atan2(p.x - o.at.x, p.z - o.at.z) : along + (s > 0 ? 0 : PI) }; });
  const lane = WALL + 5.2; for (const [geo, n, gap] of [[trolley, 9, 17], [van, 13, 12], [taxi, 16, 10]]) { const l = side(n, lane, gap); l.forEach((o) => take(o.at.x, o.at.z, 6)); place(tree(geo), mat, l); }
  const stops = side(8, lane + 1, 16, "road"); stops.forEach((o) => take(o.at.x, o.at.z, 5)); place(tree(stop), mat, stops);
  // Голые городские деревья с побелёнными стволами, в снегу и огоньках
  const bare = [tube(0.24, 0.32, 1.6, "#F4F1EA", [0, 0, 0], 7), tube(0.17, 0.24, 2.2, "#6B5570", [0, 1.6, 0], 6)];
  for (let i = 0; i < 8; i++) { const a = i * 2.4, h = 2.8 + (i % 4) * 0.55, r = 1.9 - (i % 4) * 0.2, top = [Math.sin(a) * r, h + 2.4, Math.cos(a) * r]; bare.push(beam([0, h, 0], top, 0.12, i % 3 ? "#6B5570" : "#C9CBEA"), ball(0.34, SNOW, top, [1.5, 0.6, 1.5], undefined, 5)); for (const t of i % 2 ? [0.45] : [0.4, 0.8]) bare.push(ball(0.15, ["#FFE9A8", "#8FD0FF", "#FFC3DA"][i % 3], [top[0] * t, h + 2.4 * t, top[2] * t], undefined, G, 4)); }
  place(tree(bare), mat, scatter(115, WALL + 4, 34, 6).map((o) => ({ ...o, size: 1 + rnd() * 0.5 })));
  place(tree([tube(0.1, 0.16, 7.4, "#5B6399", [0, 0, 0], 6), ...[-1, 1].flatMap((s) => [beam([0, 7.2, 0], [s * 1.7, 7.7, 0], 0.12, "#5B6399"), box(1, 0.2, 0.45, "#FFF0C0", [s * 1.8, 7.55, 0], undefined, G)])]), mat, scatter(46, WALL + 3, WALL + 5, 14));
  // Провода и световые перетяжки со снежинками над улицей
  const over = [], wire = []; for (let k = 16; k < N - 16; k += 4) for (const lat of [-2.6, -1.9, 1.9, 2.6]) { const a = track.point(k, lat, 8.7), b = track.point(k + 4, lat, 8.7); wire.push(beam(a.toArray(), b.toArray(), 0.05, "#4A4F86")); }
  for (let k = 24; k < N - 16; k += 24) { const W = WALL + 1.6, a = track.point(k, -W, 7.4), b = track.point(k, W, 7.4), h = track.heading(k); if (signs.some(([f]) => Math.abs(k - f * N) < 9)) continue; for (let i = 0; i < 16; i++) { const f = (v) => { const p = a.clone().lerp(b, v); p.y += 1.3 - Math.sin(v * PI) * 1; return p; }, p = f((i + 0.5) / 16); over.push(ball(0.13, ["#FFF3C4", "#9FE0FF"][i % 2], p.toArray(), undefined, G, 4)); } for (const lat of [-6, 0, 6]) { const c = track.point(k, lat, 9.4).toArray(); for (let r = 0; r < 3; r++) over.push(solid(new T.BoxGeometry(2.1, 0.16, 0.1), lat ? "#9FE0FF" : "#FFFFFF", c, [0, h, (r * PI) / 3], G)); } }
  scene.add(new T.Mesh(tree(wire), mat), new T.Mesh(tree(over), mat));
  for (const [f, map] of signs) gantry(ctx, K, mat, f, map);

  /* ---------- Даль: огни города, трубы ТЭЦ, телебашня и хребет Ала-Тоо на юге ---------- */
  const south = (a) => { const d = Math.abs(Math.atan2(Math.sin(a - 1.9), Math.cos(a - 1.9))); return clamp(1.75 - d, 0, 1); };
  const skyline = []; for (let i = 0; i < 120; i++) { const a = rnd() * PI * 2, r = 235 + rnd() * 95, t = types[[2, 2, 4, 5, 0][i % 5]]; skyline.push([t, { at: new T.Vector3(Math.sin(a) * r, -1, Math.cos(a) * r), turn: rnd() * 6, size: 0.9 + rnd() * 0.3 }]); }
  for (const t of types) place(t.geo, mat, skyline.filter((s) => s[0] === t).map((s) => s[1]));
  const pipe = (x) => [0, 1, 2, 3, 4, 5].map((i) => tube(2.6 - i * 0.2, 2.8 - i * 0.2, 10, i % 2 ? "#E3203C" : "#F4F1EA", [x, i * 10, 0], 10, undefined, { flood: 60 })).concat(ball(0.8, "#FF3B55", [x, 61, 2], undefined, G), ...[0, 1, 2, 3].map((i) => ball(4 + i * 2.4, "#B9B4E0", [x + i * 7, 66 + i * 6, 0], [1.4, 0.8, 1], undefined, 8)));
  stand([...pipe(0), ...pipe(16), box(50, 14, 20, "#5A5F96", [8, 0, 10])], -190, 175, 2.4);
  stand([...[0, 1, 2, 3].map((i) => tube(1.6 - i * 0.35, 2.2 - i * 0.35, 20, i % 2 ? "#FFFFFF" : "#E3203C", [0, i * 20, 0], 6, undefined, { flood: 70 })), ...[20, 40, 60, 80].map((y) => ball(0.9, "#FF3B55", [0, y, 0], undefined, G))], 225, 120);
  mountains(scene, { high: (a) => south(a) * 215, dist: () => 350, rock: "#4A4C94", cap: "#D5DBFF", foot: "#4A478C", haze: "#5B4796", snow: 0.3, fade: 0.2, seed: 3 });
  return { elka: { x: -14, z: -74, size: 0.8 } };
}
