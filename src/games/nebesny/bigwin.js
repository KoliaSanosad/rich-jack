// Крупный выигрыш «Небесного Куша»: прыжок в гиперпространство.
// Звёзды разлетаются из центра скоростными штрихами, за суммой вращается галактика
// с кольцом планеты, монеты пролетают кометами. На «мега куше» — вспышка сверхновой.
import { registerBigWinFx } from '../../core/bigwin-fx.js';

const STAR_COLORS = ['#ffffff', '#bfe9ff', '#ffc4f4', '#d9c6ff'];

registerBigWinFx('space', ({ layer, g, W, H, tier, power, coin, rand }) => {
  layer.insertAdjacentHTML('beforeend', `
    <div class="bwfx-galaxy"></div>
    <div class="bwfx-ring"></div>
    ${tier === 'epic' ? '<div class="bwfx-nova"></div>' : ''}`);

  const cx = W / 2;
  const cy = H * 0.46;
  const reach = Math.hypot(W, H) * 0.6;
  const stars = [];
  const spawnStar = (burst) => ({
    a: Math.random() * Math.PI * 2,
    d: burst ? rand(0, reach * 0.3) : rand(4, 30),
    v: rand(60, 160),
    w: rand(0.6, 1.8),
    c: STAR_COLORS[Math.floor(Math.random() * STAR_COLORS.length)],
  });
  const count = Math.round(110 * power);
  for (let i = 0; i < count; i++) stars.push(spawnStar(true));

  // монеты-кометы: летят по диагонали сверху вниз, за ними светящийся хвост
  const comets = [];
  const cometCount = Math.round(7 * power);
  for (let i = 0; i < cometCount; i++) {
    const fromLeft = Math.random() < 0.5;
    comets.push({
      delay: i * 0.22 + rand(0, 0.15),
      x: fromLeft ? rand(-0.2, 0.4) * W : rand(0.6, 1.2) * W,
      y: rand(-0.25, -0.05) * H,
      vx: (fromLeft ? 1 : -1) * rand(140, 230),
      vy: rand(260, 380),
      size: rand(18, 30),
      spin: rand(-5, 5),
    });
  }

  return {
    frame(dt, t) {
      // разгон в начале: первые полсекунды звёзды летят вчетверо быстрее
      const warp = 1 + 3 * Math.max(0, 1 - t / 0.7);
      g.lineCap = 'round';
      for (const s of stars) {
        s.v += 260 * dt * warp;
        s.d += s.v * dt * warp;
        if (s.d > reach) Object.assign(s, spawnStar(false));
        const len = Math.min(140, s.v * 0.09 * warp + 2);
        const x1 = cx + Math.cos(s.a) * s.d;
        const y1 = cy + Math.sin(s.a) * s.d;
        const x0 = cx + Math.cos(s.a) * Math.max(0, s.d - len);
        const y0 = cy + Math.sin(s.a) * Math.max(0, s.d - len);
        g.globalAlpha = Math.min(1, s.d / 60);
        g.strokeStyle = s.c;
        g.lineWidth = s.w * (0.6 + s.d / reach);
        g.beginPath();
        g.moveTo(x0, y0);
        g.lineTo(x1, y1);
        g.stroke();
      }
      g.globalAlpha = 1;

      for (const c of comets) {
        const k = t - c.delay;
        if (k < 0) continue;
        const x = c.x + c.vx * k;
        const y = c.y + c.vy * k;
        if (y > H + 60) continue;
        const tail = g.createLinearGradient(x, y, x - c.vx * 0.32, y - c.vy * 0.32);
        tail.addColorStop(0, '#ffe58acc');
        tail.addColorStop(0.4, '#ff8ae655');
        tail.addColorStop(1, '#ff8ae600');
        g.strokeStyle = tail;
        g.lineWidth = c.size * 0.55;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x - c.vx * 0.32, y - c.vy * 0.32);
        g.stroke();
        if (coin.complete) {
          g.save();
          g.translate(x, y);
          g.rotate(c.spin * k);
          g.drawImage(coin, -c.size / 2, -c.size / 2, c.size, c.size);
          g.restore();
        }
      }
    },
  };
});
