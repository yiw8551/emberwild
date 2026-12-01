// Emberwild — tiny procedural sound effects (WebAudio, no assets).
// All sounds are synthesized; nothing is loaded from the network.
let ctx = null;
let muted = false;

export function ensureAudio() {
  try {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
  } catch { /* audio is optional */ }
}

export function toggleMute() { muted = !muted; return muted; }

function tone(freq, dur, type, vol, slideTo) {
  if (!ctx || muted) return;
  try {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    g.gain.setValueAtTime(vol || 0.08, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + dur + 0.02);
  } catch { /* ignore */ }
}

function noiseBurst(dur, vol, low) {
  if (!ctx || muted) return;
  try {
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = low || 1200;
    const g = ctx.createGain();
    g.gain.value = vol || 0.12;
    src.connect(f).connect(g).connect(ctx.destination);
    src.start();
  } catch { /* ignore */ }
}

export const sfx = {
  chop() { noiseBurst(0.09, 0.14, 900); tone(180, 0.08, 'triangle', 0.06, 90); },
  pickup() { tone(660, 0.09, 'sine', 0.07, 990); },
  craft() { tone(392, 0.12, 'triangle', 0.08); setTimeout(() => tone(523, 0.14, 'triangle', 0.08), 90); },
  eat() { tone(300, 0.1, 'sine', 0.07, 520); },
  hurt() { tone(220, 0.22, 'sawtooth', 0.09, 110); },
  hit() { noiseBurst(0.07, 0.12, 1600); },
  howl() { tone(620, 0.9, 'sine', 0.045, 940); setTimeout(() => tone(940, 0.7, 'sine', 0.035, 700), 500); },
  fire() { noiseBurst(0.25, 0.05, 500); },
  denied() { tone(160, 0.15, 'square', 0.05, 120); },
  dawn() { tone(523, 0.3, 'sine', 0.06, 784); },
};
