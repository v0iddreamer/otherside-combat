/**
 * Ponte com o sistema Fabula Ultima (projectfu 5.x).
 * Tudo que lê combate, turnos, recursos e itens, e tudo que executa ações, passa por aqui.
 */
import { MODULE_ID, num, warn } from './util.mjs';
import { wrap, wrapGetter, missing } from './core/patches.mjs';
import { quiet } from './core/log.mjs';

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
  if (!cls) return missing('fu.faction', 'CONFIG.Combatant.documentClass não existe');
  wrapGetter('fu.faction', cls.prototype, 'faction', (original) => function () {
    if (!this.token && this.actor?.type === 'character') return FRIENDLY;
    return original.call(this);
  });
}

export function turnsLeftMap(combat) {
  try {
    return combat?.countTurnsLeft?.() ?? {};
  } catch (err) {
    quiet('fu: contar turnos', err);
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
  if (!cfg?.configure) return missing('fu.setDefaultTargets', 'CheckConfiguration do FU não encontrado: alvos sem token não vão funcionar');
  let proto;
  try {
    proto = Object.getPrototypeOf(cfg.configure({ additionalData: {}, modifiers: [] }));
  } catch (err) {
    return missing('fu.setDefaultTargets', `não consegui ler CheckConfigurer: ${err?.message ?? err}`);
  }
  wrap('fu.setDefaultTargets', proto, 'setDefaultTargets', (original) => function (...args) {
    const p = pendingTargets;
    if (p && p.until > Date.now()) {
      try {
        return this.setTargets(p.actors.map(targetData));
      } catch (err) {
        warn('alvos', err);
      }
    }
    return original.apply(this, args);
  });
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
  } catch (err) {
    quiet('fu: sem canvas', err);
  }
}

/** Solta todos os alvos marcados deste usuário (o FU e outros módulos leem game.user.targets). */
export function clearTargets() {
  try {
    for (const t of [...(game.user.targets ?? [])]) t.setTarget?.(false, { releaseOthers: false, groupSelection: true });
  } catch (err) {
    quiet('fu: sem canvas', err);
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
    } catch (err) {
      quiet('fu: origem inválida', err);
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

/* ------------------------------------------------------------------ */
/* NPCs para o gerador de encontros                                    */
/* ------------------------------------------------------------------ */

const numOr = (v, d) => (v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : d);

/** Campos do índice de compêndio que o gerador precisa (evita carregar fichas inteiras). */
export const NPC_INDEX_FIELDS = [
  'system.level.value', 'system.rank.value', 'system.rank.replacedSoldiers',
  'system.role.value', 'system.species.value', 'system.villain.value',
];

/**
 * Perfil de um NPC (ficha ou entrada de índice). soldiers = quantos soldados ele vale
 * (LB p.294-295: elite = 2, campeão = quantos substitui), que é também o número de turnos dele por rodada.
 */
export function npcProfile(doc) {
  const s = doc?.system ?? {};
  const rank = s.rank?.value ?? 'soldier';
  const soldiers = rank === 'soldier' ? 1 : rank === 'elite' ? 2 : rank === 'champion' ? Math.max(1, numOr(s.rank?.replacedSoldiers, 1)) : 0;
  return {
    level: numOr(s.level?.value, 5),
    rank,
    soldiers,
    role: s.role?.value ?? 'custom',
    species: s.species?.value ?? '',
    villain: s.villain?.value || '',
  };
}

/** A ficha recalcula sozinha ao mudar de nível? (projectfu: só com função diferente de "custom"). */
export const npcScales = (p) => !!p?.role && p.role !== 'custom';

/** Nível de personagem de um herói. */
export const heroLevel = (actor) => numOr(actor?.system?.level?.value, 1);

/**
 * Muda o nível de um NPC. O projectfu (hook preUpdateActor do NpcDataModel) recalcula pela função:
 * atributos (degraus 20/40/60), precisão e magia (+1 a cada 10), dano (+5 a cada 20); PV e PM saem
 * do nível. Bestiário p.80-81: são as mesmas mudanças da tabela de ajuste de nível.
 */
export async function setNpcLevel(actor, level) {
  if (!actor || numOr(actor.system?.level?.value, 0) === level) return;
  await actor.update({ 'system.level.value': level });
}

/* ------------------------------------------------------------------ */
/* Perigos e descobertas da Viagem                                      */
/* ------------------------------------------------------------------ */

export const DMG_TYPES_PT = { physical: 'físico', air: 'ar', bolt: 'raio', dark: 'trevas', earth: 'terra', fire: 'fogo', ice: 'gelo', light: 'luz', poison: 'veneno' };
export const HAZARD_STATUS = { dazed: 'Confuso', shaken: 'Abalado', slow: 'Lento', weak: 'Fraco', enraged: 'Furioso', poisoned: 'Envenenado' };

/**
 * Dano de perigo num herói, com Afinidade (LB: vulnerável ×2, resistente ½, imune 0, absorção cura).
 * Devolve { hp, loss } (loss < 0 = cura por absorção).
 */
export async function applyHazardDamage(actor, amount, type) {
  const hp = actor?.system?.resources?.hp;
  if (!hp) return null;
  const aff = numOr(actor.system?.affinities?.[type]?.current, 0);
  let loss = amount;
  if (aff === -1) loss = amount * 2;
  else if (aff === 1) loss = Math.floor(amount / 2);
  else if (aff === 2) loss = 0;
  else if (aff === 3) loss = -amount;
  const max = numOr(hp.max, hp.value);
  const value = Math.max(0, Math.min(max, numOr(hp.value, 0) - loss));
  await actor.update({ 'system.resources.hp.value': value });
  return { hp: value, loss, aff };
}

/** Condição (status do FU) num ator. */
export async function applyStatus(actor, id) {
  if (!actor?.toggleStatusEffect) return false;
  if (actor.statuses?.has?.(id)) return true;
  await actor.toggleStatusEffect(id, { active: true });
  return true;
}

/** Perde Pontos de Inventário (não passa de 0). */
export async function loseIP(actor, n) {
  const ip = actor?.system?.resources?.ip;
  if (!ip) return null;
  const value = Math.max(0, numOr(ip.value, 0) - n);
  await actor.update({ 'system.resources.ip.value': value });
  return value;
}

/** Soma zênites no fundo do grupo (ator party) ou, sem ele, divide entre os heróis. */
export async function addZenit(party, heroes, amount) {
  if (party?.system?.resources?.zenit) {
    await party.update({ 'system.resources.zenit.value': numOr(party.system.resources.zenit.value, 0) + amount });
    return [party.name];
  }
  const each = Math.floor(amount / Math.max(1, heroes.length));
  for (const h of heroes) {
    if (h.system?.resources?.zenit) await h.update({ 'system.resources.zenit.value': numOr(h.system.resources.zenit.value, 0) + each });
  }
  return heroes.map((h) => h.name);
}

/** Abre o teste em grupo do próprio FU (líder + apoios no chat, Laços). */
export function promptGroupCheck(leader) {
  Hooks.callAll('promptGroupCheckCalled', leader);
}

/**
 * Resultado de um teste vindo do chat (flag projectfu.Check). Sucesso: crítico, ou total ≥ dificuldade
 * sem falha crítica (LB). Devolve null se a mensagem não é um teste.
 */
export function checkOutcome(msg) {
  const c = msg?.getFlag?.('projectfu', 'Check');
  if (!c) return null;
  const diff = numOr(c.additionalData?.difficulty, 0);
  const total = numOr(c.result, 0);
  const pass = c.critical ? true : c.fumble ? false : diff ? total >= diff : null;
  return { type: c.type, actorUuid: c.actorUuid, total, diff, pass, critical: !!c.critical, fumble: !!c.fumble };
}

/** Recompensa média por sessão e valor máximo de item (LB p.264). */
export function rewardGuide(level, nPC) {
  const rows = [
    [40, null, [2000, 3000, 4000]],
    [30, 2000, [1600, 2400, 3200]],
    [20, 1500, [1000, 1500, 2000]],
    [10, 1000, [800, 1200, 1800]],
    [0, 500, [500, 750, 1000]],
  ];
  const r = rows.find(([min]) => level >= min) ?? rows[rows.length - 1];
  const avg = r[2][Math.min(2, Math.max(0, nPC - 2))];
  return { avg, maxItem: r[1] };
}

/* ------------------------------------------------------------ 0.25.0: assentamentos e descanso */

/** Zênites disponíveis: fundo do grupo (ator party) ou soma dos heróis. */
export function zenitOf(party, heroes) {
  if (party?.system?.resources?.zenit) return numOr(party.system.resources.zenit.value, 0);
  return heroes.reduce((s, h) => s + numOr(h.system?.resources?.zenit?.value, 0), 0);
}

/**
 * Paga zênites: do fundo do grupo ou, sem ele, cada herói paga a parte dele (perHero[id]).
 * Devolve false (sem cobrar nada) se não houver dinheiro bastante.
 */
export async function spendZenit(party, heroes, total, perHero = null) {
  if (total <= 0) return true;
  if (party?.system?.resources?.zenit) {
    const have = numOr(party.system.resources.zenit.value, 0);
    if (have < total) return false;
    await party.update({ 'system.resources.zenit.value': have - total });
    return true;
  }
  const share = perHero ?? Object.fromEntries(heroes.map((h) => [h.id, Math.ceil(total / Math.max(1, heroes.length))]));
  if (heroes.some((h) => numOr(h.system?.resources?.zenit?.value, 0) < (share[h.id] ?? 0))) return false;
  for (const h of heroes) {
    const n = share[h.id] ?? 0;
    if (n > 0) await h.update({ 'system.resources.zenit.value': numOr(h.system.resources.zenit.value, 0) - n });
  }
  return true;
}

/** Descanso do LB p.90: PV e PM cheios e sem condições. PI não volta (LB p.105). */
export async function restHero(actor) {
  if (!actor) return;
  if (typeof actor.rest === 'function') await actor.rest(false);
  else {
    const r = actor.system?.resources ?? {};
    await actor.update({ 'system.resources.hp.value': r.hp?.max, 'system.resources.mp.value': r.mp?.max });
  }
  for (const id of Object.keys(HAZARD_STATUS)) {
    if (actor.statuses?.has?.(id)) await actor.toggleStatusEffect(id, { active: false });
  }
}

/** Recarga de PI comprada (10z por ponto, LB p.105 e 125). Devolve quantos pontos cabem. */
export function ipRoom(actor) {
  const ip = actor?.system?.resources?.ip;
  return ip ? Math.max(0, numOr(ip.max, 0) - numOr(ip.value, 0)) : 0;
}
export async function gainIP(actor, n) {
  const ip = actor?.system?.resources?.ip;
  if (!ip || n <= 0) return 0;
  const add = Math.min(n, ipRoom(actor));
  await actor.update({ 'system.resources.ip.value': numOr(ip.value, 0) + add });
  return add;
}

/* ------------------------------------------------------------ 0.27.0: Interlúdio */

/** Pares de emoção de um Laço (LB p.56): uma de cada par, no máximo 3. */
export const BOND_PAIRS = {
  admInf: [['admiration', 'Admiração'], ['inferiority', 'Inferioridade']],
  loyMis: [['loyalty', 'Lealdade'], ['mistrust', 'Desconfiança']],
  affHat: [['affection', 'Afeto'], ['hatred', 'Ódio']],
};
export const BOND_MAX = 6;
export const emotionPt = (v) => Object.values(BOND_PAIRS).flat().find(([k]) => k === v)?.[1] ?? v;

/** Laços como objetos simples { name, admInf, loyMis, affHat, bonus }. */
export function bondsOf(actor) {
  return (actor?.system?.bonds ?? []).map((b) => ({ name: b.name ?? '', admInf: b.admInf ?? '', loyMis: b.loyMis ?? '', affHat: b.affHat ?? '', bonus: b.bonus ?? null }));
}
export async function writeBonds(actor, bonds) {
  await actor.update({ 'system.bonds': bonds.slice(0, BOND_MAX) });
}

/** Atividades de Acampamento (regra opcional do Natural Fantasy p.130): itens optionalFeature do tipo campActivity. */
export function campActivitiesOf(actor) {
  return (actor?.items ?? [])
    .filter((i) => i.type === 'optionalFeature' && String(i.system?.data?.type ?? i.system?.optionalType ?? '').includes('campActivity'))
    .map((i) => ({ id: i.id, name: i.name, desc: String(i.system?.data?.description ?? i.system?.description ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() }));
}

/** Pontos de Fabula (heróis) ou de Ultima (vilões): o sistema guarda os dois em resources.fp. */
export const fpOf = (actor) => numOr(actor?.system?.resources?.fp?.value, 0);
export const isVillain = (actor) => actor?.type === 'npc' && !!actor.system?.villain?.value;

/** Soma EXP (LB p.226). */
export async function addExp(actor, n) {
  const v = numOr(actor?.system?.resources?.exp?.value, 0);
  await actor.update({ 'system.resources.exp.value': v + n });
  return v + n;
}

/* ------------------------------------------------------------------ ações de alvo do chat (18/12) */
// O FU desenha, em cada mensagem de teste, um botão por alvo (aplicar dano, recurso, efeito). O Otherside
// não refaz essa regra: o painel de resultado só aperta o mesmo botão que está no chat. Fonte conferida:
// projectfu 5.0 templates/chat/partials/chat-actions.hbs (a[data-action][data-id=<uuid do alvo>]) e
// module/pipelines/damage-pipeline.mjs (ouvinte em renderChatMessageHTML).
export const CHAT_TARGET_ACTIONS = { applyDamage: 'APLICAR DANO', updateResource: 'APLICAR', applyEffect: 'APLICAR EFEITO' };

/** Elementos de chat (log e avisos) já desenhados para esta mensagem. */
function chatNodes(msgId) {
  return [...document.querySelectorAll(`[data-message-id="${CSS.escape(String(msgId))}"]`)].filter((n) => n.isConnected);
}

/**
 * Ações de alvo de uma mensagem já desenhada: [{ action, uuid, label, name, result }].
 * Lê o HTML do próprio FU (a mensagem pode ainda não estar no log: devolve []).
 */
export function chatTargetActions(msgId) {
  const out = [];
  const seen = new Set();
  for (const node of chatNodes(msgId)) {
    for (const a of node.querySelectorAll('a[data-action][data-id]')) {
      const action = a.dataset.action;
      if (!CHAT_TARGET_ACTIONS[action]) continue;
      const key = `${action}|${a.dataset.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const row = a.closest('.flexrow');
      const tgt = row?.querySelector?.('.target');
      const doc = fromUuidSync(a.dataset.id);
      const actor = doc?.actor ?? doc;
      out.push({
        action,
        uuid: a.dataset.id,
        label: CHAT_TARGET_ACTIONS[action],
        tip: a.dataset.tooltip ?? '',
        name: actor?.name ?? tgt?.textContent?.trim()?.split('\n')[0] ?? '?',
        result: tgt?.classList.contains('hit') ? 'hit' : tgt?.classList.contains('miss') ? 'miss' : null,
        // "Acerto vs 10" / "Erro vs 10" (chat-actions.hbs do FU): guardamos só a defesa
        vs: Number((tgt?.querySelector('.endcap span')?.textContent ?? '').trim().match(/(\d+)\s*$/)?.[1]) || null,
      });
    }
  }
  return out;
}

/** Aperta o botão do FU no chat. Shift = ignorar resistências (mesma regra do FU). */
export function runChatTargetAction(msgId, action, uuid, { shift = false } = {}) {
  for (const node of chatNodes(msgId)) {
    const a = node.querySelector(`a[data-action="${CSS.escape(action)}"][data-id="${CSS.escape(uuid)}"]`);
    if (!a) continue;
    a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, shiftKey: shift }));
    return true;
  }
  return false;
}

/**
 * Resumo do card do FU (0.28.1, Luan: o painel tem que ler como o card do chat).
 * Precisão "8 vs DEF" (chat-accuracy-check.hbs) e dano total + tipo (chat-check-damage.hbs).
 */
export function chatCheckSummary(msgId) {
  for (const node of chatNodes(msgId)) {
    const accEl = node.querySelector('header .total:not(.damageType):not(.target)');
    const dmgEl = node.querySelector('label.total.damageType');
    if (!accEl && !dmgEl) continue;
    const acc = accEl?.textContent?.replace(/\s+/g, ' ').trim() || '';
    const dmg = Number(dmgEl?.textContent?.replace(/\D+/g, ' ').trim().split(' ')[0]) || null;
    const dmgType = dmgEl?.querySelector('i[data-tooltip]')?.dataset.tooltip ?? '';
    return { acc, dmg, dmgType };
  }
  return { acc: '', dmg: null, dmgType: '' };
}
