/**
 * Ponte com o sistema Fabula Ultima (projectfu 5.x).
 * Tudo que lê combate, turnos, recursos e itens, e tudo que executa ações, passa por aqui.
 */
import { MODULE_ID, num, warn } from './util.mjs';

export const FRIENDLY = 'friendly';
export const HOSTILE = 'hostile';

/* ------------------------------------------------------------------ */
/* Combate e turnos                                                    */
/* ------------------------------------------------------------------ */

/** Combate iniciado na cena aberta (ou null). */
export function activeCombat() {
  const c = game.combat;
  if (!c || !c.started) return null;
  if (c.scene && canvas?.scene && c.scene.id !== canvas.scene.id) return null;
  return c;
}

/** Combate na cena aberta, iniciado ou não (para o mestre preparar). */
export function sceneCombat() {
  const c = game.combat;
  if (!c) return null;
  if (c.scene && canvas?.scene && c.scene.id !== canvas.scene.id) return null;
  return c;
}

export const isHero = (c) => !!c?.actor && (c.actor.type === 'character' || c.faction === FRIENDLY);

/**
 * O FU decide o lado pelo token (disposição). Herói sem token na cena viraria "inimigo".
 * Aqui: personagem (character) sem token é sempre do grupo.
 */
export function patchFaction() {
  const cls = CONFIG.Combatant?.documentClass;
  if (!cls) return;
  let owner = cls.prototype;
  let desc = null;
  while (owner && !(desc = Object.getOwnPropertyDescriptor(owner, 'faction'))) owner = Object.getPrototypeOf(owner);
  if (!desc?.get || desc.get._osc) return;
  const original = desc.get;
  const get = function () {
    if (!this.token && this.actor?.type === 'character') return FRIENDLY;
    return original.call(this);
  };
  get._osc = true;
  Object.defineProperty(owner, 'faction', { ...desc, get });
}

export function turnsLeftMap(combat) {
  try {
    return combat?.countTurnsLeft?.() ?? {};
  } catch (_e) {
    return {};
  }
}

export const currentSide = (combat) => combat?.getCurrentTurn?.() ?? combat?.system?.currentTurn ?? null;
export const activeCombatant = (combat) => (combat?.isTurnStarted ? combat.combatant : null);

/** Estado de turno de um combatente. */
export function turnInfo(combat, c) {
  const left = num(turnsLeftMap(combat)[c.id]);
  const total = num(c.totalTurns) || 1;
  const active = activeCombatant(combat)?.id === c.id;
  const busy = !!activeCombatant(combat);
  const side = currentSide(combat);
  const defeated = !!c.isDefeated;
  const mine = game.user.isGM || !!c.actor?.isOwner;
  const canStart = !busy && !defeated && left > 0 && side === c.faction && mine;
  return { left, total, active, canStart, defeated, done: left <= 0 && !active, mine };
}

export async function startTurn(combat, c) {
  if (!combat || !c) return;
  try {
    await combat.startTurn(c);
  } catch (err) {
    warn('startTurn', err);
    ui.notifications.error('Não consegui iniciar o turno (veja o console, F12).');
  }
}

export async function endTurn(combat, c) {
  if (!combat || !c) return;
  try {
    await combat.endTurn(c);
  } catch (err) {
    warn('endTurn', err);
    ui.notifications.error('Não consegui encerrar o turno (veja o console, F12).');
  }
}

/** Heróis do combate (um por ator), na ordem do combate. */
export function partyOf(combat) {
  const seen = new Set();
  const out = [];
  for (const c of combat?.combatants ?? []) {
    if (!isHero(c) || seen.has(c.actor.id)) continue;
    if (c.hidden && !game.user.isGM) continue;
    seen.add(c.actor.id);
    out.push(c);
  }
  return out;
}

/** Criaturas do combate (cada combatente). */
export function foesOf(combat) {
  return [...(combat?.combatants ?? [])].filter((c) => c.actor && !isHero(c) && (game.user.isGM || !c.hidden));
}

const VILLAIN_RANK = { supreme: 3, major: 2, minor: 1 };

/** Chefes para o banner: vilões (supremo > maior > menor) e depois campeões. Máximo 2. */
export function bossesOf(combat) {
  const list = foesOf(combat).filter((c) => {
    const s = c.actor.system;
    return !!s?.villain?.value || s?.rank?.value === 'champion';
  });
  list.sort((a, b) => {
    const va = VILLAIN_RANK[a.actor.system.villain?.value] ?? 0;
    const vb = VILLAIN_RANK[b.actor.system.villain?.value] ?? 0;
    if (va !== vb) return vb - va;
    return num(b.actor.system.rank?.replacedSoldiers) - num(a.actor.system.rank?.replacedSoldiers);
  });
  return list.filter((c) => !c.isDefeated).slice(0, 2);
}

/* ------------------------------------------------------------------ */
/* Atores: recursos e condições                                        */
/* ------------------------------------------------------------------ */

export function res(actor) {
  const r = actor?.system?.resources ?? {};
  const pair = (x) => ({ value: num(x?.value), max: num(x?.max) });
  return { hp: pair(r.hp), mp: pair(r.mp), ip: pair(r.ip), fp: num(r.fp?.value) };
}

export function inCrisis(actor) {
  const { hp } = res(actor);
  if (actor?.statuses?.has?.('crisis')) return true;
  return hp.max > 0 && hp.value > 0 && hp.value <= Math.floor(hp.max / 2);
}

const STATUS_PT = {
  shaken: 'ABALADO', dazed: 'CONFUSO', enraged: 'FURIOSO', poisoned: 'ENVENENADO', slow: 'LENTO', weak: 'FRACO',
  guard: 'GUARDA', provoked: 'PROVOCADO', sleep: 'DORMINDO', flying: 'VOANDO', ko: 'NOCAUTE',
};

/** Etiquetas curtas para o card: CRISE · ABALADO ... */
export function statusTags(actor) {
  const tags = [];
  if (res(actor).hp.value <= 0) tags.push('NOCAUTE');
  else if (inCrisis(actor)) tags.push('CRISE');
  for (const id of actor?.statuses ?? []) if (STATUS_PT[id] && !tags.includes(STATUS_PT[id])) tags.push(STATUS_PT[id]);
  return tags;
}

/** Condições com ícone (CONFIG.statusEffects do sistema) e nome em português. */
export function statusIcons(actor) {
  const out = [];
  const { hp } = res(actor);
  if (hp.max > 0 && hp.value <= 0) out.push({ id: 'ko', label: 'NOCAUTE', img: '' });
  else if (inCrisis(actor)) out.push({ id: 'crisis', label: 'CRISE', img: '' });
  const list = CONFIG.statusEffects ?? [];
  for (const id of actor?.statuses ?? []) {
    if (id === 'crisis' || id === 'ko') continue;
    const def = list.find((x) => x.id === id);
    let label = STATUS_PT[id];
    if (!label && def?.name) label = String(game.i18n?.localize?.(def.name) ?? def.name).toUpperCase();
    if (!label) continue;
    out.push({ id, label, img: def?.img ?? def?.icon ?? '' });
  }
  return out;
}

export function className(actor) {
  const cls = actor?.itemTypes?.class ?? [];
  if (!cls.length) return '';
  const top = [...cls].sort((a, b) => num(b.system?.level?.value) - num(a.system?.level?.value))[0];
  return top?.name ?? '';
}

export const RANK_PT = { soldier: 'SOLDADO', elite: 'ELITE', champion: 'CAMPEÃO', companion: 'COMPANHEIRO', custom: '' };
export const VILLAIN_PT = { minor: 'VILÃO MENOR', major: 'VILÃO', supreme: 'VILÃO SUPREMO' };

/* ------------------------------------------------------------------ */
/* Ações                                                               */
/* ------------------------------------------------------------------ */

const WEAPON_TYPES = ['weapon', 'customWeapon'];

/** Armas equipadas (mão principal, secundária, fantasma) ou ataques básicos da criatura. */
export function attacksOf(actor) {
  const s = actor?.system;
  if (!s) return [];
  const pick = (slot) => {
    const id = s.equipped?.[slot];
    const it = id ? actor.items.get(id) : null;
    return it && WEAPON_TYPES.includes(it.type) ? it : null;
  };
  if (actor.type === 'npc' && !s.useEquipment?.value) return [...(actor.itemTypes?.basic ?? [])];
  const list = [...new Set([pick('mainHand'), pick('offHand'), pick('phantom')])].filter(Boolean);
  list.push(...(actor.itemTypes?.basic ?? []));
  if (list.length || actor.type === 'npc') return list;
  // personagem sem arma equipada: Ataque Desarmado (vem com todo personagem) ou qualquer arma da ficha
  const weapons = actor.items.filter((it) => WEAPON_TYPES.includes(it.type));
  const unarmed = weapons.find((it) => it.system?.fuid === 'unarmed-strike' || /desarmad|unarmed/i.test(it.name));
  return unarmed ? [unarmed] : weapons;
}

const sortByName = (a, b) => a.name.localeCompare(b.name, 'pt-BR');

export function spellsOf(actor) {
  return [...(actor?.itemTypes?.spell ?? [])].sort(sortByName);
}

export function skillsOf(actor) {
  const t = actor?.itemTypes ?? {};
  return [...(t.skill ?? []), ...(t.heroic ?? []), ...(t.miscAbility ?? [])].sort(sortByName);
}

export function consumablesOf(actor) {
  return [...(actor?.itemTypes?.consumable ?? [])].sort(sortByName);
}

/** Custo de PM/PI/PV de um item. */
export function costOf(item) {
  const s = item?.system ?? {};
  if (item?.type === 'consumable') return { amount: num(s.ipCost?.value), resource: 'ip', perTarget: false };
  const amount = String(s.cost?.amount ?? '').trim();
  if (!amount) return null;
  return { amount, resource: s.cost?.resource || 'mp', perTarget: !!s.cost?.perTarget };
}

const RES_PT = { mp: 'PM', ip: 'PI', hp: 'PV', fp: 'PF', zeropower: 'ZP', exp: 'XP' };

export function costText(item) {
  const c = costOf(item);
  if (!c || c.amount === '' || c.amount === 0) return '';
  return `${c.amount}${c.perTarget ? '/alvo' : ''} ${RES_PT[c.resource] ?? String(c.resource).toUpperCase()}`;
}

/** O ator tem recurso para pagar? (só quando o custo é um número simples) */
export function canAfford(actor, item) {
  const c = costOf(item);
  if (!c) return true;
  const n = Number(c.amount);
  if (!Number.isFinite(n)) return true;
  const r = res(actor);
  const have = c.resource === 'fp' ? r.fp : r[c.resource]?.value;
  return have === undefined ? true : have >= n;
}

/**
 * Regra de alvo do item: self | single | multiple | weapon | special, com o máximo.
 * Armas e ataques básicos: um alvo.
 */
export function targetRule(item) {
  if (!item) return { rule: 'single', max: 1 };
  if (WEAPON_TYPES.includes(item.type) || item.type === 'basic') return { rule: 'single', max: 1 };
  const t = item.system?.targeting;
  const rule = t?.rule ?? 'special';
  if (rule === 'self') return { rule, max: 0 };
  if (rule === 'single' || rule === 'weapon') return { rule, max: 1 };
  if (rule === 'multiple') return { rule, max: num(t.max) || 3 };
  return { rule: 'special', max: 0 };
}

export function targetText(item) {
  const { rule, max } = targetRule(item);
  if (rule === 'self') return 'em si';
  if (rule === 'multiple') return `até ${max} alvos`;
  if (rule === 'special') return 'alvo especial';
  return 'alvo único';
}

const ATTR_PT = { dex: 'DES', ins: 'AST', mig: 'VIG', wlp: 'VON' };
const DMG_PT = {
  physical: 'físico', air: 'ar', bolt: 'raio', dark: 'trevas', earth: 'terra', fire: 'fogo', ice: 'gelo', light: 'luz', poison: 'veneno', untyped: 'sem tipo',
};

/** Linha de resumo do item (rodapé da lista): "Dano de gelo · alvo único · Teste: AST + VON". */
export function summaryOf(item) {
  const s = item?.system ?? {};
  const parts = [];
  const weaponish = WEAPON_TYPES.includes(item?.type) || item?.type === 'basic';
  const dmg = s.damageType?.value ?? s.rollInfo?.damage?.type?.value ?? s.damage?.type?.value;
  const hasDmg = weaponish ? s.hasDamage !== false : !!(s.rollInfo?.damage?.hasDamage?.value ?? s.damage?.hasDamage?.value);
  if (hasDmg && dmg && DMG_PT[dmg]) parts.push(`Dano de ${DMG_PT[dmg]}`);
  if (item?.type !== 'consumable') parts.push(targetText(item));
  const a = item?.type === 'spell' ? s.rollInfo?.attributes ?? s.attributes : s.attributes ?? s.rollInfo?.attributes;
  const p = a?.primary?.value;
  const q = a?.secondary?.value;
  const rolls = weaponish || !!s.hasRoll?.value;
  if (rolls && ATTR_PT[p] && ATTR_PT[q]) parts.push(`Teste: ${ATTR_PT[p]} + ${ATTR_PT[q]}`);
  if (s.opportunity) parts.push(`Oportunidade: ${s.opportunity}`);
  return parts.join(' · ');
}

/* ---- alvos sem token: a checagem do FU lê os alvos daqui ----------- */

let pendingTargets = null; // { actorId, actors: Actor[], until }

/** Monta os dados de alvo no formato do FU (helpers/targeting.mjs constructData). */
function targetData(actor) {
  const d = actor.system?.derived ?? {};
  const at = actor.system?.attributes ?? {};
  return {
    name: actor.name,
    uuid: actor.uuid,
    link: actor.link,
    result: 'none',
    def: num(d.def?.value),
    mdef: num(d.mdef?.value),
    defenses: {
      def: num(d.def?.value),
      mdef: num(d.mdef?.value),
      dex: num(at.dex?.current),
      ins: num(at.ins?.current),
      mig: num(at.mig?.current),
      wlp: num(at.wlp?.current),
    },
    isOwner: actor.isOwner,
  };
}

/**
 * O FU pega os alvos de game.user.targets (só tokens). Heróis sem token não podem ser alvo assim.
 * Trocamos "alvos padrão" pelos alvos escolhidos na interface enquanto a ação estiver em andamento.
 */
export function patchTargets() {
  const cfg = game.projectfu?.CheckConfiguration;
  if (!cfg?.configure) return warn('CheckConfiguration do FU não encontrado: alvos sem token não vão funcionar.');
  let proto;
  try {
    proto = Object.getPrototypeOf(cfg.configure({ additionalData: {}, modifiers: [] }));
  } catch (err) {
    return warn('não consegui ler CheckConfigurer', err);
  }
  if (!proto?.setDefaultTargets || proto.setDefaultTargets._osc) return;
  const original = proto.setDefaultTargets;
  const patched = function (...args) {
    const p = pendingTargets;
    if (p && p.until > Date.now()) {
      try {
        return this.setTargets(p.actors.map(targetData));
      } catch (err) {
        warn('alvos', err);
      }
    }
    return original.apply(this, args);
  };
  patched._osc = true;
  proto.setDefaultTargets = patched;
}

/** Marca também os tokens (quando existem) para os efeitos visuais de outros módulos. */
function markTokens(actors) {
  try {
    const want = new Set(actors.map((a) => a.uuid));
    const tokens = canvas?.tokens?.placeables ?? [];
    for (const t of tokens) {
      const on = !!t.actor && want.has(t.actor.uuid);
      if (on !== t.isTargeted) t.setTarget(on, { releaseOthers: false });
    }
  } catch (_e) {
    /* sem canvas */
  }
}

/** Solta todos os alvos marcados deste usuário (o FU e outros módulos leem game.user.targets). */
export function clearTargets() {
  try {
    for (const t of [...(game.user.targets ?? [])]) t.setTarget?.(false, { releaseOthers: false, groupSelection: true });
  } catch (_e) {
    /* sem canvas */
  }
}

/** Usa um item com os alvos escolhidos (atores, com ou sem token). */
/** Últimos alvos escolhidos no módulo (0.17.0): a ponte do Azure usa quando o evento do FU vem sem alvo. */
let lastUse = null;
export function recentTargets(actor) {
  if (!lastUse || !actor || lastUse.actorId !== actor.id || Date.now() - lastUse.at > 20000) return [];
  return lastUse.actors;
}

export async function useItem(actor, item, targets = null) {
  if (!item) return;
  lastUse = targets?.length ? { actorId: actor.id, actors: targets, at: Date.now() } : null;
  // sem alvo escolhido, nada de alvo que sobrou de outra ação (0.15.0)
  markTokens(targets ?? []);
  if (targets) pendingTargets = { actorId: actor.id, actors: targets, until: Date.now() + 120000 };
  try {
    await item.roll();
  } catch (err) {
    warn('roll', err);
    ui.notifications.error(`Não consegui usar ${item.name} (veja o console, F12).`);
  } finally {
    pendingTargets = null;
    setTimeout(clearTargets, 2500);
  }
}

/** Ações básicas do FU (Guarda, Estudar, Atrapalhar, Equipamento, Objetivo). */
export async function basicAction(actor, kind, targets = null) {
  const Handler = game.projectfu?.ActionHandler;
  if (!Handler) return ui.notifications.error('Ações do FU não encontradas.');
  lastUse = targets?.length ? { actorId: actor.id, actors: targets, at: Date.now() } : null;
  if (targets) {
    markTokens(targets);
    pendingTargets = { actorId: actor.id, actors: targets, until: Date.now() + 120000 };
  }
  try {
    await new Handler(actor).handleAction(kind);
  } catch (err) {
    warn('action', kind, err);
  } finally {
    // Estudar abre uma janela de teste: os alvos ficam valendo até ela rolar (ou 2 min)
    if (kind !== 'study' && kind !== 'hinder') pendingTargets = null;
  }
}

export const hasGuard = (actor) => !!actor?.statuses?.has?.('guard');

/** Quem provocou a criatura (efeito "provoked" com origem num ator), se der para saber. */
export function provoker(actor) {
  if (!actor?.statuses?.has?.('provoked')) return null;
  for (const e of actor.effects ?? []) {
    if (!e.statuses?.has?.('provoked')) continue;
    try {
      const o = e.origin ? fromUuidSync(e.origin) : null;
      const a = o?.actor ?? (o?.documentName === 'Actor' ? o : null);
      if (a) return a;
    } catch (_e) {
      /* origem inválida */
    }
  }
  return true; // provocada, mas sem saber por quem
}

/** Último herói atacado por cada criatura (memória da sessão, para o sorteio). */
const lastHit = new Map();
export const rememberHit = (actorId, targetIds) => lastHit.set(actorId, [...targetIds]);
export const lastHitOf = (actorId) => lastHit.get(actorId) ?? [];

export const FLAG_ART = 'cutinArt';
/** Arte do busto e do cut-in: escolhida > imagem do ator > token. */
export function artOf(actor, combatant = null) {
  return (
    actor?.getFlag?.(MODULE_ID, FLAG_ART) ||
    actor?.img ||
    combatant?.token?.texture?.src ||
    'icons/svg/mystery-man.svg'
  );
}
