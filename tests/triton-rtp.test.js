import { describe, expect, it } from 'vitest';
import { createSeededRng, simulateTriton } from '../tools/triton-rtp.js';
import { createInitialState } from '../src/games/triton/engine.js';

describe('Triton RTP simulator', () => {
  it('создаёт воспроизводимую последовательность RNG', () => {
    const first = createSeededRng(12345);
    const second = createSeededRng(12345);
    expect(Array.from({ length: 20 }, () => first.int(97))).toEqual(
      Array.from({ length: 20 }, () => second.int(97)),
    );
  });

  it('сверяет выплаты базы, героев, бонуса и cap без остатка', () => {
    const result = simulateTriton({ paidSpins: 1500, seed: 0x7a11 });
    expect(result.totalRtp).toBeGreaterThanOrEqual(0);
    expect(result.bonusStarts).toBeGreaterThan(0);
    expect(result.freeSpins).toBeGreaterThan(0);
    expect(result.completedBonuses).toBe(result.bonusStarts);
    expect(result.averageBonusMultiplier).toBeGreaterThan(0);
    expect(result.basePaidLines + result.basePaidScatter).toBeCloseTo(result.basePaid, 6);
    expect(result.baseFreeLines + result.baseFreeScatter).toBeCloseTo(result.baseFree, 6);
    expect(result.decompositionError).toBeCloseTo(0, 7);
    expect(result.heroRtp.triton.triggers + result.heroRtp.siren.triggers + result.heroRtp.kraken.triggers)
      .toBeGreaterThan(0);
    expect(Number.isFinite(result.confidence95)).toBe(true);
  });

  it('ставочный всплеск не меняет случайные события, лишь сумму ставки', () => {
    const initialState = createInitialState();
    initialState.aura.triton = { value: 100, avgBet: 10 };
    const fixed = simulateTriton({ paidSpins: 5000, seed: 0x4523, strategy: 'fixed', initialState });
    const clever = simulateTriton({ paidSpins: 5000, seed: 0x4523, strategy: 'aura-spike', spikeMultiplier: 1000, initialState });
    expect(clever.highBetSpins).toBeGreaterThan(0);
    expect(clever.heroRtp.triton.triggers).toBe(fixed.heroRtp.triton.triggers);
    expect(clever.heroRtp.siren.triggers).toBe(fixed.heroRtp.siren.triggers);
    expect(clever.heroRtp.kraken.triggers).toBe(fixed.heroRtp.kraken.triggers);
    expect(clever.bonusStarts).toBe(fixed.bonusStarts);
    expect(clever.freeSpins).toBe(fixed.freeSpins);
    expect(clever.decompositionError).toBeCloseTo(0, 7);
    expect(clever.maxSingleWin / clever.maxSingleBet).toBeCloseTo(clever.maxSingleMultiplier, 7);
    expect(clever.maxBonusWin / clever.maxBonusTriggerBet).toBeCloseTo(clever.maxBonusMultiplier, 7);
  });
});
