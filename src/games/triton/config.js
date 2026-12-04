// Параметры слота «Глубины Тритона». Все числа экономики и механик — здесь.
import { NEBESNY_DEF } from '../nebesny/config.js';

export const TRITON_DEF = {
  id: 'triton',
  version: 1,
  reels: 5,
  rows: 3,
  minBet: 10,
  lines: NEBESNY_DEF.lines.map((line) => line.slice()),
  symbols: [
    { id: 'j', pays: [5, 20, 100] },
    { id: 'q', pays: [5, 20, 100] },
    { id: 'k', pays: [5, 25, 125] },
    { id: 'a', pays: [5, 25, 125] },
    { id: 'pearl', pays: [10, 50, 250] },
    { id: 'siren', hero: true, pays: [15, 75, 400] },
    { id: 'kraken', hero: true, pays: [20, 100, 750] },
    { id: 'triton', hero: true, pays: [25, 150, 1000] },
    { id: 'wave', wild: true, pays: [25, 150, 1000] },
    { id: 'shell', scatter: true },
  ],
  // Платные ленты: 2 веса жемчужины перенесены в J/Q для точной подстройки базы. Волна только на барабанах 2–4.
  reelWeights: [
    [17, 17, 14, 14, 12, 11, 8, 7, 0, 2],
    [17, 17, 14, 14, 12, 11, 7, 7, 7, 3],
    [17, 17, 14, 14, 12, 11, 7, 7, 7, 3],
    [17, 17, 14, 14, 12, 11, 7, 7, 7, 3],
    [17, 17, 14, 14, 12, 11, 8, 7, 0, 3],
  ],
  // Бонусные ленты усиливают старшие/геройские символы и волны; scatter остаётся редким.
  freeSpinReelWeights: [
    [3, 3, 12, 12, 16, 22, 8, 8, 0, 2],
    [3, 3, 12, 12, 16, 22, 8, 8, 12, 2],
    [3, 3, 12, 12, 16, 22, 8, 8, 12, 2],
    [3, 3, 12, 12, 16, 22, 8, 8, 12, 2],
    [3, 3, 12, 12, 16, 22, 8, 8, 0, 2],
  ],
  scatterPays: { 3: 2, 4: 10, 5: 50 },
  freeSpinsAward: 10,
  freeSpinsRetrigger: 10,
  maxWinMultiplier: 5000,
  auraMax: 100,
  // Понижено с 2 по решению владельца: так частота Кракена опускается до примерно 1/150,
  // а его вклад в RTP уходит под потолок 7 п.п. (6,17 вместо 7,27). Падение общего RTP
  // от этого скомпенсировано повышенным приростом ауры Тритона и Сирены ниже.
  auraMaxChance: 1.1,
  auraChanceScale: 10000,
  auraGain: { 3: 5, 4: 10, 5: 20 },
  auraGainByHero: {
    // Подобрано прогоном на 10 млн спинов (seed 31249) вместе с auraMaxChance 1.1
    // и новой механикой Сирены: итоговый RTP 95,41%.
    triton: { 3: 8.5, 4: 17, 5: 34 },
    // Понижено с 4/9/18: прокруты Сирены теперь оплачиваются каждый.
    // Калибровка (seed 31249): 4/9/18 давало RTP 99,7%, 2/4,5/9 — 96,9%.
    siren: { 3: 1.8, 4: 4, 5: 8 },
    kraken: { 3: 5.5, 4: 9.9, 5: 19.8 },
  },
  freeSpinAuraMultiplier: 1,
  heroOrder: ['triton', 'siren', 'kraken'],
  tritonActionCells: { min: 2, max: 4 },
  krakenActionReels: { eligible: [1, 2, 3], countWeights: [93, 7] },
  krakenMultipliers: [2, 3, 5],
  krakenMultiplierWeights: [75, 21, 4],
  // Песня Сирены — hold-and-respin: ячейки с Сиреной залипают, остальные крутятся заново,
  // каждый прокрут оплачивается отдельно. sirenResetOnNew: новая Сирена возвращает счётчик.
  // ВРЕМЕННО: 2 прокрута без сброса счётчика. Сброс («новая Сирена возвращает счётчик»)
  // не держится в коридоре RTP, пока Сирена платит по линиям до ×400: цепочка кормит сама себя
  // (замерено: 3 прокрута со сбросом дают RTP 1226%). Ждёт решения владельца.
  sirenRespins: 2,
  sirenResetOnNew: false,
  sirenRespinUsesBonusReels: false,
  sirenMaxRespins: 40, // предохранитель: цепочка не может длиться бесконечно
};

export const TRITON_SYMBOLS = Object.freeze(
  Object.fromEntries(TRITON_DEF.symbols.map((symbol, index) => [symbol.id, index])),
);
