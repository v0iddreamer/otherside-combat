/**
 * 0.23.0 — Modo Exploração: mapa de região com grade hexagonal do Foundry.
 *
 * - Cena marcada como mapa (clique direito na cena → "Otherside: usar como mapa de região").
 * - Terreno, caminho, diário e tempo ficam em flags da cena. O conteúdo de cada hexágono (segredo)
 *   fica num diário só do mestre, que os jogadores não recebem.
 * - Névoa própria: o grupo vê o hexágono onde está, os vizinhos e o que já visitou.
 * - Jogadores votam no vizinho; maioria move o token do grupo em 3 s. O mestre desempata clicando.
 * - Cada hexágono = 6 h (um período). Teste de Viagem no 1º passo de cada dia, rolado pelo mestre,
 *   com os poderes dos heróis aplicados. Hexágono com conteúdo: zoom, card e a cena abre sozinha.
 * Quem escreve em documentos é sempre o cliente do mestre; os outros só pedem pelo socket.
 */
import { Shell } from './features/shell/shell.mjs';
import { MODULE_ID, esc, setting, isStreamUser } from './util.mjs';
import { TERRAINS, DEFAULT_TERRAIN, DICE, THREAT, partyHeroes, travelMods, finalDie, hazardDamage } from './explore-travel.mjs';
import { ideaTable, HAZARD_RULE, DISCOVERY_RULE } from './explore-tables.mjs';
import { stageScene, enterScene, clearArena, fillEncounterHP, formation } from './scenes.mjs';
import { Bus, isActiveGM } from './core/bus.mjs';
import { Encounters, DUNGEON, diffForDie } from './features/encounters/encounter.mjs';
import { TravelEvents } from './features/travel-events/travel-events.mjs';
import { quiet } from './core/log.mjs';
import { Settlements, levelOf } from './features/settlements/settlement.mjs';
import { NpcGen, NPC_COUNT } from './features/npcs/npc-gen.mjs';
import { Dungeons } from './features/dungeons/dungeon.mjs';
import { heroLevel } from './fu.mjs';

const FLAG = 'explore';
const HOUR = 3600;
const PERIODS = ['MANHÃ', 'TARDE', 'NOITE', 'MADRUGADA'];
const TYPES = {
  combate: 'Combate',
  masmorra: 'Masmorra',
  npc: 'NPC',
  assentamento: 'Assentamento',
  local: 'Local / descoberta',
};
const VOTE_DELAY = 3000;
const AUTO_OPEN = 4000;

const keyOf = (o) => `${o.i},${o.j}`;
const parse = (k) => {
  const [i, j] = String(k).split(',').map(Number);
  return { i, j };
};

export const Explore = {
  root: null,
  layer: null,
  votes: new Map(), // userId -> hex
  countdown: null, // { k, at }
  event: null, // card aberto { k, title, sub, kind, auto, at, ... }
  tool: 'off', // editor: off | paint | threat | content | reveal | party
  brush: DEFAULT_TERRAIN,
  asPlayer: false,
  editor: false,
  pending: null, // resultado de viagem guardado para o card
  _voteTimer: 0,
  _autoTimer: 0,
  _painting: false,

  registerSettings() {
    game.settings.register(MODULE_ID, 'exploreOn', {
      name: 'Modo Exploração (mapa de região)',
      hint: 'Liga a névoa, o voto do caminho, o marcador de dia e período e o teste de Viagem nas cenas marcadas como mapa de região (clique direito na cena).',
      scope: 'world', config: true, type: Boolean, default: true, onChange: () => this.refresh(true),
    });
    game.settings.register(MODULE_ID, 'exploreBattle', { scope: 'world', config: false, type: Object, default: {} });
    Encounters.registerSettings();
    NpcGen.registerSettings();
    game.settings.register(MODULE_ID, 'exploreReturn', { scope: 'world', config: false, type: Object, default: {}, onChange: () => this.refresh() });
  },

  init(stageRoot) {
    this._registerShell();
    this.root = document.createElement('div');
    this.root.className = 'osc-exp';
    this.root.hidden = true;
    (stageRoot ?? document.body).appendChild(this.root);
    this.root.addEventListener('click', (ev) => this._onClick(ev));
    // 0.24.0: campos do card de perigo/descoberta guardados ao mudar (o card é redesenhado com frequência)
    this.root.addEventListener('change', (ev) => {
      if (ev.target?.dataset?.te && this._te()) TravelEvents.read(this.root, this._te());
      if (ev.target?.dataset?.dg === 'gm') this._dgNote(ev.target.value);
    });
    // 0.25.0: ficha arrastada para a lista de personagens do card
    this.root.addEventListener('dragover', (ev) => {
      if (ev.target.closest?.('[data-drop="npc"]')) ev.preventDefault();
    });
    this.root.addEventListener('drop', (ev) => {
      if (!ev.target.closest?.('[data-drop="npc"]') || !game.user.isGM) return;
      ev.preventDefault();
      const TE = foundry.applications?.ux?.TextEditor?.implementation ?? globalThis.TextEditor;
      const d = TE.getDragEventData(ev);
      if (d?.uuid && d.type === 'Actor') this._dropNpc(d.uuid);
    });
    // resultado do teste em grupo do FU, para o card do perigo
    Hooks.on('createChatMessage', (msg) => {
      if (game.user.isGM && this._te() && TravelEvents.onMessage(this._te(), msg)) this.refresh();
    });

    for (const hook of ['getSceneContextOptions', 'getSceneDirectoryEntryContext', 'getSceneNavigationContext']) {
      Hooks.on(hook, (_app, options) => {
        if (!Array.isArray(options)) return;
        const sceneOf = (li) => {
          const el = li?.[0] ?? li;
          const id = el?.dataset?.entryId ?? el?.dataset?.documentId ?? el?.dataset?.sceneId;
          return id ? game.scenes.get(id) : null;
        };
        options.push(
          {
            label: 'Otherside: usar como mapa de região',
            name: 'Otherside: usar como mapa de região',
            icon: '<i class="fa-solid fa-map-location-dot"></i>',
            visible: (li) => game.user.isGM && !sceneOf(li)?.getFlag(MODULE_ID, FLAG)?.on,
            condition: (li) => game.user.isGM && !sceneOf(li)?.getFlag(MODULE_ID, FLAG)?.on,
            callback: (li) => this.enable(sceneOf(li)),
            onClick: (_e, li) => this.enable(sceneOf(li)),
          },
          {
            label: 'Otherside: deixar de ser mapa de região',
            name: 'Otherside: deixar de ser mapa de região',
            icon: '<i class="fa-solid fa-map"></i>',
            visible: (li) => game.user.isGM && !!sceneOf(li)?.getFlag(MODULE_ID, FLAG)?.on,
            condition: (li) => game.user.isGM && !!sceneOf(li)?.getFlag(MODULE_ID, FLAG)?.on,
            callback: (li) => sceneOf(li)?.setFlag(MODULE_ID, FLAG, { on: false }),
            onClick: (_e, li) => sceneOf(li)?.setFlag(MODULE_ID, FLAG, { on: false }),
          },
        );
      });
    }

    Hooks.on(`${MODULE_ID}.toggleMap`, (scene) => this.toggle(scene));
    // 0.27.0: descanso feito no Interlúdio também pula para a manhã no mapa
    Hooks.on(`${MODULE_ID}.interludeRest`, (id) => {
      const origin = id ? game.scenes.get(id) : canvas.scene;
      if (game.user.isGM && origin?.getFlag(MODULE_ID, FLAG)?.on) this.rest(origin);
    });
    Bus.on(['xvote', 'xcount', 'xclear', 'xevent', 'xclose', 'xpan'], (msg) => this._onSocket(msg));
    Hooks.on('canvasReady', () => {
      this.votes.clear();
      this.countdown = null;
      this._drawLayer();
      this.refresh(true);
    });
    Hooks.on('updateScene', (scene, ch) => {
      if (scene.id !== canvas?.scene?.id) return;
      if (ch?.flags?.[MODULE_ID] || 'grid' in (ch ?? {})) this.refresh(true);
    });
    Hooks.on('updateToken', (doc) => {
      if (this.isMap() && doc.id === this.state().party) setTimeout(() => this.refresh(true), 50);
    });
    Hooks.on('updateWorldTime', () => this.refresh());
    for (const h of ['createCombat', 'deleteCombat', 'updateCombat']) Hooks.on(h, () => this.refresh());
    Hooks.on('deleteCombat', (combat) => this._afterCombat(combat));
    canvas?.app?.ticker?.add?.((dt) => this._tick(dt));
    this._bindCanvas();
    if (canvas?.ready) {
      this._drawLayer();
      this.refresh(true);
    }
  },

  /* ------------------------------------------------------------ estado */
  isMap(scene = canvas?.scene) {
    return setting('exploreOn') !== false && !!scene?.getFlag(MODULE_ID, FLAG)?.on && !!canvas?.grid?.isHexagonal;
  },
  state(scene = canvas?.scene) {
    const s = scene?.getFlag(MODULE_ID, FLAG) ?? {};
    return {
      on: !!s.on,
      terrain: s.terrain ?? {},
      threat: s.threat ?? {},
      visited: Array.isArray(s.visited) ? s.visited : [],
      party: s.party ?? null,
      t0: Number.isFinite(s.t0) ? s.t0 : 0,
      lastDay: s.lastDay ?? 0,
      legs: Number(s.legs) || 0, // hexágonos andados desde o último teste (2 = 1 dia de Viagem)
      carto: !!s.carto,
      locked: !!s.locked,
      log: Array.isArray(s.log) ? s.log : [],
      dg: s.dg ?? null, // 0.26.0: masmorra em andamento (parte pública)
    };
  },
  // 0.23.4: gravação em fila e por chave. Antes a flag inteira era apagada e regravada; um traço de pincel
  // que começava nesse meio-tempo lia o terreno vazio e, ao salvar, apagava o resto da pintura.
  _queue: Promise.resolve(),
  _enqueue(fn) {
    this._queue = this._queue.then(fn).catch((err) => console.error(`${MODULE_ID} | mapa`, err));
    return this._queue;
  },
  /** Campos simples ou listas (visited, log, party, carto...): troca o valor do campo. */
  save(patch, scene = canvas?.scene) {
    if (!game.user.isGM || !scene) return Promise.resolve();
    return this._enqueue(() => {
      const base = `flags.${MODULE_ID}.${FLAG}`;
      const upd = {};
      for (const [k, v] of Object.entries(patch)) upd[`${base}.${k}`] = v;
      return scene.update(upd);
    });
  },
  /** Mapas por hexágono (terrain, threat): grava só as chaves mudadas; null apaga a chave. */
  saveKeys(field, map, scene = canvas?.scene) {
    if (!game.user.isGM || !scene || !Object.keys(map).length) return Promise.resolve();
    return this._enqueue(() => {
      const base = `flags.${MODULE_ID}.${FLAG}.${field}`;
      const upd = {};
      for (const [k, v] of Object.entries(map)) {
        if (v === null) upd[`${base}.-=${k}`] = null;
        else upd[`${base}.${k}`] = v;
      }
      return scene.update(upd);
    });
  },
  partyToken() {
    const st = this.state();
    const t = st.party ? canvas.tokens?.get(st.party) : null;
    return t ?? canvas.tokens?.placeables?.find((p) => p.actor?.type === 'party') ?? null;
  },
  partyHex() {
    const t = this.partyToken();
    return t ? keyOf(canvas.grid.getOffset(t.center)) : null;
  },
  terrainOf(k) {
    return this.state().terrain[k] ?? DEFAULT_TERRAIN;
  },
  dieOf(k) {
    const st = this.state();
    return Number(st.threat[k]) || TERRAINS[this.terrainOf(k)]?.die || 8;
  },
  neighbors(k) {
    try {
      return canvas.grid.getAdjacentOffsets(parse(k)).map(keyOf).filter((n) => this._inside(n));
    } catch (err) {
      quiet('explore: vizinhos do hexágono', err);
      return [];
    }
  },
  revealed() {
    const st = this.state();
    const set = new Set(st.visited);
    const here = this.partyHex();
    if (here) set.add(here);
    for (const v of [...set]) for (const n of this.neighbors(v)) set.add(n);
    return set;
  },
  clock() {
    const st = this.state();
    const dt = Math.max(0, (game.time?.worldTime ?? 0) - st.t0);
    const day = Math.floor(dt / (24 * HOUR)) + 1;
    const per = Math.floor((dt % (24 * HOUR)) / (6 * HOUR));
    return { day, per, label: PERIODS[per] ?? '' };
  },
  heroes() {
    return partyHeroes(this.partyToken()?.actor);
  },

  /* ------------------------------------------------------------ ligar */
  async toggle(scene = canvas?.scene) {
    if (!scene || !game.user.isGM) return;
    if (!scene.getFlag(MODULE_ID, FLAG)?.on) return this.enable(scene);
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: 'Mapa de região' },
      content: '<p>Desligar o Modo Exploração nesta cena? Terreno, caminho e conteúdo ficam guardados para quando ligar de novo.</p>',
    });
    if (ok) await scene.setFlag(MODULE_ID, FLAG, { on: false });
  },
  async enable(scene) {
    if (!scene || !game.user.isGM) return;
    const G = CONST.GRID_TYPES;
    const hex = [G.HEXODDR, G.HEXEVENR, G.HEXODDQ, G.HEXEVENQ].includes(scene.grid?.type);
    if (!hex) {
      const ok = await foundry.applications.api.DialogV2.confirm({
        window: { title: 'Mapa de região' },
        content: '<p>Esta cena não tem grade hexagonal. Trocar para <b>hexagonal (linhas ímpares)</b>? Depois você ajusta o tamanho do hexágono na configuração da cena.</p>',
      });
      if (!ok) return;
      await scene.update({ 'grid.type': G.HEXODDR });
    }
    await scene.update({ tokenVision: false, 'fog.exploration': false });
    const cur = scene.getFlag(MODULE_ID, FLAG) ?? {};
    await scene.setFlag(MODULE_ID, FLAG, { ...cur, on: true, t0: Number.isFinite(cur.t0) ? cur.t0 : game.time.worldTime });
    await this.journal(scene, true);
    ui.notifications.info('Mapa de região ligado. Abra o editor no painel do mapa (botão ✎ EDITOR) para pintar o terreno.');
    if (scene.id === canvas?.scene?.id) this.refresh(true);
  },

  /** Diário só do mestre com o conteúdo secreto dos hexágonos. */
  async journal(scene = canvas?.scene, create = false) {
    let j = game.journal.find((e) => e.getFlag(MODULE_ID, 'mapScene') === scene?.id);
    if (!j && create && game.user.isGM) {
      j = await JournalEntry.create({
        name: `Otherside · conteúdo · ${scene.name}`,
        ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE },
        flags: { [MODULE_ID]: { mapScene: scene.id, content: {} } },
      });
    }
    return j;
  },
  content(k) {
    const j = game.user.isGM ? game.journal.find((e) => e.getFlag(MODULE_ID, 'mapScene') === canvas?.scene?.id) : null;
    const all = j?.getFlag(MODULE_ID, 'content') ?? {};
    return k ? all[k] ?? null : all;
  },
  async setContent(k, data, scene = canvas.scene) {
    const j = await this.journal(scene, true);
    if (!j) return;
    // 0.25.0: grava só a chave do hexágono (regra 3 da arquitetura: nunca apagar e regravar a flag inteira)
    await j.update({ [`flags.${MODULE_ID}.content.-=${k}`]: null });
    if (data) await j.update({ [`flags.${MODULE_ID}.content.${k}`]: data });
    this.refresh(true);
  },

  /* ------------------------------------------------------------ canvas */
  _inside(k) {
    const r = canvas?.dimensions?.sceneRect;
    if (!r) return false;
    const c = canvas.grid.getCenterPoint(parse(k));
    return c.x >= r.x - 2 && c.y >= r.y - 2 && c.x <= r.x + r.width + 2 && c.y <= r.y + r.height + 2;
  },
  _allHexes() {
    const r = canvas.dimensions.sceneRect;
    const a = canvas.grid.getOffset({ x: r.x, y: r.y });
    const b = canvas.grid.getOffset({ x: r.x + r.width, y: r.y + r.height });
    const out = [];
    for (let i = a.i - 1; i <= b.i + 1; i++) for (let j = a.j - 1; j <= b.j + 1; j++) {
      const k = `${i},${j}`;
      if (this._inside(k)) out.push(k);
    }
    return out;
  },
  _poly(k, shrink = 0) {
    const o = parse(k);
    const v = canvas.grid.getVertices(o);
    if (!shrink) return v.flatMap((p) => [p.x, p.y]);
    const c = canvas.grid.getCenterPoint(o);
    return v.flatMap((p) => [c.x + (p.x - c.x) * (1 - shrink), c.y + (p.y - c.y) * (1 - shrink)]);
  },
  _cloudTexture() {
    if (this._cloudTex) return this._cloudTex;
    const cv = document.createElement('canvas');
    cv.width = cv.height = 512;
    const g = cv.getContext('2d');
    for (let n = 0; n < 140; n++) {
      const x = Math.random() * 512, y = Math.random() * 512, r = 30 + Math.random() * 90;
      for (const [dx, dy] of [[0, 0], [512, 0], [-512, 0], [0, 512], [0, -512]]) {
        const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        gr.addColorStop(0, 'rgba(214,230,255,0.22)');
        gr.addColorStop(1, 'rgba(214,230,255,0)');
        g.fillStyle = gr;
        g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
      }
    }
    this._cloudTex = PIXI.Texture.from(cv);
    return this._cloudTex;
  },
  _drawLayer() {
    try {
      this.layer?.destroy({ children: true });
    } catch (err) {
      quiet('explore', err);
    }
    this.layer = null;
    if (!canvas?.ready) return;
    const host = canvas.interface ?? canvas.stage;
    const L = new PIXI.Container();
    L.eventMode = 'none';
    L.zIndex = 50;
    L.sortableChildren = false;
    const g = (name) => {
      const x = new PIXI.Graphics();
      x.name = name;
      L.addChild(x);
      return x;
    };
    L.tint = g('tint');
    L.fog = g('fog');
    try {
      L.fog.filters = [new PIXI.BlurFilter(6)];
    } catch (err) {
      quiet('explore: sem filtro', err);
    }
    const r = canvas.dimensions.sceneRect;
    L.clouds = new PIXI.TilingSprite(this._cloudTexture(), r.width, r.height);
    L.clouds.position.set(r.x, r.y);
    L.cloudMask = new PIXI.Graphics();
    L.addChild(L.clouds, L.cloudMask);
    L.clouds.mask = L.cloudMask;
    L.grid = g('grid');
    L.path = g('path');
    L.marks = g('marks');
    L.labels = new PIXI.Container();
    L.addChild(L.labels);
    host.addChild(L);
    this.layer = L;
  },
  _redrawLayer() {
    const L = this.layer;
    if (!L || L.destroyed) return;
    for (const k of ['tint', 'fog', 'cloudMask', 'grid', 'path', 'marks']) L[k].clear();
    L.labels.removeChildren().forEach((c) => c.destroy());
    const map = this.isMap();
    L.visible = map;
    if (!map) return;
    const st = this.state();
    const gm = game.user.isGM;
    const all = this._allHexes();
    const rev = this.revealed();
    const fogA = gm && !this.asPlayer ? 0.42 : 0.82;
    const content = gm ? this.content() : {};

    // terreno pintado (só no editor do mestre)
    if (gm && this.editor) {
      for (const k of all) {
        const t = TERRAINS[this.terrainOf(k)];
        L.tint.beginFill(t?.color ?? 0xffffff, st.terrain[k] ? 0.32 : 0.08).drawPolygon(this._poly(k, 0.04)).endFill();
      }
    }
    // névoa
    for (const k of all) {
      if (rev.has(k)) continue;
      const p = this._poly(k, -0.04);
      L.fog.beginFill(0x0a1433, fogA).drawPolygon(p).endFill();
      L.cloudMask.beginFill(0xffffff, 1).drawPolygon(p).endFill();
    }
    L.clouds.alpha = gm && !this.asPlayer ? 0.5 : 1;
    // grade fina nos revelados
    L.grid.lineStyle({ width: 1.5, color: 0x0a1433, alpha: 0.4 });
    for (const k of rev) L.grid.drawPolygon(this._poly(k));
    if (gm && this.editor) {
      L.grid.lineStyle({ width: 1, color: 0x0a1433, alpha: 0.35 });
      for (const k of all) if (!rev.has(k)) L.grid.drawPolygon(this._poly(k));
    }
    // caminho
    const pts = st.visited.map((k) => canvas.grid.getCenterPoint(parse(k)));
    if (pts.length > 1) {
      L.path.lineStyle({ width: 5, color: 0xff2fb4, alpha: 0.9 });
      L.path.moveTo(pts[0].x, pts[0].y);
      for (const p of pts.slice(1)) L.path.lineTo(p.x, p.y);
    }
    // vizinhos e votos
    const here = this.partyHex();
    if (here && !st.locked && !this.editor) {
      for (const n of this.neighbors(here)) {
        L.marks.lineStyle({ width: 3, color: 0xffffff, alpha: 0.85 }).drawPolygon(this._poly(n, 0.1));
      }
      const tally = this._tally();
      for (const [k, users] of tally) {
        const c = canvas.grid.getCenterPoint(parse(k));
        const win = this.countdown?.k === k;
        L.marks.lineStyle({ width: 5, color: win ? 0xc6ff3d : 0xff2fb4, alpha: 1 });
        L.marks.beginFill(win ? 0xc6ff3d : 0xff2fb4, 0.18).drawPolygon(this._poly(k, 0.06)).endFill();
        const size = canvas.grid.size;
        users.forEach((u, idx) => {
          const box = new PIXI.Graphics();
          const w = size * 0.2;
          const x = c.x - (users.length * (w + 3)) / 2 + idx * (w + 3);
          box.beginFill(Number(u.color ?? 0xff2fb4), 1).lineStyle({ width: 2, color: 0xffffff }).drawRect(x, c.y - w / 2, w, w).endFill();
          const t = new PIXI.Text((u.character?.name ?? u.name ?? '?').slice(0, 1).toUpperCase(), {
            fontFamily: 'VT323, monospace', fontSize: Math.round(w * 0.9), fill: 0xffffff, stroke: 0x0a1433, strokeThickness: 3,
          });
          t.anchor.set(0.5);
          t.position.set(x + w / 2, c.y);
          L.labels.addChild(box, t);
        });
      }
    }
    // conteúdo (só o mestre vê)
    if (gm && !this.asPlayer) {
      const col = { combate: 0xff2fb4, masmorra: 0xb07cff, npc: 0x59d8ff, assentamento: 0xffb38a, local: 0xc6ff3d };
      for (const [k, c] of Object.entries(content)) {
        if (!this._inside(k)) continue;
        const p = canvas.grid.getCenterPoint(parse(k));
        const rr = canvas.grid.size * 0.16;
        L.marks.lineStyle({ width: 3, color: 0x0a1433 }).beginFill(col[c.type] ?? 0xffffff, c.done ? 0.35 : 1).drawCircle(p.x, p.y - canvas.grid.size * 0.22, rr).endFill();
        const t = new PIXI.Text(c.done ? '✓' : (TYPES[c.type] ?? '?').slice(0, 1), { fontFamily: 'VT323, monospace', fontSize: Math.round(rr * 1.5), fill: 0x0a1433 });
        t.anchor.set(0.5);
        t.position.set(p.x, p.y - canvas.grid.size * 0.22);
        L.labels.addChild(t);
      }
      if (this.editor) {
        for (const [k, d] of Object.entries(st.threat)) {
          const p = canvas.grid.getCenterPoint(parse(k));
          const t = new PIXI.Text(`d${d}`, { fontFamily: 'VT323, monospace', fontSize: Math.round(canvas.grid.size * 0.28), fill: 0xffffff, stroke: 0x0a1433, strokeThickness: 4 });
          t.anchor.set(0.5);
          t.position.set(p.x, p.y + canvas.grid.size * 0.2);
          L.labels.addChild(t);
        }
      }
    }
  },
  _tick(dt) {
    const L = this.layer;
    if (!L || L.destroyed || !L.visible) return;
    L.clouds.tilePosition.x += 0.12 * dt;
    L.clouds.tilePosition.y += 0.05 * dt;
  },
  _bindCanvas() {
    // 0.23.3: escuta o clique no elemento <canvas> do Foundry (fase de captura), não nos eventos PIXI do palco,
    // que no v14 não chegavam. Com uma ferramenta do editor ativa, o clique não passa para o Foundry
    // (sem retângulo de seleção nem arrastar token enquanto pinta).
    if (this._bound) return;
    this._bound = true;
    const board = () => canvas?.app?.view ?? document.getElementById('board');
    const world = (ev) => {
      try {
        if (typeof canvas.canvasCoordinatesFromClient === 'function') return canvas.canvasCoordinatesFromClient({ x: ev.clientX, y: ev.clientY });
        const r = board().getBoundingClientRect();
        return canvas.stage.toLocal(new PIXI.Point(ev.clientX - r.left, ev.clientY - r.top));
      } catch (err) {
        quiet('explore: ponto do clique', err);
        return null;
      }
    };
    const onBoard = (ev) => !!canvas?.ready && ev.target === board();
    const editing = () => game.user.isGM && this.editor && this.tool !== 'off';
    document.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0 || !onBoard(ev) || !this.isMap()) return;
      const p = world(ev);
      if (!p) return;
      const k = keyOf(canvas.grid.getOffset(p));
      if (!this._inside(k)) return;
      if (editing()) {
        ev.stopPropagation();
        ev.preventDefault();
        this._painting = this.tool === 'paint' || this.tool === 'reveal';
        this._editHex(k);
        return;
      }
      this._clickHex(k);
    }, true);
    document.addEventListener('pointermove', (ev) => {
      if (!this._painting) return;
      if (!(ev.buttons & 1)) {
        this._painting = false;
        this._flushPaint();
        return;
      }
      ev.stopPropagation();
      const p = world(ev);
      if (p) this._editHex(keyOf(canvas.grid.getOffset(p)), true);
    }, true);
    document.addEventListener('pointerup', (ev) => {
      if (!this._painting) return;
      ev.stopPropagation();
      this._painting = false;
      this._flushPaint();
    }, true);
  },

  /* ------------------------------------------------------------ editor */
  _paintBuf: null,
  _editHex(k, drag = false) {
    if (!this._inside(k)) return;
    const st = this.state();
    if (this.tool === 'paint') {
      this._paintBuf ??= {};
      if ((this._paintBuf[k] ?? st.terrain[k]) === this.brush) return;
      this._paintBuf[k] = this.brush;
      const L = this.layer;
      const t = TERRAINS[this.brush];
      L?.tint.beginFill(t.color, 0.45).drawPolygon(this._poly(k, 0.04)).endFill();
      if (!drag) this._flushPaint();
      return;
    }
    if (this.tool === 'reveal') {
      this._revealBuf ??= new Map(); // hexágono → true (revelar) / false (esconder)
      const on = this._revealBuf.has(k) ? this._revealBuf.get(k) : st.visited.includes(k);
      if (drag && on) return;
      this._revealBuf.set(k, drag ? true : !on);
      if (!drag) this._flushPaint();
      return;
    }
    if (this.tool === 'threat') {
      const cur = Number(st.threat[k]) || 0;
      const idx = cur ? DICE.indexOf(cur) + 1 : 0;
      this.saveKeys('threat', { [k]: idx >= DICE.length ? null : DICE[idx] });
      return;
    }
    if (this.tool === 'content') return this.contentDialog(k);
    if (this.tool === 'party') return this.placeParty(k);
  },
  _flushPaint() {
    const paint = this._paintBuf;
    const reveal = this._revealBuf;
    this._paintBuf = null;
    this._revealBuf = null;
    if (paint && Object.keys(paint).length) this.saveKeys('terrain', paint);
    if (reveal?.size) {
      this._enqueue(() => {
        const vis = new Set(this.state().visited);
        for (const [k, on] of reveal) on ? vis.add(k) : vis.delete(k);
        return canvas.scene.update({ [`flags.${MODULE_ID}.${FLAG}.visited`]: [...vis] });
      });
    }
  },
  async placeParty(k) {
    let t = this.partyToken();
    if (!t) {
      const ctl = canvas.tokens.controlled[0];
      if (!ctl) return ui.notifications.warn('Coloque o token do Grupo na cena (ou selecione o token que representa o grupo) e clique de novo.');
      t = ctl;
    }
    const c = canvas.grid.getCenterPoint(parse(k));
    await t.document.update({ x: c.x - t.w / 2, y: c.y - t.h / 2 }, { animate: false });
    const st = this.state();
    await this.save({ party: t.id, visited: st.visited.includes(k) ? st.visited : [...st.visited, k] });
  },
  async contentDialog(k) {
    const c = this.content(k) ?? { type: 'combate', name: '', ref: '', actors: [], once: true, note: '' };
    const opts = Object.entries(TYPES).map(([v, l]) => `<option value="${v}" ${v === c.type ? 'selected' : ''}>${l}</option>`).join('');
    const html = `<div class="osc-exp-form">
      <p class="hint">Hexágono ${esc(k)} · ${esc(TERRAINS[this.terrainOf(k)]?.label)}. Arraste da barra lateral para os campos.</p>
      <label>Tipo <select name="type">${opts}</select></label>
      <label>Nome que os jogadores veem <input name="name" value="${esc(c.name)}" placeholder="Ruína de Vesper"></label>
      <label>Nível do assentamento (só para Assentamento) <select name="level">${Settlements.LEVELS.map((l, i) => `<option value="${i}" ${i === levelOf(c) ? 'selected' : ''}>${i} · ${l.label}${l.inn ? ` (estalagem ${l.inn}z)` : ''}</option>`).join('')}</select></label>
      <label>Cena, diário ou ator ligado <input name="ref" value="${esc(c.ref)}" placeholder="arraste uma Cena, Diário ou Ator"></label>
      <label>Criaturas do combate (uma por linha) <textarea name="actors" rows="3" placeholder="arraste atores aqui">${esc((c.actors ?? []).join('\n'))}</textarea></label>
      <label>Nota só do mestre <textarea name="note" rows="2">${esc(c.note ?? '')}</textarea></label>
      <label class="row"><input type="checkbox" name="once" ${c.once !== false ? 'checked' : ''}> Acontece uma vez só</label>
      ${c.done ? '<label class="row"><input type="checkbox" name="reset"> Já aconteceu: reativar</label>' : ''}
    </div>`;
    const DialogV2 = foundry.applications.api.DialogV2;
    const res = await DialogV2.wait({
      window: { title: 'Conteúdo do hexágono' },
      content: html,
      buttons: [
        { action: 'save', label: 'Salvar', default: true, callback: (_e, btn) => new foundry.applications.ux.FormDataExtended(btn.form).object },
        { action: 'del', label: 'Remover', callback: () => 'del' },
        { action: 'cancel', label: 'Cancelar', callback: () => null },
      ],
      render: (_ev, dlg) => {
        const el = dlg?.element ?? _ev?.target?.element;
        const TE = foundry.applications?.ux?.TextEditor?.implementation ?? globalThis.TextEditor;
        el?.querySelectorAll('input[name="ref"], textarea[name="actors"]').forEach((f) => {
          f.addEventListener('dragover', (e) => e.preventDefault());
          f.addEventListener('drop', (e) => {
            e.preventDefault();
            const d = TE.getDragEventData(e);
            if (!d?.uuid) return;
            if (f.tagName === 'TEXTAREA') f.value = `${f.value.trim()}\n${d.uuid}`.trim();
            else f.value = d.uuid;
          });
        });
      },
    });
    if (!res) return;
    if (res === 'del') return this.setContent(k, null);
    const data = {
      type: res.type,
      name: String(res.name ?? '').trim() || TYPES[res.type],
      ref: String(res.ref ?? '').trim(),
      actors: String(res.actors ?? '').split(/\s+/).map((s) => s.trim()).filter(Boolean),
      note: String(res.note ?? ''),
      once: res.type === 'assentamento' || res.type === 'npc' ? false : !!res.once,
      done: res.reset ? false : !!c.done,
      level: Number(res.level ?? 2),
      npcs: c.npcs,
    };
    await this.setContent(k, data);
  },
  async battleDialog() {
    const map = { ...(setting('exploreBattle') ?? {}) };
    const scenes = game.scenes.filter((s) => !s.getFlag(MODULE_ID, FLAG)?.on);
    // 0.24.0: uma cena de dia e outra de noite por terreno (e para masmorra); formato antigo = mesma nas duas
    const cur = (k, when) => (typeof map[k] === 'string' ? map[k] : map[k]?.[when] ?? '');
    const sel = (k, when) => {
      const o = scenes.map((s) => `<option value="${s.uuid}" ${cur(k, when) === s.uuid ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
      return `<select name="${k}.${when}"><option value="">${when === 'day' ? '(a própria cena do mapa)' : '(a mesma do dia)'}</option>${o}</select>`;
    };
    const rows = Object.entries(this._places()).map(([k, l]) => `<div class="osc-xbattle-row"><b>${esc(l)}</b><label>Dia ${sel(k, 'day')}</label><label>Noite ${sel(k, 'night')}</label></div>`).join('');
    const res = await foundry.applications.api.DialogV2.wait({
      window: { title: 'Cena de batalha por terreno' },
      position: { width: 640 },
      content: `<div class="osc-exp-form"><p class="hint">Combate num hexágono sem cena própria abre a cena do terreno. À noite (noite e madrugada) usa a cena da noite, se houver.</p>${rows}</div>`,
      buttons: [{ action: 'save', label: 'Salvar', default: true, callback: (_e, btn) => new foundry.applications.ux.FormDataExtended(btn.form).object }, { action: 'cancel', label: 'Cancelar', callback: () => null }],
    });
    if (!res) return;
    const out = {};
    for (const k of Object.keys(this._places())) {
      const day = String(res[`${k}.day`] ?? '');
      const night = String(res[`${k}.night`] ?? '');
      if (day || night) out[k] = { day, night };
    }
    await game.settings.set(MODULE_ID, 'exploreBattle', out);
  },

  /* ------------------------------------------------------------ voto e passo */
  _clickHex(k) {
    const here = this.partyHex();
    const st = this.state();
    if (!here || st.locked || this.event || st.dg) return;
    if (!this.neighbors(here).includes(k)) return;
    if (game.user.isGM) return this.step(k); // mestre desempata / força
    if (isStreamUser()) return;
    const mine = this.votes.get(game.user.id) === k ? null : k;
    this._applyVote(game.user.id, mine);
    Bus.emit('xvote', { u: game.user.id, k: mine, s: canvas.scene.id });
  },
  _applyVote(u, k) {
    if (k) this.votes.set(u, k);
    else this.votes.delete(u);
    if (game.user.isGM) this._checkMajority();
    this.refresh(true);
  },
  _voters() {
    const sid = setting('streamUser');
    return game.users.filter((u) => u.active && !u.isGM && u.id !== sid);
  },
  _tally() {
    const m = new Map();
    for (const [uid, k] of this.votes) {
      const u = game.users.get(uid);
      if (!u) continue;
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(u);
    }
    return m;
  },
  _checkMajority() {
    const need = Math.floor(this._voters().length / 2) + 1;
    let win = null;
    for (const [k, us] of this._tally()) if (us.length >= need) win = k;
    if (win === this.countdown?.k) return;
    clearTimeout(this._voteTimer);
    this.countdown = win ? { k: win, at: Date.now() + VOTE_DELAY } : null;
    Bus.emit('xcount', { c: this.countdown, s: canvas.scene.id });
    if (win) this._voteTimer = setTimeout(() => this.step(win), VOTE_DELAY);
  },
  async step(k) {
    if (!game.user.isGM || this._stepping) return;
    const t = this.partyToken();
    const from = this.partyHex();
    if (!t || !from) return ui.notifications.warn('Defina o token do grupo no editor (ferramenta GRUPO).');
    this._stepping = true;
    clearTimeout(this._voteTimer);
    this.votes.clear();
    this.countdown = null;
    Bus.emit('xclear', { s: canvas.scene.id });
    try {
      const st = this.state();
      const before = this.clock();
      const heroes = this.heroes();
      const mods = travelMods(heroes);
      // 0.23.6: teste de Viagem a cada dia de Viagem = 2 hexágonos (no 1º passo de cada par), não por dia do calendário
      let roll = null;
      if (st.legs % 2 === 0) roll = await this.travelRoll(Math.max(this.dieOf(from), this.dieOf(k)), mods, heroes);
      const c = canvas.grid.getCenterPoint(parse(k));
      await t.document.update({ x: c.x - t.w / 2, y: c.y - t.h / 2 });
      const visited = [...st.visited.filter((v) => v !== k), k];
      const terr = TERRAINS[this.terrainOf(k)]?.label ?? '';
      const log = [...st.log, { d: before.day, p: before.per, txt: `→ ${terr}` }].slice(-40);
      if (roll) log.push({ d: before.day, p: before.per, txt: `Viagem d${roll.die} → ${roll.total}${roll.kind ? ` · ${roll.kind === 'perigo' ? 'PERIGO' : 'DESCOBERTA'}` : ''}` });
      await this.save({ visited, log: log.slice(-40), legs: (st.legs + 1) % 2 });
      await game.time.advance((6 / Math.max(1, mods.mult)) * HOUR);
      this._emitPan(c, 1);
      const after = this.clock();
      if (after.per >= 2 && after.per !== before.per) {
        ui.notifications.info(`Otherside: o grupo chegou à ${PERIODS[after.per].toLowerCase()}. Andar agora é marcha noturna; você pode subir a ameaça ou descansar.`);
      }
      // evento do hexágono
      let ct = this.content(k);
      const place = ct?.type === 'assentamento' || ct?.type === 'npc';
      if (ct && (!ct.done || place)) return this.openEvent(k, ct, roll);
      if (roll?.kind) return this.openEvent(k, null, roll);
      // 0.25.0: hexágono pintado como Assentamento abre o card do lugar mesmo sem conteúdo ligado
      if (!ct && this.terrainOf(k) === 'assentamento') {
        ct = { type: 'assentamento', name: 'Assentamento', level: 2, ref: '', actors: [], note: '', once: false, done: false };
        await this.setContent(k, ct);
        return this.openEvent(k, ct, null);
      }
    } finally {
      this._stepping = false;
    }
  },
  async travelRoll(baseDie, mods, heroes, reroll = false) {
    const die = finalDie(baseDie, mods);
    const r = await new Roll(`1d${die}`).evaluate();
    const total = r.total;
    const kind = total >= 6 ? 'perigo' : total <= mods.discover ? 'descoberta' : null;
    const notes = [];
    if (mods.stepDown) notes.push(`Viajante Experiente (${esc(mods.stepDown)}): d${baseDie} → d${die}`);
    if (mods.discoverBy) notes.push(`Caçador de Tesouros (${esc(mods.discoverBy)}): descoberta com ${mods.discover} ou menos`);
    if (mods.multBy) notes.push(`${esc(mods.multBy)}: ×${mods.mult} de distância`);
    if (reroll) notes.push('Cartografia: rolagem refeita, vale a nova');
    // Prático: recupera NP Pontos de Inventário depois de cada teste de Viagem
    for (const { actor, level } of mods.resourceful) {
      const ip = actor.system?.resources?.ip;
      if (!ip) continue;
      const v = Math.min(Number(ip.max ?? 0), Number(ip.value ?? 0) + level);
      if (v > Number(ip.value ?? 0)) {
        await actor.update({ 'system.resources.ip.value': v });
        notes.push(`Prático (${esc(actor.name)}): +${v - Number(ip.value ?? 0)} PI`);
      }
    }
    for (const ck of mods.cook) notes.push(`Cozinheiro Viajante (${esc(ck.name)}): +${ck.level * 2} ingredientes (com Culinária)`);
    const level = Math.max(1, ...heroes.map((a) => Number(a.system?.level?.value ?? 1)));
    const dmg = hazardDamage(level);
    const head = kind === 'perigo' ? 'PERIGO!' : kind === 'descoberta' ? 'DESCOBERTA!' : 'SEM INCIDENTES';
    await r.toMessage({
      speaker: { alias: 'Teste de Viagem' },
      flavor: `<div class="osc-exp-chat"><b>${head}</b> · ${THREAT[die] ?? ''} d${die}${notes.length ? `<ul>${notes.map((n) => `<li>${n}</li>`).join('')}</ul>` : ''}${kind === 'perigo' ? `<p>Dano de perigo (nível ${level}): ${dmg.join(' / ')}</p>` : ''}</div>`,
    });
    return { die, base: baseDie, total, kind, cartoOk: mods.cartography.length > 0 && !this.state().carto, grimoire: mods.grimoire };
  },

  /* ------------------------------------------------------------ evento e cena */
  async openEvent(k, ct, roll) {
    const kind = ct ? ct.type : roll?.kind;
    const title = ct ? ct.name : roll?.kind === 'perigo' ? 'PERIGO!' : 'DESCOBERTA!';
    const top = ct ? (roll?.kind === 'perigo' ? 'PERIGO!' : ct.type === 'assentamento' ? 'VOCÊS CHEGARAM A' : 'VOCÊS ENCONTRARAM') : roll?.kind === 'perigo' ? `TESTE DE VIAGEM d${roll.die} → ${roll.total}` : `TESTE DE VIAGEM d${roll.die} → ${roll.total}`;
    let sub = ct ? TYPES[ct.type] : 'o mestre descreve o que acontece';
    if (ct?.type === 'assentamento') sub = `Nível ${levelOf(ct)} · ${Settlements.LEVELS[levelOf(ct)].label}`;
    // 0.24.0: combate ligado sem fichas e sem cena = encontro gerado pelo terreno (o mestre confere antes)
    const genFight = ct?.type === 'combate' && !ct.actors?.length && !ct.ref;
    const canOpen = !!ct && !genFight && (!!ct.ref || (ct.type === 'combate' && ct.actors?.length));
    // 0.25.0: assentamento e NPC não abrem a cena sozinhos (o card é o lugar)
    const place = ct?.type === 'assentamento' || ct?.type === 'npc';
    if (place && game.user.isGM) ct = await this._ensureNpcs(k, ct);
    const ev = { t: 'xevent', s: canvas.scene.id, k, kind, title, top, sub, auto: canOpen && !place && ct?.type !== 'masmorra' ? Date.now() + AUTO_OPEN : 0, grimoire: roll?.grimoire ?? [], pub: place ? this._pub(ct) : null };
    // 0.23.7: sem conteúdo ligado, o mestre recebe uma sugestão das tabelas de perigo/descoberta (só ele vê)
    const idea = !ct && (kind === 'perigo' || kind === 'descoberta') ? await this._rollIdea(kind) : null;
    // 0.24.0: perigo e descoberta sem conteúdo ganham as ações do mestre (teste em grupo, dano, recompensa)
    const te = !ct && (kind === 'perigo' || kind === 'descoberta') ? TravelEvents.fresh(kind, this.heroes()) : null;
    if (te?.kind === 'descoberta') this._teTables = await TravelEvents.tables();
    this.event = { ...ev, ct, roll, canOpen, idea, enc: null, te };
    Bus.emit(ev.t, ev);
    this._showEvent(ev);
    if (genFight && game.user.isGM) await this._buildEnc();
    clearTimeout(this._autoTimer);
    if (ev.auto) this._autoTimer = setTimeout(() => this.openScene(), AUTO_OPEN);
  },

  /* ------------------------------------------------------------ 0.26.0: masmorra por cenas */
  dgx: null, // só no mestre: { room, enc, te } da sala atual
  _te() {
    return this.event?.te ?? (this.state().dg ? this.dgx?.te : null) ?? null;
  },
  _dgCt() {
    const p = this.state().dg;
    const ct = p ? this.content(p.k) : null;
    return ct?.dg ? { k: p.k, ct, dg: ct.dg } : null;
  },
  async _dgSave(k, ct, dg) {
    const out = { ...ct, dg };
    await this.setContent(k, out);
    await this.save({ dg: Dungeons.pub(dg, k, ct.name) });
    this.refresh();
  },
  async enterDungeon(style) {
    const e = this.event;
    if (!game.user.isGM || !e?.ct) return;
    const { k, ct } = e;
    const dg = ct.dg && !Dungeons.cleared(ct.dg) ? ct.dg : Dungeons.generate(Dungeons.themeFor(this.terrainOf(k)), style);
    this.closeEvent();
    this.dgx = null;
    await this._log(`Entrou na masmorra: ${ct.name}`);
    await this._dgSave(k, { ...ct, once: false }, dg);
  },
  _dgRoomExtra(dg) {
    const r = dg.rooms[dg.cur];
    if (!r) return '';
    const heroes = this.heroes();
    if (this.dgx?.room !== r.id) {
      const kind = r.kind === 'armadilha' || r.kind === 'obstaculo' ? 'perigo' : r.kind === 'tesouro' ? 'descoberta' : null;
      this.dgx = { room: r.id, enc: null, te: kind ? TravelEvents.fresh(kind, heroes) : null };
      if (kind === 'descoberta') TravelEvents.tables().then((t) => (this._teTables = t));
    }
    let out = '';
    if (this.dgx.te) out += TravelEvents.html(this.dgx.te, heroes, this._teTables ?? []);
    if (r.kind === 'combate' || (r.kind === 'foco' && dg.focus.kind === 'antagonista')) {
      out += this.dgx.enc ? Encounters.html(this.dgx.enc, 'Masmorra') : '<div class="osc-xev-btns"><button class="osc-xb" data-x="enc-new">GERAR COMBATE DA MASMORRA</button></div>';
    }
    return out;
  },
  async _dgEnc(opts = {}) {
    const prev = this.dgx.enc;
    const d = this._dgCt();
    const r = d?.dg.rooms[d.dg.cur];
    // coração com antagonista: um degrau acima
    const diff = opts.diff ?? prev?.diff ?? (r?.kind === 'foco' ? 'hard' : diffForDie(this.dieOf(d?.k)));
    const enc = await Encounters.build({ place: opts.place ?? prev?.place ?? DUNGEON, night: this.clock().per >= 2, diff, heroes: this.heroes() });
    this.dgx = { ...this.dgx, enc };
    this.refresh();
  },
  async _dgFight() {
    const d = this._dgCt();
    const enc = this.dgx.enc;
    const actors = await Encounters.materialize(enc);
    if (!actors.length) return ui.notifications.warn('Otherside: não consegui criar as criaturas do encontro.');
    const rooms = d.dg.rooms.map((x, i) => (i === d.dg.cur ? { ...x, done: true } : x));
    const origin = canvas.scene;
    const log = [...this.state().log, { ...this._now(), txt: `Combate na masmorra: ${[...new Set(enc.entries.map(x => x.name))].join(', ')}` }].slice(-40);
    await game.settings.set(MODULE_ID, 'exploreReturn', { scene: origin.id, k: d.k });
    await this._startCombat({ type: 'combate', name: 'Masmorra', actors, generated: true, place: enc.place, night: enc.night }, null, d.k);
    const dg = { ...d.dg, rooms };
    await this.setContent(d.k, { ...d.ct, dg }, origin);
    await this.save({ log, dg: Dungeons.pub(dg, d.k, d.ct.name) }, origin);
    this.dgx = { ...this.dgx, enc: null };
  },
  async _dgNote(v) {
    const d = this._dgCt();
    if (!d || !game.user.isGM) return;
    const rooms = d.dg.rooms.map((x, i) => (i === d.dg.cur ? { ...x, gm: String(v) } : x));
    await this.setContent(d.k, { ...d.ct, dg: { ...d.dg, rooms } });
  },
  async _dgAction(a, b = null) {
    const d = this._dgCt();
    if (!d) return;
    const { k, ct } = d;
    let dg = foundry.utils.deepClone(d.dg);
    const v = Number(b?.dataset?.v);
    const fillAll = (n) => {
      for (const c of dg.clocks) c.filled = Math.max(0, Math.min(c.size, c.filled + n));
    };
    const full = dg.clocks.filter((c) => c.filled >= c.size).map((c) => c.id);
    if (a === 'dg-next' && dg.rooms[dg.cur + 1]) {
      dg.rooms[dg.cur].done = true;
      dg.cur += 1;
      dg.rooms[dg.cur].revealed = true;
      if (dg.rooms[dg.cur].kind === 'foco') dg.focus.revealed = true;
      await this._log(`Masmorra: ${dg.rooms[dg.cur].title}`);
    } else if (a === 'dg-prev' && dg.cur > 0) dg.cur -= 1;
    else if (a === 'dg-done') dg.rooms[dg.cur].done = !dg.rooms[dg.cur].done;
    else if (a === 'dg-clk' && dg.clocks[v]) {
      const c = dg.clocks[v];
      c.filled = Math.max(0, Math.min(c.size, c.filled + Number(b.dataset.d)));
    } else if (a === 'dg-addclk') {
      const name = await foundry.applications.api.DialogV2.prompt({
        window: { title: `Novo relógio de perigo (${v} seções)` },
        content: '<input name="n" placeholder="ex.: monstros errantes" autofocus>',
        ok: { callback: (_e, btn) => btn.form.elements.n.value },
        rejectClose: false,
      });
      if (!name) return;
      dg.clocks.push({ id: foundry.utils.randomID(8), name: String(name), size: v || 6, filled: 0 });
    } else if (a === 'dg-search') {
      const heroes = this.heroes();
      TravelEvents.groupCheck(this.dgx?.te ?? TravelEvents.fresh('perigo', heroes), heroes[0]);
      ui.notifications.info('Otherside: vasculhar gasta tempo e faz barulho. Se fizer sentido, encha um relógio (+1).');
      return;
    } else if (a === 'dg-rest') {
      fillAll(1);
      await ChatMessage.create({ speaker: { alias: 'Masmorra' }, content: '<div class="osc-exp-chat"><b>DESCANSO NA MASMORRA</b><p>Todos os relógios de perigo enchem 1 seção (LB p.111). O descanso só vale com barraca mágica ou lugar seguro (LB p.90).</p></div>' });
    } else if (a === 'dg-regen') {
      const ok = await foundry.applications.api.DialogV2.confirm({ window: { title: 'Outra masmorra' }, content: '<p>Sortear outra masmorra do mesmo tema? O progresso desta se perde.</p>', rejectClose: false });
      if (!ok) return;
      dg = Dungeons.generate(dg.theme, dg.style);
      this.dgx = null;
    } else if (a === 'dg-exit') {
      const cleared = Dungeons.cleared(dg);
      await this.setContent(k, { ...ct, dg: cleared ? null : dg, done: cleared });
      await this.save({ dg: null });
      this.dgx = null;
      await this._log(cleared ? `Masmorra concluída: ${ct.name}` : `Saiu da masmorra: ${ct.name}`);
      const t = this.partyToken();
      if (t) this._emitPan(t.center, 1);
      return this.refresh(true);
    }
    const nowFull = dg.clocks.filter((c) => c.filled >= c.size && !full.includes(c.id));
    for (const c of nowFull) {
      await ChatMessage.create({ speaker: { alias: 'Masmorra' }, content: `<div class="osc-exp-chat"><b>RELÓGIO CHEIO: ${esc(c.name)}</b><p>A ameaça acontece por completo agora.</p></div>` });
    }
    await this._dgSave(k, ct, dg);
    if (a === 'dg-rest') Hooks.callAll(`${MODULE_ID}.interlude`, 'ermos');
  },
  _dgReward() {
    const heroes = this.heroes();
    const level = Math.max(1, ...heroes.map((h) => heroLevel(h)));
    return `<div class="osc-xte-k">Recompensas (LB p.264, nível ${level}, ${heroes.length} PJ): use a tabela do tesouro; o coração costuma guardar o maior prêmio.</div>`;
  },

  /* ------------------------------------------------------------ 0.25.0: lugar e personagens */
  _pub(ct) {
    return {
      set: ct.type === 'assentamento' ? Settlements.pub(ct) : null,
      npcs: (ct.npcs ?? []).filter((n) => n.known).map((n) => NpcGen.pub(n)),
    };
  },
  async _ensureNpcs(k, ct) {
    if (Array.isArray(ct.npcs)) return ct;
    const lv = ct.type === 'assentamento' ? levelOf(ct) : 2;
    const npcs = [];
    for (const u of ct.actors ?? []) {
      const n = await NpcGen.fromActor(u, lv);
      if (n) npcs.push(n);
    }
    const want = ct.type === 'npc' ? 1 : NPC_COUNT[lv];
    if (npcs.length < want) npcs.push(...(await NpcGen.many(lv, want - npcs.length)));
    const out = { ...ct, npcs };
    await this.setContent(k, out);
    return out;
  },
  async _saveCt(ct) {
    const e = this.event;
    if (!e) return;
    await this.setContent(e.k, ct);
    const sub = ct.type === 'assentamento' ? `Nível ${levelOf(ct)} · ${Settlements.LEVELS[levelOf(ct)].label}` : this.event.sub;
    this.event = { ...this.event, ct, sub, pub: this._pub(ct) };
    Bus.emit('xevent', { ...this._bare(), pub: this.event.pub });
    this.refresh();
  },
  _bare() {
    return { ...this.event, ct: undefined, roll: undefined, idea: undefined, enc: undefined, te: undefined };
  },
  async _placeAction(a, b) {
    const e = this.event;
    const ct = e?.ct;
    if (!ct) return;
    const heroes = this.heroes();
    const party = this.partyToken()?.actor;
    const lv = ct.type === 'assentamento' ? levelOf(ct) : 2;
    const npcs = [...(ct.npcs ?? [])];
    const i = npcs.findIndex((n) => n.id === b.dataset.v);
    if (a === 'set-lv') return this._saveCt({ ...ct, level: Math.max(0, Math.min(5, lv + Number(b.dataset.v))) });
    if (a.startsWith('set-')) {
      return Settlements.action(a, ct, party, heroes, async () => {
        await this.rest();
        this.closeEvent();
        Hooks.call(`${MODULE_ID}.interlude`, 'assentamento', { rested: true });
      });
    }
    if (a === 'npc-add') return this._saveCt({ ...ct, npcs: [...npcs, await NpcGen.generate(lv)] });
    if (a === 'npc-all') {
      const out = [];
      for (const n of npcs) out.push(await NpcGen.generate(lv, n));
      return this._saveCt({ ...ct, npcs: out });
    }
    if (i < 0) return;
    const n = npcs[i];
    if (a === 'npc-known') npcs[i] = { ...n, known: !n.known };
    else if (a === 'npc-fix') npcs[i] = { ...n, fixed: !n.fixed };
    else if (a === 'npc-re') npcs[i] = await NpcGen.generate(lv, { ...n, fixed: false }).then((x) => ({ ...x, fixed: n.fixed && !!n.actor }));
    else if (a === 'npc-del') npcs.splice(i, 1);
    else if (a === 'npc-sheet') return (await fromUuid(n.actor).catch(() => null))?.sheet?.render(true);
    if (a === 'npc-known' && !n.known) await this._log(`Conheceram ${n.name} (${n.role})`);
    return this._saveCt({ ...ct, npcs });
  },
  async _dropNpc(uuid) {
    const ct = this.event?.ct;
    if (!ct || !game.user.isGM) return;
    const n = await NpcGen.fromActor(uuid, ct.type === 'assentamento' ? levelOf(ct) : 2);
    if (!n) return ui.notifications.warn('Otherside: arraste uma ficha de ator.');
    return this._saveCt({ ...ct, npcs: [...(ct.npcs ?? []), n] });
  },
  async _log(txt) {
    await this.save({ log: [...this.state().log, { ...this._now(), txt }].slice(-40) });
  },
  async _rollIdea(kind, n = null) {
    const rows = ideaTable(kind);
    if (!n) n = (await new Roll('1d20').evaluate()).total;
    const row = rows[n - 1] ?? rows[0];
    const heroes = this.heroes();
    const level = Math.max(1, ...heroes.map((a) => Number(a.system?.level?.value ?? 1)));
    return { kind, n, title: row.title, text: row.text, level, dmg: kind === 'perigo' ? hazardDamage(level) : null };
  },
  async _pickIdea() {
    const kind = this.event?.idea?.kind;
    if (!kind) return;
    const rows = ideaTable(kind);
    const DialogV2 = foundry.applications.api.DialogV2;
    const list = rows.map((r, i) => `<button type="button" class="osc-xidea-pick" data-n="${i + 1}"><b>${i + 1}</b> ${esc(r.title)}<span>${esc(r.text)}</span></button>`).join('');
    let n = null;
    await DialogV2.wait({
      window: { title: kind === 'perigo' ? 'Perigos de Viagem (d20)' : 'Descobertas de Viagem (d20)' },
      position: { width: 560 },
      content: `<div class="osc-xidea-list">${list}</div>`,
      buttons: [{ action: 'cancel', label: 'Cancelar', callback: () => null }],
      render: (_ev, dlg) => {
        const el = dlg?.element ?? _ev?.target?.element;
        el?.querySelectorAll('.osc-xidea-pick').forEach((b) => b.addEventListener('click', () => {
          n = Number(b.dataset.n);
          dlg.close();
        }));
      },
    }).catch((err) => quiet('explore: lista de sugestões', err));
    if (!n || !this.event?.idea) return;
    this.event = { ...this.event, idea: await this._rollIdea(kind, n) };
    this.refresh();
  },
  _showIdea() {
    const i = this.event?.idea;
    if (!i || !game.user.isGM) return;
    this.event = { ...this.event, title: i.title, sub: i.text, idea: { ...i, shown: true } };
    const { ct: _c, roll: _r, idea: _i, enc: _n, te: _t, ...pub } = this.event;
    Bus.emit('xevent', pub);
    this.refresh();
  },
  async _teAction(a, b) {
    const te = TravelEvents.read(this.root, this._te());
    const heroes = this.heroes();
    if (a === 'te-who') {
      te.off = te.off.includes(b.dataset.v) ? te.off.filter((x) => x !== b.dataset.v) : [...te.off, b.dataset.v];
      return this.refresh();
    }
    if (a === 'te-gc') {
      await TravelEvents.groupCheck(te, heroes.find((h) => h.id === te.leader) ?? heroes[0]);
      return this.refresh();
    }
    if (a === 'te-dmg') await TravelEvents.damage(te, heroes, Number(b.dataset.v) || 0);
    else if (a === 'te-status') await TravelEvents.status(te, heroes);
    else if (a === 'te-ip') await TravelEvents.ip(te, heroes);
    else if (a === 'te-zenit') await TravelEvents.zenit(te, this.partyToken()?.actor, heroes);
    else if (a === 'te-table') await TravelEvents.table(te);
    else if (a === 'te-rest' && this.state().dg) return this._dgAction('dg-rest');
    else if (a === 'te-rest') {
      await this.rest();
      this.closeEvent();
      Hooks.call(`${MODULE_ID}.interlude`, 'ermos', { rested: true });
    }
    return this.refresh();
  },
  _places() {
    return { ...Object.fromEntries(Object.entries(TERRAINS).map(([k, t]) => [k, t.label])), [DUNGEON]: 'Masmorra' };
  },
  async _buildEnc(opts = {}) {
    if (!this.event && this.state().dg && this.dgx) return this._dgEnc(opts);
    const e = this.event;
    if (!e || !game.user.isGM) return;
    const prev = e.enc;
    const place = opts.place ?? prev?.place ?? (e.ct?.type === 'masmorra' ? DUNGEON : this.terrainOf(e.k));
    const diff = opts.diff ?? prev?.diff ?? diffForDie(this.dieOf(e.k));
    clearTimeout(this._autoTimer);
    const enc = await Encounters.build({ place, night: this.clock().per >= 2, diff, heroes: this.heroes() });
    if (this.event !== e && this.event?.k !== e.k) return;
    this.event = { ...this.event, enc, auto: 0 };
    this.refresh();
  },
  async _fightEnc() {
    if (!this.event && this.state().dg && this.dgx?.enc) return this._dgFight();
    const e = this.event;
    const enc = e?.enc;
    if (!enc?.entries?.length || !game.user.isGM) return;
    const actors = await Encounters.materialize(enc);
    if (!actors.length) return ui.notifications.warn('Otherside: não consegui criar as criaturas do encontro.');
    const { k, ct } = e;
    const origin = canvas.scene;
    const log = [...this.state().log, { ...this._now(), txt: `Combate: ${[...new Set(enc.entries.map((x) => x.name))].join(', ')}` }].slice(-40);
    await game.settings.set(MODULE_ID, 'exploreReturn', { scene: origin.id, k });
    this.closeEvent();
    await this._startCombat({ type: 'combate', name: 'Encontro', actors, generated: true, place: enc.place, night: enc.night }, null, k);
    if (ct && ct.once !== false) await this.setContent(k, { ...ct, done: true }, origin);
    await this.save({ log }, origin);
  },
  _showEvent(ev) {
    this.event = { ...(this.event ?? {}), ...ev };
    const c = canvas.grid.getCenterPoint(parse(ev.k));
    canvas.animatePan({ x: c.x, y: c.y, scale: Math.min(3, Math.max(canvas.stage.scale.x * 1.8, 1.4)), duration: 900 });
    this.refresh();
  },
  closeEvent(emit = true) {
    clearTimeout(this._autoTimer);
    this.event = null;
    this._evKey = null;
    if (emit && game.user.isGM) Bus.emit('xclose', { s: canvas?.scene?.id });
    this.refresh();
  },
  async rerollCarto() {
    const e = this.event;
    if (!e?.roll || !game.user.isGM) return;
    clearTimeout(this._autoTimer);
    await this.save({ carto: true });
    const heroes = this.heroes();
    const roll = await this.travelRoll(e.roll.base, travelMods(heroes), heroes, true);
    this.closeEvent();
    if (e.ct) return this.openEvent(e.k, e.ct, roll);
    if (roll.kind) return this.openEvent(e.k, null, roll);
  },
  async openScene() {
    const e = this.event;
    if (!game.user.isGM || !e?.ct) return this.closeEvent();
    const { ct, k } = e;
    this.closeEvent();
    const mapScene = canvas.scene;
    await game.settings.set(MODULE_ID, 'exploreReturn', { scene: mapScene.id, k });
    if (ct.once !== false) await this.setContent(k, { ...ct, done: true });
    const log = [...this.state().log, { ...this._now(), txt: `${TYPES[ct.type]}: ${ct.name}` }].slice(-40);
    await this.save({ log });
    const ref = ct.ref ? await fromUuid(ct.ref).catch(() => null) : null;
    if (ct.type === 'combate') return this._startCombat(ct, ref, k);
    if (ref?.documentName === 'Scene') return ref.activate();
    if (ref?.documentName === 'JournalEntry' || ref?.documentName === 'JournalEntryPage') {
      ref.sheet?.render(true);
      const J = foundry.documents?.collections?.Journal ?? globalThis.Journal;
      try {
        await J?.show?.(ref.parent ?? ref, { force: true });
      } catch (err) {
        quiet('explore: o mestre mostra pelo diário', err);
      }
      return;
    }
    if (ref?.documentName === 'Actor') return ref.sheet?.render(true);
  },
  async _startCombat(ct, ref, k) {
    let scene = ref?.documentName === 'Scene' ? ref : null;
    if (!scene) {
      const u = Encounters.battleScene(ct.place ?? this.terrainOf(k), ct.night ?? this.clock().per >= 2);
      scene = u ? await fromUuid(u).catch(() => null) : null;
    }
    // combate nunca acontece no mapa de região: sem cena cadastrada (ou a do mapa) → arena do módulo (estrutura da V2)
    const heroes = this.heroes();
    const origin = canvas.scene;
    if (scene?.documentName !== 'Scene' || scene.id === origin.id || scene.pack || scene.getFlag?.(MODULE_ID, FLAG)?.on) scene = await stageScene('arena');
    if (scene.id === origin.id) throw Error('Escolha uma arena diferente do mapa.');
    await clearArena(scene);
    await enterScene(scene);
    if (canvas.scene.id !== scene.id) throw Error('A arena não está ativa.');
    const r = canvas.dimensions.sceneRect;
    const actors = [];
    for (const u of ct.actors ?? []) {
      let a = await fromUuid(u).catch(() => null);
      if (a?.documentName !== 'Actor') continue;
      // criatura de compêndio: usa a cópia do mundo (ou importa uma)
      if (a.pack) {
        a = game.actors.find((x) => x._stats?.compendiumSource === u || x.flags?.core?.sourceId === u)
          ?? (await game.actors.importFromCompendium(game.packs.get(a.pack), a.id));
      }
      if (a) actors.push(a);
    }
    if (ct.generated && !actors.length) throw Error('Não foi possível carregar os inimigos.');
    const docs = await Promise.all(actors.map(async (actor, i) => {
      const pos = formation(r, i, actors.length, canvas.grid.size);
      const doc = await actor.getTokenDocument({ ...pos, hidden: false });
      const data = doc.toObject();
      if (ct.generated) data.actorLink = false;
      foundry.utils.setProperty(data, `flags.${MODULE_ID}.spawned`, true);
      return data;
    }));
    const tokens = docs.length ? await scene.createEmbeddedDocuments('Token', docs) : [];
    if (ct.generated) await fillEncounterHP(tokens);
    const combat = await Combat.create({ scene: scene.id, active: true,
      flags: { [MODULE_ID]: { origin: origin.id } } });
    const list = [
      ...heroes.map((a) => {
        const tk = scene.tokens.find((t) => t.actorId === a.id);
        return tk ? { tokenId: tk.id, sceneId: scene.id, actorId: a.id } : { actorId: a.id };
      }),
      ...tokens.map((t) => ({ tokenId: t.id, sceneId: scene.id, actorId: t.actorId })),
    ];
    if (list.length) await combat.createEmbeddedDocuments('Combatant', list);
    await combat.startCombat();
  },
  /** Cena de batalha padrão: marcada com a flag defaultBattle; criada vazia (escura, sem grade) se não existir. */

  async _afterCombat(combat) {
    if (!isActiveGM()) return;
    const origin = combat.getFlag(MODULE_ID, 'origin');
    const arena = combat.scene?.id;
    if (!origin || !arena) return;
    setTimeout(() => {
      if (canvas.scene?.id === arena && setting('exploreReturn')?.scene === origin && !game.combat?.started) this.goBack();
    }, 8000);
  },
  async goBack() {
    const ret = setting('exploreReturn') ?? {};
    const scene = game.scenes.get(ret.scene);
    if (!scene || !game.user.isGM) return;
    await enterScene(scene);
    await game.settings.set(MODULE_ID, 'exploreReturn', {});
    const t = this.partyToken();
    if (t) this._emitPan(t.center, 1);
  },
  _now() {
    const c = this.clock();
    return { d: c.day, p: c.per };
  },
  _emitPan(c, scale) {
    canvas.animatePan({ x: c.x, y: c.y, scale, duration: 800 });
    Bus.emit('xpan', { s: canvas.scene.id, x: c.x, y: c.y, scale });
  },
  async advance(hours) {
    if (!game.user.isGM) return;
    await game.time.advance(hours * HOUR);
  },
  async rest(scene = canvas.scene) {
    if (!game.user.isGM) return;
    const st = this.state(scene);
    const dt = Math.max(0, game.time.worldTime - st.t0);
    const next = Math.ceil((dt + 1) / (24 * HOUR)) * 24 * HOUR;
    await game.time.advance(next - dt);
    const log = [...st.log, { d: Math.floor(next / (24 * HOUR)) + 1, p: 0, txt: 'Descanso: começa um novo dia' }].slice(-40);
    await this.save({ carto: false, log, legs: 0 }, scene);
  },

  /* ------------------------------------------------------------ socket */
  _onSocket(msg) {
    if (!msg?.t?.startsWith?.('x')) return;
    if (msg.s && msg.s !== canvas?.scene?.id) return;
    switch (msg.t) {
      case 'xvote':
        return this._applyVote(msg.u, msg.k);
      case 'xcount':
        this.countdown = msg.c;
        return this.refresh(true);
      case 'xclear':
        this.votes.clear();
        this.countdown = null;
        return this.refresh(true);
      case 'xevent':
        return this._showEvent(msg);
      case 'xclose':
        return this.closeEvent(false);
      case 'xpan':
        return canvas.animatePan({ x: msg.x, y: msg.y, scale: msg.scale, duration: 800 });
      default:
    }
  },

  /* ------------------------------------------------------------ HUD */
  async _onClick(ev) {
    const b = ev.target.closest?.('[data-x]');
    if (!b) return;
    const a = b.dataset.x;
    const gm = game.user.isGM;
    if (a === 'editor' && gm) {
      this.editor = !this.editor;
      if (!this.editor) this.tool = 'off';
      return this.refresh(true);
    }
    if (a === 'tool' && gm) {
      this.tool = this.tool === b.dataset.v ? 'off' : b.dataset.v;
      return this.refresh(true);
    }
    if (a === 'brush' && gm) {
      this.brush = b.dataset.v;
      this.tool = 'paint';
      return this.refresh(true);
    }
    if (a === 'asplayer' && gm) {
      this.asPlayer = !this.asPlayer;
      return this.refresh(true);
    }
    if (a === 'battle' && gm) return this.battleDialog();
    if (a === 'lock' && gm) return this.save({ locked: !this.state().locked });
    if (a === 'period' && gm) return this.advance(6);
    if (a === 'rest' && gm) return Hooks.callAll(`${MODULE_ID}.interlude`, 'ermos');
    if (a === 'interlude' && gm) return Hooks.call(`${MODULE_ID}.interlude`, this.partyHex() && this.terrainOf(this.partyHex()) === 'assentamento' ? 'assentamento' : 'ermos');
    if (a === 'roll' && gm) {
      const here = this.partyHex();
      const heroes = this.heroes();
      if (here) return this.travelRoll(this.dieOf(here), travelMods(heroes), heroes).then((r) => this.save({ legs: 1 }).then(() => (r.kind ? this.openEvent(here, null, r) : null)));
    }
    if (a === 'open' && gm) return this.openScene();
    if (a === 'hold' && gm) {
      clearTimeout(this._autoTimer);
      this.event = { ...this.event, auto: 0 };
      Bus.emit('xevent', this._bare());
      return this.refresh();
    }
    if (a === 'close') return this.closeEvent(gm);
    if (a === 'carto' && gm) return this.rerollCarto();
    if (a === 'idea-re' && gm && this.event?.idea) {
      return this._rollIdea(this.event.idea.kind).then((idea) => {
        this.event = { ...this.event, idea };
        this.refresh();
      });
    }
    if (a === 'idea-list' && gm) return this._pickIdea();
    if ((a === 'enc-new' || a === 'enc-re') && gm) return this._buildEnc();
    if (a === 'enc-diff' && gm) return this._buildEnc({ diff: b.dataset.v });
    if (a === 'enc-place' && gm) return this._buildEnc({ place: this.event?.enc?.place === DUNGEON ? this.terrainOf(this.event.k) : DUNGEON });
    if (a === 'enc-go' && gm && !this._launching) {
      this._launching = true;
      try { await this._fightEnc(); }
      catch (err) { ui.notifications.error('OtherSide · ' + err.message); }
      finally { this._launching = false; }
      return;
    }
    if (a.startsWith('te-') && gm && this._te()) return this._teAction(a, b);
    if (a === 'dg-enter' && gm) return this.enterDungeon(b.dataset.v);
    if (a.startsWith('dg-') && gm) return this._dgAction(a, b);
    if ((a.startsWith('set-') || a.startsWith('npc-')) && gm && this.event?.ct) return this._placeAction(a, b);
    if (a === 'pools' && gm) return Encounters.poolDialog(this.brush in TERRAINS ? this.brush : DEFAULT_TERRAIN, this._places());
    if (a === 'idea-show' && gm) return this._showIdea();
    if (a === 'back' && gm) return this.goBack();
  },

  _ideaHtml(i) {
    const rule = i.kind === 'perigo' ? HAZARD_RULE : DISCOVERY_RULE;
    const dmg = i.dmg ? `<div class="osc-xidea-dmg">DANO (nível ${i.level}) · fraco ${i.dmg[0]} · forte ${i.dmg[1]} · intenso ${i.dmg[2]}</div>` : '';
    return `<div class="osc-xidea">
      <div class="osc-xk">SÓ VOCÊ VÊ · SUGESTÃO d20 → ${i.n}</div>
      <div class="osc-xidea-t">${esc(i.title)}</div>
      <div class="osc-xidea-p">${esc(i.text)}</div>
      ${dmg}
      <div class="osc-xidea-r">${esc(rule)}</div>
      <div class="osc-xev-btns">
        <button class="osc-xb sm" data-x="idea-re">OUTRA</button>
        <button class="osc-xb sm" data-x="idea-list">ESCOLHER DA LISTA</button>
        ${i.shown ? '' : '<button class="osc-xb sm" data-x="idea-show">MOSTRAR AOS JOGADORES</button>'}
      </div>
    </div>`;
  },
  refresh(redraw = false) {
    if (!this.root) return;
    Shell.refresh();
    if (redraw) this._redrawLayer();
    const ret = setting('exploreReturn') ?? {};
    const map = this.isMap();
    const combat = game.combat?.started && game.combat?.scene?.id === canvas?.scene?.id;
    const showBack = canvas.scene?.getFlag(MODULE_ID, "stageKind") !== "camp" && game.user.isGM && !map && ret.scene && !combat;
    if (!map && !showBack) {
      this.root.hidden = true;
      Shell.center('explore', null, false);
      return;
    }
    this.root.hidden = false;
    const sb = document.querySelector('#sidebar')?.getBoundingClientRect();
    const sc = document.querySelector('#scene-controls')?.getBoundingClientRect();
    this.root.style.setProperty('--xr', `${sb ? Math.max(12, window.innerWidth - sb.left + 12) : 12}px`);
    this.root.style.setProperty('--xl', `${sc ? sc.right + 12 : 80}px`);
    if (!map) {
      this.root.innerHTML = `<div class="osc-exp-back"><button class="osc-xb hot" data-x="back">⟲ VOLTAR AO MAPA</button></div>`;
      Shell.center('explore', null, false);
      return;
    }
    if (combat) {
      this.root.hidden = true;
      Shell.center('explore', null, false);
      return;
    }
    const st = this.state();
    const gm = game.user.isGM;
    const clk = this.clock();
    const here = this.partyHex();
    const terr = here ? TERRAINS[this.terrainOf(here)] : null;
    const heroes = this.heroes();
    const mods = travelMods(heroes);
    const base = here ? this.dieOf(here) : 8;
    const fin = finalDie(base, mods);
    const pips = PERIODS.map((p, i) => `<span class="osc-xpip ${i === clk.per ? 'on' : i < clk.per ? 'past' : ''}"><i></i>${p.slice(0, 7)}</span>`).join('');
    const sun = clk.per <= 1 ? '☀' : '☾';
    const nextTest = st.legs % 2 === 0 ? 'NO PRÓXIMO PASSO' : 'DAQUI A 2 PASSOS';
    const modsHtml = [
      mods.stepDown ? `<div><b class="c1">Viajante Experiente</b> · ${esc(mods.stepDown)} · dado −1</div>` : '',
      mods.discoverBy ? `<div><b class="c2">Caçador de Tesouros</b> · ${esc(mods.discoverBy)} · descoberta 1–${mods.discover}</div>` : '',
      mods.resourceful.length ? `<div><b class="c1">Prático</b> · ${mods.resourceful.map((r) => esc(r.actor.name)).join(', ')} · +PI</div>` : '',
      mods.cartography.length ? `<div><b class="c3">Cartografia</b> · ${esc(mods.cartography[0])} · ${st.carto ? 'usada' : 'pode rolar de novo'}</div>` : '',
      mods.multBy ? `<div><b class="c3">${esc(mods.multBy)}</b> · ×${mods.mult}</div>` : '',
    ].join('');
    const log = st.log.slice(-4).reverse().map((l) => `<div><span>D${l.d} ${PERIODS[l.p]?.slice(0, 5) ?? ''}</span> ${esc(l.txt)}</div>`).join('') || '<div class="dim">nada ainda</div>';
    const voters = this._voters().length;
    const cd = this.countdown ? Math.max(0, Math.ceil((this.countdown.at - Date.now()) / 1000)) : 0;
    const voteLine = st.dg
      ? '<div class="osc-xvote lock">DENTRO DA MASMORRA · A VIAGEM ESPERA</div>'
      : st.locked
      ? (gm ? '' : '<div class="osc-xvote lock">MAPA TRAVADO PELO MESTRE</div>') // 0.28.1: o mestre já vê DESTRAVAR na barra dele
      : this.countdown
        ? `<div class="osc-xvote go">MAIORIA · ANDA EM <span data-cd="vote">${cd}</span> s</div>`
        : `<div class="osc-xvote">${gm ? 'CLIQUE NUM VIZINHO PARA MOVER (DESEMPATE)' : this.votes.has(game.user.id) ? 'VOTO DADO · CLIQUE DE NOVO PARA TIRAR' : 'CLIQUE NUM HEXÁGONO VIZINHO PARA VOTAR'} · ${this.votes.size}/${voters}</div>`;

    let ev = '';
    if (this.event) {
      const e = this.event;
      const left = e.auto ? Math.max(0, Math.ceil((e.auto - Date.now()) / 1000)) : 0;
      const danger = e.kind === 'perigo' || e.kind === 'combate';
      const fresh = this._evKey !== `${e.k}|${e.title}`;
      this._evKey = `${e.k}|${e.title}`;
      ev = `<div class="osc-xev ${danger ? 'danger' : ''} ${fresh ? 'fresh' : ''}">
        <div class="osc-xev-band">${esc(e.top ?? '')}</div>
        <div class="osc-xev-title">${esc(e.title ?? '')}</div>
        <div class="osc-xev-sub">${esc(e.sub ?? '')}${e.auto ? ` · abrindo em <span data-cd="ev">${left}</span> s` : ''}</div>
        ${e.grimoire?.length ? `<div class="osc-xev-sub">Grimório Misterioso (${esc(e.grimoire.join(', '))}): pode fazer uma pergunta ao mestre</div>` : ''}
        ${gm ? `<div class="osc-xev-btns">
          ${this.event.canOpen ? '<button class="osc-xb hot" data-x="open">ABRIR CENA</button>' : ''}
          ${e.auto ? '<button class="osc-xb" data-x="hold">SEGURAR</button>' : ''}
          ${this.event.roll?.cartoOk ? '<button class="osc-xb" data-x="carto">CARTOGRAFIA: ROLAR DE NOVO</button>' : ''}
          <button class="osc-xb" data-x="close">FECHAR</button></div>` : ''}
        ${gm && this.event.ct?.note ? `<div class="osc-xev-note">${esc(this.event.ct.note)}</div>` : ''}
        ${gm && this.event.ct?.type === 'masmorra' ? `<div class="osc-xev-btns">${this.event.ct.dg && !Dungeons.cleared(this.event.ct.dg) ? '<button class="osc-xb hot" data-x="dg-enter" data-v="cenas">CONTINUAR A MASMORRA</button>' : '<button class="osc-xb hot" data-x="dg-enter" data-v="cenas">ENTRAR · POR CENAS</button><button class="osc-xb" data-x="dg-enter" data-v="interludio">ENTRAR · INTERLÚDIO</button>'}</div>` : ''}
        ${gm && this.event.ct?.type === 'assentamento' ? Settlements.gmHtml(this.event.ct, this.partyToken()?.actor, this.heroes()) : ''}
        ${gm && (this.event.ct?.type === 'assentamento' || this.event.ct?.type === 'npc') ? NpcGen.gmHtml(this.event.ct.npcs) : ''}
        ${!gm && e.pub ? `${Settlements.pubHtml(e.pub.set)}${NpcGen.pubHtml(e.pub.npcs)}` : ''}
        ${gm && this.event.idea ? this._ideaHtml(this.event.idea) : ''}
        ${gm && this.event.te ? TravelEvents.html(this.event.te, this.heroes(), this._teTables ?? []) : ''}
        ${gm && this.event.enc ? Encounters.html(this.event.enc, TERRAINS[this.event.enc.place]?.label ?? 'Masmorra') : ''}
        ${gm && !this.event.enc && (e.kind === 'perigo' || e.kind === 'combate') && !this.event.canOpen ? '<div class="osc-xev-btns"><button class="osc-xb" data-x="enc-new">GERAR COMBATE</button></div>' : ''}
      </div>`;
    }
    // 0.26.0: masmorra em andamento ocupa o lugar do card (quando não há outro card aberto)
    if (!ev && st.dg) {
      const d = gm ? this._dgCt() : null;
      ev = d ? Dungeons.gmHtml(d.dg, d.ct.name, this._dgRoomExtra(d.dg), d.dg.rooms[d.dg.cur]?.kind === 'tesouro' || d.dg.rooms[d.dg.cur]?.kind === 'foco' ? this._dgReward() : '') : Dungeons.pubHtml(st.dg);
      ev = `<div class="osc-xev osc-xev-dg">${ev}</div>`;
    }
    if ((this.event?.auto || this.countdown) && !this._ticking) {
      this._ticking = true;
      const tick = () => {
        const set = (sel, at) => {
          const el = this.root.querySelector(sel);
          if (el && at) el.textContent = String(Math.max(0, Math.ceil((at - Date.now()) / 1000)));
        };
        set('[data-cd="ev"]', this.event?.auto);
        set('[data-cd="vote"]', this.countdown?.at);
        if (this.event?.auto || this.countdown) setTimeout(tick, 250);
        else this._ticking = false;
      };
      setTimeout(tick, 250);
    }

    const editor = gm && this.editor
      ? `<div class="osc-xpn osc-xed">
          <div class="osc-xk">EDITOR DO MAPA</div>
          <div class="osc-xtools">
            ${[['paint', 'PINCEL'], ['threat', 'AMEAÇA'], ['content', 'CONTEÚDO'], ['reveal', 'REVELAR'], ['party', 'GRUPO']].map(([v, l]) => `<button class="osc-xb sm ${this.tool === v ? 'on' : ''}" data-x="tool" data-v="${v}">${l}</button>`).join('')}
          </div>
          <div class="osc-xpal">${Object.entries(TERRAINS).map(([k, t]) => `<button class="osc-xsw ${this.brush === k && this.tool === 'paint' ? 'on' : ''}" data-x="brush" data-v="${k}"><i style="background:#${t.color.toString(16).padStart(6, '0')}"></i>${esc(t.label)}<em>d${t.die}</em></button>`).join('')}</div>
          <div class="osc-xhint">${{ paint: 'Clique e arraste para pintar.', threat: 'Clique: sobe o dado do hexágono (d6 → d20 → automático).', content: 'Clique num hexágono para ligar combate, masmorra, NPC, assentamento ou local.', reveal: 'Clique: marca ou desmarca como visitado (revela).', party: 'Clique: põe o grupo ali (selecione o token antes, se ainda não foi definido).', off: 'Escolha uma ferramenta.' }[this.tool]}</div>
          <div class="osc-xrow"><button class="osc-xb sm" data-x="battle">CENAS DE BATALHA</button><button class="osc-xb sm" data-x="pools">CRIATURAS</button><button class="osc-xb sm ${this.asPlayer ? 'on' : ''}" data-x="asplayer">VER COMO JOGADOR</button></div>
        </div>`
      : '';

    // 18/12 (reconstrução): dia e período na faixa de modo (zona 1), botões do mestre na barra (zona 3),
    // região + teste de Viagem + diário num painel só (zona 2, só o mestre), voto no aviso (zona 5),
    // card de evento na janela central (zona 4, com fila). Jogador vê o mapa, o voto e a janela.
    void pips;
    void sun;
    void clk;
    const ctx = gm && !this.asPlayer
      ? `<div class="osc-z2">
          <div class="osc-xpn">
            <div class="osc-xk">HEXÁGONO ATUAL</div>
            <div class="osc-xterr">${terr ? `${esc(terr.label).toUpperCase()} · ${THREAT[base] ?? ''}` : 'SEM GRUPO NO MAPA'}</div>
            <div class="osc-xk">TESTE DE VIAGEM · ${nextTest}</div>
            <div class="osc-xdie">${fin !== base ? `<s>d${base}</s> → ` : ''}<b>d${fin}</b></div>
            <div class="osc-xmods">${modsHtml || '<div class="dim">nenhum poder de viagem no grupo</div>'}</div>
          </div>
          ${editor || `<details class="osc-xpn osc-xlogbox"${this._logOpen ? ' open' : ''}>
            <summary class="osc-xk">DIÁRIO</summary>
            <div class="osc-xlog">${log}</div>
          </details>`}
        </div>`
      : '';
    this.root.innerHTML = `${ctx}
      ${this.editor ? '' : voteLine.replace('class="osc-xvote', 'class="osc-z5 osc-xvote')}
      ${ev.replace('class="osc-xev', 'class="osc-z4 osc-xev')}`;
    const box = this.root.querySelector('.osc-xlogbox');
    box?.addEventListener('toggle', () => (this._logOpen = box.open));
    Shell.center('explore', this.root.querySelector('.osc-z4'), !!ev);
  },

  /** 18/12: a exploração e a masmorra na casca (faixa de modo e barra do mestre). */
  _registerShell() {
    const on = () => setting('exploreOn') !== false && this.isMap() && !(game.combat?.started && game.combat?.scene?.id === canvas?.scene?.id);
    Shell.register('explore', {
      priority: 10,
      active: () => on() && !this.state().dg,
      strip: () => {
        const clk = this.clock();
        const scene = canvas.scene.navName || canvas.scene.name || '';
        return { scene, label: `EXPLORAÇÃO · ${scene.toUpperCase()}`, right: `${clk.per <= 1 ? '☀' : '☾'} DIA ${clk.day} · ${clk.label}` };
      },
      gm: () => {
        const st = this.state();
        return {
          title: 'EXPLORAÇÃO',
          items: [
            { x: 'roll', label: 'ROLAR VIAGEM', main: true, group: 'viagem' },
            { x: 'period', label: 'AVANÇAR PERÍODO', group: 'viagem' },
            { x: 'rest', label: 'ACAMPAR', group: 'viagem' },
            { x: 'editor', label: '✎ EDITOR', on: this.editor, toggle: true, group: 'mapa' },
            { x: 'lock', label: st.locked ? 'DESTRAVAR MAPA' : 'TRAVAR MAPA', on: st.locked, toggle: true, group: 'mapa' },
            { x: 'asplayer', label: this.asPlayer ? 'VER COMO MESTRE' : 'VER COMO JOGADOR', on: this.asPlayer, toggle: true, group: 'mapa' },
          ],
        };
      },
      onClick: (ev) => this._onClick(ev),
    });
    Shell.register('dungeon', {
      priority: 20,
      active: () => on() && !!this.state().dg,
      strip: () => {
        const dg = this.state().dg;
        const n = dg?.rooms?.length ?? 0;
        return { label: `MASMORRA · ${(dg?.name ?? '').toUpperCase()}${n ? ` · SALA ${Math.min(n, (dg.cur ?? 0) + 1)} DE ${n}` : ''}`, right: 'O DIA NÃO PASSA' };
      },
      gm: () => ({ title: 'MASMORRA', items: [{ x: 'lock', label: this.state().locked ? 'DESTRAVAR MAPA' : 'TRAVAR MAPA', on: this.state().locked }] }),
      onClick: (ev) => this._onClick(ev),
    });
  },
};
