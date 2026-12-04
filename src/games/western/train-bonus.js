// «Ограбление поезда» — бонусная игра Дикого Запада.
// Вагон с 9 сейфами, игрок взрывает 3. Что лежит в каждом сейфе, решил движок заранее
// честным генератором (engine.js); экран только показывает и запоминает выбор, чтобы
// незаконченное ограбление продолжилось после перезагрузки.
import './train-bonus.css';

const SAFE_SVG = `<svg viewBox="0 0 64 64" aria-hidden="true">
  <defs>
    <linearGradient id="tbSteel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8d949c"/><stop offset=".5" stop-color="#4c5259"/><stop offset="1" stop-color="#2b2f34"/></linearGradient>
    <radialGradient id="tbDial" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#ffe7a3"/><stop offset=".55" stop-color="#c9922f"/><stop offset="1" stop-color="#6a4512"/></radialGradient>
  </defs>
  <rect x="4" y="6" width="56" height="52" rx="6" fill="url(#tbSteel)" stroke="#1a1c1f" stroke-width="2"/>
  <rect x="10" y="12" width="44" height="40" rx="4" fill="none" stroke="#1f2226" stroke-width="2" opacity=".7"/>
  <g fill="#c9ccd1" opacity=".75"><circle cx="9" cy="11" r="1.6"/><circle cx="55" cy="11" r="1.6"/><circle cx="9" cy="53" r="1.6"/><circle cx="55" cy="53" r="1.6"/></g>
  <circle cx="32" cy="31" r="11" fill="url(#tbDial)" stroke="#3b2608" stroke-width="2"/>
  <g stroke="#3b2608" stroke-width="1.6" stroke-linecap="round"><path d="M32 21v3M32 38v3M22 31h3M39 31h3"/></g>
  <path d="M32 31l5-5" stroke="#3b2608" stroke-width="2.4" stroke-linecap="round"/>
  <rect x="47" y="27" width="5" height="9" rx="2" fill="#2a2d31"/>
</svg>`;

const DYNAMITE_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="9" width="12" height="13" rx="2" fill="#c62d1f" stroke="#5a0f08"/><path d="M6 13h12M6 17h12" stroke="#5a0f08" stroke-width=".8"/><path d="M12 9c0-3 3-4 4-6" fill="none" stroke="#3a2a12" stroke-width="1.2"/></svg>`;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Показывает ограбление поверх слота и возвращает обещание с добычей в монетах.
 * @param {HTMLElement} host — контейнер слота
 * @param {object} o
 *   safes — множители 9 сейфов; picks — сколько вскрыть; bet — ставка, от которой множители;
 *   picked — уже вскрытые сейфы (продолжение после перезагрузки);
 *   onPick(indices) — сохранить выбор; autoPick() — true, если выбирать без игрока (автоспин);
 *   isDisposed() — игра закрыта; t, fmt, sound, reduced.
 */
export function playTrainBonus(host, o) {
  const { safes, picks, bet, t, fmt, sound, reduced } = o;
  const picked = [...(o.picked || [])];
  const loot = () => picked.reduce((sum, i) => sum + safes[i] * bet, 0);
  const coin = (n) => fmt(n);

  const layer = document.createElement('div');
  layer.className = 'train-bonus';
  layer.dataset.testid = 'train-bonus';
  layer.setAttribute('role', 'dialog');
  layer.setAttribute('aria-label', t('train_title'));
  layer.innerHTML = `
    <div class="tb-smoke" aria-hidden="true"></div>
    <div class="tb-head">
      <div class="tb-title">${t('train_title')}</div>
      <div class="tb-sub" data-testid="train-sub"></div>
    </div>
    <div class="tb-wagon">
      <div class="tb-roof" aria-hidden="true"></div>
      <div class="tb-body">
        <div class="tb-grid">
          ${safes.map((_, i) => `<button class="tb-safe" data-i="${i}" data-testid="train-safe-${i}" aria-label="${t('train_safe', { n: i + 1 })}">
            <span class="tb-safe-art">${SAFE_SVG}</span>
            <span class="tb-fuse" aria-hidden="true">${DYNAMITE_SVG}</span>
            <span class="tb-flash" aria-hidden="true"></span>
            <span class="tb-prize"><b></b><small></small></span>
          </button>`).join('')}
        </div>
      </div>
      <div class="tb-wheels" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
    </div>
    <div class="tb-loot"><small>${t('train_loot')}</small><b data-testid="train-loot">+0</b></div>
    <button class="tb-auto" data-testid="train-auto">${t('train_auto')}</button>`;
  host.appendChild(layer);

  const safeEl = (i) => layer.querySelector(`[data-i="${i}"]`);
  const sub = layer.querySelector('.tb-sub');
  const lootEl = layer.querySelector('[data-testid="train-loot"]');
  const autoBtn = layer.querySelector('.tb-auto');

  function showPrize(i, cls) {
    const el = safeEl(i);
    el.classList.add(cls);
    el.querySelector('.tb-prize b').textContent = `×${safes[i]}`;
    el.querySelector('.tb-prize small').textContent = `+${coin(safes[i] * bet)}`;
    if (safes[i] >= 10) el.classList.add('is-rich');
  }
  function renderStatus() {
    const left = picks - picked.length;
    sub.textContent = left > 0 ? t('train_pick', { n: left }) : t('train_done');
    lootEl.textContent = `+${coin(loot())}`;
    autoBtn.hidden = left <= 0;
  }
  // уже вскрытые до перезагрузки
  picked.forEach((i) => showPrize(i, 'is-open'));
  renderStatus();

  let busy = false;
  let finish;
  const done = new Promise((resolve) => { finish = resolve; });

  async function blow(i) {
    if (busy || picked.includes(i) || picked.length >= picks || o.isDisposed()) return;
    busy = true;
    picked.push(i);
    o.onPick([...picked]);
    const el = safeEl(i);
    layer.querySelectorAll('.tb-safe').forEach((s) => { s.disabled = true; });
    // фитиль → взрыв → дверца открыта
    el.classList.add('is-fuse');
    sound.click();
    await wait(reduced ? 60 : 520);
    el.classList.add('is-boom');
    layer.classList.remove('shake');
    void layer.offsetWidth;
    layer.classList.add('shake');
    sound.boom();
    await wait(reduced ? 60 : 380);
    showPrize(i, 'is-open');
    if (safes[i] >= 10) sound.win(); else sound.coin();
    renderStatus();
    await wait(reduced ? 80 : 420);
    if (o.isDisposed()) return;
    busy = false;
    if (picked.length >= picks) { void reveal(); return; }
    layer.querySelectorAll('.tb-safe:not(.is-open)').forEach((s) => { s.disabled = false; });
    if (o.autoPick()) setTimeout(autoNext, reduced ? 80 : 450);
  }

  function autoNext() {
    if (o.isDisposed() || busy || picked.length >= picks) return;
    const free = safes.map((_, i) => i).filter((i) => !picked.includes(i));
    // выбор «за игрока» — любой закрытый сейф: содержимое от выбора не зависит
    void blow(free[Math.floor(Math.random() * free.length)]);
  }

  async function reveal() {
    // показываем, что лежало в остальных сейфах — честно и интересно
    await wait(reduced ? 100 : 650);
    if (o.isDisposed()) return;
    safes.forEach((_, i) => { if (!picked.includes(i)) showPrize(i, 'is-missed'); });
    layer.classList.add('is-finished');
    await wait(reduced ? 200 : 1600);
    if (o.isDisposed()) return;
    layer.classList.add('is-leaving');
    await wait(reduced ? 0 : 260);
    layer.remove();
    finish(loot());
  }

  layer.querySelectorAll('.tb-safe').forEach((s) => s.addEventListener('click', () => void blow(Number(s.dataset.i))));
  autoBtn.addEventListener('click', () => {
    autoBtn.hidden = true;
    o.autoPick = () => true;
    autoNext();
  });

  if (picked.length >= picks) void reveal();
  else if (o.autoPick()) setTimeout(autoNext, reduced ? 100 : 900);
  return done;
}
