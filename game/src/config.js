// Emberwild — shared tuning constants, recipes and zones.
// Original game built for the make.fun best-survival-game bounty.
export const WORLD = { w: 2600, h: 1900 };
export const VIEW = { w: 1280, h: 800 };
export const DAY_LENGTH_S = 150; // one full day/night cycle, real seconds
export const PLAYER_R = 16;
export const GATHER_RANGE = 78;
export const ATTACK_RANGE = 78;
export const ATTACK_RANGE_SPEAR = 104;

export const RECIPES = [
  { id: 'campfire', key: '1', name: 'Campfire', cost: { wood: 5, stone: 3 }, desc: 'Light and warmth. Wolves keep their distance. Heals you nearby.' },
  { id: 'wall', key: '2', name: 'Palisade Wall', cost: { wood: 4 }, desc: 'A staked wall. Blocks wolves.' },
  { id: 'spear', key: '3', name: 'Spear', cost: { wood: 2, stone: 1 }, desc: 'Longer reach, double damage.' },
  { id: 'snare', key: '4', name: 'Snare Trap', cost: { wood: 1, fiber: 2 }, desc: 'Catches a rabbit overnight. +4 meat.' },
];

export const RESOURCE_DEFS = {
  tree: { name: 'Pine', yields: { wood: 3 }, stock: 3, color: '#2e6b34', regrowDays: 1 },
  rock: { name: 'Boulder', yields: { stone: 3 }, stock: 3, color: '#8a8f98', regrowDays: 1 },
  berry: { name: 'Berry Bush', yields: { berry: 4 }, stock: 4, color: '#7a3b8f', regrowDays: 1 },
  reed: { name: 'Reed Bed', yields: { fiber: 3 }, stock: 3, color: '#7a8c3f', regrowDays: 1 },
  mushroom: { name: 'Mushroom', yields: { berry: 2 }, stock: 2, color: '#b06a2a', regrowDays: 1 },
};

// Zones of the Emberwild map. zoneAt() is the single source of truth.
export function zoneAt(x, y) {
  if (x >= 1900 && y >= 480 && y <= 1450) return 'lakeshore';
  if (y < 520 && x >= 880 && x <= 1750) return 'hollow';
  if (x < 900) return 'forest';
  return 'clearing';
}

export const ZONE_NAMES = {
  forest: 'Pinewood Forest',
  lakeshore: 'Lakeshore',
  hollow: 'Rocky Hollow',
  clearing: 'Emberwild Clearing',
};

export const LAKE = { x: 1960, y: 520, w: 560, h: 880 };

export function isWater(x, y) {
  return x > LAKE.x && x < LAKE.x + LAKE.w && y > LAKE.y && y < LAKE.y + LAKE.h;
}

// Time of day: tod 0..1, 0 = 06:00 dawn, 1 = next 06:00.
export function phaseOf(tod) {
  if (tod < 0.08) return 'dawn';
  if (tod < 0.55) return 'day';
  if (tod < 0.66) return 'dusk';
  return 'night';
}

export function clockLabel(day, tod) {
  const mins = 360 + tod * 1440; // 06:00 + tod * 24h
  const h = Math.floor(mins / 60) % 24;
  const m = Math.floor(mins % 60);
  return `Day ${day} — ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function darknessOf(tod) {
  const p = phaseOf(tod);
  if (p === 'day') return 0.05;
  if (p === 'dawn') return 0.22;
  if (p === 'dusk') return 0.42;
  return 0.78;
}
