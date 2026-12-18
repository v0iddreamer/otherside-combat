/**
 * 0.27.0 — Interlúdio: descanso e cena de descanso.
 *
 * Regras: descanso LB p.90 (barraca mágica 4 PI p.104, hospitalidade, local seguro, estalagem p.125),
 * Laços e cena de descanso LB p.56–57 e p.91 (uma escolha por PJ: criar Laço, adicionar ou trocar emoção),
 * Atividades de Acampamento Natural Fantasy p.130 (regra opcional; benefício até o próximo descanso),
 * EXP de fim de sessão LB p.226 (5 + Ultima gastos por vilões + Fabula gastos pelo grupo ÷ PJs, arredondado para baixo: leitura nossa).
 *
 * Estado: setting world 'interlude' (só o mestre ativo grava). Jogadores pedem pelo socket 'ilreq';
 * Laços o próprio dono grava na ficha dele. Contagem de Pontos de Fabula e Ultima gastos: setting 'sessionPoints'.
 */
import { MODULE_ID, esc, setting } from '../../util.mjs';
import { stageScene, enterScene } from '../../scenes.mjs';
import { Bus, isActiveGM } from '../../core/bus.mjs';
import { fail } from '../../core/log.mjs';
import { Shell } from '../shell/shell.mjs';
import { Settlements, TENT_IP } from '../settlements/settlement.mjs';
import { artOf, BOND_PAIRS, BOND_MAX, emotionPt, bondsOf, writeBonds, campActivitiesOf, fpOf, isVillain, addExp, res } from '../../fu.mjs';

const PLACES = { ermos: 'NOS ERMOS', assentamento: 'NO ASSENTAMENTO' };
const FLAG_CAMP = 'camp';

export const Interlude = {
  root: null,
  _fp: new Map(),
  _typing: null,

  registerSettings() {
    game.settings.register(MODULE_ID, 'interlude', { scope: 'world', config: false, type: Object, default: {}, onChange: () => this.refresh() });
    game.settings.register(MODULE_ID, 'sessionPoints', { scope: 'world', config: false, type: Object, default: { fabula: 0, ultima: 0 }, onChange: () => this.refresh() });
  },

  init(stageRoot) {
    // 18/12: na casca, o Interlúdio é um modo (faixa + barra do mestre) e o painel é a janela central
    Shell.register('interlude', {
      priority: 40,
      active: () => this.visible(),
      strip: () => ({ label: `INTERLÚDIO · ${PLACES[this.st().place] ?? ''}`, right: this.st().rested ? 'DESCANSO FEITO' : '' }),
      gm: () => {
        const s = this.st();
        const items = Object.entries(PLACES).map(([k, l]) => ({ il: 'place', v: k, label: l, on: s.place === k }));
        if (!s.rested) {
          items.push(
            { il: 'set-tent', label: `BARRACA MÁGICA · ${TENT_IP} PI` },
            { il: 'set-host', label: 'HOSPITALIDADE' },
            { il: 'set-safe', label: 'LOCAL SEGURO' },
            { il: 'rested', label: 'JÁ DESCANSARAM', title: 'Ex.: estalagem no card do assentamento' },
          );
        }
        items.push({ il: 'close', label: 'ENCERRAR INTERLÚDIO', end: true });
        return { title: 'INTERLÚDIO', items };
      },
      onClick: (ev) => this._onClick(ev),
    });
    this.root = document.createElement('div');
    this.root.className = 'osc-il';
    this.root.hidden = true;
    (stageRoot ?? document.body).appendChild(this.root);
    this.root.addEventListener('click', (ev) => this._onClick(ev).catch((err) => fail('interlúdio', err)));
    this.root.addEventListener('focusout', () => setTimeout(() => this._pending && this.refresh(), 0));
    Bus.on('ilreq', (msg) => {
      if (isActiveGM()) this._apply(msg).catch((err) => fail('interlúdio: pedido', err));
    });
    Hooks.on('canvasReady', () => this.refresh());
    Hooks.on(`${MODULE_ID}.interlude`, (place, opts) => this.toggle(place, opts));
    for (const a of game.actors ?? []) this._fp.set(a.id, fpOf(a));
    Hooks.on('updateActor', (actor, ch) => {
      const fp = ch?.system?.resources?.fp?.value;
      if (fp !== undefined) this._countFp(actor, Number(fp));
      if (this.st().on && (ch?.system || ch?.flags?.[MODULE_ID])) this.refresh();
    });
    this.refresh();
  },

  st() {
    const s = setting('interlude') ?? {};
    return { origin: s.origin, camp: s.camp, on: !!s.on, place: s.place ?? 'ermos', rested: !!s.rested, focus: s.focus ?? null, picks: s.picks ?? {} };
  },
  visible() {
    const s = this.st();
    return s.on && (!s.camp || s.camp === canvas?.scene?.id);
  },
  async _set(patch) {
    if (!game.user.isGM) return;
    await game.settings.set(MODULE_ID, 'interlude', { ...this.st(), ...patch });
  },

  heroes() {
    return game.actors.filter((a) => a.type === 'character' && a.hasPlayerOwner);
  },

  async toggle(place = null, opts = {}) {
    if (!game.user.isGM || this.moving) return;
    this.moving = true;
    const s = this.st();
    const origin = canvas.scene;
    try {
      if (s.on) {
        if (!this.visible() && game.scenes.get(s.camp)) return await enterScene(game.scenes.get(s.camp));
        const back = game.scenes.get(s.origin);
        if (back && back.id !== origin.id) await enterScene(back);
        this.selection = null;
        return await this._set({ on: false, focus: null, origin: null, camp: null });
      }
      const camp = await stageScene('camp');
      await enterScene(camp);
      this.selection = null;
      for (const h of this.heroes()) if (h.getFlag(MODULE_ID, FLAG_CAMP)?.length) await h.unsetFlag(MODULE_ID, FLAG_CAMP);
      await this._set({ on: true, origin: origin.id, camp: camp.id, place: place ?? 'ermos', rested: !!opts?.rested, focus: null, picks: {} });
    } catch (err) {
      ui.notifications.error('OtherSide · ' + err.message);
      if (origin && canvas.scene?.id !== origin.id) await enterScene(origin);
    } finally { this.moving = false; }
  },

  /* ------------------------------------------------------------ pontos gastos na sessão */
  async _countFp(actor, now) {
    const before = this._fp.get(actor.id);
    this._fp.set(actor.id, now);
    if (!isActiveGM() || before === undefined || now >= before) return;
    const sp = { fabula: 0, ultima: 0, ...(setting('sessionPoints') ?? {}) };
    if (actor.type === 'character') sp.fabula += before - now;
    else if (isVillain(actor)) sp.ultima += before - now;
    else return;
    await game.settings.set(MODULE_ID, 'sessionPoints', sp);
  },

  /* ------------------------------------------------------------ pedidos */
  _req(op, data) {
    const msg = { t: 'ilreq', op, ...data, u: game.user.id };
    if (isActiveGM()) return this._apply(msg);
    Bus.emit('ilreq', msg);
  },
  async _apply(msg) {
    const s = this.st();
    const actor = game.actors.get(msg.actorId);
    if (msg.op === 'focus') return this._set({ focus: actor ? { actorId: actor.id, text: String(msg.text ?? '').slice(0, 400), at: Date.now() } : null });
    if (msg.op === 'unfocus') return this._set({ focus: null });
    if (!actor) return;
    if (msg.op === 'pick') {
      const picks = { ...s.picks, [actor.id]: { ...(s.picks[actor.id] ?? {}), [msg.key]: msg.value } };
      return this._set({ picks });
    }
    if (msg.op === 'act') {
      const target = game.actors.get(msg.targetId) ?? actor;
      const act = campActivitiesOf(actor).find((x) => x.id === msg.itemId);
      if (!act) return;
      const list = [...(target.getFlag(MODULE_ID, FLAG_CAMP) ?? []), { name: act.name, from: actor.name, desc: act.desc.slice(0, 300) }];
      await target.setFlag(MODULE_ID, FLAG_CAMP, list);
      await ChatMessage.create({ speaker: { alias: 'Interlúdio' }, content: `<div class="osc-exp-chat"><b>ATIVIDADE DE ACAMPAMENTO</b><p>${esc(actor.name)} fez <b>${esc(act.name)}</b>${target.id !== actor.id ? ` em ${esc(target.name)}` : ''}.</p><p>${esc(act.desc)}</p></div>` });
      const picks = { ...s.picks, [actor.id]: { ...(s.picks[actor.id] ?? {}), act: `${act.name} → ${target.name}` } };
      return this._set({ picks });
    }
    if (msg.op === 'used') {
      const list = [...(actor.getFlag(MODULE_ID, FLAG_CAMP) ?? [])];
      list.splice(Number(msg.i), 1);
      return list.length ? actor.setFlag(MODULE_ID, FLAG_CAMP, list) : actor.unsetFlag(MODULE_ID, FLAG_CAMP);
    }
  },

  /* ------------------------------------------------------------ ações */
  async _onClick(ev) {
    const b = ev.target.closest?.('[data-il]');
    if (!b) return;
    const a = b.dataset.il;
    const id = b.dataset.actor;
    const actor = id ? game.actors.get(id) : null;
    const gm = game.user.isGM;
    const box = b.closest('[data-box]');
    if (a === 'choose') {
      this.selection = this.selection === id ? null : id;
      return this.refresh();
    }
    if (a === 'close' && gm) return this.toggle();
    if (a === 'place' && gm) return this._set({ place: b.dataset.v });
    if (a.startsWith('set-') && gm) {
      return Settlements.action(a, { level: 0 }, null, this.heroes(), async () => {
        await this._set({ rested: true });
        Hooks.callAll(`${MODULE_ID}.interludeRest`, this.st().origin);
      });
    }
    if (a === 'rested' && gm) return this._set({ rested: !this.st().rested });
    if (a === 'focus' && actor?.isOwner) {
      const text = box?.querySelector('[name="focus"]')?.value ?? '';
      return this._req('focus', { actorId: actor.id, text });
    }
    if (a === 'unfocus') return this._req('unfocus', {});
    if (a === 'act' && actor?.isOwner) {
      const itemId = box?.querySelector('[name="act"]')?.value;
      const targetId = box?.querySelector('[name="target"]')?.value;
      if (itemId) return this._req('act', { actorId: actor.id, itemId, targetId });
    }
    if (a === 'used' && actor?.isOwner) return this._req('used', { actorId: actor.id, i: b.dataset.v });
    if (a === 'bond' && actor?.isOwner) return this._bond(actor, box);
    if (a === 'bondskip' && actor?.isOwner) return this._req('pick', { actorId: actor.id, key: 'bond', value: 'pulou' });
    if (a === 'exp' && gm) return this._exp();
  },

  async _bond(actor, box) {
    const q = (n) => box?.querySelector(`[name="${n}"]`)?.value ?? '';
    const mode = q('mode');
    const bonds = bondsOf(actor);
    let text = '';
    if (mode === 'new') {
      const name = q('name').trim();
      const emo = q('emo');
      const pair = Object.keys(BOND_PAIRS).find((p) => BOND_PAIRS[p].some(([k]) => k === emo));
      if (!name || !pair) return ui.notifications.warn('Otherside: dê um nome ao Laço e escolha uma emoção.');
      if (bonds.length >= BOND_MAX) return ui.notifications.warn(`Otherside: o máximo é ${BOND_MAX} Laços (LB p.56).`);
      bonds.push({ name, admInf: '', loyMis: '', affHat: '', bonus: null, [pair]: emo });
      text = `novo Laço com ${name} (${emotionPt(emo)})`;
    } else {
      const i = Number(q('which'));
      const bd = bonds[i];
      if (!bd) return ui.notifications.warn('Otherside: escolha um Laço.');
      const emo = q('emo');
      const pair = Object.keys(BOND_PAIRS).find((p) => BOND_PAIRS[p].some(([k]) => k === emo));
      if (!pair) return;
      if (mode === 'add' && bd[pair]) return ui.notifications.warn('Otherside: esse par já tem uma emoção; use TROCAR.');
      if (mode === 'swap' && !bd[pair]) return ui.notifications.warn('Otherside: esse par ainda não tem emoção; use ADICIONAR.');
      if (mode === 'swap' && bd[pair] === emo) return ui.notifications.warn('Otherside: escolha a outra emoção do par.');
      const old = bd[pair];
      bd[pair] = emo;
      text = mode === 'add' ? `${bd.name}: + ${emotionPt(emo)}` : `${bd.name}: ${emotionPt(old)} → ${emotionPt(emo)}`;
    }
    await writeBonds(actor, bonds);
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="osc-exp-chat"><b>LAÇO</b><p>${esc(actor.name)}: ${esc(text)}</p></div>` });
    return this._req('pick', { actorId: actor.id, key: 'bond', value: text });
  },

  async _exp() {
    const heroes = this.heroes();
    const box = this.root.querySelector('[data-box="exp"]');
    const fab = Math.max(0, Number(box?.querySelector('[name="fab"]')?.value) || 0);
    const ult = Math.max(0, Number(box?.querySelector('[name="ult"]')?.value) || 0);
    const each = 5 + ult + Math.floor(fab / Math.max(1, heroes.length));
    const lines = [];
    for (const h of heroes) {
      const v = await addExp(h, each);
      lines.push(`${h.name}: +${each} EXP (agora ${v})${v >= 10 ? ' · pode subir de nível' : ''}`);
    }
    await ChatMessage.create({ speaker: { alias: 'Fim da sessão' }, content: `<div class="osc-exp-chat"><b>FIM DA SESSÃO · LB p.226</b><p>5 + ${ult} Ultima + ${fab} Fabula ÷ ${heroes.length} PJ = ${each} EXP cada</p><ul>${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></div>` });
    await game.settings.set(MODULE_ID, 'sessionPoints', { fabula: 0, ultima: 0 });
  },

  /* ------------------------------------------------------------ tela */
  _bar(cur, max, cls) {
    const p = max ? Math.max(0, Math.min(100, (cur / max) * 100)) : 0;
    return `<div class="osc-il-bar ${cls}"><i style="width:${p}%"></i><span><small>${({ hp: 'PV', mp: 'PM', ip: 'PI' })[cls]}</small> ${cur}/${max}</span></div>`;
  },

  _heroCard(h, s, choose = false) {
    const r = res(h);
    const pick = s.picks[h.id] ?? {};
    const camp = h.getFlag(MODULE_ID, FLAG_CAMP) ?? [];
    return `<div class="osc-il-hero">
      ${choose ? `<button type="button" class="osc-camp-pick" data-il="choose" data-actor="${h.id}" aria-expanded="${this.selection === h.id}" title="Laços e atividades">` : ''}
      <img src="${esc(artOf(h))}" alt="">
      <b>${esc(h.name)}</b>
      ${choose ? '</button>' : ''}
      ${this._bar(r.hp.value, r.hp.max, 'hp')}${this._bar(r.mp.value, r.mp.max, 'mp')}${r.ip.max ? this._bar(r.ip.value, r.ip.max, 'ip') : ''}
      <div class="osc-il-tags">${pick.bond ? '<em class="ok">LAÇO ✓</em>' : '<em>LAÇO</em>'}${pick.act ? '<em class="ok">ATIVIDADE ✓</em>' : ''}</div>
      ${camp.map((c, i) => `<div class="osc-il-camp" title="${esc(c.desc)}">⛺ ${esc(c.name)} <small>de ${esc(c.from)}</small>${h.isOwner ? `<button class="osc-xb sm" data-il="used" data-actor="${h.id}" data-v="${i}">USADO</button>` : ''}</div>`).join('')}
    </div>`;
  },

  _ownForms(h, s, heroes) {
    const pick = s.picks[h.id] ?? {};
    const bonds = bondsOf(h);
    const emoOpts = Object.values(BOND_PAIRS).flat().map(([k, l]) => `<option value="${k}">${l}</option>`).join('');
    const bondList = bonds.map((b, i) => `<option value="${i}">${esc(b.name)} (${['admInf', 'loyMis', 'affHat'].map((p) => b[p]).filter(Boolean).map(emotionPt).join(', ') || 'sem emoção'})</option>`).join('');
    const acts = campActivitiesOf(h);
    const actForm = acts.length && !pick.act
      ? `<div class="osc-il-row"><span>Atividade</span><select name="act">${acts.map((x) => `<option value="${x.id}" title="${esc(x.desc)}">${esc(x.name)}</option>`).join('')}</select>
        <span>em</span><select name="target">${heroes.map((x) => `<option value="${x.id}" ${x.id === h.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
        <button class="osc-xb sm" data-il="act" data-actor="${h.id}">FAZER</button></div>`
      : pick.act ? `<div class="osc-il-done">Atividade: ${esc(pick.act)}</div>` : '';
    const bondForm = pick.bond
      ? `<div class="osc-il-done">Laço: ${esc(pick.bond)}</div>`
      : `<div class="osc-il-row"><span>Laço</span><select name="mode"><option value="new">CRIAR</option>${bonds.length ? '<option value="add">ADICIONAR EMOÇÃO</option><option value="swap">TROCAR EMOÇÃO</option>' : ''}</select>
        <input name="name" placeholder="Pessoa ou vínculo">
        ${bonds.length ? `<select name="which">${bondList}</select>` : ''}
        <select name="emo">${emoOpts}</select>
        <button class="osc-xb sm" data-il="bond" data-actor="${h.id}">OK</button><button class="osc-xb sm" data-il="bondskip" data-actor="${h.id}">PULAR</button></div>
        <div class="osc-il-hint">Uma escolha por cena de descanso (LB p.91). Máximo ${BOND_MAX} Laços; uma emoção de cada par.</div>`;
    return `<div class="osc-il-own" data-box="${h.id}">
      <div class="osc-xk">${esc(h.name).toUpperCase()}</div>
      ${actForm}${bondForm}
      <div class="osc-il-row"><input name="focus" placeholder="O que diz ou faz?" aria-label="Momento em foco de ${esc(h.name)}"><button class="osc-xb sm" data-il="focus" data-actor="${h.id}">EM FOCO</button></div>
    </div>`;
  },

  refresh() {
    if (!this.root) return;
    // não redesenhar enquanto alguém digita num campo do painel (redesenha ao sair dele)
    const act = document.activeElement;
    if (act && this.root.contains(act) && /INPUT|SELECT|TEXTAREA/.test(act.tagName)) {
      this._pending = true;
      return;
    }
    this._pending = false;
    const s = this.st();
    this.root.hidden = !this.visible();
    Shell.refresh();
    if (this.root.hidden) {
      this.root.innerHTML = '';
      Shell.center('interlude', null, false);
      return;
    }
    const gm = game.user.isGM;
    const heroes = this.heroes();
    const mine = heroes.filter((h) => h.isOwner && (!gm || h.hasPlayerOwner));
    const sp = { fabula: 0, ultima: 0, ...(setting('sessionPoints') ?? {}) };
    const f = s.focus ? game.actors.get(s.focus.actorId) : null;
    const focus = f
      ? `<div class="osc-il-focus"><img src="${esc(artOf(f))}" alt=""><div class="osc-il-say"><b>${esc(f.name)}</b><p>${esc(s.focus.text)}</p>${gm || f.isOwner ? '<button class="osc-xb sm" data-il="unfocus">ENCERRAR</button>' : ''}</div></div>`
      : '';
    const restBox = gm
      ? `<div class="osc-il-gm">
          <div class="osc-xk" data-box="exp">FIM DA SESSÃO · LB p.226
            <span>Fabula gastos <input type="number" name="fab" min="0" value="${sp.fabula}"></span>
            <span>Ultima gastos <input type="number" name="ult" min="0" value="${sp.ultima}"></span>
            <span>= ${5 + Number(sp.ultima) + Math.floor(Number(sp.fabula) / Math.max(1, heroes.length))} EXP cada</span>
            <button class="osc-xb sm" data-il="exp">DAR EXP</button>
          </div>
        </div>`
      : '';
    const selected = mine.find(h => h.id === this.selection);
    const xp = gm && this.selection === 'exp';
    const title = xp ? 'Fim da sessão' : selected?.name;
    const controls = selected ? this._ownForms(selected, s, heroes) : xp ? restBox : '';
    this.root.innerHTML = `<div class="osc-camp">
      <section class="osc-camp-rail">
        <header><strong>${s.rested ? 'Grupo descansado' : 'À luz da fogueira'}</strong>
        ${gm ? `<button type="button" data-il="choose" data-actor="exp" aria-expanded="${xp}">Fim da sessão · EXP</button>` : ''}</header>
        <div class="osc-il-heroes">${heroes.map(h => this._heroCard(h, s, mine.includes(h))).join('')}</div>
        ${mine.length ? '<small>Escolha um retrato para narrar, criar laços ou realizar uma atividade.</small>' : ''}
      </section>
      ${controls ? `<section class="osc-camp-sheet"><header><strong>${esc(title)}</strong>
        <button type="button" data-il="choose" aria-label="Fechar ações">✕</button></header>${controls}</section>` : ''}
    </div>${focus}`;
    Shell.center('interlude', null, false);
  },
};
