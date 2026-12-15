/**
 * Destaques da luta (0.19.0): cada tela soma sozinha o que vê acontecer nos PV.
 * Dano e cura vão para quem está na vez (no Fabula Ultima, quase sempre é quem causou).
 */
const runs = new Map(); // combatId -> { dealt: Map, healed: Map, taken: Map, names: Map, start }

function run(combat) {
  if (!combat) return null;
  let r = runs.get(combat.id);
  if (!r) {
    r = { dealt: new Map(), healed: new Map(), taken: new Map(), names: new Map(), heroes: new Set(), start: Date.now() };
    runs.set(combat.id, r);
  }
  return r;
}

const add = (m, k, v) => m.set(k, (m.get(k) ?? 0) + v);

export function recordHp(combat, actor, delta, isHero) {
  const r = run(combat);
  if (!r || !actor || !delta) return;
  const src = combat.combatant?.actor ?? null;
  r.names.set(actor.id, actor.name);
  if (isHero(actor)) r.heroes.add(actor.id);
  if (delta < 0) {
    add(r.taken, actor.id, -delta);
    if (src && src.id !== actor.id) {
      r.names.set(src.id, src.name);
      if (isHero(src)) r.heroes.add(src.id);
      add(r.dealt, src.id, -delta);
    }
  } else if (src) {
    r.names.set(src.id, src.name);
    if (isHero(src)) r.heroes.add(src.id);
    add(r.healed, src.id, delta);
  }
}

/** Os destaques dos heróis: maior dano, mais cura, quem mais aguentou. */
export function highlights(combat) {
  const r = runs.get(combat?.id);
  if (!r) return { rows: [], minutes: 0 };
  const best = (m) => {
    let top = null;
    for (const [id, v] of m) if (r.heroes.has(id) && (!top || v > top[1])) top = [id, v];
    return top ? { name: r.names.get(top[0]) ?? '?', value: top[1] } : null;
  };
  const rows = [
    ['MAIOR DANO', best(r.dealt)],
    ['MAIS CURA', best(r.healed)],
    ['LINHA DE FRENTE', best(r.taken)],
  ].filter(([, v]) => v);
  return { rows, minutes: Math.max(1, Math.round((Date.now() - r.start) / 60000)) };
}

export function forget(combat) {
  runs.delete(combat?.id);
}
