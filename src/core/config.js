// ВСЯ ЭКОНОМИКА — ТОЛЬКО ЗДЕСЬ.
// Монеты виртуальные: их нельзя вывести, обменять на деньги/призы или передать.

export const STARTING_BALANCE = 2000;

// Ежедневный бонус: дни 1–7 серии. С 8-го дня — фиксированно DAILY_BONUS_AFTER.
// Пропуск дня — серия начинается заново.
export const DAILY_BONUS = [500, 600, 700, 800, 1000, 1200, 1500];
export const DAILY_BONUS_AFTER = 1000;

// Спасательный бонус: когда баланс ниже минимальной ставки, раз в 4 часа.
export const RESCUE_BONUS = 200;
export const RESCUE_COOLDOWN_MS = 4 * 60 * 60 * 1000; // 4 часа

// Ставки. Одна общая ставка (сумма монет) на все игры.
// Минимум 10, максимум = весь текущий баланс.
export const MIN_BET = 10;
export const BET_STEP = 10; // шаг кнопок «−» и «+»
export const DEFAULT_BET = 50;

/** Привести ставку к допустимому диапазону [MIN_BET, balance]. */
export function clampBet(bet, balance) {
  const max = Math.max(MIN_BET, Math.floor(balance));
  return Math.max(MIN_BET, Math.min(max, Math.floor(bet || MIN_BET)));
}

// Реклама (только в приложении)
export const REWARDED_VIDEO_COINS = 100;
export const REWARDED_VIDEO_MAX_PER_DAY = 10;
export const INTERSTITIAL_MIN_INTERVAL_MS = 4 * 60 * 1000; // 4 минуты

// Пакеты (только в приложении, Google Play Billing). Цена здесь — для справки,
// в приложении показывается цена из Google Play.
// tag — ключ текста метки в src/i18n (пустая строка — без метки).
export const PRODUCTS = [
  { id: 'coins_1000', coins: 1000, price: '$2.99', tag: '' },
  { id: 'coins_2500', coins: 2500, price: '$4.99', tag: 'shop_tag_bonus50' },
  { id: 'coins_6000', coins: 6000, price: '$9.99', tag: 'shop_tag_popular' },
  { id: 'coins_15000', coins: 15000, price: '$19.99', tag: 'shop_tag_best' },
  { id: 'no_ads', coins: 0, price: '$2.99', tag: '', noAds: true },
];

// Награды за достижения: монеты, начисляются один раз в момент получения награды.
// Награды, полученные до появления монет за них, оплачиваются один раз при следующей проверке.
export const ACHIEVEMENT_REWARDS = {
  // общие: лесенка за число вращений во всех слотах
  first_spin: 100,
  spins_10: 150,
  spins_50: 300,
  spins_100: 500,
  spins_250: 800,
  spins_500: 1200,
  spins_1000: 2000,
  spins_2500: 4000,
  spins_5000: 7500,
  // общие: события
  free_spins: 500,
  big_win: 700,
  wild5: 1000,
  rich_10k: 1000,
  rich_100k: 5000,
  daily_7: 1500,
  // свои награды каждого слота
  nebesny_spins_100: 400,
  nebesny_bonus: 500,
  nebesny_big: 700,
  western_spins_100: 400,
  western_bonus: 500,
  western_big: 700,
  triton_spins_100: 400,
  triton_bonus: 500,
  triton_big: 700,
  triton_hero_triton: 400,
  triton_hero_siren: 400,
  triton_hero_kraken: 600,
};
// Множитель ставки для наград «крупный выигрыш» (общей и в каждом слоте).
export const ACHIEVEMENT_BIG_WIN_X = 20;

// TEMP: сумма кнопки пополнения в настройках (только сайт, для теста). Удалить вместе с кнопкой.
export const TEMP_TOPUP = 100000;

// Автопрокрутка: число прокрутов (2–100).
export const AUTOSPIN = { presets: [10, 25, 50, 100], min: 2, max: 100 };

// Пороги спецэффектов (во сколько раз выигрыш больше ставки).
export const WIN_TIERS = { win: 1.01, big: 15, mega: 50, epic: 100 };

// Целевой RTP слотов.
export const TARGET_RTP = 0.95;
