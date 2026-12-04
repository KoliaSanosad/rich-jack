// Крупный выигрыш «Глубин Тритона»: волна. Снизу поднимается вода, вверх рвутся пузыри,
// за суммой светится трезубец, вокруг закручивается водоворот из монет и жемчуга;
// в конце водоворот разлетается. На «мега куше» — ещё один нагон воды.
// Вода рисуется на canvas: поверхность — сумма нескольких бегущих волн разной длины,
// толща полупрозрачная и темнеет с глубиной, на гребнях пена, под поверхностью блики
// и колышущиеся световые узоры, при подъёме — брызги.
import { registerBigWinFx } from '../../core/bigwin-fx.js';
import tridentSvg from './assets/trident.svg?raw';

registerBigWinFx('triton', ({ layer, g, W, H, tier, power, coin, rand, hold }) => {
  layer.insertAdjacentHTML('beforeend', `
    <div class="bwfx-caustic"></div>
    <div class="bwfx-trident">
      <span class="bwfx-tg bwfx-tg-lo"><span class="bwfx-tg-in">${tridentSvg}</span></span>
      <span class="bwfx-tg bwfx-tg-hi"><span class="bwfx-tg-in">${tridentSvg}</span></span>
      <span class="bwfx-tg">${tridentSvg}</span>
    </div>
`);

  const cx = W / 2;
  const cy = H * 0.47;

  // ---------- вода ----------
  // гармоники поверхности: [длина волны в px, амплитуда, скорость в px/с, фаза]
  const harmonics = (scale) => [
    [W * 0.9, 9 * scale, 38, rand(0, 6.3)],
    [W * 0.47, 6 * scale, -52, rand(0, 6.3)],
    [W * 0.23, 3.2 * scale, 70, rand(0, 6.3)],
    [W * 0.11, 1.4 * scale, -95, rand(0, 6.3)],
  ];
  const front = { h: harmonics(1), level: 0.7, alpha: 0.86 };
  const back = { h: harmonics(0.8), level: 0.66, alpha: 0.5 };
  const easeOutBack = (x) => { const c = 1.4; const k = x - 1; return 1 + (c + 1) * k * k * k + c * k * k; };
  // уровень воды: подъём с перехлёстом, затем лёгкое дыхание; на «мега куше» ещё нагон
  const levelAt = (layer, t, delay) => {
    const rise = Math.max(0, Math.min(1, (t - delay) / 0.9));
    let y = H + 30 - (H + 30 - H * layer.level) * easeOutBack(rise);
    y += Math.sin(t * 1.6 + delay * 5) * 4;
    if (tier === 'epic') {
      const k = t - 1.3;
      if (k > 0) y -= Math.sin(Math.min(Math.PI, k * 2.2)) * H * 0.07;
    }
    return y;
  };
  // волнение сильнее в первые секунды и затихает
  const swellAt = (t) => 1 + 1.6 * Math.exp(-t * 1.4);
  const surface = (layer, x, t, base, swell) => {
    let y = base;
    for (const [len, amp, sp, ph] of layer.h) y += Math.sin(((x + sp * t) / len) * Math.PI * 2 + ph) * amp * swell;
    return y;
  };
  const STEP = 6;
  const spray = [];
  const glints = Array.from({ length: 18 }, () => ({ x: rand(0, W), d: rand(10, 60), len: rand(14, 40), ph: rand(0, 6.3) }));

  const drawWater = (layer, t, delay, isFront) => {
    const base = levelAt(layer, t, delay);
    if (base > H + 20) return null;
    const swell = swellAt(t);
    const pts = [];
    for (let x = -STEP; x <= W + STEP; x += STEP) pts.push([x, surface(layer, x, t, base, swell)]);
    // толща: светлее у поверхности, глубже — темнее
    const top = base - 20;
    const grad = g.createLinearGradient(0, top, 0, H);
    grad.addColorStop(0, isFront ? 'rgba(70,214,220,0.78)' : 'rgba(30,140,160,0.6)');
    grad.addColorStop(0.18, isFront ? 'rgba(18,128,148,0.86)' : 'rgba(10,80,100,0.6)');
    grad.addColorStop(1, isFront ? 'rgba(3,32,48,0.94)' : 'rgba(2,24,36,0.6)');
    g.globalAlpha = layer.alpha / (isFront ? 0.86 : 0.5) * (isFront ? 1 : 0.85);
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(pts[0][0], H + 2);
    for (const [x, y] of pts) g.lineTo(x, y);
    g.lineTo(W + STEP, H + 2);
    g.closePath();
    g.fill();
    g.globalAlpha = 1;
    if (!isFront) return pts;

    // световые узоры в толще: колышущиеся светлые линии, тонут и бледнеют с глубиной
    g.save();
    g.beginPath();
    g.moveTo(pts[0][0], H + 2);
    for (const [x, y] of pts) g.lineTo(x, y);
    g.lineTo(W + STEP, H + 2);
    g.closePath();
    g.clip();
    for (let i = 0; i < 4; i++) {
      const depth = 26 + i * 30;
      g.strokeStyle = `rgba(160,250,255,${0.16 - i * 0.03})`;
      g.lineWidth = 1.4 - i * 0.2;
      g.beginPath();
      for (let x = 0; x <= W; x += 10) {
        const y = base + depth + Math.sin(x / (38 + i * 9) + t * (1.6 - i * 0.2) + i) * (5 + i * 2) + Math.sin(x / 17 - t * 2.3) * 2;
        if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
    // блики под поверхностью: короткие светлые штрихи, мерцают
    for (const gl of glints) {
      const a = 0.5 + 0.5 * Math.sin(t * 3 + gl.ph);
      const y = surface(layer, gl.x, t, base, swell) + gl.d;
      g.strokeStyle = `rgba(220,255,255,${0.25 * a})`;
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(gl.x - gl.len / 2, y);
      g.lineTo(gl.x + gl.len / 2, y + 1);
      g.stroke();
    }
    g.restore();

    // кромка: светлая линия поверхности и пена на гребнях (где поверхность выше соседей)
    g.strokeStyle = 'rgba(210,255,255,0.75)';
    g.lineWidth = 1.6;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
    g.fillStyle = 'rgba(240,255,255,0.55)';
    for (let i = 2; i < pts.length - 2; i++) {
      const [x, y] = pts[i];
      const crest = (pts[i - 2][1] + pts[i + 2][1]) / 2 - y; // насколько точка выше соседей
      if (crest > 1.2) {
        const n = Math.min(4, Math.round(crest));
        for (let j = 0; j < n; j++) {
          const fx = x + Math.sin(i * 12.9 + j * 4.1 + t * 2) * 5;
          const fy = y + 1 + Math.abs(Math.sin(i * 7.3 + j * 2.7)) * 4;
          g.beginPath();
          g.arc(fx, fy, 1 + Math.abs(Math.sin(i + j + t)) * 1.4, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
    return pts;
  };

  const updateSpray = (dt, t, pts) => {
    // брызги летят с гребней, пока вода поднимается, и на нагоне «мега куша»
    const surging = t < 1.1 || (tier === 'epic' && t > 1.3 && t < 2);
    if (surging && pts) {
      for (let i = 0; i < Math.round(3 * power); i++) {
        const [x, y] = pts[Math.floor(Math.random() * pts.length)];
        spray.push({ x, y, vx: rand(-60, 60), vy: -rand(120, 300), life: rand(0.5, 0.9), age: 0, r: rand(1, 2.6) });
      }
    }
    for (let i = spray.length - 1; i >= 0; i--) {
      const d = spray[i];
      d.age += dt;
      if (d.age > d.life) { spray.splice(i, 1); continue; }
      d.vy += 700 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      g.fillStyle = `rgba(225,255,255,${0.8 * (1 - d.age / d.life)})`;
      g.beginPath();
      g.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      g.fill();
    }
  };

  // пузыри: поднимаются с покачиванием, крупные медленнее
  const bubbles = Array.from({ length: Math.round(70 * power) }, () => ({
    x: rand(0, W), y: H + rand(0, H * 0.6), r: rand(2, 9), sp: rand(120, 300), ph: rand(0, 6.3), sw: rand(6, 22),
  }));

  // водоворот: монеты и жемчужины по спирали вокруг суммы, в наклонной плоскости
  const orbitCount = Math.round(14 * power);
  const orbit = Array.from({ length: orbitCount }, (_, i) => ({
    a: (i / orbitCount) * Math.PI * 2,
    pearl: i % 3 === 2,
    rad: rand(0.85, 1.15),
    size: rand(16, 26),
    lift: rand(-14, 14),
  }));
  const R = Math.min(W * 0.42, 190);
  const burstAt = hold / 1000 - 0.75;

  const drawPearl = (x, y, r) => {
    const p = g.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
    p.addColorStop(0, '#ffffff');
    p.addColorStop(0.55, '#e3f2ff');
    p.addColorStop(1, '#8fb6d6');
    g.fillStyle = p;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  };

  return {
    frame(dt, t) {
      drawWater(back, t, 0.12, false);
      const frontPts = drawWater(front, t, 0.04, true);
      updateSpray(dt, t, frontPts);
      for (const b of bubbles) {
        b.y -= b.sp * dt * (t < 0.8 ? 1.8 : 1);
        if (b.y < -20) { b.y = H + rand(0, 40); b.x = rand(0, W); }
        const x = b.x + Math.sin(t * 2.2 + b.ph) * b.sw;
        g.strokeStyle = 'rgba(200,250,255,.55)';
        g.lineWidth = 1.2;
        g.beginPath();
        g.arc(x, b.y, b.r, 0, Math.PI * 2);
        g.stroke();
        g.fillStyle = 'rgba(220,255,255,.5)';
        g.beginPath();
        g.arc(x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.28, 0, Math.PI * 2);
        g.fill();
      }

      // водоворот затягивается (радиус растёт), крутится, в конце разлетается
      const grow = Math.min(1, t / 0.6);
      const burst = Math.max(0, t - burstAt);
      const spin = t * (2.2 + power * 0.4);
      const items = orbit.map((o) => {
        const a = o.a + spin;
        const r = R * o.rad * grow * (1 + burst * 3.2);
        return { o, x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r * 0.36 + o.lift, depth: Math.sin(a) };
      }).sort((p, q) => p.depth - q.depth);
      const fade = Math.max(0, 1 - burst * 1.6);
      g.globalAlpha = fade;
      for (const it of items) {
        const scale = 0.7 + 0.3 * (it.depth + 1) / 2;
        const s = it.o.size * scale;
        if (it.o.pearl) drawPearl(it.x, it.y, s * 0.42);
        else if (coin.complete) g.drawImage(coin, it.x - s / 2, it.y - s / 2, s, s);
      }
      g.globalAlpha = 1;
    },
  };
});
