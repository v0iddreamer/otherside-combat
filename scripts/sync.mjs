/**
 * Espectador ao vivo: quem está comandando o turno conta para os outros o que está escolhendo
 * (menu aberto, item sob o mouse, alvos marcados). Os outros desenham isso sem poder clicar.
 * Usa o socket do próprio módulo (module.json: "socket": true). Mensagens pequenas, só quando muda.
 */
import { Bus } from './core/bus.mjs';

let onRemote = null;
let lastSent = '';
let timer = 0;
let pending = null;

export const Sync = {
  /** estado recebido do comandante: { cid, cat, label, item, picking, targets[], at } */
  remote: null,

  init(onChange) {
    onRemote = onChange;
    Bus.on('focus', (msg) => {
      Sync.remote = { ...msg, at: Date.now() };
      onRemote?.();
    });
  },

  /** Envia o estado (com intervalo mínimo de 120 ms e só quando muda). */
  send(state) {
    const json = JSON.stringify(state);
    if (json === lastSent) return;
    pending = state;
    if (timer) return;
    timer = setTimeout(() => {
      timer = 0;
      const s = pending;
      pending = null;
      const j = JSON.stringify(s);
      if (j === lastSent) return;
      lastSent = j;
      Bus.emit('focus', s);
    }, 120);
  },

  /** Esquece o estado remoto quando o turno muda. */
  reset(cid) {
    if (Sync.remote && Sync.remote.cid !== cid) Sync.remote = null;
    if (!cid) lastSent = '';
  },
};
