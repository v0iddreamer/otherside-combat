/**
 * Usuário da transmissão (0.20.0). O mestre escolhe qual login é o do OBS; quando ele entra:
 * modo transmissão liga sozinho, janelas que abrirem nessa tela fecham, o cursor e os cursores
 * dos outros somem, o volume vem da opção do mestre e (se ligada) a câmera segue a ação.
 */
import { MODULE_ID, setting, isStreamUser } from './util.mjs';
import * as FU from './fu.mjs';

/** Opções que dependem da lista de usuários: registradas no setup (os usuários já existem). */
export function registerBroadcastSettings(onChange) {
  const users = { '': '— ninguém —' };
  for (const u of game.users ?? []) if (!u.isGM) users[u.id] = u.name;
  game.settings.register(MODULE_ID, 'streamUser', {
    name: 'Usuário da transmissão (OBS)',
    hint: 'O login que vai no OBS. Quando ele entra, a tela dele já abre no modo transmissão, sem janelas, sem cursor e com a câmera seguindo a ação (se ligada). Crie um usuário Jogador sem personagem para isso.',
    scope: 'world', config: true, type: String, default: '', choices: users, onChange: (v) => {
      onChange?.(v);
      markPlayers();
      // a tela que virou (ou deixou de ser) a transmissão recarrega para ligar/desligar tudo
      if (v === game.user.id || document.body.classList.contains('osc-stream-user')) setTimeout(() => window.location.reload(), 400);
    },
  });
  game.settings.register(MODULE_ID, 'streamCamera', {
    name: 'Câmera automática na transmissão',
    hint: 'Na tela da transmissão, o mapa centraliza na criatura da vez e no alvo de cada ataque. Desligado: o mapa fica onde o mestre deixar.',
    scope: 'world', config: true, type: Boolean, default: true, onChange,
  });
  game.settings.register(MODULE_ID, 'streamVolume', {
    name: 'Volume dos sons na transmissão',
    hint: 'Sons da interface na tela da transmissão. Use 0 se o OBS já captura o som do seu computador (evita som duplicado).',
    scope: 'world', config: true, type: Number, default: 50, range: { min: 0, max: 100, step: 5 }, onChange,
  });
}

export function initBroadcast() {
  // 📡 na lista de jogadores (todos veem quem é a transmissão e se está conectada)
  for (const h of ['renderPlayers', 'renderPlayerList']) Hooks.on(h, () => setTimeout(markPlayers, 0));
  Hooks.on('userConnected', () => setTimeout(markPlayers, 50));
  markPlayers();
  if (!isStreamUser()) return;

  document.body.classList.add('osc-stream-user');
  // janelas abertas nesta tela fecham sozinhas (fichas, diálogos, chat destacado…)
  const shut = (app) => {
    try {
      if (!isStreamUser()) return;
      // só janelas soltas (fichas, diálogos, pop-outs); barra lateral, chat e lista de jogadores ficam
      const windowed = app?.hasFrame === true || (app?.hasFrame === undefined && app?.options?.popOut === true);
      if (!windowed) return;
      setTimeout(() => app?.close?.({ animate: false }), 0);
    } catch (_e) {
      /* nada */
    }
  };
  Hooks.on('renderApplicationV2', shut);
  Hooks.on('renderApplication', shut);
  // cursores dos outros e réguas somem
  const quiet = () => {
    try {
      const c = canvas?.controls;
      if (c?.cursors) c.cursors.visible = false;
      if (c?.rulers) c.rulers.visible = false;
    } catch (_e) {
      /* nada */
    }
  };
  Hooks.on('canvasReady', quiet);
  quiet();
  initCamera();
}

function markPlayers() {
  const id = setting('streamUser');
  for (const li of document.querySelectorAll('#players [data-user-id]')) {
    li.querySelector('.osc-live')?.remove();
    if (!id || li.dataset.userId !== id) continue;
    const u = game.users.get(id);
    const tag = document.createElement('span');
    tag.className = `osc-live${u?.active ? ' is-on' : ''}`;
    tag.textContent = u?.active ? '📡 AO VIVO' : '📡 desconectada';
    tag.title = 'Usuário da transmissão (Otherside)';
    li.appendChild(tag);
  }
}

/* ---------------- câmera ---------------- */

let lastPan = 0;

function pan(points) {
  if (setting('streamCamera') === false || !canvas?.ready || !points.length) return;
  const x = points.reduce((a, p) => a + p.x, 0) / points.length;
  const y = points.reduce((a, p) => a + p.y, 0) / points.length;
  const now = Date.now();
  // não fica pulando: no máximo um movimento a cada 1,2 s
  const wait = Math.max(0, 1200 - (now - lastPan));
  lastPan = now + wait;
  setTimeout(() => canvas.animatePan?.({ x, y, duration: 700 }), wait);
}

const centerOf = (tok) => {
  const t = tok?.object ?? tok;
  if (!t?.center) return null;
  return { x: t.center.x, y: t.center.y };
};

function tokenOf(actor, combatant = null) {
  const t = combatant?.token?.object ?? actor?.getActiveTokens?.()[0] ?? null;
  return t && t.document?.parent?.id === canvas?.scene?.id ? t : null;
}

function initCamera() {
  Hooks.on('updateCombat', (combat, changes) => {
    const id = foundry.utils.getProperty(changes, 'system.activeCombatant') ?? (changes?.turn !== undefined ? combat.combatant?.id : null);
    if (changes?.round === 1) {
      // começo do combate: enquadra os inimigos
      const pts = FU.foesOf(combat).map((c) => centerOf(tokenOf(c.actor, c))).filter(Boolean);
      return pan(pts);
    }
    if (!id) return;
    const c = combat.combatants.get(id);
    if (!c?.actor || FU.isHero(c)) return; // herói sem token: a ação acontece na HUD
    const p = centerOf(tokenOf(c.actor, c));
    if (p) pan([p]);
  });
  Hooks.on('createChatMessage', (msg) => {
    try {
      const check = msg.getFlag?.('projectfu', 'Check');
      const list = check?.additionalData?.targets;
      if (!Array.isArray(list) || !list.length) return;
      const pts = [];
      const src = check.actorUuid ? fromUuidSync(check.actorUuid) : null;
      const sp = centerOf(tokenOf(src?.actor ?? src));
      if (sp) pts.push(sp);
      for (const t of list) {
        const a = t?.uuid ? fromUuidSync(t.uuid) : null;
        const p = centerOf(tokenOf(a?.actor ?? a));
        if (p) pts.push(p);
      }
      if (pts.length) pan(pts);
    } catch (_e) {
      /* nada */
    }
  });
}
