/**
 * Cor de cada herói: na vez dele, a interface inteira (menus, molduras, cut-in) troca para a cor dele.
 * Fora da vez de um herói (criaturas, sem turno), volta para o tema neutro da mesa.
 * A cor fica guardada no ator (flag), então vale para todo mundo e em todas as sessões.
 */
import { MODULE_ID, esc, setting } from './util.mjs';

export const FLAG_COLOR = 'color';

export const PRESETS = [
  ['#ff2fb4', 'Rosa'], ['#22f0ff', 'Ciano'], ['#c6ff3d', 'Lima'], ['#ffc94a', 'Ouro'],
  ['#ff7a3d', 'Laranja'], ['#ff3c50', 'Vermelho'], ['#9b6bff', 'Violeta'], ['#4d8bff', 'Azul'],
  ['#6dffa0', 'Verde'], ['#ffffff', 'Branco'],
];

export const colorOf = (actor) => {
  const c = actor?.getFlag?.(MODULE_ID, FLAG_COLOR);
  return typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : null;
};

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(hex, other, t) {
  const a = rgb(hex);
  const b = rgb(other);
  const m = a.map((v, i) => Math.round(v + (b[i] - v) * t));
  return `#${m.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}
/** Texto legível por cima da cor (preto em cores claras, branco nas escuras). */
function inkFor(hex) {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return L > 0.36 ? '#0a0a14' : '#ffffff';
}

const VARS = ['--accent', '--halo', '--rgb-a', '--cmd-hot-bg', '--cmd-hot-ink', '--ci-band1', '--ci-foe-band3'];
let current = null;

/** Aplica (ou tira) a cor do herói da vez no #osc-root. */
export function applyHeroColor(root, actor) {
  if (!root) return;
  // 0.21.0 (Luan): a cor do herói é da mesa e aparece igual para todos; só o tema é pessoal
  const on = setting('heroColors') !== false;
  const hex = on && actor ? colorOf(actor) : null;
  if (hex === current) return;
  current = hex;
  if (!hex) {
    for (const v of VARS) root.style.removeProperty(v);
    root.dataset.heroColor = '';
    return;
  }
  const st = root.style;
  st.setProperty('--accent', hex);
  st.setProperty('--halo', mix(hex, '#ffffff', 0.55));
  st.setProperty('--rgb-a', hex);
  st.setProperty('--cmd-hot-bg', hex);
  st.setProperty('--cmd-hot-ink', inkFor(hex));
  st.setProperty('--ci-band1', hex);
  root.dataset.heroColor = hex;
  // um flash curto marca a troca de cor
  root.classList.remove('osc-recolor');
  void root.offsetWidth;
  root.classList.add('osc-recolor');
  setTimeout(() => root.classList.remove('osc-recolor'), 700);
}

/** Janela para escolher a cor do personagem. */
export async function pickHeroColor(actor) {
  if (!actor?.isOwner) return;
  const cur = colorOf(actor) ?? '#ff2fb4';
  const sw = PRESETS.map(([hex, name]) => `<button type="button" class="osc-sw" data-hex="${hex}" title="${esc(name)}" style="--sw:${hex}"></button>`).join('');
  const content = `<p>Na vez de <b>${esc(actor.name)}</b>, a interface toda troca para esta cor. Fora da vez dele, volta ao tema da mesa.</p>
    <div class="osc-swatches">${sw}</div>
    <label class="osc-colorrow">Outra cor: <input type="color" name="c" value="${cur}"></label>`;
  const res = await foundry.applications.api.DialogV2.wait({
    window: { title: `Cor de ${actor.name}` },
    content,
    render: (_ev, dlg) => {
      const el = dlg.element ?? dlg;
      const input = el.querySelector('input[name=c]');
      for (const b of el.querySelectorAll('.osc-sw')) b.addEventListener('click', () => { input.value = b.dataset.hex; });
    },
    buttons: [
      { action: 'ok', label: 'Usar esta cor', default: true, callback: (_ev, btn) => btn.form.querySelector('input[name=c]').value },
      { action: 'none', label: 'Sem cor (tema da mesa)', callback: () => '' },
      { action: 'cancel', label: 'Cancelar' },
    ],
    rejectClose: false,
  });
  if (res === '') return actor.unsetFlag(MODULE_ID, FLAG_COLOR);
  if (typeof res === 'string' && /^#[0-9a-f]{6}$/i.test(res)) return actor.setFlag(MODULE_ID, FLAG_COLOR, res.toLowerCase());
}

/**
 * 0.21.0: cores do tema da mesa SEM a cor do herói da vez (--foe-a/--foe-b), para as barras dos inimigos
 * seguirem o tema do mestre mesmo quando a interface troca para a cor de um herói.
 */
let foeKey = '';
export function syncFoeColors(root) {
  if (!root) return;
  const st = root.style;
  const keep = VARS.map((v) => [v, st.getPropertyValue(v)]);
  for (const [v] of keep) st.removeProperty(v);
  const cs = getComputedStyle(root);
  const a = cs.getPropertyValue('--accent').trim();
  const b = (cs.getPropertyValue('--rgb-b').trim() || cs.getPropertyValue('--halo').trim());
  for (const [v, val] of keep) if (val) st.setProperty(v, val);
  const key = `${a}|${b}`;
  if (key === foeKey && st.getPropertyValue('--foe-a')) return;
  foeKey = key;
  if (a) st.setProperty('--foe-a', a);
  if (b) st.setProperty('--foe-b', b);
}
