/**
 * 0.21.0 · Tokens dos inimigos "vivos" durante o combate:
 *  - respiração leve (estica e encolhe um pouco, com os pés no chão);
 *  - flutuação para quem voa ou é pequeno o bastante para pairar não é adivinhada: todos respiram igual;
 *  - tremida curta quando levam dano; avanço curto quando é a vez deles.
 * Só mexe no desenho do token (mesh), nunca na posição real do documento. Desliga com "Reduzir efeitos".
 */
import { MODULE_ID, setting } from './util.mjs';
import * as FU from './fu.mjs';
import { reduceFx } from './settings.mjs';

const state = new WeakMap(); // mesh → { bsx, bsy, by, bx, lsx, lsy, ly, lx, phase }
const shakes = new Map(); // token id → início da tremida
const lunges = new Map(); // token id → início do avanço
let ticking = false;
let tokens = [];

function enabled() {
  return setting('foeIdle') !== false && !reduceFx();
}

/** Tokens hostis do combate ativo na cena atual. */
function collect() {
  const combat = FU.activeCombat();
  if (!combat || !canvas?.ready || combat.scene?.id && combat.scene.id !== canvas.scene?.id) return [];
  return FU.foesOf(combat)
    .map((c) => c.token?.object ?? canvas.tokens?.get?.(c.tokenId))
    .filter((t) => t?.mesh && !t.document?.hidden);
}

function restore(t) {
  const m = t?.mesh;
  const s = m && state.get(m);
  if (!s) return;
  if (m.scale.x === s.lsx) m.scale.x = s.bsx;
  if (m.scale.y === s.lsy) m.scale.y = s.bsy;
  if (m.position.y === s.ly) m.position.y = s.by;
  if (m.position.x === s.lx) m.position.x = s.bx;
  state.delete(m);
}

function tick() {
  const now = performance.now();
  for (const t of tokens) {
    const m = t.mesh;
    if (!m || m.destroyed) continue;
    let s = state.get(m);
    if (!s) {
      s = { phase: Math.random() * Math.PI * 2 };
      state.set(m, s);
    }
    // o Foundry redesenhou o token? o valor atual vira a nova base
    if (s.lsx === undefined || m.scale.x !== s.lsx) s.bsx = m.scale.x;
    if (s.lsy === undefined || m.scale.y !== s.lsy) s.bsy = m.scale.y;
    if (s.ly === undefined || m.position.y !== s.ly) s.by = m.position.y;
    if (s.lx === undefined || m.position.x !== s.lx) s.bx = m.position.x;

    const w = Math.sin(now / 900 + s.phase); // ~5,6 s por respiração
    let sy = s.bsy * (1 + 0.022 * w);
    let sx = s.bsx * (1 - 0.01 * w);
    const texH = m.texture?.height ?? 0;
    let y = s.by - (texH * (sy - s.bsy)) / 2; // pés no chão (âncora no centro)
    let x = s.bx;

    const id = t.document?.id;
    const sh = shakes.get(id);
    if (sh) {
      const k = (now - sh) / 420;
      if (k >= 1) shakes.delete(id);
      else x += Math.sin(k * Math.PI * 9) * 7 * (1 - k);
    }
    const lu = lunges.get(id);
    if (lu) {
      const k = (now - lu) / 650;
      if (k >= 1) lunges.delete(id);
      else {
        const p = Math.sin(k * Math.PI);
        sy *= 1 + 0.06 * p;
        sx *= 1 + 0.06 * p;
        y -= 10 * p;
      }
    }
    m.scale.set(sx, sy);
    m.position.set(x, y);
    s.lsx = m.scale.x;
    s.lsy = m.scale.y;
    s.ly = m.position.y;
    s.lx = m.position.x;
  }
}

function start() {
  if (ticking || !canvas?.app?.ticker) return;
  canvas.app.ticker.add(tick);
  ticking = true;
}

function stop() {
  if (!ticking) return;
  canvas?.app?.ticker?.remove(tick);
  ticking = false;
  for (const t of tokens) restore(t);
  tokens = [];
}

/** Recalcula quem anima (início/fim de combate, troca de cena, tokens criados ou apagados). */
export function updateFoeIdle() {
  try {
    const next = enabled() ? collect() : [];
    for (const t of tokens) if (!next.includes(t)) restore(t);
    tokens = next;
    if (tokens.length) start();
    else stop();
  } catch (err) {
    console.warn(`${MODULE_ID} | animação dos tokens`, err);
  }
}

export function initFoeIdle() {
  const later = () => setTimeout(updateFoeIdle, 50);
  for (const h of ['canvasReady', 'createCombat', 'deleteCombat', 'createCombatant', 'deleteCombatant', 'createToken', 'deleteToken', 'updateToken']) Hooks.on(h, later);
  Hooks.on('canvasTearDown', stop);
  Hooks.on('updateCombat', (combat, changes) => {
    later();
    if (!('turn' in changes) && !foundry.utils.hasProperty(changes, 'system')) return;
    const active = FU.activeCombatant(combat);
    if (active && !FU.isHero(active) && active.tokenId) lunges.set(active.tokenId, performance.now());
  });
  // dano num inimigo: tremida curta
  const hp = new Map(); // último PV visto (vale também para quem só recebe a atualização)
  Hooks.on('preUpdateActor', (actor) => hp.set(actor.uuid, actor.system?.resources?.hp?.value));
  Hooks.on('updateActor', (actor, changes) => {
    if (!foundry.utils.hasProperty(changes, 'system.resources.hp.value')) return;
    const before = hp.get(actor.uuid);
    const now = actor.system?.resources?.hp?.value;
    hp.set(actor.uuid, now);
    if (before === undefined || !(now < before)) return;
    for (const t of tokens) {
      if (t.actor === actor || t.document?.actorId === actor.id && t.document?.actorLink) shakes.set(t.document.id, performance.now());
    }
  });
  updateFoeIdle();
}
