// Карты и гонщики собираются из простых фигур, файлов моделей нет.
import * as T from "../vendor/three.js";
import { RACERS } from "./cast.js";

const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler();
// Покрасить фигуру и поставить на место: [x, y, z], поворот, масштаб.
export function part(geo, color, at = [0, 0, 0], rot = [0, 0, 0], size = [1, 1, 1]) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.deleteAttribute("uv");
  m4.compose(new T.Vector3(...at), q.setFromEuler(e.set(...rot)), new T.Vector3(...size));
  g.applyMatrix4(m4);
  const c = new T.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new T.BufferAttribute(a, 3));
  return g;
}
export const merge = (list) => T.mergeGeometries(list);
const box = (w, h, d, r = 0.12) => new T.RoundedBoxGeometry(w, h, d, 3, r);
const ball = (r, a = 20, b = 14) => new T.SphereGeometry(r, a, b);
const tube = (r1, r2, h, n = 16) => new T.CylinderGeometry(r1, r2, h, n);
const cone = (r, h, n = 14) => new T.ConeGeometry(r, h, n);
const ring = (R, r, n = 20) => new T.TorusGeometry(R, r, 8, n);
const X = Math.PI / 2;
const dark = (c, k) => new T.Color(c).multiplyScalar(k);

export const HEAD = { y: 1.72, z: -0.28, r: 0.56 };
const glossy = new T.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: 0x444444 });
const soft = new T.MeshLambertMaterial({ vertexColors: true });

/* ---------- Головы: центр в нуле, лицо смотрит на +z ---------- */
const R = HEAD.r, SKIN = "#F7CFA8", INK = "#2A1140";
const eyes = (y = 0.06, dx = 0.19, s = 0.075) => [-dx, dx].flatMap((x) => [
  part(ball(s, 12, 8), INK, [x, y, R * 0.88], [0, 0, 0], [1, 1.35, 0.6]), part(ball(s * 0.35, 8, 6), "#fff", [x + 0.025, y + 0.05, R * 0.97])]);
const cheeks = (c = "#FF9C9C") => [-0.32, 0.32].map((x) => part(ball(0.09, 10, 8), c, [x, -0.1, R * 0.76], [0, 0, 0], [1, 0.7, 0.4]));
const smile = (y = -0.2, c = INK) => part(new T.TorusGeometry(0.13, 0.025, 6, 12, Math.PI), c, [0, y, R * 0.9], [0.25, 0, Math.PI]);
const hatSanta = (c) => [part(cone(0.52, 0.85, 18), c, [0, 0.72, -0.1], [-0.25, 0, 0]), part(ring(0.5, 0.12), "#fff", [0, 0.32, -0.02], [X - 0.12, 0, 0]), part(ball(0.14), "#fff", [0, 1.14, -0.24])];

// [всегда видно, только без фото]
const HEADS = {
  ded: () => [[part(ball(R), SKIN), ...hatSanta("#E3203C"), ...[-0.42, 0.42].map((x) => part(ball(0.2), "#fff", [x, -0.08, 0.05])),
    part(ball(0.36), "#fff", [0, -0.5, 0.28], [0, 0, 0], [1.1, 0.8, 0.75])],
  [...eyes(), ...cheeks(), part(ball(0.1), "#F0A58A", [0, -0.05, R + 0.02]), ...[-0.13, 0.13].map((x) => part(ball(0.15), "#fff", [x, -0.18, R * 0.86], [0, 0, x * 2], [1.25, 0.6, 0.6])), part(ball(0.4), "#fff", [0, -0.42, 0.3], [0, 0, 0], [1.05, 0.7, 0.8])]],
  sneg: () => [[part(ball(R), SKIN), part(ball(R * 1.07, 20, 12), "#F5D36B", [0, 0.05, -0.1]), part(tube(0.42, 0.5, 0.32, 20), "#2F8FE8", [0, 0.56, -0.05]), part(ball(0.42), "#2F8FE8", [0, 0.7, -0.05], [0, 0, 0], [1, 0.6, 1]), part(ring(0.5, 0.1), "#fff", [0, 0.38, -0.03], [X - 0.08, 0, 0]),
    ...[-0.5, 0.5].flatMap((x) => [0, 1, 2].map((i) => part(ball(0.14 - i * 0.012), "#F5D36B", [x, -0.28 - i * 0.2, 0.08]))), ...[-0.5, 0.5].map((x) => part(ball(0.09), "#E3203C", [x, -0.84, 0.08]))],
  [...eyes(), ...cheeks(), smile(-0.18, "#C2375A"), part(ball(0.05), "#EEB28F", [0, -0.03, R])]],
  snow: () => [[part(ball(R * 1.04), "#FFFFFF"), part(tube(0.34, 0.4, 0.42, 18), "#2A1140", [0, 0.7, -0.05], [-0.08, 0, 0.1]), part(tube(0.62, 0.62, 0.07, 22), "#2A1140", [0, 0.49, -0.03], [-0.08, 0, 0.1]), part(tube(0.405, 0.42, 0.12, 18), "#E3203C", [0, 0.57, -0.04], [-0.08, 0, 0.1])],
  [...eyes(0.1), part(cone(0.1, 0.55, 10), "#FF8A1F", [0, -0.05, R + 0.22], [X, 0, 0]), ...[-2, -1, 0, 1, 2].map((i) => part(ball(0.04, 8, 6), INK, [i * 0.1, -0.29 + i * i * 0.022, R * 0.93]))]],
  bars: () => [[part(ball(R), "#E9EDF5"), ...[-0.36, 0.36].flatMap((x) => [part(ball(0.2), "#C9D0DF", [x, 0.46, -0.05], [0, 0, 0], [1, 1, 0.6]), part(ball(0.12), "#FFB3C6", [x, 0.47, 0.04], [0, 0, 0], [1, 1, 0.5])]),
    ...[[0, 0.55, 0.05], [-0.22, 0.5, -0.2], [0.22, 0.5, -0.2], [-0.5, 0.05, -0.15], [0.5, 0.05, -0.15], [0, 0.35, -0.45], [-0.3, 0.1, -0.46], [0.3, 0.1, -0.46]].map((p) => part(ball(0.085, 8, 6), "#6B7488", p, [0, 0, 0], [1, 1, 1]))],
  [...eyes(0.1), ...[-0.11, 0.11].map((x) => part(ball(0.17), "#fff", [x, -0.17, R * 0.8], [0, 0, 0], [1, 0.8, 0.8])), part(ball(0.075), "#FF7F9F", [0, -0.05, R + 0.03], [0, 0, 0], [1.3, 0.8, 0.8])]],
  fox: () => [[part(ball(R), "#FF8A2B"), ...[-0.34, 0.34].flatMap((x) => [part(cone(0.23, 0.5, 10), "#FF8A2B", [x, 0.56, -0.05], [0, 0, -x * 0.7]), part(cone(0.13, 0.3, 10), "#2A1140", [x * 1.06, 0.72, -0.03], [0, 0, -x * 0.7])]),
    ...[-0.4, 0.4].map((x) => part(ball(0.25), "#FFF3E0", [x, -0.2, 0.18], [0, 0, 0], [0.8, 0.9, 1]))],
  [...eyes(0.08), part(cone(0.27, 0.5, 14), "#FFF3E0", [0, -0.15, R * 0.98], [X, 0, 0]), part(ball(0.085), INK, [0, -0.13, R + 0.24])]],
  batyr: () => [[part(ball(R), "#EDBB8C"), part(tube(0.17, 0.55, 0.72, 4), "#FFFFFF", [0, 0.72, -0.04], [0, Math.PI / 4, 0]), part(tube(0.6, 0.6, 0.13, 20), "#2A1140", [0, 0.36, -0.02], [-0.06, 0, 0]),
    ...[-1, 1].flatMap((d) => [part(box(0.07, 0.72, 0.04, 0.01), "#E3203C", [0, 0.72, d * 0.265 - 0.04], [d * -0.36, 0, 0]), part(box(0.04, 0.72, 0.07, 0.01), "#E3203C", [d * 0.265, 0.72, -0.04], [0, 0, d * 0.36])]), part(ball(0.07), "#E3203C", [0, 1.1, -0.04]), part(ball(R * 1.02, 18, 10), "#2B1B1B", [0, 0.02, -0.07])],
  [...eyes(0.05), ...cheeks("#E8897A"), ...[-0.19, 0.19].map((x) => part(box(0.2, 0.05, 0.05, 0.02), "#2B1B1B", [x, 0.22, R * 0.88], [0, 0, x * -0.8])), smile(-0.2), part(ball(0.06), "#DFA473", [0, -0.04, R])]],
  deer: () => [[part(ball(R), "#B97845"), ...[-1, 1].flatMap((s) => [part(ball(0.16), "#A5673A", [s * 0.58, 0.22, -0.08], [0, 0, s * -0.4], [1.4, 0.7, 0.5]), part(tube(0.05, 0.065, 0.75, 8), "#FFE2B8", [s * 0.34, 0.8, -0.08], [0, 0, s * -0.38]), part(tube(0.04, 0.05, 0.36, 8), "#FFE2B8", [s * 0.6, 0.88, -0.08], [0, 0, s * -1.2]), part(tube(0.04, 0.05, 0.3, 8), "#FFE2B8", [s * 0.33, 1.08, -0.08], [0, 0, s * 0.45])]),
    part(ring(0.5, 0.035), "#2443D6", [0, 0.3, 0], [X, 0, 0])],
  [...eyes(0.1), part(ball(0.3), "#E9C196", [0, -0.2, R * 0.72], [0, 0, 0], [1, 0.8, 0.9]), part(ball(0.14), "#FF2F45", [0, -0.08, R + 0.17])]],
  mandarin: () => [[part(ball(R * 1.12, 22, 16), "#FF9A1F", [0, 0, 0], [0, 0, 0], [1.06, 0.94, 1.02]), part(tube(0.04, 0.05, 0.22, 8), "#6B4A2B", [0, 0.6, 0]), part(ball(0.24), "#2F9E4F", [0.24, 0.66, 0], [0, 0.3, 0.35], [1.15, 0.22, 0.6]), part(ball(0.2), "#3DB85F", [-0.2, 0.65, -0.05], [0, -0.4, -0.3], [1.1, 0.22, 0.6])],
  [...eyes(0.08, 0.2, 0.085).map((g) => g.translate(0, 0, 0.09)), ...cheeks("#FF6B4A").map((g) => g.translate(0, 0, 0.09)), smile(-0.16).translate(0, 0, 0.08)]],
};
const SUIT = { ded: "#E3203C", sneg: "#2F8FE8", snow: "#FFFFFF", bars: "#C9D0DF", fox: "#E5701A", batyr: "#7A1F3D", deer: "#A5673A", mandarin: "#2F9E4F" };

/* ---------- Карт ---------- */
function body(color, suit) {
  const lo = dark(color, 0.62), metal = "#C9CEDD", black = "#241736";
  return merge([
    part(box(1.25, 0.3, 2.5), color, [0, 0.42, 0.05]),
    part(box(1.05, 0.34, 0.95, 0.16), color, [0, 0.6, 1.0], [0.16, 0, 0]),
    part(box(0.34, 0.06, 1.2, 0.03), "#fff", [0, 0.79, 0.98], [0.16, 0, 0]),
    part(box(1.75, 0.16, 0.42, 0.08), "#fff", [0, 0.33, 1.5]),
    ...[-0.82, 0.82].map((x) => part(box(0.42, 0.36, 1.15, 0.15), lo, [x, 0.46, 0.02])),
    ...[-0.38, 0.38].map((x) => part(ball(0.13), "#FFF3B0", [x, 0.6, 1.47], [0, 0, 0], [1, 1, 0.5])),
    part(box(0.95, 0.85, 0.24, 0.11), black, [0, 0.95, -0.78], [-0.14, 0, 0]),
    part(box(1.05, 0.4, 0.55, 0.12), lo, [0, 0.62, -1.08]),
    ...[-0.52, 0.52].flatMap((x) => [part(tube(0.12, 0.15, 0.5), metal, [x, 0.62, -1.42], [X - 0.25, 0, 0]), part(tube(0.08, 0.08, 0.04), black, [x, 0.68, -1.67], [X - 0.25, 0, 0])]),
    ...[-0.62, 0.62].map((x) => part(box(0.08, 0.6, 0.3, 0.03), black, [x, 0.95, -1.25])),
    part(box(1.75, 0.09, 0.5, 0.04), color, [0, 1.27, -1.27], [0.12, 0, 0]),
    part(ring(0.21, 0.045), black, [0, 0.98, 0.42], [-0.95, 0, 0]), part(tube(0.04, 0.04, 0.5), black, [0, 0.83, 0.6], [-0.95, 0, 0]),
    // Водитель
    part(new T.CapsuleGeometry(0.36, 0.36, 6, 14), suit, [0, 0.96, -0.38]),
    ...[-1, 1].flatMap((s) => [part(new T.CapsuleGeometry(0.11, 0.42, 4, 8), suit, [s * 0.35, 1.06, 0.02], [1.25, s * -0.42, 0]), part(ball(0.13), "#fff", [s * 0.2, 1.03, 0.36])]),
    part(ring(0.29, 0.1), "#FFC21A", [0, 1.27, -0.34], [X, 0, 0]),
  ]);
}
const wheelGeo = (r, w) => merge([part(tube(r, r, w, 18), "#241736", [0, 0, 0], [0, 0, X]), part(tube(r * 0.55, r * 0.55, w + 0.04, 12), "#FFF8E8", [0, 0, 0], [0, 0, X]), part(box(w + 0.06, r * 0.9, r * 0.22, 0.03), "#C9CEDD"), part(box(w + 0.06, r * 0.22, r * 0.9, 0.03), "#C9CEDD")]);
let wheels;

// Фото ложится на переднюю часть головы, как маска.
function maskTexture(img) {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const p = c.getContext("2d");
  p.filter = "blur(5px)"; p.beginPath(); p.ellipse(128, 128, 112, 116, 0, 0, 7); p.fill(); p.filter = "none";
  // Safari не умеет размывать на холсте: там край просто ровный.
  p.globalCompositeOperation = "source-in"; p.drawImage(img, 0, 0, 256, 256);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const round = (img, color) => {
  const c = document.createElement("canvas"); c.width = c.height = 192;
  const p = c.getContext("2d");
  p.fillStyle = color; p.beginPath(); p.arc(96, 96, 95, 0, 7); p.fill();
  p.save(); p.beginPath(); p.arc(96, 96, 82, 0, 7); p.fillStyle = "#fff"; p.fill(); p.clip(); if (img) p.drawImage(img, 14, 14, 164, 164); p.restore();
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  return t;
};

export function makeKart(char, photo) {
  const info = RACERS.find((r) => r.id === char), root = new T.Group(), tilt = new T.Group();
  root.add(tilt);
  tilt.add(new T.Mesh(body(info.color, SUIT[char]), glossy));
  wheels ??= [wheelGeo(0.33, 0.3), wheelGeo(0.42, 0.4)];
  const axles = [[-0.8, 0.33, 0.95, 0], [0.8, 0.33, 0.95, 0], [-0.86, 0.42, -0.88, 1], [0.86, 0.42, -0.88, 1]].map(([x, y, z, k]) => {
    const turn = new T.Group(), w = new T.Mesh(wheels[k], soft);
    turn.position.set(x, y, z); turn.add(w); root.add(turn);
    return { turn, spin: w, front: !k, r: k ? 0.42 : 0.33 };
  });
  const head = new T.Group(); head.position.set(0, HEAD.y, HEAD.z); tilt.add(head);
  const [base, features] = HEADS[char]();
  head.add(new T.Mesh(merge(photo ? base : [...base, ...features]), soft));
  if (photo) {
    const r = R * (char === "mandarin" ? 1.2 : 1.12), w = 1.75, t = 1.75;
    const g = new T.SphereGeometry(r, 24, 20, X - w / 2, w, X - t / 2 + 0.04, t);
    const mask = new T.Mesh(g, new T.MeshBasicMaterial({ map: maskTexture(photo), transparent: true, depthWrite: false }));
    mask.position.z = -0.02;
    head.add(mask);
    const plate = new T.Mesh(new T.CircleGeometry(0.4, 24), new T.MeshBasicMaterial({ map: round(photo, "#FFFFFF"), transparent: true }));
    plate.rotation.set(-0.1, Math.PI, 0); plate.position.set(0, 0.92, -1.42); tilt.add(plate);
  }
  const shade = new T.Mesh(shadowGeo, shadowMat); shade.position.y = 0.06; shade.renderOrder = 1; root.add(shade);
  const bubble = new T.Mesh(bubbleGeo, bubbleMat); bubble.position.y = 1; bubble.visible = false; root.add(bubble);
  return { root, tilt, head, axles, bubble, shade };
}
const shadowGeo = new T.PlaneGeometry(3.4, 4.4).rotateX(-X);
const shadowMat = (() => {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const p = c.getContext("2d"), g = p.createRadialGradient(32, 32, 6, 32, 32, 32);
  g.addColorStop(0, "rgba(25,15,60,.55)"); g.addColorStop(1, "rgba(25,15,60,0)"); p.fillStyle = g; p.fillRect(0, 0, 64, 64);
  return new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
})();
const bubbleGeo = new T.SphereGeometry(2.05, 20, 14);
const bubbleMat = new T.MeshPhongMaterial({ color: "#7CF0C0", transparent: true, opacity: 0.28, shininess: 120, specular: 0xffffff, depthWrite: false });

export function light(scene, day = true) {
  scene.add(new T.HemisphereLight(day ? "#FFFFFF" : "#A9B4FF", day ? "#B9A6E0" : "#5B4B9A", day ? 2.3 : 2));
  const sun = new T.DirectionalLight(day ? "#FFF2D6" : "#FFE0F0", day ? 2.2 : 1.3); sun.position.set(-60, 90, 40); scene.add(sun);
}
