// Общие элементы интерфейса ядра: модальные окна, тосты, крупный выигрыш, монетки.
import { $, el, fmt } from './util.js';
import { sfx } from './sound.js';
import { t } from '../i18n/index.js';
import { startBigWinFx, stopBigWinFx, hasBigWinFx } from './bigwin-fx.js';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export const COIN_SVG = `<svg viewBox="0 0 100 100" class="coin" aria-hidden="true"><defs><radialGradient id="gcoin" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#fff6a8"/><stop offset=".6" stop-color="#ffc21f"/><stop offset="1" stop-color="#c77400"/></radialGradient></defs><circle cx="50" cy="50" r="46" fill="url(#gcoin)" stroke="#8a4b00" stroke-width="5"/><circle cx="50" cy="50" r="35" fill="none" stroke="#fff2a6" stroke-width="3" opacity=".7"/><path d="M50 22 57 41 77 42 61 54 67 74 50 62 33 74 39 54 23 42 43 41Z" fill="#a85f00"/></svg>`;
export const coinInline = `<span class="coin-inline">${COIN_SVG}</span>`;

// ---------- модальное окно ----------
export function initModal() {
  $('modal').addEventListener('click', (e) => {
    if (e.target.closest('[data-close]') || (e.target === $('modal') && $('modal').dataset.closable)) closeModal();
  });
}
// Окно, которое можно закрыть, сообщает ядру об открытии: ядро ставит запись в истории
// браузера, чтобы кнопка «Назад» закрывала окно, а не уводила с сайта (см. main.js).
let modalOpenHook = null;
export function onModalOpen(fn) { modalOpenHook = fn; }

export function openModal(html, { closable = true, kind = '' } = {}) {
  $('modalBody').innerHTML = html + (closable ? `<button class="btn alt" data-close data-testid="modal-close">${t('close')}</button>` : '');
  $('modal').hidden = false;
  $('modal').dataset.closable = closable ? '1' : '';
  $('modal').dataset.kind = kind;
  if (closable) modalOpenHook?.();
  return $('modalBody');
}
export function closeModal() {
  $('modal').hidden = true;
}
/** Открыто окно, которое можно закрыть (не экран 18+). */
export function isClosableModalOpen() {
  return !$('modal').hidden && !!$('modal').dataset.closable;
}
export function isModalOpen() {
  return !$('modal').hidden;
}

// ---------- тосты ----------
export function toast(html) {
  const node = el('div', 'toast', html);
  $('toasts').appendChild(node);
  setTimeout(() => node.remove(), 2600);
}

// ---------- крупный выигрыш ----------
const TIER_INFO = {
  big: { key: 'bigwin_big', coins: 14, hold: 2200, count: 1100 },
  mega: { key: 'bigwin_mega', coins: 26, hold: 2800, count: 1700 },
  epic: { key: 'bigwin_epic', coins: 44, hold: 3400, count: 2300 },
};

function animateBalanceCredit(coinCount) {
  const balance = $('balance');
  const balanceBox = $('balance')?.closest('.balance');
  const source = $('bigWinSum');
  if (!balance || !balanceBox || !source) return;

  balanceBox.classList.remove('crediting');
  void balanceBox.offsetWidth;
  balanceBox.classList.add('crediting');
  clearTimeout(animateBalanceCredit._timer);
  animateBalanceCredit._timer = setTimeout(() => balanceBox.classList.remove('crediting'), 1100);

  document.querySelectorAll('.credit-flight').forEach((coin) => coin.remove());
  if (reduced()) return;

  const from = source.getBoundingClientRect();
  const to = balance.getBoundingClientRect();
  if (!from.width || !to.width) return;
  const targetX = to.left + to.width / 2;
  const targetY = to.top + to.height / 2;

  for (let i = 0; i < coinCount; i++) {
    const startX = from.left + from.width * ((i + 0.5) / coinCount);
    const startY = from.top + from.height / 2 + ((i % 3) - 1) * 6;
    const coin = el('i', 'credit-flight', COIN_SVG);
    coin.setAttribute('aria-hidden', 'true');
    coin.style.left = `${startX - 12}px`;
    coin.style.top = `${startY - 12}px`;
    coin.style.setProperty('--credit-x', `${targetX - startX}px`);
    coin.style.setProperty('--credit-y', `${targetY - startY}px`);
    coin.style.animationDelay = `${i * 45}ms`;
    coin.addEventListener('animationend', () => coin.remove(), { once: true });
    $('bigWin').appendChild(coin);
  }
}

function animateSkyCoins() {
  const layer = $('bigWinCoins');
  layer.innerHTML = '';
  if (reduced()) return;

  const starts = [4, 13, 22, 31, 38, 62, 69, 78, 87, 92];
  starts.forEach((x, i) => {
    const coin = el('i', null, COIN_SVG);
    coin.setAttribute('aria-hidden', 'true');
    coin.style.left = `${x}%`;
    coin.style.top = `${-40 - Math.random() * 110}px`;
    coin.style.animationDuration = `${1.45 + Math.random() * 0.35}s`;
    coin.style.animationDelay = `${i * 25}ms`;
    coin.style.setProperty('--fall-drift', `${Math.round(Math.random() * 32 - 16)}px`);
    coin.addEventListener('animationend', () => coin.remove(), { once: true });
    layer.appendChild(coin);
  });
}

let bigWinUntil = 0;
const bigWinWaiters = [];
function releaseBigWinWaiters() {
  if (performance.now() < bigWinUntil) return;
  bigWinWaiters.splice(0).forEach((resolve) => resolve());
}
/** Обещание: показ крупного выигрыша (если идёт) закончился. */
export function bigWinDone() {
  if (performance.now() >= bigWinUntil) return Promise.resolve();
  return new Promise((resolve) => bigWinWaiters.push(resolve));
}

export function bigWin(amount, tier = 'big', shakeEl = null, { title = null, summary = false } = {}) {
  const info = TIER_INFO[tier] || TIER_INFO.big;
  const r = reduced();
  const box = $('bigWin');
  box.className = `big-win ${tier}${summary ? ' summary' : ''}`;
  $('bigWinTitle').textContent = title || t(info.key);
  if (shakeEl) { shakeEl.classList.add('shake'); setTimeout(() => shakeEl.classList.remove('shake'), 700); }
  const sumEl = $('bigWinSum');
  const dur = r ? 0 : info.count;
  const t0 = performance.now();
  let lastTick = 0;
  sumEl.classList.add('counting');
  const tick = (now) => {
    const k = dur ? Math.min(1, (now - t0) / dur) : 1;
    const eased = 1 - Math.pow(1 - k, 2.5);
    sumEl.textContent = `+${fmt(amount * eased)}`;
    if (!r && k < 1 && now - lastTick > 70) { sfx.coin(); lastTick = now; }
    if (k < 1) requestAnimationFrame(tick);
    else {
      sumEl.textContent = `+${fmt(amount)}`;
      sumEl.classList.remove('counting');
      sumEl.classList.add('pop-done');
      setTimeout(() => sumEl.classList.remove('pop-done'), 400);
      sfx.coin();
    }
  };
  requestAnimationFrame(tick);
  // у слота со своей сценой монеты рисует сцена; иначе — общий дождь монет
  if (hasBigWinFx()) $('bigWinCoins').innerHTML = '';
  else animateSkyCoins();
  box.hidden = false;
  startBigWinFx(box, tier, info.hold);
  animateBalanceCredit(Math.min(14, Math.max(8, Math.ceil(info.coins / 2))));
  clearTimeout(bigWin._t);
  const hold = r ? 900 : info.hold;
  bigWinUntil = performance.now() + hold;
  bigWin._t = setTimeout(() => { box.hidden = true; stopBigWinFx(); bigWinUntil = 0; releaseBigWinWaiters(); }, hold);
}

/**
 * Итог бонусной игры: после последнего бесплатного вращения — общий подсчёт выигрыша
 * за весь бонус той же анимацией, что и крупный выигрыш. Ждёт, пока закончится показ
 * выигрыша последнего вращения. Уровень анимации — по сумме относительно ставки,
 * но не ниже «крупного». Возвращает обещание, которое выполняется, когда итог показан.
 */
export async function bonusSummary(amount, bet, tiers) {
  await bigWinDone();
  const ratio = amount / Math.max(1, bet || 1);
  const tier = ratio >= tiers.epic ? 'epic' : ratio >= tiers.mega ? 'mega' : 'big';
  sfx.bigWin();
  bigWin(Math.max(0, amount), tier, null, { title: t('bonus_total_title'), summary: true });
  await bigWinDone();
}

export function coinBurst(anchor, n = 7) {
  if (reduced() || !anchor) return;
  const m = anchor.getBoundingClientRect();
  for (let i = 0; i < n; i++) {
    const c = el('i', 'burst-coin', COIN_SVG);
    c.style.left = `${m.left + m.width / 2 - 15}px`;
    c.style.top = `${m.bottom - 40}px`;
    c.style.setProperty('--dx', `${Math.random() * 160 - 80}px`);
    c.style.setProperty('--dy', `${-70 - Math.random() * 70}px`);
    c.style.animationDelay = `${Math.random() * 0.12}s`;
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 1000);
  }
}
