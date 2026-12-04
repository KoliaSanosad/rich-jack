// Тематические эффекты крупного выигрыша. Ядро даёт слой и canvas поверх затемнения,
// а каждая игра регистрирует свою сцену по теме слота (data-slot на <html>).
// Общие части — надпись, счётчик суммы, перелёт монет в баланс — остаются в ui.js.
import { COIN_SVG } from './ui.js';

const registry = new Map();
let active = null;
let coinImage = null;

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Сила эффекта по уровню выигрыша: число частиц, длительность всплесков и т. п. */
export const FX_POWER = { big: 1, mega: 1.6, epic: 2.4 };

/**
 * Регистрирует сцену для темы слота.
 * factory(ctx) получает { layer, canvas, g, W, H, tier, power, hold, coin, rand } и
 * возвращает { frame(dt, t) } — frame вызывается каждый кадр, t — секунды от начала.
 */
export function registerBigWinFx(theme, factory) {
  registry.set(theme, factory);
}

export function hasBigWinFx() {
  return registry.has(document.documentElement.dataset.slot);
}

// Монета для сцен — готовый растр, а не SVG: SVG-картинку браузер растрирует заново
// под каждый новый размер, а монеты в сценах всё время меняют размер и вращаются.
// Растр рисуется один раз и дальше только копируется. У объекта есть complete, как у Image.
const COIN_SPRITE = 128;
function getCoin() {
  if (coinImage || typeof document === 'undefined') return coinImage;
  const sprite = document.createElement('canvas');
  sprite.width = COIN_SPRITE;
  sprite.height = COIN_SPRITE;
  sprite.complete = false;
  coinImage = sprite;
  if (typeof Image === 'undefined') return coinImage;
  const img = new Image();
  img.onload = () => {
    const c = sprite.getContext('2d');
    if (!c) return;
    c.drawImage(img, 0, 0, COIN_SPRITE, COIN_SPRITE);
    sprite.complete = true;
  };
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(COIN_SVG.replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="${COIN_SPRITE}" height="${COIN_SPRITE}" `))}`;
  return coinImage;
}
// растр готовится заранее, к первому крупному выигрышу он уже есть
if (typeof window !== 'undefined') setTimeout(getCoin, 0);

export function stopBigWinFx() {
  if (!active) return;
  cancelAnimationFrame(active.raf);
  active.layer.remove();
  active.box.removeAttribute('data-fx');
  active = null;
}

/** Запускает сцену темы текущего слота внутри окна крупного выигрыша. */
export function startBigWinFx(box, tier, hold) {
  stopBigWinFx();
  const theme = document.documentElement.dataset.slot;
  const factory = registry.get(theme);
  if (!factory || !box) return false;
  box.dataset.fx = theme;
  if (reduced()) return true;

  const layer = document.createElement('div');
  layer.className = 'bw-fx';
  layer.setAttribute('aria-hidden', 'true');
  const canvas = document.createElement('canvas');
  canvas.className = 'bw-fx-canvas';
  layer.append(canvas);
  box.prepend(layer);

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = box.clientWidth || window.innerWidth;
  const H = box.clientHeight || window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.imageSmoothingQuality = 'high';

  const scene = factory({
    layer, canvas, g, W, H, tier, hold,
    power: FX_POWER[tier] || 1,
    coin: getCoin(),
    rand: (a, b) => a + Math.random() * (b - a),
  }) || {};

  const state = { box, layer, raf: 0 };
  active = state;
  let start = 0;
  let last = 0;
  const loop = (now) => {
    if (active !== state) return;
    if (!start) { start = now; last = now; }
    const t = (now - start) / 1000;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    g.clearRect(0, 0, W, H);
    scene.frame?.(dt, t);
    if (t * 1000 < hold + 200) state.raf = requestAnimationFrame(loop);
  };
  state.raf = requestAnimationFrame(loop);
  return true;
}
