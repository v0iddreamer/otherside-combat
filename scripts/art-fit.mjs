/**
 * Enquadramento automático dos retratos (0.16.0): muita arte vem com sobra transparente em volta
 * (arte de token, por exemplo), e o personagem fica pequeno no quadro. Aqui medimos onde a imagem
 * tem pixel visível e ampliamos para o personagem ocupar a altura do quadro, centralizado.
 */
import { MODULE_ID, setting } from './util.mjs';

const boxes = new Map(); // src -> { x0, y0, x1, y1 } em frações da imagem (ou null se não deu para medir)
const waiting = new Map(); // src -> Promise

function measure(img) {
  const src = img.currentSrc || img.src;
  if (boxes.has(src)) return Promise.resolve(boxes.get(src));
  if (waiting.has(src)) return waiting.get(src);
  const p = new Promise((resolve) => {
    const probe = new Image();
    probe.crossOrigin = 'anonymous';
    probe.onload = () => {
      let box = null;
      try {
        const S = 160;
        const k = Math.min(1, S / Math.max(probe.naturalWidth, probe.naturalHeight));
        const w = Math.max(1, Math.round(probe.naturalWidth * k));
        const h = Math.max(1, Math.round(probe.naturalHeight * k));
        const cv = document.createElement('canvas');
        cv.width = w;
        cv.height = h;
        const ctx = cv.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(probe, 0, 0, w, h);
        const d = ctx.getImageData(0, 0, w, h).data;
        // massa de opacidade por linha e coluna; corta 1,5% de cada lado (ignora brilho fraco, sombra e sujeira)
        const rows = new Float64Array(h);
        const cols = new Float64Array(w);
        let total = 0;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const a = d[(y * w + x) * 4 + 3];
            if (a < 64) continue;
            rows[y] += a;
            cols[x] += a;
            total += a;
          }
        }
        const edge = (arr) => {
          const cut = total * 0.015;
          let lo = 0, hi = arr.length - 1, acc = 0;
          while (lo < arr.length && acc + arr[lo] <= cut) acc += arr[lo++];
          acc = 0;
          while (hi > lo && acc + arr[hi] <= cut) acc += arr[hi--];
          return [lo, hi + 1];
        };
        if (total > 0) {
          const [x0, x1] = edge(cols);
          const [y0, y1] = edge(rows);
          box = { x0: x0 / w, y0: y0 / h, x1: x1 / w, y1: y1 / h, ar: probe.naturalWidth / probe.naturalHeight, opaque: total / (w * h * 255) };
        }
        console.log(`${MODULE_ID} | enquadramento ${decodeURIComponent(src.split('/').pop()).slice(0, 60)}: ${box ? `x ${(box.x0 * 100).toFixed(0)}-${(box.x1 * 100).toFixed(0)}%, y ${(box.y0 * 100).toFixed(0)}-${(box.y1 * 100).toFixed(0)}%, opaco ${(box.opaque * 100).toFixed(0)}%` : 'imagem sem transparência'}`);
      } catch (err) {
        console.warn(`${MODULE_ID} | enquadramento: não consegui ler a imagem`, err);
        box = null; // imagem de outro site sem permissão: fica como está
      }
      boxes.set(src, box);
      waiting.delete(src);
      resolve(box);
    };
    probe.onerror = () => {
      console.warn(`${MODULE_ID} | enquadramento: a imagem não deixou ser lida (outro site sem permissão?). Uso o modo "preencher altura". ${src}`);
      boxes.set(src, null);
      waiting.delete(src);
      resolve(null);
    };
    probe.src = src;
  });
  waiting.set(src, p);
  return p;
}

function reset(img) {
  for (const k of ['inset', 'left', 'bottom', 'top', 'width', 'height', 'objectFit', 'objectPosition', 'maxWidth', 'maxHeight', 'position']) img.style[k] = '';
}

export const FLAG_FRAME = 'frame';

/** Ajuste manual salvo no ator (0.17.0): { h, x, b } em frações do quadro. */
export function frameOf(actor) {
  const f = actor?.getFlag?.(MODULE_ID, FLAG_FRAME);
  if (!f || !(f.h > 0) || !Number.isFinite(f.x) || !Number.isFinite(f.b)) return null;
  return { h: +f.h, x: +f.x, b: +f.b };
}

/** Texto curto para pôr em data-frame no <img> (o HTML leva o ajuste junto). */
export function frameAttr(actor) {
  const f = frameOf(actor);
  return f ? ` data-frame="${f.h.toFixed(4)},${f.x.toFixed(4)},${f.b.toFixed(4)}"` : '';
}

function parseFrame(img) {
  const raw = img?.dataset?.frame;
  if (!raw) return null;
  const [h, x, b] = raw.split(',').map(Number);
  return h > 0 && Number.isFinite(x) && Number.isFinite(b) ? { h, x, b } : null;
}

/**
 * Põe a imagem no quadro: h = altura da imagem / altura do quadro; x = centro da imagem (fração da largura);
 * b = distância da base da imagem até a base do quadro (fração da altura, negativa = passa para baixo).
 */
export function applyFrame(img, f, W, H) {
  const ar = img.naturalWidth / img.naturalHeight || 1;
  const ih = f.h * H;
  const iw = ih * ar;
  img.style.position = 'absolute';
  img.style.inset = 'auto';
  img.style.top = 'auto';
  img.style.objectFit = 'fill';
  img.style.objectPosition = '';
  // o Foundry limita img a 100% da largura: sem isso a arte ampliada fica achatada
  img.style.maxWidth = 'none';
  img.style.maxHeight = 'none';
  img.style.width = `${iw.toFixed(1)}px`;
  img.style.height = `${ih.toFixed(1)}px`;
  img.style.left = `${(f.x * W - iw / 2).toFixed(1)}px`;
  img.style.bottom = `${(f.b * H).toFixed(1)}px`;
}

/**
 * Enquadramento automático em frações do quadro. Quem manda é a altura: o personagem ocupa `fill` da altura,
 * e só encolhe se ficar largo demais (mais de maxW vezes a largura do quadro). Sem medida (imagem de outro
 * site, por exemplo): arte mais larga que o quadro preenche a altura e corta as laterais.
 */
export function autoFrame(box, ar, W, H, { fill = 0.97, cx = 0.5, maxW = 2.2 } = {}) {
  if (!box) {
    if (ar > (W / H) * 1.1) return { h: 1, x: 0.5, b: 0 };
    return null;
  }
  const bw = box.x1 - box.x0;
  const bh = box.y1 - box.y0;
  if (bh > 0.96 && bw > 0.96) return null; // arte recortada certinho
  let ih = (H * fill) / bh;
  if (bw * ih * ar > W * maxW) ih = (W * maxW) / (bw * ar);
  const iw = ih * ar;
  const left = W * cx - (box.x0 + bw / 2) * iw;
  return { h: ih / H, x: (left + iw / 2) / W, b: (-(1 - box.y1) * ih) / H };
}

/** Mede a arte (para o editor começar do enquadramento automático). */
export function measureArt(img) {
  return measure(img);
}

/**
 * Ajusta uma imagem ao quadro do elemento pai. O ajuste manual (data-frame) sempre ganha do automático.
 * manualOnly: só aplica o ajuste manual (cut-in), sem enquadramento automático.
 */
export async function fitArt(img, opts = {}) {
  if (!img) return;
  if (!img.complete || !img.naturalWidth) {
    img.addEventListener('load', () => fitArt(img, opts), { once: true });
    return;
  }
  const host = img.parentElement;
  const W = host?.offsetWidth;
  const H = host?.offsetHeight;
  if (!W || !H) return;
  const manual = parseFrame(img);
  if (manual) return applyFrame(img, manual, W, H);
  if (opts.manualOnly || setting('autoFrame') === false) return reset(img);
  const box = await measure(img);
  const f = autoFrame(box, img.naturalWidth / img.naturalHeight, W, H, opts);
  if (!f) return reset(img);
  applyFrame(img, f, W, H);
}

export function fitAll(root, sel, opts) {
  for (const img of root?.querySelectorAll?.(sel) ?? []) fitArt(img, opts);
}

export const ART_FIT_ID = MODULE_ID;

export function installPortraitFallback(root) {
  const portraitFallback = new URL('../styles/portrait.svg', import.meta.url).href;
  // Capture também imagens criadas depois, sem substituir onerror do cut-in.
  root.addEventListener('error', ({ target }) => {
    if (!(target instanceof HTMLImageElement) || !target.matches('.osc-ci-art img,.osc-bust-img,.osc-def-img,.osc-il-hero img,.osc-il-focus img,.osc-scan-img,.osc-xnpc img,.osc-xenc-row img,.osc-trow img')) return;
    if (target.getAttribute('src') === portraitFallback) return;
    target.removeAttribute('data-frame');
    target.src = portraitFallback;
  }, true);
}
