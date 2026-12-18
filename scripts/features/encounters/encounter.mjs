/**
 * Gerador de encontros (combate) para o Modo Exploração.
 *
 * Regras usadas (ver docs/ENCONTROS.md):
 * - Nível do grupo = maior nível entre os PJs (LB p.293).
 * - Nível das criaturas = nível do grupo arredondado para cima de 5 em 5 (LB p.293: abaixo do grupo é
 *   "muito fraco", até 5 acima é "ameaça apropriada"; Bestiário p.12: evitar 5+ acima em grupos fracos).
 * - Quantidade em soldados: fácil = PJs − 1, normal = PJs, difícil = PJs + 1 (LB p.294).
 *   Elite vale 2 soldados, campeão vale quantos substitui (LB p.294-295). Isso também é o total de turnos.
 * - Campeões 3+ e vilões ficam fora do sorteio: são chefes feitos para a história (Bestiário p.82).
 * - Escala: o projectfu recalcula a ficha ao mudar o nível de um NPC com função (atributos, precisão,
 *   dano, PV, PM), como a tabela do Bestiário p.80-81. Habilidades (1 por 10 níveis) ficam como lembrete.
 *
 * Só o mestre usa. Nada é gravado no compêndio: as fichas escaladas são cópias no mundo, numa pasta.
 */
import { MODULE_ID, esc, setting } from '../../util.mjs';
import { NPC_INDEX_FIELDS, npcProfile, npcScales, heroLevel, setNpcLevel, RANK_PT } from '../../fu.mjs';
import { AZURE_ADVERSARIES, AZURE_HABITATS } from './habitats.mjs';
import { quiet, fail } from '../../core/log.mjs';

export const DIFFS = {
  facil: { label: 'FÁCIL', d: -1 },
  normal: { label: 'NORMAL', d: 0 },
  dificil: { label: 'DIFÍCIL', d: 1 },
};
export const DUNGEON = 'masmorra';
const FOLDER = 'Otherside · Encontros';
const MAX_TYPES = 3;
const MAX_SAME = 3;

/** Dificuldade sugerida pelo dado de ameaça do hexágono (leitura nossa; o mestre troca no card). */
export function diffForDie(die) {
  if (die >= 20) return 'dificil';
  if (die >= 10) return 'normal';
  return 'facil';
}

/** Nível alvo das criaturas para um nível de grupo. */
export function targetLevel(groupLevel) {
  return Math.min(60, Math.max(5, Math.ceil(groupLevel / 5) * 5));
}

/** Lembrete do Bestiário (p.80-81): +/- 1 característica comum a cada 10 níveis de diferença. */
function bestiaryNote(from, to) {
  const dec = Math.floor(to / 10) - Math.floor(from / 10);
  if (dec > 0) return `+${dec} característica${dec > 1 ? 's' : ''} comum (Bestiário p.81)`;
  if (dec < 0) return `−${-dec} característica${dec < -1 ? 's' : ''} comum (Bestiário p.81)`;
  return '';
}

function weighted(list) {
  const total = list.reduce((s, c) => s + c.w, 0);
  let r = Math.random() * total;
  for (const c of list) {
    r -= c.w;
    if (r <= 0) return c;
  }
  return list[list.length - 1];
}

export const Encounters = {
  registerSettings() {
    // { [terreno ou 'masmorra']: { add: [uuid], off: [uuid] } } — ajuste do mestre por cima do rascunho
    game.settings.register(MODULE_ID, 'encounterPools', { scope: 'world', config: false, type: Object, default: {} });
  },

  azurePack() {
    return game.modules.get('fu-azure-compendia')?.active ? game.packs.get(AZURE_ADVERSARIES) ?? null : null;
  },

  /** Todas as criaturas que podem aparecer num lugar (terreno ou masmorra), com o ajuste do mestre. */
  async candidates(place) {
    const pools = setting('encounterPools') ?? {};
    const mine = pools[place] ?? {};
    const off = new Set(mine.off ?? []);
    const out = new Map();
    const pack = this.azurePack();
    if (pack) {
      try {
        const idx = await pack.getIndex({ fields: [...NPC_INDEX_FIELDS, 'img'] });
        for (const e of idx) {
          const h = AZURE_HABITATS[e._id];
          if (!h) continue;
          const terrs = h[0].split(',').filter(Boolean);
          const here = place === DUNGEON ? h[1].includes('m') : terrs.includes(place);
          if (!here) continue;
          const uuid = e.uuid ?? `Compendium.${pack.collection}.Actor.${e._id}`;
          out.set(uuid, { uuid, name: e.name, img: e.img, prof: npcProfile(e), night: h[1].includes('n'), mine: false });
        }
      } catch (err) {
        fail('encontros: índice da Azure', err);
      }
    }
    for (const u of mine.add ?? []) {
      if (out.has(u)) continue;
      const a = await fromUuid(u).catch((err) => quiet('encontros: criatura do mestre', err));
      if (a?.documentName !== 'Actor' || a.type !== 'npc') continue;
      const p = npcProfile(a);
      out.set(u, { uuid: u, name: a.name, img: a.img, prof: p, night: p.species === 'undead' || p.species === 'demon', mine: true });
    }
    return [...out.values()].map((c) => ({ ...c, off: off.has(c.uuid) }));
  },

  /** Monta um encontro (sem criar nada ainda). */
  async build({ place, night = false, diff = 'normal', heroes = [] }) {
    const nPC = Math.max(1, heroes.length);
    const group = Math.max(1, ...heroes.map(heroLevel));
    const target = targetLevel(group);
    const budget = Math.max(1, nPC + (DIFFS[diff]?.d ?? 0));
    const all = await this.candidates(place);
    const pool = all
      .filter((c) => !c.off && !c.prof.villain && c.prof.soldiers >= 1 && c.prof.soldiers <= 2)
      // função "custom" não escala: só entra se o nível já serve
      .filter((c) => npcScales(c.prof) || Math.abs(c.prof.level - target) <= 5)
      .map((c) => {
        let w = 1;
        if (c.night) w = night ? 2 : 0.6;
        if (c.prof.soldiers === 2) w *= diff === 'facil' ? 0 : 0.35;
        return { ...c, w };
      })
      .filter((c) => c.w > 0);

    const picks = [];
    const count = new Map();
    let left = budget;
    while (left > 0) {
      const fits = pool.filter((c) => c.prof.soldiers <= left && (count.has(c.uuid) ? count.get(c.uuid) < MAX_SAME : count.size < MAX_TYPES));
      if (!fits.length) break;
      const again = fits.filter((c) => count.has(c.uuid));
      const c = again.length && Math.random() < 0.5 ? weighted(again) : weighted(fits);
      picks.push(c);
      count.set(c.uuid, (count.get(c.uuid) ?? 0) + 1);
      left -= c.prof.soldiers;
    }
    const entries = picks.map((c) => {
      const to = npcScales(c.prof) ? target : c.prof.level;
      return {
        uuid: c.uuid, name: c.name, img: c.img, rank: c.prof.rank, soldiers: c.prof.soldiers,
        from: c.prof.level, to, note: npcScales(c.prof) ? bestiaryNote(c.prof.level, to) : 'função custom: fica no nível dela',
      };
    });
    return {
      place, night, diff, nPC, group, target, budget,
      turns: entries.reduce((s, e) => s + e.soldiers, 0),
      entries, poolSize: pool.length, azure: !!this.azurePack(),
    };
  },

  async _folder() {
    return game.folders.find((f) => f.type === 'Actor' && f.name === FOLDER)
      ?? CONFIG.Folder.documentClass.create({ name: FOLDER, type: 'Actor', color: '#ff2bd6' });
  },

  /** Cria (ou reaproveita) as fichas do mundo no nível certo. Devolve uuids, um por criatura. */
  async materialize(enc) {
    const folder = await this._folder();
    const made = new Map();
    const out = [];
    for (const e of enc.entries) {
      const key = `${e.uuid}|${e.to}`;
      let actor = made.get(key) ?? game.actors.find((a) => {
        const f = a.getFlag(MODULE_ID, 'enc');
        return f?.src === e.uuid && f?.level === e.to;
      });
      if (!actor) {
        const src = await fromUuid(e.uuid).catch((err) => fail('encontros: ficha', err));
        if (src?.documentName !== 'Actor') continue;
        if (!src.pack && src.system?.level?.value === e.to) {
          actor = src;
        } else {
          const data = src.toObject();
          delete data._id;
          data.folder = folder?.id ?? null;
          data.name = `${src.name} · nv ${e.to}`;
          foundry.utils.setProperty(data, `flags.${MODULE_ID}.enc`, { src: e.uuid, level: e.to });
          foundry.utils.setProperty(data, '_stats.compendiumSource', src.pack ? e.uuid : null);
          actor = await CONFIG.Actor.documentClass.create(data);
          // o projectfu só recalcula numa atualização de nível, não na criação
          if (actor && npcScales(npcProfile(actor)) && actor.system.level.value !== e.to) await setNpcLevel(actor, e.to);
        }
      }
      if (!actor) continue;
      made.set(key, actor);
      out.push(actor.uuid);
    }
    return out;
  },

  /** Cena de batalha do lugar, de dia ou de noite (aceita o formato antigo: um uuid só). */
  battleScene(place, night) {
    const v = (setting('exploreBattle') ?? {})[place];
    if (!v) return '';
    if (typeof v === 'string') return v;
    return (night ? v.night || v.day : v.day || v.night) || '';
  },

  /** HTML do resumo no card do evento (só o mestre vê). */
  html(enc, placeLabel) {
    if (!enc) return '';
    const head = `<div class="osc-xk">ENCONTRO · ${esc(placeLabel)} · ${enc.night ? 'NOITE' : 'DIA'}</div>`;
    const diffs = Object.entries(DIFFS).map(([k, d]) => `<button class="osc-xb sm ${enc.diff === k ? 'on' : ''}" data-x="enc-diff" data-v="${k}">${d.label}</button>`).join('');
    const groups = new Map();
    for (const e of enc.entries) groups.set(e.uuid, { ...e, n: (groups.get(e.uuid)?.n ?? 0) + 1 });
    const rows = enc.entries.length
      ? [...groups.values()].map((e) => `<div class="osc-xenc-row"><img src="${esc(e.img || 'icons/svg/mystery-man.svg')}" alt=""><div><b>${esc(e.name)}${e.n > 1 ? ` ×${e.n}` : ''}</b><span>${RANK_PT[e.rank] ?? ''} · nv ${e.from}${e.to !== e.from ? ` → ${e.to}` : ''}</span>${e.note ? `<em>${esc(e.note)}</em>` : ''}</div></div>`).join('')
      : `<div class="osc-xenc-empty">${enc.azure ? 'Nenhuma criatura para este lugar. Use CRIATURAS no editor.' : 'Compêndio da Azure desligado. Adicione criaturas em CRIATURAS no editor.'}</div>`;
    return `<div class="osc-xenc">
      ${head}
      <div class="osc-xenc-meta">Grupo nv ${enc.group} · ${enc.nPC} PJ${enc.nPC > 1 ? 's' : ''} → criaturas nv ${enc.target} · ${enc.turns}/${enc.budget} soldados (turnos inimigos)</div>
      <div class="osc-xev-btns">${diffs}</div>
      <div class="osc-xenc-list">${rows}</div>
      <div class="osc-xev-btns">
        <button class="osc-xb sm" data-x="enc-re">SORTEAR DE NOVO</button>
        <button class="osc-xb sm" data-x="enc-place">${enc.place === DUNGEON ? 'USAR O TERRENO' : 'USAR MASMORRA'}</button>
        ${enc.entries.length ? '<button class="osc-xb hot" data-x="enc-go">LUTAR</button>' : ''}
      </div>
    </div>`;
  },

  /** Janela do mestre: liga/desliga criaturas de um lugar e aceita fichas arrastadas. */
  async poolDialog(place, places) {
    const all = (await this.candidates(place)).sort((a, b) => a.prof.level - b.prof.level || a.name.localeCompare(b.name));
    const DialogV2 = foundry.applications.api.DialogV2;
    const opts = Object.entries(places).map(([k, l]) => `<option value="${k}" ${k === place ? 'selected' : ''}>${esc(l)}</option>`).join('');
    const rows = all
      .map((c, i) => `<label class="row osc-xpool-row"><input type="checkbox" name="on${i}" ${c.off ? '' : 'checked'}><img src="${esc(c.img || '')}" alt=""> ${esc(c.name)} <small>nv ${c.prof.level} · ${RANK_PT[c.prof.rank] ?? c.prof.rank}${c.prof.villain ? ' · vilão' : ''}${c.night ? ' · noite' : ''}${c.mine ? ' · sua' : ''}</small></label>`)
      .join('') || '<p class="hint">Nenhuma criatura ainda.</p>';
    let switchTo = null;
    const res = await DialogV2.wait({
      window: { title: 'Criaturas do lugar' },
      position: { width: 520 },
      content: `<div class="osc-exp-form">
        <label>Lugar <select name="place">${opts}</select></label>
        <p class="hint">Desmarque quem não aparece aqui. Para incluir outra ficha (sua ou de qualquer compêndio), arraste o ator para a caixa abaixo.</p>
        <div class="osc-xpool">${rows}</div>
        <label>Adicionar (arraste atores aqui) <textarea name="add" rows="2"></textarea></label>
      </div>`,
      buttons: [
        { action: 'save', label: 'Salvar', default: true, callback: (_e, btn) => new foundry.applications.ux.FormDataExtended(btn.form).object },
        { action: 'cancel', label: 'Fechar', callback: () => null },
      ],
      render: (_ev, dlg) => {
        const el = dlg?.element ?? _ev?.target?.element;
        const TE = foundry.applications?.ux?.TextEditor?.implementation ?? globalThis.TextEditor;
        const ta = el?.querySelector('textarea[name="add"]');
        ta?.addEventListener('dragover', (e) => e.preventDefault());
        ta?.addEventListener('drop', (e) => {
          e.preventDefault();
          const d = TE?.getDragEventData?.(e);
          if (d?.uuid) ta.value = `${ta.value.trim()}\n${d.uuid}`.trim();
        });
        el?.querySelector('select[name="place"]')?.addEventListener('change', (e) => {
          switchTo = e.target.value;
          dlg.close();
        });
      },
    }).catch((err) => quiet('encontros: janela de criaturas', err));
    if (switchTo && switchTo !== place) return this.poolDialog(switchTo, places);
    if (!res) return;
    const pools = foundry.utils.deepClone(setting('encounterPools') ?? {});
    const cur = pools[place] ?? { add: [], off: [] };
    cur.off = all.filter((_c, i) => !res[`on${i}`]).map((c) => c.uuid);
    const add = String(res.add ?? '').split(/\s+/).map((s) => s.trim()).filter(Boolean);
    cur.add = [...new Set([...(cur.add ?? []), ...add])];
    pools[place] = cur;
    await game.settings.set(MODULE_ID, 'encounterPools', pools);
  },
};
