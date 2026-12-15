/**
 * Teste pedido pelo mestre (0.15.0): na vez de ninguém, todo mundo precisa rolar um teste
 * (ex.: o Pisotear da criatura pede DES + AST de cada herói). O mestre escolhe atributos,
 * dificuldade e quem rola; cada jogador recebe um aviso na tela com o botão ROLAR.
 * O teste é o do próprio FU (game.projectfu.Checks.attributeCheck), então aparece no chat normal.
 */
import { MODULE_ID, esc, num } from './util.mjs';

const CH = `module.${MODULE_ID}`;
const ATTR = { dex: 'DES', ins: 'AST', mig: 'VIG', wlp: 'VON' };
let onChange = null;

export const GroupCheck = {
  /** { id, primary, secondary, difficulty, label, actors: [id], done: [id], at } */
  state: null,

  init(cb) {
    onChange = cb;
    try {
      game.socket.on(CH, (msg) => {
        if (msg?.t === 'gcheck') this._apply(msg.state);
        else if (msg?.t === 'gcheck-done') this._markDone(msg.id, msg.actorId, false);
      });
    } catch (err) {
      console.warn(`${MODULE_ID} | socket indisponível (teste pedido)`, err);
    }
  },

  _apply(state) {
    this.state = state ? { ...state, done: [...(state.done ?? [])] } : null;
    onChange?.();
  },

  _markDone(id, actorId, send) {
    const s = this.state;
    if (!s || s.id !== id) return;
    if (!s.done.includes(actorId)) s.done.push(actorId);
    if (send) game.socket.emit(CH, { t: 'gcheck-done', id, actorId });
    // todos rolaram: o aviso some sozinho depois de um tempo
    if (s.actors.every((a) => s.done.includes(a))) setTimeout(() => this.state?.id === id && this._apply(null), 6000);
    onChange?.();
  },

  /** Mestre: abre a janela para pedir o teste. */
  async request(candidates) {
    if (!game.user.isGM) return;
    const D = foundry.applications?.api?.DialogV2;
    if (!D) return ui.notifications.error('Janela de diálogo do Foundry não encontrada.');
    const opts = (sel) => Object.entries(ATTR).map(([k, v]) => `<option value="${k}"${k === sel ? ' selected' : ''}>${v}</option>`).join('');
    const boxes = candidates
      .map((a) => `<label class="osc-gc-hero"><input type="checkbox" name="a-${a.id}" checked> ${esc(a.name)}</label>`)
      .join('');
    const content = `<div class="osc-gc-form">
      <label>O que é o teste (aparece para os jogadores)<input type="text" name="label" placeholder="Ex.: escapar do Pisotear"></label>
      <div class="osc-gc-row"><label>Atributo 1<select name="primary">${opts('dex')}</select></label>
      <label>Atributo 2<select name="secondary">${opts('ins')}</select></label>
      <label>Dificuldade<input type="number" name="difficulty" value="10" min="0" step="1"></label></div>
      <p>Quem rola:</p><div class="osc-gc-heroes">${boxes || '<em>Nenhum herói no combate.</em>'}</div></div>`;
    const res = await D.prompt({
      window: { title: 'Pedir teste a todos (Otherside)' },
      content,
      ok: {
        label: 'Pedir teste',
        callback: (_ev, button) => {
          const f = button.form.elements;
          return {
            label: f.label.value.trim(),
            primary: f.primary.value,
            secondary: f.secondary.value,
            difficulty: num(f.difficulty.value),
            actors: candidates.filter((a) => f[`a-${a.id}`]?.checked).map((a) => a.id),
          };
        },
      },
      rejectClose: false,
    });
    if (!res || !res.actors.length) return;
    const state = { id: foundry.utils.randomID(), ...res, done: [], at: Date.now() };
    game.socket.emit(CH, { t: 'gcheck', state });
    this._apply(state);
  },

  /** Mestre: cancela o aviso para todos. */
  cancel() {
    if (!game.user.isGM) return;
    game.socket.emit(CH, { t: 'gcheck', state: null });
    this._apply(null);
  },

  /** Rola o teste de um ator (dono ou mestre). */
  async roll(actorId) {
    const s = this.state;
    const actor = game.actors.get(actorId);
    if (!s || !actor || !(actor.isOwner || game.user.isGM)) return;
    const Checks = game.projectfu?.Checks;
    const Conf = game.projectfu?.CheckConfiguration;
    if (!Checks?.attributeCheck) return ui.notifications.error('Teste do FU não encontrado.');
    try {
      await Checks.attributeCheck(actor, { primary: s.primary, secondary: s.secondary }, null, (check) => {
        if (s.difficulty && Conf?.configure) Conf.configure(check).setDifficulty(s.difficulty);
      });
      this._markDone(s.id, actorId, true);
    } catch (err) {
      console.warn(`${MODULE_ID} | teste pedido`, err);
      ui.notifications.error(`Não consegui rolar o teste de ${actor.name} (veja o console, F12).`);
    }
  },

  /** HTML do aviso (todas as telas). */
  html() {
    const s = this.state;
    if (!s) return '';
    const what = `${ATTR[s.primary] ?? s.primary} + ${ATTR[s.secondary] ?? s.secondary}${s.difficulty ? ` · DIF ${s.difficulty}` : ''}`;
    const rows = s.actors
      .map((id) => {
        const a = game.actors.get(id);
        if (!a) return '';
        const done = s.done.includes(id);
        const can = !done && (a.isOwner || game.user.isGM) && (!game.user.isGM || !game.users.some((u) => u.active && !u.isGM && a.testUserPermission?.(u, 'OWNER')));
        const mine = !game.user.isGM && a.isOwner;
        return `<div class="osc-gc-p${done ? ' is-done' : ''}${mine ? ' is-mine' : ''}"><span>${esc(a.name.toUpperCase())}</span>${
          done ? '<b>✓ ROLOU</b>' : can ? `<button type="button" data-act="gcroll" data-actor="${id}">ROLAR</button>` : '<i>AGUARDANDO…</i>'
        }</div>`;
      })
      .join('');
    return `<div class="osc-band"></div><div class="osc-gc-in">
      <div class="osc-gc-head"><span>TESTE PARA TODOS</span>${game.user.isGM ? '<button type="button" class="osc-x" data-act="gccancel" title="Encerrar o pedido">✕</button>' : ''}</div>
      ${s.label ? `<div class="osc-gc-label">${esc(s.label)}</div>` : ''}
      <div class="osc-gc-what">${esc(what)}</div>
      <div class="osc-gc-list">${rows}</div></div>`;
  },
};
