/**
 * Personalização de cada pessoa (0.18.0). Tudo fica salvo só neste computador (setting client 'personal'),
 * então o jogador mexe à vontade sem mudar a tela do mestre, dos outros jogadores ou do OBS.
 * Painel: botão 🎨 PERSONALIZAR, com prévia ao vivo; SALVAR grava, CANCELAR volta como estava.
 */
import { MODULE_ID, esc, setting, isStreamUser } from './util.mjs';
import { THEMES } from './settings.mjs';
import { isActiveGM } from './core/bus.mjs';
import { quiet } from './core/log.mjs';

export const FONTS = {
  jersey: ['Jersey (pixel largo)', "'OSC Jersey', sans-serif"],
  vt: ['VT323 (terminal)', "'OSC VT', monospace"],
  mono: ['Share Tech Mono', "'OSC Mono', monospace"],
  pixel: ['Pixelify (pixel redondo)', "'OSC Pixel', sans-serif"],
  chakra: ['Chakra Petch (tech)', "'OSC Chakra', sans-serif"],
  anton: ['Anton (condensada)', "'OSC Anton', sans-serif"],
  cinzel: ['Cinzel (fantasia)', "'OSC Cinzel', serif"],
  system: ['Do sistema (mais legível)', "system-ui, 'Segoe UI', Arial, sans-serif"],
};

const HIDE = {
  banner: 'Banner grande do chefe',
  minis: 'Barras pequenas dos inimigos',
  strip: 'Faixa "RODADA · VEZ DOS…"',
  conds: 'Condições acima dos cards',
  pops: 'Números de dano e cura',
  worldnames: 'Nomes embaixo dos tokens',
};

export const DEFAULTS = {
  theme: '', // '' = igual ao da mesa
  accent: '',
  accent2: '',
  life: '',
  mana: '',
  fTitle: '',
  fCmd: '',
  fText: '',
  opacity: 100,
  corners: 'square',
  glitch: 'table', // table = igual à mesa
  heroColors: true,
  hide: {},
};

let preview = null; // durante o painel: { p, s: { uiScale, bigText } }

/** 0.21.0: o mestre publica a personalização dele (setting do mundo) para a tela da Transmissão. */
export async function shareGmPersonal(p = null) {
  if (!game.user.isGM || !isActiveGM()) return;
  let mine = p;
  try {
    mine = { ...(mine ?? game.settings.get(MODULE_ID, 'personal') ?? {}), _uiScale: Number(setting('uiScale')) || 100, _bigText: setting('bigText') !== false, _layout: foundry.utils.deepClone(setting('layout') ?? {}) };
    const cur = game.settings.get(MODULE_ID, 'gmPersonal') ?? {};
    if (JSON.stringify(cur) === JSON.stringify(mine)) return;
    await game.settings.set(MODULE_ID, 'gmPersonal', foundry.utils.deepClone(mine));
  } catch (err) {
    quiet('personal: sem permissão ou antes do registro', err);
  }
}

export function getPersonal() {
  if (preview) return preview.p;
  let saved = {};
  try {
    saved = game.settings.get(MODULE_ID, 'personal') ?? {};
    // 0.21.0: o usuário Transmissão usa a personalização do mestre (tema, cores, fontes, cantos...)
    if (isStreamUser() && setting('streamFollowsGm') !== false) saved = game.settings.get(MODULE_ID, 'gmPersonal') ?? {};
  } catch (err) {
    quiet('personal: antes do registro', err);
  }
  return { ...DEFAULTS, ...saved, hide: { ...(saved.hide ?? {}) } };
}

/** setting() que respeita a prévia do painel (tamanho e texto grande). */
export function pset(key) {
  if (preview && key in preview.s) return preview.s[key];
  // 0.21.2: a Transmissão usa também o tamanho e o texto grande do mestre (fica idêntica à tela dele)
  if ((key === 'uiScale' || key === 'bigText') && isStreamUser() && setting('streamFollowsGm') !== false) {
    const g = setting('gmPersonal') ?? {};
    const v = key === 'uiScale' ? g._uiScale : g._bigText;
    if (v !== undefined) return v;
  }
  return setting(key);
}

const isHex = (v) => /^#[0-9a-f]{6}$/i.test(String(v ?? ''));
function inkFor(hex) {
  const n = parseInt(hex.slice(1), 16);
  const l = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return l > 0.6 ? '#0a0a12' : '#ffffff';
}

let styleEl = null;
let lastKey = '';

/** Aplica as escolhas pessoais no #osc-root. Chamado a cada desenho (barato: só refaz se mudou). */
export function applyPersonal(root) {
  if (!root) return;
  const p = getPersonal();
  if (p.theme && THEMES[p.theme]) root.dataset.theme = p.theme;
  if (p.glitch === 'on') root.dataset.glitch = '1';
  if (p.glitch === 'off') root.dataset.glitch = '0';
  root.dataset.corners = p.corners === 'round' ? 'round' : 'square';
  for (const k of Object.keys(HIDE)) root.dataset[`hide${k[0].toUpperCase()}${k.slice(1)}`] = p.hide?.[k] ? '1' : '0';

  const key = JSON.stringify([root.dataset.theme, p.accent, p.accent2, p.life, p.mana, p.fTitle, p.fCmd, p.fText, p.opacity]);
  if (key === lastKey) return;
  lastKey = key;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'osc-personal-style';
    document.head.appendChild(styleEl);
  }
  const v = [];
  if (isHex(p.accent)) v.push(`--accent:${p.accent}`, `--rgb-a:${p.accent}`, `--cmd-hot-bg:${p.accent}`, `--cmd-hot-ink:${inkFor(p.accent)}`, `--ci-band1:${p.accent}`);
  if (isHex(p.accent2)) v.push(`--rgb-b:${p.accent2}`, `--halo:${p.accent2}`, `--ally:${p.accent2}`);
  if (isHex(p.life)) v.push(`--life:${p.life}`);
  if (isHex(p.mana)) v.push(`--mana:${p.mana}`);
  if (FONTS[p.fTitle]) v.push(`--f-title:${FONTS[p.fTitle][1]}`);
  if (FONTS[p.fCmd]) v.push(`--f-px:${FONTS[p.fCmd][1]}`);
  if (FONTS[p.fText]) v.push(`--f-ui:${FONTS[p.fText][1]}`);
  const op = Math.max(40, Math.min(100, Number(p.opacity) || 100));
  if (op < 100) {
    // a cor do painel vem do tema: lê sem a personalização e mistura com transparente
    styleEl.textContent = '';
    const cs = getComputedStyle(root);
    const panel = cs.getPropertyValue('--panel').trim() || '#0a1433';
    v.push(`--panel:color-mix(in srgb, ${panel} ${op}%, transparent)`, `--panel-a:color-mix(in srgb, ${panel} ${Math.round(op * 0.94)}%, transparent)`);
  }
  styleEl.textContent = v.length ? `html body #osc-root[data-theme]{${v.join(';')}}` : '';
}

/* ------------------------------------------------------------------ */
/* Painel                                                              */
/* ------------------------------------------------------------------ */

const opt = (val, label, cur) => `<option value="${esc(val)}"${String(cur) === String(val) ? ' selected' : ''}>${esc(label)}</option>`;

const VAR_OF = { accent: '--accent', accent2: '--rgb-b', life: '--life', mana: '--mana' };
function themeColor(k) {
  const v = getComputedStyle(document.getElementById('osc-root') ?? document.body).getPropertyValue(VAR_OF[k]).trim();
  return isHex(v) ? v : '#ff2fb4';
}

function colorRow(k, label, p) {
  const on = isHex(p[k]);
  return `<label class="osc-pz-color"><span>${label}</span>
    <input type="color" data-k="${k}" value="${on ? p[k] : themeColor(k)}"${on ? '' : ' disabled'}>
    <span class="osc-pz-chk"><input type="checkbox" data-theme-color="${k}"${on ? '' : ' checked'}> do tema</span></label>`;
}

function fontSelect(k, label, p) {
  return `<label><span>${label}</span><select data-k="${k}">${opt('', 'Do tema', p[k])}${Object.entries(FONTS).map(([id, [name]]) => opt(id, name, p[k])).join('')}</select></label>`;
}

export function openPersonalize(refresh) {
  document.querySelector('.osc-pz')?.remove();
  const saved = getPersonal();
  const s0 = { uiScale: Number(setting('uiScale')) || 100, bigText: setting('bigText') !== false, reduceFx: setting('reduceFx') === true, showCutIns: setting('showCutIns') !== false, sfxVolume: Number(setting('sfxVolume') ?? 50) };
  preview = { p: structuredClone(saved), s: { uiScale: s0.uiScale, bigText: s0.bigText } };
  const fx = { ...s0 };
  const p = preview.p;
  const tableTheme = setting('theme') || 'otherside';
  const el = document.createElement('div');
  el.className = 'osc-pz';
  const draw = () => {
    el.innerHTML = `<div class="osc-pz-head"><b>🎨 PERSONALIZAR HUD</b><small>Só na sua tela. O mestre e o OBS não mudam.</small></div>
    <div class="osc-pz-body">
      <section><h4>TEMA</h4>
        <label><span>Tema</span><select data-k="theme">${opt('', `Igual ao da mesa (${(THEMES[tableTheme] ?? '').split(':')[0]})`, p.theme)}${Object.entries(THEMES).map(([id, d]) => opt(id, d.split(':')[0], p.theme)).join('')}</select></label>
      </section>
      <section><h4>CORES</h4>
        ${colorRow('accent', 'Principal', p)}${colorRow('accent2', 'Secundária', p)}${colorRow('life', 'Vida (PV)', p)}${colorRow('mana', 'Mana (PM)', p)}
      </section>
      <section><h4>FONTES</h4>
        ${fontSelect('fTitle', 'Títulos', p)}${fontSelect('fCmd', 'Comandos', p)}${fontSelect('fText', 'Textos', p)}
      </section>
      <section><h4>TAMANHO E FORMA</h4>
        <label><span>Tamanho da HUD <em data-out="uiScale">${preview.s.uiScale}%</em></span><input type="range" min="70" max="140" step="5" data-s="uiScale" value="${preview.s.uiScale}"></label>
        <label class="osc-pz-chk"><input type="checkbox" data-s="bigText"${preview.s.bigText ? ' checked' : ''}> Texto grande nos menus e cards</label>
        <label><span>Opacidade dos painéis <em data-out="opacity">${p.opacity}%</em></span><input type="range" min="40" max="100" step="5" data-k="opacity" value="${p.opacity}"></label>
        <label><span>Cantos</span><select data-k="corners">${opt('square', 'Retos', p.corners)}${opt('round', 'Arredondados', p.corners)}</select></label>
      </section>
      <section><h4>EFEITOS</h4>
        <label><span>Glitch</span><select data-k="glitch">${opt('table', 'Igual ao da mesa', p.glitch)}${opt('on', 'Ligado', p.glitch)}${opt('off', 'Desligado', p.glitch)}</select></label>
        <label class="osc-pz-chk"><input type="checkbox" data-fx="reduceFx"${fx.reduceFx ? ' checked' : ''}> Reduzir efeitos (sem tremidas e flashes)</label>
        <label class="osc-pz-chk"><input type="checkbox" data-fx="showCutIns"${fx.showCutIns ? ' checked' : ''}> Mostrar cut-ins</label>
        <label><span>Volume dos sons <em data-out="sfxVolume">${fx.sfxVolume}%</em></span><input type="range" min="0" max="100" step="5" data-fx="sfxVolume" value="${fx.sfxVolume}"></label>
      </section>
      <section><h4>ESCONDER</h4>
        ${Object.entries(HIDE).map(([k, l]) => `<label class="osc-pz-chk"><input type="checkbox" data-hide="${k}"${p.hide?.[k] ? ' checked' : ''}> ${esc(l)}</label>`).join('')}
      </section>
      <section><h4>COMPARTILHAR</h4>
        <div class="osc-pz-row"><button type="button" data-a="copy">COPIAR CÓDIGO</button><button type="button" data-a="paste">COLAR CÓDIGO</button></div>
        <textarea class="osc-pz-code" hidden placeholder="Cole aqui o código de um amigo e clique em APLICAR"></textarea>
        <button type="button" class="osc-pz-apply" data-a="apply" hidden>APLICAR</button>
      </section>
    </div>
    <div class="osc-pz-foot"><button type="button" data-a="reset">PADRÃO</button><span></span><button type="button" data-a="cancel">CANCELAR</button><button type="button" data-a="save" class="is-main">SALVAR</button></div>`;
  };
  draw();
  document.body.appendChild(el);
  const live = () => {
    lastKey = '';
    refresh();
  };

  el.addEventListener('input', (ev) => {
    const t = ev.target;
    if (t.dataset.k) {
      const k = t.dataset.k;
      p[k] = t.type === 'checkbox' ? t.checked : t.type === 'range' ? Number(t.value) : t.value;
      const out = el.querySelector(`[data-out="${k}"]`);
      if (out) out.textContent = `${t.value}%`;
    } else if (t.dataset.s) {
      const k = t.dataset.s;
      preview.s[k] = t.type === 'checkbox' ? t.checked : Number(t.value);
      const out = el.querySelector(`[data-out="${k}"]`);
      if (out) out.textContent = `${t.value}%`;
    } else if (t.dataset.themeColor) {
      const k = t.dataset.themeColor;
      const inp = el.querySelector(`input[type="color"][data-k="${k}"]`);
      inp.disabled = t.checked;
      p[k] = t.checked ? '' : inp.value;
    } else if (t.dataset.hide) {
      p.hide = { ...p.hide, [t.dataset.hide]: t.checked };
    } else if (t.dataset.fx) {
      const k = t.dataset.fx;
      fx[k] = t.type === 'range' ? Number(t.value) : t.checked;
      const out = el.querySelector(`[data-out="${k}"]`);
      if (out) out.textContent = `${t.value}%`;
      return;
    } else return;
    live();
  });

  const close = () => {
    preview = null;
    el.remove();
    live();
  };
  el.addEventListener('click', async (ev) => {
    const a = ev.target.closest('button')?.dataset.a;
    if (!a) return;
    if (a === 'cancel') return close();
    if (a === 'reset') {
      preview.p = structuredClone(DEFAULTS);
      preview.s = { uiScale: 100, bigText: true };
      fx.reduceFx = false;
      fx.showCutIns = true;
      fx.sfxVolume = 50;
      Object.assign(p, preview.p);
      preview.p = p;
      draw();
      return live();
    }
    if (a === 'copy') {
      const code = `OSC1:${btoa(unescape(encodeURIComponent(JSON.stringify({ p, s: preview.s }))))}`;
      try {
        await navigator.clipboard.writeText(code);
        ui.notifications?.info('Código copiado. Mande para quem quiser o mesmo visual.');
      } catch (_e) {
        const ta = el.querySelector('.osc-pz-code');
        ta.hidden = false;
        ta.value = code;
        ta.select();
      }
      return;
    }
    if (a === 'paste') {
      el.querySelector('.osc-pz-code').hidden = false;
      el.querySelector('.osc-pz-apply').hidden = false;
      return;
    }
    if (a === 'apply') {
      try {
        const raw = el.querySelector('.osc-pz-code').value.trim().replace(/^OSC1:/, '');
        const data = JSON.parse(decodeURIComponent(escape(atob(raw))));
        Object.assign(p, structuredClone(DEFAULTS), data.p ?? {});
        Object.assign(preview.s, data.s ?? {});
        draw();
        live();
      } catch (_e) {
        ui.notifications?.warn('Esse código não parece ser do Otherside.');
      }
      return;
    }
    if (a === 'save') {
      const keep = { ...p, hide: { ...p.hide } };
      const s = { ...preview.s };
      preview = null;
      el.remove();
      await game.settings.set(MODULE_ID, 'personal', keep);
      if (s.uiScale !== s0.uiScale) await game.settings.set(MODULE_ID, 'uiScale', s.uiScale);
      if (s.bigText !== s0.bigText) await game.settings.set(MODULE_ID, 'bigText', s.bigText);
      if (fx.reduceFx !== s0.reduceFx) await game.settings.set(MODULE_ID, 'reduceFx', fx.reduceFx);
      if (game.user.isGM) await shareGmPersonal(keep);
      if (fx.showCutIns !== s0.showCutIns) await game.settings.set(MODULE_ID, 'showCutIns', fx.showCutIns);
      if (fx.sfxVolume !== s0.sfxVolume) await game.settings.set(MODULE_ID, 'sfxVolume', fx.sfxVolume);
      lastKey = '';
      refresh();
      ui.notifications?.info('Visual salvo só na sua tela.');
    }
  });
}
