/**
 * Ponte com o Azure Fabula Compendia (fu-azure-compendia).
 *
 * O Azure anima de token para token (Sequencer + JB2A). Heróis sem token na cena chegam nos eventos
 * do sistema com `token` vazio, e a animação para no meio. Aqui, antes do Azure ler o evento, um
 * "token de mentira" é colocado no lugar: um ponto do mapa que fica embaixo do retrato grande
 * (herói da vez) ou do card do herói, na tela de quem rolou. O Sequencer aceita pontos {x, y}, então
 * os efeitos do Azure (feixes, magias, impacto) saem do retrato e chegam no card.
 *
 * O que só um token de verdade faz (tremer, esquivar, "dash" do sprite) é pulado para o herói sem token:
 * essas partes da sequência ganham playIf(false).
 */
import { attackRate } from './settings.mjs';
import { MODULE_ID, warn } from './util.mjs';
import { recentTargets } from './fu.mjs';
import { wrap } from './core/patches.mjs';
import { quiet } from './core/log.mjs';

const AZURE = 'fu-azure-compendia';
const NONE = '__osc_none__';
const HOOKS = ['attack', 'spell', 'skill', 'item', 'study'].map((x) => `projectfu.events.${x}`);

let anchorOf = null; // (actor) => {x, y, size} em coordenadas da TELA (px), fornecido pelo palco

export const azureActive = () => !!game.modules.get(AZURE)?.active && !!game.modules.get('sequencer')?.active;

/** O palco informa onde, na tela, fica cada herói (retrato ou card). */
export function setAnchorProvider(fn) {
  anchorOf = fn;
}

function screenToCanvas(p) {
  const view = canvas.app?.view?.getBoundingClientRect?.() ?? { left: 0, top: 0 };
  const pt = canvas.stage.worldTransform.applyInverse({ x: p.x - view.left, y: p.y - view.top });
  return { x: pt.x, y: pt.y };
}

/** Token de mentira: tem o que o Azure lê e o que o Sequencer aceita como posição. */
function proxyFor(actor) {
  if (!actor || !canvas?.ready) return null;
  const a = anchorOf?.(actor);
  if (!a) return null;
  const c = screenToCanvas(a);
  const size = canvas.grid?.size ?? 100;
  const half = size / 2;
  const bounds = new PIXI.Rectangle(c.x - half, c.y - half, size, size);
  return {
    x: c.x,
    y: c.y,
    w: size,
    h: size,
    width: size,
    height: size,
    center: { x: c.x, y: c.y },
    bounds,
    __osc: true,
    __oscName: actor.name,
    document: {
      x: c.x - half,
      y: c.y - half,
      width: 1,
      height: 1,
      disposition: 1,
      texture: { src: NONE, scaleX: 1, scaleY: 1, anchorX: 0.5, anchorY: 0.5 },
    },
  };
}

const isProxy = (o) => !!o && typeof o === 'object' && o.__osc === true;

/** Partes da sequência que precisam de token de verdade viram "não tocar". */
function patchSequencer() {
  try {
    const seq = new Sequence();
    const anim = Object.getPrototypeOf(seq.animation());
    const fx = Object.getPrototypeOf(seq.effect());
    const a = wrap('sequencer.animation.on', anim, 'on', (on) => function (target, ...rest) {
      if (isProxy(target)) {
        this._playIf = false;
        return on.call(this, { x: target.x, y: target.y }, ...rest);
      }
      return on.call(this, target, ...rest);
    });
    const b = wrap('sequencer.effect.file', fx, 'file', (file) => function (inFile, ...rest) {
      if (inFile === NONE) {
        this._playIf = false;
        return file.call(this, 'icons/svg/mystery-man.svg', ...rest);
      }
      // Limitar a mudança aos efeitos de ação criados pelo Azure, inclusive após await.
      if (game.combat?.started && Date.now() - lastEventAt < 4000 &&
          typeof this.playbackRate === 'function' && new Error().stack?.includes('/' + AZURE + '/')) {
        try { this.playbackRate(attackRate()); } catch (err) { quiet('azure-speed', err); }
      }
      return file.call(this, inFile, ...rest);
    });
    return a && b;
  } catch (err) {
    warn('ponte Azure: não consegui ajustar o Sequencer', err);
    return false;
  }
}

const where = (tok, actor) => (tok ? (tok.__osc ? `retrato/card (${Math.round(tok.x)}, ${Math.round(tok.y)})` : `token "${tok.name ?? tok.document?.name ?? '?'}"`) : `SEM POSIÇÃO (${actor?.name ?? '?'})`);
let lastEventAt = 0;

/** Antes do Azure: troca token vazio (herói sem token) pelo token de mentira. */
function fill(name, event) {
  try {
    if (!event) return;
    if (!event.token && event.actor && event.actor.type === 'character') {
      const p = proxyFor(event.actor);
      if (p) event.token = p;
    }
    // cura/apoio sem teste: o FU manda o evento sem alvo quando os aliados não têm token (0.17.0)
    if (!event.targets?.length) {
      const picked = recentTargets(event.actor);
      if (picked.length) {
        const list = picked.map((a) => ({ actor: a, token: a.getActiveTokens?.()[0] ?? null }));
        try {
          event.targets = list;
        } catch (_e) {
          event.targets?.push?.(...list);
        }
      }
    }
    for (const t of event.targets ?? []) {
      if (t && !t.token && t.actor && t.actor.type === 'character') {
        const p = proxyFor(t.actor);
        if (p) t.token = p;
      }
    }
    lastEventAt = Date.now();
    const alvos = (event.targets ?? []).map((t) => where(t?.token, t?.actor)).join(' | ') || 'nenhum';
    console.log(`${MODULE_ID} | Azure ← ${name.split('.').pop()} de ${event.actor?.name ?? '?'} · item ${event.item?.name ?? '-'} · traços [${[...(event.traits ?? [])].join(', ')}] · origem ${where(event.token, event.actor)} · alvos ${alvos}`);
  } catch (err) {
    warn('ponte Azure', err);
  }
}

/** Diagnóstico: api.azureCheck() no console. */
export function azureCheck() {
  const mod = (id) => {
    const m = game.modules.get(id);
    return m ? (m.active ? `ativo ${m.version ?? ''}` : 'instalado, DESLIGADO') : 'não instalado';
  };
  const azSettings = {};
  for (const [k, v] of game.settings.settings) {
    if (k.startsWith(`${AZURE}.`)) {
      try {
        azSettings[k.slice(AZURE.length + 1)] = game.settings.get(AZURE, k.slice(AZURE.length + 1));
      } catch (_e) {
        azSettings[k] = '?';
      }
      void v;
    }
  }
  const order = {};
  for (const name of HOOKS) {
    const list = Hooks.events?.[name] ?? [];
    order[name.split('.').pop()] = `${list.length} ouvinte(s)`;
  }
  const report = {
    'fu-azure-compendia': mod(AZURE),
    sequencer: mod('sequencer'),
    'JB2A_DnD5e': mod('JB2A_DnD5e'),
    jb2a_patreon: mod('jb2a_patreon'),
    socketlib: mod('socketlib'),
    'azure-campaign-compendia': mod('azure-campaign-compendia'),
    'ponte ligada': bridgeOn,
    'hook interceptado': !!(foundry.helpers?.Hooks ?? Hooks).callAll.__osc,
    'Sequencer pronto': typeof Sequence !== 'undefined',
    'jb2a no banco do Sequencer': (() => {
      try {
        return !!Sequencer.Database.entryExists('jb2a.sword.melee');
      } catch (_e) {
        return '?';
      }
    })(),
  };
  console.log(`${MODULE_ID} | diagnóstico do Azure`);
  console.table(report);
  console.table(azSettings);
  console.table(order);
  return { report, azSettings, order };
}

let bridgeOn = false;

function watchErrors() {
  // erros das animações do Azure aparecem como aviso curto, com a origem, para dar para diagnosticar
  window.addEventListener('unhandledrejection', (ev) => {
    const stack = String(ev.reason?.stack ?? '');
    if (!/fu-azure-compendia|sequencer/i.test(stack)) return;
    // início/fim de turno e fim de combate de herói sem token: caso conhecido, calado em main.mjs
    if (/animateCombatEvent|clearTokenFilters|playResourcePreset|playStatusPreset|animateDefeat/.test(stack)) return;
    console.warn(`${MODULE_ID} | erro na animação do Azure/Sequencer: ${ev.reason?.message ?? ev.reason}`, ev.reason);
  });
  try {
    Hooks.on('createSequencerSequence', (seq) => {
      if (Date.now() - lastEventAt > 4000) return;
      console.log(`${MODULE_ID} | Sequencer tocando sequência com ${seq?.sections?.length ?? '?'} partes`);
    });
  } catch (err) {
    quiet('azure-bridge', err);
  }
}

export function initAzureBridge() {
  if (!azureActive()) {
    console.log(`${MODULE_ID} | ponte com o Azure desligada: fu-azure-compendia ou sequencer não estão ativos`);
    return false;
  }
  watchErrors();
  patchSequencer(); // se falhar, ainda dá para animar o que não precisa de token real
  // Antes de qualquer ouvinte (o Azure se inscreve no init dele): o evento é ajustado na própria chamada do hook.
  // Exceção documentada (docs/ARQUITETURA.md): único remendo no próprio Foundry. O Azure se inscreve
  // nos hooks do FU antes de nós, então o evento precisa ser ajustado na chamada, não num ouvinte.
  // Só mexe nos HOOKS do FU listados acima; os outros passam direto.
  const H = foundry.helpers?.Hooks ?? Hooks;
  wrap('foundry.Hooks.callAll (ponte Azure)', H, 'callAll', (orig) => function (hook, ...args) {
    if (HOOKS.includes(hook)) fill(hook, args[0]);
    return orig.call(this, hook, ...args);
  });
  bridgeOn = true;
  console.log(`${MODULE_ID} | ponte com o Azure Fabula ativa (heróis sem token animam a partir do retrato/card)`);
  return true;
}
