/**
 * Fundo de batalha: uma imagem (ou vídeo) por cena que substitui o fundo do mapa só durante o combate.
 * Nada é gravado na cena além da escolha (flag); ao fim do combate o fundo original volta.
 */
import { MODULE_ID, route, warn } from './util.mjs';
import { quiet } from './core/log.mjs';

const FLAG = 'battleBg';

export class BattleBg {
  static #state = null; // { mesh, texture, w, h, added }
  static #warned = false;

  static init() {
    const again = () => setTimeout(() => this.sync(), 50);
    Hooks.on('canvasReady', again);
    Hooks.on('updateCombat', again);
    Hooks.on('deleteCombat', again);
    Hooks.on('createCombat', again);
    Hooks.on('canvasTearDown', () => (this.#state = null));
    Hooks.on('updateScene', (scene, changes) => {
      if (scene.id === canvas?.scene?.id && foundry.utils.hasProperty(changes, `flags.${MODULE_ID}`)) again();
    });
    for (const hook of ['getSceneContextOptions', 'getSceneDirectoryEntryContext', 'getSceneNavigationContext']) {
      Hooks.on(hook, (_app, options) => this.#menu(options));
    }
    this.sync();
  }

  static #menu(options) {
    if (!Array.isArray(options)) return;
    const sceneOf = (li) => {
      const el = li?.[0] ?? li;
      const id = el?.dataset?.entryId ?? el?.dataset?.documentId ?? el?.dataset?.sceneId;
      return id ? game.scenes.get(id) : null;
    };
    options.push(
      {
        label: 'Fundo de batalha (Otherside)',
        icon: '<i class="fa-solid fa-image"></i>',
        visible: () => game.user.isGM,
        callback: (li) => pickBattleBg(sceneOf(li)),
      },
      {
        label: 'Remover fundo de batalha',
        icon: '<i class="fa-solid fa-image-slash"></i>',
        visible: (li) => game.user.isGM && !!sceneOf(li)?.getFlag(MODULE_ID, FLAG),
        callback: (li) => sceneOf(li)?.unsetFlag(MODULE_ID, FLAG),
      },
    );
  }

  /** Deve estar ligado agora? (combate iniciado nesta cena e a cena tem fundo de batalha) */
  static #wanted() {
    const scene = canvas?.scene;
    const src = scene?.getFlag(MODULE_ID, FLAG);
    const c = game.combat;
    if (!src || !c?.started || (c.scene && c.scene.id !== scene.id)) return null;
    return src;
  }

  static async sync() {
    if (!canvas?.ready) return;
    const src = this.#wanted();
    if (!src) return this.#restore();
    if (this.#state?.src === src) return;
    this.#restore();
    try {
      const load = foundry.canvas?.loadTexture ?? globalThis.loadTexture;
      const tex = await load(route(src));
      if (!tex) throw new Error('textura não carregou');
      const video = tex.baseTexture?.resource?.source ?? tex.source?.resource;
      if (video instanceof HTMLVideoElement) {
        video.loop = true;
        video.muted = true;
        video.play?.().catch(() => {});
      }
      const mesh = this.#findMesh();
      const r = canvas.dimensions?.sceneRect ?? canvas.dimensions;
      if (mesh) {
        this.#state = { src, mesh, texture: mesh.texture, w: mesh.width, h: mesh.height, added: false };
        mesh.texture = tex;
        mesh.width = this.#state.w || r.width;
        mesh.height = this.#state.h || r.height;
      } else {
        // cena sem imagem de fundo: põe a imagem por baixo de tudo
        const sprite = new PIXI.Sprite(tex);
        sprite.x = r.x;
        sprite.y = r.y;
        sprite.width = r.width;
        sprite.height = r.height;
        sprite.zIndex = -1e9;
        const parent = canvas.primary ?? canvas.stage;
        parent.addChildAt(sprite, 0);
        this.#state = { src, mesh: sprite, added: true };
      }
    } catch (err) {
      warn('fundo de batalha', err);
      if (game.user.isGM && !this.#warned) {
        this.#warned = true;
        ui.notifications.warn('Otherside: não consegui trocar o fundo de batalha nesta versão do Foundry. Veja o console (F12) e me mande o erro.');
      }
    }
  }

  /** Procura a imagem de fundo da cena no canvas (muda de lugar entre versões do Foundry). */
  static #findMesh() {
    const direct = [canvas.primary?.background, canvas.environment?.background, canvas.level?.background].find((m) => m?.texture);
    if (direct) return direct;
    const scene = canvas.scene;
    const bgSrc = scene?.background?.src ?? scene?.img ?? scene?.levels?.contents?.[0]?.background?.src;
    if (!bgSrc) return null;
    const srcOf = (t) => t?.baseTexture?.resource?.src ?? t?.source?.resource?.src ?? t?.baseTexture?.cacheId ?? t?.source?.label ?? '';
    const want = decodeURIComponent(bgSrc).split('?')[0];
    const walk = (node, depth) => {
      if (!node || depth > 4) return null;
      if (node.texture && decodeURIComponent(srcOf(node.texture)).split('?')[0].endsWith(want)) return node;
      for (const ch of node.children ?? []) {
        const hit = walk(ch, depth + 1);
        if (hit) return hit;
      }
      return null;
    };
    return walk(canvas.primary, 0);
  }

  static #restore() {
    const s = this.#state;
    this.#state = null;
    if (!s) return;
    try {
      if (s.added) s.mesh.destroy?.();
      else if (s.mesh && !s.mesh.destroyed) {
        s.mesh.texture = s.texture;
        s.mesh.width = s.w;
        s.mesh.height = s.h;
      }
    } catch (err) {
      quiet('battle-bg: canvas já foi desmontado', err);
    }
  }
}

/** Escolher o fundo de batalha de uma cena (imagem ou vídeo). */
export function pickBattleBg(scene) {
  if (!game.user.isGM || !scene) return;
  const FP = foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
  new FP({
    type: 'imagevideo',
    current: scene.getFlag(MODULE_ID, FLAG) ?? '',
    callback: async (path) => {
      await scene.setFlag(MODULE_ID, FLAG, path);
      ui.notifications.info(`Fundo de batalha de "${scene.name}" definido. Ele aparece quando o combate começa.`);
    },
  }).render(true);
}

export const battleBgOf = (scene) => scene?.getFlag(MODULE_ID, FLAG) ?? '';

