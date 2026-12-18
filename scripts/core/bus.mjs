/**
 * Mensagens entre computadores. Um único ouvinte no canal do módulo (module.json "socket": true),
 * com a lista de tipos num lugar só. Formato de toda mensagem: { t: '<tipo>', ...dados }.
 *
 * Tipos em uso (adicione aqui quando criar um novo):
 *   focus        espectador ao vivo (sync.mjs)
 *   gcheck       teste pedido pelo mestre / gcheck-done: alguém rolou (group-check.mjs)
 *   scan         ficha do inimigo depois de Estudar (scan.mjs)
 *   dmgtype      elemento do último dano (stage.mjs)
 *   view / view? câmera da Transmissão seguindo o mestre (broadcast.mjs)
 *   xvote xcount xclear xevent xclose xpan   Modo Exploração (explore.mjs)
 *   ilreq        pedido de jogador no Interlúdio (features/interlude)
 *
 * O Foundry não entrega a mensagem para quem a enviou: quem emite aplica em si mesmo antes.
 */
import { MODULE_ID } from '../util.mjs';
import { fail } from './log.mjs';

const CH = `module.${MODULE_ID}`;
const handlers = new Map(); // tipo -> [fn]
let listening = false;

function listen() {
  if (listening) return;
  listening = true;
  game.socket.on(CH, (msg) => {
    const list = handlers.get(msg?.t);
    if (!list) return;
    for (const fn of list) {
      try {
        fn(msg);
      } catch (err) {
        fail(`mensagem ${msg.t}`, err);
      }
    }
  });
}

export const Bus = {
  /** Ouvir um ou mais tipos. */
  on(types, fn) {
    listen();
    for (const t of [types].flat()) handlers.set(t, [...(handlers.get(t) ?? []), fn]);
  },

  /** Enviar para os outros computadores. */
  emit(t, data = {}) {
    try {
      game.socket.emit(CH, { ...data, t });
    } catch (err) {
      fail(`enviar ${t}`, err);
    }
  },
};

/**
 * Este computador é o "mestre responsável"? Com dois mestres conectados, só um grava e só um
 * transmite: o game.users.activeGM do Foundry (o mesmo para todos os clientes).
 */
export const isActiveGM = () => {
  const gm = game.users?.activeGM;
  if (gm !== undefined) return !!gm && gm.id === game.user?.id;
  // Foundry antigo sem activeGM: o primeiro mestre ativo
  const first = game.users?.find((u) => u.isGM && u.active);
  return !!first && first.id === game.user?.id;
};
