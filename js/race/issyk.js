// Берег Иссык-Куля: синее озеро с хребтом на том берегу, пляж и пирс, Джети-Огуз, каньон «Сказка», юрты и тополя.
import * as T from "../vendor/three.js";
import { Atlas, kit, words, plate, gantry, mountains, wheelParts, clamp, smooth, lerp } from "./scenery.js";

const X = Math.PI / 2, PI = Math.PI, LEVEL = -1.2;
export const FLATS = [[-66, -42, 13, 1.4], [10, -45, 26, 1.8], [-14, 106, 24, 2.4]];
// Расстояние до воды: больше нуля — берег, меньше — озеро. Та же формула ниже повторена для воды.
export const shore = (x, z) => { const a = x + 168 + 5 * Math.sin(z * 0.045) + 3 * Math.sin(z * 0.1 + 1), b = z + 133 + 3.5 * Math.sin(x * 0.05) + 2 * Math.sin(x * 0.11 + 2), h = Math.max(50 - Math.abs(a - b), 0) / 50; return Math.min(a, b) - h * h * 12.5; };
export const beach = (x, z, y, free) => { const f = shore(x, z); return lerp(y, LEVEL + f * (f > 0 ? 0.085 : 0.2), smooth(24, 10, f) * free); };

export function build(ctx) {
  const { track, scene, rnd, place, scatter, busy, D, N, P, WALL, clock } = ctx, at = new Atlas(1024), K = kit(at, true), { box, tube, cone, ball, dome, ring, face, beam, house, cliff, solid, tree } = K;
  const WHITE = "#FFFDF7", WOOD = "#B9854F", RED = "#E3203C", BLUE = "#1F6FC4", GOLD = "#FFC93C";
  const M = {
    lake: at.add(700, 130, (p, w, h) => words(p, "ЫСЫК-КӨЛ", w / 2, h / 2 + 4, 118, "#fff", "center", w - 10)),
    windows: at.add(300, 60, (p, w, h) => { p.fillStyle = "#FFFDF7"; p.fillRect(0, 0, w, h); p.fillStyle = "#1C4F8C"; for (let i = 0; i < 12; i++) { p.beginPath(); p.arc(18 + i * 24, h / 2, 8, 0, 7); p.fill(); } }),
    fish: plate(at, 260, 60, "БАЛЫК", "", "#1F6FC4"), fruit: plate(at, 260, 60, "ӨРҮК • АЛМА", "", "#E07B1C"),
    ibex: at.add(130, 100, (p, w, h) => { p.fillStyle = "#7B6A62"; p.fillRect(0, 0, w, h); p.strokeStyle = p.fillStyle = "#F3DFC0"; p.lineWidth = 6; p.lineCap = "round"; for (const l of [[[35, 56], [88, 56]], [[40, 58], [36, 86]], [[50, 58], [52, 86]], [[76, 58], [74, 86]], [[86, 58], [90, 86]], [[88, 56], [98, 42]], [[98, 42], [109, 46]], [[35, 56], [28, 48]]]) { p.beginPath(); p.moveTo(...l[0]); p.lineTo(...l[1]); p.stroke(); } p.lineWidth = 5; for (const r of [0, 8]) { p.beginPath(); p.arc(76 - r, 38, 24 + r / 2, -0.1, PI * 1.15, true); p.stroke(); } }),
    carpet: at.add(120, 80, (p, w, h) => { p.fillStyle = "#C2122E"; p.fillRect(0, 0, w, h); p.strokeStyle = "#FFC93C"; p.lineWidth = 5; p.strokeRect(6, 6, w - 12, h - 12); p.fillStyle = "#1F3F9E"; for (const x of [32, 60, 88]) { p.save(); p.translate(x, h / 2); p.rotate(PI / 4); p.fillRect(-12, -12, 24, 24); p.fillStyle = "#fff"; p.fillRect(-5, -5, 10, 10); p.fillStyle = "#1F3F9E"; p.restore(); } }),
  };
  const signs = [[0.09, "ЧОЛПОН-АТА", "12 км"], [0.25, "ЖЕТИ-ӨГҮЗ", "Семь быков"], [0.47, "«СКАЗКА»", "каньон"], [0.66, "КАРАКОЛ", "140 км"], [0.86, "БОСТЕРИ", "пляж"]].map(([f, a, b]) => [f, plate(at, 420, 105, a, b)]);
  const mat = at.material();
  const stand = (parts, x, z, turn = 0, size = 1, y = track.ground(x, z)) => { const m = new T.Mesh(tree(parts), mat); m.position.set(x, y, z); m.rotation.y = turn; m.scale.setScalar(size); scene.add(m); return m; };
  const take = (x, z, r) => busy.push({ x, z, r }), float = (parts, x, z, turn, size) => { const m = stand(parts, x, z, turn, size, LEVEL); m.userData = { y: LEVEL, p: x * 0.3 }; (track.boats ??= []).push(m); return m; };

  /* ---------- Вода: бирюза у берега, синева в глубине, пена и солнечные блики ---------- */
  const water = new T.Mesh(new T.CircleGeometry(590, 64).rotateX(-X), new T.ShaderMaterial({ uniforms: { t: clock }, vertexShader: "varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}",
    fragmentShader: `uniform float t;varying vec3 w;
float shore(vec2 p){float a=p.x+168.+5.*sin(p.y*.045)+3.*sin(p.y*.1+1.),b=p.y+133.+3.5*sin(p.x*.05)+2.*sin(p.x*.11+2.),h=max(50.-abs(a-b),0.)/50.;return min(a,b)-h*h*12.5;}
void main(){float f=shore(w.xz);if(f>4.)discard;float d=-f,far=length(w-cameraPosition);
vec2 p=w.xz;float calm=1./(1.+far*.012);
float a=cos(p.x*.31+p.y*.22+t*1.3),b=cos(p.x*-.19+p.y*.47-t*1.7),c=cos(p.x*.83-p.y*.61+t*2.3);
vec3 n=normalize(vec3((a*.05+b*-.03+c*.045)*calm,1.,(a*.04+b*.055-c*.04)*calm)),v=normalize(cameraPosition-w);
vec3 col=mix(vec3(.36,.86,.80),vec3(.04,.55,.76),smoothstep(0.,26.,d));col=mix(col,vec3(.015,.24,.58),smoothstep(18.,120.,d));
float fr=pow(1.-max(dot(n,v),0.),4.);col=mix(col,vec3(.55,.80,.97),fr*.38);
col+=vec3(1.,.95,.8)*pow(max(dot(reflect(-v,n),normalize(vec3(-.55,.42,.6))),0.),70.)*.9;
float wave=sin(d*.75+t*1.1+sin(p.x*.13+p.y*.17)*1.5);
col=mix(col,vec3(1.),max(smoothstep(2.4,.6,abs(d-1.2-.9*sin(t*.8+p.x*.05+p.y*.06))),smoothstep(.93,1.,wave)*smoothstep(16.,4.,d)*.55)*.85);
col=mix(col,vec3(.66,.83,.93),smoothstep(260.,590.,far)*.6);
gl_FragColor=vec4(col,1.);
#include <colorspace_fragment>
}` })); water.position.y = LEVEL; scene.add(water);

  /* ---------- Горы: на том берегу Терскей, за спиной Кунгей ---------- */
  const land = (a) => clamp(1.7 - Math.abs(Math.atan2(Math.sin(a - 0.95), Math.cos(a - 0.95))), 0, 1);
  mountains(scene, { high: (a) => 95 + land(a) * 75, dist: (a) => 445 - smooth(0, 1, land(a)) * 95, rock: "#7488B4", cap: "#FFFFFF", foot: "#7FA777", haze: "#BFDDF2", snow: 0.36, fade: 0.32, seed: 9 });
  const puff = []; for (let i = 0; i < 17; i++) { const a = (i / 17) * PI * 2 + rnd(), r = 400 + rnd() * 90, y = 135 + rnd() * 110, s = 0.8 + rnd() * 0.9; for (let j = 0; j < 5; j++) puff.push({ at: new T.Vector3(Math.sin(a + j * 0.045 * s) * r, y + (j % 2) * 6 * s, Math.cos(a + j * 0.045 * s) * r), size: [(20 - Math.abs(j - 2) * 5) * s, (13 - Math.abs(j - 2) * 3) * s, 12 * s], turn: a }); }
  place(new T.SphereGeometry(1, 12, 8), new T.MeshLambertMaterial({ color: "#FFFFFF", emissive: "#DDE8F8", emissiveIntensity: 0.62, fog: false }), puff);

  /* ---------- Джети-Огуз: семь красных быков ---------- */
  const RUST = ["#C4472C", "#D9603A", "#B23C28", "#CF5233", "#E07A4C"], bulls = [];
  for (let i = 0; i < 7; i++) { const a = -0.62 + i * 0.2, r = 196 + (i % 2) * 8, h = 40 + [4, 10, 2, 13, 6, 11, 0][i]; bulls.push(cliff(15, h, 13, RUST, i + 1).rotateY(i).translate(Math.cos(a) * r, -3, Math.sin(a) * r - 14)); take(Math.cos(a) * r, Math.sin(a) * r - 14, 18); }
  for (let i = 0; i < 9; i++) { const a = -0.7 + i * 0.18; bulls.push(ball(17, i % 2 ? "#6FA254" : "#7DB05C", [Math.cos(a) * 186, -6, Math.sin(a) * 186 - 14], [1, 0.62, 1.2], undefined, 9)); }
  scene.add(new T.Mesh(tree(bulls), mat));

  /* ---------- Каньон «Сказка» ---------- */
  const SAND = ["#E8965A", "#F2B36B", "#D9744A", "#F7CE8C", "#C95F42"], tale = [], spots = [[84, 52, 13, 19], [66, 62, 8, 12], [100, 58, 9, 14], [112, 82, 8, 15], [122, 104, 11, 21], [126, 128, 10, 17], [60, 126, 8, 13], [118, 66, 10, 18], [70, 118, 5, 9], [136, 92, 12, 25]];
  spots.forEach(([x, z, r, h], i) => { if (track.near(x, z).dist < WALL + r * 1.05 + 1.5) return; tale.push(cliff(r, h, r * 0.8, SAND, i + 20).rotateY(i * 1.3).translate(x, track.ground(x, z) - 2, z)); take(x, z, r + 3); for (let j = 0; j < 3; j++) { const a = i + j * 2.1, px = x + Math.sin(a) * r * 1.15, pz = z + Math.cos(a) * r * 1.15; if (track.near(px, pz).dist > WALL + 5) tale.push(cliff(2.6, h * (0.35 + j * 0.12), 2.4, SAND, i * 3 + j).translate(px, track.ground(px, pz) - 1, pz)); } });
  scene.add(new T.Mesh(tree(tale), mat));

  /* ---------- Пирс, беседка и «Рух Ордо» ---------- */
  const pier = (len) => { const out = [box(4.4, 0.35, len, WOOD, [0, 1.3, -len / 2])]; for (let z = 0; z < len; z += 1.4) out.push(box(4.5, 0.06, 0.16, "#8E6238", [0, 1.65, -z])); for (let z = 1; z < len; z += 6) for (const s of [-1, 1]) out.push(tube(0.22, 0.22, 5.4, "#8E6238", [s * 1.9, -3, -z], 7), ball(0.3, WHITE, [s * 1.9, 2.5, -z], undefined, undefined, 6)); for (const s of [-1, 1]) out.push(box(0.1, 0.1, len, WHITE, [s * 1.9, 2.2, -len / 2])); return out; };
  const pavilion = (x, z) => [tube(6, 6, 0.5, WOOD, [x, 1.3, z], 8), ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => tube(0.22, 0.22, 4.2, WHITE, [x + Math.sin(i * PI / 4 + 0.39) * 5, 1.8, z + Math.cos(i * PI / 4 + 0.39) * 5], 6)), cone(6.6, 2.6, BLUE, [x, 6, z], 8), dome(2.2, 2.6, GOLD, [x, 7.8, z]), cone(0.2, 1.4, GOLD, [x, 10.3, z], 6)];
  stand([...pier(44), ...pavilion(0, -48)], 34, -126, 0, 1, LEVEL);
  const chapel = (x, c) => [box(5, 6, 5, WHITE, [x, 1.4, 0]), box(5.6, 0.5, 5.6, "#E9E2D0", [x, 7.4, 0]), tube(1.8, 1.8, 1.4, WHITE, [x, 7.9, 0], 12), dome(2.1, 2.6, c, [x, 9.3, 0]), cone(0.16, 1.5, c, [x, 11.8, 0], 6), box(1.6, 3.6, 0.2, BLUE, [x, 1.5, 2.55]), solid(new T.CircleGeometry(0.8, 12), BLUE, [x, 5.1, 2.66]), ...[-1, 1].map((s) => box(0.7, 2.4, 0.2, "#7FC4F2", [x + s * 1.75, 2.6, 2.55]))];
  stand([box(46, 1, 11, "#E9E2D0", [0, 0.4, 0]), ...[-18, -9, 0, 9, 18].flatMap((x, i) => chapel(x, i % 2 ? "#37A6DE" : GOLD)), ...[-1, 1].map((s) => box(46, 0.15, 0.15, WHITE, [0, 2.4, s * 5.2]))], -190, -28, X, 1.15, LEVEL);
  stand(pier(20), -168, -28, X, 1, LEVEL);

  /* ---------- Лодки, парусники, теплоход, катамараны-лебеди, буйки ---------- */
  const hull = (l, w, h, c) => { const g = new T.CylinderGeometry(1, 0.62, h, 14), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i); p.setXYZ(i, (p.getX(i) * w) / 2, p.getY(i) + (z > 0 ? z * z * h * 0.22 : 0), (z * l) / 2); } g.computeVertexNormals(); return solid(g, c, [0, h * 0.3, 0]); };
  const sail = (c) => { const tri = (a, b, d, col) => { const g = new T.PlaneGeometry(1, 1).toNonIndexed(); g.setAttribute("position", new T.BufferAttribute(new Float32Array([...a, ...b, ...d, ...a, ...d, ...b]), 3)); g.computeVertexNormals(); return solid(g, col); }; return [hull(8, 2.6, 1.3, WHITE), box(2, 0.2, 6, WOOD, [0, 0.9, -0.4]), tube(0.09, 0.12, 11, "#EEE", [0, 0.8, 0.4], 6), tri([0, 2, 0.2], [0, 11.4, 0.3], [0.9, 2, -4.2], c), tri([0, 1.7, 0.7], [0, 10.4, 0.5], [0.5, 1.7, 4], WHITE)]; };
  [["#FFFFFF", 86, -178, 1.2], ["#FF5C6C", -20, -196, 2], ["#FFC93C", -112, -190, 0.6], ["#37A6DE", -214, -104, 2.6], ["#FFFFFF", -232, 22, 1.7], ["#FF8A3C", -206, 74, 0.4], ["#FFFFFF", 150, -205, 2.2]].forEach(([c, x, z, r]) => float(sail(c), x, z, r, 1.35));
  float([hull(44, 10, 5, WHITE), box(8, 0.5, 38, "#D9C7A0", [0, 3.8, -1]), box(7.4, 3, 27, WHITE, [0, 4.2, -2]), box(6.6, 2.6, 19, WHITE, [0, 7.2, -1.5]), box(5.4, 2.4, 6, WHITE, [0, 9.8, 4]), ...[X, -X].flatMap((r) => [face(26, 2.4, M.windows, [Math.sign(r) * 3.75, 4.5, -2], r), face(18, 2.1, M.windows, [Math.sign(r) * 3.35, 7.5, -1.5], r)]), box(8, 0.3, 28, BLUE, [0, 7.1, -2]), box(7, 0.3, 20, BLUE, [0, 9.8, -1.5]), box(4.8, 1.1, 0.2, "#1C4F8C", [0, 10.6, 7.05]), tube(1.1, 1.3, 4.4, RED, [0, 9.8, -4], 12), tube(1.12, 1.12, 0.8, WHITE, [0, 12.2, -4], 12), tube(0.12, 0.12, 6, "#EEE", [0, 12.2, 4], 6)], -60, -236, 1.9, 1.15);
  const swan = [hull(4.4, 2.6, 1.2, WHITE), box(1.5, 0.5, 1.6, BLUE, [0, 0.9, -0.3]), beam([0, 0.9, 1.6], [0, 3, 2.2], 0.42, WHITE), beam([0, 3, 2.2], [0, 3.5, 1.6], 0.4, WHITE), ball(0.44, WHITE, [0, 3.6, 1.9], undefined, undefined, 8), cone(0.16, 0.7, "#FF8A1F", [0, 3.1, 2.4], 6), ...[-1, 1].map((s) => ball(1, WHITE, [s * 1.2, 1.1, -0.4], [0.35, 0.8, 1.5], undefined, 8))];
  [[18, -146], [52, -150], [-34, -150], [-92, -146], [-178, 24], [-186, -78]].forEach(([x, z], i) => float(swan, x, z, i * 1.7, 1.15));
  const buoys = []; for (let i = 0; i < 90; i++) { const x = -230 + i * 5, z = -162 - 3 * Math.sin(x * 0.05); buoys.push({ at: new T.Vector3(x, LEVEL + 0.15, z), color: i % 2 ? RED : "#FFFFFF" }); } place(ball(0.5, "#fff", [0, 0, 0], undefined, { glow: true }, 7), mat, buoys);

  /* ---------- Пляж ---------- */
  const umbrella = (c) => [tube(0.08, 0.08, 3.4, WHITE, [0, 0, 0], 6), ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => solid(new T.ConeGeometry(2.3, 0.9, 2, 1, true, (i * PI) / 4, PI / 4), i % 2 ? WHITE : c, [0, 3.5, 0])), ...[-1.3, 1.3].flatMap((x) => [box(0.95, 0.18, 2.4, WHITE, [x, 0.4, 0.6]), solid(new T.BoxGeometry(0.95, 0.16, 1.1), c, [x, 0.85, -0.9], [0.9, 0, 0]), box(0.8, 0.4, 1.8, "#E9D9B0", [x, 0, 0.6])])];
  const sand = []; for (let i = 0, n = 0; i < 900 && n < 66; i++) { const west = rnd() < 0.45, x = west ? -166 + rnd() * 34 : -120 + rnd() * 280, z = west ? -90 + rnd() * 175 : -134 + rnd() * 22, f = shore(x, z); if (f < 4 || f > 15 || track.near(x, z).dist < WALL + 3.5 || Math.abs(x - 34) < 6 || (!west && x > -12 && x < 20) || sand.some((o) => o.at.distanceTo(new T.Vector3(x, o.at.y, z)) < 6.5)) continue; n++; sand.push({ at: new T.Vector3(x, track.ground(x, z), z), turn: west ? -X : PI }); }
  [RED, "#1FB5C9", "#FF9A1F"].forEach((c, i) => place(tree(umbrella(c)), mat, sand.filter((_, j) => j % 3 === i)));
  // Большие буквы на берегу
  stand([box(21, 4.6, 0.5, WHITE, [0, 0.9, 0]), box(21.6, 0.35, 0.8, BLUE, [0, 5.5, 0]), box(21.6, 0.35, 0.8, BLUE, [0, 0.6, 0]), ...[-8.5, 8.5].map((x) => box(0.6, 1.6, 0.6, BLUE, [x, -0.8, 0])), face(19.4, 3.6, M.lake, [0, 1.4, 0.3], 0, { glow: true }, RED), face(19.4, 3.6, M.lake, [0, 1.4, -0.3], PI, { glow: true }, RED)], 6, -126, -0.45);

  /* ---------- Колесо обозрения в Бостери ---------- */
  const y0 = track.ground(-66, -42), wheel = new T.Mesh(tree(wheelParts(K, 18, [RED, GOLD, "#1FB5C9", "#FFFFFF"])), mat); wheel.position.set(-66, y0 + 22, -42); wheel.rotation.order = "YXZ"; wheel.rotation.y = 0.9; scene.add(wheel); track.wheel = wheel;
  stand([...[-1, 1].flatMap((s) => [-1, 1].map((d) => beam([d * 8, 0, s * 3], [0, 22, s * 2.4], 0.8, WHITE))), box(20, 0.6, 9, "#E9E2D0", [0, -0.2, 0]), box(3, 3, 3, BLUE, [7.5, 0.4, 5])], -66, -42, 0.9); take(-66, -42, 18);

  /* ---------- Юрты, кони и овцы ---------- */
  const yurt = [tube(3.4, 3.5, 2.6, "#FFF8E8", [0, 0, 0], 20), tube(3.53, 3.55, 0.5, RED, [0, 2.1, 0], 20), tube(3.55, 3.57, 0.16, GOLD, [0, 1.8, 0], 20), tube(0.9, 3.6, 2, "#F3E6CC", [0, 2.6, 0], 20), dome(0.95, 0.5, "#D9C7A0", [0, 4.6, 0]), ring(0.85, 0.13, RED, [0, 4.75, 0], [X, 0, 0]), ...Array.from({ length: 10 }, (_, i) => { const a = i * 0.628; return beam([Math.sin(a) * 3.62, 2.6, Math.cos(a) * 3.62], [Math.sin(a) * 0.95, 4.66, Math.cos(a) * 0.95], 0.1, RED); }), box(1.7, 2.2, 0.3, "#A8651F", [0, 0, 3.4]), face(1.3, 1.9, M.carpet, [0, 0.1, 3.58]), face(2.2, 1.5, M.carpet, [3.5, 0.5, 0.6], X)];
  const camp = [[14, -56, 0.3], [27, -46, -0.7], [14, -33, 2.6], [36, -60, -0.4], [40, -38, -1.6], [-3, 118, 2.6], [-20, 121, 3.4]].filter(([x, z]) => track.near(x, z).dist > WALL + 6); camp.forEach(([x, z]) => take(x, z, 6)); place(tree(yurt), mat, camp.map(([x, z, turn]) => ({ at: new T.Vector3(x, track.ground(x, z), z), turn, size: 1.1 })));
  const more = scatter(8, WALL + 9, 40, 22); more.forEach((o) => take(o.at.x, o.at.z, 6)); place(tree(yurt), mat, more.map((o) => ({ ...o, turn: Math.atan2(P[o.k].x - o.at.x, P[o.k].z - o.at.z) })));
  const horse = (c, m) => [solid(new T.CapsuleGeometry(0.62, 1.5, 4, 9), c, [0, 1.75, 0], [X, 0, 0]), beam([0, 1.9, 0.9], [0, 3.1, 1.7], 0.5, c), beam([0, 3.15, 1.5], [0, 2.7, 2.5], 0.36, c), beam([0, 2.2, 0.75], [0, 3.4, 1.5], 0.24, m), beam([0, 2, -1.2], [0, 0.8, -1.7], 0.24, m), ...[-0.35, 0.35].flatMap((x) => [0.9, -0.95].map((z) => tube(0.15, 0.11, 1.4, c, [x, 0, z], 6))), ...[-0.13, 0.13].map((x) => cone(0.09, 0.3, c, [x, 3.3, 1.55], 4))];
  const herd = scatter(26, WALL + 6, 48, 6); place(tree(horse("#8A5230", "#2B1B1B")), mat, herd.filter((_, i) => i % 3 === 0)); place(tree(horse("#F2ECE2", "#CFC4B4")), mat, herd.filter((_, i) => i % 3 === 1)); place(tree(horse("#4A3328", "#1E1414")), mat, herd.filter((_, i) => i % 3 === 2));
  place(tree([ball(0.75, "#FFFBF0", [0, 1.1, 0], [0.9, 0.85, 1.25], undefined, 7), ball(0.33, "#33261F", [0, 1.45, 1], [0.8, 1, 1.2], undefined, 6), ...[-0.35, 0.35].flatMap((x) => [0.45, -0.45].map((z) => box(0.14, 0.7, 0.14, "#33261F", [x, 0, z])))]), mat, scatter(60, WALL + 5, 55, 2.6));

  /* ---------- Дунганская мечеть Каракола ---------- */
  const eave = (w, d, h, c, y) => { const g = new T.CylinderGeometry(0.36, 0.72, h, 4, 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = (p.getY(i) + h / 2) / h, k = 1 - 0.28 * Math.sin(t * PI); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } g.rotateY(PI / 4); g.applyMatrix4(new T.Matrix4().makeScale(w, 1, d)); g.computeVertexNormals(); return [solid(g, c, [0, y + h / 2, 0], undefined, { flat: true }), ...[-1, 1].flatMap((a) => [-1, 1].map((b) => beam([a * w * 0.47, y + 0.1, b * d * 0.47], [a * w * 0.55, y + 1.1, b * d * 0.55], 0.3, GOLD)))]; };
  const mosque = [box(24, 1, 17, "#B9A58C"), box(17, 5, 11, "#D9483B", [0, 1, 0]), ...Array.from({ length: 7 }, (_, i) => i).flatMap((i) => [-1, 1].flatMap((s) => [tube(0.32, 0.32, 5, "#C2122E", [-10.2 + i * 3.4, 1, s * 7.2], 8), box(1.4, 0.7, 0.4, "#2F9E8F", [-10.2 + i * 3.4, 5.2, s * 7.2])])), box(22.5, 0.7, 15.6, "#2F6BD0", [0, 6, 0]), box(22.6, 0.25, 15.7, GOLD, [0, 6.3, 0]), ...eave(27, 20, 4, "#2F9E7C", 6.7), box(11, 2.4, 7, "#D9483B", [0, 10, 0]), box(11.4, 0.4, 7.4, GOLD, [0, 12, 0]), ...eave(16, 11.5, 3.4, "#2F9E7C", 12.4), ball(0.7, GOLD, [0, 16.4, 0]), ...[-2, -1, 0, 1, 2].map((i) => box(1.8, 3.2, 0.2, "#FFC93C", [i * 3.3, 1.2, 5.6])), ...[-2, -1, 0, 1, 2].map((i) => box(1.3, 2.8, 0.24, "#1F6FC4", [i * 3.3, 1.2, 5.64])), box(4, 9, 4, "#D9483B", [17, 0, 0]), box(3.2, 4, 3.2, "#2F6BD0", [17, 9, 0]), ...eave(7, 7, 2.6, "#2F9E7C", 13).map((g) => g.translate(17, 0, 0))];
  stand(mosque, -14, 104, 1.1, 0.95); take(-14, 104, 22);

  /* ---------- Вдоль дороги ---------- */
  // Аллеи пирамидальных тополей с побелёнными стволами; со стороны озера их нет, чтобы видеть воду
  const poplar = [tube(0.26, 0.36, 1.7, WHITE, [0, 0, 0], 7), ...[[1.1, 5, 1.5], [1.35, 6, 3.6], [1.05, 5.4, 6.6]].map(([r, h, y], i) => ball(1, ["#4F9A3E", "#62AE48", "#7CC257"][i], [0, y + h / 2, 0], [r, h / 2, r], undefined, 7))], alley = [];
  for (const s of [-1, 1]) for (let k = 0; k < N; k += 4) { const p = track.point(k, s * (WALL + 5.5)); if ((k >> 5) % 3 === 2 || shore(p.x, p.z) < 26 || track.near(p.x, p.z).dist < WALL + 4 || busy.some((b) => Math.hypot(b.x - p.x, b.z - p.z) < b.r)) continue; alley.push({ at: p.setY(track.ground(p.x, p.z) - 0.1), turn: k, size: 0.85 + rnd() * 0.35 }); }
  place(tree(poplar), mat, alley);
  // Абрикосовый сад, ели Тянь-Шаня, облепиха
  const apricot = [tube(0.2, 0.3, 1.8, "#7A5238", [0, 0, 0], 6), ball(1.8, "#6DB04A", [0, 2.9, 0], [1, 0.85, 1], undefined, 8), ball(1.2, "#83C458", [0.8, 3.4, 0.5], undefined, undefined, 7), ...Array.from({ length: 12 }, (_, i) => ball(0.2, "#FF9A1F", [Math.sin(i * 2.4) * 1.85, 2.3 + (i % 4) * 0.45, Math.cos(i * 2.4) * 1.85], undefined, undefined, 5))];
  place(tree(apricot), mat, scatter(62, WALL + 8, 60, 5).map((o) => ({ ...o, size: 0.9 + rnd() * 0.5 })));
  place(tree([tube(0.3, 0.4, 1.4, "#6B4430", [0, 0, 0], 6), ...[0, 1, 2, 3].map((i) => cone(1.7 - i * 0.36, 3.4, i % 2 ? "#2B7F5E" : "#226B50", [0, 1 + i * 2.1, 0], 7))]), mat, scatter(150, 45, 120).map((o) => ({ ...o, size: 0.9 + rnd() * 0.8 })));
  place(tree([0, 1, 2].flatMap((i) => [ball(0.8, "#9DB27A", [Math.sin(i * 2) * 0.7, 0.6, Math.cos(i * 2) * 0.7], [1, 0.9, 1], undefined, 6), ...[0, 1, 2, 3].map((j) => ball(0.14, "#FF8A1F", [Math.sin(i * 2 + j) * 1.3, 0.8 + (j % 2) * 0.4, Math.cos(i * 2 + j) * 1.3], undefined, undefined, 4))])), mat, scatter(46, WALL + 2.5, 32, 3));
  // Камни с петроглифами, прилавки с рыбой и абрикосами
  const rocks = scatter(15, WALL + 3, WALL + 8, 13); rocks.forEach((o) => take(o.at.x, o.at.z, 3));
  place(tree([ball(1.9, "#7B6A62", [0, 0.6, -0.8], [1.15, 0.95, 0.75], undefined, 7), face(2.9, 2.1, M.ibex, [0, 0.25, 0.72])]), mat, rocks.map((o) => ({ ...o, turn: Math.atan2(P[o.k].x - o.at.x, P[o.k].z - o.at.z) })));
  const shop = (map, c, goods) => tree([...[-2.4, 2.4].flatMap((x) => [-1.4, 1.4].map((z) => box(0.16, 3.1, 0.16, WOOD, [x, 0, z]))), ...[0, 1, 2, 3, 4].map((i) => solid(new T.BoxGeometry(1.06, 0.14, 3.9), i % 2 ? WHITE : c, [-2.12 + i * 1.06, 3.2, 0], [0.14, 0, 0])), box(5, 1.1, 1.2, WOOD, [0, 0, 0.9]), face(4.8, 1.1, map, [0, 3.5, 1.7]), ...goods]);
  const shops = scatter(12, WALL + 4.5, WALL + 7, 24).map((o) => ({ ...o, turn: Math.atan2(P[o.k].x - o.at.x, P[o.k].z - o.at.z) }));
  place(shop(M.fish, "#1FB5C9", [box(4.6, 0.1, 0.1, WOOD, [0, 2.7, 0.9]), ...Array.from({ length: 11 }, (_, i) => ball(0.3, i % 2 ? "#C98A3A" : "#E0A552", [-2.1 + i * 0.42, 2.1, 0.9], [0.45, 1.6, 0.3], undefined, 6))]), mat, shops.filter((_, i) => i % 2));
  place(shop(M.fruit, "#FF9A1F", Array.from({ length: 30 }, (_, i) => ball(0.25, ["#FF9A1F", "#E3203C", "#FFD24A"][Math.floor((i % 10) / 3.4)], [-2.1 + (i % 10) * 0.46, 1.25 + (i % 3) * 0.12, 0.6 + Math.floor(i / 10) * 0.32], undefined, undefined, 5))), mat, shops.filter((_, i) => i % 2 === 0));
  for (const [f, map] of signs) gantry(ctx, K, mat, f, map);
  return { elka: { x: -14, z: -40, size: 0.85 } };
}
