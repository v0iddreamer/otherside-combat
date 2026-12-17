/**
 * Remendos em código alheio (Foundry, Fabula Ultima, Sequencer) passam todos por aqui.
 * Regras: confere se o alvo existe; nunca aplica duas vezes; registra o resultado para o
 * diagnóstico; quando o alvo some (atualização do Foundry ou do sistema), avisa no console
 * em vez de quebrar em silêncio.
 */
import { MODULE_ID } from '../util.mjs';

const MARK = Symbol.for(`${MODULE_ID}.patched`);
/** id -> { ok, detail } */
export const patched = new Map();

function record(id, ok, detail = '') {
  patched.set(id, { ok, detail });
  if (!ok) console.warn(`${MODULE_ID} | remendo "${id}" não aplicado: ${detail}`);
  return ok;
}

const mark = (fn) => {
  fn[MARK] = true;
  fn._osc = true; // marcador antigo, ainda lido em alguns lugares
  fn.__osc = true;
  return fn;
};

/**
 * Troca owner[name] por make(original). `make` recebe a função original e devolve a nova.
 * Devolve true se o remendo está valendo.
 */
export function wrap(id, owner, name, make) {
  const orig = owner?.[name];
  if (typeof orig !== 'function') return record(id, false, `${name} não existe`);
  if (orig[MARK]) return record(id, true);
  owner[name] = mark(make(orig));
  return record(id, true);
}

/** Igual a wrap, para um getter (procura na cadeia de protótipos). */
export function wrapGetter(id, proto, key, make) {
  let owner = proto;
  let desc = null;
  while (owner && !(desc = Object.getOwnPropertyDescriptor(owner, key))) owner = Object.getPrototypeOf(owner);
  if (!desc?.get) return record(id, false, `getter ${key} não existe`);
  if (desc.get[MARK]) return record(id, true);
  Object.defineProperty(owner, key, { ...desc, get: mark(make(desc.get)) });
  return record(id, true);
}

/** Registra um remendo que não deu para tentar (ex.: classe alheia não encontrada). */
export const missing = (id, detail) => record(id, false, detail);
