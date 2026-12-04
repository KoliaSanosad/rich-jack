import './game.css';
import { WIN_TIERS, AUTOSPIN } from '../../core/config.js';
import { completeOutcome, createInitialState, spin } from './engine.js';
import { TRITON_DEF as def } from './config.js';
import pearlSvg from './assets/pearl.svg?raw';
import mermaidSvg from './assets/mermaid.svg?raw';
import krakenSvg from './assets/kraken-tentacle.svg?raw';
import tridentSvg from './assets/trident.svg?raw';
import wavesSvg from './assets/waves.svg?raw';
import shellSvg from './assets/nautilus-shell.svg?raw';
import octopusSvg from './assets/octopus.svg?raw';
import poseidonPortrait from './assets/poseidon-portrait.png';
import { fmt } from '../../core/util.js';
import { t } from '../../i18n/index.js';
import { startSeaLife } from './sea-life.js';
import './bigwin.js'; // своя анимация крупного выигрыша

const ID = 'triton';
const COLORS = {
  j: '#a9dcff', q: '#83cfff', k: '#b8b6ff', a: '#a3fff4',
  pearl: '#f3fbff', siren: '#ff80ce', kraken: '#c083ff',
  triton: '#ffd37a', wave: '#54f4e7', shell: '#ffad5c',
};
const svgIcon = (raw, tone) => raw
  .replace('<svg ', '<svg class="triton-symbol" aria-hidden="true" ')
  .replaceAll('fill="#fff"', `fill="${tone}"`);
const SYMBOL_HTML = {
  j: '<span class="triton-letter triton-letter-j">J</span>',
  q: '<span class="triton-letter triton-letter-q">Q</span>',
  k: '<span class="triton-letter triton-letter-k">K</span>',
  a: '<span class="triton-letter triton-letter-a">A</span>',
  pearl: svgIcon(pearlSvg, COLORS.pearl),
  siren: svgIcon(mermaidSvg, COLORS.siren),
  kraken: svgIcon(krakenSvg, COLORS.kraken),
  triton: svgIcon(tridentSvg, COLORS.triton),
  wave: svgIcon(wavesSvg, COLORS.wave),
  shell: svgIcon(shellSvg, COLORS.shell),
};
const SPIN_SYMBOLS = Object.keys(SYMBOL_HTML);

function shuffleSpinSymbols() {
  const symbols = [...SPIN_SYMBOLS];
  for (let i = symbols.length - 1; i > 0; i -= 1) {
    const swap = Math.floor(Math.random() * (i + 1));
    [symbols[i], symbols[swap]] = [symbols[swap], symbols[i]];
  }
  return symbols;
}

const PORTRAITS = {
  triton: `<img class="triton-portrait-image" src="${poseidonPortrait}" alt="">`,
  siren: svgIcon(mermaidSvg, COLORS.siren),
  kraken: svgIcon(octopusSvg, COLORS.kraken),
};
const INITIAL_GRID = [
  ['j', 'pearl', 'wave'],
  ['q', 'siren', 'a'],
  ['k', 'triton', 'kraken'],
  ['a', 'shell', 'q'],
  ['pearl', 'j', 'k'],
];
const HERO_KEYS = {
  triton: 'triton_hero_triton',
  siren: 'triton_hero_siren',
  kraken: 'triton_hero_kraken',
};
const HERO_DESCRIPTION_KEYS = {
  triton: 'triton_hero_desc_triton',
  siren: 'triton_hero_desc_siren',
  kraken: 'triton_hero_desc_kraken',
};
const SYMBOL_KEYS = {
  j: 'triton_symbol_j', q: 'triton_symbol_q', k: 'triton_symbol_k', a: 'triton_symbol_a',
  pearl: 'triton_symbol_pearl', siren: 'triton_hero_siren', kraken: 'triton_hero_kraken',
  triton: 'triton_hero_triton', wave: 'triton_symbol_wave', shell: 'triton_symbol_shell',
};

const game = {
  id: ID,
  category: 'slots',
  icon: SYMBOL_HTML.triton,
  get title() { return t('game_triton_title'); },
  get tag() { return t('game_triton_tag'); },
  preview: [SYMBOL_HTML.pearl, SYMBOL_HTML.triton, SYMBOL_HTML.wave],
  mount,
  unmount,
};

let cleanup = null;
// Скорость вращения 1–3: множитель длительностей. Живёт, пока открыта страница.
const SPEED_FACTOR = { 1: 1, 2: 0.65, 3: 0.42 };
const AUTO_GAP = { 1: 650, 2: 420, 3: 260 };
let speedLevel = 1;
const sf = () => SPEED_FACTOR[speedLevel] || 1;
export default game;

function mount(container, api) {
  const t = api.t;
  let state = api.getSlotState(ID) || createInitialState();
  let grid = state.pendingOutcome?.baseGrid || INITIAL_GRID;
  let spinning = false;
  let disposed = false;
  let lastOutcome = null;
  let heroFlash = null;
  let heroFlashToken = 0;
  let chargeFlashToken = 0;
  let chargingHeroes = new Set();
  let lastSpinKey = '';
  const delays = new Set();

  if (!api.getSlotState(ID)) api.saveSlotState(ID, state);
  document.documentElement.dataset.slot = ID;
  container.className = 'triton-screen';
  container.innerHTML = `
    <header class="triton-heading">
      <span class="triton-eyebrow">ABYSSAL REELS · 5 × 3</span>
      <h1>${t('game_triton_title')}</h1>
      <p>${t('game_triton_greet')}</p>
    </header>
    <section class="triton-heroes" aria-label="${t('triton_aura_label')}" data-testid="triton-auras"></section>
    <section class="triton-machine" aria-label="${t('game_triton_title')}">
      <div class="triton-light triton-light-a" aria-hidden="true"></div>
      <div class="triton-light triton-light-b" aria-hidden="true"></div>
      <div class="triton-free-banner" data-testid="triton-free-banner" hidden></div>
      <div class="triton-hero-alert" data-testid="triton-hero-alert" role="alert" aria-live="assertive" hidden></div>
      <div class="triton-board" data-testid="triton-board" role="grid" aria-label="${t('triton_board_label')}"></div>
      <svg class="triton-lines" viewBox="0 0 500 300" preserveAspectRatio="none" aria-hidden="true"></svg>
    </section>
    <div class="triton-result" data-testid="triton-result" aria-live="polite">
      <span class="triton-result-label">${t('slot_win_label')}</span>
      <strong class="triton-result-text">${t('game_triton_greet')}</strong>
    </div>
    <div class="triton-actions">
      <div class="triton-small-action triton-auto-box">
        <button class="triton-auto" data-testid="triton-auto" aria-haspopup="dialog">
          <span class="triton-auto-ico" aria-hidden="true">↻</span><span class="triton-auto-label">${t('nav_auto')}</span>
        </button>
        <button class="triton-speed-toggle" data-testid="triton-speed-toggle"></button>
      </div>
      <button class="triton-spin" data-testid="triton-spin" aria-label="${t('slot_spin')}"><span>${t('slot_spin')}</span><small></small></button>
      <div class="triton-info-stack">
        <button class="triton-small-action triton-pay" data-testid="triton-pay">${t('nav_paytable')}</button>
        <button class="triton-small-action triton-rules" data-testid="triton-rules">${t('triton_rules_button')}</button>
      </div>
    </div>`;

  const q = (selector) => container.querySelector(selector);
  const board = q('.triton-board');
  const spinButton = q('.triton-spin');
  const autoButton = q('.triton-auto');
  const speedButton = q('.triton-speed-toggle');
  let autoLeft = 0;
  const resultText = q('.triton-result-text');
  const heroAlert = q('.triton-hero-alert');

  function pause(ms) {
    return new Promise((resolve) => {
      const token = { timer: null, resolve };
      token.timer = setTimeout(() => { delays.delete(token); resolve(); }, ms);
      delays.add(token);
    });
  }

  function schedule(fn, ms) {
    void pause(ms).then(() => { if (!disposed) fn(); });
  }

  function disposeDelays() {
    for (const token of delays) {
      clearTimeout(token.timer);
      token.resolve();
    }
    delays.clear();
  }

  function cellHtml(symbol, reel, row) {
    const label = t(SYMBOL_KEYS[symbol] || 'triton_symbol_pearl');
    return `<div class="triton-cell" role="gridcell" data-reel="${reel}" data-row="${row}" data-sym="${symbol}" aria-label="${label}">${SYMBOL_HTML[symbol]}</div>`;
  }

  function renderReel(reel, symbols) {
    const node = board.querySelector(`[data-reel="${reel}"]`);
    if (!node) return;
    node.innerHTML = symbols.map((symbol, row) => cellHtml(symbol, reel, row)).join('');
  }

  // Вращение символов: символ в каждой ячейке делает полный оборот вокруг своей оси (слегка
  // наклонённой — вращение выглядит объёмным, как у шара). Один оборот — один символ.
  // Смена плавная: на развороте старый символ гаснет, новый проступает. Скорость: мягкий
  // разгон, ровный ход, долгое торможение до нуля и покачивание. Залипшие Сирены не вращаются.
  function rollCells(reel, duration, target, spinSymbols, offset, keep) {
    return new Promise((resolve) => {
      const node = board.querySelector(`[data-reel="${reel}"]`);
      if (!node) { resolve(); return; }
      const ACC = 0.15;
      const DEC = 0.5;
      const area = ACC / 2 + (1 - ACC - DEC) + DEC / 4; // доля пути с учётом разгона и торможения
      const SPEED = 3.2;                             // оборотов (символов) в секунду на ровном ходу
      const total = Math.max(2, Math.round(SPEED * (duration / 1000) * area));
      const symbolAt = (k, row) => (k >= total ? target[row] : spinSymbols[(offset + k + row * 3) % spinSymbols.length]);
      // слой — символ с лицом и оборотом (оборот развёрнут, чтобы символ не был зеркальным)
      const layer = () => '<div class="triton-orb"><div class="triton-orb-face"></div><div class="triton-orb-face is-back"></div></div>';
      const rows = [...node.querySelectorAll('.triton-cell')].map((cell, row) => {
        if (keep?.has(`${reel},${row}`)) return null;
        cell.innerHTML = layer() + layer();
        const [cur, next] = cell.querySelectorAll('.triton-orb');
        return { cell, row, cur, next, curFaces: [...cur.children], nextFaces: [...next.children], index: null };
      }).filter(Boolean);
      const fill = (orb, sym) => orb.querySelectorAll('.triton-orb-face').forEach((f) => { f.innerHTML = SYMBOL_HTML[sym]; });
      const smooth = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
      const show = (pos) => {
        const k = Math.floor(pos);
        const frac = pos - k;
        const angle = frac * 360;
        // проявление нового символа — на развороте, между 110° и 250°
        const mix = smooth((frac - 0.3) / 0.4);
        const rad = (angle * Math.PI) / 180;
        const light = 0.62 + 0.38 * Math.abs(Math.cos(rad));
        const transform = `perspective(340px) rotate3d(0.18, 1, 0, ${angle.toFixed(2)}deg)`;
        rows.forEach((r) => {
          if (r.index !== k) {
            r.index = k;
            fill(r.cur, symbolAt(k, r.row));
            fill(r.next, symbolAt(k + 1, r.row));
          }
          r.cell.dataset.sym = symbolAt(mix < 0.5 ? k : k + 1, r.row);
          r.cur.style.transform = transform;
          r.next.style.transform = transform;
          // прозрачность и свет — на гранях: на самом вращающемся слое они «сплющили» бы 3D
          const filter = light < 0.995 ? `brightness(${light.toFixed(3)})` : '';
          r.curFaces.forEach((f) => { f.style.opacity = (1 - mix).toFixed(3); f.style.filter = filter; });
          r.nextFaces.forEach((f) => { f.style.opacity = mix.toFixed(3); f.style.filter = filter; });
        });
      };
      // пройденный путь по времени: разгон, ровный ход, торможение — скорость гаснет до нуля по (1-w)³
      const path = (u) => {
        let d;
        if (u < ACC) d = (u * u) / (2 * ACC);
        else if (u < 1 - DEC) d = ACC / 2 + (u - ACC);
        else {
          const w = (u - (1 - DEC)) / DEC;
          d = ACC / 2 + (1 - ACC - DEC) + (DEC * (1 - Math.pow(1 - w, 4))) / 4;
        }
        return Math.min(1, d / area);
      };
      const SETTLE = Math.round(560 * Math.max(0.6, sf()));
      let start = 0;
      let landed = false;
      show(0);
      const step = (now) => {
        if (disposed) { resolve(); return; }
        if (!start) start = now;
        const t = now - start;
        if (t < duration) {
          const u = t / duration;
          show(total * path(u));
          // в конце торможения размытие слабеет — символ встаёт чётким
          const slowing = u > 1 - DEC * 0.6;
          if (node.classList.contains('is-slowing') !== slowing) node.classList.toggle('is-slowing');
          requestAnimationFrame(step);
          return;
        }
        if (!landed) {
          landed = true;
          api.sound.tritonStop(reel);
          // посадка: ячейка пружинисто увеличивается и вспыхивает, затем встаёт на место
          rows.forEach((r) => r.cell.animate?.([
            { transform: 'scale(1)', filter: 'brightness(1)' },
            { transform: 'scale(1.14)', filter: 'brightness(1.5)', offset: 0.22 },
            { transform: 'scale(.95)', filter: 'brightness(1.1)', offset: 0.5 },
            { transform: 'scale(1.03)', filter: 'brightness(1)', offset: 0.75 },
            { transform: 'scale(1)', filter: 'brightness(1)' },
          ], { duration: SETTLE - 20, easing: 'ease-out' }));
        }
        const s = Math.min(1, (t - duration) / SETTLE);
        // покачивание: символ чуть проворачивается дальше и мягко возвращается лицом
        // символ проворачивается дальше (~30°) и возвращается с затухающим покачиванием
        show(Math.max(0, total + 0.085 * Math.sin(Math.PI * 2.5 * s) * Math.pow(1 - s, 1.6)));
        if (s < 1) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
  }

  function updateReelSymbols(reel, symbols) {
    const node = board.querySelector(`[data-reel="${reel}"]`);
    if (!node) return;
    node.querySelectorAll('.triton-cell').forEach((cell, row) => {
      const symbol = symbols[row];
      cell.dataset.sym = symbol;
      cell.setAttribute('aria-label', t(SYMBOL_KEYS[symbol] || 'triton_symbol_pearl'));
      cell.innerHTML = SYMBOL_HTML[symbol];
    });
  }

  function renderBoard(nextGrid) {
    board.innerHTML = nextGrid.map((symbols, reel) => `
      <div class="triton-reel" data-reel="${reel}" role="row" aria-label="${t('triton_reel_label', { n: reel + 1 })}">
        ${symbols.map((symbol, row) => cellHtml(symbol, reel, row)).join('')}
      </div>`).join('');
  }

  function renderHeroes() {
    const root = q('.triton-heroes');
    const pendingAura = state.pendingOutcome?.payoutDeferred ? state.pendingOutcome.auraBefore : null;
    const visibleAura = pendingAura || state.aura;
    if (!root.children.length) root.innerHTML = def.heroOrder.map((id) => {
      const aura = visibleAura[id];
      const value = Math.max(0, Math.min(def.auraMax, Number(aura?.value) || 0));
      const name = t(HERO_KEYS[id]);
      return `<article class="triton-hero triton-hero-${id}" data-testid="triton-aura-${id}" style="--hero-tone:${COLORS[id]};--hero-glow:${COLORS[id]}66" aria-label="${name}: ${value}%">
        <button class="triton-hero-trigger" type="button" data-hero-info="${id}" aria-haspopup="dialog" aria-label="${name}: ${value}%. ${t('triton_hero_info_hint')}">
          <span class="triton-portrait">${PORTRAITS[id]}</span>
          <span class="triton-hero-info"><b>${name}</b>
            <span class="triton-aura-readout"><span class="triton-aura-label">${t('triton_aura_label')}</span><strong class="triton-aura-value"></strong><em class="triton-aura-ready">${t('triton_hero_ready')}</em></span>
          </span>
        </button>
        <div class="triton-meter" role="meter" aria-valuemin="0" aria-valuemax="100" aria-label="${name}"><i></i></div>
      </article>`;
    }).join('');
    def.heroOrder.forEach((id) => {
      const aura = visibleAura[id];
      const value = Math.max(0, Math.min(def.auraMax, Number(aura?.value) || 0));
      const name = t(HERO_KEYS[id]);
      const card = root.querySelector(`[data-testid="triton-aura-${id}"]`);
      card.classList.toggle('is-active', heroFlash === id);
      card.classList.toggle('is-charging', chargingHeroes.has(id) && heroFlash !== id && value < def.auraMax);
      card.classList.toggle('is-ready', value >= def.auraMax);
      card.setAttribute('aria-label', `${name}: ${Math.floor(value)}%${value >= def.auraMax ? `, ${t('triton_hero_ready')}` : ''}`);
      card.querySelector('.triton-hero-trigger').setAttribute('aria-label', `${name}: ${Math.floor(value)}%. ${t('triton_hero_info_hint')}`);
      card.querySelector('.triton-aura-value').textContent = `${Math.floor(value)}%`;
      const meter = card.querySelector('.triton-meter');
      meter.setAttribute('aria-valuenow', value);
      meter.querySelector('i').style.width = `${value}%`;
    });
  }

  function render() {
    renderHeroes();
    const freeLeft = spinning ? 0 : (state.freeSpins?.left || 0);
    const banner = q('.triton-free-banner');
    banner.hidden = freeLeft <= 0;
    banner.textContent = freeLeft > 0 ? t('fs_banner', { left: freeLeft, mult: 1 }) : '';
    const auto = autoLeft > 0;
    // во время автоспина «ПУСК» остаётся нажимаемым — это кнопка «СТОП»
    const crediting = api.isCrediting();
    spinButton.disabled = ((spinning || crediting) && !auto) || disposed;
    spinButton.classList.toggle('is-spinning', spinning);
    spinButton.classList.toggle('is-free', freeLeft > 0 && !auto);
    spinButton.classList.toggle('is-auto', auto);
    const label = auto ? t('slot_stop') : freeLeft > 0 ? t('slot_free') : t('slot_spin');
    spinButton.querySelector('span').textContent = label;
    spinButton.querySelector('small').textContent = auto ? t('slot_left', { n: autoLeft }) : freeLeft > 0 ? t('slot_left', { n: freeLeft }) : '';
    spinButton.setAttribute('aria-label', label);
    autoButton.disabled = spinning || crediting || auto || freeLeft > 0 || disposed;
    q('.triton-auto-box').classList.toggle('is-active', auto);
    // скорость переключается отдельно от автопрокрутки, в любой момент
    speedButton.textContent = `⚡ ${t(`triton_speed_${speedLevel}`)}`;
    speedButton.dataset.speed = String(speedLevel);
    speedButton.setAttribute('aria-label', `${t('triton_speed_title')}: ${t(`triton_speed_${speedLevel}`)}`);
    api.setBetLocked(spinning || freeLeft > 0 || auto);
  }

  function clearOutcomeMarks() {
    q('.triton-lines').innerHTML = '';
    board.querySelectorAll('.is-win, .is-scatter, .is-hero').forEach((node) => node.classList.remove('is-win', 'is-scatter', 'is-hero'));
  }

  /** Подсветить выигрышные линии переданного набора. Используется и для прокрутов Сирены. */
  function markLines(lineWins) {
    const points = (cells) => cells.map(([reel, row]) => `${reel * 100 + 50},${row * 100 + 50}`).join(' ');
    q('.triton-lines').innerHTML = (lineWins || []).map((line) => {
      line.cells.forEach(([reel, row]) => board.querySelector(`[data-reel="${reel}"] [data-row="${row}"]`)?.classList.add('is-win'));
      return `<polyline points="${points(line.cells)}" />`;
    }).join('');
  }

  function showResult(outcome) {
    lastOutcome = outcome;
    resultText.classList.remove('is-spinning');
    clearOutcomeMarks();
    const points = (cells) => cells.map(([reel, row]) => `${reel * 100 + 50},${row * 100 + 50}`).join(' ');
    const lines = outcome.lineWins.map((line) => {
      line.cells.forEach(([reel, row]) => board.querySelector(`[data-reel="${reel}"] [data-row="${row}"]`)?.classList.add('is-win'));
      return `<polyline points="${points(line.cells)}" />`;
    }).join('');
    (outcome.scatter?.cells || []).forEach(([reel, row]) => board.querySelector(`[data-reel="${reel}"] [data-row="${row}"]`)?.classList.add('is-scatter'));
    outcome.hero?.action?.reels?.forEach((reel) => board.querySelector(`[data-reel="${reel}"]`)?.classList.add('is-hero'));
    q('.triton-lines').innerHTML = lines;

    if (outcome.hero) {
      heroFlash = outcome.hero.id;
      const activationToken = ++heroFlashToken;
      const { id, action } = outcome.hero;
      let actionText;
      if (id === 'kraken') actionText = t('triton_kraken_action', { count: action.reels.length, mult: action.multiplier });
      else if (id === 'siren') actionText = t('triton_siren_action', { n: action.respins });
      else actionText = t('triton_triton_action', { n: action.cells.length });
      // Сумма выигрыша показывается и при активации героя: раньше её затирал текст действия.
      resultText.textContent = outcome.totalWin > 0
        ? `${actionText} · ${t('msg_win', { amount: fmt(outcome.totalWin) })}`
        : actionText;
      heroAlert.dataset.hero = id;
      heroAlert.style.setProperty('--hero-tone', COLORS[id]);
      heroAlert.innerHTML = `<strong>${t('triton_hero_activated', { hero: t(HERO_KEYS[id]) })}</strong><span>${actionText}</span>`;
      heroAlert.hidden = false;
      api.sound.tritonHero(id);
      schedule(() => {
        if (heroFlashToken !== activationToken) return;
        heroFlash = null;
        heroAlert.hidden = true;
        renderHeroes();
      }, 2400);
    } else if (outcome.totalWin > 0) {
      resultText.textContent = t('msg_win', { amount: fmt(outcome.totalWin) });
    } else {
      resultText.textContent = outcome.freeSpin ? t('msg_free_miss') : t('msg_try_again');
    }

    const ratio = outcome.totalWin / (outcome.bet || 1);
    if (outcome.totalWin > 0) {
      const tier = ratio >= WIN_TIERS.epic ? 'epic' : ratio >= WIN_TIERS.mega ? 'mega' : ratio >= WIN_TIERS.big ? 'big' : ratio > WIN_TIERS.win ? 'win' : '';
      if (tier === 'big' || tier === 'mega' || tier === 'epic') api.bigWin(outcome.totalWin, tier, q('.triton-machine'));
      else if (tier === 'win') api.coinBurst(q('.triton-machine'));
      api.sound.win();
    }
    // Тост обещает вращения только если движок их действительно выдал:
    // при активации Сирены раковины оплачиваются, но бонуса не дают.
    if (outcome.freeSpinsAwarded > 0) {
      api.sound.tritonBonus();
      api.toast(t(outcome.freeSpin ? 'fs_toast_more' : 'fs_toast', { n: outcome.freeSpinsAwarded }));
    } else if (outcome.scatter.count >= 3) {
      api.sound.tritonBonus();
      api.toast(t('triton_scatter_no_bonus'));
    }
  }

  function openHeroInfo(id) {
    if (!HERO_KEYS[id]) return;
    api.sound.click();
    // Средняя ставка накопления показывается игроку: от неё зависит выплата за действие героя.
    const aura = state.aura?.[id] || { value: 0, avgBet: 0 };
    const value = Math.floor(Math.max(0, Math.min(def.auraMax, Number(aura.value) || 0)));
    const avgBet = Math.floor(Number(aura.avgBet) || 0);
    const auraLine = avgBet > 0
      ? t('triton_hero_aura_now', { value, bet: fmt(avgBet) })
      : t('triton_hero_aura_empty', { value });
    api.openModal(`<h2>${t(HERO_KEYS[id])}</h2>
      <div class="triton-hero-detail" style="--hero-tone:${COLORS[id]};--hero-glow:${COLORS[id]}66">
        <span class="triton-hero-detail-portrait">${PORTRAITS[id]}</span>
        <p>${t(HERO_DESCRIPTION_KEYS[id])}</p>
      </div>
      <p data-testid="triton-hero-aura-line">${auraLine}</p>
      <p class="triton-credits">${t('triton_rule_aura_bet')}</p>`, { kind: 'triton' });
  }

  async function playOutcome(outcome) {
    spinning = true;
    heroFlashToken += 1;
    heroFlash = null;
    heroAlert.hidden = true;
    chargeFlashToken += 1;
    chargingHeroes = new Set();
    clearOutcomeMarks();
    render();
    // Во время вращения надпись меняется, как в других слотах: иначе на экране
    // продолжает висеть результат прошлого спина.
    resultText.textContent = outcome.freeSpin ? t('msg_free') : t('msg_spinning_deep');
    resultText.classList.add('is-spinning');
    q('.triton-machine').classList.add('is-spinning');
    api.sound.tritonSpin();

    // Один прокрут барабанов до заданного поля. keep — ячейки, которые не крутятся
    // (залипшие Сирены): они всё время показывают свой символ.
    async function spinTo(targetGrid, { fast = false, keep = null } = {}) {
      const spinSymbols = shuffleSpinSymbols();
      if (spinSymbols.join('|') === lastSpinKey) spinSymbols.push(spinSymbols.shift());
      lastSpinKey = spinSymbols.join('|');
      const startOffsets = Array.from({ length: def.reels }, () => Math.floor(Math.random() * spinSymbols.length));
      // скорость 2–3 сокращает вращение; в режиме без анимаций длительности и так минимальные
      const first = api.reduced ? (fast ? 110 : 180) : Math.round((fast ? 340 : 700) * sf());
      const perReel = api.reduced ? (fast ? 35 : 65) : Math.round((fast ? 90 : 170) * sf());
      const reels = Array.from({ length: def.reels }, async (_, reel) => {
        const duration = first + reel * perReel;
        if (!api.reduced) {
          await rollCells(reel, duration, targetGrid[reel], spinSymbols, startOffsets[reel], keep);
          if (disposed) return;
          renderReel(reel, targetGrid[reel]);
          board.querySelector(`[data-reel="${reel}"]`)?.classList.remove('is-spinning', 'is-slowing');
          return;
        }
        // уменьшенное движение: символы просто сменяются на месте
        const stopAt = Date.now() + duration;
        let frame = 0;
        while (!disposed && Date.now() < stopAt) {
          updateReelSymbols(reel, targetGrid[reel].map((symbol, row) => (
            keep?.has(`${reel},${row}`) ? symbol : spinSymbols[(frame + startOffsets[reel] + row) % spinSymbols.length]
          )));
          frame += 1;
          await pause(Math.min(50, stopAt - Date.now()));
        }
        if (disposed) return;
        renderReel(reel, targetGrid[reel]);
        board.querySelector(`[data-reel="${reel}"]`)?.classList.remove('is-spinning', 'is-slowing');
        api.sound.tritonStop(reel);
      });
      board.querySelectorAll('.triton-reel').forEach((node) => node.classList.add('is-spinning'));
      await Promise.all(reels);
    }

    // Песня Сирены показывается по шагам, поэтому первый прокрут останавливается
    // на запускающем поле, а не на финальном.
    const sirenSteps = outcome.hero?.action?.type === 'siren-song' ? outcome.hero.action.steps : null;
    await spinTo(sirenSteps ? outcome.baseGrid : outcome.grid);
    if (disposed) return;

    if (sirenSteps) {
      markLines(outcome.baseLineWins);
      heroAlert.dataset.hero = 'siren';
      heroAlert.style.setProperty('--hero-tone', COLORS.siren);
      heroAlert.innerHTML = `<strong>${t('triton_hero_activated', { hero: t('triton_hero_siren') })}</strong><span>${t('triton_siren_action', { n: sirenSteps.length })}</span>`;
      heroAlert.hidden = false;
      api.sound.tritonHero('siren');
      await pause(api.reduced ? 120 : Math.round(750 * sf()));
      const kept = new Set((outcome.hero.action.held || []).map(([x, y]) => `${x},${y}`));
      for (let index = 0; index < sirenSteps.length; index++) {
        if (disposed) return;
        const step = sirenSteps[index];
        clearOutcomeMarks();
        kept.forEach((key) => {
          const [x, y] = key.split(',');
          board.querySelector(`[data-reel="${x}"] [data-row="${y}"]`)?.classList.add('is-hero');
        });
        resultText.textContent = t('triton_siren_respin', { n: index + 1, total: sirenSteps.length });
        await spinTo(step.grid, { fast: true, keep: new Set(kept) });
        if (disposed) return;
        (step.fresh || []).forEach(([x, y]) => kept.add(`${x},${y}`));
        kept.forEach((key) => {
          const [x, y] = key.split(',');
          board.querySelector(`[data-reel="${x}"] [data-row="${y}"]`)?.classList.add('is-hero');
        });
        markLines(step.lineWins);
        if (step.lineTotal > 0) api.sound.win();
        await pause(api.reduced ? 120 : Math.round(700 * sf()));
      }
      heroAlert.hidden = true;
    }

    if (disposed) return;
    q('.triton-machine').classList.remove('is-spinning');
    grid = outcome.grid;
    showResult(outcome);
    const pendingSpin = state.pendingOutcome;
    const completedState = completeOutcome(outcome.nextState || outcome.nextSlotState || state, outcome.id);
    if (pendingSpin?.id === outcome.id && pendingSpin.payoutDeferred) {
      const completed = api.completeSlotSpin(ID, outcome.id, outcome.totalWin, completedState);
      state = completed?.slotState || api.getSlotState(ID) || completedState;
      if (completed && pendingSpin.roundReport) api.reportRound(pendingSpin.roundReport);
    } else {
      state = completedState;
      api.saveSlotState(ID, state);
    }
    const chargeToken = ++chargeFlashToken;
    chargingHeroes = new Set(Object.entries(outcome.auraGain || {})
      .filter(([id, amount]) => amount > 0 && id !== outcome.hero?.id && state.aura[id].value < def.auraMax)
      .map(([id]) => id));
    // последнее бесплатное вращение — общий подсчёт выигрыша за весь бонус
    const bonusState = (outcome.nextState || outcome.nextSlotState)?.freeSpins;
    if (outcome.freeSpin && bonusState && !(bonusState.left > 0)) {
      resultText.textContent = t('fs_total', { amount: fmt(bonusState.totalWin) });
      await api.bonusSummary(bonusState.totalWin, bonusState.triggerBet || outcome.bet);
      if (disposed) return;
    }
    spinning = false;
    render();
    if (chargingHeroes.size) schedule(() => {
      if (chargeFlashToken !== chargeToken) return;
      chargingHeroes = new Set();
      renderHeroes();
    }, 900);
    if (state.freeSpins?.left > 0) schedule(() => { void runSpin(); }, api.reduced ? 180 : Math.round(850 * sf()));
    else if (autoLeft > 0) schedule(launchAuto, api.reduced ? 120 : AUTO_GAP[speedLevel]);
    else await api.afterIdle();
  }

  // ---------- автоспин и скорость: одна кнопка «АВТО» ----------
  function startAuto(n) {
    autoLeft = Math.max(0, Math.round(n));
    render();
    if (autoLeft > 0 && !spinning) launchAuto();
  }
  function stopAuto() {
    if (!autoLeft) return;
    autoLeft = 0;
    render();
  }
  function launchAuto() {
    if (disposed || autoLeft <= 0 || spinning) return;
    if (api.getBalance() < api.getBet()) { stopAuto(); api.needCoins(); return; }
    autoLeft -= 1;
    render();
    void runSpin();
  }
  function onSpinPress() {
    if (autoLeft > 0) { stopAuto(); return; }
    if (api.isCrediting()) return; // выигрыш ещё зачисляется
    void runSpin();
  }
  function showAutoPicker() {
    if (spinning || autoLeft > 0) return;
    const speeds = [1, 2, 3].map((n) => `<button class="chip-btn${n === speedLevel ? ' active' : ''}" data-speed="${n}" data-testid="triton-speed-${n}">${t(`triton_speed_${n}`)}</button>`).join('');
    const chips = AUTOSPIN.presets.map((n) => `<button class="chip-btn" data-n="${n}" data-testid="triton-auto-${n}">${n}</button>`).join('');
    const body = api.openModal(`<h2>${t('auto_title')}</h2>
      <h3>${t('triton_speed_title')}</h3>
      <div class="chip-row triton-speed-row">${speeds}</div>
      <p class="triton-speed-hint">${t('triton_speed_hint')}</p>
      <h3>${t('triton_auto_count')}</h3>
      <p style="margin-top:0">${t('auto_desc')}</p>
      <div class="chip-row">${chips}</div>
      <p style="margin-bottom:6px">${t('auto_custom', { min: AUTOSPIN.min, max: AUTOSPIN.max })}</p>
      <div class="auto-custom"><input id="tritonAutoNum" type="number" inputmode="numeric" min="${AUTOSPIN.min}" max="${AUTOSPIN.max}" value="20" data-testid="triton-auto-num" /></div>
      <button class="btn" id="tritonAutoStart" data-testid="triton-auto-start">${t('auto_start')}</button>`, { kind: 'triton' });
    body.querySelectorAll('[data-speed]').forEach((b) => b.addEventListener('click', () => {
      speedLevel = Number(b.dataset.speed);
      api.sound.click();
      body.querySelectorAll('[data-speed]').forEach((x) => x.classList.toggle('active', x === b));
      render();
    }));
    const start = (n) => {
      const v = Math.max(AUTOSPIN.min, Math.min(AUTOSPIN.max, Math.round(n || 0)));
      if (!v) return;
      api.sound.click();
      api.closeModal();
      startAuto(v);
    };
    body.querySelectorAll('[data-n]').forEach((b) => b.addEventListener('click', () => start(Number(b.dataset.n))));
    body.querySelector('#tritonAutoStart').addEventListener('click', () => start(Number(body.querySelector('#tritonAutoNum').value)));
    body.querySelector('#tritonAutoNum').addEventListener('keydown', (e) => { if (e.key === 'Enter') start(Number(e.target.value)); });
  }

  // Фриспины и автоспин дожидаются, пока выигрыш зачислится на баланс.
  let waitingCredit = false;
  async function runSpin() {
    if (spinning || disposed || waitingCredit) return;
    if (api.isCrediting()) {
      waitingCredit = true;
      await api.waitCredit();
      waitingCredit = false;
      if (spinning || disposed) return;
    }
    const before = state;
    const free = Boolean(before.freeSpins);
    const bet = api.getBet();
    if (!free && api.getBalance() < bet) { stopAuto(); api.needCoins(); return; }

    let outcome;
    try {
      outcome = spin(api.rng, bet, before);
    } catch (error) {
      // Игроку — текст из локализации; техническая причина остаётся в консоли.
      console.error('Triton spin failed', error);
      api.toast(t('triton_spin_error'));
      stopAuto();
      return;
    }
    const beforeLeft = before.freeSpins?.left || 0;
    const afterLeft = outcome.nextState.freeSpins?.left || 0;
    const freeSpinsTriggered = afterLeft > (beforeLeft - (free ? 1 : 0));
    const wild5 = outcome.lineWins.some((line) => line.count === 5 && def.lines[line.line].every((row, reel) => outcome.grid[reel][row] === 'wave'));
    const { nextState, ...pendingOutcome } = outcome;
    const pendingState = structuredClone(before);
    pendingState.pendingOutcome = { ...pendingOutcome, payoutDeferred: true,
      // pendingOutcome из nextState не дублируем: иначе исход лежит в записи дважды
      // и каждый спин пишет в localStorage около 1,5 КБ вместо примерно 160 Б.
      nextSlotState: { ...structuredClone(nextState), pendingOutcome: null },
      auraBefore: structuredClone(before.aura),
      roundReport: { gameId: ID, bet: outcome.chargedBet, win: outcome.totalWin, freeSpinsTriggered, wild5, hero: outcome.hero?.id || null } };
    const settled = api.settleSlotSpin(ID, outcome.chargedBet, 0, pendingState);
    if (!settled) { stopAuto(); api.needCoins(); return; }
    state = settled.slotState;
    grid = outcome.baseGrid;
    renderBoard(grid);
    await playOutcome(outcome);
  }

  function paytable() {
    const rows = def.symbols.map((symbol) => {
      const id = symbol.id;
      const mark = SYMBOL_HTML[id];
      const name = t(SYMBOL_KEYS[id]);
      const pay = symbol.scatter
        ? t('triton_scatter_pay')
        : `3 ×${symbol.pays[0]} · 4 ×${symbol.pays[1]} · 5 ×${symbol.pays[2]}`;
      return `<div class="triton-pay-row"><span>${mark}</span><b>${name}</b><small>${pay}</small></div>`;
    }).join('');
    api.openModal(`<h2>${t('paytable_title', { name: t('game_triton_title') })}</h2>
      <p>${t('triton_paytable_desc')}</p><div class="triton-pay-list">${rows}</div>
      <p>${t('triton_bonus_rules')}</p>`, { kind: 'triton' });
  }

  function rules() {
    api.openModal(`<h2>${t('triton_rules_title')}</h2>
      <p>${t('triton_rules_intro')}</p>
      <ul class="triton-rule-list"><li>${t('triton_rule_lines')}</li><li>${t('triton_rule_wild')}</li><li>${t('triton_bonus_rules')}</li><li>${t('triton_rule_heroes')}</li><li>${t('triton_rule_aura_bet')}</li></ul>
      <h3>${t('triton_credits_title')}</h3>
      <p class="triton-credits">${t('triton_credits_icons')} <a href="https://game-icons.net/" target="_blank" rel="noopener noreferrer">Game-icons.net</a> · <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener noreferrer">CC BY 3.0</a>. ${t('triton_credits_changes')}</p>
      <p class="triton-credits">${t('triton_credits_portrait')} ${t('triton_credits_font')}</p>`, { kind: 'triton' });
  }

  function onKeyDown(event) {
    if (event.code === 'Space' && !api.isModalOpen()) { event.preventDefault(); onSpinPress(); }
  }
  spinButton.addEventListener('click', () => { api.sound.click(); onSpinPress(); });
  autoButton.addEventListener('click', () => { api.sound.click(); showAutoPicker(); });
  speedButton.addEventListener('click', () => {
    speedLevel = speedLevel >= 3 ? 1 : speedLevel + 1;
    api.sound.click();
    render();
  });
  q('.triton-heroes').addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-hero-info]');
    if (trigger) openHeroInfo(trigger.dataset.heroInfo);
  });
  q('.triton-pay').addEventListener('click', () => { api.sound.click(); paytable(); });
  q('.triton-rules').addEventListener('click', () => { api.sound.click(); rules(); });
  document.addEventListener('keydown', onKeyDown);
  const unsubCredit = api.onCreditChange(() => { if (!disposed) render(); });
  // косяки рыб и акула на фоне — каждый раз новые
  const stopSeaLife = startSeaLife(document.getElementById('bg'), { reduced: api.reduced });
  renderBoard(grid);
  render();

  if (state.pendingOutcome) {
    spinning = true;
    render();
    const pending = state.pendingOutcome;
    grid = pending.baseGrid;
    renderBoard(grid);
    void playOutcome(pending);
  } else if (state.freeSpins?.left > 0) {
    schedule(() => { void runSpin(); }, api.reduced ? 180 : 600);
  }

  cleanup = () => {
    disposed = true;
    autoLeft = 0;
    disposeDelays();
    document.removeEventListener('keydown', onKeyDown);
    unsubCredit();
    stopSeaLife();
    api.setBetLocked(false);
  };
}

function unmount() {
  cleanup?.();
  cleanup = null;
  document.documentElement.dataset.slot = '';
}
