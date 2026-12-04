import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as storage from '../src/core/storage.js';
import * as bonuses from '../src/core/bonuses.js';
import { checkAchievements } from '../src/core/achievements.js';
import { ACHIEVEMENT_REWARDS } from '../src/core/config.js';
import { clampBet, MIN_BET, STARTING_BALANCE, PRODUCTS } from '../src/core/config.js';
import { memStore } from './memstore.js';
import { cleanupSlotTimersOnUnmount } from '../src/games/slot/game.js';

const DAY = 86400000;
const t0 = new Date(2026, 10, 23, 12).getTime();

beforeEach(() => storage.load(memStore()));

describe('баланс', () => {
  it('стартовый баланс 2000', () => expect(storage.getBalance()).toBe(STARTING_BALANCE));
  it('нельзя потратить больше, чем есть', () => {
    expect(storage.spendCoins(5000)).toBe(false);
    expect(storage.getBalance()).toBe(2000);
  });
  it('update не может изменить баланс', () => {
    storage.update((s) => { s.balance = 999999; });
    expect(storage.getBalance()).toBe(2000);
  });
  it('сохранение переживает перезапуск', () => {
    const store = memStore();
    storage.load(store);
    storage.spendCoins(100);
    storage.load(store);
    expect(storage.getBalance()).toBe(1900);
  });
});

describe('атомарное сохранение spin Triton', () => {
  it('одной записью списывает ставку, начисляет выигрыш и сохраняет state с версией', () => {
    const base = memStore();
    let writes = 0;
    const store = {
      getItem: (key) => base.getItem(key),
      setItem: (key, value) => { writes++; base.setItem(key, value); },
      removeItem: (key) => base.removeItem(key),
    };
    storage.load(store);

    const slotState = { version: 1, pendingOutcome: { id: 'spin-1', totalWin: 37 } };
    const result = storage.settleSlotSpin('triton', 10, 37, slotState);

    expect(writes).toBe(1);
    expect(result.balance).toBe(STARTING_BALANCE - 10 + 37);
    expect(storage.getSlotState('triton')).toEqual(slotState);
    storage.load(store);
    expect(storage.getBalance()).toBe(STARTING_BALANCE - 10 + 37);
    expect(storage.getSlotState('triton')).toEqual(slotState);
  });

  it('откладывает выигрыш до завершения анимации и зачисляет его ровно один раз', () => {
    const base = memStore();
    let writes = 0;
    const store = {
      getItem: (key) => base.getItem(key),
      setItem: (key, value) => { writes++; base.setItem(key, value); },
      removeItem: (key) => base.removeItem(key),
    };
    storage.load(store);

    const pending = {
      version: 1,
      aura: { triton: { value: 50 } },
      pendingOutcome: { id: 'deferred-1', payoutDeferred: true, nextSlotState: { version: 1, aura: { triton: { value: 75 } } } },
    };
    const started = storage.settleSlotSpin('triton', 10, 0, pending);
    expect(started.balance).toBe(STARTING_BALANCE - 10);
    expect(storage.getBalance()).toBe(STARTING_BALANCE - 10);
    expect(storage.getSlotState('triton').aura.triton.value).toBe(50);
    storage.load(store);
    expect(storage.getBalance()).toBe(STARTING_BALANCE - 10);
    expect(storage.getSlotState('triton').pendingOutcome).toEqual(pending.pendingOutcome);
    expect(storage.getSlotState('triton').aura.triton.value).toBe(50);

    const finalState = { version: 1, aura: { triton: { value: 75 } }, pendingOutcome: null };
    const completed = storage.completeSlotSpin('triton', 'deferred-1', 37, finalState);
    expect(completed.balance).toBe(STARTING_BALANCE - 10 + 37);
    expect(storage.getSlotState('triton')).toEqual(finalState);
    const writesAfterComplete = writes;
    storage.load(store);
    expect(storage.completeSlotSpin('triton', 'deferred-1', 37, finalState)).toBe(false);
    expect(writes).toBe(writesAfterComplete);
    expect(storage.getBalance()).toBe(STARTING_BALANCE - 10 + 37);
  });

  it('отклоняет ставку выше баланса без записи и без изменения state', () => {
    const store = memStore();
    storage.load(store);
    expect(storage.settleSlotSpin('triton', STARTING_BALANCE + 1, 500, { version: 1 })).toBe(false);
    expect(storage.getBalance()).toBe(STARTING_BALANCE);
    expect(storage.getSlotState('triton')).toBeNull();
  });

  it('добавляет слот в старое сохранение, не теряя остальные поля', () => {
    const store = memStore();
    store.setItem('rich_jack_save_v1', JSON.stringify({
      balance: 321,
      stats: { spins: 12, totalBet: 345, totalWon: 678, biggestWin: 90 },
      achievements: { custom_achievement: '2026-11-28T12:00:00.000Z' },
      daily: { lastDate: '2026-11-27', streak: 6 },
      settings: { sound: false, bet: 40, lang: 'en', lines: 10 },
    }));
    storage.load(store);
    storage.settleSlotSpin('triton', 10, 7, { version: 1, aura: { triton: { value: 5, avgBet: 10 } } });

    const saved = JSON.parse(store.getItem('rich_jack_save_v1'));
    expect(saved.balance).toBe(318);
    expect(saved.stats).toMatchObject({ spins: 12, totalBet: 345, totalWon: 678, biggestWin: 90 });
    expect(saved.achievements).toEqual({ custom_achievement: '2026-11-28T12:00:00.000Z' });
    expect(saved.daily).toMatchObject({ lastDate: '2026-11-27', streak: 6 });
    expect(saved.settings).toMatchObject({ sound: false, bet: 40, lang: 'en', lines: 10 });
    expect(saved.slots.triton).toMatchObject({ version: 1, aura: { triton: { value: 5, avgBet: 10 } } });
  });
});

describe('миграция старого сохранения', () => {
  it('переносит старый ключ в актуальный и удаляет его после записи', () => {
    const store = memStore();
    store.setItem('nebesny_kush_save_v1', JSON.stringify({
      balance: 1234,
      achievements: { first_spin: '2026-11-27T12:00:00.000Z' },
      daily: { lastDate: '2026-11-27', streak: 4 },
    }));

    storage.load(store);

    expect(storage.getBalance()).toBe(1234);
    expect(storage.get().achievements.first_spin).toBe('2026-11-27T12:00:00.000Z');
    expect(storage.get().daily.streak).toBe(4);
    expect(store.getItem('rich_jack_save_v1')).not.toBeNull();
    expect(store.getItem('nebesny_kush_save_v1')).toBeNull();
  });

  it('оставляет актуальное сохранение главным, если присутствуют оба ключа', () => {
    const store = memStore();
    store.setItem('rich_jack_save_v1', JSON.stringify({ balance: 800, achievements: { big_win: 'now' } }));
    store.setItem('nebesny_kush_save_v1', JSON.stringify({ balance: 1234, achievements: { first_spin: 'old' } }));

    storage.load(store);

    expect(storage.getBalance()).toBe(800);
    expect(storage.get().achievements).toEqual({ big_win: 'now' });
    expect(store.getItem('nebesny_kush_save_v1')).not.toBeNull();
  });
});

describe('ставка (общая панель)', () => {
  it('минимум 10, максимум = баланс', () => {
    expect(clampBet(1, 2000)).toBe(MIN_BET);
    expect(clampBet(5, 2000)).toBe(10);
    expect(clampBet(50, 2000)).toBe(50);
    expect(clampBet(99999, 2000)).toBe(2000); // не больше баланса
  });
  it('минимальная ставка равна 10', () => expect(MIN_BET).toBe(10));
  it('при балансе ниже минимума максимум не опускается ниже 10', () => {
    expect(clampBet(50, 3)).toBe(MIN_BET);
  });
});

describe('ежедневный бонус', () => {
  it('серия 500..1500, с 8-го дня 1000, сброс при пропуске', () => {
    const got = [];
    for (let d = 0; d < 9; d++) got.push(bonuses.claimDaily(t0 + d * DAY).amount);
    expect(got).toEqual([500, 600, 700, 800, 1000, 1200, 1500, 1000, 1000]);
    expect(bonuses.claimDaily(t0 + 8 * DAY)).toBeNull(); // второй раз в тот же день
    expect(bonuses.claimDaily(t0 + 10 * DAY).amount).toBe(500); // пропустил день
  });
});

describe('спасательный бонус', () => {
  it('только при балансе ниже минимальной ставки и раз в 4 часа', () => {
    expect(bonuses.rescueStatus(t0).needed).toBe(false);
    storage.spendCoins(2000); // баланс 0 — ниже минимальной ставки
    expect(bonuses.claimRescue(t0)).toBe(200);
    storage.spendCoins(200);
    expect(bonuses.claimRescue(t0 + 3 * 3600000)).toBe(0);
    expect(bonuses.claimRescue(t0 + 4 * 3600000)).toBe(200);
  });
});

describe('видео за награду', () => {
  it('100 монет, максимум 10 в день', () => {
    let sum = 0;
    for (let i = 0; i < 12; i++) sum += bonuses.claimRewarded(t0);
    expect(sum).toBe(1000);
    expect(bonuses.claimRewarded(t0 + DAY)).toBe(100);
  });
});

describe('достижения (без уровней)', () => {
  it('первое вращение и крупный выигрыш', () => {
    storage.update((s) => { s.stats.spins = 1; });
    const fresh = checkAchievements({ win: 500, bet: 10 });
    expect(fresh).toContain('first_spin');
    expect(fresh).toContain('big_win'); // 500 >= 10×20
  });

  it('полученное достижение сохраняется после перезагрузки хранилища', () => {
    const store = memStore();
    storage.load(store);
    storage.update((s) => { s.stats.spins = 1; });
    checkAchievements({ bet: 10 });

    storage.load(store);

    expect(storage.get().achievements).toHaveProperty('first_spin');
  });
});

describe('монеты за награды', () => {
  it('за новую награду монеты начисляются один раз', () => {
    storage.update((s) => { s.stats.spins = 1; });
    const before = storage.getBalance();
    expect(checkAchievements({ bet: 10, win: 0 })).toContain('first_spin');
    expect(storage.getBalance()).toBe(before + ACHIEVEMENT_REWARDS.first_spin);
    expect(checkAchievements({ bet: 10, win: 0 })).not.toContain('first_spin');
    expect(storage.getBalance()).toBe(before + ACHIEVEMENT_REWARDS.first_spin);
  });

  it('награда, полученная до появления монет, оплачивается один раз', () => {
    storage.update((s) => { s.achievements.spins_100 = 'old'; s.stats.spins = 100; });
    const before = storage.getBalance();
    const ids = checkAchievements(null);
    expect(ids).toContain('spins_100');
    expect(storage.getBalance()).toBeGreaterThanOrEqual(before + ACHIEVEMENT_REWARDS.spins_100);
    const after = storage.getBalance();
    checkAchievements(null);
    expect(storage.getBalance()).toBe(after);
  });

  it('свои награды слота: бонус и крупный выигрыш засчитываются только в своём слоте', () => {
    const ids = checkAchievements({ gameId: 'western', bet: 10, win: 300, bonusTriggered: true });
    expect(ids).toContain('western_bonus');
    expect(ids).toContain('western_big');
    expect(ids).not.toContain('nebesny_bonus');
    expect(ids).not.toContain('triton_big');
  });

  it('герои Тритона и 100 вращений в слоте', () => {
    storage.update((s) => { s.stats.gameSpins = { triton: 100 }; });
    const ids = checkAchievements({ gameId: 'triton', bet: 10, win: 0, hero: 'kraken' });
    expect(ids).toContain('triton_hero_kraken');
    expect(ids).toContain('triton_spins_100');
    expect(ids).not.toContain('triton_hero_siren');
  });

  it('счётчик вращений по слотам и оплаченные награды переживают перезагрузку', () => {
    const store = memStore();
    storage.load(store);
    storage.update((s) => { s.stats.gameSpins.nebesny = 7; s.stats.spins = 1; });
    checkAchievements({ bet: 10 });
    storage.load(store);
    expect(storage.get().stats.gameSpins.nebesny).toBe(7);
    expect(storage.get().achievementRewards).toHaveProperty('first_spin');
  });
});

describe('переключение слота во время вращения', () => {
  afterEach(() => vi.useRealTimers());

  it('не отменяет таймеры незавершённого раунда при unmount', () => {
    vi.useFakeTimers();
    const timers = new Set();
    let completed = false;
    let timer;
    timer = setTimeout(() => {
      timers.delete(timer);
      completed = true;
    }, 50);
    timers.add(timer);

    cleanupSlotTimersOnUnmount(timers, true);
    expect(timers.size).toBe(1);
    vi.advanceTimersByTime(50);

    expect(completed).toBe(true);
    expect(timers.size).toBe(0);
  });

  it('очищает временные таймеры, если активного раунда нет', () => {
    vi.useFakeTimers();
    const timers = new Set();
    let completed = false;
    const timer = setTimeout(() => { completed = true; }, 50);
    timers.add(timer);

    cleanupSlotTimersOnUnmount(timers, false);
    vi.advanceTimersByTime(50);

    expect(completed).toBe(false);
    expect(timers.size).toBe(0);
  });
});

describe('правила Google Play', () => {
  it('в пакетах нет слова «кэш», монеты целые', () => {
    PRODUCTS.forEach((p) => {
      expect(Number.isInteger(p.coins)).toBe(true);
      expect(JSON.stringify(p).toLowerCase()).not.toMatch(/кэш|cash/);
    });
  });
});

describe('состояния слотов в сохранении', () => {
  it('сохраняет состояние слота, которого нет в defaults(), и не теряет известные id', () => {
    const store = memStore();
    store.setItem('rich_jack_save_v1', JSON.stringify({
      balance: 999,
      slots: {
        triton: { version: 1, aura: {}, freeSpins: null, pendingOutcome: null },
        atlantis: { version: 1, marker: 'будущий слот' },
      },
    }));

    storage.load(store);

    const slots = storage.get().slots;
    expect(slots.atlantis).toEqual({ version: 1, marker: 'будущий слот' });
    expect(slots.triton).toMatchObject({ version: 1 });
    // известные id остаются на месте, иначе settleSlotSpin отказал бы с unknown slot id
    expect(Object.keys(slots)).toEqual(expect.arrayContaining(['nebesny', 'western', 'triton']));
  });

  it('старое сохранение без slots загружается без потери баланса', () => {
    const store = memStore();
    store.setItem('rich_jack_save_v1', JSON.stringify({ balance: 1500, achievements: { first_spin: 'x' } }));
    storage.load(store);
    expect(storage.getBalance()).toBe(1500);
    expect(storage.getSlotState('triton')).toBeNull();
  });
});
