// Крупный выигрыш «Дикого Запада»: плакат «Разыскивается».
// С тряской падает потёртый плакат, сумма — как награда за поимку, за ним крутится
// звезда шерифа. По экрану ложатся пулевые отверстия (3 / 5 / 8 по уровню), снизу
// поднимается пыль и бьёт фонтан монет.
import { registerBigWinFx } from '../../core/bigwin-fx.js';

const HOLES = { big: 3, mega: 5, epic: 8 };

registerBigWinFx('western', ({ layer, g, W, H, tier, power, coin, rand }) => {
  layer.insertAdjacentHTML('beforeend', `
    <div class="bwfx-sheriff"><svg viewBox="-50 -50 100 100">
      <defs><radialGradient id="bwfx-star-g" cx="35%" cy="30%" r="80%">
        <stop offset="0" stop-color="#fff2b0"/><stop offset=".55" stop-color="#f0b43a"/><stop offset="1" stop-color="#8a5310"/>
      </radialGradient></defs>
      <path fill="url(#bwfx-star-g)" stroke="#5a3108" stroke-width="2.5"
        d="M0-44 10-15 41-14 16 5 25 36 0 18-25 36-16 5-41-14-10-15Z"/>
      <g fill="url(#bwfx-star-g)" stroke="#5a3108" stroke-width="2">
        <circle cx="0" cy="-44" r="5"/><circle cx="41" cy="-14" r="5"/><circle cx="25" cy="36" r="5"/>
        <circle cx="-25" cy="36" r="5"/><circle cx="-41" cy="-14" r="5"/>
      </g>
      <circle r="15" fill="none" stroke="#5a3108" stroke-width="2" opacity=".6"/>
    </svg></div>
    <div class="bwfx-poster"><i></i><i></i><i></i><i></i></div>`);

  // пулевые отверстия: появляются по одному с выстрелом-вспышкой
  const holes = [];
  const n = HOLES[tier] || 3;
  for (let i = 0; i < n; i++) {
    // не на сумме: держимся краёв и верха/низа
    let x;
    let y;
    do { x = rand(0.08, 0.92) * W; y = rand(0.1, 0.9) * H; } while (Math.abs(x - W / 2) < W * 0.32 && Math.abs(y - H * 0.47) < H * 0.16);
    holes.push({ x, y, at: 0.45 + i * 0.2, r: rand(5, 8), cracks: Array.from({ length: 6 }, () => [rand(0, Math.PI * 2), rand(10, 24)]) });
  }

  // пыль снизу
  const dust = Array.from({ length: Math.round(40 * power) }, () => ({
    x: rand(0, W), y: H + rand(0, 30), vx: rand(-40, 40), vy: rand(-90, -30), r: rand(18, 48), life: rand(1.4, 2.4), delay: rand(0, 0.5),
  }));

  // фонтан монет: вылетают снизу по дуге и падают обратно
  const coins = Array.from({ length: Math.round(16 * power) }, (_, i) => ({
    delay: 0.3 + i * 0.06 + rand(0, 0.1),
    x: W / 2 + rand(-W * 0.18, W * 0.18),
    vx: rand(-W * 0.55, W * 0.55),
    vy: -rand(H * 0.9, H * 1.35),
    size: rand(20, 30),
    flip: rand(6, 12),
  }));
  const GRAV = H * 1.6;

  return {
    frame(dt, t) {
      for (const d of dust) {
        const k = t - d.delay;
        if (k < 0 || k > d.life) continue;
        const a = (1 - k / d.life) * 0.35;
        const x = d.x + d.vx * k;
        const y = d.y + d.vy * k;
        const r = d.r * (1 + k * 0.8);
        const grad = g.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, `rgba(196,146,88,${a})`);
        grad.addColorStop(1, 'rgba(196,146,88,0)');
        g.fillStyle = grad;
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
      }

      for (const c of coins) {
        const k = t - c.delay;
        if (k < 0) continue;
        const x = c.x + c.vx * k;
        const y = H + 20 + c.vy * k + (GRAV * k * k) / 2;
        if (y > H + 60 && k > 0.3) continue;
        if (!coin.complete) continue;
        // монета вертится: ширина меняется как при вращении на ребре
        const sx = Math.max(0.12, Math.abs(Math.cos(c.flip * k)));
        g.save();
        g.translate(x, y);
        g.scale(sx, 1);
        g.drawImage(coin, -c.size / 2, -c.size / 2, c.size, c.size);
        g.restore();
      }

      for (const h of holes) {
        const k = t - h.at;
        if (k < 0) continue;
        // вспышка выстрела
        if (k < 0.12) {
          const fl = g.createRadialGradient(h.x, h.y, 0, h.x, h.y, 46);
          fl.addColorStop(0, `rgba(255,240,190,${0.9 * (1 - k / 0.12)})`);
          fl.addColorStop(1, 'rgba(255,170,60,0)');
          g.fillStyle = fl;
          g.beginPath();
          g.arc(h.x, h.y, 46, 0, Math.PI * 2);
          g.fill();
        }
        g.strokeStyle = 'rgba(255,236,200,.55)';
        g.lineWidth = 1.2;
        g.beginPath();
        for (const [a, len] of h.cracks) {
          g.moveTo(h.x + Math.cos(a) * h.r, h.y + Math.sin(a) * h.r);
          g.lineTo(h.x + Math.cos(a) * len, h.y + Math.sin(a) * len);
        }
        g.stroke();
        g.fillStyle = '#120a04';
        g.beginPath();
        g.arc(h.x, h.y, h.r, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#d9b27a';
        g.lineWidth = 1.5;
        g.stroke();
      }
    },
  };
});
