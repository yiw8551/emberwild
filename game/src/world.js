// Emberwild — world generation: three readable zones, scattered resources,
// a lake, and decorative ground patches. Pure function of the seed.
import { WORLD, LAKE, zoneAt, isWater } from './config.js';
import { mulberry32, range } from './random.js';

const COUNTS = { tree: 110, rock: 46, berry: 34, reed: 30, mushroom: 18 };

function scatter(rng, kind, n, ok) {
  const out = [];
  let guard = 0;
  while (out.length < n && guard++ < n * 40) {
    const x = range(rng, 60, WORLD.w - 60);
    const y = range(rng, 60, WORLD.h - 60);
    if (!ok(x, y)) continue;
    if (out.some((o) => Math.hypot(o.x - x, o.y - y) < 52)) continue;
    out.push({ id: `${kind}${out.length}`, kind, x, y, stock: 0, maxStock: 0, regrowAt: 0, sway: rng() * 6.28 });
  }
  return out;
}

export function genWorld(seed) {
  const rng = mulberry32(seed);
  const spawn = { x: 1300, y: 950 };
  const clearOfSpawn = (x, y) => Math.hypot(x - spawn.x, y - spawn.y) > 220;
  const notWater = (x, y) => !isWater(x, y);

  const trees = scatter(rng, 'tree', COUNTS.tree, (x, y) => clearOfSpawn(x, y) && notWater(x, y) && zoneAt(x, y) !== 'lakeshore' && (zoneAt(x, y) === 'forest' || rng() < 0.25));
  const rocks = scatter(rng, 'rock', COUNTS.rock, (x, y) => clearOfSpawn(x, y) && notWater(x, y) && (zoneAt(x, y) === 'hollow' || rng() < 0.3));
  const berries = scatter(rng, 'berry', COUNTS.berry, (x, y) => clearOfSpawn(x, y) && notWater(x, y) && zoneAt(x, y) === 'forest');
  const reeds = scatter(rng, 'reed', COUNTS.reed, (x, y) => {
    if (!clearOfSpawn(x, y)) return false;
    // reeds hug the lakeshore, just outside the water
    return x > LAKE.x - 90 && x < LAKE.x + 40 && y > LAKE.y - 40 && y < LAKE.y + LAKE.h + 40;
  });
  const mushrooms = scatter(rng, 'mushroom', COUNTS.mushroom, (x, y) => clearOfSpawn(x, y) && notWater(x, y) && zoneAt(x, y) === 'hollow');

  const resources = [...trees, ...rocks, ...berries, ...reeds, ...mushrooms];
  const STOCK = { tree: 3, rock: 3, berry: 4, reed: 3, mushroom: 2 };
  for (const r of resources) { r.stock = STOCK[r.kind]; r.maxStock = STOCK[r.kind]; }

  // Decorative ground patches (grass tufts, flowers, pebbles) for texture.
  const patches = [];
  for (let i = 0; i < 420; i++) {
    const x = range(rng, 20, WORLD.w - 20);
    const y = range(rng, 20, WORLD.h - 20);
    if (isWater(x, y)) continue;
    patches.push({ x, y, k: Math.floor(rng() * 4), s: range(rng, 0.6, 1.4) });
  }
  // Fireflies live in the forest at night.
  const fireflies = [];
  for (let i = 0; i < 26; i++) fireflies.push({ x: range(rng, 80, 880), y: range(rng, 80, WORLD.h - 80), p: rng() * 6.28, s: range(rng, 0.5, 1.5) });

  return { resources, patches, fireflies, spawn };
}

// Circle colliders for solid resources (trees, rocks) and placed walls.
export function solidAt(resources, structures, x, y, r) {
  for (const s of resources) {
    if ((s.kind === 'tree' || s.kind === 'rock') && s.stock > 0) {
      if (Math.hypot(s.x - x, s.y - y) < r + 20) return true;
    }
  }
  for (const b of structures) {
    if (b.kind === 'wall' && Math.hypot(b.x - x, b.y - y) < r + 22) return true;
  }
  return false;
}
