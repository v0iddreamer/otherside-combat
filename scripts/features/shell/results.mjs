/**
 * Resultado da ação com APLICAR (reconstrução de 18/12/2026).
 * A mesa só lia o chat para ver o resultado e aplicar cura ou dano. Este painel mostra o resultado
 * da última ação em cima do grupo, com um botão por alvo que aperta o MESMO botão do FU no chat
 * (a regra continua toda no sistema). O chat pode ficar recolhido no combate.
 *
 * Quem vê: o mestre e quem fez a ação (autor da mensagem). Some sozinho depois de aplicado ou em 40 s.
 */
import { esc, setting, isStreamUser } from '../../util.mjs';
import * as FU from '../../fu.mjs';
import { fail } from '../../core/log.mjs';

const TTL = 40000;

/** Cor + nome do elemento (mesma tabela do palco, 0.16): o card do FU traz o tipo como texto, em pt ou en. */
const ELEM = [
  ['physical|físico|fisico', '#f4f1ea', 'FÍSICO'], ['fire|fogo', '#ff6a2b', 'FOGO'], ['ice|gelo', '#8fe9ff', 'GELO'], ['bolt|raio', '#ffe14a', 'RAIO'],
  ['air|ar', '#a6ffcf', 'AR'], ['earth|terra', '#d9a35b', 'TERRA'], ['dark|trevas', '#b77bff', 'TREVAS'], ['light|luz', '#fff5b8', 'LUZ'],
  ['poison|veneno', '#b6ff3d', 'VENENO'],
];
function elemOf(txt) {
  const t = String(txt ?? '').trim().toLowerCase();
  if (!t) return null;
  const hit = ELEM.find(([k]) => k.split('|').includes(t));
  return hit ? { c: hit[1], n: hit[2] } : { c: 'inherit', n: t.toUpperCase() };
}

export const Results = {
  root: null,
  cur: null, // { msgId, title, total, crit, fumble, rows:[{action, uuid, label, name, result, done}], t }
  _timer: 0,

  init(parent) {
    const el = document.createElement('div');
    el.className = 'osc-ap';
    el.hidden = true;
    parent.appendChild(el);
    this.root = el;
    el.addEventListener('click', (ev) => {
      const b = ev.target.closest?.('[data-res]');
      if (!b) return;
      ev.preventDefault();
      ev.stopPropagation();
      try {
        this._click(b, ev);
      } catch (err) {
        fail('resultado', err);
      }
    });
    // o FU liga os botões dele quando desenha a mensagem: lemos depois disso
    Hooks.on('renderChatMessageHTML', (msg) => setTimeout(() => this._read(msg), 0));
    Hooks.on('deleteCombat', () => this.close());
  },

  _mine(msg) {
    if (isStreamUser()) return false;
    if (game.user.isGM) return true;
    return msg.author?.id === game.user.id || msg.user?.id === game.user.id;
  },

  _read(msg) {
    if (setting('enabled') === false || setting('resultPanel') === false) return;
    if (!msg?.id || !this._mine(msg)) return;
    if (Date.now() - (msg.timestamp ?? Date.now()) > 15000) return; // mensagens antigas redesenhadas
    const rows = FU.chatTargetActions(msg.id);
    if (!rows.length) return;
    const check = msg.getFlag?.('projectfu', 'Check');
    const itemUuid = msg.getFlag?.('projectfu', 'Item');
    const item = itemUuid ? fromUuidSync(itemUuid) : null;
    const who = msg.speaker?.alias ?? item?.parent?.name ?? '';
    const prev = this.cur?.msgId === msg.id ? this.cur : null;
    this.cur = {
      msgId: msg.id,
      title: [who, item?.name].filter(Boolean).join(' → ').toUpperCase() || 'RESULTADO',
      total: Number.isFinite(Number(check?.result)) ? Number(check.result) : null,
      crit: !!check?.critical,
      fumble: !!check?.fumble,
      ...FU.chatCheckSummary(msg.id),
      rows: rows.map((r) => ({ ...r, done: !!prev?.rows.find((p) => p.action === r.action && p.uuid === r.uuid)?.done })),
      t: Date.now(),
    };
    this.render();
  },

  _click(b, ev) {
    const c = this.cur;
    if (!c) return;
    if (b.dataset.res === 'close') return this.close();
    if (b.dataset.res === 'chat') {
      ui.sidebar?.expand?.();
      ui.sidebar?.changeTab?.('chat', 'primary');
      return;
    }
    const i = Number(b.dataset.i);
    const r = c.rows[i];
    if (!r || r.done) return;
    const ok = FU.runChatTargetAction(c.msgId, r.action, r.uuid, { shift: !!ev.shiftKey });
    if (!ok) return ui.notifications?.warn('Otherside: não achei o botão no chat. Abra o chat e aplique por lá.');
    r.done = true;
    if (c.rows.every((x) => x.done)) setTimeout(() => this.close(), 900);
    this.render();
  },

  close() {
    this.cur = null;
    this.render();
  },

  render() {
    const el = this.root;
    if (!el) return;
    clearTimeout(this._timer);
    const c = this.cur;
    if (!c) {
      el.hidden = true;
      el.innerHTML = '';
      return;
    }
    this._timer = setTimeout(() => this.close(), TTL);
    const head = c.crit ? 'CRÍTICO' : c.fumble ? 'FALHA CRÍTICA' : '';
    const rows = c.rows
      .map((r, i) => {
        const vs = r.vs ? ` vs ${r.vs}` : '';
        const res = r.result === 'hit' ? `<b class="is-hit">ACERTOU<small>${vs}</small></b>` : r.result === 'miss' ? `<b class="is-miss">ERROU<small>${vs}</small></b>` : '<b></b>';
        // dano: "APLICAR 18" (o tipo já está no alto); cura: "APLICAR CURA 15" quando o card traz o valor
        const heal = r.action === 'applyHealing' || /CURA|HEAL/i.test(r.label ?? '');
        const text = r.action === 'applyDamage' && c.dmg ? `APLICAR ${c.dmg}` : heal && c.dmg && !c.acc ? `APLICAR CURA ${c.dmg}` : r.label;
        // 0.28.1: errou = nada a aplicar aqui (quem quiser forçar usa VER NO CHAT)
        const btn = r.done
          ? '<span class="osc-ap-done">✓ APLICADO</span>'
          : r.result === 'miss' && r.action === 'applyDamage'
          ? '<span class="osc-ap-done is-none">—</span>'
          : `<button type="button" class="osc-sb is-main${heal ? ' is-heal' : ''}" data-a="${esc(r.action ?? '')}" data-res="apply" data-i="${i}" title="${esc(String(r.tip ?? '').replace(/<br\s*\/?\s*>/gi, '\n'))}${r.action === 'applyDamage' ? ' · Shift: ignora resistências' : ''}">${esc(text)}</button>`;
        return `<div class="osc-ap-row"><span class="osc-ap-name">${esc(r.name.toUpperCase())}</span>${res}${btn}</div>`;
      })
      .join('');
    el.hidden = false;
    el.classList.toggle('is-crit', !!c.crit); // moldura em ouro enquanto o crítico estiver aberto
    // linha 2 = o que o card do FU mostra no alto: precisão contra a defesa e dano com tipo
    const elem = elemOf(c.dmgType);
    const facts = [c.acc ? ['PRECISÃO', esc(c.acc.toUpperCase())] : null, c.dmg ? [!c.acc && c.rows.every((r) => r.action === 'applyHealing' || /CURA|HEAL/i.test(r.label ?? '')) ? 'CURA' : 'DANO', `${esc(c.dmg)}${elem ? ` <em style="color:${elem.c}">${esc(elem.n)}</em>` : ''}`] : null].filter(Boolean);
    el.innerHTML = `<div class="osc-ap-box"><div class="osc-ap-head"><span class="osc-ap-title">${esc(c.title)}</span><span class="osc-ap-tag${c.crit ? ' is-crit' : c.fumble ? ' is-fumble' : ''}">${esc(head)}</span></div>
      ${facts.length ? `<div class="osc-ap-facts">${facts.map(([k, v]) => `<span><small>${k}</small> ${v}</span>`).join('')}</div>` : ''}
      <div class="osc-ap-rows">${rows}</div>
      <div class="osc-ap-foot"><button type="button" class="osc-sb" data-res="chat">VER NO CHAT</button><button type="button" class="osc-sb" data-res="close">FECHAR</button></div></div>`;
  },
};
