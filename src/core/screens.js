// Общие окна ядра: ежедневный бонус, спасательный бонус, награды, магазин, настройки.
import * as storage from './storage.js';
import * as bonuses from './bonuses.js';
import * as shop from './shop.js';
import * as ads from './ads.js';
import { ACHIEVEMENTS, ACHIEVEMENT_GROUPS, achievementReward } from './achievements.js';
import { openModal, closeModal, toast, coinInline } from './ui.js';
import { sfx, toggle as toggleSound } from './sound.js';
import { IS_APP } from './platform.js';
import { MIN_BET, TEMP_TOPUP } from './config.js';
import { fmt, fmtDuration } from './util.js';
import { t, setLang, getLang, LANGS } from '../i18n/index.js';

export function toastAchievements(ids) {
  ids.forEach((id) => {
    const reward = achievementReward(id);
    toast(reward > 0
      ? t('ach_new_reward', { name: t(`ach_${id}_name`), amount: fmt(reward) })
      : t('ach_new', { name: t(`ach_${id}_name`) }));
  });
}

function modalOptions() {
  const slot = document.documentElement.dataset.slot;
  return slot === 'lobby' || slot === 'triton' ? { kind: slot } : {};
}

export function showDaily() {
  const ds = bonuses.dailyStatus();
  const days = [1, 2, 3, 4, 5, 6, 7].map((d) => {
    const cur = Math.min(ds.day, 7);
    const cls = d === cur ? (ds.available ? 'now' : 'done') : d < cur ? 'done' : '';
    return `<div class="${cls}">${t('daily_day', { n: d })}<b>${fmt(bonuses.dailyAmount(d))}</b></div>`;
  }).join('');
  const body = openModal(
    `<h2>${t('daily_title')}</h2><div class="days">${days}</div><p>${t('daily_desc')}</p>
     ${ds.available
       ? `<button class="btn" id="claimDaily" data-testid="claim-daily">${t('daily_claim', { amount: fmt(ds.amount) })} ${coinInline}</button>`
       : `<p style="text-align:center;color:var(--muted)">${t('daily_done')}</p>`}`,
    modalOptions(),
  );
  body.querySelector('#claimDaily')?.addEventListener('click', () => {
    const r = bonuses.claimDaily();
    if (r) {
      sfx.coin();
      toast(t('daily_toast', { amount: fmt(r.amount) }));
    }
    closeModal();
  });
}

export function showRescue() {
  const rs = bonuses.rescueStatus();
  if (!rs.needed) return;
  const ds = bonuses.dailyStatus();
  let action = '';
  if (IS_APP) {
    action = rs.available
      ? `<button class="btn" id="rescueBtn" data-testid="rescue-btn">${t('rescue_watch', { amount: rs.amount })} ${coinInline}</button>`
      : `<p>${t('rescue_wait', { time: fmtDuration(rs.waitMs) })}</p>`;
  } else {
    action = `<p>${t('rescue_app_only')}</p>`;
  }
  if (ds.available) action += `<button class="btn alt" id="rescueDaily">${t('rescue_daily', { amount: fmt(ds.amount) })}</button>`;
  else action += `<p>${t('rescue_daily_tomorrow')}</p>`;
  const body = openModal(`<h2>${t('rescue_title')}</h2><p>${t('rescue_desc', { min: MIN_BET })}</p>${action}`, modalOptions());
  body.querySelector('#rescueBtn')?.addEventListener('click', async () => {
    closeModal();
    if (await ads.showRewarded()) {
      const got = bonuses.claimRescue();
      if (got) { sfx.coin(); toast(t('rescue_toast', { amount: got })); }
    }
  });
  body.querySelector('#rescueDaily')?.addEventListener('click', () => { closeModal(); showDaily(); });
}

export function showAwards() {
  const st = storage.get();
  const groupTitle = (g) => (g === 'common' ? t('awards_group_common') : t(`game_${g}_title`));
  const sections = ACHIEVEMENT_GROUPS.map((group) => {
    const rows = ACHIEVEMENTS.filter((a) => a.group === group).map((a) => {
      const got = !!st.achievements[a.id];
      const reward = a.reward > 0
        ? `<span class="ach-reward${got ? ' is-got' : ''}">+${fmt(a.reward)} ${coinInline}</span>`
        : '';
      return `<div class="row ${got ? '' : 'locked'}" data-ach="${a.id}"><span style="font-size:26px">${got ? '🏆' : '🔒'}</span>
      <div class="grow"><b>${t(`ach_${a.id}_name`)}</b><small>${t(`ach_${a.id}_desc`)}</small></div>${reward}</div>`;
    }).join('');
    return `<h3 class="ach-group">${groupTitle(group)}</h3><div class="list">${rows}</div>`;
  }).join('');
  const n = ACHIEVEMENTS.filter((a) => st.achievements[a.id]).length;
  openModal(`<h2>${t('awards_title', { n, total: ACHIEVEMENTS.length })}</h2>
    <p style="text-align:center;color:var(--muted);margin-top:0">${t('awards_stat', { spins: fmt(st.stats.spins), best: fmt(st.stats.biggestWin) })}</p>
    <p style="text-align:center;font-size:13px;margin-top:0">${t('awards_reward_note')}</p>
    ${sections}`, modalOptions());
}

export function showShop() {
  if (!IS_APP) {
    toast(t('shop_web'));
    return;
  }
  const rows = shop.getProducts().map((p) => `<div class="row">
      <span style="font-size:26px">${p.noAds ? '🚫' : coinInline}</span>
      <div class="grow"><b>${p.noAds ? t('shop_no_ads') : t('coins_n', { n: fmt(p.coins) })}</b>
      <small>${p.noAds ? t('shop_no_ads_desc') : t('shop_coins_desc')}</small>
      ${p.tag ? `<span class="tag">${t(p.tag)}</span>` : ''}</div>
      <button class="btn" data-buy="${p.id}" ${p.owned ? 'disabled' : ''}>${p.owned ? t('shop_owned') : p.price}</button></div>`).join('');
  // окно магазина в оформлении текущего экрана, как остальные окна (лобби — золото, Тритон — бирюза)
  const body = openModal(`<h2>${t('shop_title')}</h2><div class="list">${rows}</div>
    <p style="font-size:12px;color:var(--muted)">${t('shop_rules')}</p>`, modalOptions());
  body.querySelectorAll('[data-buy]').forEach((b) => b.addEventListener('click', async () => {
    if (await shop.buy(b.dataset.buy)) { sfx.coin(); toast(t('shop_buy_ok')); }
    closeModal();
  }));
}

export async function watchVideo() {
  if (!bonuses.rewardedStatus().available) return;
  if (await ads.showRewarded()) {
    const got = bonuses.claimRewarded();
    if (got) { sfx.coin(); toast(t('video_toast', { amount: got })); }
  }
}

/** Настройки: язык, звук, сброс. onLang — колбэк после смены языка (перерисовать интерфейс). */
export function showSettings(onLang) {
  const st = storage.get();
  const langs = LANGS.map((l) => `<button class="chip-btn ${getLang() === l ? 'active' : ''}" data-lang="${l}">${l.toUpperCase()}</button>`).join('');
  // ===== TEMP: бесплатное пополнение баланса для теста на сайте. УДАЛИТЬ перед публикацией в Google Play. =====
  const tempTopup = !IS_APP
    ? `<button class="btn alt" id="setTopup" data-testid="topup-btn" style="margin-top:12px">${t('settings_topup', { n: fmt(TEMP_TOPUP) })} ${coinInline}</button>`
    : '';
  // ===== /TEMP =====
  const body = openModal(`<h2>${t('settings_title')}</h2>
    <div class="set-row"><span>${t('settings_lang')}</span><div class="chip-row">${langs}</div></div>
    <div class="set-row"><span>${t('settings_sound')}</span><button class="btn alt" id="setSound">${st.settings.sound ? t('settings_sound_on') : t('settings_sound_off')}</button></div>
    ${tempTopup}
    <button class="btn alt" id="setReset" style="margin-top:12px">${t('settings_reset')}</button>
    <p style="font-size:12px;color:var(--muted)">${t('settings_rules')}</p>`, modalOptions());
  // ===== TEMP: обработчик пополнения. УДАЛИТЬ вместе с кнопкой выше. =====
  body.querySelector('#setTopup')?.addEventListener('click', () => {
    storage.addCoins(TEMP_TOPUP); // прибавка через общий storage, без лимита
    sfx.coin();
    toast(t('settings_topup_toast', { n: fmt(TEMP_TOPUP) }));
  });
  // ===== /TEMP =====
  body.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => {
    storage.update((s) => { s.settings.lang = b.dataset.lang; });
    setLang(b.dataset.lang);
    sfx.click();
    closeModal();
    onLang?.();
  }));
  body.querySelector('#setSound').addEventListener('click', () => { toggleSound(); closeModal(); showSettings(onLang); });
  body.querySelector('#setReset').addEventListener('click', () => {
    if (confirm(t('settings_reset_confirm'))) { storage.reset(); location.reload(); }
  });
}
