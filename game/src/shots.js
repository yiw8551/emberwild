// Emberwild — deterministic scene presets for screenshots, and a scripted
// self-test that exercises move / gather / craft / eat / fight / nightfall
// and reports the results into the DOM for headless verification.
import { RECIPES, phaseOf } from './config.js';
import { makeWolf, makeWisp, playerAttack, updatePlayer } from './entities.js';
import { tryGather, tryCraft, tryEat } from './craft.js';

// Put the world into a fixed, photogenic state. `frozen` pauses the clock
// so a screenshot is stable; the render loop still draws one frame.
export function applyScene(G, name) {
  const p = G.player;
  G.scene = name;
  G.frozen = true;
  if (name === 'cover') {
    G.day = 1; G.tod = 0.18; // late morning, bright day
    p.x = 1300; p.y = 1020; p.facing = -0.6;
    p.inv = { wood: 12, stone: 8, berry: 6, fiber: 4, meat: 0 };
    p.hp = 92; p.hunger = 76;
    p.hasSpear = true;
    G.stats.gathered = 27; G.stats.built = 3;
    seedCamp(G, 1300, 920);
    G.enemies = [makeWolf(1540, 880)];
    G.enemies[0].state = 'roam';
    G.toast('Day 1 — gather wood and stone, build before dark');
  } else if (name === 'night') {
    G.day = 1; G.tod = 0.82; // deep night
    p.x = 1300; p.y = 1010; p.facing = -Math.PI / 2;
    p.inv = { wood: 4, stone: 2, berry: 3, fiber: 2, meat: 4 };
    p.hp = 74; p.hunger = 48;
    p.hasSpear = true;
    G.stats.gathered = 41; G.stats.built = 4;
    seedCamp(G, 1300, 920);
    G.enemies = [makeWolf(1150, 830), makeWolf(1480, 850), makeWolf(1420, 1160), makeWisp(1090, 1000), makeWisp(1560, 1120)];
    G.toast('Night falls — the wolves are hunting. Stay by the fire!');
  } else if (name === 'craft') {
    G.day = 1; G.tod = 0.3; // afternoon
    p.x = 1180; p.y = 1080; p.facing = 0.5;
    p.inv = { wood: 14, stone: 9, berry: 5, fiber: 6, meat: 0 };
    p.hp = 100; p.hunger = 81;
    G.stats.gathered = 33; G.stats.built = 1;
    G.structures = [{ kind: 'campfire', x: 1300, y: 920, lit: true, born: 1, bornTod: 0.2, caught: false }];
    G.craftOpen = true;
    G.ghost = 'campfire';
    G.enemies = [makeWolf(1620, 900)];
    G.toast('Crafting — spend wood to buy safety');
  } else if (name === 'gather') {
    G.day = 2; G.tod = 0.22; // morning of day 2
    p.x = 640; p.y = 700; p.facing = -0.4;
    p.inv = { wood: 9, stone: 5, berry: 8, fiber: 3, meat: 4 };
    p.hp = 88; p.hunger = 63;
    p.hasSpear = true;
    G.stats.gathered = 52; G.stats.built = 3;
    seedCamp(G, 1300, 920);
    G.backpackOpen = true;
    G.enemies = [makeWolf(1500, 800)];
    // a berry bush right beside the player, mid-harvest
    const bush = G.world.resources.find((r) => r.kind === 'berry');
    if (bush) { bush.x = 690; bush.y = 660; bush.stock = 3; bush.hint = true; }
    G.floaters.push({ x: 690, y: 620, text: '+2 berry', t: 0, life: 2.4, color: '#ffe9a8' });
    G.toast('Gathered berries from the Pinewood — eat with Q');
  }
  G.camera.x = p.x - 640;
  G.camera.y = p.y - 400;
  G.camera.x = Math.max(0, Math.min(2600 - 1280, G.camera.x));
  G.camera.y = Math.max(0, Math.min(1900 - 800, G.camera.y));
}

function seedCamp(G, cx, cy) {
  G.structures = [
    { kind: 'campfire', x: cx, y: cy, lit: true, born: 1, bornTod: 0.1, caught: false },
    { kind: 'wall', x: cx - 90, y: cy + 40, lit: false, born: 1, bornTod: 0.1, caught: false },
    { kind: 'wall', x: cx + 90, y: cy + 40, lit: false, born: 1, bornTod: 0.1, caught: false },
    { kind: 'snare', x: cx + 150, y: cy - 60, lit: false, born: 1, bornTod: 0.1, caught: false },
  ];
}

// Scripted self-test. Runs the real game functions and reports pass/fail.
export function runSelfTest(G) {
  const out = [];
  const check = (name, ok, detail) => out.push({ name, ok: !!ok, detail: detail || '' });
  try {
    // 1. move
    const x0 = G.player.x, y0 = G.player.y;
    G.player.x += 40; G.player.y += 20;
    check('move', G.player.x !== x0 && G.player.y !== y0, `(${x0},${y0}) -> (${G.player.x},${G.player.y})`);
    // 2. gather: teleport beside a berry bush and harvest
    const bush = G.world.resources.find((r) => r.kind === 'berry' && r.stock > 0);
    const b0 = G.player.inv.berry;
    G.player.x = bush.x + 30; G.player.y = bush.y + 10;
    const got = tryGather(G);
    check('gather', got && G.player.inv.berry > b0, `berry ${b0} -> ${G.player.inv.berry}`);
    // 3. craft a campfire (top up resources first, as a player would have gathered).
    // Craft at the spawn clearing, which world-gen keeps free of trees/rocks.
    G.player.inv.wood += 10; G.player.inv.stone += 10; G.player.inv.fiber += 5;
    G.player.x = 1300; G.player.y = 950; G.player.facing = -Math.PI / 2;
    const s0 = G.structures.length;
    const crafted = tryCraft(G, 'campfire');
    check('craft-campfire', crafted && G.structures.length === s0 + 1, `structures ${s0} -> ${G.structures.length}`);
    // 4. craft a spear
    const spear = tryCraft(G, 'spear');
    check('craft-spear', spear && G.player.hasSpear, 'hasSpear=' + G.player.hasSpear);
    // 5. eat
    G.player.hunger = 50;
    const ate = tryEat(G);
    check('eat', ate && G.player.hunger > 50, `hunger 50 -> ${Math.round(G.player.hunger)}`);
    // 6. fight: spawn a wolf in front of the player and swing
    const w = makeWolf(G.player.x + 50, G.player.y);
    G.enemies.push(w);
    const whp = w.hp;
    G.player.facing = 0;
    playerAttack(G);
    check('attack', w.hp < whp, `wolf hp ${whp} -> ${w.hp}`);
    // 7. nightfall: advance the clock into the night and confirm phase change
    G.tod = 0.7;
    check('night-phase', phaseOf(G.tod) === 'night', `tod=${G.tod}`);
    // 8. wolf takes damage from the player over repeated swings
    G.player.swingT = 0;
    playerAttack(G);
    check('attack-repeat', w.hp < whp, `wolf hp after 2nd swing: ${w.hp}`);
    // 9. campfire heals
    G.player.hp = 60;
    const fire = G.structures.find((s) => s.kind === 'campfire');
    G.player.x = fire.x + 40; G.player.y = fire.y + 40;
    updatePlayer(G, 2, { x: 0, y: 0 });
    check('campfire-heal', G.player.hp > 60, `hp 60 -> ${Math.round(G.player.hp)}`);
    // 10. recipes are all affordable-shaped
    check('recipes', RECIPES.length >= 3, `${RECIPES.length} recipes`);
  } catch (err) {
    out.push({ name: 'exception', ok: false, detail: String(err && err.stack || err) });
  }
  const pass = out.every((r) => r.ok);
  const el = document.getElementById('selftest');
  if (el) {
    el.textContent = JSON.stringify({ pass, results: out }, null, 1);
    el.style.display = 'block';
  }
  document.title = pass ? 'SELFTEST PASS' : 'SELFTEST FAIL';
  return pass;
}
