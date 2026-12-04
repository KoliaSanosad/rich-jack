import { test, expect } from '@playwright/test';
import { ACHIEVEMENT_REWARDS } from '../../src/core/config.js';

const num = async (loc) => Number((await loc.textContent()).replace(/\D/g, ''));
const SAVE = 'rich_jack_save_v1';

// Закрыть ежедневный бонус, если он открылся сам
async function dismissDaily(page) {
  await page.getByTestId('modal-close').click().catch(() => {});
}

test('экран 18+ при первом запуске, бонус, лобби с двумя играми', async ({ page }) => {
  await page.goto('/');
  const gate = page.getByTestId('age-gate');
  await expect(gate).toContainText('Виртуальные монеты не имеют денежной ценности');
  await expect(gate).toContainText('Успех в игре не означает успеха в реальных азартных играх');
  await page.getByTestId('age-ok').click();

  // ежедневный бонус открывается сам: 500 монет в первый день
  await page.getByTestId('claim-daily').click();
  await expect(page.getByTestId('balance')).toHaveText('2 500');

  // в лобби обе игры
  await expect(page.getByTestId('game-nebesny')).toBeVisible();
  await expect(page.getByTestId('game-western')).toBeVisible();

  // после перезагрузки экран 18+ не показывается
  await page.reload();
  await expect(page.getByTestId('age-gate')).toHaveCount(0);
});

test('Triton: мобильный экран, спин, правила и таблица выплат', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    const key = 'rich_jack_save_v1';
    const saved = JSON.parse(localStorage.getItem(key) || '{}');
    saved.slots = { ...(saved.slots || {}), triton: {
      version: 1,
      aura: { triton: { value: 100, avgBet: 10 }, siren: { value: 0, avgBet: 0 }, kraken: { value: 0, avgBet: 0 } },
      freeSpins: null,
      pendingOutcome: null,
    } };
    localStorage.setItem(key, JSON.stringify(saved));
  });
  await page.goto('/?coins=5000');
  await page.getByTestId('age-ok').click();
  await dismissDaily(page);
  await page.getByTestId('game-triton').click();

  const board = page.getByTestId('triton-board');
  await expect(board).toBeVisible();
  await expect(board.locator('[role="row"]')).toHaveCount(5);
  await expect(board.locator('[role="gridcell"]')).toHaveCount(15);
  await expect(page.getByTestId('triton-aura-triton')).toBeVisible();
  await expect(page.getByTestId('triton-aura-triton')).toHaveClass(/is-ready/);
  await page.getByTestId('triton-aura-siren').getByRole('button').click();
  await expect(page.locator('#modal')).toHaveAttribute('data-kind', 'triton');
  await expect(page.locator('.modal-card')).toContainText('каждый прокрут оплачивается отдельно');
  await page.getByTestId('modal-close').click();
  await page.getByTestId('daily-btn').click();
  await expect(page.locator('#modal')).toHaveAttribute('data-kind', 'triton');
  await page.getByTestId('modal-close').click();
  await page.getByTestId('awards-btn').click();
  await expect(page.locator('#modal')).toHaveAttribute('data-kind', 'triton');
  await page.getByTestId('modal-close').click();
  const paylines = page.locator('.triton-lines');
  await paylines.evaluate((svg) => { svg.innerHTML = '<polyline points="50,50 150,50" />'; });
  await board.evaluate((node) => {
    window.tritonSpinFrames = [];
    window.tritonStopOrder = [];
    window.tritonSpinSampler = setInterval(() => {
      // Барабан ищем заново на каждом кадре: renderBoard() пересоздаёт разметку поля,
      // и сохранённая ссылка указывала бы на отсоединённый узел, который уже не меняется.
      const reel = node.querySelector('[data-reel="0"]');
      if (!reel) return;
      window.tritonSpinFrames.push([...reel.querySelectorAll('.triton-cell')].map((cell) => cell.dataset.sym).join(','));
      // Надпись результата во время вращения не должна застывать на прошлом исходе.
      const text = document.querySelector('.triton-result-text');
      if (text) window.tritonResultTexts.push(text.textContent);
    }, 25);
    window.tritonResultTexts = [];
    window.tritonStopObserver = new MutationObserver((records) => records.forEach(({ target }) => {
      if (target.matches('.triton-reel') && !target.classList.contains('is-spinning')) window.tritonStopOrder.push(Number(target.dataset.reel));
    }));
    window.tritonStopObserver.observe(node, { subtree: true, attributes: true, attributeFilter: ['class'] });
  });
  await page.getByTestId('triton-spin').click();
  await expect(page.locator('.triton-machine')).toHaveClass(/is-spinning/);
  await expect(page.getByTestId('triton-aura-triton').locator('.triton-aura-value')).toHaveText('100%');
  await expect(paylines.locator('polyline')).toHaveCount(0);
  await expect(page.locator('.triton-machine')).not.toHaveClass(/is-spinning/, { timeout: 5000 });
  await expect(page.getByTestId('triton-hero-alert')).toBeVisible();
  await expect(page.getByTestId('triton-hero-alert')).toHaveAttribute('data-hero', 'triton');
  expect(await page.evaluate(() => new Set(window.tritonSpinFrames).size)).toBeGreaterThan(1);
  expect(await page.evaluate(() => window.tritonStopOrder)).toEqual([0, 1, 2, 3, 4]);
  // во время вращения показывается своя надпись слота, а не результат прошлого спина
  expect(await page.evaluate(() => window.tritonResultTexts.some((t) => t.includes('Погружение')))).toBe(true);
  const firstSpinFrames = await page.evaluate(() => window.tritonSpinFrames.slice());
  await board.evaluate(() => { window.tritonSpinFrames = []; window.tritonStopOrder = []; });
  await page.getByTestId('triton-spin').click();
  await expect(page.locator('.triton-machine')).toHaveClass(/is-spinning/);
  await expect(page.locator('.triton-machine')).not.toHaveClass(/is-spinning/, { timeout: 5000 });
  const nextSpinFrames = await page.evaluate(() => window.tritonSpinFrames.slice());
  expect(new Set(nextSpinFrames).size).toBeGreaterThan(1);
  expect(nextSpinFrames).not.toEqual(firstSpinFrames);
  await board.evaluate(() => {
    clearInterval(window.tritonSpinSampler);
    window.tritonStopObserver.disconnect();
  });

  await page.getByTestId('triton-rules').click();
  await expect(page.locator('.modal-card')).toContainText('CC BY 3.0');
  // Скрытая механика средней ставки обязана быть раскрыта в правилах — требование CLAUDE.md.
  await expect(page.locator('.modal-card')).toContainText('средней ставке');
  await expect(page.locator('.modal-card')).toContainText('прокруты Сирены оплачивают только линии');
  await page.getByTestId('modal-close').click();
  // И в карточке героя видно, на какой средней ставке набрана его аура.
  await page.getByTestId('triton-aura-triton').getByRole('button').click();
  await expect(page.getByTestId('triton-hero-aura-line')).toHaveText(/Аура: \d+%/);
  await expect(page.locator('.modal-card')).toContainText('средней ставке');
  await page.getByTestId('modal-close').click();
  await page.getByTestId('triton-pay').click();
  await expect(page.locator('.triton-pay-row')).toHaveCount(10);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('Triton: aura updates only after reels stop and pending spin recovers after reload', async ({ page }) => {
  // Полная длительность анимации нужна специально: перезагрузка должна случиться,
  // пока незавершённый исход ещё лежит в сохранении. При reducedMotion спин успевал
  // завершиться раньше reload(), и восстанавливать было уже нечего.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    const saved = JSON.parse(localStorage.getItem('rich_jack_save_v1') || '{}');
    // Сеем состояние ТОЛЬКО на первой загрузке. addInitScript выполняется и при reload,
    // и раньше он затирал состояние слота обратно на pendingOutcome: null —
    // восстанавливать после перезагрузки было нечего, тест не мог пройти в принципе.
    if (!saved.slots || !saved.slots.triton) {
      saved.balance = 5000;
      saved.slots = { ...(saved.slots || {}), triton: {
        version: 1,
        aura: { triton: { value: 100, avgBet: 10 }, siren: { value: 0, avgBet: 0 }, kraken: { value: 0, avgBet: 0 } },
        freeSpins: null,
        pendingOutcome: null,
      } };
      localStorage.setItem('rich_jack_save_v1', JSON.stringify(saved));
    }
    // Записываем все состояния класса машины: проверять его разовым замером нельзя,
    // повтор незавершённого спина длится около секунды и может закончиться до проверки.
    window.__machineClasses = [];
    setInterval(() => {
      const machine = document.querySelector('.triton-machine');
      if (machine) window.__machineClasses.push(machine.className);
    }, 20);
  });
  await page.goto('/?game=triton');
  await page.getByTestId('age-ok').click();
  await dismissDaily(page);
  await page.getByTestId('game-triton').click();

  const machine = page.locator('.triton-machine');
  const aura = page.getByTestId('triton-aura-triton').locator('.triton-aura-value');
  await expect(aura).toHaveText('100%');
  await page.getByTestId('triton-spin').click();
  await expect(machine).toHaveClass(/is-spinning/);
  await expect(aura).toHaveText('100%');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('rich_jack_save_v1')).slots.triton.aura.triton.value)).toBe(100);

  // Перезагружаемся строго при незавершённом исходе — иначе проверять восстановление бессмысленно.
  await expect.poll(() => page.evaluate(
    () => JSON.parse(localStorage.getItem('rich_jack_save_v1')).slots.triton.pendingOutcome?.payoutDeferred === true,
  )).toBe(true);
  await page.reload();
  await dismissDaily(page);
  await expect(machine).toBeVisible();
  // Повтор исхода должен был идти — ловим его по истории класса, а не по мгновенному состоянию.
  await expect.poll(
    () => page.evaluate(() => (window.__machineClasses || []).some((name) => name.includes('is-spinning'))),
    { message: 'после перезагрузки незавершённый спин не был доигран' },
  ).toBe(true);
  await expect(aura).toHaveText('100%');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('rich_jack_save_v1')).slots.triton.aura.triton.value)).toBe(100);
  await expect(machine).not.toHaveClass(/is-spinning/, { timeout: 5000 });
  await expect(page.getByTestId('triton-hero-alert')).toBeVisible();

  const settled = await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('rich_jack_save_v1'));
    return { balance: saved.balance, pending: saved.slots.triton.pendingOutcome };
  });
  expect(settled.pending).toBeNull();
  await page.reload();
  const balanceAfterReload = await page.evaluate(() => JSON.parse(localStorage.getItem('rich_jack_save_v1')).balance);
  expect(balanceAfterReload).toBe(settled.balance);
});

test('оба слота играют на общем балансе', async ({ page }) => {
  await page.goto('/?coins=5000');
  await page.getByTestId('age-ok').click();
  await dismissDaily(page);

  // открыть «Небесный Куш», сделать ставку и вращение
  await page.getByTestId('game-nebesny').click();
  await expect(page.getByTestId('bet-panel')).toBeVisible();
  await expect(page.locator('.reel')).toHaveCount(5);
  await page.getByTestId('bet-min').click(); // ставка 10
  await expect(page.getByTestId('bet')).toHaveValue('10');
  await page.getByTestId('spin').click();
  await expect(page.getByTestId('spin')).toBeEnabled();
  await expect(page.getByTestId('fs-banner')).toBeHidden({ timeout: 20_000 });
  const balAfterNebesny = await num(page.getByTestId('balance'));

  // назад в лобби и открыть «Дикий Запад» — баланс тот же
  await page.getByTestId('back-btn').click();
  await page.getByTestId('game-western').click();
  await expect(page.locator('.reel')).toHaveCount(3);
  expect(await num(page.getByTestId('balance'))).toBe(balAfterNebesny);
  await page.getByTestId('spin').click();
  await expect(page.getByTestId('spin')).toBeEnabled();

  // баланс = старт + бонусы − ставки + выигрыши
  const save = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), SAVE);
  expect(await num(page.getByTestId('balance'))).toBe(save.balance);
});

for (const { mode, path } of [
  { mode: 'сайт', path: '/' },
  { mode: 'IS_APP', path: '/?app=1' },
]) {
  test(`достижения переживают смену слотов и перезагрузку (${mode})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto(path);
    await page.getByTestId('age-ok').click();
    await page.getByTestId('claim-daily').click();
    await page.getByTestId('game-nebesny').click();
    await page.getByTestId('spin').click();

    // Переключиться до окончания анимации раунда.
    await page.getByTestId('back-btn').click();
    await page.getByTestId('game-western').click();
    await page.getByTestId('back-btn').click();
    await page.getByTestId('game-nebesny').click();

    await expect.poll(async () => page.evaluate((k) => {
      const saved = JSON.parse(localStorage.getItem(k) || 'null');
      return saved?.stats?.spins === 1 && !!saved?.achievements?.first_spin;
    }, SAVE), { timeout: 8000 }).toBe(true);
    await expect(page.getByTestId('big-win')).toBeHidden({ timeout: 10_000 });

    const beforeReload = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), SAVE);
    expect(beforeReload.daily.streak).toBe(1);
    expect(beforeReload.achievements.first_spin).toBeTruthy();
    await page.getByTestId('awards-btn').click();
    await expect(page.locator('.modal-card .list .row').first()).not.toHaveClass(/locked/);
    await page.getByTestId('modal-close').click();

    await page.reload();
    await page.getByTestId('lobby-awards').click();
    await expect(page.locator('.modal-card .list .row').first()).not.toHaveClass(/locked/);
    const afterReload = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), SAVE);
    expect(afterReload.achievements.first_spin).toBeTruthy();
    expect(afterReload.daily.streak).toBe(1);
    expect(afterReload.balance).toBe(beforeReload.balance);
  });
}

test('крупный выигрыш: монеты летят к балансу и падают сверху вразброс', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/?coins=5000');
  await page.getByTestId('age-ok').click();
  await dismissDaily(page);

  const effects = await page.evaluate(async () => {
    // window.__app — те же экземпляры модулей, что у приложения (только в DEV).
    // Через import() здесь приходила отдельная копия storage, и баланс игры не менялся.
    const { storage, bigWin } = window.__app;
    storage.addCoins(1000);
    bigWin(1000, 'mega');
    const flights = [...document.querySelectorAll('.credit-flight')];
    const skyCoins = [...document.querySelectorAll('#bigWinCoins i')];
    const skyStarts = skyCoins.map((coin) => Number.parseFloat(coin.style.left));
    return {
      flightCoins: flights.length,
      flightStarts: new Set(flights.map((coin) => coin.style.left)).size,
      flightsBehindSum: flights.every((coin) => document.getElementById('bigWin').contains(coin))
        && Number(getComputedStyle(flights[0]).zIndex) < Number(getComputedStyle(document.getElementById('bigWinSum')).zIndex),
      skyCoins: skyCoins.length,
      skyUniqueStarts: new Set(skyStarts).size,
      skySpread: Math.max(...skyStarts) - Math.min(...skyStarts),
      centerSkyCoins: skyStarts.filter((x) => x > 40 && x < 60).length,
    };
  });

  // баланс не прыгает, а набегает до итоговой суммы
  await expect(page.getByTestId('balance-box')).toHaveClass(/crediting/);
  await expect(page.getByTestId('big-win')).toBeVisible();
  await expect(page.getByTestId('balance')).toHaveText('6 000');
  expect(effects.flightCoins).toBe(13);
  expect(effects.flightStarts).toBe(13);
  expect(effects.flightsBehindSum).toBe(true);
  expect(effects.skyCoins).toBe(10);
  expect(effects.skyUniqueStarts).toBe(10);
  expect(effects.skySpread).toBeGreaterThan(80);
  expect(effects.centerSkyCoins).toBe(0);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('rich_jack_save_v1')));
  expect(saved.balance).toBe(6000);
});

test('на сайте нет магазина-витрины и знака $, есть кнопка Google Play', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('age-ok').click();
  await dismissDaily(page);
  await expect(page.getByTestId('video-btn')).toBeHidden();
  await expect(page.getByTestId('shop-btn')).toContainText('Google Play');
  await expect(page.locator('body')).not.toContainText('$');
});

test('ставку можно вписать вручную и использовать кнопки', async ({ page }) => {
  await page.goto('/?coins=100000');
  await page.getByTestId('age-ok').click();
  await dismissDaily(page);
  await page.getByTestId('game-nebesny').click();

  await page.getByTestId('bet').fill('50');
  await page.getByTestId('bet').press('Enter');
  await expect(page.getByTestId('bet')).toHaveValue('50');

  await page.getByTestId('bet-double').click();
  await expect(page.getByTestId('bet')).toHaveValue('100');
  await page.getByTestId('bet-min').click();
  await expect(page.getByTestId('bet')).toHaveValue('10');
  await expect(page.getByTestId('bet-dec')).toBeDisabled(); // ниже минимума нельзя
});

test('выбор числа линий: ставка на линию = ставка ÷ линии, итог не меняется', async ({ page }) => {
  await page.goto('/?coins=100000');
  await page.getByTestId('age-ok').click();
  await dismissDaily(page);
  await page.getByTestId('game-nebesny').click();
  await page.getByTestId('bet').fill('100');
  await page.getByTestId('bet').press('Enter');
  await expect(page.getByTestId('lines')).toHaveText('10');
  await expect(page.getByTestId('line-bet')).toHaveText('10'); // 100 ÷ 10
  for (let i = 0; i < 5; i++) await page.getByTestId('lines-dec').click();
  await expect(page.getByTestId('lines')).toHaveText('5');
  await expect(page.getByTestId('line-bet')).toHaveText('20'); // 100 ÷ 5
  await expect(page.getByTestId('bet')).toHaveValue('100');    // итоговая ставка та же
  await page.getByTestId('lines-dec').click();                 // 4 линии
  await expect(page.getByTestId('lines')).toHaveText('4');
  await page.getByTestId('spin').click();                      // спин на выбранном числе линий
  await expect(page.getByTestId('spin')).toBeEnabled();
  await expect(page.getByTestId('fs-banner')).toBeHidden({ timeout: 20_000 });
  // у «Дикого Запада» одна линия — выбора нет
  await page.getByTestId('back-btn').click();
  await page.getByTestId('game-western').click();
  await expect(page.getByTestId('lines-panel')).toHaveCount(0);
});

test('20 вращений подряд: баланс сходится', async ({ page }) => {
  await page.goto('/?coins=100000');
  await page.getByTestId('age-ok').click();
  await dismissDaily(page);
  await page.getByTestId('game-nebesny').click();
  for (let i = 0; i < 20; i++) {
    await page.getByTestId('spin').click();
    await expect(page.getByTestId('spin')).toBeEnabled();
    await expect(page.getByTestId('fs-banner')).toBeHidden({ timeout: 20_000 });
  }
  const save = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), SAVE);
  // к ставкам и выигрышам добавляются монеты за полученные награды
  const rewards = Object.keys(save.achievementRewards || {}).reduce((sum, id) => sum + (ACHIEVEMENT_REWARDS[id] || 0), 0);
  expect(save.balance).toBe(100000 - save.stats.totalBet + save.stats.totalWon + rewards);
  expect(await num(page.getByTestId('balance'))).toBe(save.balance);
});

test('режим приложения: витрина пакетов и видео за награду', async ({ page }) => {
  await page.goto('/?app=1');
  await page.getByTestId('age-ok').click();
  await dismissDaily(page);
  await expect(page.getByTestId('video-btn')).toBeVisible();
  await page.getByTestId('shop-btn').click();
  await expect(page.locator('.modal-card')).toContainText('Самый выгодный');
  await page.getByTestId('modal-close').click();
  await page.getByTestId('video-btn').click();
  await expect(page.getByTestId('balance')).toHaveText('2 100', { timeout: 10_000 });
});

test('автопрокрутка крутит заданное число раз и останавливается', async ({ page }) => {
  await page.goto('/?coins=100000');
  await page.getByTestId('age-ok').click();
  await dismissDaily(page);
  await page.getByTestId('game-nebesny').click();
  const spinsBefore = await page.evaluate((k) => JSON.parse(localStorage.getItem(k))?.stats.spins || 0, SAVE);
  // скорость — низ карточки «АВТО»: по умолчанию «Быстрая», одно нажатие — «Турбо»
  const speedBtn = page.getByTestId('speed-toggle');
  await expect(speedBtn).toHaveAttribute('data-speed', '2');
  await speedBtn.click();
  await expect(speedBtn).toHaveAttribute('data-speed', '3');
  await expect(speedBtn).toContainText('Турбо');
  await expect(page.locator('#modal')).toBeHidden();
  await page.getByTestId('auto-btn').click();
  await page.getByTestId('auto-num').fill('5');
  await page.getByTestId('auto-start').click();
  await expect(page.getByTestId('spin')).toContainText('СТОП');
  await expect(page.getByTestId('spin')).not.toContainText('СТОП', { timeout: 30_000 });
  await expect(page.getByTestId('fs-banner')).toBeHidden();
  const spinsAfter = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).stats.spins, SAVE);
  expect(spinsAfter - spinsBefore).toBe(5);
});

test('кнопка «Назад» в браузере: закрывает окно, выводит из игры, из лобби уводит с сайта', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('age-ok').click();
  // ежедневный бонус открылся сам — «Назад» закрывает окно, страница остаётся
  await expect(page.locator('#modal')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#modal')).toBeHidden();
  await expect(page.getByTestId('game-triton')).toBeVisible();

  // окно в лобби
  await page.getByTestId('awards-btn').click();
  await expect(page.locator('#modal')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#modal')).toBeHidden();
  await expect(page.getByTestId('game-nebesny')).toBeVisible();

  // игра и окно внутри игры: первое «Назад» закрывает окно, второе выводит в лобби
  await page.getByTestId('game-triton').click();
  await expect(page.getByTestId('triton-board')).toBeVisible();
  await page.locator('.triton-pay').click();
  await expect(page.locator('#modal')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#modal')).toBeHidden();
  await expect(page.getByTestId('triton-board')).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId('triton-board')).toHaveCount(0);
  await expect(page.getByTestId('game-triton')).toBeVisible();

  // окно закрыли своей кнопкой — «Назад» сразу выводит из игры
  await page.getByTestId('game-western').click();
  await expect(page.getByTestId('spin')).toBeVisible();
  await page.getByTestId('pay-btn').click();
  await page.getByTestId('modal-close').click();
  await page.goBack();
  await expect(page.getByTestId('spin')).toHaveCount(0);
  await expect(page.getByTestId('game-western')).toBeVisible();

  // быстрые переходы своей кнопкой: выйти и сразу открыть другую игру — игра остаётся открытой
  await page.getByTestId('game-nebesny').click();
  await page.getByTestId('back-btn').click();
  await page.getByTestId('game-triton').click();
  await page.waitForTimeout(400);
  await expect(page.getByTestId('triton-board')).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId('game-triton')).toBeVisible();

  // из лобби «Назад» уводит с сайта
  const url = page.url();
  await page.goBack().catch(() => {});
  await expect.poll(() => page.url(), { timeout: 5000 }).not.toBe(url);
});

test('Triton: кнопка «АВТО» — скорость и автопрокрутка, СТОП останавливает', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?coins=100000');
  await page.getByTestId('age-ok').click();
  await page.getByTestId('modal-close').click().catch(() => {});
  await page.getByTestId('game-triton').click();
  const spinsOf = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k))?.stats?.gameSpins?.triton || 0, 'rich_jack_save_v1');
  const before = await spinsOf();

  // скорость переключается отдельно от автопрокрутки: по кругу 1 → 2 → 3 → 1
  const speedBtn = page.getByTestId('triton-speed-toggle');
  await expect(speedBtn).toHaveAttribute('data-speed', '1');
  await speedBtn.click();
  await expect(speedBtn).toHaveAttribute('data-speed', '2');
  await speedBtn.click();
  await expect(speedBtn).toHaveAttribute('data-speed', '3');
  await expect(page.locator('#modal')).toBeHidden(); // окно автопрокрутки не открывалось
  // в окне «АВТО» выбранная скорость отмечена, её можно сменить и там
  await page.getByTestId('triton-auto').click();
  await expect(page.locator('#modal')).toHaveAttribute('data-kind', 'triton');
  await expect(page.getByTestId('triton-speed-3')).toHaveClass(/active/);
  await page.getByTestId('modal-close').click();

  // автопрокрутка на 10: кнопка «ПУСК» становится «СТОП», ставка заблокирована, 10 платных вращений
  await page.getByTestId('triton-auto').click();
  await page.getByTestId('triton-auto-10').click();
  await expect(page.getByTestId('triton-spin')).toContainText('СТОП');
  await expect.poll(spinsOf, { timeout: 60_000 }).toBeGreaterThanOrEqual(before + 10);
  await expect(page.getByTestId('triton-spin')).not.toContainText('СТОП', { timeout: 20_000 });
  await expect(page.getByTestId('triton-spin')).toBeEnabled({ timeout: 20_000 });
  await page.waitForTimeout(1500);
  expect(await spinsOf()).toBe(before + 10);

  // СТОП посреди автопрокрутки
  await page.getByTestId('triton-auto').click();
  await page.getByTestId('triton-auto-50').click();
  await expect.poll(spinsOf, { timeout: 20_000 }).toBeGreaterThanOrEqual(before + 12);
  await page.getByTestId('triton-spin').click();
  await expect(page.getByTestId('triton-spin')).not.toContainText('СТОП');
  await page.waitForTimeout(2500);
  const stopped = await spinsOf();
  await page.waitForTimeout(2000);
  expect(await spinsOf()).toBe(stopped);
  expect(stopped).toBeLessThan(before + 60);
});

test('пока выигрыш зачисляется на баланс, крутить нельзя — во всех слотах', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/?coins=5000');
  await page.getByTestId('age-ok').click();
  await dismissDaily(page);
  for (const [game, spinId] of [['game-nebesny', 'spin'], ['game-western', 'spin'], ['game-triton', 'triton-spin']]) {
    await page.getByTestId(game).click();
    const spinBtn = page.getByTestId(spinId);
    await expect(spinBtn).toBeEnabled();
    const before = await page.evaluate(() => window.__app.storage.getBalance());
    // зачисление выигрыша: цифра баланса начинает набегать
    const shownAtStart = await page.evaluate(() => { window.__app.storage.addCoins(5000); return document.querySelector('[data-testid="balance"]').textContent; });
    expect(shownAtStart.replace(/\s/g, '')).not.toBe(String(before + 5000));
    await expect(spinBtn).toBeDisabled();
    // пробел тоже не крутит, пока идёт зачисление
    await page.keyboard.press('Space');
    expect(await page.evaluate(() => window.__app.storage.getBalance())).toBe(before + 5000);
    // как только сумма дошла до конца — ПУСК снова доступен
    await expect(page.getByTestId('balance')).toHaveText(String(before + 5000).replace(/\B(?=(\d{3})+(?!\d))/g, ' '));
    await expect(spinBtn).toBeEnabled();
    await page.goBack();
    await expect(page.getByTestId(game)).toBeVisible();
  }
});

test('фон лобби запекается в готовую картинку и запекается заново после игры', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/');
  await page.getByTestId('age-ok').click();
  await dismissDaily(page);
  const baked = page.locator('.lobby-reels-art.is-baked canvas.lobby-reels-baked');
  await expect(baked).toHaveCount(1);
  // в слоте витрины нет, при возврате в лобби она снова готова
  await page.getByTestId('game-western').click();
  await expect(page.locator('.lobby-reels-art')).toHaveCount(0);
  await page.goBack();
  await expect(baked).toHaveCount(1);
  const size = await baked.evaluate((c) => [c.width, c.height]);
  expect(size[0]).toBeGreaterThan(100);
  expect(size[1]).toBeGreaterThan(100);
  expect(errors).toEqual([]);
});

test('телефон: все три слота помещаются в экран без прокрутки', async ({ browser }) => {
  for (const [w, h] of [[390, 844], [360, 740], [430, 932]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto('/');
    await page.getByTestId('age-ok').click();
    await dismissDaily(page);
    for (const game of ['game-nebesny', 'game-western', 'game-triton']) {
      await page.getByTestId(game).click();
      await page.waitForTimeout(300);
      const { docH, docW } = await page.evaluate(() => ({ docH: document.documentElement.scrollHeight, docW: document.documentElement.scrollWidth }));
      expect(docW, `${game} ${w}x${h}: ширина`).toBeLessThanOrEqual(w);
      expect(docH, `${game} ${w}x${h}: высота`).toBeLessThanOrEqual(h + 6);
      await page.goBack();
      await expect(page.getByTestId(game)).toBeVisible();
    }
    await ctx.close();
  }
});

// Подставной генератор: тот же поток чисел, что и в подборе исходов (первый спин запускает бонус).
async function seedRandom(page, seed) {
  await page.addInitScript((sd) => {
    let s = sd >>> 0;
    const g = () => { s = (s + 0x9e3779b9) >>> 0; let v = s; v = Math.imul(v ^ (v >>> 16), 0x21f0aaad); v = Math.imul(v ^ (v >>> 15), 0x735a2d97); return (v ^ (v >>> 15)) >>> 0; };
    crypto.getRandomValues = (arr) => { for (let i = 0; i < arr.length; i++) arr[i] = g(); return arr; };
  }, seed);
}

for (const [game, spinId, seed] of [['game-nebesny', 'spin', 62], ['game-triton', 'triton-spin', 2795]]) {
  test(`${game}: после бонусных вращений — общий подсчёт выигрыша анимацией крупного выигрыша`, async ({ page }) => {
    test.setTimeout(120000);
    await seedRandom(page, seed);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/?coins=100000');
    await page.getByTestId('age-ok').click();
    await dismissDaily(page);
    await page.getByTestId(game).click();
    const wonBefore = await page.evaluate(() => window.__app.storage.get().stats.totalWon);
    await page.getByTestId(spinId).click();
    // бесплатные вращения идут сами; в конце — окно крупного выигрыша с итогом бонуса
    const box = page.getByTestId('big-win');
    await expect(box).toHaveClass(/summary/, { timeout: 90000 });
    await expect(page.locator('#bigWinTitle')).toHaveText('ИТОГО ЗА БОНУС');
    const wonAfter = await page.evaluate(() => window.__app.storage.get().stats.totalWon);
    const shown = Number((await page.locator('#bigWinSum').textContent()).replace(/[^\d]/g, ''));
    expect(shown).toBe(wonAfter - wonBefore);
    expect(shown).toBeGreaterThan(0);
    // пока идёт итог, новый спин не начинается; после — слот снова доступен
    await expect(box).toBeHidden({ timeout: 10000 });
    await expect(page.getByTestId(spinId)).toBeEnabled({ timeout: 10000 });
  });
}

test.describe('Дикий Запад: «Ограбление поезда»', () => {
  test.setTimeout(120000);
  const enter = async (page, seed) => {
    await seedRandom(page, seed);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/?coins=100000');
    await page.getByTestId('age-ok').click();
    await dismissDaily(page);
    await page.getByTestId('game-western').click();
  };
  const won = (page) => page.evaluate(() => window.__app.storage.get().stats.totalWon);

  test('динамит на каждом барабане → вагон с 9 сейфами, взорвать 3, итог бонуса', async ({ page }) => {
    await enter(page, 1804); // в сейфах: [2,2,4,25,2,2,2,2,2], ставка 50
    const before = await won(page);
    await page.getByTestId('spin').click();
    const train = page.getByTestId('train-bonus');
    await expect(train).toBeVisible({ timeout: 15000 });
    await expect(page.locator('.tb-safe')).toHaveCount(9);
    for (const i of [3, 0, 5]) {
      await page.getByTestId(`train-safe-${i}`).click();
      await expect(page.getByTestId(`train-safe-${i}`)).toHaveClass(/is-open/);
    }
    await expect(page.getByTestId('train-loot')).toHaveText('+1 450'); // (25 + 2 + 2) × 50
    await expect(page.locator('#bigWinTitle')).toHaveText('ИТОГО ЗА БОНУС', { timeout: 10000 });
    await expect(page.locator('#bigWinSum')).toHaveText('+1 450', { timeout: 10000 });
    await expect(train).toHaveCount(0);
    await expect(page.getByTestId('big-win')).toBeHidden({ timeout: 10000 });
    await expect.poll(() => won(page)).toBe(before + 1450);
    expect(await page.evaluate(() => window.__app.storage.getSlotState('western').train)).toBeNull();
  });

  test('перезагрузка посреди ограбления — оно продолжается, добыча зачисляется один раз', async ({ page }) => {
    await enter(page, 1804);
    const before = await won(page);
    await page.getByTestId('spin').click();
    await expect(page.getByTestId('train-bonus')).toBeVisible({ timeout: 15000 });
    await page.getByTestId('train-safe-3').click();
    await expect(page.getByTestId('train-safe-3')).toHaveClass(/is-open/);
    await page.reload();
    await dismissDaily(page); // возраст уже подтверждён — сразу лобби
    await page.getByTestId('game-western').click();
    // пока ограбление не восстановилось, новый спин начать нельзя — иначе затрётся добыча
    await expect(page.getByTestId('spin')).toBeDisabled();
    // ограбление открылось снова, вскрытый сейф на месте
    await expect(page.getByTestId('train-bonus')).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('train-safe-3')).toHaveClass(/is-open/);
    await page.getByTestId('train-safe-0').click();
    await page.getByTestId('train-safe-5').click();
    await expect(page.locator('#bigWinSum')).toHaveText('+1 450', { timeout: 10000 });
    await expect(page.getByTestId('train-bonus')).toHaveCount(0);
    await expect(page.getByTestId('big-win')).toBeHidden({ timeout: 10000 });
    // добыча записана один раз, даже с перезагрузкой посередине
    await expect.poll(() => won(page)).toBe(before + 1450);
    await page.waitForTimeout(800);
    expect(await won(page)).toBe(before + 1450);
    expect(await page.evaluate(() => window.__app.storage.getSlotState('western').train)).toBeNull();
  });

  test('при автоспине сейфы выбираются сами и автоспин продолжается', async ({ page }) => {
    await enter(page, 183);
    await page.getByTestId('auto-btn').click();
    await page.getByTestId('auto-num').fill('3');
    await page.getByTestId('auto-start').click();
    await expect(page.getByTestId('train-bonus')).toBeVisible({ timeout: 15000 });
    await expect(page.locator('.tb-safe.is-open')).toHaveCount(3, { timeout: 15000 });
    await expect(page.locator('#bigWinTitle')).toHaveText('ИТОГО ЗА БОНУС', { timeout: 10000 });
    await expect(page.getByTestId('train-bonus')).toHaveCount(0);
    // после ограбления автоспин докручивает оставшиеся вращения и останавливается
    await expect(page.getByTestId('spin')).toContainText('ПУСК', { timeout: 30000 });
  });
});
