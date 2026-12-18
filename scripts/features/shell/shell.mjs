/**
 * Casca da tela (reconstrução de 18/12/2026): as cinco zonas fixas que valem para todos os modos.
 * Regras em docs/LAYOUT_SPEC.md e docs/INTERACTION_GUIDELINES.md.
 *
 *   1 faixa de modo      alto, no centro: modo, rodada, dia e período. Abas de modo só para o mestre.
 *   2 painel de contexto alto, à esquerda: o que o modo precisa que se leia (classe .osc-z2).
 *   3 barra do mestre    direita: ações do modo + "mesa". Só o mestre vê (borda violeta tracejada).
 *   4 janela central     uma por vez; as outras esperam na fila (classe .osc-z4 + Shell.center()).
 *   5 aviso              embaixo, no centro: a única coisa que a pessoa precisa fazer agora (.osc-z5).
 *
 * Cada modo (combate, exploração, masmorra, interlúdio) se registra com Shell.register(). A casca decide
 * qual modo está ativo, desenha a faixa e a barra do mestre e mede onde a interface do Foundry está
 * (variáveis --sh-l, --sh-r, --sh-t, --sh-b no #osc-root), para nada ficar por cima dela.
 */
import { MODULE_ID, esc, setting, isStreamUser } from '../../util.mjs';
import { quiet, fail } from '../../core/log.mjs';

/** @typedef {{ act?: string, x?: string, il?: string, v?: string, id?: string, label: string, main?: boolean, on?: boolean, end?: boolean, toggle?: boolean, group?: string, title?: string }} ShellItem */

const MODES = { combat: 'COMBATE', explore: 'EXPLORAÇÃO', dungeon: 'MASMORRA', interlude: 'INTERLÚDIO' };

export const Shell = {
  root: null,
  els: {},
  /** @type {Map<string, {priority:number, active:()=>boolean, strip?:()=>({label:string, right?:string}|null), gm?:()=>({title:string, items:ShellItem[]}|null), onClick?:(ev:Event)=>unknown}>} */
  modes: new Map(),
  queue: [],
  centers: new Map(),
  gearOpen: false,
  _raf: 0,
  _bounds: '',

  init(parent) {
    const root = document.createElement('div');
    root.className = 'osc-shell';
    root.innerHTML = `
      <div class="osc-z1" hidden></div>
      <div class="osc-z3" hidden><div class="osc-z3-bar"></div><div class="osc-z3-slot"></div></div>
      <div class="osc-qbadge" hidden></div>`;
    parent.appendChild(root);
    this.root = root;
    this.host = parent;
    this.els = { strip: root.querySelector('.osc-z1'), gm: root.querySelector('.osc-z3'), bar: root.querySelector('.osc-z3-bar'), slot: root.querySelector('.osc-z3-slot'), badge: root.querySelector('.osc-qbadge') };
    // botões com data-x (exploração/masmorra) e data-il (interlúdio) vão para o modo que os desenhou;
    // data-act segue para o palco do combate (ouvinte no #osc-root)
    root.addEventListener('click', (ev) => {
      const b = ev.target.closest?.('[data-x], [data-il], [data-sh]');
      if (!b) return;
      if (b.dataset.sh) return this._own(b.dataset.sh);
      const sec = b.closest('[data-sec]')?.dataset.sec;
      const m = sec ? this.modes.get(sec) : null;
      if (!m?.onClick) return;
      ev.preventDefault();
      try {
        const out = m.onClick(ev);
        if (out?.catch) out.catch((err) => fail(`casca: ${sec}`, err));
      } catch (err) {
        fail(`casca: ${sec}`, err);
      }
    });
    window.addEventListener('resize', () => this.refresh());
    try {
      const ro = new ResizeObserver(() => this.refresh());
      const watch = () => {
        for (const sel of ['#sidebar', '#scene-controls', '#scene-navigation', '#hotbar']) {
          const el = document.querySelector(sel);
          if (el && !el._oscShellRO) {
            el._oscShellRO = true;
            ro.observe(el);
          }
        }
      };
      watch();
      Hooks.on('renderSidebar', watch);
      Hooks.on('canvasReady', watch);
    } catch (err) {
      quiet('casca: sem ResizeObserver', err);
    }
    for (const h of ['canvasReady', 'collapseSidebar', 'updateCombat', 'deleteCombat', 'createCombat', 'updateScene']) Hooks.on(h, () => this.refresh());
    this.refresh();
  },

  /** Um modo de cena se apresenta para a casca. Maior prioridade ganha quando dois estão ativos. */
  register(id, def) {
    this.modes.set(id, { priority: 0, active: () => false, ...def });
    this.refresh();
  },

  /** Modo que está valendo agora (ou null). */
  current() {
    let best = null;
    for (const [id, m] of this.modes) {
      let on = false;
      try {
        on = !!m.active();
      } catch (err) {
        quiet(`casca: ativo? ${id}`, err);
      }
      if (on && (!best || m.priority > best.m.priority)) best = { id, m };
    }
    return best;
  },

  refresh() {
    if (this._raf || !this.root) return;
    this._raf = requestAnimationFrame(() => {
      this._raf = 0;
      try {
        this.render();
      } catch (err) {
        fail('casca', err);
      }
    });
  },

  /* ------------------------------------------------------------------ medidas */
  /** Onde a interface do Foundry está: tudo do Otherside fica dentro destas bordas. */
  measure() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const rect = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return null;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 ? r : null;
    };
    let l = 0;
    const ctl = rect('#scene-controls') ?? rect('#controls');
    if (ctl && ctl.left < vw * 0.3) l = ctl.right;
    let r = 0;
    const side = rect('#sidebar');
    if (side && side.left > vw * 0.4) r = vw - side.left;
    let t = 0;
    const nav = document.querySelector('#scene-navigation') ?? document.querySelector('#navigation');
    if (nav) {
      const parts = [nav, ...nav.children]
        .map((el) => el.getBoundingClientRect())
        .filter((x) => x.width > 0 && x.height > 0 && x.height < vh * 0.15 && x.top < vh * 0.2 && x.left < vw * 0.6);
      if (parts.length) t = Math.min(...parts.map((x) => x.bottom));
    }
    t = Math.min(t, vh * 0.12);
    let b = 0;
    const hot = rect('#hotbar');
    if (hot && hot.top > vh * 0.6) b = vh - hot.top;
    if (isStreamUser() || document.body.classList.contains('osc-stream')) l = r = t = b = 0;
    const key = `${l}|${r}|${t}|${b}`;
    if (key === this._bounds) return;
    this._bounds = key;
    const st = this.host.style;
    st.setProperty('--sh-l', `${Math.round(l)}px`);
    st.setProperty('--sh-r', `${Math.round(r)}px`);
    st.setProperty('--sh-t', `${Math.round(t)}px`);
    st.setProperty('--sh-b', `${Math.round(b)}px`);
  },

  /* ------------------------------------------------------------------ desenho */
  render() {
    this.measure();
    const on = setting('enabled') !== false;
    const cur = on ? this.current() : null;
    this.host.dataset.mode = cur?.id ?? '';
    this.syncChat(cur?.id === 'combat');
    this._renderStrip(cur);
    this._renderGm(cur, on);
    this._renderQueue();
  },

  _renderStrip(cur) {
    const el = this.els.strip;
    let info = null;
    try {
      info = cur?.m.strip?.() ?? null;
    } catch (err) {
      fail(`casca: faixa ${cur?.id}`, err);
    }
    const gm = game.user.isGM && !isStreamUser();
    if (!info && !gm) {
      el.hidden = true;
      el.innerHTML = '';
      el._h = '';
      return;
    }
    // abas só para o mestre: mostram o modo e trocam quando a troca é um botão (mapa, interlúdio)
    const mapOn = !!canvas?.scene?.getFlag?.(MODULE_ID, 'explore')?.on;
    const ilOn = !!setting('interlude')?.on;
    const tabs = gm
      ? `<div class="osc-z1-tabs">
          <button type="button" class="osc-tab${cur?.id === 'explore' || cur?.id === 'dungeon' ? ' is-on' : ''}" data-act="exploremap" title="Liga ou desliga o mapa de região nesta cena">${mapOn ? 'EXPLORAÇÃO' : 'EXPLORAÇÃO ▸'}</button>
          <span class="osc-tab${cur?.id === 'combat' ? ' is-on' : ' is-state'}" title="O combate começa pelo + HERÓIS e pelo Combat Tracker">COMBATE</span>
          <button type="button" class="osc-tab${cur?.id === 'interlude' ? ' is-on' : ''}" data-act="interlude" title="Abre ou fecha o Interlúdio">${ilOn ? 'INTERLÚDIO' : 'INTERLÚDIO ▸'}</button>
        </div>`
      : '';
    const label = info?.label ?? (cur ? MODES[cur.id] ?? '' : '');
    const html = `${tabs}<div class="osc-z1-label">${esc(label)}</div>${info?.right ? `<div class="osc-z1-right">${esc(info.right)}</div>` : ''}`;
    el.hidden = false;
    if (el._h !== html) {
      el.innerHTML = html;
      el._h = html;
    }
  },

  /** Botão da casca. Os dados vão como data-* (nunca HTML de quem chama). */
  button(it, sec) {
    const data = ['act', 'x', 'il', 'v', 'id', 'cat', 'key']
      .filter((k) => it[k] !== undefined && it[k] !== null)
      .map((k) => ` data-${k}="${esc(String(it[k]))}"`)
      .join('');
    const cls = ['osc-sb', it.main ? 'is-main' : '', it.on ? 'is-on' : '', it.end ? 'is-end' : '', it.gmOnly ? 'is-gm' : ''].filter(Boolean).join(' ');
    void sec;
    return `<button type="button" class="${cls}"${data}${it.toggle ? ` aria-pressed="${it.on === true}"` : ''}${it.title ? ` title="${esc(it.title)}"` : ''}>${this._label(it.label)}</button>`;
  },

  /** "NOME · custo" vira duas linhas fixas (nome / custo), para a quebra nunca cair no meio de uma palavra. */
  _label(label) {
    const i = String(label).indexOf(' · ');
    return i < 0 ? esc(label) : `<b>${esc(label.slice(0, i))}</b><small>${esc(label.slice(i + 3))}</small>`;
  },

  _renderGm(cur, on) {
    const el = this.els.gm;
    const gm = on && game.user.isGM && !isStreamUser();
    el.hidden = !gm;
    if (!gm) return;
    let sec = null;
    try {
      sec = cur?.m.gm?.() ?? null;
    } catch (err) {
      fail(`casca: barra ${cur?.id}`, err);
    }
    const collapsed = !!this._collapsed;
    const items = sec?.items ?? [];
    // itens com 'group' viram grupos com título (estrutura da V2: Viagem / Mapa), na ordem em que aparecem
    const groups = [];
    for (const it of items) {
      const g = it.group ?? '';
      let cur2 = groups.find((x) => x.t === g);
      if (!cur2) groups.push((cur2 = { t: g, list: [] }));
      cur2.list.push(it);
    }
    const inner = groups.map((g) => `${g.t ? `<div class="osc-z3-k">${esc(g.t)}</div>` : ''}${g.list.map((it) => this.button(it, cur.id)).join('')}`).join('');
    const modeHtml = sec ? `<div class="osc-z3-sec" data-sec="${esc(cur.id)}">${inner}</div>` : '';
    const inCombat = cur?.id === 'combat';
    const gear = this.gearOpen
      ? `<div class="osc-z3-sec osc-z3-gear">
          ${this.button({ act: 'personal', label: 'PERSONALIZAR', title: 'Tema, cores, fontes e tamanho só na sua tela' })}
          ${inCombat ? this.button({ act: 'layout', label: 'ORGANIZAR', title: 'Arrastar os blocos do combate (só na sua tela)' }) : ''}
          ${this.button({ act: 'settings', label: 'CONFIGURAÇÕES' })}
        </div>`
      : '';
    const html = `<div class="osc-z3-head"><span>${esc(sec?.title ?? 'MESA')}</span><span class="osc-seal">MESTRE</span><button type="button" class="osc-z3-fold" data-sh="fold" title="${collapsed ? 'Abrir' : 'Recolher'} a barra do mestre">${collapsed ? '▸' : '▾'}</button></div>
      ${collapsed ? '' : `${modeHtml}
      <div class="osc-z3-k">mesa</div>
      <div class="osc-z3-sec" data-sec="mesa">
        ${inCombat ? this.button({ act: 'battlebg', label: 'FUNDO', title: 'Fundo de batalha desta cena' }) : ''}
        ${this.button({ act: 'addheroes', label: '+ HERÓIS', title: inCombat ? 'Põe no combate os heróis que ainda estão fora' : 'Cria um combate com os heróis' })}
        ${this.button({ act: 'gcheck', label: 'TESTE P/ TODOS', title: 'Pedir um teste a todos os heróis' })}
        <button type="button" class="osc-sb${this.gearOpen ? ' is-on' : ''}" data-sh="gear">${this.gearOpen ? '⚙ AJUSTES ▾' : '⚙ AJUSTES ▸'}</button>
      </div>${gear}`}`;
    const bar = this.els.bar;
    if (bar._h !== html) {
      bar.innerHTML = html;
      bar._h = html;
    }
    el.dataset.collapsed = collapsed ? '1' : '0';
  },

  _own(what) {
    if (what === 'fold') this._collapsed = !this._collapsed;
    if (what === 'gear') this.gearOpen = !this.gearOpen;
    this.els.bar._h = null;
    this.refresh();
  },

  /**
   * Chat recolhido no combate (setting client chatCombat): recolhe ao entrar, abre de novo ao sair,
   * só se fomos nós que recolhemos. API da barra lateral do Foundry v13/v14 (expand/collapse).
   */
  syncChat(inCombat) {
    if (inCombat === this._chatCombat) return;
    this._chatCombat = inCombat;
    const sb = ui?.sidebar;
    if (!sb || setting('chatCombat') === false || isStreamUser()) return;
    try {
      const expanded = sb.expanded ?? !sb._collapsed;
      if (inCombat && expanded) {
        (sb.collapse ?? (() => sb.toggleExpanded?.(false))).call(sb);
        this._weCollapsed = true;
      } else if (!inCombat && this._weCollapsed) {
        (sb.expand ?? (() => sb.toggleExpanded?.(true))).call(sb);
        this._weCollapsed = false;
      }
    } catch (err) {
      quiet('casca: chat', err);
    }
  },

  /** Lugar da barra do mestre onde o combate põe o painel da criatura da vez. */
  slot() {
    return this.els.slot;
  },

  /* ------------------------------------------------------------------ pergunta rápida (no lugar do Dialog do Foundry) */
  /**
   * 0.28.1: escolhas curtas ("quem monta a barraca?") abrem no centro, no visual da HUD, por cima da janela
   * central. Resolve com o id escolhido ou null (VOLTAR / Esc).
   * @param {{title:string, note?:string, options:{id:string,label:string,img?:string}[]}} q
   */
  ask({ title, note = '', options }) {
    this._askEl?.remove();
    const el = document.createElement('div');
    el.className = 'osc-ask';
    const opt = (o) => `<button type="button" class="osc-sb" data-ask="${esc(o.id)}">${o.img ? `<img src="${esc(o.img)}" alt="">` : ''}<span>${esc(o.label)}</span></button>`;
    el.innerHTML = `<div class="osc-ask-title">${esc(title)}</div>${note ? `<div class="osc-ask-note">${esc(note)}</div>` : ''}
      <div class="osc-ask-opts">${options.map(opt).join('')}</div>
      <div class="osc-ask-foot"><button type="button" class="osc-sb" data-ask="">VOLTAR</button></div>`;
    (this.root ?? document.body).appendChild(el);
    this._askEl = el;
    return new Promise((resolve) => {
      const done = (v) => {
        document.removeEventListener('keydown', key, true);
        el.remove();
        if (this._askEl === el) this._askEl = null;
        resolve(v || null);
      };
      const key = (ev) => {
        if (ev.key === 'Escape') {
          ev.stopPropagation();
          done(null);
        }
      };
      document.addEventListener('keydown', key, true);
      el.addEventListener('click', (ev) => {
        const b = ev.target.closest?.('[data-ask]');
        if (b) done(b.dataset.ask);
      });
    });
  },

  /* ------------------------------------------------------------------ janela central com fila */
  /**
   * Uma janela central por vez. Cada parte chama isto ao desenhar a sua: a primeira que pediu fica visível,
   * as outras recebem data-queued="1" (escondidas) e entram na fila, na ordem em que chegaram.
   */
  center(key, el, open) {
    if (el) this.centers.set(key, el);
    else if (open) return;
    const i = this.queue.indexOf(key);
    if (open && i < 0) this.queue.push(key);
    if (!open && i >= 0) this.queue.splice(i, 1);
    this._renderQueue();
  },

  _renderQueue() {
    const first = this.queue[0];
    for (const [key, el] of this.centers) {
      if (!el.isConnected) continue;
      if (key === first || !this.queue.includes(key)) el.removeAttribute('data-queued');
      else el.dataset.queued = '1';
    }
    const n = this.queue.length - 1;
    const b = this.els.badge;
    if (!b) return;
    b.hidden = n < 1;
    b.textContent = n > 0 ? `+${n} NA FILA` : '';
  },
};
