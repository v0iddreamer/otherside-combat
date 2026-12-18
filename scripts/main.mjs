import { frameStage } from './scenes.mjs';
import { MODULE_ID, setting } from './util.mjs';
import { registerSettings } from './settings.mjs';
import { patchFaction, patchTargets } from './fu.mjs';
import { Stage } from './stage.mjs';
import { CutIn, pickArt, clearArt } from './cutin.mjs';
import { BattleBg, pickBattleBg } from './battle-bg.mjs';
import { FLAG_ART } from './fu.mjs';
import { initAzureBridge, setAnchorProvider, azureCheck } from './azure-bridge.mjs';
import { initScan, testScan } from './scan.mjs';
import { bindUiSounds, sfx } from './sfx.mjs';
import { registerBroadcastSettings, initBroadcast } from './broadcast.mjs';
import { shareGmPersonal } from './personal.mjs';
import { initFoeIdle, updateFoeIdle } from './foe-idle.mjs';
import { Explore } from './explore.mjs';
import { Interlude } from './features/interlude/interlude.mjs';
import { diagnose, quickCheck } from './core/diagnostics.mjs';
import { wrap, missing } from './core/patches.mjs';
import { quiet } from './core/log.mjs';

Hooks.once('init', () => {
  Explore.registerSettings();
  Interlude.registerSettings();
  registerSettings(() => {
    Stage.refresh();
    updateFoeIdle();
    if (game.ready && game.user?.isGM) shareGmPersonal();
  });
  // clique direito no ator (barra lateral): escolher a arte do busto e do cut-in
  for (const hook of ['getActorContextOptions', 'getActorDirectoryEntryContext']) {
    Hooks.on(hook, (_app, options) => {
      if (!Array.isArray(options)) return;
      const actorOf = (li) => {
        const el = li?.[0] ?? li;
        const id = el?.dataset?.entryId ?? el?.dataset?.documentId;
        return id ? game.actors.get(id) : null;
      };
      options.push(
        {
          label: 'Arte do busto e cut-in (Otherside)',
          icon: '<i class="fa-solid fa-user-astronaut"></i>',
          visible: (li) => !!actorOf(li)?.isOwner,
          callback: (li) => pickArt(actorOf(li)),
        },
        {
          label: 'Remover arte do cut-in',
          icon: '<i class="fa-solid fa-user-xmark"></i>',
          visible: (li) => !!actorOf(li)?.isOwner && !!actorOf(li)?.getFlag(MODULE_ID, FLAG_ART),
          callback: (li) => clearArt(actorOf(li)),
        },
      );
    });
  }
});

Hooks.once('setup', () => {
  patchFaction();
});

Hooks.once('setup', () => registerBroadcastSettings(() => Stage.refresh()));

Hooks.once('ready', () => {
  if (game.system.id !== 'projectfu') {
    ui.notifications.warn('Otherside — Combate JRPG funciona só com o sistema Fabula Ultima (projectfu).');
    return;
  }
  patchTargets();
  quietTokenlessErrors();
  hideTurnMarker();
  hideFoundryTarget();
  hideFoundryNumbers();
  Hooks.on('canvasReady', frameStage);
  Hooks.on("canvasReady", hideFoundryNumbers);
  Stage.init();
  CutIn.init();
  setAnchorProvider((actor) => Stage.screenAnchor(actor));
  initAzureBridge();
  BattleBg.init();
  initScan();
  initBroadcast();
  shareGmPersonal();
  initFoeIdle();
  Explore.init(Stage.root);
  Interlude.init(Stage.root);
  bindUiSounds(Stage.root);
  quickCheck();
  game.modules.get(MODULE_ID).api = {
    refresh: () => Stage.refresh(),
    /** Diagnóstico das animações do Azure Fabula */
    azureCheck,
    pickArt,
    pickBattleBg: () => pickBattleBg(canvas?.scene),
    /** Testar a animação de ataque: api.testFx(atorOrigem, atorAlvo) */
    testFx: (a, b) => Stage.testFx(a, b),
    /** Testar um cut-in: api.testCutIn('hero' | 'foe' | 'short' | 'crit' | 'fumble' | 'encounter' | 'win' | 'lose' | 'end') */
    testCutIn(kind = 'hero') {
      const c = game.combat?.combatant ?? game.combat?.combatants?.contents?.[0];
      if (kind === 'encounter' && game.combat) return CutIn.encounter(game.combat);
      if (kind === 'crit' || kind === 'fumble') return CutIn.debug(kind);
      if (kind === 'win' || kind === 'lose' || kind === 'end') return CutIn.debugResult(kind);
      if (kind === 'skill') return CutIn.debugSkill();
      if (c) CutIn.play(kind, c);
    },
    /** Testar a ficha do inimigo: api.scan(ator, resultado) */
    scan: (actor, result) => testScan(actor, result),
    /** Testar um som: api.sfx('confirm' | 'victory' | ...) */
    sfx,
    /** Exploração: api.explore.enable(cena), api.explore.step('i,j') */
    explore: Explore,
    /** Confere o que o módulo usa do Foundry, do FU e do Azure: api.diagnose() */
    diagnose,
  };
  console.log(`${MODULE_ID} | pronto (tema: ${setting('theme')})`);
});

/**
 * Heróis sem token: módulos de animação (ex.: fu-azure-compendia) procuram o token de quem age
 * e soltam erros no console. O erro não quebra nada; aqui ele só deixa de poluir o console.
 * A animação de ataque desses heróis é feita pelo próprio Otherside (do retrato até o alvo).
 */
function quietTokenlessErrors() {
  window.addEventListener('unhandledrejection', (ev) => {
    const stack = String(ev.reason?.stack ?? '');
    if (!/fu-azure-compendia|azure-campaign/.test(stack)) return;
    if (!/reading '(name|center|x|y|document|object|id|uuid)'/.test(String(ev.reason?.message ?? ''))) return;
    // só o caso conhecido (início/fim de turno de herói sem token) é calado; o resto aparece
    if (!/animateCombatEvent|clearTokenFilters|playResourcePreset|playStatusPreset|animateDefeat/.test(stack)) return;
    ev.preventDefault();
  });
}

/** Esconde o marcador de turno circular do Foundry; o Otherside desenha um brilho glitch no lugar. */
function hideTurnMarker() {
  const off = (token) => {
    try {
      if (setting('enabled') === false || setting('glowTurn') === false) return;
      const m = token?.turnMarker;
      if (m && m.visible) m.visible = false;
    } catch (err) {
      quiet('main', err);
    }
  };
  Hooks.on('refreshToken', off);
  Hooks.on('drawToken', off);
  const all = () => canvas?.tokens?.placeables?.forEach(off);
  Hooks.on('updateCombat', () => setTimeout(all, 50));
  Hooks.on('canvasReady', all);
  all();
}

/** Marcador de alvo do Foundry (setas e pontos): some; o Otherside desenha o dele. */
function hideFoundryTarget() {
  const T = CONFIG.Token?.objectClass ?? foundry.canvas?.placeables?.Token;
  const proto = T?.prototype;
  if (!proto) return missing('foundry.Token.target', 'classe Token não encontrada');
  const hide = (name) =>
    wrap(`foundry.Token.${name}`, proto, name, (orig) => function (...args) {
      const out = orig.apply(this, args);
      try {
        if (setting('enabled') !== false && setting('hideFoundryTarget') !== false && inCombat()) {
          for (const g of [this.targetArrows, this.targetPips]) {
            if (g && typeof g.clear === 'function') g.clear();
            else if (g) g.visible = false;
          }
        }
      } catch (err) {
        quiet('esconder alvo do Foundry', err);
      }
      return out;
    });
  hide('_refreshTarget');
  if (typeof proto._drawTarget === 'function') hide('_drawTarget'); // só existe em algumas versões
  // borda laranja de token selecionado e setas de alvo: escondidas depois de cada refresh do token
  const off = (token) => {
    try {
      if (setting('enabled') === false || setting('hideFoundryTarget') === false || !inCombat()) return;
      for (const k of ['border', 'targetArrows', 'targetPips']) {
        const g = token?.[k];
        if (g && 'visible' in g) g.visible = false;
      }
    } catch (err) {
      quiet('main', err);
    }
  };
  Hooks.on('refreshToken', off);
  Hooks.on('controlToken', (t) => setTimeout(() => off(t), 0));
  Hooks.on('targetToken', (_u, t) => setTimeout(() => off(t), 0));
  // 0.19.1: fora do combate o Foundry volta ao normal (borda de seleção e setas de alvo para preparar o mapa)
  const redraw = () =>
    setTimeout(() => {
      for (const t of canvas?.tokens?.placeables ?? []) {
        try {
          t.renderFlags?.set?.({ refreshState: true, refreshTarget: true });
        } catch (err) {
          quiet('main', err);
        }
      }
    }, 60);
  Hooks.on('deleteCombat', redraw);
  Hooks.on('updateCombat', (_c, ch) => {
    if ('round' in (ch ?? {})) redraw();
  });
}

/** Combate começado na cena que está aberta. */
function inCombat() {
  const c = game.combat;
  return !!c?.started && (!c.scene || c.scene.id === canvas?.scene?.id);
}

/** Texto que sobe do token quando o FU aplica dano/cura: some em combate (o Otherside já mostra). */
function hideFoundryNumbers() {
  const iface = canvas?.interface;
  const proto = iface ? Object.getPrototypeOf(iface) : null;
  if (!proto) return; // sem canvas ainda: tenta de novo no canvasReady
  wrap('foundry.createScrollingText', proto, 'createScrollingText', (orig) => function (origin, content, ...rest) {
    try {
      if (setting('enabled') !== false && setting('hideFoundryNumbers') !== false && game.combat?.started && /\d/.test(String(content ?? ''))) return null;
    } catch (err) {
      quiet('esconder números do Foundry', err);
    }
    return orig.call(this, origin, content, ...rest);
  });
}
