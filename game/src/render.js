// Emberwild — all canvas drawing: terrain, resources, structures, creatures,
// day/night lighting and weather. The HUD lives in the DOM (index.html).
import { WORLD, VIEW, LAKE, zoneAt, darknessOf, phaseOf } from './config.js';
import { clamp, lerp } from './random.js';

const ZONE_GROUND = {
  forest: '#3d6b35',
  clearing: '#5d8a44',
  hollow: '#7a6a52',
  lakeshore: '#a08b5e',
};

let lightCanvas = null;

function groundColor(x, y, rngPatch) {
  const z = zoneAt(x, y);
  let base = ZONE_GROUND[z];
  if (z === 'lakeshore') return base;
  return base;
}

export function render(G, ctx, now) {
  const cam = G.camera;
  const vw = VIEW.w, vh = VIEW.h;
  ctx.clearRect(0, 0, vw, vh);

  // ---- ground: zone-tinted tiles with a soft checker for texture ----
  const tile = 130;
  const x0 = Math.max(0, Math.floor(cam.x / tile) * tile);
  const y0 = Math.max(0, Math.floor(cam.y / tile) * tile);
  for (let ty = y0; ty < Math.min(WORLD.h, cam.y + vh + tile); ty += tile) {
    for (let tx = x0; tx < Math.min(WORLD.w, cam.x + vw + tile); tx += tile) {
      const z = zoneAt(tx + tile / 2, ty + tile / 2);
      ctx.fillStyle = ZONE_GROUND[z];
      ctx.fillRect(tx - cam.x, ty - cam.y, tile, tile);
      // subtle checker variation
      const alt = ((tx / tile + ty / tile) % 2 === 0);
      ctx.fillStyle = alt ? 'rgba(255,255,255,0.015)' : 'rgba(0,0,0,0.02)';
      ctx.fillRect(tx - cam.x, ty - cam.y, tile, tile);
    }
  }

  // ground patches (grass, flowers, pebbles)
  for (const p of G.world.patches) {
    const sx = p.x - cam.x, sy = p.y - cam.y;
    if (sx < -20 || sy < -20 || sx > vw + 20 || sy > vh + 20) continue;
    if (p.k === 0) { ctx.strokeStyle = 'rgba(20,60,20,0.5)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - 3, sy - 8 * p.s); ctx.moveTo(sx + 3, sy); ctx.lineTo(sx + 5, sy - 7 * p.s); ctx.stroke(); }
    else if (p.k === 1) { ctx.fillStyle = '#e8e36a'; ctx.beginPath(); ctx.arc(sx, sy, 2.4 * p.s, 0, 6.29); ctx.fill(); }
    else if (p.k === 2) { ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.arc(sx, sy, 3 * p.s, 0, 6.29); ctx.fill(); }
    else { ctx.fillStyle = '#c96a7a'; ctx.beginPath(); ctx.arc(sx, sy, 2 * p.s, 0, 6.29); ctx.fill(); }
  }

  // ---- lake ----
  ctx.fillStyle = '#2f6f9e';
  ctx.fillRect(LAKE.x - cam.x, LAKE.y - cam.y, LAKE.w, LAKE.h);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    const yy = LAKE.y + 90 + i * 170 + Math.sin(now * 0.001 + i * 2) * 6;
    ctx.beginPath();
    ctx.moveTo(LAKE.x + 40 - cam.x, yy - cam.y);
    ctx.quadraticCurveTo(LAKE.x + 200 - cam.x, yy - 14 - cam.y, LAKE.x + 380 - cam.x, yy - cam.y);
    ctx.stroke();
  }
  ctx.fillStyle = '#c9b078';
  ctx.fillRect(LAKE.x - 26 - cam.x, LAKE.y - 10 - cam.y, 26, LAKE.h + 20);

  const inView = (x, y, m) => x > cam.x - m && x < cam.x + vw + m && y > cam.y - m && y < cam.y + vh + m;

  // ---- resources (sorted by y so nearer ones overlap correctly) ----
  const drawables = [];
  for (const r of G.world.resources) if (inView(r.x, r.y, 80)) drawables.push({ y: r.y, f: () => drawResource(ctx, r, cam, now) });
  for (const s of G.structures) if (inView(s.x, s.y, 90)) drawables.push({ y: s.y, f: () => drawStructure(ctx, s, cam, now) });
  for (const e of G.enemies) if (inView(e.x, e.y, 60)) drawables.push({ y: e.y, f: () => drawEnemy(ctx, e, cam, now) });
  drawables.push({ y: G.player.y, f: () => drawPlayer(ctx, G, cam, now) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.f();

  // ---- floating combat/gather text ----
  ctx.textAlign = 'center';
  ctx.font = 'bold 15px sans-serif';
  for (const f of G.floaters) {
    const a = 1 - f.t / f.life;
    ctx.globalAlpha = a;
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x - cam.x, f.y - cam.y - f.t * 34);
  }
  ctx.globalAlpha = 1;

  // ---- day/night lighting ----
  const dark = darknessOf(G.tod) + (G.weather.rain > 0 ? 0.1 : 0);
  if (dark > 0.03) {
    if (!lightCanvas) { lightCanvas = document.createElement('canvas'); lightCanvas.width = VIEW.w; lightCanvas.height = VIEW.h; }
    const lc = lightCanvas.getContext('2d');
    lc.clearRect(0, 0, VIEW.w, VIEW.h);
    lc.fillStyle = `rgba(8,12,34,${dark})`;
    lc.fillRect(0, 0, VIEW.w, VIEW.h);
    lc.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r, a) => {
      const g = lc.createRadialGradient(x, y, 10, x, y, r);
      g.addColorStop(0, `rgba(0,0,0,${a})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lc.fillStyle = g;
      lc.beginPath(); lc.arc(x, y, r, 0, 6.29); lc.fill();
    };
    // the survivor always carries a little light
    hole(G.player.x - cam.x, G.player.y - cam.y, 150, 0.85);
    for (const s of G.structures) {
      if (s.kind === 'campfire' && s.lit) {
        const fl = 1 + Math.sin(now * 0.012) * 0.08;
        hole(s.x - cam.x, s.y - cam.y, 265 * fl, 0.96);
      }
    }
    lc.globalCompositeOperation = 'source-over';
    ctx.drawImage(lightCanvas, 0, 0);
    // warm glow around fires at night
    for (const s of G.structures) {
      if (s.kind === 'campfire' && s.lit) {
        const fl = 1 + Math.sin(now * 0.012) * 0.06;
        const g = ctx.createRadialGradient(s.x - cam.x, s.y - cam.y, 8, s.x - cam.x, s.y - cam.y, 200 * fl);
        g.addColorStop(0, 'rgba(255,170,60,0.20)');
        g.addColorStop(1, 'rgba(255,170,60,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(s.x - cam.x, s.y - cam.y, 200 * fl, 0, 6.29); ctx.fill();
      }
    }
  }

  // fireflies at night in the forest
  const phase = phaseOf(G.tod);
  if (phase === 'night' || phase === 'dusk') {
    for (const f of G.world.fireflies) {
      const sx = f.x + Math.sin(now * 0.001 * f.s + f.p) * 24 - cam.x;
      const sy = f.y + Math.cos(now * 0.0013 * f.s + f.p) * 18 - cam.y;
      if (sx < 0 || sy < 0 || sx > vw || sy > vh) continue;
      const a = 0.35 + 0.35 * Math.sin(now * 0.004 + f.p);
      ctx.fillStyle = `rgba(220,255,120,${Math.max(0, a)})`;
      ctx.beginPath(); ctx.arc(sx, sy, 2.6, 0, 6.29); ctx.fill();
    }
  }

  // rain
  if (G.weather.rain > 0) {
    ctx.strokeStyle = `rgba(180,200,230,${0.35 * G.weather.rain})`;
    ctx.lineWidth = 1;
    for (let i = 0; i < 90; i++) {
      const rx = (i * 137 + now * 0.55) % (vw + 40) - 20;
      const ry = (i * 89 + now * 1.1) % (vh + 40) - 20;
      ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 6, ry + 16); ctx.stroke();
    }
  }

  // soft vignette
  const vg = ctx.createRadialGradient(vw / 2, vh / 2, vh * 0.45, vw / 2, vh / 2, vh * 0.85);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, vw, vh);
}

function drawResource(ctx, r, cam, now) {
  const sx = r.x - cam.x, sy = r.y - cam.y;
  const sway = Math.sin(now * 0.001 + r.sway) * 2;
  if (r.kind === 'tree') {
    if (r.stock <= 0) {
      ctx.fillStyle = '#5a4630'; ctx.fillRect(sx - 9, sy - 8, 18, 12);
      ctx.fillStyle = '#8a6a42'; ctx.beginPath(); ctx.ellipse(sx, sy - 8, 9, 4, 0, 0, 6.29); ctx.fill();
      return;
    }
    ctx.fillStyle = '#4a3220'; ctx.fillRect(sx - 5, sy - 6, 10, 26);
    ctx.fillStyle = '#256b2e';
    ctx.beginPath(); ctx.moveTo(sx + sway - 26, sy - 4); ctx.lineTo(sx + sway, sy - 52); ctx.lineTo(sx + sway + 26, sy - 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2e7d38';
    ctx.beginPath(); ctx.moveTo(sx + sway - 20, sy - 30); ctx.lineTo(sx + sway, sy - 72); ctx.lineTo(sx + sway + 20, sy - 30); ctx.closePath(); ctx.fill();
  } else if (r.kind === 'rock') {
    ctx.fillStyle = '#7d838d';
    ctx.beginPath(); ctx.moveTo(sx - 24, sy + 10); ctx.lineTo(sx - 14, sy - 18); ctx.lineTo(sx + 8, sy - 24); ctx.lineTo(sx + 24, sy - 2); ctx.lineTo(sx + 16, sy + 12); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#9aa0aa';
    ctx.beginPath(); ctx.moveTo(sx - 14, sy - 18); ctx.lineTo(sx + 8, sy - 24); ctx.lineTo(sx + 2, sy - 6); ctx.closePath(); ctx.fill();
    if (r.stock <= 0) { ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(sx - 24, sy - 24, 48, 36); }
  } else if (r.kind === 'berry') {
    ctx.fillStyle = '#2e5b2e';
    ctx.beginPath(); ctx.arc(sx - 10, sy - 4, 16, 0, 6.29); ctx.arc(sx + 10, sy - 6, 15, 0, 6.29); ctx.arc(sx, sy - 14, 15, 0, 6.29); ctx.fill();
    if (r.stock > 0) {
      ctx.fillStyle = '#d23b5e';
      for (let i = 0; i < 7; i++) {
        const a = i * 0.9;
        ctx.beginPath(); ctx.arc(sx + Math.cos(a) * 12, sy - 8 + Math.sin(a) * 9, 3.4, 0, 6.29); ctx.fill();
      }
    }
  } else if (r.kind === 'reed') {
    ctx.strokeStyle = '#6d8a35'; ctx.lineWidth = 3;
    for (let i = -2; i <= 2; i++) {
      const bx = sx + i * 7;
      ctx.beginPath(); ctx.moveTo(bx, sy + 8); ctx.quadraticCurveTo(bx + sway, sy - 18, bx + sway * 1.6, sy - 30 - Math.abs(i) * -2); ctx.stroke();
    }
    ctx.fillStyle = '#8a6a42';
    ctx.beginPath(); ctx.arc(sx, sy - 32, 3, 0, 6.29); ctx.fill();
  } else if (r.kind === 'mushroom') {
    ctx.fillStyle = '#e8dcc0'; ctx.fillRect(sx - 3, sy - 12, 6, 14);
    ctx.fillStyle = '#c96a2a';
    ctx.beginPath(); ctx.arc(sx, sy - 12, 11, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f4e8d0';
    ctx.beginPath(); ctx.arc(sx - 4, sy - 16, 2, 0, 6.29); ctx.arc(sx + 4, sy - 18, 2, 0, 6.29); ctx.fill();
  }
  // "E to gather" hint ring on the nearest harvestable node
  if (r.hint) {
    ctx.strokeStyle = 'rgba(255,233,168,0.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.arc(sx, sy - 8, 34 + Math.sin(now * 0.006) * 3, 0, 6.29); ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawStructure(ctx, s, cam, now) {
  const sx = s.x - cam.x, sy = s.y - cam.y;
  if (s.kind === 'campfire') {
    ctx.fillStyle = '#8a8f98';
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9;
      ctx.beginPath(); ctx.arc(sx + Math.cos(a) * 22, sy + Math.sin(a) * 12, 6, 0, 6.29); ctx.fill();
    }
    ctx.strokeStyle = '#5a3a1e'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(sx - 14, sy - 4); ctx.lineTo(sx + 14, sy + 4); ctx.moveTo(sx + 14, sy - 4); ctx.lineTo(sx - 14, sy + 4); ctx.stroke();
    const fl = 1 + Math.sin(now * 0.02) * 0.15 + Math.sin(now * 0.043) * 0.08;
    ctx.fillStyle = '#ff7a1a';
    ctx.beginPath(); ctx.moveTo(sx - 12, sy - 2); ctx.quadraticCurveTo(sx - 6, sy - 34 * fl, sx, sy - 40 * fl); ctx.quadraticCurveTo(sx + 6, sy - 34 * fl, sx + 12, sy - 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath(); ctx.moveTo(sx - 6, sy - 2); ctx.quadraticCurveTo(sx - 3, sy - 20 * fl, sx, sy - 24 * fl); ctx.quadraticCurveTo(sx + 3, sy - 20 * fl, sx + 6, sy - 2); ctx.closePath(); ctx.fill();
  } else if (s.kind === 'wall') {
    ctx.fillStyle = '#6b4a26';
    for (let i = -2; i <= 2; i++) {
      const bx = sx + i * 11;
      ctx.beginPath(); ctx.moveTo(bx - 5, sy + 12); ctx.lineTo(bx - 5, sy - 22); ctx.lineTo(bx, sy - 30); ctx.lineTo(bx + 5, sy - 22); ctx.lineTo(bx + 5, sy + 12); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#54371c'; ctx.fillRect(sx - 28, sy - 12, 56, 5);
  } else if (s.kind === 'snare') {
    ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(sx - 14, sy + 8); ctx.lineTo(sx - 6, sy - 10); ctx.moveTo(sx + 14, sy + 8); ctx.lineTo(sx + 6, sy - 10); ctx.stroke();
    ctx.strokeStyle = s.caught ? '#4caf50' : '#d8c49a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(sx, sy + 4, 12, 6, 0, 0, 6.29); ctx.stroke();
    if (s.caught) {
      ctx.fillStyle = '#b08954';
      ctx.beginPath(); ctx.ellipse(sx, sy, 12, 7, 0, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#8a6a42'; ctx.beginPath(); ctx.arc(sx + 11, sy - 4, 4, 0, 6.29); ctx.fill();
    }
  }
}

function drawEnemy(ctx, e, cam, now) {
  const sx = e.x - cam.x, sy = e.y - cam.y;
  if (e.kind === 'wolf') {
    const bob = Math.sin(now * 0.008 + e.x) * 2;
    ctx.fillStyle = '#5d6068';
    ctx.beginPath(); ctx.ellipse(sx, sy + bob, 26, 13, 0, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(sx + 22, sy - 6 + bob, 10, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.moveTo(sx + 16, sy - 14 + bob); ctx.lineTo(sx + 19, sy - 24 + bob); ctx.lineTo(sx + 23, sy - 14 + bob); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(sx + 26, sy - 14 + bob); ctx.lineTo(sx + 29, sy - 24 + bob); ctx.lineTo(sx + 32, sy - 13 + bob); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5d6068'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(sx - 24, sy + bob); ctx.quadraticCurveTo(sx - 38, sy - 6 + bob, sx - 30, sy - 16 + bob); ctx.stroke();
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath(); ctx.arc(sx + 25, sy - 8 + bob, 2.2, 0, 6.29); ctx.fill();
    // health pips
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(sx - 14, sy - 34, 28, 4);
    ctx.fillStyle = '#ff5a4a'; ctx.fillRect(sx - 14, sy - 34, 28 * (e.hp / 3), 4);
  } else {
    const glow = 0.6 + 0.4 * Math.sin(now * 0.006 + e.bob);
    const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, 26);
    g.addColorStop(0, `rgba(170,220,255,${0.55 * glow})`);
    g.addColorStop(1, 'rgba(170,220,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(sx, sy, 26, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#cfeaff';
    ctx.beginPath(); ctx.arc(sx, sy, 8 + Math.sin(now * 0.01 + e.bob) * 1.5, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#1a2a4a';
    ctx.beginPath(); ctx.arc(sx - 3, sy - 1, 1.6, 0, 6.29); ctx.arc(sx + 3, sy - 1, 1.6, 0, 6.29); ctx.fill();
  }
}

function drawPlayer(ctx, G, cam, now) {
  const p = G.player;
  const sx = p.x - cam.x, sy = p.y - cam.y;
  const bob = p.moving ? Math.sin(now * 0.02) * 2 : Math.sin(now * 0.003) * 1;
  ctx.save();
  ctx.translate(sx, sy + bob);
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(0, 14 - bob, 15, 5, 0, 0, 6.29); ctx.fill();
  // cloak body
  ctx.fillStyle = p.hurtT > 0 ? '#c94a3a' : '#2e7d6b';
  ctx.beginPath(); ctx.moveTo(-13, 12); ctx.quadraticCurveTo(-15, -8, 0, -12); ctx.quadraticCurveTo(15, -8, 13, 12); ctx.closePath(); ctx.fill();
  // belt
  ctx.fillStyle = '#d8a24a'; ctx.fillRect(-12, 2, 24, 3);
  // hood + face
  ctx.fillStyle = '#256b5c';
  ctx.beginPath(); ctx.arc(0, -14, 10, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#e8c49a';
  ctx.beginPath(); ctx.arc(Math.cos(p.facing) * 3, -13 + Math.sin(p.facing) * 2, 6, 0, 6.29); ctx.fill();
  // spear
  if (p.hasSpear) {
    ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 3;
    const a = p.facing;
    ctx.beginPath(); ctx.moveTo(-Math.cos(a) * 8, -Math.sin(a) * 8 + 2); ctx.lineTo(Math.cos(a) * 30, Math.sin(a) * 30 + 2); ctx.stroke();
    ctx.fillStyle = '#c8ccd4';
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * 30, Math.sin(a) * 30 + 2); ctx.lineTo(Math.cos(a) * 38, Math.sin(a) * 38 + 2); ctx.lineTo(Math.cos(a) * 30 + 4, Math.sin(a) * 30 + 6); ctx.closePath(); ctx.fill();
  }
  // swing arc
  if (p.swingT > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, p.hasSpear ? 52 : 40, p.facing - 1.1, p.facing + 1.1);
    ctx.stroke();
  }
  ctx.restore();
  // name tag so the survivor reads instantly in a screenshot
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(sx - 26, sy - 46, 52, 15);
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText('ASH', sx, sy - 35);
}
