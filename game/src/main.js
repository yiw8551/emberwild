// Emberwild — boot, game loop, HUD and overlays.
// A top-down survival game: gather by day, build before dark, survive the
// wolves and wisps that own the night. Original code, written for the
// make.fun best-survival-game bounty.
import { WORLD, VIEW, DAY_LENGTH_S, RECIPES, ZONE_NAMES, zoneAt, phaseOf, clockLabel } from './config.js';
import { clamp } from './random.js';
import { genWorld } from './world.js';
import { createInput, moveVector } from './input.js';
import { makePlayer, updatePlayer, updateEnemies, playerAttack } from './entities.js';
import { tryGather, tryCraft, tryEat, dawnUpkeep, nearestResource } from './craft.js';
import { render } from './render.js';
import { applyScene, runSelfTest } from './shots.js';
import { ensureAudio, sfx, toggleMute } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const sceneName = params.get('scene');
const selftest = params.get('selftest') === '1';

// ---- state ----
const G = {
  seed: 1337,
  day: 1,
  tod: 0.12, // mid-morning of day 1
  world: null,
  player: null,
  enemies: [],
  structures: [],
  floaters: [],
  camera: { x: 0, y: 0 },
  weather: { rain: 0, nextChange: 20 },
  stats: { gathered: 0, built: 0, kills: 0, eaten: 0 },
  over: false,
  started: false,
  frozen: false,
  scene: null,
  craftOpen: false,
  backpackOpen: false,
  ghost: null,
  toastT: 0,
  toastText: '',
  lastPhase: 'day',
  howled: false,
  elapsed: 0,
};

G.world = genWorld(G.seed);
G.player = makePlayer(G.world.spawn);
G.camera.x = clamp(G.player.x - VIEW.w / 2, 0, WORLD.w - VIEW.w);
G.camera.y = clamp(G.player.y - VIEW.h / 2, 0, WORLD.h - VIEW.h);

const input = createInput(canvas);

G.toast = (text) => {
  G.toastText = text;
  G.toastT = 3.2;
  const el = document.getElementById('toast');
  el.textContent = text;
  el.classList.add('show');
};

// ---- HUD ----
const $ = (id) => document.getElementById(id);
const hpFill = $('hp-fill'), hpText = $('hp-text');
const huFill = $('hu-fill'), huText = $('hu-text');
const clockEl = $('clock'), phaseEl = $('phase'), zoneEl = $('zone');
const invEl = $('inventory'), countsEl = $('counts'), objEl = $('objective');
const craftBar = $('craftbar'), backpackEl = $('backpack');

function buildCraftBar() {
  craftBar.innerHTML = '';
  for (const r of RECIPES) {
    const b = document.createElement('button');
    b.className = 'craft-btn';
    b.dataset.recipe = r.id;
    b.innerHTML = `<b>[${r.key}] ${r.name}</b><span>${Object.entries(r.cost).map(([k, v]) => `${v} ${k}`).join(' + ')}</span><i>${r.desc}</i>`;
    b.addEventListener('click', () => { ensureAudio(); tryCraft(G, r.id); });
    craftBar.appendChild(b);
  }
}

function updateHUD() {
  const p = G.player;
  hpFill.style.width = `${p.hp}%`;
  hpText.textContent = `HP ${Math.ceil(p.hp)} / 100`;
  huFill.style.width = `${p.hunger}%`;
  huText.textContent = `FOOD ${Math.ceil(p.hunger)} / 100`;
  hpFill.className = p.hp < 30 ? 'fill low' : 'fill';
  huFill.className = p.hunger < 25 ? 'fill low' : 'fill';
  clockEl.textContent = clockLabel(G.day, G.tod);
  const phase = phaseOf(G.tod);
  phaseEl.textContent = phase === 'day' ? 'DAYTIME — gather & build' : phase === 'night' ? 'NIGHT — stay by the fire!' : phase === 'dusk' ? 'DUSK — night is coming' : 'DAWN — a new day';
  phaseEl.className = 'phase ' + phase;
  zoneEl.textContent = ZONE_NAMES[zoneAt(p.x, p.y)];
  const inv = p.inv;
  invEl.innerHTML =
    `<span class="chip wood">WOOD ${inv.wood}</span>` +
    `<span class="chip stone">STONE ${inv.stone}</span>` +
    `<span class="chip berry">BERRY ${inv.berry}</span>` +
    `<span class="chip fiber">FIBER ${inv.fiber}</span>` +
    `<span class="chip meat">MEAT ${inv.meat}</span>` +
    (p.hasSpear ? '<span class="chip spear">SPEAR ✓</span>' : '');
  countsEl.textContent = `Gathered ${G.stats.gathered} · Built ${G.stats.built} · Foes driven off ${G.stats.kills} · Eaten ${G.stats.eaten}`;
  const fires = G.structures.filter((s) => s.kind === 'campfire').length;
  objEl.textContent = fires === 0
    ? 'Objective: gather 5 wood + 3 stone, press 1 to build a Campfire before dark'
    : phase === 'night'
      ? 'Objective: survive the night — keep the fire between you and the wolves'
      : 'Objective: gather, craft, and be ready for nightfall';
  // backpack panel
  if (G.backpackOpen) {
    backpackEl.style.display = 'block';
    backpackEl.innerHTML = `<h3>Backpack — Ash</h3>` +
      Object.entries(inv).map(([k, v]) => `<div class="bp-row"><span>${k.toUpperCase()}</span><b>${v}</b></div>`).join('') +
      `<div class="bp-row"><span>SPEAR</span><b>${p.hasSpear ? 'carried' : '—'}</b></div>` +
      `<p class="bp-hint">Press Q to eat · B to close</p>`;
  } else {
    backpackEl.style.display = 'none';
  }
  // craft panel highlight
  craftBar.classList.toggle('open', G.craftOpen);
  for (const b of craftBar.children) {
    const r = RECIPES.find((x) => x.id === b.dataset.recipe);
    const afford = Object.entries(r.cost).every(([k, v]) => (inv[k] || 0) >= v);
    b.classList.toggle('afford', afford);
    b.classList.toggle('ghosted', G.ghost === r.id);
  }
  // nearest-resource hint ring
  for (const r of G.world.resources) r.hint = false;
  const near = nearestResource(G);
  if (near && G.started && !G.over) near.hint = true;
}

// ---- overlays ----
function showStart() {
  $('start').style.display = 'flex';
  $('gameover').style.display = 'none';
}
function showGameOver() {
  const go = $('gameover');
  go.style.display = 'flex';
  $('go-stats').textContent = `You survived ${G.day - 1} night${G.day - 1 === 1 ? '' : 's'} · gathered ${G.stats.gathered} · built ${G.stats.built} · drove off ${G.stats.kills} foes`;
}
function startGame() {
  if (G.started) return;
  G.started = true;
  ensureAudio();
  $('start').style.display = 'none';
  G.toast('Day 1 — gather wood and stone, build a campfire before dark');
  sfx.dawn();
}

$('start').addEventListener('click', startGame);
$('again').addEventListener('click', () => location.reload());
document.addEventListener('keydown', (e) => {
  if (!G.started && (e.key === 'Enter' || e.key === ' ')) startGame();
  if (G.over && (e.key === 'r' || e.key === 'R')) location.reload();
});

// ---- main loop ----
let last = performance.now();
function frame(now) {
  const rawDt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const dt = G.frozen ? 0 : rawDt;

  if (G.started && !G.over && !G.frozen) {
    G.elapsed += dt;
    // clock
    const prevTod = G.tod;
    G.tod += dt / DAY_LENGTH_S;
    if (G.tod >= 1) {
      G.tod -= 1;
      G.day += 1;
      dawnUpkeep(G);
      G.toast(`Dawn of Day ${G.day} — you survived the night!`);
      sfx.dawn();
      G.howled = false;
    }
    const phase = phaseOf(G.tod);
    if (phase !== G.lastPhase) {
      if (phase === 'dusk') { G.toast('Dusk — night is coming. Get to your fire!'); sfx.howl(); }
      if (phase === 'night') G.toast('Night falls — wolves hunt, wisps drift. Stay in the light!');
      G.lastPhase = phase;
    }
    // weather drift
    G.weather.nextChange -= dt;
    if (G.weather.nextChange <= 0) {
      G.weather.nextChange = 18 + Math.random() * 25;
      G.weather.rain = Math.random() < 0.3 ? 0.4 + Math.random() * 0.6 : 0;
    }

    // input
    const mv = moveVector(input);
    updatePlayer(G, dt, mv);
    updateEnemies(G, dt);
    if (input.consumePressed('e')) tryGather(G);
    if (input.consumePressed('q')) tryEat(G);
    if (input.consumePressed('b')) G.backpackOpen = !G.backpackOpen;
    if (input.consumePressed('c')) G.craftOpen = !G.craftOpen;
    if (input.consumePressed('m')) { const m = toggleMute(); G.toast(m ? 'Sound off' : 'Sound on'); }
    for (const r of RECIPES) {
      if (input.consumePressed(r.key)) { G.ghost = r.id; tryCraft(G, r.id); }
    }
    const click = input.consumeClick();
    if (click) {
      // attack toward the click
      const wx = click.x + G.camera.x, wy = click.y + G.camera.y;
      G.player.facing = Math.atan2(wy - G.player.y, wx - G.player.x);
      playerAttack(G);
    }
    if (input.consumePressed(' ')) playerAttack(G);

    // camera follows
    G.camera.x = clamp(G.player.x - VIEW.w / 2, 0, WORLD.w - VIEW.w);
    G.camera.y = clamp(G.player.y - VIEW.h / 2, 0, WORLD.h - VIEW.h);
  }

  // floaters age even when frozen (they are part of the scene)
  for (const f of G.floaters) f.t += G.frozen ? 0 : rawDt;
  G.floaters = G.floaters.filter((f) => f.t < f.life);
  if (G.toastT > 0) {
    G.toastT -= rawDt;
    if (G.toastT <= 0) document.getElementById('toast').classList.remove('show');
  }

  render(G, ctx, G.frozen ? 1000 : now);
  updateHUD();
  if (G.over) showGameOver();
  requestAnimationFrame(frame);
}

// ---- boot ----
buildCraftBar();
if (sceneName) {
  // Screenshot mode: skip the start overlay, frozen deterministic scene.
  G.started = true;
  $('start').style.display = 'none';
  applyScene(G, sceneName);
} else {
  showStart();
}
updateHUD();
requestAnimationFrame(frame);

if (selftest) {
  // Let one frame render, then run the scripted checks.
  setTimeout(() => runSelfTest(G), 600);
}
