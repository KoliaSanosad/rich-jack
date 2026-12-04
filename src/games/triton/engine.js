// Чистая логика «Глубин Тритона»: без DOM, storage, crypto и часов.
import { TRITON_DEF as def, TRITON_SYMBOLS as symbolIndex } from './config.js';

const HEROES = def.heroOrder;
const heroSet = new Set(HEROES);
const shell = 'shell';
const wave = 'wave';
const maxWin = (bet) => bet * def.maxWinMultiplier;
const clone = (value) => structuredClone(value);

export function createInitialState() {
  return {
    version: def.version,
    aura: Object.fromEntries(HEROES.map((id) => [id, { value: 0, avgBet: 0 }])),
    freeSpins: null,
    pendingOutcome: null,
  };
}

function normalizedState(input) {
  if (input == null) return createInitialState();
  // Состояние неизвестного формата не читаем, но и не ломаем слот навсегда: начинаем новый цикл.
  if (input.version !== def.version) return createInitialState();
  const state = { ...createInitialState(), ...clone(input) };
  state.aura = { ...createInitialState().aura, ...(state.aura || {}) };
  for (const id of HEROES) {
    const entry = state.aura[id] || {};
    const value = Math.max(0, Math.min(def.auraMax, Number(entry.value) || 0));
    let avgBet = Math.max(0, Number(entry.avgBet) || 0);
    // Аура без записанной средней ставки обнуляла бы выплату Сирены целиком.
    // Минимальная ставка — честный нижний предел: заработать ауру дешевле нельзя.
    if (value > 0 && avgBet < def.minBet) avgBet = def.minBet;
    state.aura[id] = { value, avgBet };
  }
  state.freeSpins = state.freeSpins && state.freeSpins.left > 0 ? { ...state.freeSpins } : null;
  return state;
}

function validateRng(rng) {
  if (!rng || typeof rng.int !== 'function' || typeof rng.weighted !== 'function') {
    throw new TypeError('rng должен предоставлять int(n) и weighted(weights, total)');
  }
}

function drawGrid(rng, reelWeights = def.reelWeights) {
  return reelWeights.map((weights) => {
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    return Array.from({ length: def.rows }, () => {
      const index = rng.weighted(weights, total);
      if (!Number.isInteger(index) || index < 0 || index >= def.symbols.length || weights[index] === 0) {
        throw new RangeError('rng.weighted вернул недопустимый символ');
      }
      return def.symbols[index].id;
    });
  });
}

function chooseHero(rng, aura) {
  const triggered = HEROES.filter((id) => {
    const value = aura[id].value;
    if (value >= def.auraMax) return true;
    if (value <= 0) return false;
    const chance = def.auraMaxChance * (value / def.auraMax) ** 2;
    return rng.int(def.auraChanceScale) < chance * def.auraChanceScale;
  });
  return triggered.sort((a, b) => aura[b].value - aura[a].value || def.heroOrder.indexOf(a) - def.heroOrder.indexOf(b))[0] || null;
}

function lineResult(grid, rows, lineIndex, bet) {
  const symbols = rows.map((row, reel) => grid[reel][row]);
  const first = symbols[0];
  if (first === shell) return null;

  const targets = new Set(symbols.filter((id) => id !== shell && id !== wave));
  // Ведущая серия волн от трёх оплачивается как Тритон. Без этого 4 волны + раковина
  // не платили вообще ничего, а 3 волны + J платили по таблице J.
  let leadingWaves = 0;
  while (leadingWaves < symbols.length && symbols[leadingWaves] === wave) leadingWaves++;
  if (leadingWaves >= 3) targets.add('triton');
  let best = null;
  for (const target of targets) {
    let count = 0;
    while (count < symbols.length && symbols[count] !== shell && (symbols[count] === target || symbols[count] === wave)) count++;
    if (count < 3) continue;
    const mult = def.symbols[symbolIndex[target]].pays[count - 3];
    if (!best || mult > best.mult) best = { symbol: target, count, mult };
  }
  if (!best) return null;
  return {
    line: lineIndex,
    symbol: best.symbol,
    count: best.count,
    multiplier: best.mult,
    amount: bet * best.mult / def.lines.length,
    cells: rows.slice(0, best.count).map((row, reel) => [reel, row]),
  };
}

function evaluateLines(grid, bet) {
  const lineWins = [];
  for (let index = 0; index < def.lines.length; index++) {
    const result = lineResult(grid, def.lines[index], index, bet);
    if (result) lineWins.push(result);
  }
  return { lineWins, total: lineWins.reduce((sum, line) => sum + line.amount, 0) };
}

function evaluateScatter(grid, bet) {
  const cells = [];
  grid.forEach((reel, x) => reel.forEach((id, y) => { if (id === shell) cells.push([x, y]); }));
  const count = cells.length;
  const multiplier = def.scatterPays[Math.min(count, 5)] || 0;
  return { count, multiplier, amount: bet * multiplier, cells };
}

/** Чистый расчёт готового поля — используется движком и модульными тестами. */
export function evaluateGrid(grid, bet) {
  if (!Array.isArray(grid) || grid.length !== def.reels || grid.some((reel) => !Array.isArray(reel) || reel.length !== def.rows)) {
    throw new TypeError('Поле должно иметь размер 5×3');
  }
  const lines = evaluateLines(grid, bet);
  const scatter = evaluateScatter(grid, bet);
  return { lineWins: lines.lineWins, lineTotal: lines.total, scatter, total: lines.total + scatter.amount };
}

function pickDistinct(rng, items, count) {
  const pool = items.slice();
  const chosen = [];
  for (let i = 0; i < Math.min(count, pool.length); i++) {
    const index = rng.int(pool.length);
    chosen.push(pool.splice(index, 1)[0]);
  }
  return chosen;
}

function weightedIndex(rng, weights) {
  let roll = rng.int(weights.reduce((sum, weight) => sum + weight, 0));
  for (let index = 0; index < weights.length; index++) {
    roll -= weights[index];
    if (roll < 0) return index;
  }
  throw new Error('Некорректные веса выбора Кракена');
}

function applyHero(rng, hero, grid, reelWeights) {
  if (!hero) return { grid, action: null };
  const next = clone(grid);
  if (hero === 'triton') {
    const cells = [];
    next.forEach((reel, x) => reel.forEach((id, y) => { if (id !== shell) cells.push([x, y]); }));
    const count = def.tritonActionCells.min + rng.int(def.tritonActionCells.max - def.tritonActionCells.min + 1);
    const changed = pickDistinct(rng, cells, count);
    changed.forEach(([x, y]) => { next[x][y] = wave; });
    return { grid: next, action: { type: 'trident', cells: changed } };
  }
  if (hero === 'siren') {
    // Залипают отдельные ячейки, а не барабаны. Каждый прокрут — отдельное поле,
    // которое оплачивается само за себя (расчёт выплат в spin, движок ставки не знает).
    const sticky = new Set();
    const held = [];
    next.forEach((reel, x) => reel.forEach((id, y) => {
      if (id === 'siren') { sticky.add(`${x},${y}`); held.push([x, y]); }
    }));
    const weights = def.sirenRespinUsesBonusReels ? def.freeSpinReelWeights : def.reelWeights;
    const steps = [];
    let board = next;
    let left = def.sirenRespins;
    while (left > 0 && steps.length < def.sirenMaxRespins) {
      left--;
      const rolled = drawGrid(rng, weights);
      for (const key of sticky) {
        const [x, y] = key.split(',').map(Number);
        rolled[x][y] = 'siren';
      }
      const fresh = [];
      rolled.forEach((reel, x) => reel.forEach((id, y) => {
        if (id !== 'siren') return;
        const key = `${x},${y}`;
        if (sticky.has(key)) return;
        sticky.add(key);
        fresh.push([x, y]);
      }));
      if (fresh.length && def.sirenResetOnNew) left = def.sirenRespins;
      board = rolled;
      steps.push({ grid: clone(board), fresh, left });
    }
    return { grid: board, action: { type: 'siren-song', respins: steps.length, steps, held } };
  }
  if (hero === 'kraken') {
    const available = def.krakenActionReels.eligible;
    const count = weightedIndex(rng, def.krakenActionReels.countWeights) + 1;
    const reels = pickDistinct(rng, available, count);
    // Волна не замещает раковину: scatter остаётся бонусным символом.
    reels.forEach((x) => next[x].forEach((id, y) => { if (id !== shell) next[x][y] = wave; }));
    const multiplier = def.krakenMultipliers[weightedIndex(rng, def.krakenMultiplierWeights)];
    return { grid: next, action: { type: 'kraken-grip', reels, multiplier } };
  }
  throw new Error(`Неизвестный герой: ${hero}`);
}

function chargeAura(state, lineWins, bet, freeSpin, activatedHero) {
  const gained = Object.fromEntries(HEROES.map((id) => [id, 0]));
  for (const line of lineWins) {
    const hero = line.symbol === wave ? 'triton' : heroSet.has(line.symbol) ? line.symbol : null;
    if (!hero) continue;
    const base = def.auraGainByHero?.[hero]?.[line.count] ?? def.auraGain[line.count] ?? 0;
    gained[hero] += base * (freeSpin ? def.freeSpinAuraMultiplier : 1);
  }
  if (activatedHero) state.aura[activatedHero] = { value: 0, avgBet: 0 };
  for (const id of HEROES) {
    const entry = state.aura[id];
    const amount = Math.min(gained[id], def.auraMax - entry.value);
    if (amount <= 0) continue;
    const oldWeight = entry.value;
    const totalWeight = oldWeight + amount;
    entry.avgBet = totalWeight ? (entry.avgBet * oldWeight + bet * amount) / totalWeight : 0;
    entry.value += amount;
  }
  return gained;
}

/**
 * Рассчитывает один платный или бесплатный spin и возвращает полное новое состояние.
 * `rng` — { int(n), weighted(weights, total) }; ставка всегда общая ставка в монетах.
 */
export function spin(rng, bet, previousState = null) {
  validateRng(rng);
  if (!Number.isSafeInteger(bet) || bet < def.minBet) throw new RangeError(`Ставка должна быть целым числом не меньше ${def.minBet}`);
  const state = normalizedState(previousState);
  if (state.pendingOutcome) throw new Error('Сначала завершите анимацию предыдущего исхода');

  const freeSpin = Boolean(state.freeSpins);
  const wager = freeSpin ? state.freeSpins.triggerBet : bet;
  if (!Number.isSafeInteger(wager) || wager < def.minBet) throw new RangeError('В состоянии бесплатных вращений некорректная ставка');
  const beforeAura = clone(state.aura);
  const reelWeights = freeSpin ? def.freeSpinReelWeights : def.reelWeights;
  const baseGrid = drawGrid(rng, reelWeights);
  const hero = chooseHero(rng, beforeAura);
  const applied = applyHero(rng, hero, baseGrid, reelWeights);
  const baseLines = evaluateLines(baseGrid, wager);
  const resultLines = evaluateLines(applied.grid, wager);
  // Раковины считаются на запускающем вращении: прокруты Сирены оплачивают только линии.
  const scatter = evaluateScatter(hero === 'siren' ? baseGrid : applied.grid, wager);

  let lineTotal = baseLines.total;
  if (hero === 'siren') {
    // Выигрыш запускающего вращения платится по обычной ставке, прокруты — надбавка,
    // которая, как у Тритона и Кракена, режется средней ставкой накопления ауры.
    const factor = Math.min(wager, beforeAura.siren.avgBet) / wager;
    applied.action.steps = applied.action.steps.map((step) => {
      const lines = evaluateLines(step.grid, wager);
      return { ...step, lineWins: lines.lineWins, lineTotal: lines.total };
    });
    const respinTotal = applied.action.steps.reduce((sum, step) => sum + step.lineTotal, 0);
    lineTotal = baseLines.total + respinTotal * factor;
  } else if (hero) {
    const actionMultiplier = hero === 'kraken' ? applied.action.multiplier : 1;
    const heroDelta = Math.max(0, resultLines.total * actionMultiplier - baseLines.total);
    const averageBet = beforeAura[hero].avgBet;
    lineTotal += heroDelta * Math.min(wager, averageBet) / wager;
  } else {
    lineTotal = resultLines.total;
  }

  const maxSpinWin = maxWin(wager);
  const activeBonus = freeSpin ? state.freeSpins : null;
  const capRemaining = activeBonus
    ? Math.max(0, maxWin(activeBonus.triggerBet) - activeBonus.capUsed)
    : maxSpinWin;
  const uncapped = lineTotal + scatter.amount;
  const limit = Math.min(maxSpinWin, capRemaining);
  const totalWin = Math.floor(Math.max(0, Math.min(uncapped, limit)));
  // capped — это именно упор в потолок. Сравнение с неокруглённой суммой давало true
  // на любом дробном выигрыше (ставка не кратна числу линий).
  const capped = uncapped > limit + 1e-9;
  // Раковины запускающего вращения дают бонус как обычно — исключения для Сирены больше нет.
  const canTriggerFreeSpins = scatter.count >= 3;
  const freeSpinsAwarded = canTriggerFreeSpins ? (freeSpin ? def.freeSpinsRetrigger : def.freeSpinsAward) : 0;

  // Аура на прокрутах Сирены не копится: иначе залипшие Сирены кормят собственную ауру.
  const auraLines = hero === 'siren' ? baseLines.lineWins : resultLines.lineWins;
  const auraGain = chargeAura(state, auraLines, wager, freeSpin, hero);
  let nextFreeSpins;
  if (freeSpin) {
    const left = Math.max(0, state.freeSpins.left - 1) + (canTriggerFreeSpins ? def.freeSpinsRetrigger : 0);
    nextFreeSpins = {
      ...state.freeSpins,
      left,
      totalWin: state.freeSpins.totalWin + totalWin,
      capUsed: state.freeSpins.capUsed + totalWin,
    };
  } else if (canTriggerFreeSpins) {
    nextFreeSpins = {
      left: def.freeSpinsAward,
      triggerBet: wager,
      totalWin,
      capUsed: totalWin,
    };
  } else {
    nextFreeSpins = null;
  }
  state.freeSpins = nextFreeSpins;

  const outcomeId = rng.int(0x100000000).toString(16).padStart(8, '0');
  const outcome = {
    id: outcomeId,
    grid: applied.grid,
    baseGrid,
    hero: hero ? { id: hero, action: applied.action } : null,
    lineWins: resultLines.lineWins,
    baseLineWins: baseLines.lineWins,
    scatter,
    freeSpinsAwarded,
    auraGain,
    bet: wager,
    chargedBet: freeSpin ? 0 : wager,
    totalWin,
    capped,
    freeSpin,
  };
  state.pendingOutcome = clone(outcome);
  return { ...clone(outcome), nextState: state };
}

/** Удаляет сохранённый результат только после того, как UI закончил его показывать. */
export function completeOutcome(inputState, outcomeId) {
  const state = normalizedState(inputState);
  if (state.pendingOutcome?.id === outcomeId) state.pendingOutcome = null;
  return state;
}
