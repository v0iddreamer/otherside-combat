/**
 * Vez das criaturas: o mapa fica em tons de cinza, menos a criatura da vez e os alvos dela.
 * Um filtro de cor do PIXI é posto no fundo da cena, nos tiles e nos tokens que não estão em foco.
 */
let filter = null;
const touched = new Set(); // objetos do canvas que receberam o filtro

function makeFilter() {
  if (filter) return filter;
  const F = PIXI.ColorMatrixFilter ?? PIXI.filters?.ColorMatrixFilter;
  if (!F) return null;
  filter = new F();
  filter.desaturate();
  filter.brightness(0.72, true);
  filter.__osc = true;
  return filter;
}

function add(obj) {
  if (!obj || obj.destroyed) return;
  const f = makeFilter();
  if (!f) return;
  const list = obj.filters ?? [];
  if (list.includes(f)) return;
  obj.filters = [...list, f];
  touched.add(obj);
}

function remove(obj) {
  if (!obj || obj.destroyed) {
    touched.delete(obj);
    return;
  }
  if (obj.filters?.length) {
    const rest = obj.filters.filter((x) => !x.__osc);
    if (rest.length !== obj.filters.length) obj.filters = rest.length ? rest : null;
  }
  touched.delete(obj);
}

/** on: liga/desliga o cinza; keep: ids de tokens que continuam coloridos. */
export function grayCanvas(on, keep = new Set()) {
  try {
    if (!canvas?.ready) return;
    const want = new Set();
    if (on) {
      for (const o of [canvas.primary?.background, canvas.primary?.foreground]) if (o) want.add(o);
      for (const t of canvas.tiles?.placeables ?? []) if (t.mesh) want.add(t.mesh);
      for (const t of canvas.tokens?.placeables ?? []) {
        if (keep.has(t.id) || keep.has(t.document?.id)) continue;
        if (t.mesh) want.add(t.mesh);
      }
    }
    for (const o of [...touched]) if (!want.has(o)) remove(o);
    for (const o of want) add(o);
  } catch (err) {
    console.warn('otherside-combat | cinza da vez das criaturas', err);
  }
}
