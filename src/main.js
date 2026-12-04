import './style.css';
import * as storage from './core/storage.js';
import { MIN_BET, WIN_TIERS } from './core/config.js';
import { randomInt, weightedIndex } from './core/rng.js';
import { sfx, toggle as toggleSound } from './core/sound.js';
import { $, fmt } from './core/util.js';
import { COIN_SVG, coinInline, initModal, openModal, closeModal, isClosableModalOpen, onModalOpen, isModalOpen, toast, bigWin, coinBurst, bonusSummary, bigWinDone } from './core/ui.js';
import { needsAgeGate, showAgeGate } from './core/age.js';
import { createBetPanel } from './core/bet.js';
import * as bonuses from './core/bonuses.js';
import * as ads from './core/ads.js';
import { checkAchievements } from './core/achievements.js';
import { showDaily, showRescue, showAwards, showShop, showSettings, watchVideo, toastAchievements } from './core/screens.js';
import { IS_APP } from './core/platform.js';
import { gameById, GAMES } from './games/registry.js';
import { renderLobby } from './lobby/lobby.js';
import { bakeLobbyArt } from './lobby/lobby-art.js';
import { t, setLang } from './i18n/index.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

storage.load();
setLang(storage.get().settings.lang);
initModal();
document.querySelectorAll('.coin-ico').forEach((e) => { e.innerHTML = COIN_SVG; });

let currentGame = null;
let betPanel = null;

// ---------- плавное зачисление баланса ----------
// Когда баланс растёт (выигрыш, бонус), цифра вверху не прыгает, а набегает.
// Пока она набегает, слоты не дают крутить: спин станет доступен, когда выигрыш
// виден на счёте. Списание ставки показывается сразу.
const credit = { shown: null, from: 0, to: 0, t0: 0, dur: 0, raf: 0, timer: 0, waiters: [], listeners: new Set() };
const isCrediting = () => credit.raf !== 0 || credit.timer !== 0;
function drawBalance(v) {
  credit.shown = v;
  $('balance').textContent = fmt(v);
}
function finishCredit() {
  cancelAnimationFrame(credit.raf);
  clearTimeout(credit.timer);
  const was = isCrediting();
  credit.raf = 0;
  credit.timer = 0;
  drawBalance(credit.to);
  if (!was) return;
  const waiters = credit.waiters.splice(0);
  waiters.forEach((resolve) => resolve());
  credit.listeners.forEach((fn) => fn());
}
function creditTick(now) {
  const k = Math.min(1, (now - credit.t0) / credit.dur);
  const eased = 1 - Math.pow(1 - k, 3);
  drawBalance(Math.round(credit.from + (credit.to - credit.from) * eased));
  if (k < 1) credit.raf = requestAnimationFrame(creditTick);
  else finishCredit();
}
function showBalance(target) {
  const current = credit.shown;
  if (current === null || reduced || target <= current) {
    // списание, первый показ или уменьшенная анимация — сразу
    credit.to = target;
    if (isCrediting() && target < current) finishCredit();
    else if (!isCrediting()) drawBalance(target);
    return;
  }
  if (target === credit.to && isCrediting()) return;
  const starting = !isCrediting();
  // длительность зависит от размера выигрыша относительно ставки: мелкий — полсекунды,
  // крупный — пока летят монеты
  const ratio = (target - current) / Math.max(MIN_BET, api.getBet());
  credit.from = current;
  credit.to = target;
  credit.t0 = performance.now();
  credit.dur = Math.max(450, Math.min(2200, 450 + 420 * Math.log2(1 + ratio)));
  cancelAnimationFrame(credit.raf);
  clearTimeout(credit.timer);
  credit.raf = requestAnimationFrame(creditTick);
  // в фоновой вкладке кадры не идут — зачисление всё равно завершится
  credit.timer = setTimeout(finishCredit, credit.dur + 250);
  if (starting) credit.listeners.forEach((fn) => fn());
}

// ---------- api, который получает каждая игра ----------
const api = {
  t,
  reduced,
  rng: { int: randomInt, weighted: weightedIndex },
  sound: sfx,
  getBalance: () => storage.getBalance(),
  getBet: () => (betPanel ? betPanel.getBet() : MIN_BET),
  getSlotState: (id) => storage.getSlotState(id),
  saveSlotState: (id, slotState) => storage.saveSlotState(id, slotState),
  settleSlotSpin: (id, bet, win, slotState) => storage.settleSlotSpin(id, bet, win, slotState),
  completeSlotSpin: (id, outcomeId, win, slotState) => storage.completeSlotSpin(id, outcomeId, win, slotState),
  setBetLocked: (v) => betPanel?.setLocked(v),
  getLines: () => storage.get().settings.lines,
  setLines: (n) => storage.update((s) => { s.settings.lines = n; }),
  subscribe: (cb) => storage.subscribe(cb),
  bet: (amount) => storage.spendCoins(amount),
  win: (amount) => storage.addCoins(amount),
  // пока баланс набегает после выигрыша, крутить нельзя
  isCrediting: () => isCrediting(),
  waitCredit: () => (isCrediting() ? new Promise((resolve) => credit.waiters.push(resolve)) : Promise.resolve()),
  onCreditChange: (fn) => { credit.listeners.add(fn); return () => credit.listeners.delete(fn); },
  needCoins: () => { if (storage.getBalance() < MIN_BET) showRescue(); else toast(t('bet_not_enough')); },
  reportRound: ({ gameId = null, bet = 0, win = 0, freeSpinsTriggered = false, bonusTriggered = false, wild5 = false, hero = null }) => {
    storage.update((s) => {
      if (bet > 0) {
        s.stats.spins++;
        s.stats.totalBet += bet;
        if (gameId) s.stats.gameSpins[gameId] = (s.stats.gameSpins[gameId] || 0) + 1;
      }
      s.stats.totalWon += win;
      s.stats.biggestWin = Math.max(s.stats.biggestWin, win);
    });
    toastAchievements(checkAchievements({ gameId, win, bet, freeSpinsTriggered, bonusTriggered, wild5, hero }));
  },
  afterIdle: async () => {
    await ads.maybeShowInterstitial({ spinning: false });
    if (storage.getBalance() < MIN_BET) setTimeout(showRescue, 500);
  },
  toast,
  openModal,
  closeModal,
  isModalOpen,
  bigWin,
  coinBurst,
  // итог бонусной игры: общий подсчёт выигрыша с анимацией крупного выигрыша
  bonusSummary: (amount, bet) => bonusSummary(amount, bet, WIN_TIERS),
  waitBigWin: () => bigWinDone(),
};

// ---------- верхняя панель ----------
// Иконка звука рисуется линиями в currentColor, поэтому в лобби она золотая,
// а в слотах — цвета темы слота.
const SOUND_ON_SVG = `<svg viewBox="0 0 24 24" class="ico" aria-hidden="true"><path d="M4 9.5h3.3L12 5.6v12.8L7.3 14.5H4z"/><path d="M16.2 9.3a4 4 0 0 1 0 5.4"/><path d="M18.7 6.9a7.4 7.4 0 0 1 0 10.2"/></svg>`;
const SOUND_OFF_SVG = `<svg viewBox="0 0 24 24" class="ico" aria-hidden="true"><path d="M4 9.5h3.3L12 5.6v12.8L7.3 14.5H4z"/><path d="M16.2 9.8l4.6 4.4M20.8 9.8l-4.6 4.4"/></svg>`;

function renderTop() {
  const st = storage.get();
  showBalance(st.balance);
  $('soundBtn').innerHTML = st.settings.sound ? SOUND_ON_SVG : SOUND_OFF_SVG;
  $('soundBtn').setAttribute('aria-label', st.settings.sound ? t('sound_off') : t('sound_on'));
  $('dailyBtn').classList.toggle('dot', bonuses.dailyStatus().available);
  $('videoBtn').hidden = !IS_APP;
  if (IS_APP) {
    const rv = bonuses.rewardedStatus();
    $('videoBtn').innerHTML = `<span>▶</span>+${rv.amount} (${rv.left})`;
    $('videoBtn').disabled = !rv.available;
    $('shopBtn').innerHTML = `<span>🛒</span>${t('nav_shop')}`;
  } else {
    $('shopBtn').innerHTML = '<span>📲</span>Google Play';
  }
}
storage.subscribe(renderTop);

// ---------- навигация ----------
function clearScreen() {
  const s = $('screen');
  s.innerHTML = '';
  s.className = '';
}

function showLobby() {
  if (currentGame) { currentGame.unmount(); currentGame = null; }
  if (betPanel) { betPanel.destroy(); betPanel = null; }
  clearScreen();
  document.documentElement.dataset.slot = 'lobby';
  fillLobbyArt();
  $('betPanel').hidden = true;
  $('nav').hidden = true;
  $('backBtn').hidden = true;
  renderLobby($('screen'), {
    onPlay: openGame,
    onDaily: showDaily,
    onAwards: showAwards,
    onShop: showShop,
    onSettings: () => showSettings(refreshLang),
  });
  renderTop();
}

// Размытый фон-витрина из собственной графики игр (символы слотов за меню).
let lobbyArtDone = false;
function fillLobbyArt(bakeDelay) {
  const host = document.querySelector('.lobby-reels');
  if (!host || lobbyArtDone) return;
  const syms = GAMES.flatMap((g) => g.preview || []);
  if (!syms.length) return;
  let html = '';
  for (let i = 0; i < 40; i++) html += `<i>${syms[i % syms.length]}</i>`;
  host.innerHTML = `<div class="lobby-reels-art">${html}</div>`;
  lobbyArtDone = true;
  scheduleLobbyBake(bakeDelay);
}

// Размытая витрина «запекается» в картинку, когда разметка разложена (см. lobby-art.js).
// При смене размера окна или высоты страницы — заново, с небольшой задержкой.
let bakeTimer = 0;
let bakedSize = '';
function scheduleLobbyBake(delay = 60) {
  clearTimeout(bakeTimer);
  bakeTimer = setTimeout(() => {
    const host = document.querySelector('.lobby-reels');
    const art = host?.querySelector('.lobby-reels-art');
    if (!art || document.documentElement.dataset.slot !== 'lobby') return;
    bakedSize = `${host.offsetWidth}x${host.offsetHeight}`;
    void bakeLobbyArt(art);
  }, delay);
}
const lobbyArtWatch = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
  const host = document.querySelector('.lobby-reels');
  if (!host || !lobbyArtDone || document.documentElement.dataset.slot !== 'lobby') return;
  if (`${host.offsetWidth}x${host.offsetHeight}` === bakedSize) return;
  // размер поменялся — собрать витрину заново под новый размер и снова запечь
  lobbyArtDone = false;
  fillLobbyArt(250);
}) : null;
lobbyArtWatch?.observe(document.querySelector('.lobby-reels'));

// Символы фона лобби снимаем при входе в слот: в слоте этот слой скрыт (display: none),
// а у символов градиенты подключены по id. Скрытая копия идёт в документе раньше, браузер
// берёт градиент из неё и рисует символы в таблице выплат и на барабанах без заливки.
function clearLobbyArt() {
  const host = document.querySelector('.lobby-reels');
  if (host) host.innerHTML = '';
  lobbyArtDone = false;
}

function openGame(id) {
  const game = gameById(id);
  if (!game) return;
  ensureBackGuard();
  clearLobbyArt();
  if (currentGame) currentGame.unmount();
  if (betPanel) { betPanel.destroy(); betPanel = null; }
  clearScreen();
  betPanel = createBetPanel($('betPanel'));
  $('betPanel').hidden = false;
  $('nav').hidden = false;
  $('backBtn').hidden = false;
  currentGame = game;
  game.mount($('screen'), api);
  renderTop();
}

function refreshLang() {
  // перерисовать интерфейс после смены языка
  setLegal();
  if (currentGame) { const id = currentGame.id; openGame(id); }
  else showLobby();
}

function setLegal() {
  $('legal').textContent = t('legal_line');
}

// ---------- запуск ----------
// Кнопка «Назад» в браузере. Пока открыта игра или окно, в истории лежит одна запись-заглушка.
// «Назад» снимает её, а игра делает свой шаг назад: закрывает окно, иначе выходит в лобби;
// если отступать ещё есть куда — заглушка ставится снова. Из лобби «Назад» уводит с сайта.
// Код сам никогда не вызывает history.back() в ответ на действия игрока: этот вызов
// асинхронный и при быстрых нажатиях срабатывал бы уже на другом экране.
const awayFromLobby = () => !!currentGame || isClosableModalOpen();
// История браузера может быть недоступна (встроенные окна): тогда кнопка «Назад» просто не работает.
const safeHistory = (fn) => { try { fn(); } catch { /* без истории */ } };
function ensureBackGuard() {
  safeHistory(() => { if (history.state?.rj !== 'guard') history.pushState({ rj: 'guard' }, ''); });
}
onModalOpen(ensureBackGuard);
safeHistory(() => { if (history.state?.rj !== 'root') history.replaceState({ rj: 'root' }, ''); });
window.addEventListener('popstate', (e) => {
  if (e.state?.rj === 'guard') return; // «Вперёд» на заглушку — ничего не делаем
  if (isClosableModalOpen()) closeModal();
  else if (currentGame) showLobby();
  else { safeHistory(() => history.back()); return; } // уже в лобби: уходим с сайта, как обычно
  if (awayFromLobby()) ensureBackGuard();
});

function start() {
  // монеты за награды, полученные раньше (до появления оплаты наград), и за условия,
  // выполненные вне спина (баланс, серия ежедневного бонуса)
  toastAchievements(checkAchievements(null));
  renderTop();
  showLobby();
  if (bonuses.dailyStatus().available) showDaily();
  else if (storage.getBalance() < MIN_BET) showRescue();
}

// верхние кнопки
$('soundBtn').addEventListener('click', () => { toggleSound(); renderTop(); });
$('backBtn').addEventListener('click', showLobby);
$('dailyBtn').addEventListener('click', showDaily);
$('awardsBtn').addEventListener('click', showAwards);
$('shopBtn').addEventListener('click', showShop);
$('videoBtn').addEventListener('click', watchVideo);
setLegal();

if (needsAgeGate()) showAgeGate(start);
else start();

// ---------- только для разработки ----------
if (import.meta.env.DEV) {
  const setCoins = (n) => {
    const cur = storage.getBalance();
    if (n > cur) storage.addCoins(n - cur);
    else if (cur > n) storage.spendCoins(cur - n);
  };
  const devBtn = document.createElement('button');
  devBtn.textContent = '+10 000 (тест)';
  devBtn.setAttribute('data-testid', 'dev-coins');
  devBtn.style.cssText =
    'position:fixed;left:8px;bottom:8px;z-index:200;padding:8px 12px;border-radius:12px;font-size:13px;' +
    'background:#1e7a3a;color:#fff;border:1.5px solid #4cd97a;box-shadow:0 0 10px #4cd97a88;min-height:auto;min-width:auto';
  devBtn.addEventListener('click', () => { storage.addCoins(10000); toast(`💰 ${fmt(storage.getBalance())}`); });
  document.body.appendChild(devBtn);
  const coinsRaw = new URLSearchParams(location.search).get('coins');
  if (coinsRaw !== null) {
    const n = Number(coinsRaw);
    if (Number.isFinite(n) && n >= 0) setCoins(n);
  }
  const gameParam = new URLSearchParams(location.search).get('game');
  if (gameParam && gameById(gameParam) && storage.get().ageConfirmed) openGame(gameParam);
  // Для браузерных тестов: ровно те же экземпляры модулей, что использует приложение.
  // Динамический import() внутри page.evaluate отдаёт отдельную копию модуля, и проверка
  // уходит в состояние-сироту, не связанное с открытой игрой.
  window.__app = { storage, bigWin };
  window.монеты = (n) => { if (typeof n === 'number' && n >= 0) setCoins(n); else storage.addCoins(10000); return storage.getBalance(); };
  window.сброс = () => { storage.reset(); location.reload(); };
}
