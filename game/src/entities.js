// Emberwild — the survivor, the wolves and the night wisps.
// Wolves hunt at night and keep their distance from lit campfires;
// wisps drift in only after dark and are driven off by firelight.
import { WORLD, PLAYER_R, ATTACK_RANGE, ATTACK_RANGE_SPEAR, isWater, phaseOf } from './config.js';
import { clamp, dist } from './random.js';
import { solidAt } from './world.js';
import { sfx } from './audio.js';

export function makePlayer(spawn) {
  return {
    x: spawn.x, y: spawn.y, facing: -Math.PI / 2, moving: false,
    hp: 100, maxHp: 100, hunger: 82, maxHunger: 100,
    inv: { wood: 0, stone: 0, berry: 0, fiber: 0, meat: 0 },
    hasSpear: false, swingT: 0, hurtT: 0, speed: 205,
  };
}

export function makeWolf(x, y) {
  return { kind: 'wolf', x, y, hp: 3, state: 'roam', tx: x, ty: y, retarget: 0, atkCd: 0, howled: false };
}
export function makeWisp(x, y) {
  return { kind: 'wisp', x, y, hp: 1, state: 'drift', tx: x, ty: y, retarget: 0, atkCd: 0, bob: Math.random() * 6.28 };
}

export function nearestFire(G, x, y, radius) {
  for (const s of G.structures) {
    if (s.kind === 'campfire' && s.lit && dist(s.x, s.y, x, y) < radius) return s;
  }
  return null;
}

function moveBlocked(G, x, y, r) {
  if (x < 30 || y < 30 || x > WORLD.w - 30 || y > WORLD.h - 30) return true;
  if (isWater(x, y)) return true;
  return solidAt(G.world.resources, G.structures, x, y, r);
}

export function updatePlayer(G, dt, mv) {
  const p = G.player;
  p.moving = mv.x !== 0 || mv.y !== 0;
  if (p.moving) {
    p.facing = Math.atan2(mv.y, mv.x);
    const nx = p.x + mv.x * p.speed * dt;
    const ny = p.y + mv.y * p.speed * dt;
    if (!moveBlocked(G, nx, p.y, PLAYER_R)) p.x = nx;
    if (!moveBlocked(G, p.x, ny, PLAYER_R)) p.y = ny;
  }
  p.x = clamp(p.x, 30, WORLD.w - 30);
  p.y = clamp(p.y, 30, WORLD.h - 30);
  if (p.swingT > 0) p.swingT -= dt;
  if (p.hurtT > 0) p.hurtT -= dt;

  // Hunger drains; faster at night. Starving drains health.
  const phase = phaseOf(G.tod);
  p.hunger -= dt * (phase === 'night' ? 1.5 : 0.9);
  if (p.hunger <= 0) { p.hunger = 0; p.hp -= dt * 2.2; }
  // A lit campfire nearby slowly heals and steadies you.
  if (nearestFire(G, p.x, p.y, 150)) {
    p.hp = Math.min(p.maxHp, p.hp + dt * 2.5);
    p.hunger = Math.max(p.hunger, Math.min(100, p.hunger + dt * 0.4));
  }
  if (p.hp <= 0) { p.hp = 0; G.over = true; }
}

// One swing: hits every enemy in range in front of the player.
export function playerAttack(G) {
  const p = G.player;
  if (p.swingT > 0) return;
  p.swingT = 0.38;
  const range = p.hasSpear ? ATTACK_RANGE_SPEAR : ATTACK_RANGE;
  const dmg = p.hasSpear ? 2 : 1;
  let hitAny = false;
  for (const e of G.enemies) {
    const d = dist(p.x, p.y, e.x, e.y);
    if (d > range + 20) continue;
    const ang = Math.atan2(e.y - p.y, e.x - p.x);
    let diff = Math.abs(ang - p.facing);
    if (diff > Math.PI) diff = 2 * Math.PI - diff;
    if (diff > 1.25) continue;
    e.hp -= dmg;
    const kb = 90;
    e.x += Math.cos(ang) * kb * 0.2; e.y += Math.sin(ang) * kb * 0.2;
    G.floaters.push({ x: e.x, y: e.y - 26, text: `-${dmg}`, t: 0, life: 0.8, color: '#ff9a8a' });
    hitAny = true;
    if (e.hp <= 0) {
      G.stats.kills += 1;
      G.toast(e.kind === 'wolf' ? 'Wolf driven off!' : 'Wisp scattered!');
      if (e.kind === 'wolf') { p.inv.meat = (p.inv.meat || 0) + 1; G.toast('Wolf driven off! +1 meat'); }
    }
  }
  if (hitAny) sfx.hit();
}

function hurtPlayer(G, e, dmg) {
  const p = G.player;
  if (p.hurtT > 0 || G.over) return;
  p.hurtT = 0.9;
  p.hp -= dmg;
  p.hunger = Math.max(0, p.hunger - 2);
  G.floaters.push({ x: p.x, y: p.y - 34, text: `-${dmg}`, t: 0, life: 0.9, color: '#ff6a5a' });
  G.toast(e.kind === 'wolf' ? 'A wolf bit you!' : 'A wisp chilled you to the bone!');
  sfx.hurt();
  if (p.hp <= 0) { p.hp = 0; G.over = true; }
}

function updateEnemy(G, e, dt) {
  const p = G.player;
  const phase = phaseOf(G.tod);
  const d = dist(e.x, e.y, p.x, p.y);
  const fire = nearestFire(G, e.x, e.y, 190);
  if (e.atkCd > 0) e.atkCd -= dt;
  if (e.retarget > 0) e.retarget -= dt;

  if (e.kind === 'wolf') {
    const night = phase === 'night' || phase === 'dusk';
    if (fire) { // wolves will not step into firelight
      const away = Math.atan2(e.y - fire.y, e.x - fire.x);
      e.x += Math.cos(away) * 120 * dt;
      e.y += Math.sin(away) * 120 * dt;
      e.state = 'wary';
      return;
    }
    if (night) e.state = 'hunt';
    else if (d < 170 && !p.hasSpear) e.state = 'hunt';
    else if (d < 130 && p.hasSpear) e.state = 'flee';
    else e.state = 'roam';

    if (e.state === 'hunt') {
      const sp = night ? 168 : 150;
      const a = Math.atan2(p.y - e.y, p.x - e.x);
      e.x += Math.cos(a) * sp * dt;
      e.y += Math.sin(a) * sp * dt;
      if (d < 34 && e.atkCd <= 0) { e.atkCd = 1.1; hurtPlayer(G, e, 9); }
    } else if (e.state === 'flee') {
      const a = Math.atan2(e.y - p.y, e.x - p.x);
      e.x += Math.cos(a) * 190 * dt;
      e.y += Math.sin(a) * 190 * dt;
    } else {
      if (e.retarget <= 0) {
        e.retarget = 2 + Math.random() * 3;
        const a = Math.random() * Math.PI * 2;
        e.tx = clamp(e.x + Math.cos(a) * 220, 40, WORLD.w - 40);
        e.ty = clamp(e.y + Math.sin(a) * 220, 40, WORLD.h - 40);
      }
      const a = Math.atan2(e.ty - e.y, e.tx - e.x);
      const dd = dist(e.x, e.y, e.tx, e.ty);
      if (dd > 12) { e.x += Math.cos(a) * 62 * dt; e.y += Math.sin(a) * 62 * dt; }
    }
  } else { // wisp: night only, drifts at the player, repelled by fire
    if (phase !== 'night' && phase !== 'dusk') { e.hp = 0; return; }
    if (fire) {
      const a = Math.atan2(e.y - fire.y, e.x - fire.x);
      e.x += Math.cos(a) * 90 * dt; e.y += Math.sin(a) * 90 * dt;
      e.state = 'repelled';
      return;
    }
    e.state = 'drift';
    const a = Math.atan2(p.y - e.y, p.x - e.x);
    const sp = 82 + Math.sin(e.bob += dt * 2) * 22;
    e.x += Math.cos(a) * sp * dt;
    e.y += Math.sin(a) * sp * dt;
    if (d < 30 && e.atkCd <= 0) { e.atkCd = 1.4; hurtPlayer(G, e, 5); }
  }
  e.x = clamp(e.x, 30, WORLD.w - 30);
  e.y = clamp(e.y, 30, WORLD.h - 30);
}

// Night spawns: wolves gather, wisps rise. Day keeps the world calmer.
export function updateEnemies(G, dt) {
  const phase = phaseOf(G.tod);
  const wolves = G.enemies.filter((e) => e.kind === 'wolf').length;
  const wisps = G.enemies.filter((e) => e.kind === 'wisp').length;
  if (phase === 'night') {
    const wantWolves = Math.min(2 + G.day, 5);
    if (wolves < wantWolves && Math.random() < dt * 0.5) {
      const a = Math.random() * Math.PI * 2;
      const r = 420 + Math.random() * 200;
      const x = clamp(G.player.x + Math.cos(a) * r, 40, WORLD.w - 40);
      const y = clamp(G.player.y + Math.sin(a) * r, 40, WORLD.h - 40);
      if (!isWater(x, y)) { G.enemies.push(makeWolf(x, y)); if (!G.howled) { G.howled = true; sfx.howl(); } }
    }
    if (wisps < 2 + Math.min(G.day, 3) && Math.random() < dt * 0.35) {
      const a = Math.random() * Math.PI * 2;
      G.enemies.push(makeWisp(clamp(G.player.x + Math.cos(a) * 380, 40, WORLD.w - 40), clamp(G.player.y + Math.sin(a) * 380, 40, WORLD.h - 40)));
    }
  } else if (phase === 'day' && wolves < 1 && Math.random() < dt * 0.12) {
    const a = Math.random() * Math.PI * 2;
    G.enemies.push(makeWolf(clamp(G.player.x + Math.cos(a) * 500, 40, WORLD.w - 40), clamp(G.player.y + Math.sin(a) * 500, 40, WORLD.h - 40)));
  }
  for (const e of G.enemies) updateEnemy(G, e, dt);
  G.enemies = G.enemies.filter((e) => e.hp > 0);
}
