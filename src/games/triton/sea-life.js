// Живность фона «Глубин Тритона»: косяки мелких рыб, акула и скат-манта.
// Рисуется на одном canvas внутри #bg. Каждый косяк собирается заново — своё число рыб,
// форма строя, размер, оттенок, глубина и маршрут; акула идёт по случайным точкам
// с ограниченной скоростью поворота и разворачивается «в глубину», а не кувырком.
// Это чисто визуальный слой: Math.random здесь допустим, к экономике он отношения не имеет.

const WATER = [14, 76, 100];          // средний цвет толщи воды — к нему тянутся дальние силуэты
const FISH_TINTS = [
  { body: [10, 40, 54], glint: [168, 214, 226] },   // тёмные с серебром — сардина
  { body: [14, 48, 58], glint: [196, 226, 214] },   // серо-зелёные
  { body: [32, 52, 54], glint: [222, 206, 150] },   // с жёлтым отливом
  { body: [8, 32, 48], glint: [130, 196, 230] },    // синие
];
const SHARK_BODY = [10, 36, 48];
const SHARK_BELLY = [28, 66, 80];
const MANTA_BACK = [8, 26, 36];
const MANTA_BELLY = [96, 138, 146];
const SHAPES = ['blob', 'ribbon', 'ball', 'wedge', 'twin', 'cloud'];

const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (c, w, k) => `rgb(${c.map((v, i) => Math.round(v + (w[i] - v) * k)).join(',')})`;
function angleDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
function gauss() { return (Math.random() + Math.random() + Math.random() - 1.5) / 1.5; }

export function startSeaLife(bg, { reduced = false } = {}) {
  if (!bg || typeof document === 'undefined') return () => {};
  const canvas = document.createElement('canvas');
  canvas.className = 'triton-sea-life';
  canvas.setAttribute('aria-hidden', 'true');
  bg.insertBefore(canvas, bg.querySelector('.lobby-tint'));
  const ctx = canvas.getContext('2d');
  if (!ctx) { canvas.remove(); return () => {}; }

  let W = 0;
  let H = 0;
  let ready = false;
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = bg.clientWidth || window.innerWidth;
    H = bg.clientHeight || window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (ready && reduced) draw();
  }
  resize();
  window.addEventListener('resize', resize);
  // высота фона = высота страницы и меняется вместе с содержимым — следим за самим слоем
  const sizeWatch = typeof ResizeObserver === 'function' ? new ResizeObserver(() => resize()) : null;
  sizeWatch?.observe(bg);

  const schools = [];
  let shark = null;
  let nextSchoolIn = 0;
  let nextSharkIn = rand(4, 9);
  let manta = null;
  let nextMantaIn = rand(9, 18);
  let time = 0;

  // ---------- косяк ----------
  function makeOffsets(shape, count, spread) {
    const out = [];
    const wave = rand(0.012, 0.03);
    const amp = rand(0.25, 0.6) * spread;
    for (let i = 0; i < count; i++) {
      let x;
      let y;
      if (shape === 'blob') { x = gauss() * spread * 1.6; y = gauss() * spread * 0.65; }
      else if (shape === 'ball') {
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * spread;
        x = Math.cos(a) * r; y = Math.sin(a) * r * 0.85;
      } else if (shape === 'ribbon') {
        x = -Math.random() * spread * 4.2 + spread;
        y = Math.sin(x * wave) * amp + gauss() * spread * 0.18;
      } else if (shape === 'wedge') {
        const u = Math.random();
        x = spread * 1.2 - u * spread * 3;
        y = (Math.random() < 0.5 ? -1 : 1) * u * spread * 1.1 + gauss() * spread * 0.15;
      } else if (shape === 'twin') {
        const side = Math.random() < 0.55 ? 0 : 1;
        x = gauss() * spread * 0.9 - side * spread * 2.2;
        y = gauss() * spread * 0.5 + (side ? spread * 0.9 : -spread * 0.3);
      } else {
        // рыхлое облако с плотным ядром
        const r = Math.pow(Math.random(), 1.8) * spread * 2;
        const a = Math.random() * Math.PI * 2;
        x = Math.cos(a) * r * 1.3; y = Math.sin(a) * r * 0.7;
      }
      out.push({ x, y });
    }
    return out;
  }

  function spawnSchool(initial = false) {
    const z = rand(0, 300);
    const sc = 600 / (600 + z);
    const small = W < 500 ? 0.8 : 1;
    const count = Math.round(randInt(24, 80) * small);
    const fishLen = rand(7, 14) * sc;
    const shape = pick(SHAPES);
    const spread = Math.sqrt(count) * fishLen * rand(0.6, 1.1);
    const dir = Math.random() < 0.5 ? 1 : -1;
    const speed = rand(22, 52) * sc;
    const margin = spread * 4.5 + 60;
    const y0 = rand(0.08, 0.62) * H;
    const x0 = initial ? rand(0.25, 0.75) * W : (dir > 0 ? -margin : W + margin);
    const waypoints = [];
    const stops = randInt(1, 3);
    for (let i = 0; i < stops; i++) {
      // точки идут в общем направлении движения, но с разбросом по высоте и иногда с возвратом
      const back = Math.random() < 0.18;
      const fx = dir > 0 ? (back ? rand(0.15, 0.45) : rand(0.35, 0.9)) : (back ? rand(0.55, 0.85) : rand(0.1, 0.65));
      waypoints.push({ x: fx * W, y: rand(0.08, 0.62) * H });
    }
    const exitDir = Math.random() < 0.8 ? dir : -dir;
    waypoints.push({ x: exitDir > 0 ? W + margin + 40 : -margin - 40, y: rand(0.05, 0.65) * H, exit: true });
    const tint = pick(FISH_TINTS);
    const haze = clamp((1 - sc) * 1.3, 0, 0.5);
    const heading = dir > 0 ? rand(-0.2, 0.2) : Math.PI + rand(-0.2, 0.2);
    const offsets = makeOffsets(shape, count, spread);
    const school = {
      z, sc, fishLen, speed, spread, margin,
      turn: rand(0.25, 0.55),
      wobble: rand(0.12, 0.35),
      body: mix(tint.body, WATER, haze),
      // блик лишь чуть светлее тела: заметен вблизи, но не мигает на весь экран
      glint: mix(tint.body.map((v, i) => v + (tint.glint[i] - v) * 0.35), WATER, haze),
      glintRate: rand(0.25, 0.5),
      leader: { x: x0, y: y0, h: heading, s: speed },
      waypoints, wp: 0, wpTime: 0, alarm: 0,
      fish: offsets.map((o) => ({
        ox: o.x, oy: o.y,
        x: x0 + o.x * Math.cos(heading) - o.y * Math.sin(heading),
        y: y0 + o.x * Math.sin(heading) + o.y * Math.cos(heading),
        vx: Math.cos(heading) * speed, vy: Math.sin(heading) * speed * 0.6,
        ph: Math.random() * Math.PI * 2,
        wf: rand(0.4, 1.1),
        len: fishLen * rand(0.82, 1.18),
        beat: rand(9, 14),
      })),
    };
    schools.push(school);
  }

  function sharkThreat(x, y) {
    if (!shark || !shark.screen) return null;
    let best = null;
    let bestD = Infinity;
    for (const p of shark.screen.threat) {
      const d = Math.hypot(x - p.x, y - p.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return { p: best, d: bestD, r: shark.screen.len * 0.55 + 30 };
  }

  function updateSchool(s, dt) {
    const L = s.leader;
    const target = s.waypoints[s.wp];
    let want = Math.atan2((target.y - L.y) / 0.6, target.x - L.x);
    const threat = sharkThreat(L.x, L.y);
    if (threat && threat.d < threat.r * 1.6) {
      // уходим от акулы: курс от неё и ускорение
      want = Math.atan2((L.y - threat.p.y) * 0.5, L.x - threat.p.x);
      s.alarm = Math.min(1, s.alarm + dt * 3);
    } else {
      s.alarm = Math.max(0, s.alarm - dt * 0.5);
    }
    const turn = s.turn * (1 + s.alarm * 2.5);
    L.h += clamp(angleDiff(L.h, want), -turn * dt, turn * dt);
    const pace = s.speed * (1 + 0.18 * Math.sin(time * 0.37 + s.z) + s.alarm * 1.4);
    L.x += Math.cos(L.h) * pace * dt;
    L.y += Math.sin(L.h) * pace * dt * 0.6;
    L.y = clamp(L.y, 0.03 * H, 0.72 * H);
    s.wpTime += dt;
    const reach = Math.max(70, pace / turn * 1.2);
    if (!target.exit && (Math.hypot(target.x - L.x, target.y - L.y) < reach || s.wpTime > 16)) {
      s.wp++;
      s.wpTime = 0;
    }

    const cos = Math.cos(L.h);
    const sin = Math.sin(L.h);
    const lvx = cos * pace;
    const lvy = sin * pace * 0.6;
    const breathe = 1 + 0.1 * Math.sin(time * 0.45 + s.z) + s.alarm * 0.9;
    const maxV = pace * 2.4 + 20;
    const fish = s.fish;
    const sep = s.fishLen * 1.25;
    for (let i = 0; i < fish.length; i++) {
      const f = fish[i];
      const wob = s.wobble * s.fishLen;
      const ox = f.ox * breathe + Math.sin(time * f.wf + f.ph) * wob * 2;
      const oy = f.oy * breathe + Math.cos(time * f.wf * 0.8 + f.ph) * wob;
      const tx = L.x + ox * cos - oy * sin;
      const ty = L.y + ox * sin + oy * cos;
      let ax = (tx - f.x) * 1.1 + (lvx - f.vx) * 0.9;
      let ay = (ty - f.y) * 1.1 + (lvy - f.vy) * 0.9;
      for (let j = 0; j < fish.length; j++) {
        if (j === i) continue;
        const dx = f.x - fish[j].x;
        const dy = f.y - fish[j].y;
        if (Math.abs(dx) > sep || Math.abs(dy) > sep) continue;
        const d2 = dx * dx + dy * dy;
        if (d2 > 0.01 && d2 < sep * sep) {
          const k = (sep * sep - d2) / (sep * sep) * 60;
          ax += dx / Math.sqrt(d2) * k;
          ay += dy / Math.sqrt(d2) * k;
        }
      }
      const th = sharkThreat(f.x, f.y);
      if (th && th.d < th.r) {
        const k = (1 - th.d / th.r) * 900;
        ax += (f.x - th.p.x) / (th.d + 1) * k;
        ay += (f.y - th.p.y) / (th.d + 1) * k;
      }
      f.vx += ax * dt;
      f.vy += ay * dt;
      const v = Math.hypot(f.vx, f.vy);
      if (v > maxV) { f.vx *= maxV / v; f.vy *= maxV / v; }
      f.x += f.vx * dt;
      f.y += f.vy * dt;
    }
  }

  function schoolGone(s) {
    if (!s.waypoints[s.wp].exit) return false;
    const m = s.margin;
    return s.fish.every((f) => f.x < -m * 0.4 || f.x > W + m * 0.4);
  }

  function drawFish(f, s) {
    const v = Math.hypot(f.vx, f.vy) || 1;
    // рыба смотрит туда, куда идёт косяк, с поправкой на собственный ход
    const hx = f.vx + Math.cos(s.leader.h) * s.speed * 0.8;
    const hy = f.vy + Math.sin(s.leader.h) * s.speed * 0.5;
    // крутой наклон рыбка не держит: ограничиваем угол к горизонту
    const lim = 0.8;
    let a = Math.atan2(hy, hx);
    if (hx >= 0) a = clamp(a, -lim, lim);
    else a = a > 0 ? Math.max(a, Math.PI - lim) : Math.min(a, -Math.PI + lim);
    const L = f.len;
    const tail = Math.sin(time * f.beat * (0.6 + v / 120) + f.ph) * 0.35;
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(a);
    if (hx < 0) ctx.scale(1, -1);
    // редкий мягкий блик: зависит только от времени, а не от курса — дрожание курса больше не даёт мерцания
    const flash = Math.sin(time * s.glintRate + f.ph * 7);
    ctx.fillStyle = flash > 0.97 ? s.glint : s.body;
    ctx.beginPath();
    ctx.moveTo(L * 0.5, 0);
    ctx.quadraticCurveTo(L * 0.15, -L * 0.2, -L * 0.28, -L * 0.05);
    ctx.lineTo(-L * 0.52, -L * 0.2 + tail * L * 0.2);
    ctx.lineTo(-L * 0.44, tail * L * 0.12);
    ctx.lineTo(-L * 0.52, L * 0.2 + tail * L * 0.2);
    ctx.lineTo(-L * 0.28, L * 0.05);
    ctx.quadraticCurveTo(L * 0.15, L * 0.17, L * 0.5, 0);
    ctx.fill();
    ctx.restore();
  }

  // ---------- акула ----------
  // Мир трёхмерный: x, y — экранные пиксели на ближней плоскости, z — глубина.
  const FOCAL = 600;
  function project(p) {
    const k = FOCAL / (FOCAL + p.z);
    const cx = W / 2;
    const cy = H * 0.4;
    return { x: cx + (p.x - cx) * k, y: cy + (p.y - cy) * k, k };
  }
  function unproject(sx, sy, z) {
    const k = FOCAL / (FOCAL + z);
    return { x: W / 2 + (sx - W / 2) / k, y: H * 0.4 + (sy - H * 0.4) / k, z };
  }

  function spawnShark() {
    const z = rand(40, 380);
    const len = rand(150, 235) * (W < 500 ? 0.9 : 1.15);
    const fromLeft = Math.random() < 0.5;
    const k = FOCAL / (FOCAL + z);
    const sy = rand(0.14, 0.55) * H;
    const start = unproject(fromLeft ? -len * k - 40 : W + len * k + 40, sy, z);
    const yaw = fromLeft ? rand(-0.25, 0.25) : Math.PI + rand(-0.25, 0.25);
    const waypoints = [];
    const stops = randInt(2, 4);
    for (let i = 0; i < stops; i++) {
      waypoints.push(unproject(rand(0.12, 0.88) * W, rand(0.12, 0.58) * H, clamp(z + rand(-220, 220), 0, 460)));
    }
    // уходит в произвольную сторону: иногда разворачивается и уплывает туда, откуда пришёл
    const exitRight = Math.random() < 0.5;
    const ez = clamp(z + rand(-150, 150), 0, 460);
    const ek = FOCAL / (FOCAL + ez);
    waypoints.push({ ...unproject(exitRight ? W + len * ek + 200 : -len * ek - 200, rand(0.1, 0.6) * H, ez), exit: true });
    const trail = [];
    for (let d = len * 1.3; d >= 0; d -= 3) {
      trail.push({ x: start.x - Math.cos(yaw) * d, y: start.y, z: start.z - Math.sin(yaw) * d });
    }
    shark = {
      p: { ...start }, yaw, pitch: 0, len,
      base: rand(42, 70),
      turn: rand(0.45, 0.75),
      phase: 0, beat: 0.55,
      waypoints, wp: 0, wpTime: 0, trail,
      glidePhase: Math.random() * 10,
    };
  }

  function updateShark(sh, dt) {
    const target = sh.waypoints[sh.wp];
    const dx = target.x - sh.p.x;
    const dy = target.y - sh.p.y;
    const dz = target.z - sh.p.z;
    const wantYaw = Math.atan2(dz, dx);
    const wantPitch = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -0.32, 0.32);
    // радиус поворота не меньше трёх четвертей длины тела — иначе тело складывается пополам
    const turnRate = Math.min(sh.turn, (sh.base * 1.2) / (sh.len * 0.75));
    const yawStep = clamp(angleDiff(sh.yaw, wantYaw), -turnRate * dt, turnRate * dt);
    sh.yaw += yawStep;
    // насколько сейчас акула поворачивает: 0 — прямо, 1 — на пределе
    const turning = dt > 0 ? Math.abs(yawStep) / (turnRate * dt) : 0;
    sh.pitch += clamp(wantPitch - sh.pitch, -0.35 * dt, 0.35 * dt);
    // скорость плавает: рывок хвостом и долгое скольжение
    const glide = 0.5 + 0.5 * Math.sin(time * 0.31 + sh.glidePhase) * Math.sin(time * 0.13 + sh.glidePhase * 2);
    const speed = sh.base * (0.75 + 0.45 * glide);
    // размах хвоста меняется плавно и в узких пределах; в повороте и при развороте
    // в глубину (боковое движение хвоста тогда видно во всю ширину) размах гасится
    const yawSide = Math.abs(Math.sin(sh.yaw));
    const wantBeat = (0.45 + glide * 0.35) * (1 - 0.45 * turning) * (1 - 0.5 * yawSide);
    sh.beat += (wantBeat - sh.beat) * Math.min(1, dt * 0.8);
    sh.phase += dt * (0.9 + speed / 70) * Math.PI;
    const cp = Math.cos(sh.pitch);
    sh.p.x += Math.cos(sh.yaw) * cp * speed * dt;
    sh.p.y += Math.sin(sh.pitch) * speed * dt;
    sh.p.z += Math.sin(sh.yaw) * cp * speed * dt;
    sh.p.z = clamp(sh.p.z, 0, 480);
    const last = sh.trail[sh.trail.length - 1];
    if (Math.hypot(sh.p.x - last.x, sh.p.y - last.y, sh.p.z - last.z) > 2) sh.trail.push({ ...sh.p });
    let total = 0;
    for (let i = sh.trail.length - 1; i > 0 && total < sh.len * 1.4; i--) {
      const a = sh.trail[i];
      const b = sh.trail[i - 1];
      total += Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      if (total >= sh.len * 1.4 && i > 1) { sh.trail.splice(0, i - 1); break; }
    }
    sh.wpTime += dt;
    const reach = Math.max(90, speed / turnRate * 1.3);
    if (!target.exit && (Math.hypot(dx, dy, dz) < reach || sh.wpTime > 14)) {
      sh.wp++;
      sh.wpTime = 0;
    }
  }

  // точки хребта от носа к хвосту, взятые по пройденному пути — тело изгибается вслед траектории
  function sharkSpine(sh, n) {
    const out = [{ ...sh.p }];
    const seg = sh.len / (n - 1);
    let need = seg;
    let acc = 0;
    let i = sh.trail.length - 1;
    let prev = sh.p;
    while (out.length < n && i >= 0) {
      const cur = sh.trail[i];
      const d = Math.hypot(cur.x - prev.x, cur.y - prev.y, cur.z - prev.z);
      if (acc + d >= need && d > 0) {
        const k = (need - acc) / d;
        const pt = { x: prev.x + (cur.x - prev.x) * k, y: prev.y + (cur.y - prev.y) * k, z: prev.z + (cur.z - prev.z) * k };
        out.push(pt);
        acc = 0;
        need = seg;
        prev = pt;
        continue;
      }
      acc += d;
      prev = cur;
      i--;
    }
    while (out.length < n) {
      const a = out[out.length - 1];
      out.push({ x: a.x - Math.cos(sh.yaw) * seg, y: a.y, z: a.z - Math.sin(sh.yaw) * seg });
    }
    // боковые волны тела: в профиль они уходят в глубину и видны по хвосту
    for (let j = 1; j < n; j++) {
      const t = j / (n - 1);
      const a = out[j - 1];
      const b = out[j];
      const fx = a.x - b.x;
      const fz = a.z - b.z;
      const fl = Math.hypot(fx, fz) || 1;
      const off = Math.sin(sh.phase - t * 4.2) * sh.len * 0.05 * t * t * sh.beat;
      b.x += (-fz / fl) * off;
      b.z += (fx / fl) * off;
    }
    return out;
  }

  function radius(t, R) {
    return t < 0.3 ? R * (0.22 + 0.78 * Math.sin(t / 0.3 * Math.PI / 2)) : R * (1 - (t - 0.3) / 0.7 * 0.86);
  }

  function drawShark(sh) {
    const N = 20;
    const spine = sharkSpine(sh, N);
    const L = sh.len;
    const R = L * 0.083;
    const P = spine.map(project);
    const k0 = P[Math.floor(N / 2)].k;
    const haze = clamp((1 - k0) * 1.6, 0, 0.7);
    const body = mix(SHARK_BODY, WATER, haze);
    const belly = mix(SHARK_BELLY, WATER, haze);
    const dark = mix([4, 18, 26], WATER, haze);
    const at = (t) => {
      const f = t * (N - 1);
      const i = Math.min(N - 2, Math.floor(f));
      const u = f - i;
      const a = spine[i];
      const b = spine[i + 1];
      return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u };
    };
    const dirAt = (t) => {
      const a = at(Math.max(0, t - 0.04));
      const b = at(Math.min(1, t + 0.04));
      const l = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) || 1;
      return { x: (a.x - b.x) / l, y: (a.y - b.y) / l, z: (a.z - b.z) / l };
    };
    const add = (p, v, s) => ({ x: p.x + v.x * s, y: p.y + v.y * s, z: p.z + v.z * s });
    const UP = { x: 0, y: -1, z: 0 };
    const poly = (pts, fill) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      pts.map(project).forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
      ctx.closePath();
      ctx.fill();
    };

    // плавники за телом: грудной дальнего борта
    const pf = at(0.27);
    const pd = dirAt(0.27);
    poly([add(pf, UP, -radius(0.24, R) * 0.4), add(add(at(0.33), UP, -radius(0.33, R) * 0.4), pd, 0),
      add(add(at(0.37), UP, -(radius(0.3, R) + L * 0.1)), pd, -L * 0.07)], dark);

    // хвостовой плавник: верхняя лопасть выше нижней, хвост качается вбок
    const end = spine[N - 1];
    const bd = dirAt(0.97);
    const sweep = Math.sin(sh.phase - 4.4) * 0.3 * sh.beat;
    const back = { x: -(bd.x * Math.cos(sweep) - bd.z * Math.sin(sweep)), y: -bd.y, z: -(bd.x * Math.sin(sweep) + bd.z * Math.cos(sweep)) };
    const tb = at(0.93);
    const rt = radius(0.93, R);
    poly([
      add(tb, UP, rt * 1.1),
      add(add(end, back, L * 0.19), UP, L * 0.2),
      add(add(end, back, L * 0.1), UP, L * 0.08),
      add(end, back, L * 0.06),
      add(add(end, back, L * 0.12), UP, -L * 0.11),
      add(tb, UP, -rt * 1.1),
    ], body);

    // второй спинной и анальный плавники
    poly([add(at(0.74), UP, radius(0.74, R) * 0.8), add(at(0.8), UP, radius(0.8, R) * 0.8),
      add(add(at(0.81), UP, radius(0.8, R) + L * 0.045), dirAt(0.8), -L * 0.02)], body);
    poly([add(at(0.76), UP, -radius(0.76, R) * 0.8), add(at(0.82), UP, -radius(0.82, R) * 0.8),
      add(add(at(0.83), UP, -(radius(0.82, R) + L * 0.035)), dirAt(0.82), -L * 0.02)], body);

    // тело: сплошной контур вдоль хребта, нос заострён, к хвосту сужается.
    // Нормали к хребту на экране ведутся непрерывно от носа к хвосту: соседние никогда
    // не смотрят в разные стороны, поэтому контур не перекручивается, когда акула идёт
    // вниз, вверх или разворачивается в глубину (раньше «спина сверху» выбиралась
    // для каждой точки отдельно и на вертикали тело рвалось на куски).
    const norms = [];
    let prevN = null;
    for (let i = 0; i < N; i++) {
      const a = P[Math.max(0, i - 1)];
      const b = P[Math.min(N - 1, i + 1)];
      const tx = a.x - b.x;
      const ty = a.y - b.y;
      const tl = Math.hypot(tx, ty);
      let n = tl > 0.4 ? { x: -ty / tl, y: tx / tl } : (prevN ? { ...prevN } : { x: 0, y: -1 });
      if (prevN && n.x * prevN.x + n.y * prevN.y < 0) { n.x = -n.x; n.y = -n.y; }
      norms.push(n);
      prevN = n;
    }
    // какая сторона — спина: по большинству точек, с запасом, чтобы не мигало на вертикали
    let upness = 0;
    for (const n of norms) upness -= n.y;
    upness /= N;
    if (!sh.side) sh.side = upness >= 0 ? 1 : -1;
    else if (sh.side * upness < -0.3) sh.side = -sh.side;
    const top = [];
    const bot = [];
    for (let i = 0; i < N; i++) {
      const nx = norms[i].x * sh.side;
      const ny = norms[i].y * sh.side;
      const r = radius(i / (N - 1), R) * P[i].k * (i === 0 ? 0.15 : 1);
      top.push({ x: P[i].x + nx * r, y: P[i].y + ny * r });
      bot.push({ x: P[i].x - nx * r * 0.92, y: P[i].y - ny * r * 0.92 });
    }
    const outline = () => {
      ctx.beginPath();
      ctx.moveTo(P[0].x, P[0].y);
      for (let i = 1; i < N; i++) ctx.lineTo(top[i].x, top[i].y);
      for (let i = N - 1; i >= 1; i--) ctx.lineTo(bot[i].x, bot[i].y);
      ctx.closePath();
    };
    ctx.fillStyle = body;
    outline();
    ctx.fill();
    // на крутом изгибе внутренняя сторона контура может схлестнуться — тело дополнительно
    // заливается кругами вдоль хребта, так что разрывов не бывает ни при каком ракурсе
    for (let i = 1; i < N - 1; i++) {
      ctx.beginPath();
      ctx.arc(P[i].x, P[i].y, radius(i / (N - 1), R) * P[i].k * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
    // перемычки между кругами — на случай, когда соседние точки хребта далеко друг от друга
    ctx.strokeStyle = body;
    ctx.lineCap = 'round';
    for (let i = 1; i < N - 2; i++) {
      ctx.lineWidth = radius(i / (N - 1), R) * P[i].k * 1.6;
      ctx.beginPath();
      ctx.moveTo(P[i].x, P[i].y);
      ctx.lineTo(P[i + 1].x, P[i + 1].y);
      ctx.stroke();
    }
    // светлое брюхо: нижняя треть тела от жабр до брюшных плавников, мягко
    ctx.save();
    outline();
    ctx.clip();
    ctx.fillStyle = belly;
    ctx.beginPath();
    const b0 = Math.round(N * 0.1);
    const b1 = Math.round(N * 0.72);
    ctx.moveTo(bot[b0].x, bot[b0].y);
    for (let i = b0; i <= b1; i++) {
      const m = Math.sin((i - b0) / (b1 - b0) * Math.PI) * 0.62;
      ctx.lineTo(bot[i].x + (P[i].x - bot[i].x) * m, bot[i].y + (P[i].y - bot[i].y) * m);
    }
    for (let i = b1; i >= b0; i--) ctx.lineTo(bot[i].x, bot[i].y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // первый спинной плавник — главный признак силуэта
    const d1 = dirAt(0.38);
    poly([add(at(0.3), UP, radius(0.3, R) * 0.85), add(at(0.47), UP, radius(0.47, R) * 0.85),
      add(add(at(0.44), UP, radius(0.4, R) + L * 0.15), d1, -L * 0.06),
      add(add(at(0.36), UP, radius(0.36, R) + L * 0.07), d1, -L * 0.01)], body);

    // грудной плавник ближнего борта
    poly([add(pf, UP, -radius(0.25, R) * 0.45), add(at(0.34), UP, -radius(0.34, R) * 0.45),
      add(add(at(0.4), UP, -(radius(0.32, R) + L * 0.13)), pd, -L * 0.09)], body);

    // жаберные щели и глаз
    ctx.strokeStyle = dark;
    ctx.lineWidth = Math.max(0.5, 0.9 * P[3].k);
    for (let g = 0; g < 4; g++) {
      const t = 0.17 + g * 0.022;
      const r = radius(t, R);
      const a = project(add(at(t), UP, r * 0.45));
      const b = project(add(at(t + 0.008), UP, -r * 0.35));
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    const eye = project(add(at(0.075), UP, radius(0.075, R) * 0.25));
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.arc(eye.x, eye.y, Math.max(0.8, 1.6 * eye.k), 0, Math.PI * 2);
    ctx.fill();

    // область, которую обходят рыбы
    sh.screen = {
      len: Math.hypot(P[0].x - P[N - 1].x, P[0].y - P[N - 1].y) || L * k0,
      threat: [P[0], P[Math.floor(N * 0.3)], P[Math.floor(N * 0.6)]],
    };
  }

  function sharkGone(sh) {
    if (!sh.waypoints[sh.wp].exit) return false;
    const P = sharkSpine(sh, 6).map(project);
    return P.every((q) => q.x < -60 || q.x > W + 60);
  }

  // ---------- скат-манта ----------
  // Плывёт медленно и плавно, широкими взмахами крыльев. Видна чуть снизу: размах крыльев
  // сжат по вертикали, светлое брюхо с тёмной каймой. Маршрут — пологая волна поперёк экрана.
  function spawnManta() {
    const z = rand(90, 380);
    const k = FOCAL / (FOCAL + z);
    const span = rand(170, 250) * (W < 500 ? 0.85 : 1.1);
    const dir = Math.random() < 0.5 ? 1 : -1;
    const sy = rand(0.14, 0.5) * H;
    const start = unproject(dir > 0 ? -span * k - 60 : W + span * k + 60, sy, z);
    manta = {
      p: start, dir, span, z,
      speed: rand(26, 38),
      phase: Math.random() * Math.PI * 2,
      flapRate: rand(1.7, 2.3),
      wave: { a: rand(0.12, 0.3), f: rand(0.12, 0.22), o: Math.random() * 10 },
      dz: rand(-12, 12),
      heading: 0,
    };
  }

  function updateManta(m, dt) {
    // скорость пульсирует вместе со взмахом: толчок крыльями вниз, затем скольжение
    const push = 0.75 + 0.35 * Math.max(0, Math.sin(m.phase));
    const vy = Math.sin(time * m.wave.f * Math.PI * 2 + m.wave.o) * m.wave.a;
    const vx = m.dir;
    const l = Math.hypot(vx, vy);
    m.p.x += (vx / l) * m.speed * push * dt;
    m.p.y += (vy / l) * m.speed * push * dt;
    m.p.z = clamp(m.p.z + m.dz * dt, 40, 440);
    m.phase += dt * m.flapRate;
    // нос плавно доворачивает по ходу движения
    const want = Math.atan2(vy, vx);
    m.heading += angleDiff(m.heading, want) * Math.min(1, dt * 1.5);
  }

  function drawManta(m) {
    const c = project(m.p);
    const k = c.k;
    const Hs = (m.span / 2) * k;                    // полуразмах на экране
    const haze = clamp((1 - k) * 1.6, 0, 0.7);
    const fx = Math.cos(m.heading);
    const fy = Math.sin(m.heading);
    // «вниз» относительно хода: размах крыльев виден сжатым, взмах — вертикальный
    let vx = -fy;
    let vy = fx;
    if (vy < 0) { vx = -vx; vy = -vy; }
    const TILT = 0.82;
    const flap = Math.sin(m.phase);
    const pt = (x, y) => {
      const lift = flap * Hs * 0.26 * Math.pow(Math.abs(y), 1.5); // кончики крыльев ходят сильнее
      return {
        x: c.x + fx * x * Hs + vx * y * Hs * TILT,
        y: c.y + fy * x * Hs + vy * y * Hs * TILT - lift,
      };
    };
    // контур одним обходом: голова → дальнее крыло → хвост → ближнее крыло → голова
    const lead = (u) => ({ x: 0.3 - 0.1 * u - 0.36 * u * u, y: 0.16 + 0.84 * u });       // передняя кромка
    const trail = (u) => ({ x: -0.16 - 0.26 * u + 0.2 * Math.sin(u * Math.PI), y: 1 - 0.86 * u }); // задняя, вогнутая
    const STEPS = 14;
    const ring = [{ x: 0.3, y: 0 }];
    for (let i = 1; i <= STEPS; i++) { const q = lead(i / STEPS); ring.push({ x: q.x, y: q.y }); }
    for (let i = 1; i <= STEPS; i++) { const q = trail(i / STEPS); ring.push({ x: q.x, y: q.y }); }
    ring.push({ x: -0.48, y: 0 });
    for (let i = STEPS; i >= 1; i--) { const q = trail(i / STEPS); ring.push({ x: q.x, y: -q.y }); }
    for (let i = STEPS; i >= 1; i--) { const q = lead(i / STEPS); ring.push({ x: q.x, y: -q.y }); }
    const shape = () => {
      ctx.beginPath();
      ring.forEach((r, i) => { const q = pt(r.x, r.y); i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y); });
      ctx.closePath();
    };
    const back = mix(MANTA_BACK, WATER, haze);
    const belly = mix(MANTA_BELLY, WATER, Math.min(0.85, haze + 0.25));

    // хвост — тонкая плеть, слегка изгибается
    ctx.strokeStyle = back;
    ctx.lineWidth = Math.max(0.6, 1.6 * k);
    ctx.lineCap = 'round';
    ctx.beginPath();
    const t0 = pt(-0.46, 0);
    ctx.moveTo(t0.x, t0.y);
    for (let i = 1; i <= 8; i++) {
      const u = i / 8;
      const q = pt(-0.46 - u * 0.62, Math.sin(m.phase - u * 2.5) * 0.06 * u);
      ctx.lineTo(q.x, q.y);
    }
    ctx.stroke();

    // крылья и тело
    ctx.fillStyle = back;
    shape();
    ctx.fill();
    // светлое брюхо внутри тёмной каймы
    ctx.save();
    shape();
    ctx.clip();
    ctx.fillStyle = belly;
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const q = pt(0.0 + Math.cos(a) * 0.17, Math.sin(a) * 0.5);
      i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // головные лопасти — два загнутых «рожка» впереди
    ctx.fillStyle = back;
    for (const side of [1, -1]) {
      const a = pt(0.28, side * 0.1);
      const b = pt(0.44, side * 0.07);
      const d = pt(0.36, side * 0.17);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(b.x, b.y, d.x, d.y);
      ctx.closePath();
      ctx.fill();
    }
    // жаберные щели на брюхе
    ctx.strokeStyle = mix(MANTA_BACK, WATER, haze + 0.15);
    ctx.lineWidth = Math.max(0.4, 0.7 * k);
    for (const side of [1, -1]) {
      for (let g = 0; g < 4; g++) {
        const a = pt(0.12 - g * 0.035, side * 0.1);
        const b = pt(0.12 - g * 0.035, side * 0.2);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
    m.screen = { x: c.x, y: c.y, r: Hs * 0.6 };
  }

  function mantaGone(m) {
    const c = project(m.p);
    const r = (m.span / 2) * c.k * 2.2;
    return m.dir > 0 ? c.x - r > W : c.x + r < 0;
  }

  // ---------- цикл ----------
  function draw() {
    ctx.clearRect(0, 0, W, H);
    const items = schools.map((s) => ({ z: s.z, s }));
    if (shark) items.push({ z: shark.p.z, shark });
    if (manta) items.push({ z: manta.p.z, manta });
    items.sort((a, b) => b.z - a.z);
    for (const it of items) {
      if (it.shark) drawShark(it.shark);
      else if (it.manta) drawManta(it.manta);
      else for (const f of it.s.fish) drawFish(f, it.s);
    }
  }

  let raf = 0;
  let last = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    last = now;
    time += dt;

    nextSchoolIn -= dt;
    const maxSchools = W > 700 ? 3 : 2;
    if (nextSchoolIn <= 0 && schools.length < maxSchools) {
      spawnSchool();
      nextSchoolIn = rand(5, 14);
    }
    for (let i = schools.length - 1; i >= 0; i--) {
      updateSchool(schools[i], dt);
      if (schoolGone(schools[i])) schools.splice(i, 1);
    }
    if (shark) {
      updateShark(shark, dt);
      if (sharkGone(shark)) { shark = null; nextSharkIn = rand(10, 24); }
    } else if ((nextSharkIn -= dt) <= 0) {
      spawnShark();
    }
    if (manta) {
      updateManta(manta, dt);
      if (mantaGone(manta)) { manta = null; nextMantaIn = rand(22, 45); }
    } else if ((nextMantaIn -= dt) <= 0) {
      spawnManta();
    }
    draw();
  }

  ready = true;
  if (reduced) {
    // без анимации: один косяк замирает в толще воды
    spawnSchool(true);
    time = 0;
    draw();
  } else {
    spawnSchool(true);
    nextSchoolIn = rand(4, 9);
    raf = requestAnimationFrame(frame);
  }

  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', resize);
    sizeWatch?.disconnect();
    canvas.remove();
  };
}
