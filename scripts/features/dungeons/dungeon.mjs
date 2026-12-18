/**
 * 0.26.0 — Masmorra por cenas (LB p.110–111 e p.258–264).
 *
 * Estado do mestre (no conteúdo do hexágono, diário só do mestre), ct.dg:
 *   { v: 1, theme, style: 'cenas' | 'interludio', rooms: [{ id, kind, title, text, gm, revealed, done }],
 *     cur, clocks: [{ id, name, size, filled }], focus: { kind, text, revealed } }
 * Parte pública (flag da cena, explore.dg), só com o que os jogadores já viram.
 * Leitura nossa (o livro não diz): dentro da masmorra não há teste de Viagem nem passa dia; sair volta ao mesmo hexágono.
 */
import { esc } from '../../util.mjs';
import { THEMES, ROOM_KINDS, KIND_WEIGHTS, DEFAULT_THEME } from './dungeon-tables.mjs';

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const uid = () => foundry.utils.randomID(8);
const weighted = (w) => {
  const e = Object.entries(w);
  let r = Math.random() * e.reduce((s, [, x]) => s + x, 0);
  for (const [k, x] of e) if ((r -= x) < 0) return k;
  return e[0][0];
};

export const DG_STYLES = { cenas: 'Cenas de masmorra', interludio: 'Interlúdio (um teste e o coração)' };

export const Dungeons = {
  THEMES,
  ROOM_KINDS,

  themeFor(terrain) {
    const fit = Object.entries(THEMES).filter(([, t]) => t.terrains.includes(terrain)).map(([k]) => k);
    return fit.length ? pick(fit) : DEFAULT_THEME;
  },

  /** Monta uma masmorra do modelo do tema. Cenas: 3 a 5 salas + coração. Interlúdio: 1 obstáculo + coração. */
  generate(theme = DEFAULT_THEME, style = 'cenas') {
    const T = THEMES[theme] ?? THEMES[DEFAULT_THEME];
    const room = (kind, text) => ({ id: uid(), kind, title: ROOM_KINDS[kind].label, text, gm: '', revealed: false, done: false });
    const rooms = [];
    if (style === 'interludio') {
      rooms.push(room('obstaculo', `${pick(T.rooms.obstaculo)} Um único teste em grupo leva até o coração (LB p.110).`));
    } else {
      const n = 3 + Math.floor(Math.random() * 3);
      const used = new Set();
      let fights = 0;
      for (let i = 0; i < n; i++) {
        let kind = weighted(KIND_WEIGHTS);
        if (kind === 'combate' && fights >= 2) kind = 'obstaculo'; // 2 ou 3 encontros desafiadores, não muitos fracos (LB p.260)
        if (kind === 'combate') fights++;
        const pool = T.rooms[kind].filter((t) => !used.has(t));
        const text = pick(pool.length ? pool : T.rooms[kind]);
        used.add(text);
        rooms.push(room(kind, text));
      }
      if (!fights) rooms[Math.floor(rooms.length / 2)] = room('combate', pick(T.rooms.combate));
    }
    const fk = pick(Object.keys(T.focus));
    rooms.push({ ...room('foco', T.focus[fk]), title: `Coração · ${fk}` });
    rooms[0].revealed = true;
    const clocks = [...T.clocks].sort(() => Math.random() - 0.5).slice(0, style === 'interludio' ? 1 : 2)
      .map(([name, size]) => ({ id: uid(), name, size, filled: 0 }));
    return { v: 1, theme, style, rooms, cur: 0, clocks, focus: { kind: fk, text: T.focus[fk], revealed: false } };
  },

  /** O que vai para a flag da cena (jogadores). */
  pub(dg, k, name) {
    if (!dg) return null;
    return {
      k, name, style: dg.style, theme: THEMES[dg.theme]?.label ?? '',
      cur: dg.cur, n: dg.rooms.length,
      rooms: dg.rooms.map((r) => (r.revealed ? { kind: r.kind, title: r.title, text: r.text, done: !!r.done } : { hidden: true, kind: r.kind === 'foco' ? 'foco' : '' })),
      clocks: dg.clocks.map((c) => ({ name: c.name, size: c.size, filled: c.filled })),
    };
  },

  cleared(dg) {
    return !!dg && dg.rooms.every((r) => r.done);
  },

  _clocksHtml(clocks, gm) {
    return clocks.map((c, i) => `<div class="osc-xclk ${c.filled >= c.size ? 'full' : ''}">
      <span class="osc-xclk-n">${esc(c.name)}</span>
      <span class="osc-xclk-s">${Array.from({ length: c.size }, (_, s) => `<i class="${s < c.filled ? 'on' : ''}"></i>`).join('')}</span>
      <span class="osc-xclk-v">${c.filled}/${c.size}</span>
      ${gm ? `<button class="osc-xb sm" data-x="dg-clk" data-v="${i}" data-d="-1">−</button><button class="osc-xb sm" data-x="dg-clk" data-v="${i}" data-d="1">+1</button>` : ''}
    </div>`).join('');
  },

  _strip(rooms, cur) {
    return `<div class="osc-xdg-strip">${rooms.map((r, i) => `<span class="osc-xdg-room ${r.hidden ? 'hid' : ''} ${r.done ? 'done' : ''} ${i === cur ? 'cur' : ''} k-${esc(r.kind)}" title="${esc(r.hidden ? '???' : r.title)}">${r.hidden ? (r.kind === 'foco' ? '◉' : '?') : ROOM_KINDS[r.kind]?.icon ?? '·'}</span>`).join('<b>›</b>')}</div>`;
  },

  /** Painel dos jogadores (e da Transmissão). */
  pubHtml(p) {
    if (!p) return '';
    const r = p.rooms[p.cur] ?? {};
    return `<div class="osc-xdg">
      <div class="osc-xev-band">MASMORRA · ${esc(p.theme).toUpperCase()}</div>
      <div class="osc-xev-title">${esc(p.name)}</div>
      ${this._strip(p.rooms, p.cur)}
      <div class="osc-xdg-cur"><div class="osc-xk">${esc(r.title ?? '')}</div><div class="osc-xidea-p">${esc(r.text ?? '')}</div></div>
      ${this._clocksHtml(p.clocks, false)}
    </div>`;
  },

  /** Painel do mestre: sala atual com ações; extra = HTML das ações do tipo da sala (encontro, perigo, tesouro). */
  gmHtml(dg, name, extra = '', reward = '') {
    const pubRooms = dg.rooms.map((r) => ({ ...r, hidden: !r.revealed }));
    const r = dg.rooms[dg.cur] ?? {};
    const next = dg.rooms[dg.cur + 1];
    return `<div class="osc-xdg gm">
      <div class="osc-xev-band">MASMORRA · ${esc(THEMES[dg.theme]?.label ?? '').toUpperCase()} · ${esc(DG_STYLES[dg.style] ?? '')}</div>
      <div class="osc-xev-title">${esc(name)}</div>
      ${this._strip(pubRooms, dg.cur)}
      <div class="osc-xdg-cur">
        <div class="osc-xk">SALA ${dg.cur + 1}/${dg.rooms.length} · ${esc(r.title ?? '')}${r.done ? ' · CONCLUÍDA' : ''}</div>
        <div class="osc-xidea-p">${esc(r.text ?? '')}</div>
        ${r.kind === 'foco' ? `<div class="osc-xidea-p"><b>Foco (${esc(dg.focus.kind)}):</b> ${esc(dg.focus.text)}</div>` : ''}
        <label class="osc-xdg-note">Nota só sua <input data-dg="gm" value="${esc(r.gm ?? '')}" placeholder="o que tem aqui, de verdade"></label>
      </div>
      ${extra}
      <div class="osc-xev-btns">
        <button class="osc-xb sm ${r.done ? 'on' : ''}" data-x="dg-done">${r.done ? 'SALA CONCLUÍDA' : 'CONCLUIR SALA'}</button>
        ${next ? `<button class="osc-xb sm hot" data-x="dg-next">${next.revealed ? 'IR PARA A PRÓXIMA' : 'REVELAR PRÓXIMA SALA'}</button>` : ''}
        ${dg.cur > 0 ? '<button class="osc-xb sm" data-x="dg-prev">VOLTAR UMA SALA</button>' : ''}
        <button class="osc-xb sm" data-x="dg-search" title="Teste em grupo; quem vasculha faz barulho e gasta tempo (LB p.111)">VASCULHAR</button>
        <button class="osc-xb sm" data-x="dg-rest" title="Descansar aqui enche todos os relógios em 1 (LB p.111)">DESCANSAR AQUI</button>
      </div>
      <div class="osc-xk">RELÓGIOS DE PERIGO · LB p.111</div>
      ${this._clocksHtml(dg.clocks, true)}
      <div class="osc-xev-btns"><button class="osc-xb sm" data-x="dg-addclk" data-v="4">+ RELÓGIO 4</button><button class="osc-xb sm" data-x="dg-addclk" data-v="6">+ 6</button><button class="osc-xb sm" data-x="dg-addclk" data-v="8">+ 8</button></div>
      ${reward}
      <div class="osc-xev-btns"><button class="osc-xb sm" data-x="dg-regen" title="Sorteia outra masmorra do mesmo tema">OUTRA MASMORRA</button><button class="osc-xb" data-x="dg-exit">SAIR DA MASMORRA</button></div>
    </div>`;
  },
};
