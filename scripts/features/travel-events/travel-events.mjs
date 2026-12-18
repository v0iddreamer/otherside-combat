/**
 * Perigo e descoberta da Viagem: o que o mestre faz com eles no card do mapa.
 *
 * Perigo (LB p.108): evitado com teste em grupo ou série de testes; consequência = dano (fraco/forte/intenso
 * por nível, LB p.108 / Guia p.18), condição, perda de PI ou de item. Teste em grupo (LB p.50): um líder,
 * apoios com ND 10, +1 por apoio bem-sucedido e o Laço mais forte; o resultado vale para todos.
 * Usamos o teste em grupo do próprio FU (promptGroupCheckCalled) e lemos o resultado no chat.
 *
 * Descoberta (LB p.106; recompensas p.264): a tabela dá a recompensa média por sessão; um achado
 * pequeno fica abaixo disso (o livro deixa o valor com o mestre). O mestre dá zênites ao fundo do grupo,
 * rola uma tabela (as do mundo e as da Azure) ou deixa o grupo descansar ali.
 *
 * Só o mestre vê e usa. Cada ação deixa um resumo no chat para a mesa.
 */
import { esc } from '../../util.mjs';
import {
  DMG_TYPES_PT, HAZARD_STATUS, applyHazardDamage, applyStatus, loseIP, addZenit,
  promptGroupCheck, checkOutcome, rewardGuide, heroLevel,
} from '../../fu.mjs';
import { hazardDamage } from '../../explore-travel.mjs';
import { fail } from '../../core/log.mjs';

const AZURE_TABLES = 'fu-azure-compendia.generators';

const chat = (html) => ChatMessage.create({ speaker: { alias: 'Viagem' }, content: `<div class="osc-exp-chat">${html}</div>` });

export const TravelEvents = {
  /** Estado inicial guardado no evento do card. */
  fresh(kind, heroes) {
    const level = Math.max(1, ...heroes.map(heroLevel));
    const guide = rewardGuide(level, heroes.length);
    return {
      kind, off: [], level,
      gc: null, // { leader, status: 'wait'|'pass'|'fail', total, diff }
      dmgType: 'physical', status: 'poisoned', ip: 3,
      zenit: Math.max(50, Math.round(guide.avg / 4 / 50) * 50),
      table: '',
    };
  },

  targets(te, heroes) {
    return heroes.filter((h) => !te.off.includes(h.id));
  },

  /** Tabelas para rolar: as do mundo e as da Azure (índice). */
  async tables() {
    const out = game.tables.map((t) => ({ uuid: t.uuid, name: t.name }));
    const pack = game.modules.get('fu-azure-compendia')?.active ? game.packs.get(AZURE_TABLES) : null;
    if (pack) {
      const idx = await pack.getIndex().catch((err) => fail('viagem: tabelas da Azure', err));
      for (const e of idx ?? []) out.push({ uuid: e.uuid ?? `Compendium.${pack.collection}.RollTable.${e._id}`, name: `Azure · ${e.name}` });
    }
    return out;
  },

  html(te, heroes, tables) {
    if (!te) return '';
    const chips = heroes.map((h) => `<button class="osc-xb sm ${te.off.includes(h.id) ? '' : 'on'}" data-x="te-who" data-v="${h.id}">${esc(h.name)}</button>`).join('');
    if (te.kind === 'perigo') {
      const [lo, mid, hi] = hazardDamage(te.level);
      const gc = te.gc;
      const res = !gc ? '' : gc.status === 'wait'
        ? `<div class="osc-xte-res">TESTE EM GRUPO · líder ${esc(game.actors.get(gc.leader)?.name ?? '')} · aguardando…</div>`
        : `<div class="osc-xte-res ${gc.status}">${gc.status === 'pass' ? 'O GRUPO EVITOU O PERIGO' : 'O GRUPO FALHOU'}${gc.total ? ` · ${gc.total}${gc.diff ? ` vs ND ${gc.diff}` : ''}` : ''}</div>`;
      const leaders = heroes.map((h) => `<option value="${h.id}" ${te.leader === h.id ? 'selected' : ''}>${esc(h.name)}</option>`).join('');
      const types = Object.entries(DMG_TYPES_PT).map(([k, l]) => `<option value="${k}" ${te.dmgType === k ? 'selected' : ''}>${l}</option>`).join('');
      const sts = Object.entries(HAZARD_STATUS).map(([k, l]) => `<option value="${k}" ${te.status === k ? 'selected' : ''}>${l}</option>`).join('');
      return `<div class="osc-xte">
        <div class="osc-xk">PERIGO · RESOLVER</div>
        <div class="osc-xte-line"><span>Teste em grupo, líder</span><select data-te="leader">${leaders}</select><button class="osc-xb sm" data-x="te-gc">PEDIR</button></div>
        ${res}
        <div class="osc-xte-k">Quem sofre</div><div class="osc-xte-chips">${chips}</div>
        <div class="osc-xte-line"><span>Dano</span><select data-te="dmgType">${types}</select>
          <button class="osc-xb sm" data-x="te-dmg" data-v="${lo}">FRACO ${lo}</button><button class="osc-xb sm" data-x="te-dmg" data-v="${mid}">FORTE ${mid}</button><button class="osc-xb sm" data-x="te-dmg" data-v="${hi}">INTENSO ${hi}</button></div>
        <div class="osc-xte-line"><span>Condição</span><select data-te="status">${sts}</select><button class="osc-xb sm" data-x="te-status">APLICAR</button>
          <span>PI</span><input type="number" min="1" max="20" value="${te.ip}" data-te="ip"><button class="osc-xb sm" data-x="te-ip">TIRAR</button></div>
      </div>`;
    }
    const guide = rewardGuide(te.level, heroes.length);
    const opts = tables.map((t) => `<option value="${esc(t.uuid)}" ${te.table === t.uuid ? 'selected' : ''}>${esc(t.name)}</option>`).join('');
    return `<div class="osc-xte">
      <div class="osc-xk">DESCOBERTA · RECOMPENSA</div>
      <div class="osc-xte-k">LB p.264: média por sessão ${guide.avg}z${guide.maxItem ? ` · item até ${guide.maxItem}z` : ''} · achado pequeno ≈ ¼</div>
      <div class="osc-xte-line"><span>Zênites</span><input type="number" min="0" step="50" value="${te.zenit}" data-te="zenit"><button class="osc-xb sm" data-x="te-zenit">DAR AO GRUPO</button></div>
      <div class="osc-xte-line"><span>Tabela</span><select data-te="table"><option value="">(escolha)</option>${opts}</select><button class="osc-xb sm" data-x="te-table">ROLAR</button></div>
      <div class="osc-xte-line"><button class="osc-xb sm" data-x="te-rest">DESCANSAR AQUI (LUGAR SEGURO)</button></div>
      <div class="osc-xte-k">Quem recebe PI ou cura das tabelas: clique no texto da mensagem do chat.</div>
    </div>`;
  },

  /** Lê um campo do card (select/input com data-te). */
  read(root, te) {
    for (const el of root.querySelectorAll('[data-te]')) {
      const k = el.dataset.te;
      te[k] = el.type === 'number' ? Number(el.value) || 0 : el.value;
    }
    return te;
  },

  async groupCheck(te, leader) {
    if (!leader) return;
    te.gc = { leader: leader.id, status: 'wait', at: Date.now() };
    promptGroupCheck(leader);
  },

  /** Chamado a cada mensagem do chat enquanto o card espera o teste em grupo. */
  onMessage(te, msg) {
    const gc = te?.gc;
    if (!gc || gc.status !== 'wait') return false;
    const o = checkOutcome(msg);
    if (!o || o.type !== 'group') return false;
    const leader = game.actors.get(gc.leader);
    if (leader && o.actorUuid && o.actorUuid !== leader.uuid) return false;
    te.gc = { ...gc, status: o.pass === false ? 'fail' : o.pass ? 'pass' : 'fail', total: o.total, diff: o.diff };
    return true;
  },

  async damage(te, heroes, amount) {
    const lines = [];
    for (const h of this.targets(te, heroes)) {
      const r = await applyHazardDamage(h, amount, te.dmgType).catch((err) => fail('viagem: dano', err));
      if (!r) continue;
      const aff = { '-1': ' (vulnerável)', 1: ' (resistente)', 2: ' (imune)', 3: ' (absorve)' }[r.aff] ?? '';
      lines.push(`<li>${esc(h.name)}: ${r.loss >= 0 ? `−${r.loss}` : `+${-r.loss}`} PV${aff}</li>`);
    }
    if (lines.length) await chat(`<b>PERIGO</b> · dano de ${DMG_TYPES_PT[te.dmgType] ?? te.dmgType} ${amount}<ul>${lines.join('')}</ul>`);
  },

  async status(te, heroes) {
    const who = [];
    for (const h of this.targets(te, heroes)) if (await applyStatus(h, te.status).catch((err) => fail('viagem: condição', err))) who.push(esc(h.name));
    if (who.length) await chat(`<b>PERIGO</b> · ${HAZARD_STATUS[te.status] ?? te.status}: ${who.join(', ')}`);
  },

  async ip(te, heroes) {
    const n = Math.max(1, Number(te.ip) || 1);
    const lines = [];
    for (const h of this.targets(te, heroes)) {
      const v = await loseIP(h, n).catch((err) => fail('viagem: PI', err));
      if (v !== null && v !== undefined) lines.push(`<li>${esc(h.name)}: −${n} PI (fica ${v})</li>`);
    }
    if (lines.length) await chat(`<b>PERIGO</b> · perda de Pontos de Inventário<ul>${lines.join('')}</ul>`);
  },

  async zenit(te, party, heroes) {
    const n = Math.max(0, Number(te.zenit) || 0);
    if (!n) return;
    const who = await addZenit(party, heroes, n).catch((err) => fail('viagem: zênites', err));
    if (who?.length) await chat(`<b>DESCOBERTA</b> · +${n} zênites para ${esc(who.join(', '))}`);
  },

  async table(te) {
    if (!te.table) return ui.notifications.info('Escolha uma tabela primeiro.');
    const t = await fromUuid(te.table).catch((err) => fail('viagem: tabela', err));
    if (!t?.draw) return;
    await t.draw();
  },
};
