// Набор деталей для окружения трасс: фигуры с готовым светом, рисованные фасады, горы, вывески.
import * as T from "../vendor/three.js";

const X = Math.PI / 2, m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), one = new T.Vector3(1, 1, 1);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;

/* Шум для гор и скал */
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
export const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v); };
const ridge = (x, y) => { let s = 0, a = 0.6; for (let i = 0; i < 3; i++) { s += a * (1 - Math.abs(noise(x, y) * 2 - 1)) ** 1.6; x = x * 2.03 + 5.2; y = y * 2.03 + 1.3; a *= 0.45; } return s; };

/* Одна картинка на всю карту: фасады, вывески, флаг. Меньше картинок — быстрее на планшете. */
export class Atlas {
  constructor(size) { this.size = size; this.c = document.createElement("canvas"); this.c.width = this.c.height = size; this.p = this.c.getContext("2d"); this.p.fillStyle = "#fff"; this.p.fillRect(0, 0, 16, 16); this.x = 20; this.y = 0; this.row = 20; this.plain = [8 / size, 1 - 8 / size, 0, 0]; }
  add(w, h, draw) {
    if (this.x + w > this.size) { this.x = 0; this.y += this.row + 4; this.row = 0; }
    const { p, x, y, size } = this; p.save(); p.translate(x, y); p.beginPath(); p.rect(0, 0, w, h); p.clip(); draw(p, w, h); p.restore();
    this.x += w + 4; this.row = Math.max(this.row, h);
    return [(x + 1) / size, 1 - (y + h - 1) / size, (w - 2) / size, (h - 2) / size];
  }
  material() { const t = new T.CanvasTexture(this.c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return new T.MeshBasicMaterial({ map: t, vertexColors: true, side: T.DoubleSide, alphaTest: 0.5 }); }
}
export const words = (p, text, x, y, size, color = "#fff", align = "center", max) => { p.font = `900 ${size}px "Arial Black", Arial, sans-serif`; p.textAlign = align; p.textBaseline = "middle"; p.fillStyle = color; p.fillText(text, x, y, max); };

/* Фигуры. Свет сразу записан в цвет вершин, поэтому лампы на сцене для них не нужны.
   Точка [x, y, z] — середина низа фигуры. */
export function kit(atlas, day) {
  const sun = new T.Vector3(-0.52, 0.78, 0.35).normalize(), tint = day ? [1.02, 1, 0.97] : [0.8, 0.82, 1.02], shade = day ? [0.66, 0.42] : [0.55, 0.36], c = new T.Color();
  // paint — цвет или функция от высоты грани; o.glow — светится само, o.flood — подсветка прожекторами снизу
  const solid = (geo, paint, at = [0, 0, 0], rot = [0, 0, 0], o = {}) => {
    const g = geo.index ? geo.toNonIndexed() : geo, uv = g.attributes.uv, [u, v, w, h] = o.map || atlas.plain;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u + uv.getX(i) * w, v + uv.getY(i) * h);
    g.applyMatrix4(m4.compose(new T.Vector3(...at), q.setFromEuler(e.set(...rot)), one));
    if (o.flat) g.computeVertexNormals();
    const P = g.attributes.position, N = g.attributes.normal, col = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) {
      const f = i - (i % 3); if (typeof paint === "function") c.set(paint((P.getY(f) + P.getY(f + 1) + P.getY(f + 2)) / 3, f)); else c.set(paint);
      const k = o.glow ? 1 : shade[0] + shade[1] * Math.max(0, N.getX(i) * sun.x + N.getY(i) * sun.y + N.getZ(i) * sun.z);
      const l = o.flood ? 0.5 * Math.exp(-Math.max(0, P.getY(i)) / o.flood) * (1 - Math.abs(N.getY(i)) * 0.6) : 0;
      const t = o.glow ? [1, 1, 1] : tint;
      col[i * 3] = c.r * (k * t[0] + l * 1.25); col[i * 3 + 1] = c.g * (k * t[1] + l); col[i * 3 + 2] = c.b * (k * t[2] + l * 0.62);
    }
    g.setAttribute("color", new T.BufferAttribute(col, 3)); g.deleteAttribute("normal");
    return g;
  };
  const box = (w, h, d, color, [x, y, z] = [0, 0, 0], rot, o) => solid(new T.BoxGeometry(w, h, d), color, [x, y + h / 2, z], rot, o);
  const tube = (top, bottom, h, color, [x, y, z] = [0, 0, 0], n = 12, rot, o) => solid(new T.CylinderGeometry(top, bottom, h, n), color, [x, y + h / 2, z], rot, o);
  const cone = (r, h, color, [x, y, z] = [0, 0, 0], n = 12, o) => solid(new T.ConeGeometry(r, h, n), color, [x, y + h / 2, z], undefined, o);
  const ball = (r, color, at, [sx, sy, sz] = [1, 1, 1], o, n = 10) => solid((n < 6 ? new T.IcosahedronGeometry(r, 0) : new T.SphereGeometry(r, n, Math.ceil(n * 0.7))).applyMatrix4(new T.Matrix4().makeScale(sx, sy, sz)), color, at, undefined, o);
  const dome = (r, h, color, at, o, n = 18) => solid(new T.SphereGeometry(1, n, 7, 0, Math.PI * 2, 0, X).applyMatrix4(new T.Matrix4().makeScale(r, h, r)), color, at, undefined, o);
  const ring = (R, r, color, at, rot, o, n = 20) => solid(new T.TorusGeometry(R, r, 6, n), color, at, rot, o);
  const face = (w, h, map, [x, y, z] = [0, 0, 0], turn = 0, o = {}, color = "#fff") => solid(new T.PlaneGeometry(w, h), color, [x, y + h / 2, z], [0, turn, 0], { ...o, map });
  // Балка между двумя точками
  const beam = (a, b, w, color, o) => { const A = new T.Vector3(...a), d = new T.Vector3(...b).sub(A), l = d.length(), g = new T.BoxGeometry(w, l, w); d.normalize(); const M = new T.Matrix4().compose(A.addScaledVector(d, l / 2), new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d), one); return solid(g.applyMatrix4(M), color, undefined, undefined, o); };
  // Дом: фасад, торцы и крыша
  const house = (w, h, d, front, side, roof, o = {}, [x, y, z] = [0, 0, 0], tone = "#fff") => [
    face(w, h, front, [x, y, z + d / 2], 0, o, tone), face(w, h, front, [x, y, z - d / 2], Math.PI, o, tone), face(d, h, side, [x + w / 2, y, z], X, o, tone), face(d, h, side, [x - w / 2, y, z], -X, o, tone), box(w + 0.8, 0.7, d + 0.8, roof, [x, y + h, z])];
  // Скала: слоистый камень
  const cliff = (w, h, d, layers, seed) => {
    const g = new T.SphereGeometry(1, 13, 11, 0, Math.PI * 2, 0, X * 1.12), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = 0.72 + 0.5 * noise(Math.cos(a) * 1.9 + seed * 7, Math.sin(a) * 1.9 + y * 0.8) + 0.12 * Math.sin(y * 16 + seed); p.setXYZ(i, x * k * w, Math.sign(y) * Math.abs(y) ** 0.8 * h * (0.8 + 0.4 * noise(x * 3 + seed, z * 3)), z * k * d); }
    const flat = g.toNonIndexed(); flat.computeVertexNormals();
    return solid(flat, (y, f) => layers[Math.floor((y / h) * 9 + hash(f, seed) * 0.7 + 20) % layers.length]);
  };
  const tree = (list) => T.mergeGeometries(list);
  return { solid, box, tube, cone, ball, dome, ring, face, beam, house, cliff, tree };
}

/* Общие предметы */
export const wheelParts = (K, R, tones, glow) => { // колесо обозрения, ось смотрит на зрителя
  const { ring, beam, ball, tube } = K, out = [ring(R, 0.28, "#FFFFFF", [0, 0, 1.2], [0, 0, 0], { glow }, 40), ring(R, 0.28, "#FFFFFF", [0, 0, -1.2], [0, 0, 0], { glow }, 40), ring(R * 0.55, 0.16, tones[1], [0, 0, 0], [0, 0, 0], { glow }, 30), tube(1.3, 1.3, 4, tones[0], [0, -2, 0], 12, [X, 0, 0])];
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, c = Math.cos(a) * R, s = Math.sin(a) * R; out.push(beam([0, 0, 0], [c, s, 0], 0.22, tones[i % tones.length], { glow }), ball(1.5, tones[(i + 2) % tones.length], [c * 1.07, s * 1.07, 0], [1, 1, 1], { glow: glow && i % 2 === 0 })); }
  return out;
};
export const carpet = (at) => at.add(120, 80, (p, w, h) => { p.fillStyle = "#C2122E"; p.fillRect(0, 0, w, h); p.strokeStyle = "#FFC93C"; p.lineWidth = 5; p.strokeRect(6, 6, w - 12, h - 12); p.fillStyle = "#1F3F9E"; for (const x of [32, 60, 88]) { p.save(); p.translate(x, h / 2); p.rotate(Math.PI / 4); p.fillRect(-12, -12, 24, 24); p.fillStyle = "#fff"; p.fillRect(-5, -5, 10, 10); p.fillStyle = "#1F3F9E"; p.restore(); } });
export const yurtParts = ({ tube, dome, ring, beam, box, face }, map) => [tube(3.4, 3.5, 2.6, "#FFF8E8", [0, 0, 0], 20), tube(3.53, 3.55, 0.5, "#E3203C", [0, 2.1, 0], 20), tube(3.55, 3.57, 0.16, "#FFC93C", [0, 1.8, 0], 20), tube(0.9, 3.6, 2, "#F3E6CC", [0, 2.6, 0], 20), dome(0.95, 0.5, "#D9C7A0", [0, 4.6, 0]), ring(0.85, 0.13, "#E3203C", [0, 4.75, 0], [X, 0, 0]), ...Array.from({ length: 10 }, (_, i) => { const a = i * 0.628; return beam([Math.sin(a) * 3.62, 2.6, Math.cos(a) * 3.62], [Math.sin(a) * 0.95, 4.66, Math.cos(a) * 0.95], 0.1, "#E3203C"); }), box(1.7, 2.2, 0.3, "#A8651F", [0, 0, 3.4]), face(1.3, 1.9, map, [0, 0.1, 3.58]), face(2.2, 1.5, map, [3.5, 0.5, 0.6], X)];
export const horseParts = ({ solid, beam, tube, cone }, c, m) => [solid(new T.CapsuleGeometry(0.62, 1.5, 4, 9), c, [0, 1.75, 0], [X, 0, 0]), beam([0, 1.9, 0.9], [0, 3.1, 1.7], 0.5, c), beam([0, 3.15, 1.5], [0, 2.7, 2.5], 0.36, c), beam([0, 2.2, 0.75], [0, 3.4, 1.5], 0.24, m), beam([0, 2, -1.2], [0, 0.8, -1.7], 0.24, m), ...[-0.35, 0.35].flatMap((x) => [0.9, -0.95].map((z) => tube(0.15, 0.11, 1.4, c, [x, 0, z], 6))), ...[-0.13, 0.13].map((x) => cone(0.09, 0.3, c, [x, 3.3, 1.55], 4))];
export const plate = (atlas, w, h, big, small, bg = "#1F5FC4") => atlas.add(w, h, (p) => { p.fillStyle = "#fff"; p.fillRect(0, 0, w, h); p.fillStyle = bg; p.fillRect(6, 6, w - 12, h - 12); words(p, big, w / 2, small ? h * 0.37 : h / 2, h * (small ? 0.4 : 0.52), "#fff", "center", w - 36); if (small) words(p, small, w / 2, h * 0.75, h * 0.23, "#fff", "center", w - 36); });
// Щит с названием над дорогой
export function gantry(ctx, K, mat, f, map) {
  const { track, scene, HALF, WALL } = ctx, k = Math.round(f * track.N) % track.N, W = WALL + 1.1, m = new T.Mesh(K.tree([...[-W, W].map((x) => K.box(0.55, 10.6, 0.55, "#8D95AC", [x, -1.2, 0])), K.box(W * 2, 0.4, 0.4, "#8D95AC", [0, 9.2, 0]), K.box(W * 2, 0.4, 0.4, "#8D95AC", [0, 7.6, 0]), K.box(13, 3.25, 0.3, "#7C849C", [0, 6.8, -0.12]), K.face(13, 3.25, map, [0, 6.8, -0.32], Math.PI, { glow: true })]), mat);
  m.position.copy(track.point(k, 0)); m.rotation.y = track.heading(k); scene.add(m);
}

/* Горный хребет вокруг карты. high(угол) — высота, dist(угол) — как далеко стоит */
export function mountains(scene, { high, dist = () => 350, rock, cap, foot, haze, snow = 0.42, fade = 0.25, seed = 1 }) {
  const A = 210, R = 10, pos = [], col = [], H = [], c = new T.Color(), tones = [new T.Color(rock), new T.Color(rock).multiplyScalar(0.82), new T.Color(cap), new T.Color(foot)], fog = new T.Color(haze);
  const at = (i, j) => { const a = ((i % A) / A) * Math.PI * 2, t = j / R, r = dist(a) + t * 185 + (j ? (hash(i % A, j) - 0.5) * 11 : 0), x = Math.sin(a) * r, z = Math.cos(a) * r, h = high(a); return [x, -12 + h * (t ** 1.2 * 0.42 + t ** 0.8 * 0.68 * ridge(x * 0.0098 + seed, z * 0.0098)) + 10 * t, z, h]; };
  for (let i = 0; i <= A; i++) H.push(Array.from({ length: R + 1 }, (_, j) => at(i, j)));
  for (let i = 0; i < A; i++) for (let j = 0; j < R; j++) for (const tri of [[H[i][j], H[i + 1][j], H[i][j + 1]], [H[i + 1][j], H[i + 1][j + 1], H[i][j + 1]]]) {
    if (tri[0][3] < 6) continue;
    const y = (tri[0][1] + tri[1][1] + tri[2][1]) / 3, n = hash(i * 3 + j, tri[2][1]);
    c.copy(y > tri[0][3] * (snow + n * 0.16) ? tones[2] : y < tri[0][3] * 0.1 + 3 ? tones[3] : tones[n > 0.5 ? 1 : 0]).lerp(fog, fade);
    for (const v of tri) { pos.push(v[0], v[1], v[2]); col.push(c.r, c.g, c.b); }
  }
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("color", new T.BufferAttribute(new Float32Array(col), 3)); g.computeVertexNormals();
  scene.add(new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true, fog: false, side: T.DoubleSide })));
}
