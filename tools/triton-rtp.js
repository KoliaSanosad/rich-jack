// Отдельная RTP-симуляция Triton; существующие слоты и tools/rtp.js не затрагиваются.
// Запуск: npm run rtp:triton -- [спины] [seed] [множитель] [спины-стратега]
import { pathToFileURL } from 'node:url';
import { TRITON_DEF as def } from '../src/games/triton/config.js';
import { completeOutcome, createInitialState, evaluateGrid, spin } from '../src/games/triton/engine.js';

const HEROES = def.heroOrder;
const UINT32_RANGE = 0x100000000;

export function createSeededRng(seed) {
  let state = Number(seed) >>> 0;
  const nextUint32 = () => {
    state = (state + 0x9e3779b9) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 16), 0x21f0aaad);
    value = Math.imul(value ^ (value >>> 15), 0x735a2d97);
    return (value ^ (value >>> 15)) >>> 0;
  };
  const int = (n) => {
    if (!Number.isInteger(n) || n < 1 || n > UINT32_RANGE) throw new RangeError('rng.int: n вне диапазона');
    const limit = Math.floor(UINT32_RANGE / n) * n;
    let value;
    do { value = nextUint32(); } while (value >= limit);
    return value % n;
  };
  return {
    int,
    weighted(weights, total) {
      if (!Array.isArray(weights) || !Number.isInteger(total) || total < 1
        || weights.some((weight) => !Number.isInteger(weight) || weight < 0)
        || weights.reduce((sum, weight) => sum + weight, 0) !== total) {
        throw new RangeError('rng.weighted: некорректные веса');
      }
      let roll = int(total);
      for (let index = 0; index < weights.length; index++) {
        roll -= weights[index];
        if (roll < 0) return index;
      }
      throw new Error('rng.weighted: недостижимый исход');
    },
  };
}

function heroLineDelta(hero, beforeState, outcome, baseline, finalGrid) {
  if (!hero) return 0;
  const averageBet = beforeState.aura[hero.id].avgBet;
  const betFactor = Math.min(outcome.bet, averageBet) / outcome.bet;
  if (hero.id === 'siren') {
    // Песня Сирены — надбавка из оплачиваемых прокрутов. Выигрыш запускающего поля
    // и его раковины уже учтены в базе, поэтому дельта scatter тут нулевая.
    const respinTotal = (hero.action.steps || []).reduce((sum, step) => sum + step.lineTotal, 0);
    return respinTotal * betFactor;
  }
  const final = evaluateGrid(finalGrid, outcome.bet);
  const transformed = hero.id === 'kraken'
    ? final.lineTotal * hero.action.multiplier
    : final.lineTotal;
  const lineDelta = Math.max(0, transformed - baseline.lineTotal) * betFactor;
  return lineDelta + final.scatter.amount - baseline.scatter.amount;
}

function emptyHeroes() {
  return Object.fromEntries(HEROES.map((id) => [id, { triggers: 0, delta: 0, paidDelta: 0, freeDelta: 0 }]));
}

/**
 * Симулирует фиксированную ставку либо «хитрый» всплеск ставки на гарантированном герое.
 * Доходность героя — добавка/потеря против того же исходного поля без действия героя;
 * выплаты приводятся к реально сыгранной общей ставке.
 */
export function simulateTriton({ paidSpins = 100_000, seed = 0x7a11, strategy = 'fixed', spikeMultiplier = 1000, initialState = null } = {}) {
  if (!Number.isSafeInteger(paidSpins) || paidSpins < 1) throw new RangeError('paidSpins должен быть положительным целым числом');
  if (!['fixed', 'aura-spike'].includes(strategy)) throw new RangeError(`Неизвестная стратегия: ${strategy}`);
  if (!Number.isSafeInteger(spikeMultiplier) || spikeMultiplier < 1) throw new RangeError('spikeMultiplier должен быть целым числом не меньше 1');

  const rng = createSeededRng(seed);
  let state = initialState ? structuredClone(initialState) : createInitialState();
  let paidWager = 0;
  let paidWins = 0;
  let freeWins = 0;
  let basePaid = 0;
  let baseFree = 0;
  let basePaidLines = 0;
  let baseFreeLines = 0;
  let basePaidScatter = 0;
  let baseFreeScatter = 0;
  let heroDeltaPaid = 0;
  let heroDeltaFree = 0;
  let adjustmentPaid = 0;
  let adjustmentFree = 0;
  let paidHits = 0;
  let freeHits = 0;
  let freeSpins = 0;
  let bonusStarts = 0;
  let completedBonuses = 0;
  let bonusMultiplierSum = 0;
  let bonusWin = null;
  let maxSingleWin = 0;
  let maxSingleMultiplier = 0;
  let maxSingleBet = 0;
  let maxBonusWin = 0;
  let maxBonusMultiplier = 0;
  let maxBonusTriggerBet = 0;
  let highBetSpins = 0;
  let totalSpins = 0;
  const heroes = emptyHeroes();
  let sessionWagerSum = 0;
  let sessionWinSum = 0;
  let sessionWagerSquared = 0;
  let sessionWagerWin = 0;
  let sessionWinSquared = 0;

  const recordSpin = (outcome, beforeState) => {
    const isFree = outcome.freeSpin;
    const baseline = evaluateGrid(outcome.baseGrid, outcome.bet);
    const heroDelta = heroLineDelta(outcome.hero, beforeState, outcome, baseline, outcome.grid);
    const noHeroGross = baseline.total;
    const adjustment = outcome.totalWin - noHeroGross - heroDelta;
    totalSpins++;
    if (outcome.totalWin > 0) isFree ? freeHits++ : paidHits++;
    if (outcome.totalWin > maxSingleWin) {
      maxSingleWin = outcome.totalWin;
      maxSingleMultiplier = outcome.totalWin / outcome.bet;
      maxSingleBet = outcome.bet;
    }
    if (isFree) {
      freeSpins++;
      freeWins += outcome.totalWin;
      baseFree += noHeroGross;
      baseFreeLines += baseline.lineTotal;
      baseFreeScatter += baseline.scatter.amount;
      heroDeltaFree += heroDelta;
      adjustmentFree += adjustment;
      if (bonusWin !== null) bonusWin += outcome.totalWin;
    } else {
      paidWins += outcome.totalWin;
      basePaid += noHeroGross;
      basePaidLines += baseline.lineTotal;
      basePaidScatter += baseline.scatter.amount;
      heroDeltaPaid += heroDelta;
      adjustmentPaid += adjustment;
      if (outcome.hero) heroes[outcome.hero.id].triggers++;
    }
    if (outcome.hero) {
      const entry = heroes[outcome.hero.id];
      if (isFree) entry.triggers++;
      entry.delta += heroDelta;
      if (isFree) entry.freeDelta += heroDelta;
      else entry.paidDelta += heroDelta;
    }
  };

  const playSpin = (wager) => {
    const beforeState = state;
    const outcome = spin(rng, wager, beforeState);
    recordSpin(outcome, beforeState);
    state = completeOutcome(outcome.nextState, outcome.id);
    return outcome;
  };

  const spikeThreshold = Math.ceil(def.auraMax * 0.5);
  for (let index = 0; index < paidSpins; index++) {
    const readyHero = HEROES.some((id) => state.aura[id].value >= spikeThreshold);
    const wager = def.minBet * (strategy === 'aura-spike' && readyHero ? spikeMultiplier : 1);
    if (!Number.isSafeInteger(wager)) throw new RangeError('Выбранная ставка превышает безопасный диапазон');
    if (wager > def.minBet) highBetSpins++;
    paidWager += wager;
    let sessionWin = 0;
    let outcome = playSpin(wager);
    sessionWin += outcome.totalWin;
    if (outcome.nextState.freeSpins) {
      bonusStarts++;
      bonusWin = outcome.totalWin;
      while (state.freeSpins) {
        const freeOutcome = playSpin(state.freeSpins.triggerBet);
        sessionWin += freeOutcome.totalWin;
        if (!state.freeSpins) {
          if (bonusWin > maxBonusWin) {
            maxBonusWin = bonusWin;
            maxBonusMultiplier = bonusWin / wager;
            maxBonusTriggerBet = wager;
          }
          completedBonuses++;
          bonusMultiplierSum += bonusWin / wager;
          bonusWin = null;
        }
      }
    }
    sessionWagerSum += wager;
    sessionWinSum += sessionWin;
    sessionWagerSquared += wager * wager;
    sessionWagerWin += wager * sessionWin;
    sessionWinSquared += sessionWin * sessionWin;
  }

  const actualTotal = paidWins + freeWins;
  const totalRtp = actualTotal / paidWager;
  const residualSquares = Math.max(0, sessionWinSquared - 2 * totalRtp * sessionWagerWin + totalRtp * totalRtp * sessionWagerSquared);
  const meanWager = sessionWagerSum / paidSpins;
  const standardError = paidSpins > 1
    ? Math.sqrt(residualSquares / (paidSpins - 1) / paidSpins) / meanWager
    : 0;
  const heroRtp = Object.fromEntries(HEROES.map((id) => [id, {
    triggers: heroes[id].triggers,
    frequency: totalSpins ? heroes[id].triggers / totalSpins : 0,
    delta: heroes[id].delta,
    paidDelta: heroes[id].paidDelta,
    freeDelta: heroes[id].freeDelta,
    rtpPp: heroes[id].delta / paidWager,
  }]));
  const decompositionError = actualTotal - (
    basePaid + baseFree + heroDeltaPaid + heroDeltaFree + adjustmentPaid + adjustmentFree
  );
  return {
    strategy,
    spikeThreshold,
    spikeMultiplier,
    paidSpins,
    freeSpins,
    totalSpins,
    paidWager,
    averagePaidBet: meanWager,
    highBetSpins,
    bonusStarts,
    bonusFrequency: bonusStarts / paidSpins,
    freeSpinsPerBonus: bonusStarts ? freeSpins / bonusStarts : 0,
    completedBonuses,
    averageBonusMultiplier: completedBonuses ? bonusMultiplierSum / completedBonuses : 0,
    paidHitRate: paidHits / paidSpins,
    freeHitRate: freeSpins ? freeHits / freeSpins : 0,
    paidWins,
    freeWins,
    basePaid,
    baseFree,
    basePaidLines,
    baseFreeLines,
    basePaidScatter,
    baseFreeScatter,
    heroDeltaPaid,
    heroDeltaFree,
    adjustmentPaid,
    adjustmentFree,
    paidRtp: paidWins / paidWager,
    freeRtp: freeWins / paidWager,
    totalRtp,
    noHeroBaseRtp: (basePaid + baseFree) / paidWager,
    heroRtp,
    capAndRoundingRtp: (adjustmentPaid + adjustmentFree) / paidWager,
    decompositionError,
    standardError,
    confidence95: 1.96 * standardError,
    maxSingleWin,
    maxSingleMultiplier,
    maxSingleBet,
    maxBonusWin,
    maxBonusMultiplier,
    maxBonusTriggerBet,
  };
}

const percent = (value) => `${(value * 100).toFixed(3)}%`;

export function printReport(result, label) {
  console.log(`\n=== Triton — ${label} ===`);
  if (result.strategy === 'aura-spike') console.log(`Порог повышения ставки: аура ≥ ${result.spikeThreshold}, ×${result.spikeMultiplier} к минимуму`);
  console.log(`Платных спинов: ${result.paidSpins.toLocaleString('ru')} | бесплатных: ${result.freeSpins.toLocaleString('ru')}`);
  console.log(`RTP оплаченных раундов: ${percent(result.paidRtp)}`);
  console.log(`Вклад бесплатных вращений: ${percent(result.freeRtp)}`);
  console.log(`Итоговый RTP: ${percent(result.totalRtp)} ± ${percent(result.confidence95)} (95% ДИ, приближение)`);
  console.log(`База без героя: paid ${percent((result.basePaidLines + result.basePaidScatter) / result.paidWager)} (линии ${percent(result.basePaidLines / result.paidWager)}), free ${percent(result.baseFree / result.paidWager)} (линии ${percent(result.baseFreeLines / result.paidWager)})`);
  console.log(`Cap/округление: ${percent(result.capAndRoundingRtp)}`);
  console.log(`Хитрейт paid/free: ${percent(result.paidHitRate)} / ${percent(result.freeHitRate)}`);
  console.log(`Бонус: ${result.bonusStarts} запусков (${percent(result.bonusFrequency)} платных раундов), ${result.freeSpinsPerBonus.toFixed(2)} FS на запуск; средняя выплата ${result.averageBonusMultiplier.toFixed(2)}×, max ${result.maxBonusMultiplier.toFixed(2)}×`);
  for (const id of HEROES) {
    const hero = result.heroRtp[id];
    console.log(`Герой ${id}: ${hero.triggers} срабатываний (${percent(hero.frequency)} всех спинов), вклад ${percent(hero.rtpPp)} RTP`);
  }
  console.log(`Макс. spin: ${result.maxSingleWin} монет (×${result.maxSingleMultiplier.toFixed(1)} при ставке ${result.maxSingleBet}); макс. бонус: ${result.maxBonusWin} (×${result.maxBonusMultiplier.toFixed(1)} при ставке ${result.maxBonusTriggerBet})`);
  console.log(`Смен ставки на повышенную: ${result.highBetSpins}; ошибка сверки выплат: ${result.decompositionError.toFixed(8)}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const paidSpins = Number(process.argv[2]) || 100_000;
  const seed = Number(process.argv[3]) || 0x7a11;
  const spikeMultiplier = Number(process.argv[4]) || 1000;
  const smartSpins = Number(process.argv[5]) || paidSpins;
  const fixed = simulateTriton({ paidSpins, seed, strategy: 'fixed' });
  const smart = simulateTriton({ paidSpins: smartSpins, seed, strategy: 'aura-spike', spikeMultiplier });
  printReport(fixed, 'фиксированная минимальная ставка');
  printReport(smart, `минимальная ставка при наборе ауры, ×${spikeMultiplier} при высокой ауре`);
  const difference = smart.totalRtp - fixed.totalRtp;
  console.log(`\nСтратегия «хитрый игрок»: Δ точечных RTP ${percent(difference)} (общий seed; отдельный интервал разницы не оценивается).`);
  const target = 0.95;
  const tolerance = 0.01;
  // Нарушение считается значимым, только если коридор пробит за пределами доверительного интервала:
  // иначе проверка падала бы от случайного разброса на небольшой выборке.
  const miss = Math.abs(fixed.totalRtp - target);
  const fixedOk = miss <= tolerance + fixed.confidence95;
  const strictOk = miss <= tolerance;
  console.log(fixedOk
    ? `OK: базовая стратегия в коридоре 95% ±1 п.п.${strictOk ? '' : ' (точечная оценка вне коридора, но в пределах ДИ — нужен прогон на 10 млн)'}`
    : `ОШИБКА: базовая стратегия вне коридора 95% ±1 п.п. (отклонение ${percent(miss)} против допуска ${percent(tolerance)} + ДИ ${percent(fixed.confidence95)})`);
  process.exitCode = fixedOk ? 0 : 1;
}
