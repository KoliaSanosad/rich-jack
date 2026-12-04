// Достижения (без уровней) и монеты за них. Тексты названий/описаний — в src/i18n,
// суммы наград — в src/core/config.js (ACHIEVEMENT_REWARDS).
import * as storage from './storage.js';
import { ACHIEVEMENT_REWARDS, ACHIEVEMENT_BIG_WIN_X } from './config.js';

// group — раздел в окне наград: 'common' или id слота.
// test(state, event) — event это сводка последнего раунда
// ({ gameId, win, bet, freeSpinsTriggered, bonusTriggered, wild5, hero }) или null.
const spinsAt = (n) => (s) => s.stats.spins >= n;
const gameSpinsAt = (id, n) => (s) => (s.stats.gameSpins?.[id] || 0) >= n;
const bigWin = (e) => e && e.bet > 0 && e.win >= e.bet * ACHIEVEMENT_BIG_WIN_X;

const COMMON = [
  { id: 'first_spin', test: spinsAt(1) },
  { id: 'spins_10', test: spinsAt(10) },
  { id: 'spins_50', test: spinsAt(50) },
  { id: 'spins_100', test: spinsAt(100) },
  { id: 'spins_250', test: spinsAt(250) },
  { id: 'spins_500', test: spinsAt(500) },
  { id: 'spins_1000', test: spinsAt(1000) },
  { id: 'spins_2500', test: spinsAt(2500) },
  { id: 'spins_5000', test: spinsAt(5000) },
  { id: 'free_spins', test: (s, e) => e?.freeSpinsTriggered },
  { id: 'big_win', test: (s, e) => bigWin(e) },
  { id: 'wild5', test: (s, e) => e?.wild5 },
  { id: 'rich_10k', test: (s) => s.balance >= 10000 },
  { id: 'rich_100k', test: (s) => s.balance >= 100000 },
  { id: 'daily_7', test: (s) => s.daily.streak >= 7 },
].map((a) => ({ ...a, group: 'common' }));

// Свои награды каждого слота: 100 вращений, бонусная игра, крупный выигрыш.
const perGame = (id) => [
  { id: `${id}_spins_100`, test: gameSpinsAt(id, 100) },
  { id: `${id}_bonus`, test: (s, e) => e?.gameId === id && (e.freeSpinsTriggered || e.bonusTriggered) },
  { id: `${id}_big`, test: (s, e) => e?.gameId === id && bigWin(e) },
].map((a) => ({ ...a, group: id }));

const TRITON_HEROES = ['triton', 'siren', 'kraken'].map((hero) => ({
  id: `triton_hero_${hero}`,
  group: 'triton',
  test: (s, e) => e?.gameId === 'triton' && e.hero === hero,
}));

export const ACHIEVEMENT_GROUPS = ['common', 'nebesny', 'western', 'triton'];

export const ACHIEVEMENTS = [
  ...COMMON,
  ...perGame('nebesny'),
  ...perGame('western'),
  ...perGame('triton'),
  ...TRITON_HEROES,
].map((a) => ({ ...a, reward: ACHIEVEMENT_REWARDS[a.id] || 0 }));

const BY_ID = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));

export function achievementReward(id) {
  return BY_ID.get(id)?.reward || 0;
}

/**
 * Проверить достижения и выдать монеты. event — сводка последнего раунда (или null).
 * Новые награды отмечаются и оплачиваются; полученные раньше, но ещё не оплаченные
 * (до появления монет за награды) — оплачиваются один раз.
 * Возвращает id наград, за которые сейчас начислены монеты или которые только что получены.
 */
export function checkAchievements(event, now = Date.now()) {
  const st = storage.get();
  const fresh = ACHIEVEMENTS.filter((a) => !st.achievements[a.id] && a.test(st, event));
  if (fresh.length) {
    storage.update((s) => fresh.forEach((a) => { s.achievements[a.id] = now; }));
  }
  const after = storage.get();
  const unpaid = ACHIEVEMENTS.filter((a) => after.achievements[a.id] && !after.achievementRewards?.[a.id]);
  const total = unpaid.reduce((sum, a) => sum + a.reward, 0);
  if (unpaid.length) {
    storage.update((s) => {
      s.achievementRewards = s.achievementRewards || {};
      unpaid.forEach((a) => { s.achievementRewards[a.id] = now; });
    });
    if (total > 0) storage.addCoins(total);
  }
  const ids = new Set([...fresh.map((a) => a.id), ...unpaid.map((a) => a.id)]);
  return [...ids];
}
