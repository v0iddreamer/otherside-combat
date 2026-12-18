/**
 * Cut-ins (vez do herói, vez do inimigo, faixa curta) e arte de crítico/fumble.
 * Tocam em TODAS as telas: são disparados por eventos que chegam a todo mundo
 * (atualização do combate e mensagem de chat), sem socket.
 */
import { MODULE_ID, esc, num, setting, glitchName } from './util.mjs';
import { attackRate, reduceFx } from './settings.mjs';
import * as FU from './fu.mjs';
import { fitArt, frameAttr } from './art-fit.mjs';
import { sfx } from './sfx.mjs';
import { highlights, forget } from './battle-stats.mjs';

const W = 1280;
const H = 720;

export class CutIn {
  static layer = null;
  static #queue = Promise.resolve();
  static #seen = new Set();

  static init() {
    const layer = document.createElement('div');
    layer.id = 'osc-cutin';
    layer.innerHTML = '<div class="osc-ci-frame"></div>';
    (document.getElementById('osc-root') ?? document.body).appendChild(layer);
    this.layer = layer;
    Hooks.on('updateCombat', (combat, changes) => this.#onCombat(combat, changes));
    Hooks.on('deleteCombat', (combat) => this.#onEnd(combat));
    Hooks.on('createChatMessage', (msg) => this.#onMessage(msg));
  }

  /** Teste da tela de resultado: api.testCutIn('win' | 'lose' | 'end') */
  static debugResult(outcome = 'win') {
    const rows = [['MAIOR DANO', { name: 'Sorreio', value: 42 }], ['MAIS CURA', { name: 'Sussubean', value: 18 }], ['LINHA DE FRENTE', { name: 'Cain_13', value: 27 }]];
    this.#enqueue(() => this.#show('result', { outcome, rows, round: 3, minutes: 12 }));
  }

  static #fit(kind = null) {
    const f = this.layer.firstElementChild;
    // 0.21.0: ENCONTRO e FIM ficam inteiros e centrados na área visível do mapa (entre as barras do Foundry)
    if (kind === 'encounter' || kind === 'result') {
      const st = document.getElementById('osc-stage');
      let r = st && !st.hidden ? st.getBoundingClientRect() : null;
      if (!r || r.width < 200 || r.height < 200) r = { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
      const s = Math.min(r.width / W, r.height / H);
      f.style.left = `${r.left + r.width / 2}px`;
      f.style.top = `${r.top + r.height / 2}px`;
      f.style.transform = `translate(-50%, -50%) scale(${s})`;
      return;
    }
    f.style.left = '';
    f.style.top = '';
    const s = Math.max(window.innerWidth / W, window.innerHeight / H);
    f.style.transform = `translate(-50%, -50%) scale(${s})`;
  }

  /* ---------------- turnos ---------------- */
  static #onCombat(combat, changes) {
    // 0.19.0: tela de ENCONTRO quando o combate começa (antes do primeiro cut-in de turno)
    if (changes?.round === 1 && !this.#seen.has(`enc:${combat.id}`)) {
      this.#seen.add(`enc:${combat.id}`);
      if (!(combat.scene && canvas?.scene && combat.scene.id !== canvas.scene.id)) this.encounter(combat);
    }
    const id = foundry.utils.getProperty(changes, 'system.activeCombatant');
    if (!id) return;
    if (combat.scene && canvas?.scene && combat.scene.id !== canvas.scene.id) return;
    const c = combat.combatants.get(id);
    if (!c?.actor) return;
    const taken = (combat.currentRoundTurnsTaken ?? []).filter((x) => x === id).length;
    const key = `${combat.id}:${combat.round}:${id}:${taken}`;
    if (this.#seen.has(key)) return;
    this.#seen.add(key);
    const kind = this.kindFor(c, taken);
    if (kind) this.play(kind, c, { taken });
  }

  /** hero | foe | short | null */
  static #shown = new Set(); // combate:combatente que já ganhou o cut-in completo (intensidade Mesa)

  static kindFor(c, taken = 0) {
    const mode = setting('cutIns') ?? 'all';
    if (mode === 'off') return null;
    const level = setting('intensity') ?? 'table';
    if (level === 'minimal') return FU.isHero(c) || mode === 'all' || mode === 'big' ? 'short' : null;
    if (level === 'table') {
      // completo só na primeira vez de cada um neste combate; depois, a faixa curta
      const key = `${c.combat?.id ?? c.parent?.id}:${c.id}`;
      if (this.#shown.has(key)) {
        if (FU.isHero(c)) return 'short';
        if (mode === 'heroes') return null;
        return mode === 'all' || (mode === 'big' && this.#big(c)) ? 'short' : null;
      }
      const k = this.#fullKind(c, taken, mode);
      if (k === 'hero' || k === 'foe') this.#shown.add(key);
      return k;
    }
    return this.#fullKind(c, taken, mode);
  }

  static #big(c) {
    const s = c.actor?.system ?? {};
    return !!s.villain?.value || s.rank?.value === 'champion';
  }

  static #fullKind(c, taken, mode) {
    if (FU.isHero(c)) return 'hero';
    if (mode === 'heroes') return null;
    const s = c.actor.system ?? {};
    const big = !!s.villain?.value || s.rank?.value === 'champion';
    if (big) return setting('cutInVillain') === 'every' || taken === 0 ? 'foe' : 'short';
    return mode === 'all' ? 'short' : null;
  }

  static play(kind, c, { taken = 0 } = {}) {
    if (setting('showCutIns') === false) return;
    const a = c.actor;
    const total = Math.max(1, num(c.totalTurns));
    const data = {
      kind,
      name: (FU.isHero(c) ? a.name : c.token?.name ?? c.name ?? a.name).toUpperCase(),
      art: FU.artOf(a, c),
      frame: FU.isHero(c) ? frameAttr(a) : '',
      cls: '',
      identity: FU.isHero(c) ? String(a.system?.resources?.identity?.name ?? '').trim() : '',
      mine: a.isOwner && !game.user.isGM,
      turn: total > 1 ? `TURNO ${Math.min(total, taken + 1)}/${total}` : '',
      ultima: a.system?.villain?.value ? FU.res(a).fp : null,
      hero: FU.isHero(c),
    };
    // enquanto o cut-in de turno toca, os comandos ficam travados (0.15.0)
    this.#busy++;
    Hooks.callAll(`${MODULE_ID}.cutin`, true);
    this.#enqueue(() => this.#show(kind, data));
    this.#enqueue(async () => {
      this.#busy = Math.max(0, this.#busy - 1);
      if (!this.#busy) Hooks.callAll(`${MODULE_ID}.cutin`, false);
    });
  }

  static #busy = 0;
  /** Um cut-in de turno está tocando ou na fila? */
  static get busy() {
    return this.#busy > 0;
  }

  /** Espera a fila de cut-ins (para animações de ataque não passarem por cima). */
  static idle() {
    return this.#queue;
  }

  /* ---------------- abertura e fim de combate (0.19.0) ---------------- */
  static encounter(combat) {
    if (setting('showCutIns') === false || setting('battleScreens') === false) return;
    const counts = new Map();
    for (const c of FU.foesOf(combat)) {
      const n = (c.token?.name ?? c.name ?? c.actor?.name ?? '?').toUpperCase();
      counts.set(n, (counts.get(n) ?? 0) + 1);
    }
    const foes = [...counts].map(([n, k]) => (k > 1 ? `${n} ×${k}` : n));
    this.#busy++;
    Hooks.callAll(`${MODULE_ID}.cutin`, true);
    this.#enqueue(() => this.#show('encounter', { foes }));
    this.#enqueue(async () => {
      this.#busy = Math.max(0, this.#busy - 1);
      if (!this.#busy) Hooks.callAll(`${MODULE_ID}.cutin`, false);
    });
  }

  static #onEnd(combat) {
    try {
      if (!combat?.started && !(combat?.round > 0)) return forget(combat);
      if (combat.scene && canvas?.scene && combat.scene.id !== canvas.scene.id) return forget(combat);
      if (setting('showCutIns') === false || setting('battleScreens') === false) return forget(combat);
      const down = (c) => !!c.isDefeated || FU.res(c.actor).hp.value <= 0;
      const foes = FU.foesOf(combat).filter((c) => c.actor);
      const party = FU.partyOf(combat).filter((c) => c.actor);
      const outcome = foes.length && foes.every(down) ? 'win' : party.length && party.every(down) ? 'lose' : 'end';
      const h = highlights(combat);
      forget(combat);
      this.#enqueue(() => this.#show('result', { outcome, rows: h.rows, round: combat.round, minutes: h.minutes }));
    } catch (err) {
      console.warn(`${MODULE_ID} | fim do combate`, err);
    }
  }

  /* ---------------- crítico e fumble ---------------- */
  static #onMessage(msg) {
    this.#skillBand(msg);
    if (setting('critArt') === false || setting('showCutIns') === false) return;
    const check = msg.getFlag?.('projectfu', 'Check');
    if (!check || !(check.critical || check.fumble)) return;
    if (!FU.activeCombat()) return;
    if (msg.visible === false || (msg.blind && !game.user.isGM)) return;
    const actor = check.actorUuid ? fromUuidSync(check.actorUuid) : null;
    const name = (actor?.name ?? msg.speaker?.alias ?? '').toUpperCase();
    const p = num(check.primary?.result);
    const q = num(check.secondary?.result);
    const data = { name, dice: `${p}+${q}`, kind: check.critical ? 'crit' : 'fumble' };
    const go = () => this.#enqueue(() => this.#show(data.kind, data));
    if (game.modules.get('dice-so-nice')?.active) {
      let done = false;
      const id = Hooks.on('diceSoNiceRollComplete', (mid) => {
        if (mid !== msg.id || done) return;
        done = true;
        Hooks.off('diceSoNiceRollComplete', id);
        go();
      });
      setTimeout(() => {
        if (done) return;
        done = true;
        Hooks.off('diceSoNiceRollComplete', id);
        go();
      }, 5000);
    } else setTimeout(go, 250);
  }

  /** Faixa com ícone e nome da habilidade/ataque/magia/item usado (todos veem). */
  static #skillBand(msg) {
    try {
      if (setting('skillBand') === false || setting('showCutIns') === false) return;
      const level = setting('intensity') ?? 'table';
      if (level === 'minimal') return;
      if (!FU.activeCombat()) return;
      if (msg.visible === false || (msg.blind && !game.user.isGM)) return;
      const uuid = msg.getFlag?.('projectfu', 'Item');
      if (!uuid) return;
      const item = fromUuidSync(uuid);
      if (!item?.name) return;
      const actor = item.parent ?? null;
      const KIND = { weapon: 'ATAQUE', customWeapon: 'ATAQUE', basic: 'ATAQUE', spell: 'MAGIA', consumable: 'ITEM', skill: 'HABILIDADE', heroic: 'HABILIDADE HEROICA', miscAbility: 'HABILIDADE' };
      const foe = actor && actor.type !== 'character';
      const who = (msg.speaker?.alias || actor?.name || '').toUpperCase();
      const icon = item.img && !/mystery-man|icons\/svg\/item-bag/.test(item.img) ? item.img : '';
      this.#enqueue(() => this.#show('skill', { name: item.name.toUpperCase(), who, icon, kind: KIND[item.type] ?? '', foe }));
    } catch (err) {
      console.warn(`${MODULE_ID} | faixa de habilidade`, err);
    }
  }

  /** Teste da faixa de habilidade pela API. */
  static debugSkill(name = 'CHAMA DUPLA', icon = 'icons/svg/fire.svg') {
    this.#enqueue(() => this.#show('skill', { name, who: (game.user.character?.name ?? 'HERÓI').toUpperCase(), icon, kind: 'MAGIA' }));
  }

  /** Teste de crítico/fumble pela API. */
  static debug(kind) {
    const name = (game.user.character?.name ?? game.user.name).toUpperCase();
    this.#enqueue(() => this.#show(kind, { name, dice: kind === 'crit' ? '6+6' : '1+1', kind }));
  }

  /* ---------------- desenho ---------------- */
  static #enqueue(fn) {
    this.#queue = this.#queue.then(fn).catch((err) => console.warn(`${MODULE_ID} | cut-in`, err));
  }

  static #html(kind, d) {
    const scan = '<div class="osc-ci-scan"></div>';
    if (kind === 'hero') {
      const title = d.mine ? 'SUA VEZ' : glitchName(d.name);
      const plate = d.mine ? [d.name, d.cls].filter(Boolean).join(' · ') : ['VEZ DO HERÓI', d.cls].filter(Boolean).join(' · ');
      return `<div class="osc-ci osc-ci-hero">
        <div class="osc-ci-dim"></div>
        <div class="osc-ci-b1"></div><div class="osc-ci-b2 osc-band"></div><div class="osc-ci-b3"></div>
        <div class="osc-ci-s1"></div><div class="osc-ci-s2"></div>
        <div class="osc-ci-art"><img src="${esc(d.art)}" ${d.frame ?? ''} alt=""></div>
        <div class="osc-ci-text">
          <div class="osc-ci-title osc-rgb osc-jit${d.mine ? '' : ' is-name'}">${title}</div>
          <div class="osc-ci-plate">${esc(plate)}</div>
          ${d.identity ? `<div class="osc-ci-id">“${esc(d.identity)}”</div>` : ''}
        </div>${scan}</div>`;
    }
    if (kind === 'foe') {
      const ult = d.ultima != null
        ? `<div class="osc-ci-ult">ULTIMA ${'<i class="on"></i>'.repeat(Math.min(6, d.ultima))}${d.ultima > 6 ? `<b>×${d.ultima}</b>` : ''}${d.ultima === 0 ? '<i></i>' : ''}</div>`
        : '';
      return `<div class="osc-ci osc-ci-foe">
        <div class="osc-ci-dim"></div>
        <div class="osc-ci-b1"></div><div class="osc-ci-b2 osc-band"></div><div class="osc-ci-b3"></div>
        <div class="osc-ci-s1"></div><div class="osc-ci-s2"></div>
        <div class="osc-ci-art"><img src="${esc(d.art)}" alt=""></div>
        <div class="osc-ci-text">
          <div class="osc-ci-title osc-rgb osc-jit">VEZ DO INIMIGO</div>
          <div class="osc-ci-row"><div class="osc-ci-plate">${esc([d.name, d.turn].filter(Boolean).join(' · '))}</div>${ult}</div>
        </div>${scan}</div>`;
    }
    if (kind === 'short') {
      return `<div class="osc-ci osc-ci-short">
        <div class="osc-ci-strip"><div class="osc-band"></div><div class="osc-ci-strip-in">
          <span class="osc-ci-kick">${d.hero ? 'VEZ DO HERÓI' : 'VEZ DO INIMIGO'}</span><span class="osc-ci-sname osc-rgb">${glitchName(d.name)}</span>${d.turn ? `<span class="osc-ci-kick">${esc(d.turn)}</span>` : ''}
        </div></div></div>`;
    }
    if (kind === 'skill') {
      return `<div class="osc-ci osc-ci-short osc-ci-skill${d.foe ? ' is-foe' : ''}">
        <div class="osc-ci-strip"><div class="osc-band"></div><div class="osc-ci-strip-in">
          ${d.icon ? `<img class="osc-ci-icon" src="${esc(d.icon)}" alt="">` : ''}
          <span class="osc-ci-who">${esc(d.who)}</span><span class="osc-ci-sname osc-rgb">${esc(d.name)}</span>${d.kind ? `<span class="osc-ci-kick">${esc(d.kind)}</span>` : ''}
        </div></div></div>`;
    }
    if (kind === 'encounter' || kind === 'result') {
      // 0.21.0: uma tela de batalha só (mesma faixa, fonte e animação); muda o título, a cor e as linhas
      const enc = kind === 'encounter';
      const tone = enc ? 'enc' : d.outcome;
      const kick = enc ? 'COMBATE' : { win: 'O COMBATE ACABOU', lose: 'O GRUPO CAIU', end: 'O COMBATE ACABOU' }[d.outcome];
      const title = enc ? 'ENCONTRO' : { win: 'VITÓRIA', lose: 'DERROTA', end: 'FIM DO CONFLITO' }[d.outcome];
      const sub = enc
        ? (d.foes.length ? d.foes.slice(0, 4).join(' · ') + (d.foes.length > 4 ? ` · +${d.foes.length - 4}` : '') : 'INIMIGOS À FRENTE')
        : `${d.round} RODADA${d.round === 1 ? '' : 'S'} · ${d.minutes} MIN`;
      const rows = enc ? '' : d.rows.map(([l, v]) => `<div class="osc-bs-row"><small>${esc(l)}</small><b>${esc(v.name.toUpperCase())}</b><span>${v.value}</span></div>`).join('');
      return `<div class="osc-ci osc-ci-bs is-${tone}${title.length > 9 ? ' is-long' : ''}">
        <div class="osc-ci-dim"></div>
        <div class="osc-bs-bars">${Array.from({ length: 6 }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</div>
        <div class="osc-bs-mid">
          <div class="osc-bs-band"><div class="osc-band"></div>
            <div class="osc-bs-in"><div class="osc-bs-kick">${esc(kick)}</div><div class="osc-bs-title osc-rgb">${esc(title)}</div><div class="osc-bs-sub">${esc(sub)}</div></div>
          <div class="osc-band"></div></div>
          ${rows ? `<div class="osc-bs-list">${rows}</div>` : ''}
        </div>${scan}</div>`;
    }
    if (kind === 'crit') {
      return `<div class="osc-ci osc-ci-crit">
        <div class="osc-ci-flash"></div>
        <svg class="osc-ci-rays" viewBox="0 0 1280 720" preserveAspectRatio="none" aria-hidden="true"><path d="M640 360 L0 60 M640 360 L0 660 M640 360 L1280 40 M640 360 L1280 680 M640 360 L640 0 M640 360 L640 720 M640 360 L0 360 M640 360 L1280 360 M640 360 L300 0 M640 360 L980 720 M640 360 L980 0 M640 360 L300 720"/></svg>
        <div class="osc-ci-ring"></div><div class="osc-ci-ring r2"></div>
        <i class="osc-cs s1"></i><i class="osc-cs s2"></i><i class="osc-cs s3"></i>
        <div class="osc-ci-sparks">${Array.from({ length: 14 }, (_, i) => `<i style="--a:${Math.round((i * 360) / 14 + (i % 3) * 7)}deg;--r:${260 + (i % 4) * 70}px;--t:${(i % 5) * 40}ms"></i>`).join('')}</div>
        <div class="osc-ci-cband osc-band"></div>
        <div class="osc-ci-ctext">
          <div class="osc-ci-cbox osc-rgb osc-jit">CRÍTICO!</div>
          <div class="osc-ci-cplate">${esc(d.name)} · DADOS IGUAIS ${esc(d.dice)}</div>
        </div></div>`;
    }
    if (kind === 'fumble') {
      return `<div class="osc-ci osc-ci-fumble">
        <div class="osc-ci-dark"></div>
        <i class="osc-fb f1"></i><i class="osc-fb f2"></i><i class="osc-fb f3"></i><i class="osc-fb f4"></i>
        <div class="osc-ci-ctext">
          <div class="osc-ci-ftitle osc-rgb osc-jit">FUMBLE</div>
          <div class="osc-ci-fplate">SINAL PERDIDO · ${esc(d.name)} · ${esc(d.dice)}</div>
        </div></div>`;
    }
    return '';
  }

  static #show(kind, d) {
    if (!this.layer) return;
    const calm = reduceFx();
    const dur = { hero: 2125, foe: 2125, short: 1375, skill: calm ? 1560 : Math.min(2800, 1560 / attackRate()), crit: 2300, fumble: 1625, encounter: 2600, result: 5600 }[kind] * (calm ? 0.65 : 1); // 20% mais lentos
    sfx({ hero: 'turn', foe: 'foe', short: 'short', skill: 'skill', crit: 'crit', fumble: 'fumble', encounter: 'encounter', result: d?.outcome === 'lose' ? 'defeat' : d?.outcome === 'win' ? 'victory' : 'short' }[kind]);
    this.#fit(kind);
    const frame = this.layer.firstElementChild;
    frame.innerHTML = this.#html(kind, d);
    this.layer.dataset.calm = calm ? '1' : '0';
    this.layer.style.setProperty('--osc-ci-dur', `${dur}ms`);
    this.layer.classList.add('is-on');
    const img = frame.querySelector('img');
    const ready = img && !img.complete ? new Promise((r) => {
      img.onload = img.onerror = r;
      setTimeout(r, 400);
    }) : Promise.resolve();
    return ready.then(
      () => {
        if (img?.dataset.frame) fitArt(img, { manualOnly: true }); // ajuste manual do retrato vale no cut-in
      }).then(
      () =>
        new Promise((resolve) => {
          const el = frame.firstElementChild;
          el?.classList.add('is-play');
          setTimeout(() => {
            this.layer.classList.remove('is-on');
            frame.innerHTML = '';
            resolve();
          }, dur);
        }),
    );
  }
}

/** Escolher a arte do busto/cut-in de um ator (imagem grande, de preferência PNG recortado). */
export function pickArt(actor) {
  if (!actor?.isOwner) return;
  const FP = foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
  const current = actor.getFlag(MODULE_ID, FU.FLAG_ART) || actor.img || '';
  new FP({
    type: 'image',
    current,
    callback: async (path) => {
      await actor.setFlag(MODULE_ID, FU.FLAG_ART, path);
      ui.notifications.info(`Arte do busto e do cut-in de ${actor.name} atualizada.`);
    },
  }).render(true);
}

export async function clearArt(actor) {
  if (!actor?.isOwner) return;
  await actor.unsetFlag(MODULE_ID, FU.FLAG_ART);
  ui.notifications.info(`${actor.name} volta a usar a imagem do personagem.`);
}
