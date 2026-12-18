/**
 * Ficha do inimigo depois de Estudar (0.19.0), no estilo "scan" de JRPG.
 * O FU dispara projectfu.events.study (no computador que resolveu o teste, quase sempre o do mestre);
 * daqui a ficha vai para todas as telas pelo socket do módulo. Mostra só o que o resultado revela:
 *   básico  (10+, ou 7+ na regra revisada): espécie, patente, PV e PM
 *   completo (13+ / 10+): + traços, atributos, defesas e afinidades
 *   detalhado (16+ / 13+): + ataques e magias
 */
import { Shell } from './features/shell/shell.mjs';
import { MODULE_ID, esc, num, setting } from './util.mjs';
import * as FU from './fu.mjs';
import { sfx } from './sfx.mjs';
import { Bus } from './core/bus.mjs';
import { quiet } from './core/log.mjs';

const ELEM = [
  ['physical', 'FÍSICO'], ['air', 'AR'], ['bolt', 'RAIO'], ['dark', 'TREVAS'], ['earth', 'TERRA'],
  ['fire', 'FOGO'], ['ice', 'GELO'], ['light', 'LUZ'], ['poison', 'VENENO'],
];
const AFF = { '-1': ['VUL', 'is-vul'], 0: ['—', 'is-norm'], 1: ['RES', 'is-res'], 2: ['IMU', 'is-imu'], 3: ['ABS', 'is-abs'] };
const SPECIES = { beast: 'BESTA', construct: 'CONSTRUTO', demon: 'DEMÔNIO', elemental: 'ELEMENTAL', humanoid: 'HUMANOIDE', monster: 'MONSTRO', plant: 'PLANTA', undead: 'MORTO-VIVO', custom: '' };
const ATTR = [['dex', 'DES'], ['ins', 'AST'], ['mig', 'VIG'], ['wlp', 'VON']];

let layer = null;
let timer = null;

function tiers() {
  let revised = false;
  try {
    revised = !!game.settings.get('projectfu', 'useRevisedStudyRule');
  } catch (err) {
    quiet('scan: sem a regra', err);
  }
  return revised ? [7, 10, 13] : [10, 13, 16];
}

function level(result) {
  const [a, b, c] = tiers();
  if (result >= c) return 3;
  if (result >= b) return 2;
  if (result >= a) return 1;
  return 0;
}

function cardHtml(actor, lv, result) {
  const s = actor.system ?? {};
  const { hp, mp } = FU.res(actor);
  const rank = s.villain?.value ? FU.VILLAIN_PT[s.villain.value] : FU.RANK_PT[s.rank?.value] ?? '';
  const sp = SPECIES[s.species?.value] ?? '';
  const lvl = num(s.level?.value);
  const lines = [];
  lines.push(`<div class="osc-scan-row"><span>PV</span><b class="osc-hpn">${hp.value} / ${hp.max}</b><span>PM</span><b class="osc-mpn">${mp.value} / ${mp.max}</b></div>`);
  if (lv >= 2) {
    const attrs = ATTR.map(([k, l]) => `<span class="osc-scan-attr"><small>${l}</small>d${num(s.attributes?.[k]?.current ?? s.attributes?.[k]?.base) || '?'}</span>`).join('');
    const def = num(s.derived?.def?.value);
    const mdef = num(s.derived?.mdef?.value);
    lines.push(`<div class="osc-scan-attrs">${attrs}<span class="osc-scan-attr"><small>DEF</small>${def}</span><span class="osc-scan-attr"><small>D.MAG</small>${mdef}</span></div>`);
    const aff = ELEM.map(([k, l]) => {
      const v = s.affinities?.[k]?.current ?? s.affinities?.[k]?.base ?? 0;
      const [txt, cls] = AFF[String(v)] ?? AFF[0];
      return `<span class="osc-scan-aff ${cls}"><img src="systems/projectfu/styles/static/affinities/icons/${k}.png" alt="" onerror="this.remove()"><small>${l}</small><b>${txt}</b></span>`;
    }).join('');
    lines.push(`<div class="osc-scan-affs">${aff}</div>`);
    const traits = String(s.traits?.value ?? '').trim();
    if (traits) lines.push(`<div class="osc-scan-traits"><small>TRAÇOS</small> ${esc(traits)}</div>`);
  }
  if (lv >= 3) {
    const atk = (FU.attacksOf?.(actor) ?? []).map((i) => i.name);
    const spl = (FU.spellsOf?.(actor) ?? []).map((i) => i.name);
    if (atk.length) lines.push(`<div class="osc-scan-list"><small>ATAQUES</small> ${esc(atk.join(' · '))}</div>`);
    if (spl.length) lines.push(`<div class="osc-scan-list"><small>MAGIAS</small> ${esc(spl.join(' · '))}</div>`);
  }
  const next = tiers()[lv];
  const more = lv < 3 ? `<div class="osc-scan-more">${lv === 0 ? 'NADA REVELADO' : 'MAIS DADOS'} COM ${next}+</div>` : '<div class="osc-scan-more is-full">ANÁLISE COMPLETA</div>';
  return `<div class="osc-scan-card osc-neon">
    <div class="osc-scan-top"><img class="osc-scan-img" src="${esc(FU.artOf(actor))}" alt="">
      <div class="osc-scan-id"><div class="osc-scan-kick">ANÁLISE · ${esc(String(result))}</div>
      <div class="osc-scan-name osc-rgb">${esc(actor.name.toUpperCase())}</div>
      <div class="osc-scan-sub">${esc([sp, rank, lvl ? `NÍVEL ${lvl}` : ''].filter(Boolean).join(' · '))}</div></div></div>
    ${lv >= 1 ? lines.join('') : ''}${more}
    <i class="osc-scan-beam"></i></div>`;
}

function show(actors, result, who) {
  if (setting('scanCard') === false || !actors.length) return;
  const root = document.getElementById('osc-root');
  if (!root) return;
  const lv = level(result);
  layer?.remove();
  layer = document.createElement('div');
  layer.className = 'osc-scan osc-z4';
  layer.innerHTML = `<div class="osc-scan-head"><span>${esc((who ?? '').toUpperCase())} ESTUDOU</span><button type="button" class="osc-scan-x" title="Fechar">✕</button></div>
    <div class="osc-scan-cards">${actors.slice(0, 3).map((a) => cardHtml(a, lv, result)).join('')}</div>`;
  root.appendChild(layer);
  Shell.center('scan', layer, true);
  sfx('scan');
  layer.querySelector('.osc-scan-x').addEventListener('click', () => close());
  clearTimeout(timer);
  timer = setTimeout(close, lv >= 2 ? 14000 : 8000);
}

function close() {
  clearTimeout(timer);
  const el = layer;
  layer = null;
  Shell.center('scan', null, false);
  if (!el) return;
  el.classList.add('is-out');
  setTimeout(() => el.remove(), 300);
}

function fromPayload(m) {
  const actors = (m.targets ?? []).map((u) => fromUuidSync(u)).map((d) => d?.actor ?? d).filter((a) => a && a.type !== 'character');
  show(actors, num(m.result), m.who);
}

export function initScan() {
  Hooks.on('projectfu.events.study', (ev) => {
    try {
      const targets = (ev?.targets ?? []).map((t) => t?.actor?.uuid).filter(Boolean);
      if (!targets.length) return;
      const m = { t: 'scan', targets, result: num(ev.result), who: ev.actor?.name ?? '' };
      fromPayload(m);
      Bus.emit('scan', m);
    } catch (err) {
      console.warn(`${MODULE_ID} | ficha do inimigo`, err);
    }
  });
  Bus.on('scan', fromPayload);
}

/** Para testar no console: game.modules.get('otherside-combat').api.scan(actor, 16) */
export function testScan(actor, result = 16) {
  show([actor], result, 'TESTE');
}
