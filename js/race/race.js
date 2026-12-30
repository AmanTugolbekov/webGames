// Гонка: физика картов, предметы, соперники и камеры. Ничего не знает о телефонах и страницах.
import * as T from "../vendor/three.js";
import { makeKart, part, merge } from "./models.js";
import { HALF, WALL, RAMP } from "./track.js";

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const TOP = 31, GRAVITY = 34, X = Math.PI / 2, UP = new T.Vector3(0, 1, 0), DT = 1 / 60;
const LEVELS = [[0.75, 0.7, "#6FC3FF"], [1.6, 1.25, "#FFB02E"], [2.7, 2, "#FF5CC8"]]; // секунды дрифта, длина ускорения, цвет искр

// Чем дальше от первого места, тем сильнее предметы.
function draw(rank) { // rank: 0 — лидер, 1 — последний
  const w = { ice: 4 - rank * 3, shield: 3 - rank, snow: 1.5 + rank * 2.5, pop: 1.2 + rank, turbo: 1 + rank * 4, storm: rank > 0.55 ? 1.6 : 0 };
  let r = Math.random() * Object.values(w).reduce((a, b) => a + b);
  for (const [k, v] of Object.entries(w)) if ((r -= v) < 0) return k;
  return "turbo";
}

export class Race {
  // racers: [{ char, name, photo, human }]; hear(событие, машина) — для звуков и вибрации.
  constructor(track, racers, laps, hear = () => {}) {
    Object.assign(this, { track, laps, hear, time: 0, live: false, over: false, shots: [], ices: [], order: [], left: Infinity });
    this.group = new T.Group(); track.scene.add(this.group);
    this.karts = racers.map((r, i) => {
      const model = makeKart(r.char, r.photo), k = track.N - 5 - Math.floor(i / 2) * 4 - (i % 2) * 2, lat = i % 2 ? 3.4 : -3.4, p = track.point(k, lat);
      this.group.add(model.root);
      return { ...r, i, model, x: p.x, z: p.z, y: p.y, h: track.heading(k), move: track.heading(k), v: 0, vy: 0, air: 0, near: track.near(p.x, p.z), lap: 0, prog: k - track.N, q: 0,
        input: { steer: 0, drift: false }, assist: r.assist ?? !r.human, auto: !r.human, drift: 0, charge: 0, boost: 0, item: null, roll: 0, shield: 0, spin: 0, safe: 0, slow: 0, yaw: 0, px: 0, pz: 0, draft: 0, sag: 0, sagv: 0, wrong: 0, stuck: 0, done: 0, place: i + 1,
        skill: 0.93 + Math.random() * 0.07, lane: (Math.random() - 0.5) * 9, think: 0, wait: 0, roll3d: 0, pitch: 0, cam: null };
    });
    this.order = [...this.karts];
    this.makeBoxes(); this.makeBits();
    this.sync(0);
  }

  /* ---------- Предметы на трассе ---------- */
  makeBoxes() {
    const g = merge([part(new T.RoundedBoxGeometry(1.7, 1.7, 1.7, 2, 0.18), "#FF5C93"), part(new T.BoxGeometry(0.36, 1.76, 1.76), "#FFF8E8"), part(new T.BoxGeometry(1.76, 1.76, 0.36), "#FFF8E8"), ...[-1, 1].map((s) => part(new T.TorusGeometry(0.34, 0.12, 6, 12), "#FFE14A", [s * 0.33, 1.1, 0], [0, 0.4 * s, 0]))]);
    this.boxes = this.track.rows.map(({ k, lat }) => { const p = this.track.point(k, lat, 1.5); return { p, gone: 0 }; });
    this.boxMesh = new T.InstancedMesh(g, new T.MeshLambertMaterial({ vertexColors: true }), this.boxes.length); this.boxMesh.frustumCulled = false;
    this.group.add(this.boxMesh);
    this.ballGeo = new T.IcosahedronGeometry(0.8, 1); this.ballMat = new T.MeshLambertMaterial({ color: "#FFFFFF", emissive: "#88AADD", emissiveIntensity: 0.4 });
    this.iceGeo = merge([part(new T.IcosahedronGeometry(1.1, 0), "#BFF1FF", [0, 0.5, 0], [0, 0, 0], [1.1, 0.8, 1]), part(new T.IcosahedronGeometry(0.7, 0), "#8FDFFF", [0.8, 0.35, 0.5]), part(new T.IcosahedronGeometry(0.6, 0), "#E6FBFF", [-0.8, 0.3, -0.4])]);
    this.iceMat = new T.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 120, specular: 0xffffff, transparent: true, opacity: 0.9 });
  }
  makeBits() { // искры, снег из-под колёс, конфетти
    const n = 420; this.bits = Array.from({ length: n }, () => ({ life: 0 })); this.bit = 0;
    this.bitMesh = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial(), n); this.bitMesh.frustumCulled = false;
    this.bitMesh.setColorAt(0, new T.Color("#fff")); this.group.add(this.bitMesh);
  }
  spray(x, y, z, color, { n = 1, speed = 4, up = 4, size = 0.22, life = 0.6, vx = 0, vz = 0 } = {}) {
    for (let i = 0; i < n; i++) {
      const id = this.bit++ % this.bits.length, a = Math.random() * 6.28, s = speed * (0.4 + Math.random() * 0.6);
      Object.assign(this.bits[id], { x, y, z, vx: vx + Math.sin(a) * s, vy: up * (0.4 + Math.random() * 0.8), vz: vz + Math.cos(a) * s, life, full: life, size: size * (0.6 + Math.random() * 0.8) });
      this.bitMesh.setColorAt(id, col.set(Array.isArray(color) ? pick(color) : color));
    }
    this.bitMesh.instanceColor.needsUpdate = true;
  }

  start() { this.live = true; }

  update(dt) {
    this.acc = Math.min((this.acc || 0) + dt, DT * 5);
    while (this.acc >= DT) { this.acc -= DT; this.step(DT); }
    this.sync(dt);
  }

  step(dt) {
    this.time += dt;
    for (const k of this.karts) this.drive(k, dt);
    this.bump();
    this.things(dt);
    // Места: сначала финишировавшие, дальше по пройденному пути.
    this.order.sort((a, b) => (a.done && b.done ? a.done - b.done : a.done ? -1 : b.done ? 1 : b.prog - a.prog));
    this.order.forEach((k, i) => { k.place = i + 1; });
    if (this.live && !this.over) {
      const people = this.karts.filter((k) => k.human);
      if (this.left === Infinity && people.some((k) => k.done)) this.left = 45;
      if (this.left < Infinity) this.left -= dt;
      if (people.length && (people.every((k) => k.done) || this.left <= 0)) { this.over = true; this.hear("over"); }
    }
  }

  /* ---------- Машина ---------- */
  pilot(k, dt) { // водитель-компьютер; он же подсказывает руль новичкам
    const t = this.track, look = 5 + Math.round(k.v * 0.28);
    if ((k.think -= dt) <= 0) {
      k.think = 0.6 + Math.random(); if (Math.random() < 0.35) k.lane = clamp(k.lane + (Math.random() - 0.5) * 7, -5.5, 5.5);
      // К подарку, если он нужен и рядом.
      if (!k.item && !k.roll) { const r = t.rows.find((r) => { const d = (r.k - k.near.k + t.N) % t.N; return d > 6 && d < 40; }); if (r) k.lane = pick([-6, -2, 2, 6]); }
    }
    for (const i of this.ices) { const d = (i.k - k.near.k + t.N) % t.N; if (d < 16 && Math.abs(i.lat - k.lane) < 2.2) k.lane = i.lat + (i.lat > 0 ? -3.4 : 3.4); }
    const goal = t.point(k.near.k + look, k.lane), want = Math.atan2(goal.x - k.x, goal.z - k.z);
    return clamp(-turnTo(k.h, want) * 2.6, -1, 1);
  }

  drive(k, dt) {
    const t = this.track, f = this.live ? 1 : 0;
    for (const n of ["shield", "safe", "slow", "boost", "wait"]) k[n] = Math.max(0, k[n] - dt);
    if (k.roll > 0 && (k.roll -= dt) <= 0) { k.roll = 0; k.item = k.next; k.wait = 1 + Math.random() * 5; this.hear("item", k); }

    const robot = k.auto || k.done;
    let steer = robot ? this.pilot(k, dt) : k.input.steer, drift = !robot && k.input.drift;
    if (!robot && k.assist && f) {
      // Помощь: подруливает к дороге, заметнее всего, когда игрок сам не рулит или уходит на обочину.
      k.lane = clamp(k.near.lat, -4.5, 4.5);
      const hint = this.pilot(k, 0), edge = clamp((Math.abs(k.near.lat) - 5) / 4, 0, 1);
      steer = clamp(steer + hint * (0.5 * (1 - Math.abs(steer) * 0.6) + edge * 0.5) * (k.drift ? 0.55 : 1), -1, 1);
    }
    if (robot && f && k.item && !k.wait && !k.done) this.use(k);

    if (k.spin > 0) { k.spin -= dt; steer = 0; drift = false; k.v *= 1 - 2.6 * dt; if (k.spin <= 0) { k.spin = 0; k.safe = 1.6; } }

    // Дрифт: держать кнопку в повороте, отпустить — ускорение.
    if (drift && !k.drift && Math.abs(steer) > 0.25 && k.v > 13 && !k.air) { k.drift = Math.sign(steer); k.charge = 0; k.vy = 4.2; k.air = 0.01; this.hear("drift", k); }
    if (k.drift && (!drift || k.v < 9)) {
      const l = LEVELS.findLastIndex(([s]) => k.charge >= s);
      if (l >= 0 && !k.spin) { k.boost = Math.max(k.boost, LEVELS[l][1]); this.hear("boost", k); }
      k.drift = 0; k.charge = 0;
    }
    const agile = 1 - 0.32 * clamp(k.v / TOP, 0, 1.2);
    let rate = steer * 2.35 * agile * clamp(k.v / 8, 0, 1);
    if (k.drift) {
      rate = k.drift * (0.95 + steer * k.drift * 0.75);
      const before = LEVELS.findLastIndex(([s]) => k.charge >= s); k.charge += dt * (0.8 + Math.max(0, steer * k.drift) * 0.45);
      if (LEVELS.findLastIndex(([s]) => k.charge >= s) > before) this.hear("charge", k);
    }
    // Руль отзывается сразу, но не рывком; в прыжке машину почти не повернуть.
    if (k.air > 0.12) rate *= 0.45;
    k.yaw += (rate - k.yaw) * Math.min(1, 20 * dt);
    k.turn = steer; k.h -= k.yaw * dt;

    // Скорость: газ нажат всегда.
    const side = Math.abs(k.near.lat), off = side > HALF + 0.6 && !k.air, slope = k.air || k.v < 5 ? 0 : clamp(k.vy / k.v, -0.15, 0.15);
    let top = TOP * (robot ? k.skill : 1);
    const lead = this.lead ?? 0;
    if (robot && !k.done) top *= clamp(1 + (lead - k.prog) * 0.0011, 0.84, 1.1);
    else if (!k.done) top *= 1 + clamp((this.order[0].prog - k.prog) * 0.00045, 0, 0.07);
    if (k.done) top *= 0.62;
    if (!k.air && !k.boost) top *= 1 - 0.36 * ease(HALF + 0.5, HALF + 3.6, side); // чем дальше в снег, тем медленнее
    if (!k.drift) top *= 1 - 0.025 * steer * steer; // крутой поворот стоит скорости, дрифт — нет
    top *= (1 - slope * 0.7) * (1 + k.draft * 0.08);
    if (k.slow) top *= 0.62;
    if (k.boost) top = TOP * 1.42;
    const gain = k.boost ? 46 : 15;
    if (f && !k.spin) k.v += clamp(top - k.v, -(off || k.slow ? 24 : 15) * dt, gain * dt * (1.15 - clamp(k.v / top, 0, 1) * 0.75));
    if (!f) k.v = 0;
    k.move += turnTo(k.move, k.h) * Math.min(1, (k.drift ? 4.6 : 11) * dt);
    k.x += (Math.sin(k.move) * k.v + k.px) * dt; k.z += (Math.cos(k.move) * k.v + k.pz) * dt;
    const fade = Math.exp(-4.5 * dt); k.px *= fade; k.pz *= fade; // толчок от удара затухает

    // Дорога под колёсами, снежный отбойник по краям.
    let q = t.near(k.x, k.z, k.near.k);
    if (q.dist > WALL + 14) q = t.near(k.x, k.z);
    if (Math.abs(q.lat) > WALL) {
      const s = Math.sign(q.lat), p = t.point(q.k, s * WALL), d = t.D[q.k];
      k.x = p.x + d.x * q.along; k.z = p.z + d.z * q.along;
      // Отбойник: вдоль него машина скользит, а от прямого удара её отбрасывает на дорогу.
      const g = t.heading(q.k), into = turnTo(g, k.move) * -s, nx = d.z * s, nz = -d.x * s, push = k.px * nx + k.pz * nz;
      if (push < 0) { k.px -= nx * push * 1.4; k.pz -= nz * push * 1.4; }
      if (into > 0) {
        const hard = k.v * Math.sin(Math.min(into, X));
        if (hard > 5) {
          k.v = Math.max(k.v * 0.55, k.v - hard * 0.55); const kick = Math.min(9, hard * 0.5); k.px += nx * kick; k.pz += nz * kick; k.h += turnTo(k.h, g) * 0.45; k.yaw = 0;
          if (hard > 9) k.drift = k.charge = 0;
          this.hear("wall", k); this.spray(k.x, k.y + 0.6, k.z, "#FFFFFF", { n: 8, size: 0.35 });
        } else { k.v *= 1 - 0.35 * dt; if (Math.random() < 0.3) this.spray(k.x, k.y + 0.5, k.z, "#FFFFFF", { size: 0.25 }); }
        k.move = g + s * 0.03; k.h += turnTo(k.h, k.move) * Math.min(1, 5 * dt);
      }
      q = t.near(k.x, k.z, q.k);
    }
    const dk = ((q.k - k.near.k + t.N * 1.5) % t.N) - t.N / 2;
    k.prog += dk; k.near = q;
    const lap = Math.floor(k.prog / t.N) + 1;
    if (lap > k.lap && this.live) {
      k.lap = lap;
      if (lap > this.laps && !k.done) { k.done = this.time; k.item = null; k.drift = 0; this.hear("finish", k); if (k.human) this.spray(k.x, k.y + 2, k.z, PARTY, { n: 50, speed: 9, up: 11, size: 0.35, life: 1.6 }); }
      else if (lap > 1 && lap <= this.laps) this.hear("lap", k);
    }
    const floor = t.floor(q);
    if (k.air) {
      k.vy -= GRAVITY * dt; k.y += k.vy * dt; k.air += dt;
      if (k.y <= floor) { k.sagv = Math.max(-5, k.sagv + k.vy * 0.28); if (k.air > 0.45) { this.hear("land", k); this.spray(k.x, floor + 0.2, k.z, t.def.ground[0], { n: 10, speed: 6 }); if (!k.spin) k.boost = Math.max(k.boost, 0.45); } k.y = floor; k.air = 0; k.vy = 0; }
    } else {
      const climb = clamp((floor - k.y) / dt, -30, 30), drop = k.y - floor;
      if (drop > 0.35 || (k.vy > 3 && climb < k.vy - 9)) { k.air = 0.01; k.vy = clamp(k.vy, 0, 13); k.y += k.vy * dt; }
      else { k.vy += (climb - k.vy) * 0.5; k.y = floor; }
    }

    // Подсказка «не туда» и помощь застрявшим.
    const away = Math.cos(k.h - t.heading(q.k));
    k.wrong = this.live && away < -0.35 && !k.spin ? k.wrong + dt : 0;
    k.stuck = this.live && k.v < 3 && !k.spin ? k.stuck + dt : 0;
    if (k.wrong > 2.5 || k.stuck > 2) { const p = t.point(q.k, clamp(q.lat, -4, 4)); Object.assign(k, { x: p.x, z: p.z, h: t.heading(q.k), move: t.heading(q.k), v: 10, wrong: 0, stuck: 0, safe: 1.5, drift: 0, px: 0, pz: 0, yaw: 0 }); }

    if (!k.air) for (const p of t.pads) { const d = (q.k - p.k + t.N) % t.N; if (d < 6 && Math.abs(q.lat - p.lat) < 2.8) { if (k.boost < 0.5) this.hear("boost", k); k.boost = Math.max(k.boost, 0.95); } }
    k.sagv += (-k.sag * 190 - k.sagv * 15) * dt; k.sag = clamp(k.sag + k.sagv * dt, -0.2, 0.12); // пружинит после приземления
    if (this.live) this.trail(k, off, dt);
  }

  trail(k, off, dt) {
    const s = Math.sin(k.h), c = Math.cos(k.h), back = (side, d = 1.1) => [k.x - s * d - c * side, k.y + 0.25, k.z - c * d + s * side];
    if (k.drift) {
      const l = LEVELS.findLastIndex(([t]) => k.charge >= t);
      if (Math.random() < 0.75) this.spray(...back(Math.random() < 0.5 ? 0.9 : -0.9), l < 0 ? "#FFFFFF" : LEVELS[l][2], { speed: 2.5, up: 4, size: l < 0 ? 0.16 : 0.24, life: 0.35 });
    }
    if (k.boost && Math.random() < 0.9) this.spray(...back(Math.random() < 0.5 ? 0.52 : -0.52, 1.8), ["#FFE14A", "#FF9F45", "#FF5C3E"], { speed: 1.2, up: 1, size: 0.34, life: 0.28, vx: s * k.v * 0.5, vz: c * k.v * 0.5 });
    if (k.draft > 0.5 && Math.random() < 0.5) this.spray(k.x + c * (Math.random() < 0.5 ? 1.3 : -1.3) + s * 2, k.y + 0.7 + Math.random(), k.z - s * (Math.random() < 0.5 ? 1.3 : -1.3) + c * 2, "#DFF3FF", { speed: 0.4, up: 0.4, size: 0.13, life: 0.3 });
    if (off && k.v > 8 && Math.random() < 0.6) this.spray(...back(Math.random() * 1.8 - 0.9), this.track.def.ground[0], { speed: 2, up: 4, size: 0.3, life: 0.45 });
    if (k.slow && Math.random() < 0.3) this.spray(k.x, k.y + 2.4, k.z, "#DDEBFF", { speed: 2, up: 1, size: 0.2 });
  }

  bump() {
    const a = this.karts, mass = (k) => (k.shield ? 3 : 1) * (k.boost ? 1.4 : 1);
    for (const k of a) k.pull = 0;
    for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) {
      const p = a[i], q = a[j], dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 0.01, over = 2.15 - d;
      // Воздушный карман: едешь вплотную за соперником — разгоняешься сильнее.
      if (d < 17 && this.live) for (const [me, he, s] of [[p, q, 1], [q, p, -1]]) { const fx = Math.sin(me.move), fz = Math.cos(me.move), ahead = (dx * fx + dz * fz) * s; if (ahead > 2.5 && Math.abs(dx * fz - dz * fx) < 1.7 && me.v > 18 && he.v > 14) me.pull = 1; }
      if (over <= 0 || Math.abs(p.y - q.y) > 1.6) continue;
      const nx = dx / d, nz = dz / d, mp = mass(p), mq = mass(q), wp = mq / (mp + mq), wq = 1 - wp;
      p.x -= nx * over * wp; p.z -= nz * over * wp; q.x += nx * over * wq; q.z += nz * over * wq;
      // Удар с настоящим обменом импульсом: лёгкого отбрасывает сильнее.
      const vel = (k) => (Math.sin(k.move) * k.v + k.px) * nx + (Math.cos(k.move) * k.v + k.pz) * nz, close = vel(p) - vel(q);
      if (close <= 0 || !this.live) continue;
      const hit = Math.min(close * 1.5, 16) + 1.2;
      for (const [k, w, sgn] of [[p, wp, -1], [q, wq, 1]]) {
        const ix = nx * hit * w * sgn, iz = nz * hit * w * sgn, fx = Math.sin(k.move), fz = Math.cos(k.move), along = clamp(ix * fx + iz * fz, -7, 5);
        k.v = Math.max(0, k.v + along * 0.7); k.px = clamp(k.px + ix - fx * along, -9, 9); k.pz = clamp(k.pz + iz - fz * along, -9, 9);
      }
      if (close > 1.5 && this.time - (p.met || 0) > 0.4) { p.met = this.time; this.hear("bump", p); this.spray((p.x + q.x) / 2, p.y + 0.8, (p.z + q.z) / 2, "#FFF3B0", { n: clamp(Math.round(close), 4, 12) }); }
    }
    for (const k of a) k.draft = clamp(k.draft + (k.pull ? 1.1 : -1.6) * DT, 0, 1);
  }

  /* ---------- Предметы ---------- */
  use(k) {
    const it = k.item;
    if (!it || k.spin || k.done || !this.live) return;
    k.item = null; this.hear("use", k, it);
    const t = this.track;
    if (it === "turbo") { k.boost = Math.max(k.boost, 1.7); this.hear("boost", k); }
    if (it === "shield") k.shield = 7;
    if (it === "ice") { const kk = (k.near.k - 3 + t.N) % t.N, p = t.point(kk, k.near.lat), m = new T.Mesh(this.iceGeo, this.iceMat); m.position.copy(p); m.rotation.y = Math.random() * 6; this.group.add(m); this.ices.push({ k: kk, lat: k.near.lat, x: p.x, z: p.z, m, life: 40, by: k, hold: 0.6 }); if (this.ices.length > 14) this.drop(this.ices, 0); }
    if (it === "snow") { const m = new T.Mesh(this.ballGeo, this.ballMat); this.group.add(m); const goal = this.order[k.place - 2]; this.shots.push({ x: k.x + Math.sin(k.h) * 2.4, z: k.z + Math.cos(k.h) * 2.4, y: k.y + 0.9, h: k.h, v: Math.max(k.v, 20) + 21, k: k.near.k, by: k, goal: goal?.done ? null : goal, m, life: 4.5 }); }
    if (it === "pop") { this.spray(k.x, k.y + 1.5, k.z, PARTY, { n: 60, speed: 17, up: 8, size: 0.38, life: 1 }); for (const o of this.karts) if (o !== k && Math.hypot(o.x - k.x, o.z - k.z) < 15) this.hit(o, k); }
    if (it === "storm") for (const o of this.karts) if (o.place < k.place && !o.done) { if (o.shield) o.shield = 0; else { o.slow = 3.2; this.hear("frozen", o, k); } }
  }
  hit(k, by) {
    if (k.spin || k.safe || k.done) return;
    if (k.shield) { k.shield = 0; k.safe = 1; this.hear("block", k); return; }
    k.spin = 1.15; k.drift = 0; k.charge = 0; k.boost = 0; k.vy = 6; k.air = 0.01; k.y += 0.05;
    this.spray(k.x, k.y + 1, k.z, ["#FFFFFF", "#BFE6FF"], { n: 22, speed: 8, up: 8, size: 0.4 });
    this.hear("hit", k, by);
  }
  drop(list, i) { const [o] = list.splice(i, 1); this.group.remove(o.m); }

  things(dt) {
    const t = this.track;
    this.lead = Math.max(...this.karts.filter((k) => k.human && !k.auto).map((k) => k.prog), -Infinity); if (this.lead === -Infinity) this.lead = this.order[0].prog;
    for (const b of this.boxes) {
      if (b.gone > 0) { b.gone -= dt; continue; }
      for (const k of this.karts) if (Math.abs(k.x - b.p.x) < 2 && Math.abs(k.z - b.p.z) < 2 && Math.hypot(k.x - b.p.x, k.z - b.p.z) < 1.95 && k.y - b.p.y < 1.5 && this.live) {
        b.gone = 3.5; this.spray(b.p.x, b.p.y, b.p.z, PARTY, { n: 12, speed: 6, up: 6 });
        if (!k.item && !k.roll && !k.done) { k.roll = 0.9; k.next = draw((k.place - 1) / Math.max(1, this.karts.length - 1)); this.hear("box", k); }
        break;
      }
    }
    for (let i = this.ices.length - 1; i >= 0; i--) {
      const o = this.ices[i]; o.life -= dt; o.hold -= dt;
      const k = this.karts.find((k) => (k !== o.by || o.hold < 0) && !k.air && Math.hypot(k.x - o.x, k.z - o.z) < 1.9);
      if (k || o.life < 0) { if (k) { this.spray(o.x, k.y + 0.6, o.z, "#BFF1FF", { n: 12 }); this.hit(k, o.by); } this.drop(this.ices, i); }
    }
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i]; s.life -= dt;
      const q = t.near(s.x, s.z, s.k); s.k = q.k;
      const g = s.goal && !s.goal.done && Math.hypot(s.goal.x - s.x, s.goal.z - s.z), close = g && g < 26;
      const p = close ? s.goal : t.point(q.k + 9, clamp(q.lat, -5, 5)); // вдоль дороги, вблизи наводится
      s.h += turnTo(s.h, Math.atan2(p.x - s.x, p.z - s.z)) * Math.min(1, (close ? 9 : 7) * dt);
      s.x += Math.sin(s.h) * s.v * dt; s.z += Math.cos(s.h) * s.v * dt; s.y = q.y + 0.9;
      const k = this.karts.find((k) => k !== s.by && Math.hypot(k.x - s.x, k.z - s.z) < 1.9 && Math.abs(k.y - s.y) < 3);
      if (k) this.hit(k, s.by);
      if (Math.random() < 0.7) this.spray(s.x, s.y, s.z, "#FFFFFF", { speed: 1, up: 1, size: 0.2, life: 0.35 });
      if (k || s.life < 0 || Math.abs(q.lat) > WALL + 1) { this.spray(s.x, s.y, s.z, "#FFFFFF", { n: 12 }); this.drop(this.shots, i); } else { s.m.position.set(s.x, s.y, s.z); s.m.rotation.x += dt * 12; }
    }
  }

  /* ---------- Картинка ---------- */
  sync(dt) {
    const now = performance.now() / 1000, t = this.track;
    for (const k of this.karts) {
      const { root, tilt, head, axles, bubble, shade } = k.model, turn = k.turn || 0;
      root.position.set(k.x, k.y, k.z);
      const ahead = t.floor(t.near(k.x + Math.sin(k.h) * 1.4, k.z + Math.cos(k.h) * 1.4, k.near.k)), behind = t.floor(t.near(k.x - Math.sin(k.h) * 1.4, k.z - Math.cos(k.h) * 1.4, k.near.k));
      k.pitch += ((k.air ? clamp(-k.vy * 0.03, -0.35, 0.3) : -Math.atan2(ahead - behind, 2.8)) - k.pitch) * Math.min(1, dt * 12);
      k.slide = (k.slide || 0) + (-k.drift * 0.42 - (k.slide || 0)) * Math.min(1, dt * 9);
      root.rotation.set(0, 0, 0); root.rotateY(k.h + k.slide + (k.spin ? (1.15 - k.spin) * 11 : 0)); root.rotateX(k.pitch);
      k.roll3d += (turn * 0.13 * clamp(k.v / 20, 0, 1) - k.roll3d) * Math.min(1, dt * 8);
      tilt.rotation.z = k.roll3d; tilt.position.y = k.sag + (this.live && !k.air ? Math.sin(now * 38 + k.i) * 0.012 : 0);
      head.rotation.y = -turn * 0.35; head.rotation.z = turn * 0.12;
      for (const a of axles) { if (a.front) a.turn.rotation.y = -turn * 0.4; a.spin.rotation.x += (k.v * dt) / a.r; }
      bubble.visible = k.shield > 0 && (k.shield > 1.5 || Math.sin(now * 20) > 0);
      shade.visible = !k.air || k.air < 0.05; root.visible = !(k.safe && !k.spin && !this.over && Math.sin(now * 34) > 0.45);
    }
    this.boxes.forEach((b, i) => { const s = b.gone > 0 ? clamp(1 - b.gone * 3, 0, 1) : 1; o.position.copy(b.p); o.position.y += Math.sin(now * 2.4 + i) * 0.18; o.rotation.set(0.2, now * 1.6 + i, 0); o.scale.setScalar(s || 0.0001); o.updateMatrix(); this.boxMesh.setMatrixAt(i, o.matrix); });
    this.boxMesh.instanceMatrix.needsUpdate = true;
    this.bits.forEach((b, i) => {
      if (b.life > 0) { b.life -= dt; b.vy -= 15 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; o.position.set(b.x, b.y, b.z); o.rotation.set(b.life * 9, b.life * 7, 0); o.scale.setScalar(Math.max(0.0001, b.size * Math.min(1, (b.life / b.full) * 2))); } else o.scale.setScalar(0.0001);
      o.updateMatrix(); this.bitMesh.setMatrixAt(i, o.matrix);
    });
    this.bitMesh.instanceMatrix.needsUpdate = true;
    t.tick(now);
  }

  // Камера за машиной. aspect — пропорции её части экрана.
  camera(k, dt, aspect) {
    const c = (k.cam ??= { cam: new T.PerspectiveCamera(60, 1, 0.3, 1300), h: k.h, y: k.y, pull: 0, orbit: 0 });
    const goal = k.spin ? c.h : k.move + turnTo(k.move, k.h) * 0.45;
    c.h += turnTo(c.h, goal) * Math.min(1, 6.5 * dt); c.y += (k.y - c.y) * Math.min(1, 9 * dt); c.pull += ((k.boost ? 1 : 0) - c.pull) * Math.min(1, 5 * dt);
    if (k.done) c.orbit = Math.min(c.orbit + dt * 0.8, 2.6);
    const h = c.h + c.orbit, d = 7.5 + c.pull * 0.9, x = k.x - Math.sin(h) * d, z = k.z - Math.cos(h) * d;
    c.cam.position.set(x, Math.max(c.y + 3.35 - c.orbit * 0.4, this.track.floor(this.track.near(x, z, k.near.k)) + 1), z);
    c.cam.up.copy(UP);
    c.cam.lookAt(k.x + Math.sin(c.h) * (c.orbit ? 0 : 4.5), c.y + 1.05, k.z + Math.cos(c.h) * (c.orbit ? 0 : 4.5));
    // Угол по горизонтали держим одинаковым для широких и узких окошек.
    const wide = clamp(74 + (aspect - 1) * 12, 66, 96) + c.pull * 9;
    c.cam.fov = clamp((2 * Math.atan(Math.tan((wide * Math.PI) / 360) / aspect) * 180) / Math.PI, 34, 78);
    c.cam.aspect = aspect; c.cam.updateProjectionMatrix();
    return c.cam;
  }

  dispose() {
    this.track.scene.remove(this.group);
    for (const m of [this.boxMesh, this.bitMesh]) { m.geometry.dispose(); m.material.dispose(); m.dispose(); }
    for (const g of [this.ballGeo, this.iceGeo, this.ballMat, this.iceMat]) g.dispose();
    for (const k of this.karts) freeKart(k.model);
  }
}
export function freeKart(model) { model.root.traverse((m) => { if (m.material?.map && !m.material.polygonOffset) { m.material.map.dispose(); m.material.dispose(); } }); model.root.removeFromParent(); }
const o = new T.Object3D(), col = new T.Color();
export const PARTY = ["#E3203C", "#FFC21A", "#2443D6", "#FF8FB3", "#21B08B", "#FFFFFF"];
