import { MODULE_ID } from './util.mjs';

const names = { arena: 'OtherSide · Campo de batalha', camp: 'OtherSide · Acampamento' };
const managed = (scene, kind) => scene?.getFlag(MODULE_ID, 'stageKind') === kind;

export async function stageScene(kind) {
  if (!game.user.isGM || !names[kind]) throw Error('Cena indisponível.');
  const existing = game.scenes.find(s => managed(s, kind) && ![...game.combats].some(c => c.scene?.id === s.id));
  if (existing) return existing;
  const src = `modules/${MODULE_ID}/styles/${kind}.png`;
  const id = foundry.utils.randomID();
  const scene = await CONFIG.Scene.documentClass.create({
    name: names[kind], width: 2000, height: 1125, padding: 0, navigation: false,
    grid: { type: 0, size: 120 }, tokenVision: false, fog: { exploration: false },
    levels: [{ _id: id, name: 'Palco', background: { src } }], initialLevel: id,
    flags: { [MODULE_ID]: { stageKind: kind } },
  }, { renderSheet: false, keepEmbeddedIds: true });
  if (!scene) throw Error('Falha ao criar a cena de ' + names[kind]);
  return scene;
}

export async function enterScene(scene) {
  if (!scene) throw Error('Cena de destino ausente.');
  if (canvas.scene?.id === scene.id && canvas.ready && scene.active) return;
  let timer, hook;
  const ready = new Promise(resolve => {
    hook = Hooks.on('canvasReady', view => {
      if ((view?.scene ?? canvas.scene)?.id === scene.id) resolve();
    });
  });
  try {
    await scene.activate({ pullUsers: true });
    if (canvas.ready && canvas.scene?.id === scene.id) return;
    await Promise.race([ready, new Promise((_, reject) => {
      timer = setTimeout(() => reject(Error('A cena demorou para carregar: ' + scene.name)), 30000);
    })]);
  } finally {
    clearTimeout(timer);
    Hooks.off('canvasReady', hook);
  }
}

// Só as cópias criadas pelo gerador recebem PV. Nunca atualize a ficha de origem.
export async function fillEncounterHP(tokens) {
  for (const token of tokens) {
    const actor = token.actor;
    if (token.actorLink || !actor?.isToken) throw Error('O inimigo precisa de uma ficha independente.');
    const hp = actor.system.resources.hp;
    if (Number.isFinite(hp.max) && hp.max > 0 && hp.value !== hp.max) {
      await actor.update({ 'system.resources.hp.value': hp.max });
    }
  }
}

export async function clearArena(scene) {
  if (!managed(scene, 'arena')) return;
  const ids = scene.tokens.filter(t => t.getFlag(MODULE_ID, 'spawned')).map(t => t.id);
  if (ids.length) await scene.deleteEmbeddedDocuments('Token', ids);
}

export function formation(rect, index, count, size) {
  const columns = Math.ceil(count / 3);
  const row = Math.floor(index / columns);
  const inRow = Math.min(columns, count - row * columns);
  const spacing = Math.min(size * 1.8, rect.width * .56 / columns);
  return {
    x: Math.round(rect.x + rect.width * .52 + (index % columns - (inRow - 1) / 2) * spacing - size / 2),
    y: Math.round(rect.y + rect.height * (.5 + .16 * (row - (Math.ceil(count / columns) - 1) / 2)) - size / 2),
  };
}

export function frameStage() {
  if (!managed(canvas.scene, 'arena') && !managed(canvas.scene, 'camp')) return;
  const { x, y, width, height } = canvas.dimensions.sceneRect;
  canvas.pan({ x: x + width / 2, y: y + height / 2, scale: Math.max(window.innerWidth / width, window.innerHeight / height) });
}
