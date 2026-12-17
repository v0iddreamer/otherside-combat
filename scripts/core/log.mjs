/**
 * Log do Otherside. Regra: nenhum catch vazio. Todo erro passa por aqui com o nome da parte.
 * - quiet(parte, err): erro esperado/tolerado (ex.: canvas ainda não pronto). Só aparece com o
 *   "Modo depuração" ligado, então não polui o console da mesa, mas nunca some de vez.
 * - fail(parte, err): erro de verdade. Sempre aparece no console (aviso amarelo) com a parte.
 * Os dois guardam os últimos 50 em `recent`, que o diagnóstico mostra.
 */
import { MODULE_ID } from '../util.mjs';

const MAX = 50;
export const recent = [];

const debugOn = () => {
  try {
    return game.settings.get(MODULE_ID, 'debug') === true;
  } catch (_err) {
    return false; // antes do registro das configurações: ainda não há como saber
  }
};

function keep(level, part, err) {
  recent.push({ at: new Date().toLocaleTimeString(), level, part, msg: String(err?.message ?? err ?? '') });
  if (recent.length > MAX) recent.shift();
}

/** Erro tolerado: guardado, e mostrado só com o Modo depuração. */
export function quiet(part, err) {
  keep('quiet', part, err);
  if (debugOn()) console.debug(`${MODULE_ID} | [${part}]`, err);
}

/** Erro de verdade: sempre no console. */
export function fail(part, err) {
  keep('fail', part, err);
  console.warn(`${MODULE_ID} | [${part}]`, err);
}

/** Roda fn e devolve o resultado; em erro, quiet(parte) e devolve `fallback`. */
export function safe(part, fn, fallback = undefined) {
  try {
    return fn();
  } catch (err) {
    quiet(part, err);
    return fallback;
  }
}
