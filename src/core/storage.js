// ЕДИНСТВЕННОЕ место, где хранятся баланс и прогресс.
// Сейчас — localStorage. Позже сюда же подключим Firebase, остальной код менять не придётся.
// Игры НЕ обращаются к storage напрямую — только через api ядра (bet, win, getBalance).
import { STARTING_BALANCE, DEFAULT_BET } from './config.js';

const KEY = 'rich_jack_save_v1';
const LEGACY_KEY = 'nebesny_kush_save_v1';

function defaults() {
  return {
    version: 1,
    ageConfirmed: false,
    balance: STARTING_BALANCE,
    stats: { spins: 0, totalBet: 0, totalWon: 0, biggestWin: 0, gameSpins: {} }, // gameSpins: id слота -> число вращений
    achievements: {}, // id -> время получения
    achievementRewards: {}, // id -> время выдачи монет за награду (каждая оплачивается один раз)
    daily: { lastDate: null, streak: 0 },
    rescueLastAt: 0,
    rewarded: { date: null, count: 0 },
    lastInterstitialAt: 0,
    noAds: false,
    settings: { sound: true, bet: DEFAULT_BET, lang: 'ru', lines: 0 }, // lines: 0 = все линии слота
    slots: { nebesny: null, western: null, triton: null }, // id слота -> его версионированное игровое состояние
  };
}

let backend = null;
let state = defaults();
const listeners = new Set();

function merge(base, saved) {
  for (const k of Object.keys(saved || {})) {
    // Словари с произвольными ключами копируются целиком: merge() отбрасывает ключи, которых нет в defaults().
    if ((k === 'achievements' || k === 'achievementRewards' || k === 'gameSpins') && saved[k] && typeof saved[k] === 'object' && !Array.isArray(saved[k])) {
      base[k] = { ...saved[k] };
    } else if (k === 'slots' && saved[k] && typeof saved[k] === 'object' && !Array.isArray(saved[k])) {
      // Состояния слотов копируются целиком: иначе id, которого нет в defaults(), терялся бы при загрузке.
      base[k] = { ...base[k], ...saved[k] };
    } else if (base[k] && typeof base[k] === 'object' && !Array.isArray(base[k]) && typeof saved[k] === 'object') {
      merge(base[k], saved[k]);
    } else if (k in base) base[k] = saved[k];
  }
  return base;
}

function persist() {
  try {
    backend?.setItem(KEY, JSON.stringify(state));
  } catch {
    /* хранилище недоступно — играем без сохранения */
  }
  listeners.forEach((fn) => fn(state));
}

/** Загрузка сохранения. store — объект с getItem/setItem (по умолчанию localStorage). */
export function load(store) {
  // Браузер может запретить localStorage (встроенные окна, строгая приватность):
  // тогда само обращение к нему выбрасывает ошибку. Играем без сохранения.
  if (store === undefined) {
    try { store = globalThis.localStorage; } catch { store = null; }
  }
  backend = store || null;
  state = defaults();
  try {
    const raw = backend?.getItem(KEY);
    if (raw) merge(state, JSON.parse(raw));
    else {
      const legacyRaw = backend?.getItem(LEGACY_KEY);
      if (legacyRaw) {
        merge(state, JSON.parse(legacyRaw));
        try {
          backend.setItem(KEY, JSON.stringify(state));
          backend.removeItem?.(LEGACY_KEY);
        } catch {
          // При неудачном переносе старая запись остаётся нетронутой.
        }
      }
    }
  } catch {
    state = defaults();
  }
  return get();
}

/** Копия всего состояния только для чтения. */
export function get() {
  return structuredClone(state);
}

/** Включён ли звук — без копирования всего состояния (звук спрашивает это на каждый тон). */
export function isSoundOn() {
  return !!state?.settings?.sound;
}

export function getBalance() {
  return state.balance;
}

/** Копия сохранённого состояния конкретного слота или null. */
export function getSlotState(id) {
  if (typeof id !== 'string' || !id) throw new TypeError('bad slot id');
  return state.slots?.[id] ? structuredClone(state.slots[id]) : null;
}

/** Сохранить состояние слота с версией формата. */
export function saveSlotState(id, slotState) {
  if (typeof id !== 'string' || !id) throw new TypeError('bad slot id');
  if (!(id in state.slots)) throw new Error(`unknown slot id: ${id}`);
  if (!slotState || typeof slotState !== 'object' || !Number.isInteger(slotState.version)) {
    throw new TypeError('slot state requires an integer version');
  }
  state.slots ||= {};
  state.slots[id] = structuredClone(slotState);
  persist();
  return getSlotState(id);
}

/** Одной записью списать ставку, начислить выигрыш и сохранить исход со state. */
export function settleSlotSpin(id, bet, win, slotState) {
  if (typeof id !== 'string' || !id) throw new TypeError('bad slot id');
  if (!(id in state.slots)) throw new Error(`unknown slot id: ${id}`);
  if (!Number.isSafeInteger(bet) || bet < 0 || !Number.isSafeInteger(win) || win < 0) {
    throw new TypeError('bet and win must be non-negative safe integers');
  }
  if (!slotState || typeof slotState !== 'object' || !Number.isInteger(slotState.version)) {
    throw new TypeError('slot state requires an integer version');
  }
  if (state.balance < bet) return false;
  state.balance = state.balance - bet + win;
  state.slots ||= {};
  state.slots[id] = structuredClone(slotState);
  persist();
  return { balance: state.balance, slotState: getSlotState(id) };
}

/** Начислить выигрыш от отложенного spin только при совпадающем pending outcome. */
export function completeSlotSpin(id, outcomeId, win, slotState) {
  if (typeof id !== 'string' || !id) throw new TypeError('bad slot id');
  if (!(id in state.slots)) throw new Error(`unknown slot id: ${id}`);
  if (typeof outcomeId !== 'string' || !outcomeId) throw new TypeError('bad outcome id');
  if (!Number.isSafeInteger(win) || win < 0) throw new TypeError('win must be a non-negative safe integer');
  if (!slotState || typeof slotState !== 'object' || !Number.isInteger(slotState.version)) {
    throw new TypeError('slot state requires an integer version');
  }
  if (state.slots[id]?.pendingOutcome?.id !== outcomeId || state.slots[id]?.pendingOutcome?.payoutDeferred !== true) return false;
  state.balance += win;
  state.slots[id] = structuredClone(slotState);
  persist();
  return { balance: state.balance, slotState: getSlotState(id) };
}

/** Начислить монеты (выигрыш, бонус, покупка). */
export function addCoins(amount) {
  if (!Number.isFinite(amount) || amount < 0) throw new Error('bad amount');
  state.balance += Math.floor(amount);
  persist();
  return state.balance;
}

/** Списать монеты (ставка). Возвращает false, если не хватает. */
export function spendCoins(amount) {
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('bad amount');
  if (state.balance < amount) return false;
  state.balance -= Math.floor(amount);
  persist();
  return true;
}

/** Изменить прогресс/настройки (НЕ баланс). fn получает изменяемый черновик. */
export function update(fn) {
  const before = state.balance;
  fn(state);
  state.balance = before; // баланс меняется только через addCoins/spendCoins
  persist();
  return get();
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Для тестов и кнопки «начать заново». */
export function reset() {
  state = defaults();
  persist();
}
