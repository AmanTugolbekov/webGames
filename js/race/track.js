// Трассы: дорога по замкнутой кривой, вокруг неё рельеф и украшения.
import * as T from "../vendor/three.js";
import { part, merge, light } from "./models.js";

const X = Math.PI / 2, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const random = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

// Точки: [x, z, высота]. pads, rows, ramps — доли круга.
export const TRACKS = [
  { id: "alatoo", name: "Горы Ала-Тоо", note: "Снег, юрты и длинные виражи", day: true, seed: 7,
    points: [[0, -118, 0], [58, -122, 1], [112, -98, 5], [128, -44, 9], [92, -8, 10], [104, 42, 7], [142, 84, 4], [112, 132, 2], [48, 128, 5], [22, 84, 9], [-20, 62, 10], [-66, 92, 7], [-118, 106, 3], [-146, 58, 1], [-112, 14, 3], [-68, -10, 6], [-84, -58, 4], [-130, -86, 1], [-98, -126, 0]],
    pads: [0.09, 0.47, 0.8], rows: [0.15, 0.36, 0.6, 0.88], ramps: [0.27, 0.7],
    sky: ["#3E8DF0", "#CFEBFF"], fog: "#CFE6FF", ground: ["#EEF4FF", "#D3E1FC"], road: "#6B76B8", line: "#FFFFFF", curb: ["#E3203C", "#FFFFFF"], rock: "#8FA3D6", hill: 13, snow: true, decor: "mountain" },
  { id: "night", name: "Ночной Бишкек", note: "Огни города и прямые углы", day: false, seed: 21,
    points: [[0, -112, 0], [70, -114, 0], [116, -104, 0], [126, -58, 1], [110, -22, 2], [54, -18, 3], [36, 16, 3], [66, 44, 2], [118, 48, 1], [132, 92, 0], [100, 124, 0], [30, 122, 1], [-18, 110, 3], [-34, 62, 5], [-70, 40, 4], [-118, 58, 2], [-142, 24, 1], [-124, -16, 0], [-68, -26, 0], [-54, -62, 0], [-88, -96, 0], [-50, -114, 0]],
    pads: [0.06, 0.4, 0.62, 0.86], rows: [0.13, 0.33, 0.55, 0.78], ramps: [0.49],
    sky: ["#0B1038", "#6A3FA0"], fog: "#3A2F78", ground: ["#A9B4F2", "#8A93DC"], road: "#2B2E5E", line: "#FFD84A", curb: ["#FFC21A", "#FF5C93"], rock: "#3B3A82", hill: 2, snow: true, decor: "city" },
  { id: "issyk", name: "Берег Иссык-Куля", note: "Тёплый песок и трамплины", day: true, seed: 33,
    points: [[0, -104, 1], [64, -108, 1], [122, -84, 2], [136, -24, 4], [96, 18, 8], [44, 6, 9], [4, 28, 7], [20, 76, 4], [74, 96, 2], [90, 134, 1], [36, 154, 1], [-38, 144, 2], [-78, 100, 5], [-64, 50, 8], [-96, 14, 6], [-140, -12, 3], [-138, -66, 1], [-84, -96, 1]],
    pads: [0.07, 0.36, 0.7], rows: [0.14, 0.32, 0.58, 0.84], ramps: [0.22, 0.51, 0.77],
    sky: ["#1E9BE8", "#FFF0CF"], fog: "#DDF1F2", ground: ["#F8DFA0", "#9CCB6B"], road: "#A98BC4", line: "#FFFFFF", curb: ["#1FB5C9", "#FFFFFF"], rock: "#8E9CCB", hill: 8, snow: false, decor: "lake" },
];
export const HALF = 8.5, WALL = HALF + 5.2, RAMP = 9, RAMP_H = 1.9;

const canvasTexture = (w, h, draw) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d")); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; };

export function buildTrack(def) {
  const curve = new T.CatmullRomCurve3(def.points.map(([x, z, y]) => new T.Vector3(x, y, z)), true, "centripetal");
  curve.arcLengthDivisions = 1000;
  const length = curve.getLength(), N = Math.round(length / 1.6), step = length / N;
  const P = curve.getSpacedPoints(N).slice(0, N), D = P.map((p, i) => { const a = P[(i + N - 1) % N], b = P[(i + 1) % N], l = Math.hypot(b.x - a.x, b.z - a.z); return { x: (b.x - a.x) / l, z: (b.z - a.z) / l }; });
  const at = (f) => Math.round(f * N) % N;
  const track = { def, N, step, length, P, D, pads: [], rows: [], ramps: def.ramps.map(at) };

  // Ближайшая точка дороги. hint — где машина была кадр назад.
  track.near = (x, z, hint = -1) => {
    let best = Infinity, k = 0;
    const from = hint < 0 ? 0 : hint - 14, to = hint < 0 ? N : hint + 15;
    for (let j = from; j < to; j++) { const i = (j + N) % N, d = (P[i].x - x) ** 2 + (P[i].z - z) ** 2; if (d < best) { best = d; k = i; } }
    const p = P[k], d = D[k], along = (x - p.x) * d.x + (z - p.z) * d.z, lat = -(x - p.x) * d.z + (z - p.z) * d.x;
    const n = P[(k + (along > 0 ? 1 : N - 1)) % N];
    return { k, lat, along, y: p.y + (n.y - p.y) * clamp(Math.abs(along) / step, 0, 1), dist: Math.sqrt(best) };
  };
  // Высота под колёсами: дорога, обочина и трамплины.
  track.floor = (q) => {
    let y = q.y - smooth(HALF, HALF + 3, Math.abs(q.lat)) * 0.35;
    if (Math.abs(q.lat) < HALF - 1.5) for (const r of track.ramps) { const s = ((q.k - r + N) % N) * step + q.along; if (s >= 0 && s < RAMP) y += (s / RAMP) ** 1.4 * RAMP_H; }
    return y;
  };
  track.point = (k, lat, up = 0) => { k = Math.round(k); const p = P[(k + N) % N], d = D[(k + N) % N]; return new T.Vector3(p.x - d.z * lat, p.y + up, p.z + d.x * lat); };
  track.heading = (k) => Math.atan2(D[(k + N) % N].x, D[(k + N) % N].z);

  const scene = (track.scene = new T.Scene()), rnd = random(def.seed);
  scene.fog = new T.Fog(def.fog, def.day ? 120 : 90, def.day ? 430 : 340);
  light(scene, def.day);
  const flat = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const lit = new T.MeshLambertMaterial({ vertexColors: true });
  const glow = new T.MeshBasicMaterial({ vertexColors: true, fog: false });
  const spin = (track.spin = []);

  /* Небо */
  const sky = new T.Mesh(new T.SphereGeometry(620, 24, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false,
    uniforms: { a: { value: new T.Color(def.sky[0]) }, b: { value: new T.Color(def.sky[1]) } },
    vertexShader: "varying float h;void main(){h=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: "varying float h;uniform vec3 a,b;void main(){gl_FragColor=vec4(mix(b,a,smoothstep(0.,.45,h)),1.);\n#include <colorspace_fragment>\n}" }));
  scene.add(sky);
  const orb = part(new T.SphereGeometry(def.day ? 26 : 20, 24, 16), def.day ? "#FFF6C9" : "#FFF3D1", def.day ? [-300, 260, 330] : [240, 190, 380]);
  const far = [orb];
  if (!def.day) for (let i = 0; i < 160; i++) { const a = rnd() * 6.28, h = 90 + rnd() * 380, r = 520; far.push(part(new T.IcosahedronGeometry(0.8 + rnd() * 1.3, 0), "#FFFFFF", [Math.sin(a) * r, h, Math.cos(a) * r])); }
  scene.add(new T.Mesh(merge(far), glow));

  /* Горы на горизонте, снег на вершинах */
  const cap = new T.Color(def.day ? "#FFFFFF" : "#C9C6FF"), rock = new T.Color(def.rock), peaks = [];
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * 6.283 + rnd() * 0.1, h = 60 + rnd() * 95, r = 370 + rnd() * 80, w = 55 + rnd() * 50;
    const g = part(new T.ConeGeometry(w, h, 7, 5), def.rock, [Math.sin(a) * r, h / 2 - 16, Math.cos(a) * r], [0, rnd() * 6, 0]);
    const p = g.attributes.position, c = g.attributes.color;
    for (let v = 0; v < p.count; v += 3) { const top = (p.getY(v) + p.getY(v + 1) + p.getY(v + 2)) / 3 / h, s = top > 0.36 + ((v * 7) % 5) * 0.045; const col = s ? cap : rock; for (let j = 0; j < 3; j++) c.setXYZ(v + j, col.r, col.g, col.b); }
    peaks.push(g);
  }
  const range = merge(peaks); range.deleteAttribute("normal"); range.computeVertexNormals();
  scene.add(new T.Mesh(range, new T.MeshLambertMaterial({ vertexColors: true, fog: false })));

  /* Рельеф */
  const S = 780, G = 150, shoreX = -170, lake = def.decor === "lake";
  const wave = (x, z) => (Math.sin(x * 0.021 + def.seed) * Math.cos(z * 0.027) + Math.sin((x + z) * 0.043) * 0.45 + 0.5);
  const ground = (x, z, q = track.near(x, z)) => {
    const away = smooth(WALL + 5, WALL + 50, q.dist);
    let y = (q.y - 0.75) * (1 - away) + (wave(x, z) * def.hill + 1) * away;
    if (lake) y -= smooth(-shoreX - 8, -shoreX + 45, -x) * 26;
    return y;
  };
  track.ground = ground;
  const land = new T.PlaneGeometry(S, S, G, G).rotateX(-X), lp = land.attributes.position, lc = new Float32Array(lp.count * 3);
  const c0 = new T.Color(def.ground[0]), c1 = new T.Color(def.ground[1]), mix = new T.Color();
  for (let i = 0; i < lp.count; i++) {
    const x = lp.getX(i), z = lp.getZ(i), q = track.near(x, z); lp.setY(i, ground(x, z, q));
    const t = lake ? smooth(22, 60, q.dist) * smooth(shoreX + 20, shoreX + 70, x) : clamp(wave(x, z) * 0.6 + rnd() * 0.25, 0, 1);
    mix.copy(c0).lerp(c1, t); lc.set([mix.r, mix.g, mix.b], i * 3);
  }
  land.setAttribute("color", new T.BufferAttribute(lc, 3));
  const landFlat = land.toNonIndexed(); landFlat.computeVertexNormals();
  scene.add(new T.Mesh(landFlat, lit));
  if (lake) {
    const water = new T.Mesh(new T.PlaneGeometry(900, 1200).rotateX(-X), new T.MeshPhongMaterial({ color: "#19A9D6", shininess: 90, specular: 0x88ddff })); water.position.set(-600, -5.5, 0); scene.add(water);
  }

  /* Дорога: обочина, бордюр, полотно, бордюр, обочина */
  const lanes = [[-HALF - 5, -1.1], [-HALF - 0.9, -0.02], [-HALF, 0.05], [HALF, 0.05], [HALF + 0.9, -0.02], [HALF + 5, -1.1]];
  const pos = [], col = [], shoulder = new T.Color(def.ground[0]), road = new T.Color(def.road), road2 = road.clone().multiplyScalar(1.07), line = new T.Color(def.line), curbs = def.curb.map((c) => new T.Color(c));
  const quad = (k, a, b, color, up = 0) => {
    const A = track.point(k, a[0], a[1] + up), B = track.point(k, b[0], b[1] + up), C = track.point(k + 1, a[0], a[1] + up), E = track.point(k + 1, b[0], b[1] + up);
    for (const v of [A, B, C, B, E, C]) { pos.push(v.x, v.y, v.z); col.push(color.r, color.g, color.b); }
  };
  for (let k = 0; k < N; k++) {
    quad(k, lanes[0], lanes[1], shoulder); quad(k, lanes[4], lanes[5], shoulder);
    const c = curbs[(k >> 1) % 2]; quad(k, lanes[1], lanes[2], c); quad(k, lanes[3], lanes[4], c);
    quad(k, lanes[2], lanes[3], (k >> 3) % 2 ? road : road2);
    if (k % 8 < 4) quad(k, [-0.18, 0], [0.18, 0], line, 0.075);
  }
  // Старт: шахматная полоса
  for (let r = 0; r < 2; r++) for (let i = 0; i < 12; i++) quad(r, [-HALF + (i * HALF) / 6, 0], [-HALF + ((i + 1) * HALF) / 6, 0], new T.Color((i + r) % 2 ? "#241736" : "#FFFFFF"), 0.085);
  const ribbon = new T.BufferGeometry();
  ribbon.setAttribute("position", new T.BufferAttribute(new Float32Array(pos), 3)); ribbon.setAttribute("color", new T.BufferAttribute(new Float32Array(col), 3)); ribbon.computeVertexNormals();
  scene.add(new T.Mesh(ribbon, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })));

  /* Ускорители и трамплины */
  const arrow = canvasTexture(128, 128, (p) => { p.fillStyle = "#FF5C3E"; p.fillRect(0, 0, 128, 128); p.fillStyle = "#FFE14A"; for (const y of [8, 68]) { p.beginPath(); p.moveTo(14, y + 44); p.lineTo(64, y); p.lineTo(114, y + 44); p.lineTo(114, y + 62); p.lineTo(64, y + 20); p.lineTo(14, y + 62); p.fill(); } });
  arrow.wrapT = T.RepeatWrapping;
  const padMat = new T.MeshBasicMaterial({ map: arrow }); track.arrow = arrow;
  const strip = (k, lat, w, len, lift) => { // лента, повторяющая дорогу
    const g = new T.PlaneGeometry(w, len, 1, len), p = g.attributes.position, uv = g.attributes.uv, n = Math.round(len / step);
    for (let i = 0; i < p.count; i++) { const f = uv.getY(i), v = track.point(k + Math.floor(f * n), lat - p.getX(i), 0), v2 = track.point(k + Math.floor(f * n) + 1, lat - p.getX(i), 0); v.lerp(v2, (f * n) % 1); p.setXYZ(i, v.x, v.y + lift(f), v.z); uv.setY(i, f * (len / w)); }
    g.computeVertexNormals(); return g;
  };
  for (const [i, f] of def.pads.entries()) { const k = at(f), lat = [-3.6, 3.6, 0][i % 3]; track.pads.push({ k, lat }); const m = new T.Mesh(strip(k, lat, 4.4, 8, () => 0.12), padMat); m.material.side = T.DoubleSide; scene.add(m); }
  const rampMat = new T.MeshBasicMaterial({ map: canvasTexture(128, 128, (p) => { p.fillStyle = "#2443D6"; p.fillRect(0, 0, 128, 128); p.fillStyle = "#fff"; for (const x of [0, 32, 64, 96]) p.fillRect(x, 0, 12, 128); p.fillStyle = "#FFC21A"; p.fillRect(0, 0, 128, 20); }), side: T.DoubleSide });
  for (const k of track.ramps) {
    const w = (HALF - 1.5) * 2, g = strip(k, 0, w, RAMP, (f) => 0.06 + f ** 1.4 * RAMP_H); g.attributes.uv.array.forEach((v, i, a) => { if (i % 2) a[i] = (v * w) / RAMP; }); scene.add(new T.Mesh(g, rampMat));
    const e = track.point(k + Math.round(RAMP / step), 0, RAMP_H / 2), back = new T.Mesh(new T.PlaneGeometry(w, RAMP_H), new T.MeshLambertMaterial({ color: "#1A33AD", side: T.DoubleSide })); back.position.copy(e); back.rotation.y = track.heading(k + 5); scene.add(back);
  }
  for (const f of def.rows) for (const lat of [-6, -2, 2, 6]) track.rows.push({ k: at(f), lat });

  /* Украшения */
  const place = (geo, mat, list) => {
    if (!list.length) return null;
    const mesh = new T.InstancedMesh(geo, mat, list.length), o = new T.Object3D();
    list.forEach(({ at: p, turn = 0, size = 1, color }, i) => { o.position.copy(p); o.rotation.y = turn; Array.isArray(size) ? o.scale.set(...size) : o.scale.setScalar(size); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); if (color) mesh.setColorAt(i, new T.Color(color)); });
    mesh.computeBoundingSphere(); scene.add(mesh); return mesh;
  };
  const scatter = (n, near, farthest, gap = 0) => {
    const out = [];
    for (let tries = 0; out.length < n && tries < n * 12; tries++) {
      const k = Math.floor(rnd() * N), lat = (near + rnd() ** 1.5 * (farthest - near)) * (rnd() < 0.5 ? -1 : 1), v = track.point(k, lat), q = track.near(v.x, v.z);
      if (q.dist < near - 1 || (lake && v.x < shoreX + 12) || (gap && out.some((o) => o.at.distanceToSquared(v) < gap * gap))) continue;
      v.y = ground(v.x, v.z, q) - 0.1; out.push({ at: v, turn: rnd() * 6.28, k });
    }
    return out;
  };
  const snowy = def.snow, white = def.day ? "#FFFFFF" : "#D9DEFF";
  const fir = merge([part(new T.CylinderGeometry(0.35, 0.45, 1.6, 6), "#7A4B2E", [0, 0.8, 0]), ...[[2.3, 3.2, 2.6], [1.8, 2.8, 4.3], [1.2, 2.3, 5.9]].flatMap(([r, h, y], i) => [part(new T.ConeGeometry(r, h, 8), i % 2 ? "#1F8A5F" : "#17724F", [0, y, 0]), ...(snowy ? [part(new T.ConeGeometry(r * 0.62, h * 0.55, 8), white, [0, y + h * 0.25, 0])] : [])])]);
  const poplar = merge([part(new T.CylinderGeometry(0.3, 0.4, 2, 6), "#8A5A38", [0, 1, 0]), part(new T.SphereGeometry(1.35, 8, 8), "#5DB24A", [0, 5.2, 0], [0, 0, 0], [1, 2.7, 1]), part(new T.SphereGeometry(0.9, 8, 6), "#7CCB58", [0.35, 6.4, 0.3], [0, 0, 0], [1, 2, 1])]);
  const yurt = merge([part(new T.CylinderGeometry(3.4, 3.5, 2.6, 18), "#FFF8E8", [0, 1.3, 0]), part(new T.CylinderGeometry(3.54, 3.56, 0.5, 18), "#E3203C", [0, 2.35, 0]), part(new T.CylinderGeometry(3.56, 3.58, 0.18, 18), "#FFC21A", [0, 1.95, 0]), part(new T.SphereGeometry(3.6, 18, 8, 0, 6.3, 0, X), "#F3E6CC", [0, 2.6, 0], [0, 0, 0], [1, 0.62, 1]), part(new T.TorusGeometry(0.75, 0.16, 6, 14), "#E3203C", [0, 4.75, 0], [X, 0, 0]), part(new T.BoxGeometry(1.5, 2.1, 0.3), "#C2122E", [0, 1.05, 3.4]), part(new T.BoxGeometry(1, 1.7, 0.36), "#FFC21A", [0, 0.95, 3.42]), part(new T.BoxGeometry(0.62, 1.4, 0.42), "#2443D6", [0, 0.85, 3.42])]);
  const gift = merge([part(new T.BoxGeometry(1.8, 1.6, 1.8), "#FFFFFF", [0, 0.8, 0]), part(new T.BoxGeometry(0.36, 1.64, 1.86), "#FFE14A", [0, 0.8, 0]), part(new T.BoxGeometry(1.86, 1.64, 0.36), "#FFE14A", [0, 0.8, 0]), ...[-1, 1].map((s) => part(new T.TorusGeometry(0.35, 0.12, 6, 10), "#FFE14A", [s * 0.35, 1.85, 0], [0, 0.4, 0]))]);
  const man = merge([part(new T.SphereGeometry(1.2, 12, 10), white, [0, 1, 0]), part(new T.SphereGeometry(0.85, 12, 10), white, [0, 2.6, 0]), part(new T.SphereGeometry(0.6, 12, 10), white, [0, 3.75, 0]), part(new T.ConeGeometry(0.12, 0.8, 8), "#FF8A1F", [0, 3.75, 0.85], [X, 0, 0]), ...[-0.2, 0.2].map((x) => part(new T.SphereGeometry(0.08, 6, 5), "#241736", [x, 3.95, 0.53])), part(new T.CylinderGeometry(0.42, 0.48, 0.6, 12), "#E3203C", [0, 4.45, 0]), part(new T.TorusGeometry(0.58, 0.16, 6, 14), "#2443D6", [0, 3.2, 0], [X, 0, 0])]);
  const umbrella = merge([part(new T.CylinderGeometry(0.08, 0.08, 3.4, 6), "#fff", [0, 1.7, 0]), ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => part(new T.ConeGeometry(2.3, 1, 3, 1, false, (i * Math.PI) / 4, Math.PI / 4), i % 2 ? "#FFFFFF" : "#E3203C", [0, 3.5, 0]))]);
  const gifts = ["#E3203C", "#2443D6", "#21B08B", "#FF8FB3", "#8C6BE8"], near = WALL + 3;
  const trees = scatter(def.decor === "city" ? 70 : 230, near, 95).map((t) => ({ ...t, size: 0.8 + rnd() * 0.9 }));
  if (def.decor === "lake") { place(poplar, flat, trees); place(umbrella, lit, scatter(34, near, 26, 9)); place(yurt, lit, scatter(12, near + 6, 40, 16)); }
  else place(fir, flat, trees);
  if (def.decor === "mountain") { place(yurt, lit, scatter(16, near + 5, 40, 18)); }
  if (snowy) { place(man, lit, scatter(18, near, 24, 14).map((o) => { const c = P[o.k]; return { ...o, turn: Math.atan2(c.x - o.at.x, c.z - o.at.z) }; })); place(gift, lit, scatter(34, near, 22, 5).map((o) => ({ ...o, color: gifts[Math.floor(rnd() * 5)] }))); }
  if (def.decor === "city") {
    const wall = (tone) => canvasTexture(128, 256, (p) => { p.fillStyle = tone; p.fillRect(0, 0, 128, 256); for (let y = 0; y < 12; y++) for (let x = 0; x < 6; x++) { p.fillStyle = rnd() < 0.62 ? ["#FFE08A", "#FFC861", "#FFF3C4", "#9FE0FF"][Math.floor(rnd() * 4)] : "#1A1746"; p.fillRect(8 + x * 20, 10 + y * 21, 12, 12); } });
    const homes = scatter(74, near + 13, 85, 23);
    ["#4A3F94", "#7A3F86", "#2F4E9E"].forEach((tone, i) => {
      const list = homes.filter((_, j) => j % 3 === i).map((o) => { const h = 16 + rnd() * 26; const d = D[o.k]; return { ...o, turn: Math.atan2(d.x, d.z), size: [13 + rnd() * 5, h, 13], at: o.at.setY(o.at.y + h / 2 - 1) }; });
      place(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ map: wall(tone) }), list);
      place(new T.BoxGeometry(1, 1, 1), new T.MeshLambertMaterial({ color: white }), list.map((o) => ({ ...o, at: o.at.clone().setY(o.at.y + o.size[1] / 2 + 0.3), size: [o.size[0] + 0.6, 0.9, o.size[2] + 0.6] })));
    });
  }

  /* Гирлянды вдоль дороги */
  const poles = [], bulbs = [], tones = ["#FF3B55", "#FFD84A", "#3FE0B0", "#6FA8FF", "#FF8FB3"], every = 9;
  for (const side of [-1, 1]) for (let k = 0; k + every <= N; k += every) {
    const lat = side * (WALL + 1.6), a = track.point(k, lat), b = track.point(k + every, lat);
    if (track.near(a.x, a.z).dist < WALL || track.near(b.x, b.z).dist < WALL) continue; // внутренняя сторона крутого поворота
    poles.push({ at: a.clone().setY(a.y - 1.2) });
    for (let i = 0; i < 6; i++) { const t = (i + 0.5) / 6, v = a.clone().lerp(b, t); v.y += 4.6 - Math.sin(t * Math.PI) * 1.3; bulbs.push({ at: v, color: tones[(k + i) % 5], size: 0.24 }); }
  }
  place(merge([...[0, 1, 2, 3, 4, 5].map((i) => part(new T.CylinderGeometry(0.17, 0.17, 1.02, 8), i % 2 ? "#FFFFFF" : def.curb[0] === "#FFFFFF" ? "#E3203C" : def.curb[0], [0, i + 0.5, 0])), part(new T.SphereGeometry(0.32, 10, 8), "#FFE14A", [0, 6.1, 0])]), lit, poles);
  place(new T.IcosahedronGeometry(1, 0), new T.MeshBasicMaterial(), bulbs);

  /* Старт */
  const gate = new T.Group(), gp = track.point(1, 0), W = HALF + 2.2;
  gate.add(new T.Mesh(merge([-1, 1].flatMap((s) => [0, 1, 2, 3, 4, 5].map((i) => part(new T.CylinderGeometry(0.5, 0.5, 1.5, 12), i % 2 ? "#FFFFFF" : "#E3203C", [s * W, i * 1.5, 0])))), lit));
  const sign = new T.Mesh(new T.BoxGeometry(W * 2 + 2, 3, 0.7), new T.MeshBasicMaterial({ map: canvasTexture(1024, 144, (p) => { for (let x = 0; x < 32; x++) for (let y = 0; y < 2; y++) { p.fillStyle = (x + y) % 2 ? "#241736" : "#fff"; p.fillRect(x * 32, y ? 120 : 0, 32, 24); } p.fillStyle = "#E3203C"; p.fillRect(0, 24, 1024, 96); p.fillStyle = "#fff"; p.font = "72px Dela, sans-serif"; p.textAlign = "center"; p.textBaseline = "middle"; p.fillText("С НОВЫМ ГОДОМ!", 512, 74); }) }));
  sign.position.y = 8.6; gate.add(sign); gate.position.copy(gp); gate.rotation.y = track.heading(1); scene.add(gate);

  /* Главная ёлка в центре трассы */
  let hub = null, score = -1;
  for (let x = -60; x <= 60; x += 8) for (let z = -70; z <= 70; z += 8) { const d = track.near(x, z).dist; if (d > score) { score = d; hub = { x, z }; } }
  const big = [part(new T.CylinderGeometry(1.6, 2, 5, 10), "#7A4B2E", [0, 2, 0])];
  for (let i = 0; i < 6; i++) { const r = 11 - i * 1.7, y = 8 + i * 4.6; big.push(part(new T.ConeGeometry(r, 8.5, 14), i % 2 ? "#1F9A66" : "#17794F", [0, y, 0])); for (let j = 0; j < 11 - i; j++) { const a = (j / (11 - i)) * 6.283 + i; big.push(part(new T.SphereGeometry(0.62, 8, 6), tones[(i + j) % 5], [Math.sin(a) * r * 0.86, y - 3.1, Math.cos(a) * r * 0.86])); } }
  const elka = new T.Mesh(merge(big), lit); elka.position.set(hub.x, ground(hub.x, hub.z) - 0.5, hub.z); elka.scale.setScalar(clamp(score / 26, 0.6, 1.25)); scene.add(elka);
  const star = new T.Mesh(merge([0, 1, 2, 3, 4].map((i) => part(new T.ConeGeometry(0.8, 2.6, 4), "#FFE14A", [Math.sin(i * 1.257) * 1.2, Math.cos(i * 1.257) * 1.2, 0], [0, 0, -i * 1.257], [1, 1, 0.6]))), glow); star.position.y = 37; elka.add(star); spin.push(star);

  /* Снег вокруг камеры: точки повторяются кубом и всегда рядом с тем, кто смотрит */
  if (snowy) {
    const n = 900, p = new Float32Array(n * 3); for (let i = 0; i < p.length; i++) p[i] = rnd() * 60;
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(p, 3));
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, px: { value: 400 } },
      vertexShader: "uniform float t,px;varying float a;void main(){vec3 q=position+vec3(sin(t*.7+position.y)*1.5,-t*4.5,cos(t*.6+position.x)*1.5);q=mod(q-cameraPosition,60.)-30.;vec4 v=viewMatrix*vec4(q+cameraPosition,1.);a=smoothstep(30.,18.,length(q))*smoothstep(1.5,5.,-v.z);gl_Position=projectionMatrix*v;gl_PointSize=clamp(px*.16/-v.z,1.,9.);}",
      fragmentShader: "varying float a;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(1.,1.,1.,a*.85*smoothstep(.5,.3,d));}" });
    const snow = new T.Points(g, m); snow.frustumCulled = false; scene.add(snow); track.flakes = m.uniforms;
  }
  track.dispose = () => scene.traverse((o) => { if (o.isMesh || o.isPoints) { if (!o.userData.keep) { o.geometry.dispose(); for (const m of [o.material].flat()) { m.map?.dispose(); m.dispose(); } } } });
  return track;
}
