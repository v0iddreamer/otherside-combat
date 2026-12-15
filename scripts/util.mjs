export const MODULE_ID = 'otherside-combat';

export const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const setting = (key) => {
  try {
    return game.settings.get(MODULE_ID, key);
  } catch (_err) {
    return undefined;
  }
};
export const log = (...a) => console.log(`${MODULE_ID} |`, ...a);
export const warn = (...a) => console.warn(`${MODULE_ID} |`, ...a);

/** Caminho de arquivo -> URL (respeita prefixo de rota do servidor). */
export function route(path) {
  if (!path) return '';
  if (/^([a-z][a-z0-9+.-]*:|\/)/i.test(path)) return path;
  return foundry.utils.getRoute(path);
}

/** Destaca uma letra do nome em bloco (efeito do mockup: SENTINEL[A] DO VAZIO): a última letra da primeira palavra. */
export function glitchName(name) {
  // sem letra destacada: o glitch vem do efeito RGB do texto inteiro
  return esc(String(name ?? ''));
}

export function glitchNameHl(name) {
  const chars = [...String(name ?? '')];
  let idx = chars.findIndex((ch) => /\s/.test(ch)) - 1;
  if (idx < 1) idx = chars.length - 1;
  while (idx > 0 && !/[\p{L}\p{N}]/u.test(chars[idx])) idx -= 1;
  if (idx < 0 || !chars.length) return esc(chars.join(''));
  return `${esc(chars.slice(0, idx).join(''))}<span class="osc-hl">${esc(chars[idx])}</span>${esc(chars.slice(idx + 1).join(''))}`;
}

/** Arquivo de imagem ou vídeo? */
export const isVideo = (src) => /\.(webm|mp4|m4v|ogv)(\?|$)/i.test(String(src ?? ''));

/** 0.20.0: este login é o "Usuário da transmissão" escolhido pelo mestre? */
export const isStreamUser = () => {
  const id = setting('streamUser');
  return !!id && game.user?.id === id;
};
/** Modo transmissão valendo nesta tela: ligado à mão ou por ser o usuário da transmissão. */
export const streamOn = () => setting('streamMode') === true || isStreamUser();
