// Фон лобби: размытая витрина из символов игр.
// Размытие в CSS на движущемся слое браузер пересчитывает каждый кадр — в лобби это съедало
// почти всё время отрисовки. Поэтому витрина один раз «запекается»: символы рисуются на canvas
// с теми же фильтрами, что дал бы CSS, и дальше движется уже готовая картинка.
// Пока картинка готовится (или если браузер не умеет фильтры на canvas), видна обычная
// разметка с CSS-фильтром — на вид то же самое.

const ART_FILTER = 'blur(11px) brightness(.85) saturate(1.35)';
// запас вокруг символа: у части символов фигуры и тени выходят за рамку viewBox
const BLEED = 0.25;

const toDataUrl = (svgText) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`;

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

// Внешние картинки внутри SVG (href на файл) в SVG-картинке не грузятся — вкладываем их как data:.
const inlined = new Map();
async function inlineImages(svg) {
  for (const node of svg.querySelectorAll('image')) {
    const href = node.getAttribute('href') || node.getAttribute('xlink:href');
    if (!href || href.startsWith('data:')) continue;
    if (!inlined.has(href)) {
      inlined.set(href, fetch(href).then(async (r) => {
        const type = r.headers.get('content-type') || '';
        if (type.includes('svg')) return toDataUrl(await r.text());
        const blob = await r.blob();
        return await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); });
      }));
    }
    node.setAttribute('href', await inlined.get(href));
  }
}

// SVG символа как отдельная картинка: с запасом по краям, с цветом currentColor страницы.
async function symbolImage(svgEl, w, h) {
  const clone = svgEl.cloneNode(true);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const vb = (svgEl.getAttribute('viewBox') || `0 0 ${w} ${h}`).split(/[\s,]+/).map(Number);
  const [vx, vy, vw, vh] = vb;
  const bx = vw * BLEED;
  const by = vh * BLEED;
  clone.setAttribute('viewBox', `${vx - bx} ${vy - by} ${vw + bx * 2} ${vh + by * 2}`);
  clone.setAttribute('width', String(Math.round(w * (1 + BLEED * 2))));
  clone.setAttribute('height', String(Math.round(h * (1 + BLEED * 2))));
  clone.setAttribute('overflow', 'visible');
  clone.removeAttribute('class');
  clone.style.cssText = `color:${getComputedStyle(svgEl).color}`;
  await inlineImages(clone);
  return loadImage(toDataUrl(new XMLSerializer().serializeToString(clone)));
}

function canvasFilterSupported() {
  const c = document.createElement('canvas').getContext('2d');
  if (!c || typeof c.filter !== 'string') return false;
  c.filter = 'blur(2px)';
  return c.filter === 'blur(2px)';
}

let token = 0;

/**
 * Заменяет разметку витрины на готовую размытую картинку того же вида.
 * art — элемент .lobby-reels-art (сетка из <i><svg/></i> с CSS-фильтром).
 */
export async function bakeLobbyArt(art) {
  if (!art || !canvasFilterSupported()) return false;
  const my = ++token;
  const W = art.offsetWidth;
  const H = art.offsetHeight;
  if (!W || !H) return false;

  // где стоит каждый символ — в собственных координатах слоя (без поворота и масштаба родителя)
  const items = [];
  for (const cell of art.querySelectorAll('i')) {
    const svg = cell.querySelector('svg');
    if (!svg) continue;
    const cs = getComputedStyle(svg);
    const w = parseFloat(cs.width);
    const h = parseFloat(cs.height);
    if (!w || !h) continue;
    items.push({
      svg,
      x: cell.offsetLeft + (cell.offsetWidth - w) / 2,
      y: cell.offsetTop + (cell.offsetHeight - h) / 2,
      w, h,
      filter: cs.filter && cs.filter !== 'none' ? cs.filter : 'none',
    });
  }
  if (!items.length) return false;

  // одинаковые символы готовим один раз
  const cache = new Map();
  let images;
  try {
    images = await Promise.all(items.map((it) => {
      const key = `${it.svg.outerHTML}|${it.w}x${it.h}`;
      if (!cache.has(key)) cache.set(key, symbolImage(it.svg, it.w, it.h));
      return cache.get(key);
    }));
  } catch {
    return false; // что-то не загрузилось — остаётся обычная разметка
  }
  if (my !== token || !art.isConnected) return false;

  const sharp = document.createElement('canvas');
  sharp.width = W;
  sharp.height = H;
  const sg = sharp.getContext('2d');
  items.forEach((it, i) => {
    const bw = it.w * BLEED;
    const bh = it.h * BLEED;
    sg.filter = it.filter; // собственная тень символа, как у него в CSS
    sg.drawImage(images[i], it.x - bw, it.y - bh, it.w + bw * 2, it.h + bh * 2);
  });
  sg.filter = 'none';

  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  out.className = 'lobby-reels-baked';
  const og = out.getContext('2d');
  og.filter = ART_FILTER;
  og.drawImage(sharp, 0, 0);

  art.replaceChildren(out);
  art.classList.add('is-baked');
  return true;
}
