/**
 * 0.23.0 — Exploração: regras de Viagem (Livro Básico p.106–109) e poderes dos heróis que mexem nela.
 * Só lê as fichas; quem aplica é explore.mjs, no cliente do mestre.
 */

/** Terrenos do pincel: nome na tela, cor no editor, dado de Viagem (nível de ameaça, LB p.107). */
export const TERRAINS = {
  estrada: { label: 'Estrada', color: 0xf2e6c4, die: 8 },
  campo: { label: 'Campo', color: 0xe8c66a, die: 8 },
  bosque: { label: 'Bosque', color: 0x7fbf5a, die: 10 },
  colina: { label: 'Colina', color: 0xc9a25a, die: 10 },
  rio: { label: 'Rio', color: 0x59a8ff, die: 10 },
  floresta: { label: 'Floresta', color: 0x2f8f5a, die: 12 },
  montanha: { label: 'Montanha', color: 0xc0703a, die: 12 },
  pantano: { label: 'Pântano', color: 0x6f7f3a, die: 12 },
  mar: { label: 'Mar', color: 0x2a6fd6, die: 12 },
  deserto: { label: 'Deserto', color: 0xf0c060, die: 20 },
  gelo: { label: 'Gelo', color: 0xdff4ff, die: 20 },
  assentamento: { label: 'Assentamento', color: 0xff2fb4, die: 6 },
  ruina: { label: 'Ruína', color: 0xb07cff, die: 10 },
};
export const DEFAULT_TERRAIN = 'campo';
export const DICE = [6, 8, 10, 12, 20];
export const THREAT = { 6: 'MÍNIMO', 8: 'BAIXO', 10: 'MÉDIO', 12: 'ALTO', 20: 'MUITO ALTO' };

export const slug = (s) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** Poderes reconhecidos: fuid do projectfu (inglês) ou nome em português/inglês. */
const POWERS = {
  wellTraveled: ['well-traveled', 'well-travelled', 'viajante-experiente'],
  treasureHunter: ['treasure-hunter', 'cacador-de-tesouros'],
  resourceful: ['resourceful', 'pratico'],
  cartography: ['cartography', 'cartografia'],
  travelCook: ['traveling-cook', 'travelling-cook', 'wandering-chef', 'traveling-chef', 'cozinheiro-viajante'],
  grimoire: ['mysterious-grimoire', 'grimorio-misterioso'],
};

function findPower(actor, key) {
  const names = POWERS[key];
  for (const it of actor?.items ?? []) {
    const ids = [slug(it.system?.fuid), slug(it.name)];
    if (ids.some((id) => names.includes(id))) {
      const lvl = Number(it.system?.level?.value ?? 1);
      return { item: it, level: Number.isFinite(lvl) && lvl > 0 ? lvl : 1 };
    }
  }
  return null;
}

/** Heróis do grupo: ator Grupo do projectfu (system.characters) ou, sem ele, os personagens dos jogadores. */
export function partyHeroes(partyActor) {
  const out = [];
  const uuids = partyActor?.system?.characters;
  if (uuids && typeof uuids[Symbol.iterator] === 'function') {
    for (const u of uuids) {
      const a = u ? fromUuidSync(u) : null;
      if (a) out.push(a);
    }
  }
  if (!out.length) {
    for (const u of game.users) {
      if (!u.isGM && u.character && !out.includes(u.character)) out.push(u.character);
    }
  }
  return out;
}

/** O que os heróis mudam na Viagem. */
export function travelMods(heroes) {
  const mods = { stepDown: null, discover: 1, discoverBy: null, resourceful: [], cartography: [], cook: [], grimoire: [], mult: 1, multBy: null };
  for (const a of heroes) {
    const wt = findPower(a, 'wellTraveled');
    if (wt && !mods.stepDown) mods.stepDown = a.name;
    const th = findPower(a, 'treasureHunter');
    if (th && th.level + 1 > mods.discover) {
      mods.discover = th.level + 1;
      mods.discoverBy = a.name;
    }
    const rs = findPower(a, 'resourceful');
    if (rs) mods.resourceful.push({ actor: a, level: rs.level });
    if (findPower(a, 'cartography')) mods.cartography.push(a.name);
    const ck = findPower(a, 'travelCook');
    if (ck) mods.cook.push({ name: a.name, level: ck.level });
    if (findPower(a, 'grimoire')) mods.grimoire.push(a.name);
    // veículo do Piloto (classFeature com multiplicador de distância)
    for (const it of a.items ?? []) {
      const m = Number(it.system?.data?.distanceMultiplier ?? 0);
      if (it.type === 'classFeature' && m > mods.mult) {
        mods.mult = m;
        mods.multBy = `${it.name} · ${a.name}`;
      }
    }
  }
  return mods;
}

/** Dado final: maior ameaça do dia, um passo menor com Viajante Experiente (mínimo d6). */
export function finalDie(baseDie, mods) {
  let i = Math.max(0, DICE.indexOf(baseDie));
  if (mods.stepDown) i = Math.max(0, i - 1);
  return DICE[i];
}

/** Dano de perigo por nível do grupo (LB p.108): leve / médio / pesado. */
export function hazardDamage(level) {
  if (level >= 40) return [30, 50, 80];
  if (level >= 20) return [20, 40, 60];
  return [10, 30, 40];
}
