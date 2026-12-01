// Emberwild — inventory, gathering, crafting, building and eating.
// One resource is always spent to save another: wood feeds the fire that
// keeps the wolves off, berries feed the belly that keeps health up.
import { RECIPES, RESOURCE_DEFS, GATHER_RANGE } from './config.js';
import { dist } from './random.js';
import { sfx } from './audio.js';

export function canAfford(inv, cost) {
  return Object.entries(cost).every(([k, v]) => (inv[k] || 0) >= v);
}

export function pay(inv, cost) {
  for (const [k, v] of Object.entries(cost)) inv[k] -= v;
}

export function addLoot(inv, yields, stats) {
  for (const [k, v] of Object.entries(yields)) {
    inv[k] = (inv[k] || 0) + v;
    stats.gathered += v;
  }
}

// Nearest harvestable resource within reach of the player.
export function nearestResource(G) {
  let best = null, bd = GATHER_RANGE;
  for (const r of G.world.resources) {
    if (r.stock <= 0) continue;
    const d = dist(G.player.x, G.player.y, r.x, r.y);
    if (d < bd) { bd = d; best = r; }
  }
  return best;
}

export function tryGather(G) {
  const r = nearestResource(G);
  if (!r) return false;
  const def = RESOURCE_DEFS[r.kind];
  const take = Math.min(2, r.stock);
  r.stock -= take;
  if (r.stock <= 0) r.regrowAt = G.day + def.regrowDays;
  const yields = {};
  for (const [k, v] of Object.entries(def.yields)) yields[k] = v * take > 2 ? 2 : v * take;
  // Cap a single gather at 2 of each item so one node never floods the pack.
  for (const k of Object.keys(yields)) yields[k] = Math.min(2, yields[k]);
  addLoot(G.player.inv, yields, G.stats);
  const label = Object.entries(yields).map(([k, v]) => `+${v} ${k}`).join(' ');
  G.floaters.push({ x: r.x, y: r.y - 30, text: label, t: 0, life: 1.4, color: '#ffe9a8' });
  G.toast(`${def.name}: ${label}`);
  sfx.chop(); sfx.pickup();
  return true;
}

export function tryCraft(G, id) {
  const rec = RECIPES.find((r) => r.id === id);
  if (!rec) return false;
  if (!canAfford(G.player.inv, rec.cost)) {
    G.toast(`Need ${Object.entries(rec.cost).map(([k, v]) => `${v} ${k}`).join(' + ')} for ${rec.name}`);
    sfx.denied();
    return false;
  }
  if (id === 'spear') {
    if (G.player.hasSpear) { G.toast('You already carry a spear'); sfx.denied(); return false; }
    pay(G.player.inv, rec.cost);
    G.player.hasSpear = true;
    G.stats.built += 1;
    G.toast('Crafted a Spear — longer reach, double damage');
    sfx.craft();
    return true;
  }
  // Placed structures go just in front of the player.
  const px = G.player.x + Math.cos(G.player.facing) * 56;
  const py = G.player.y + Math.sin(G.player.facing) * 56;
  if (G.world.resources.some((r) => (r.kind === 'tree' || r.kind === 'rock') && dist(r.x, r.y, px, py) < 40)) {
    G.toast('No room here — move a step and try again');
    sfx.denied();
    return false;
  }
  pay(G.player.inv, rec.cost);
  const s = { kind: id, x: px, y: py, lit: id === 'campfire', born: G.day, bornTod: G.tod, caught: false };
  G.structures.push(s);
  G.stats.built += 1;
  G.floaters.push({ x: px, y: py - 26, text: `${rec.name} built!`, t: 0, life: 1.6, color: '#a8e6a1' });
  G.toast(id === 'campfire' ? 'Campfire lit — wolves keep away, and you heal nearby' : `${rec.name} placed`);
  sfx.craft(); if (id === 'campfire') sfx.fire();
  return true;
}

export function tryEat(G) {
  const inv = G.player.inv;
  if ((inv.berry || 0) > 0) {
    inv.berry -= 1;
    G.player.hunger = Math.min(100, G.player.hunger + 26);
    G.player.hp = Math.min(100, G.player.hp + 3);
    G.stats.eaten += 1;
    G.toast('Ate berries (+26 food)');
    sfx.eat();
    return true;
  }
  if ((inv.meat || 0) > 0) {
    inv.meat -= 1;
    G.player.hunger = Math.min(100, G.player.hunger + 48);
    G.player.hp = Math.min(100, G.player.hp + 8);
    G.stats.eaten += 1;
    G.toast('Ate roasted rabbit (+48 food)');
    sfx.eat();
    return true;
  }
  G.toast('Nothing to eat — gather berries or set a snare');
  sfx.denied();
  return false;
}

// Regrow depleted nodes at dawn; snares catch a rabbit overnight.
export function dawnUpkeep(G) {
  for (const r of G.world.resources) {
    if (r.stock <= 0 && G.day >= r.regrowAt) r.stock = r.maxStock;
  }
  for (const s of G.structures) {
    if (s.kind === 'snare' && !s.caught) {
      s.caught = true;
      G.player.inv.meat = (G.player.inv.meat || 0) + 4;
      G.stats.gathered += 4;
      G.floaters.push({ x: s.x, y: s.y - 30, text: '+4 meat — snare caught a rabbit!', t: 0, life: 2.2, color: '#ffd2a8' });
      G.toast('Your snare caught a rabbit overnight (+4 meat)');
    }
  }
}
