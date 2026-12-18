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
    const head = c.crit ? 'CRÍTICO' : c.fumble ? 'FALHA CRÍTICA' : c.total != null ? `RESULTADO ${c.total}` : 'RESULTADO';
    const rows = c.rows
      .map((r, i) => {
        const res = r.result === 'hit' ? '<b class="is-hit">ACERTO</b>' : r.result === 'miss' ? '<b class="is-miss">ERROU</b>' : '';
        const btn = r.done
          ? '<span class="osc-ap-done">✓ APLICADO</span>'
          : `<button type="button" class="osc-sb is-main" data-res="apply" data-i="${i}" title="${esc(r.tip)}${r.action === 'applyDamage' ? ' · Shift: ignora resistências' : ''}">${esc(r.label)}</button>`;
        return `<div class="osc-ap-row"><span class="osc-ap-name">${esc(r.name.toUpperCase())}</span>${res}${btn}</div>`;
      })
      .join('');
    el.hidden = false;
    el.innerHTML = `<div class="osc-ap-head"><span class="osc-ap-title">${esc(c.title)}</span><span class="osc-ap-tag${c.crit ? ' is-crit' : c.fumble ? ' is-fumble' : ''}">${esc(head)}</span></div>
      <div class="osc-ap-rows">${rows}</div>
      <div class="osc-ap-foot"><button type="button" class="osc-sb" data-res="chat">VER NO CHAT</button><button type="button" class="osc-sb" data-res="close">FECHAR</button></div>`;
  },
};
