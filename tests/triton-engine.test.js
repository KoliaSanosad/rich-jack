import { describe, expect, it } from 'vitest';
import { TRITON_DEF as def, TRITON_SYMBOLS } from '../src/games/triton/config.js';
import { completeOutcome, createInitialState, evaluateGrid, spin } from '../src/games/triton/engine.js';

const ids = Object.keys(TRITON_SYMBOLS);
const quietGrid = () => {
  // Перебор детерминированных раскладок находит сетку без линий и scatter.
  for (let seed = 0; seed < 500; seed++) {
    let value = seed + 1729;
    const grid = Array.from({ length: def.reels }, () => Array.from({ length: def.rows }, () => {
      value = (value * 48271) % 2147483647;
      return ids[value % 8];
    }));
    const out = spin(rngFor(grid), 10, createInitialState());
    if (out.lineWins.length === 0 && out.scatter.count === 0) return grid;
  }
  throw new Error('Не удалось подобрать нейтральное тестовое поле');
};

function rngFor(...grids) {
  const queue = grids.flatMap((grid) => grid.flat());
  let seed = 1;
  return {
    int: (n) => {
      seed = (seed * 48271) % 2147483647;
      return seed % n;
    },
    weighted: (weights) => {
      const id = queue.shift();
      const index = TRITON_SYMBOLS[id];
      if (!Number.isInteger(index) || weights[index] <= 0) throw new Error(`Недоступный тестовый символ: ${id}`);
      return index;
    },
  };
}

function fixedIntRng(grids, values = []) {
  const rng = rngFor(...grids);
  let i = 0;
  rng.int = (n) => (values[i++] ?? 0) % n;
  return rng;
}

function withRow(grid, row, symbols) {
  const next = structuredClone(grid);
  symbols.forEach((id, reel) => { next[reel][row] = id; });
  return next;
}

function shellGrid(count) {
  const grid = quietGrid();
  const cells = [[0, 0], [1, 1], [2, 2], [3, 0], [4, 2]];
  cells.slice(0, count).forEach(([x, y]) => { grid[x][y] = 'shell'; });
  return grid;
}

function seedRng(seed) {
  let state = seed >>> 0;
  const next = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state; };
  return {
    int: (n) => next() % n,
    weighted: (weights, total) => {
      let roll = next() % total;
      for (let i = 0; i < weights.length; i++) {
        roll -= weights[i];
        if (roll < 0) return i;
      }
      return weights.length - 1;
    },
  };
}

describe('Triton: конфигурация и базовые выплаты', () => {
  it('задаёт поле 5×3, 10 линий и требуемые выплаты', () => {
    expect(def.reels).toBe(5);
    expect(def.rows).toBe(3);
    expect(def.lines).toHaveLength(10);
    expect(def.symbols.find((s) => s.id === 'j').pays).toEqual([5, 20, 100]);
    expect(def.symbols.find((s) => s.id === 'kraken').pays).toEqual([20, 100, 750]);
    expect(def.maxWinMultiplier).toBe(5000);
    expect(def.reelWeights[0][TRITON_SYMBOLS.wave]).toBe(0);
    expect(def.reelWeights[4][TRITON_SYMBOLS.wave]).toBe(0);
    expect(def.freeSpinsAward).toBe(10);
    expect(def.freeSpinsRetrigger).toBe(10);
    expect(def.auraGainByHero.kraken).toEqual({ 3: 5.5, 4: 9.9, 5: 19.8 });
    expect(def.krakenActionReels.countWeights).toEqual([93, 7]);
    expect(def.krakenMultiplierWeights).toEqual([75, 21, 4]);
  });

  it('платит за самое длинное совпадение слева и складывает линии', () => {
    const grid = withRow(quietGrid(), 1, ['j', 'j', 'j', 'j', 'j']);
    const out = spin(rngFor(grid), 10, createInitialState());
    const middle = out.lineWins.find((line) => line.line === 0);
    expect(middle).toMatchObject({ symbol: 'j', count: 5, amount: 100 });
    expect(out.totalWin).toBeGreaterThanOrEqual(100);
    expect(out.grid).toHaveLength(5);
    out.grid.forEach((reel) => expect(reel).toHaveLength(3));
  });

  it('волна заменяет символы, а раковина прерывает линию', () => {
    const wildGrid = withRow(quietGrid(), 1, ['j', 'wave', 'wave', 'j', 'j']);
    const wild = spin(rngFor(wildGrid), 10, createInitialState());
    expect(wild.lineWins.find((line) => line.line === 0)).toMatchObject({ symbol: 'j', count: 5, amount: 100 });
    const blockedGrid = withRow(quietGrid(), 1, ['j', 'shell', 'wave', 'j', 'j']);
    const blocked = spin(rngFor(blockedGrid), 10, createInitialState());
    expect(blocked.lineWins.some((line) => line.line === 0)).toBe(false);
  });

  it('готовая линия из одних волн платит как Тритон', () => {
    const grid = withRow(quietGrid(), 1, ['wave', 'wave', 'wave', 'wave', 'wave']);
    expect(evaluateGrid(grid, 10).lineWins.find((line) => line.line === 0)).toMatchObject({
      symbol: 'triton', count: 5, amount: 1000,
    });
  });
});

describe('Triton: раковины и бесплатные вращения', () => {
  it.each([[3, 20], [4, 100], [5, 500]])('%i раковины платят scatter и запускают 10 вращений', (count, win) => {
    const out = spin(rngFor(shellGrid(count)), 10, createInitialState());
    expect(out.scatter.count).toBe(count);
    expect(out.totalWin).toBe(win);
    expect(out.nextState.freeSpins).toMatchObject({ left: 10, triggerBet: 10, totalWin: win, capUsed: win });
  });

  it('ставка серии сохраняется, бесплатный spin не списывает монеты, повторный scatter добавляет 10', () => {
    const state = createInitialState();
    state.freeSpins = { left: 1, triggerBet: 20, totalWin: 0, capUsed: 0 };
    const out = spin(rngFor(shellGrid(3)), 100, state);
    expect(out.bet).toBe(20);
    expect(out.chargedBet).toBe(0);
    expect(out.nextState.freeSpins.left).toBe(10);
    expect(out.nextState.freeSpins.triggerBet).toBe(20);
  });

  it('раковины запускающего поля Сирены дают бонус как обычно', () => {
    const first = shellGrid(3).map((reel) => reel.map((id) => (id === 'siren' ? 'j' : id)));
    first[0][1] = 'siren';
    const respin = quietGrid();
    const state = createInitialState();
    state.aura.siren = { value: 100, avgBet: 10 };
    const out = spin(fixedIntRng([first, respin, respin, respin]), 10, state);
    expect(out.hero.id).toBe('siren');
    expect(out.hero.action.type).toBe('siren-song');
    expect(out.hero.action.held).toEqual([[0, 1]]);
    // раковины считаются на запускающем вращении, исключения для Сирены больше нет
    expect(out.scatter.count).toBe(3);
    expect(out.freeSpinsAwarded).toBe(def.freeSpinsAward);
    expect(out.nextState.freeSpins).toMatchObject({ left: def.freeSpinsAward, triggerBet: 10 });
  });

  it('ячейки Сирены залипают, каждый прокрут оплачивается, хуже не становится', () => {
    const first = quietGrid().map((reel) => reel.map((id) => (id === 'siren' ? 'j' : id)));
    // залипающая ячейка вне центрального ряда, иначе она разрывала бы проверяемую линию
    first[0][0] = 'siren';
    // на прокрутах собирается линия J по центральному ряду
    const respin = withRow(quietGrid().map((reel) => reel.map((id) => (id === 'siren' ? 'q' : id))), 1, ['j', 'j', 'j', 'j', 'j']);
    const state = createInitialState();
    state.aura.siren = { value: 100, avgBet: 10 };
    const out = spin(fixedIntRng([first, respin, respin, respin]), 10, state);

    expect(out.hero.id).toBe('siren');
    expect(out.hero.action.steps).toHaveLength(def.sirenRespins);
    // залипшая ячейка остаётся Сиреной на каждом прокруте
    out.hero.action.steps.forEach((step) => expect(step.grid[0][0]).toBe('siren'));
    // каждый прокрут посчитан отдельно и что-то платит
    out.hero.action.steps.forEach((step) => expect(step.lineTotal).toBeGreaterThan(0));
    const respinTotal = out.hero.action.steps.reduce((sum, step) => sum + step.lineTotal, 0);
    const baseTotal = evaluateGrid(first, 10).total;
    expect(out.totalWin).toBe(Math.floor(baseTotal + respinTotal));
    // выигрыш запускающего поля сохраняется: Сирена может только добавить
    expect(out.totalWin).toBeGreaterThanOrEqual(Math.floor(baseTotal));
  });

  it('потолок всего бонуса ограничивает выплату остатком cap', () => {
    const state = createInitialState();
    state.freeSpins = { left: 1, triggerBet: 10, totalWin: 49995, capUsed: 49995 };
    const out = spin(rngFor(withRow(quietGrid(), 1, ['triton', 'triton', 'triton', 'triton', 'triton'])), 10, state);
    expect(out.totalWin).toBe(5);
    expect(out.nextState.freeSpins.capUsed).toBe(50000);
    expect(out.totalWin).toBeLessThanOrEqual(5000 * state.freeSpins.triggerBet - state.freeSpins.capUsed);
  });
});

describe('Triton: аура героев и специальные действия', () => {
  it.each([3, 4, 5])('начисляет %i-символьной линии Сирены ауру по таблице конфига', (count) => {
    const grid = withRow(quietGrid(), 1, Array.from({ length: 5 }, (_, i) => (i < count ? 'siren' : 'j')));
    const out = spin(rngFor(grid), 10, createInitialState());
    expect(out.hero).toBeNull();
    // Значения берутся из конфига, чтобы тест не падал при перекалибровке RTP.
    const expected = out.lineWins
      .filter((line) => line.symbol === 'siren')
      .reduce((sum, line) => sum + def.auraGainByHero.siren[line.count], 0);
    expect(expected).toBeGreaterThan(0);
    expect(out.nextState.aura.siren.value).toBe(expected);
    expect(out.nextState.aura.siren.avgBet).toBe(10);
  });

  it('применяет индивидуальный прирост ауры Тритона', () => {
    const grid = withRow(quietGrid(), 1, ['triton', 'triton', 'triton', 'j', 'q']);
    const out = spin(rngFor(grid), 10, createInitialState());
    // Значения берутся из конфига, чтобы тест не падал при перекалибровке RTP.
    expect(def.auraGainByHero.triton[3]).not.toBe(def.auraGain[3]);
    const expected = out.lineWins
      .filter((line) => line.symbol === 'triton')
      .reduce((sum, line) => sum + def.auraGainByHero.triton[line.count], 0);
    expect(expected).toBeGreaterThan(0);
    expect(out.auraGain.triton).toBe(expected);
    expect(out.nextState.aura.triton.value).toBe(expected);
  });

  it('применяет множитель aura в бесплатном вращении', () => {
    const state = createInitialState();
    state.freeSpins = { left: 1, triggerBet: 10, totalWin: 0, capUsed: 0 };
    const grid = withRow(quietGrid(), 1, ['kraken', 'kraken', 'kraken', 'j', 'q']);
    const out = spin(rngFor(grid), 100, state);
    expect(out.nextState.aura.kraken.value).toBe(5.5);
    expect(out.chargedBet).toBe(0);
  });

  it('бесплатное вращение идёт на бонусных лентах, а прокруты Сирены — на платных', () => {
    const grid = quietGrid();
    const state = createInitialState();
    state.freeSpins = { left: 1, triggerBet: 10, totalWin: 0, capUsed: 0 };
    state.aura.siren = { value: 100, avgBet: 10 };
    const rng = rngFor(grid, grid, grid, grid);
    const originalWeighted = rng.weighted;
    const usedWeights = [];
    rng.weighted = (weights, total) => {
      usedWeights.push(weights);
      return originalWeighted(weights, total);
    };

    const out = spin(rng, 10, state);

    expect(out.hero.id).toBe('siren');
    expect(out.hero.action.steps).toHaveLength(def.sirenRespins);
    const perGrid = def.reels * def.rows;
    expect(usedWeights).toHaveLength(perGrid * (1 + def.sirenRespins));
    for (let draw = 0; draw < usedWeights.length; draw++) {
      const reel = Math.floor(draw / def.rows) % def.reels;
      // первое поле — бонусные ленты (идёт бесплатное вращение), прокруты — платные
      const expected = draw < perGrid ? def.freeSpinReelWeights[reel] : def.reelWeights[reel];
      expect(usedWeights[draw]).toBe(expected);
    }
  });

  it('проверяет героя по ауре ДО текущего выигрыша', () => {
    const state = createInitialState();
    const grid = withRow(quietGrid(), 1, ['triton', 'triton', 'triton', 'triton', 'triton']);
    const out = spin(rngFor(grid), 10, state);
    expect(out.hero).toBeNull();
    expect(out.nextState.aura.triton.value).toBe(out.auraGain.triton);
    expect(out.auraGain.triton).toBeGreaterThanOrEqual(20);
  });

  it('на 100 срабатывает гарантированно и после запуска обнуляет цикл', () => {
    const state = createInitialState();
    state.aura.triton = { value: 100, avgBet: 10 };
    const out = spin(fixedIntRng([quietGrid(),], [0, 0, 0, 0]), 10, state);
    expect(out.hero.id).toBe('triton');
    expect(out.hero.action.type).toBe('trident');
    expect(out.hero.action.cells.length).toBeGreaterThanOrEqual(2);
    expect(out.hero.action.cells.length).toBeLessThanOrEqual(4);
    expect(new Set(out.hero.action.cells.map((cell) => cell.join(','))).size).toBe(out.hero.action.cells.length);
    out.hero.action.cells.forEach(([reel, row]) => expect(out.grid[reel][row]).toBe('wave'));
    expect(out.nextState.aura.triton.value).toBeLessThanOrEqual(20);
  });

  it('при нескольких срабатываниях выбирает большую ауру, а при равенстве — порядок конфига', () => {
    const state = createInitialState();
    state.aura.siren = { value: 100, avgBet: 10 };
    state.aura.triton = { value: 100, avgBet: 10 };
    const out = spin(fixedIntRng([quietGrid()], [0, 0, 0, 0]), 10, state);
    expect(out.hero.id).toBe(def.heroOrder[0]);
  });

  it('считает avgBet взвешенно по фактически начисленным очкам ауры', () => {
    const state = createInitialState();
    state.aura.siren = { value: 10, avgBet: 10 };
    const grid = withRow(quietGrid(), 1, ['siren', 'siren', 'siren', 'j', 'q']);
    const out = spin(fixedIntRng([grid], [9999]), 20, state);
    const gained = out.auraGain.siren;
    expect(out.hero).toBeNull();
    expect(out.nextState.aura.siren.value).toBe(10 + gained);
    expect(out.nextState.aura.siren.avgBet).toBeCloseTo((10 * 10 + 20 * gained) / (10 + gained));
  });

  it('действие Кракена выбирает барабаны 2–4 и множитель из конфига', () => {
    const state = createInitialState();
    state.aura.kraken = { value: 100, avgBet: 10 };
    const out = spin(fixedIntRng([quietGrid()], [0, 0, 0, 0]), 10, state);
    expect(out.hero.id).toBe('kraken');
    expect(out.hero.action.type).toBe('kraken-grip');
    expect(out.hero.action.reels.every((reel) => def.krakenActionReels.eligible.includes(reel))).toBe(true);
    expect(def.krakenMultipliers).toContain(out.hero.action.multiplier);
    expect(out.hero.action.reels).toHaveLength(1);
    expect(out.hero.action.multiplier).toBe(2);
  });

  it('может выбрать два барабана и множитель ×5 в последних четырёх процентах', () => {
    const state = createInitialState();
    state.aura.kraken = { value: 100, avgBet: 10 };
    const out = spin(fixedIntRng([quietGrid()], [93, 0, 0, 96]), 10, state);
    expect(out.hero.action.reels).toHaveLength(2);
    expect(out.hero.action.multiplier).toBe(5);
  });

  it('защищает добавку Кракена средней ставкой, а не текущей', () => {
    const grid = Array.from({ length: 5 }, () => Array(3).fill('kraken'));
    const low = createInitialState();
    low.aura.kraken = { value: 100, avgBet: 10 };
    const high = createInitialState();
    high.aura.kraken = { value: 100, avgBet: 100 };
    const sequence = [0, 0, 99];
    const protectedWin = spin(fixedIntRng([grid], sequence), 100, low).totalWin;
    const fullWin = spin(fixedIntRng([grid], sequence), 100, high).totalWin;
    const baseWin = 750 * 100 / 10 * def.lines.length;
    expect(protectedWin).toBe(baseWin + (fullWin - baseWin) / 10);
  });
});

describe('Triton: состояние, потолок спина и длительный прогон', () => {
  it('обрезает выигрыш ровно до настроенного потолка', () => {
    const originalCap = def.maxWinMultiplier;
    try {
      def.maxWinMultiplier = 100;
      const grid = Array.from({ length: 5 }, () => Array(3).fill('triton'));
      const state = createInitialState();
      state.aura.kraken = { value: 100, avgBet: 10 };
      const out = spin(fixedIntRng([grid], [0, 0, 99]), 10, state);
      expect(out.totalWin).toBe(1000);
      expect(out.capped).toBe(true);
    } finally {
      def.maxWinMultiplier = originalCap;
    }
  });

  it('не превышает потолок 5000× за один spin', () => {
    const grid = Array.from({ length: 5 }, () => Array(3).fill('triton'));
    const state = createInitialState();
    state.aura.kraken = { value: 100, avgBet: 10 };
    const out = spin(fixedIntRng([grid], [0, 0, 99]), 10, state);
    expect(out.totalWin).toBeLessThanOrEqual(5000 * out.bet);
    expect(out.nextState.pendingOutcome).toMatchObject({ id: out.id, totalWin: out.totalWin });
  });

  it('очищает pendingOutcome только по соответствующему ID', () => {
    const out = spin(rngFor(quietGrid()), 10, createInitialState());
    expect(completeOutcome(out.nextState, 'wrong').pendingOutcome).not.toBeNull();
    expect(completeOutcome(out.nextState, out.id).pendingOutcome).toBeNull();
  });

  it('проводит 100 000 сидированных spin без отрицательного баланса и выше cap', () => {
    const rng = seedRng(0x7a11);
    let state = createInitialState();
    let balance = 1_000_000_000_000;
    for (let i = 0; i < 100_000; i++) {
      const free = Boolean(state.freeSpins);
      const wager = free ? state.freeSpins.triggerBet : 10;
      if (!free && balance < wager) break;
      const capBefore = free ? 5000 * state.freeSpins.triggerBet - state.freeSpins.capUsed : 5000 * wager;
      const out = spin(rng, wager, state);
      expect(out.totalWin).toBeLessThanOrEqual(Math.min(5000 * wager, capBefore));
      balance = balance - out.chargedBet + out.totalWin;
      expect(balance).toBeGreaterThanOrEqual(0);
      state = completeOutcome(out.nextState, out.id);
    }
    expect(balance).toBeGreaterThanOrEqual(0);
  }, 30_000);
});

describe('Triton: исправления после код-ревью', () => {
  it('ведущая серия волн от трёх оплачивается как Тритон', () => {
    const three = withRow(quietGrid(), 1, ['wave', 'wave', 'wave', 'shell', 'j']);
    expect(evaluateGrid(three, 10).lineWins.find((line) => line.line === 0))
      .toMatchObject({ symbol: 'triton', count: 3, multiplier: 25 });

    // раньше эта линия не платила вообще ничего
    const four = withRow(quietGrid(), 1, ['wave', 'wave', 'wave', 'wave', 'shell']);
    expect(evaluateGrid(four, 10).lineWins.find((line) => line.line === 0))
      .toMatchObject({ symbol: 'triton', count: 4, multiplier: 150 });

    // Тритон за 4 волны (×150) выгоднее, чем J за 5 с заменой (×100)
    const fourWithJ = withRow(quietGrid(), 1, ['wave', 'wave', 'wave', 'wave', 'j']);
    expect(evaluateGrid(fourWithJ, 10).lineWins.find((line) => line.line === 0))
      .toMatchObject({ symbol: 'triton', count: 4, multiplier: 150 });
  });

  it('выплата за волны совпадает с опубликованной таблицей', () => {
    const wavePays = def.symbols.find((symbol) => symbol.id === 'wave').pays;
    const tritonPays = def.symbols.find((symbol) => symbol.id === 'triton').pays;
    expect(wavePays).toEqual(tritonPays);
  });

  it('флаг capped не ставится на дробном выигрыше при ставке не кратной числу линий', () => {
    const grid = withRow(quietGrid(), 1, ['j', 'j', 'j', 'k', 'a']);
    const out = spin(rngFor(grid), 15, createInitialState());
    expect(out.totalWin).toBeGreaterThan(0);
    expect(out.totalWin).toBeLessThan(15 * def.maxWinMultiplier);
    expect(out.capped).toBe(false);
  });

  it('состояние неизвестной версии не ломает слот, а начинает новый цикл', () => {
    const out = spin(rngFor(quietGrid()), 10, { version: 999, aura: {}, freeSpins: null, pendingOutcome: null });
    expect(out.hero).toBeNull();
    expect(out.nextState.version).toBe(def.version);
    expect(out.nextState.aura.triton.value).toBe(out.auraGain.triton);
  });

  it('аура без записанной средней ставки не обнуляет выплату Сирены', () => {
    const first = quietGrid().map((reel) => reel.map((id) => (id === 'siren' ? 'j' : id)));
    first[0][0] = 'siren';
    const replay = withRow(quietGrid(), 1, ['j', 'j', 'j', 'j', 'j']);
    const state = createInitialState();
    state.aura.siren = { value: 100, avgBet: 0 };
    const out = spin(fixedIntRng([first, replay, replay, replay]), 10, state);
    expect(out.hero.id).toBe('siren');
    expect(out.totalWin).toBeGreaterThan(0);
  });

  it('freeSpinsAwarded показывает реально выданные вращения', () => {
    const plain = spin(rngFor(shellGrid(3)), 10, createInitialState());
    expect(plain.freeSpinsAwarded).toBe(def.freeSpinsAward);

    const inBonus = createInitialState();
    inBonus.freeSpins = { left: 2, triggerBet: 10, totalWin: 0, capUsed: 0 };
    const retrigger = spin(rngFor(shellGrid(3)), 10, inBonus);
    expect(retrigger.freeSpinsAwarded).toBe(def.freeSpinsRetrigger);

    // раковины на прокрутах Сирены бонуса не дают: считается только запускающее поле
    const first = quietGrid().map((reel) => reel.map((id) => (id === 'siren' ? 'j' : id)));
    first[0][0] = 'siren';
    const respin = shellGrid(5);
    const state = createInitialState();
    state.aura.siren = { value: 100, avgBet: 10 };
    const siren = spin(fixedIntRng([first, respin, respin, respin]), 10, state);
    expect(siren.hero.id).toBe('siren');
    expect(siren.scatter.count).toBeLessThan(3);
    expect(siren.freeSpinsAwarded).toBe(0);
    expect(siren.nextState.freeSpins).toBeNull();
  });
});

describe('Triton: защита от скрытых связей конфига', () => {
  it('линии зафиксированы здесь, а не зависят от правок «Небесного Куша»', () => {
    // def.lines выводятся из NEBESNY_DEF.lines, поэтому правка линий другого слота
    // молча изменила бы математику Triton. Этот тест такую правку поймает.
    expect(def.lines).toEqual([
      [1, 1, 1, 1, 1],
      [0, 0, 0, 0, 0],
      [2, 2, 2, 2, 2],
      [0, 1, 2, 1, 0],
      [2, 1, 0, 1, 2],
      [0, 0, 1, 2, 2],
      [2, 2, 1, 0, 0],
      [1, 0, 0, 0, 1],
      [1, 2, 2, 2, 1],
      [0, 1, 1, 1, 0],
    ]);
  });
});

describe('Triton: Сирена не может уменьшить выигрыш', () => {
  it('на многих срабатываниях итог всегда не меньше выигрыша запускающего поля', () => {
    const rng = seedRng(0x51ec0);
    let state = createInitialState();
    let activations = 0;
    let worse = 0;
    for (let i = 0; i < 20000 && activations < 400; i++) {
      // держим Сирену заряженной, чтобы набрать срабатывания
      state.aura.siren = { value: def.auraMax, avgBet: 10 };
      const out = spin(rng, 10, state);
      if (out.hero?.id === 'siren') {
        activations++;
        const base = Math.floor(evaluateGrid(out.baseGrid, out.bet).total);
        if (out.totalWin < base) worse++;
        expect(out.hero.action.steps.length).toBeGreaterThan(0);
      }
      state = completeOutcome(out.nextState, out.id);
      state.freeSpins = null;
    }
    expect(activations).toBeGreaterThan(300);
    expect(worse).toBe(0);
  });
});
