// Новогоднее оформление: гирлянда под шапкой, сугроб внизу и снег.
const NS = "http://www.w3.org/2000/svg";
const calm = matchMedia("(prefers-reduced-motion: reduce)");

const bar = document.querySelector(".bar, .hello");
const lights = document.createElement("div");
lights.className = "lights";
lights.setAttribute("aria-hidden", "true");
bar?.after(lights);
let hung = 0;
function hang() {
  const swag = 150, n = Math.ceil(innerWidth / swag);
  if (n === hung) return;
  hung = n;
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${n * swag} 46`);
  svg.setAttribute("width", n * swag);
  svg.setAttribute("height", 46);
  let wire = "M0 4", bulbs = "";
  for (let i = 0; i < n; i++) {
    const x = i * swag;
    wire += `Q${x + swag / 2} 38 ${x + swag} 4`;
    for (let k = 0; k < 4; k++) {
      const t = (k + 0.5) / 4, px = x + swag * t, py = 4 * (1 - t) ** 2 + 76 * t * (1 - t) + 4 * t * t;
      const c = (i * 4 + k) % 4;
      bulbs += `<g transform="translate(${px} ${py})"><path d="M-3-1h6v5h-6z" fill="var(--wire)"/><path class="bulb b${c}" d="M0 20c-6 0-7-6-4-16h8c3 10 2 16-4 16z"/></g>`;
    }
  }
  svg.innerHTML = `<path d="${wire}" fill="none" stroke="var(--wire)" stroke-width="2.5"/>${bulbs}`;
  lights.replaceChildren(svg);
}

const drift = document.createElement("div");
drift.className = "drift";
drift.setAttribute("aria-hidden", "true");
drift.innerHTML = `<svg viewBox="0 0 1200 70" preserveAspectRatio="none"><path fill="#fff" d="M0 40C120 6 240 2 380 30s210 28 330 4 210-34 300-14 130 34 190 22v28H0z"/></svg>`;
const foot = document.querySelector(".foot");
foot ? foot.before(drift) : document.body.append(drift);

const canvas = document.createElement("canvas");
canvas.className = "snow";
canvas.setAttribute("aria-hidden", "true");
document.body.append(canvas);
const pen = canvas.getContext("2d");
let flakes = [], w = 0, hgt = 0, last = 0, frame = 0;
function size() {
  hang();
  const r = Math.min(2, devicePixelRatio || 1);
  w = innerWidth; hgt = innerHeight;
  canvas.width = w * r; canvas.height = hgt * r;
  pen.setTransform(r, 0, 0, r, 0, 0);
  const n = Math.round(Math.min(110, Math.max(35, (w * hgt) / 11000)));
  flakes = Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * hgt, r: 1.2 + Math.random() ** 2 * 3.6, p: Math.random() * 6.3 }));
}
function draw(t) {
  frame = requestAnimationFrame(draw);
  const dt = Math.min(0.05, (t - last) / 1000);
  last = t;
  // Во время раунда «Приза» и гонки экран закрыт сценой: снег не рисуем и не тратим батарею.
  if (document.querySelector(".stage, .race, .joy")) return;
  pen.clearRect(0, 0, w, hgt);
  pen.fillStyle = "#fff";
  for (const f of flakes) {
    f.y += (14 + f.r * 13) * dt;
    f.x += Math.sin(t / 1400 + f.p) * 9 * dt;
    if (f.y > hgt + 6) { f.y = -6; f.x = Math.random() * w; }
    pen.globalAlpha = 0.45 + f.r * 0.11;
    pen.beginPath();
    pen.arc(f.x, f.y, f.r, 0, 6.3);
    pen.fill();
  }
}
function toggle() {
  cancelAnimationFrame(frame);
  pen.clearRect(0, 0, w, hgt);
  if (!calm.matches && !document.hidden) { last = performance.now(); frame = requestAnimationFrame(draw); }
}
size(); toggle();
addEventListener("resize", size);
calm.addEventListener("change", toggle);
document.addEventListener("visibilitychange", toggle);
