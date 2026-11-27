// Символы слота «Дикий Запад» — собственный SVG, нарисованный кодом.
// БЕЗ круглой рамки: каждый символ стоит на барабане как отдельная литая фигура
// с объёмом, бликом и тенью. Стиль — реалистичный вестерн (не «Небесный Куш»).

// Револьвер — готовый вектор из файла (см. revolver.svg), остальные символы рисуются кодом.
import revolverUrl from './revolver.svg';

const svg = (body, defs = '') =>
  `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><defs>${defs}</defs>` +
  // мягкая тень под фигурой — «стоит» на барабане
  `<ellipse cx="50" cy="92" rx="30" ry="6" fill="#000" opacity=".35"/>${body}</svg>`;

const rg = (id, stops, cx = '38%', cy = '28%', r = '80%') =>
  `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</radialGradient>`;
const lg = (id, stops, x1 = 0, y1 = 0, x2 = 0, y2 = 1) =>
  `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`;

// металл (сталь) и дерево (рукоять) — общие градиенты
const steel = (id) => lg(id, [[0, '#f2f5f8'], [0.28, '#c3ccd6'], [0.55, '#7f8995'], [0.8, '#4c545f'], [1, '#2a2f37']]);
const brass = (id) => lg(id, [[0, '#fff3c0'], [0.3, '#ffd766'], [0.6, '#e0a62e'], [1, '#9a5f14']]);
const wood = (id) => lg(id, [[0, '#b07a42'], [0.5, '#7e4d22'], [1, '#4a2a10']]);
const leather = (id) => lg(id, [[0, '#c98a4e'], [0.45, '#8a5226'], [1, '#4e2c12']]);

export const WESTERN_SYMBOLS = {
  // ---- Подкова (младший) — компактная кованая сталь с отверстиями для гвоздей ----
  // Исходная форма: UXWing horseshoe-icon.svg, https://uxwing.com/horseshoe-icon/ (разрешено коммерческое использование без атрибуции).
  horseshoe: svg(
    `<g transform="translate(16.2 11.8) scale(.62)">
       <path fill-rule="evenodd" d="M25,80.18A33.31,33.31,0,0,0,36.67,94.3a38.86,38.86,0,0,0,43.44.09A33.37,33.37,0,0,0,92,80.18c5.83-13.42,4.56-36.7-1.84-50-1.67-3.46-3.81-6.34-7.25-12.4C80.1,13,78.79,8.63,83.73,4.59A22,22,0,0,1,97.47,0c4.67.14,7.54,3.4,9.14,7.61,1.07,2.78,2.25,8.35,1.5,11.35-.37,1.53-1.16,2-1.65,3-.72,1.46.09,2.95,1.18,5.07,16.4,32,11,69.78-15.88,86.81-17.14,10.86-41.64,11.89-60,3.55C-.75,102.61-8.4,61.46,9.27,27c1.08-2.12,1.89-3.61,1.17-5.07-.49-1-1.27-1.42-1.65-3-.74-3,.44-8.57,1.5-11.35C11.89,3.41,14.76.15,19.43,0A22,22,0,0,1,33.17,4.59c4.94,4,3.63,8.36.87,13.23-3.43,6.06-5.57,8.94-7.25,12.4-6.4,13.26-7.66,36.54-1.84,50ZM21.87,12.29a3.3,3.3,0,1,1-3.3,3.3,3.29,3.29,0,0,1,3.3-3.3Zm36.58,94.77a3.66,3.66,0,1,1-3.65,3.66,3.65,3.65,0,0,1,3.65-3.66Zm41-19.31a3.66,3.66,0,1,1-3.65,3.65,3.65,3.65,0,0,1-3.65-3.65Zm-81.9 0a3.66,3.66,0,1,1-3.65,3.65,3.66,3.66,0,0,1-3.65-3.65Zm88.76-26.1a3.65,3.65,0,1,1-3.66,3.65,3.65,3.65,0,0,1,3.66-3.65Zm-95.61 0A3.65,3.65,0,1,1,7,65.3a3.65,3.65,0,0,1,3.66-3.65Zm91.87-26.11a3.66,3.66,0,1,1-3.66,3.66,3.65,3.65,0,0,1,3.66-3.66Zm-88.13 0a3.66,3.66,0,1,1-3.66,3.66,3.65,3.65,0,0,1,3.66-3.66ZM95,12.29a3.3,3.3,0,1,1-3.3,3.3,3.29,3.29,0,0,1-3.3-3.3Z"
             fill="url(#hsIron)" stroke="#343943" stroke-width="4.2" stroke-linejoin="round"/>
     </g>`,
    steel('hsIron'),
  ),

  // ---- Звезда шерифа (младший+) — латунная пятиконечная бляха с шариками ----
  sheriff: svg(
    `<path d="M50 10 59.5 36.5 87 37.5 65.5 54.5 73 81 50 65.5 27 81 34.5 54.5 13 37.5 40.5 36.5Z"
           fill="#3a210b" opacity=".65" transform="translate(0 3)"/>
     <path d="M50 9 60 35.5 88 37 66 54 74 82 50 65.5 26 82 34 54 12 37 40 35.5Z"
           fill="url(#shBase)" stroke="#55340f" stroke-width="3" stroke-linejoin="round"/>
     <path d="M50 14 59 38.5 83 39.5 64 54.5 70.5 77 50 62.5 29.5 77 36 54.5 17 39.5 41 38.5Z"
           fill="url(#shFace)" stroke="#ffe7a0" stroke-width="1.3" stroke-linejoin="round"/>
     <path d="M50 14 50 40 41 38.5Z M83 39.5 60 43 64 54.5Z M70.5 77 55 57 50 62.5Z M29.5 77 45 57 50 62.5Z M17 39.5 40 43 36 54.5Z"
           fill="#fff1bc" opacity=".33"/>
     <path d="M50 13 56 33" stroke="#fff8d8" stroke-width="2.5" opacity=".85" stroke-linecap="round"/>
     <circle cx="50" cy="51" r="12.5" fill="url(#shCenter)" stroke="#704715" stroke-width="2.5"/>
     <circle cx="50" cy="51" r="9.2" fill="none" stroke="#fff0b5" stroke-width="1" opacity=".85"/>
     <path d="M50 43.5 52.2 48.5 57.5 49 53.5 52.6 54.7 58 50 55.1 45.3 58 46.5 52.6 42.5 49 47.8 48.5Z" fill="#6a4111" stroke="#fff0b5" stroke-width=".8"/>
     <g fill="url(#shStud)" stroke="#6e4515" stroke-width="1.2">
       <circle cx="50" cy="10" r="3.2"/><circle cx="86" cy="37" r="3.2"/><circle cx="73" cy="80" r="3.2"/>
       <circle cx="27" cy="80" r="3.2"/><circle cx="14" cy="37" r="3.2"/>
     </g>`,
    lg('shBase', [[0, '#fff4c7'], [0.26, '#f6d16e'], [0.56, '#b7791f'], [1, '#633c12']], 0, 0, 1, 1) +
      lg('shFace', [[0, '#fff8d8'], [0.3, '#f5d16b'], [0.7, '#d39324'], [1, '#9a5a13']], 0, 0, 1, 1) +
      rg('shCenter', [[0, '#fff8d3'], [0.44, '#f4c44e'], [1, '#a45e13']], '35%', '25%', '85%') +
      rg('shStud', [[0, '#fff9db'], [0.5, '#f5c95b'], [1, '#a26718']], '35%', '25%', '85%'),
  ),

  // ---- Бандит (средний) — шляпа + платок на лице, прищуренный взгляд ----
  bandit: svg(
    `<!-- лицо -->
     <path d="M31 50c0-13 9-21 19-21s19 8 19 21c0 7-2 12-5 16H36c-3-4-5-9-5-16Z" fill="url(#baF)" stroke="#5a3418" stroke-width="2"/>
     <!-- тень от полей -->
     <path d="M32 46q18-7 36 0l-1 7q-17-6-34 0Z" fill="#000" opacity=".28"/>
     <!-- глаза (прищур) -->
     <g fill="#201208"><path d="M38 47q5-3 10 0-5 2-10 0Z"/><path d="M52 47q5-3 10 0-5 2-10 0Z"/></g>
     <path d="M37 43q6-3 11 1M52 44q6-3 11-1" fill="none" stroke="#3a2410" stroke-width="1.6" stroke-linecap="round"/>
     <!-- платок на лице -->
     <path d="M31 54q19 9 38 0l2 4c-2 11-11 20-21 20s-19-9-21-20Z" fill="url(#baK)" stroke="#6a1410" stroke-width="2" stroke-linejoin="round"/>
     <path d="M34 57q16 7 32 0" fill="none" stroke="#ff8a7a" stroke-width="1.4" opacity=".5"/>
     <path d="M40 68q10 4 20 0M42 74q8 3 16 0" fill="none" stroke="#7a1812" stroke-width="1.6" opacity=".7"/>
     <!-- узел платка сбоку -->
     <path d="M69 56l10-3-4 7 6 3-9 3-2-6Z" fill="url(#baK)" stroke="#6a1410" stroke-width="1.6" stroke-linejoin="round"/>
     <!-- шляпа -->
     <ellipse cx="50" cy="31" rx="35" ry="8.5" fill="url(#baHb)" stroke="#2e180a" stroke-width="2.2"/>
     <path d="M31 30c-2-15 3-22 19-22s21 7 19 22c-6-5-12-6-19-6s-13 1-19 6Z" fill="url(#baHg)" stroke="#2e180a" stroke-width="2.2" stroke-linejoin="round"/>
     <path d="M30 27q20 8 40 0l1 5q-21 8-42 0Z" fill="#1f1107"/>`,
    lg('baF', [[0, '#eec19a'], [0.5, '#cf9a66'], [1, '#9a6638']]) +
      lg('baK', [[0, '#e8402e'], [0.5, '#c21f18'], [1, '#8a120e']]) +
      lg('baHg', [[0, '#8a5a30'], [0.5, '#5a3516'], [1, '#3a2010']]) +
      lg('baHb', [[0, '#6a4020'], [1, '#3a2010']]),
  ),

  // ---- Револьвер (средний) — готовый вектор, см. revolver.svg ----
  // Подключён файлом, а не вклеен в разметку: при спине в полосе барабана
  // одновременно висит два-три десятка ячеек, и 120 КБ разметки в каждой
  // тормозили бы вращение. Так браузер грузит вектор один раз.
  // Поворот -20° — ствол вверх-вправо, рукоять вниз-влево: фигура ложится
  // по диагонали ячейки и читается на экране 390px.
  revolver: svg(
    `<g transform="rotate(-20 50 50)"><image href="${revolverUrl}" x="2" y="19" width="96" height="73"/></g>`,
  ),

  // ---- Ковбойская шляпа (средний+) — фетр, лента, загнутые поля ----
  hat: svg(
    `<ellipse cx="50" cy="68" rx="42" ry="13" fill="url(#htB)" stroke="#2e180a" stroke-width="2.5"/>
     <path d="M24 66c-2-4-1-8 1-9 2 14 48 14 50 0 2 1 3 5 1 9-7 7-45 7-52 0Z" fill="#2e180a" opacity=".5"/>
     <path d="M30 64c-3-18 2-40 20-40s23 22 20 40c-7-7-13-9-20-9s-13 2-20 9Z"
           fill="url(#htG)" stroke="#2e180a" stroke-width="2.5" stroke-linejoin="round"/>
     <path d="M29 56q21 9 42 0l2 9q-23 9-46 0Z" fill="#1f1107"/>
     <rect x="45" y="50" width="10" height="7" rx="1.5" fill="url(#htK)" stroke="#5a3410" stroke-width="1"/>
     <path d="M34 40q16-8 32 0" fill="none" stroke="#ffe3ad" stroke-width="1.4" opacity=".4"/>`,
    lg('htG', [[0, '#c98f52'], [0.5, '#8a5a2c'], [1, '#573317']]) +
      lg('htB', [[0, '#a56a34'], [1, '#5a3418']]) + brass('htK'),
  ),

  // ---- Динамит (старший) — три шашки, бечёвка, горящий фитиль ----
  dynamite: svg(
    `<g stroke="#4a0d0e" stroke-width="2.2" stroke-linejoin="round">
       <rect x="30" y="34" width="13" height="46" rx="3.5" fill="url(#dyR)"/>
       <rect x="43.5" y="34" width="13" height="46" rx="3.5" fill="url(#dyR)"/>
       <rect x="57" y="34" width="13" height="46" rx="3.5" fill="url(#dyR)"/>
     </g>
     <g stroke="#2a1708" stroke-width="3" opacity=".85"><path d="M28 48h44"/><path d="M28 66h44"/></g>
     <rect x="30" y="52" width="40" height="10" fill="#3a1206" opacity=".75"/>
     <text x="50" y="60.5" text-anchor="middle" font-size="9.5" font-weight="900" fill="#ffd98a" font-family="'Russo One',system-ui,sans-serif" letter-spacing="1">TNT</text>
     <path d="M63 34q8-12 16-9" fill="none" stroke="#3a2a14" stroke-width="3" stroke-linecap="round"/>
     <circle cx="80" cy="23" r="6.5" fill="url(#dySpark)"/>
     <path d="M80 13l2 6 6-2-4 4.5 2.5 6-6.5-3.5-6.5 3.5 2.5-6-4-4.5 6 2Z" fill="#fff3b0" opacity=".95"/>
     <path d="M32 40h9M45.5 40h9M59 40h9" stroke="#fff" stroke-width="1.4" opacity=".35"/>`,
    lg('dyR', [[0, '#ff8a6b'], [0.35, '#e23a22'], [0.7, '#b31c12'], [1, '#7a120a']], 0, 0, 1, 0) +
      rg('dySpark', [[0, '#fff6cc'], [0.5, '#ffb02e'], [1, '#ff5a00']], '50%', '50%', '55%'),
  ),

  // ---- Мешок денег (ДИКИЙ) — мешковина, бечёвка, золото, лента WILD (без «$») ----
  moneybag: svg(
    `<!-- горловина -->
     <path d="M36 26q14-7 28 0l-7 10-7 2-7-2Z" fill="url(#mbT)" stroke="#5a3a14" stroke-width="2"/>
     <path d="M40 36q10-4 20 0" fill="none" stroke="#4a2f10" stroke-width="3"/>
     <!-- тело мешка -->
     <path d="M28 58c0-15 10-24 22-24s22 9 22 24c0 14-10 26-22 26S28 72 28 58Z"
           fill="url(#mbG)" stroke="#5a3a12" stroke-width="2.5" stroke-linejoin="round"/>
     <path d="M38 44q12-6 24 0M34 54q16-7 32 0" fill="none" stroke="#6a4718" stroke-width="1.4" opacity=".5"/>
     <!-- монеты -->
     <g stroke="#9a6a10" stroke-width="1.5">
       <circle cx="43" cy="58" r="7" fill="url(#mbCoin)"/>
       <circle cx="58" cy="61" r="7" fill="url(#mbCoin)"/>
       <circle cx="50" cy="70" r="7" fill="url(#mbCoin)"/>
     </g>
     <g fill="#9a6a10" font-family="'Russo One',system-ui,sans-serif" font-size="7" text-anchor="middle">
       <circle cx="43" cy="58" r="3.4" fill="none" stroke="#c98a1e" stroke-width="1"/>
       <circle cx="58" cy="61" r="3.4" fill="none" stroke="#c98a1e" stroke-width="1"/>
       <circle cx="50" cy="70" r="3.4" fill="none" stroke="#c98a1e" stroke-width="1"/>
     </g>
     <!-- лента WILD -->
     <rect x="14" y="74" width="72" height="18" rx="7" fill="url(#mbRib)" stroke="#6a3a08" stroke-width="2"/>
     <path d="M14 80h72" stroke="#fff" stroke-width="1" opacity=".3"/>
     <text x="50" y="87" text-anchor="middle" font-size="13" font-weight="900" fill="#4a1e00" font-family="'Russo One',system-ui,sans-serif" letter-spacing="1.5">WILD</text>`,
    rg('mbG', [[0, '#efe0b2'], [0.5, '#cda35c'], [1, '#8a5f22']]) +
      rg('mbCoin', [[0, '#fff6b4'], [0.55, '#ffcf52'], [1, '#c9881e']]) +
      lg('mbT', [[0, '#d9b876'], [1, '#9a6f32']]) +
      lg('mbRib', [[0, '#ffe59a'], [0.5, '#ffb53a'], [1, '#d9881e']]),
  ),
};
