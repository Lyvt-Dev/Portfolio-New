// Schritt-Geräusche, direkt im Browser erzeugt (keine Audiodateien).
// Browser spielen ohne vorherigen Klick meist keinen Ton ab: dann bleibt es einfach still.

const AC = window.AudioContext || window.webkitAudioContext;
let ctx = null, noise = null, out = null;

function init() {
  if (ctx || !AC) return;
  try { ctx = new AC(); } catch { return; }
  // 0,4 s Rauschen, wird für jeden Schritt neu gefiltert
  noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.4), ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  out = ctx.createDynamicsCompressor();
  out.threshold.value = -18;
  out.connect(ctx.destination);
  ctx.resume().catch(() => {});
}

init();
// Klickt/tippt jemand während er noch läuft, sind die restlichen Schritte hörbar
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => ctx?.resume().catch(() => {}), { once: true, capture: true });

// Für andere Module (Musik): AudioContext, sobald der Browser Ton erlaubt
export function audio() { return ctx && ctx.state === 'running' ? ctx : null; }

// Im Klick-Handler aufrufen: dann darf der Browser Ton abspielen
export function unlock() {
  init();
  ctx?.resume().catch(() => {});
}

// pan: -1 links … 1 rechts, gain: Lautstärke 0…1
export function step(pan = 0, gain = 1) {
  if (!ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime + 0.005;
  const v = gain * (0.85 + Math.random() * 0.3);
  const p = ctx.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, pan));
  p.connect(out);

  // Absatz: kurzer dumpfer Schlag
  const o = ctx.createOscillator(), og = ctx.createGain();
  const f = 95 + Math.random() * 25;
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(f * 0.45, t + 0.09);
  og.gain.setValueAtTime(0, t);
  og.gain.linearRampToValueAtTime(0.55 * v, t + 0.004);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
  o.connect(og).connect(p);
  o.start(t);
  o.stop(t + 0.12);

  // Sohle: gefiltertes Rauschen, erst Absatz-Klick, dann kurzes Abrollen
  for (const [delay, freq, q, peak, len] of [
    [0, 1400 + Math.random() * 500, 1.1, 0.5, 0.05],
    [0.035 + Math.random() * 0.015, 700 + Math.random() * 300, 0.8, 0.22, 0.09],
  ]) {
    const s = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise;
    s.playbackRate.value = 0.9 + Math.random() * 0.2;
    bp.type = 'bandpass';
    bp.frequency.value = freq;
    bp.Q.value = q;
    const t0 = t + delay;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(peak * v, t0 + 0.003);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + len);
    s.connect(bp).connect(g).connect(p);
    s.start(t0, Math.random() * 0.25);
    s.stop(t0 + len + 0.02);
  }
}

// Sprech-Blip (wie in Spielen ohne Sprachausgabe): kurzer weicher Ton pro Silbe
export function blip(pitch = 1, gain = 1) {
  if (!ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime + 0.005;
  const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
  const f = 190 * pitch;
  o.type = 'triangle';
  o.frequency.setValueAtTime(f * 1.06, t);
  o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
  o2.type = 'sine';
  o2.frequency.value = f * 2.01;
  lp.type = 'lowpass';
  lp.frequency.value = 1800;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.16 * gain, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
  o.connect(lp); o2.connect(lp); lp.connect(g).connect(out);
  o.start(t); o2.start(t);
  o.stop(t + 0.09); o2.stop(t + 0.09);
}

// Tastenanschlag: kurzer, heller Klick
export function key(gain = 1) {
  if (!ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime + 0.003;
  const v = gain * (0.7 + Math.random() * 0.5);
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise;
  s.playbackRate.value = 1.4 + Math.random() * 0.4;
  f.type = 'bandpass'; f.frequency.value = 3200 + Math.random() * 1600; f.Q.value = 1.6;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.12 * v, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
  s.connect(f).connect(g).connect(out);
  s.start(t, Math.random() * 0.3);
  s.stop(t + 0.04);
  const o = ctx.createOscillator(), og = ctx.createGain();
  o.frequency.value = 180 + Math.random() * 60;
  og.gain.setValueAtTime(0.04 * v, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
  o.connect(og).connect(out);
  o.start(t); o.stop(t + 0.04);
}
