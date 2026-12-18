// Lofi-Loop, komplett im Browser erzeugt (keine Audiodatei, keine Lizenzfragen).
// E-Piano-Akkorde, Bass, Boom-Bap-Drums mit Swing, ab und zu eine Melodie, Vinyl-Knistern, leichtes Leiern.
import { audio } from './steps.js';

const BPM = 76;
const S16 = 60 / BPM / 4;       // Länge einer Sechzehntel
const SWING = 0.2;              // ungerade Sechzehntel etwas später
const VOLUME = 0.32;            // Endlautstärke
const FADE_IN = 14;             // Sekunden bis zur vollen Lautstärke

// Dm9 – G13 – Cmaj9 – Am9 (MIDI), je ein Takt
const CHORDS = [
  { bass: 38, notes: [53, 57, 60, 64] },
  { bass: 43, notes: [53, 59, 64, 69] },
  { bass: 36, notes: [52, 55, 59, 62] },
  { bass: 45, notes: [55, 60, 64, 71] },
];
const MELODY = [72, 74, 76, 79, 81, 84];   // C-Dur-Pentatonik
const KICK = [0, 7, 10], SNARE = [4, 12];

const hz = m => 440 * 2 ** ((m - 69) / 12);

let ctx = null, bus = null, master = null, noise = null, vinyl = null;
let timer = 0, step = 0, nextTime = 0, playing = false;

function build() {
  // Signalweg: bus -> Leiern (modulierte Verzögerung) -> Tiefpass -> master -> Lautsprecher
  master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 3800; lp.Q.value = 0.4;
  lp.connect(master);
  const wow = ctx.createDelay(0.05);
  wow.delayTime.value = 0.012;
  const lfo = ctx.createOscillator(), lfoG = ctx.createGain();
  lfo.frequency.value = 0.45; lfoG.gain.value = 0.0012;
  lfo.connect(lfoG).connect(wow.delayTime); lfo.start();
  wow.connect(lp);
  bus = ctx.createGain();
  bus.connect(wow);

  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  // Vinyl: leises Rauschen + einzelne Knackser, als Schleife
  const len = ctx.sampleRate * 3;
  const vb = ctx.createBuffer(1, len, ctx.sampleRate);
  const v = vb.getChannelData(0);
  for (let i = 0; i < len; i++) {
    v[i] = (Math.random() * 2 - 1) * 0.012;
    if (Math.random() < 0.00025) { const a = (Math.random() * 0.5 + 0.2) * (Math.random() < 0.5 ? -1 : 1); for (let k = 0; k < 30 && i + k < len; k++) v[i + k] += a * Math.exp(-k / 5); }
  }
  vinyl = ctx.createBufferSource();
  vinyl.buffer = vb; vinyl.loop = true;
  const vf = ctx.createBiquadFilter();
  vf.type = 'bandpass'; vf.frequency.value = 2200; vf.Q.value = 0.5;
  const vg = ctx.createGain(); vg.gain.value = 0.55;
  vinyl.connect(vf).connect(vg).connect(master);
  vinyl.start();
}

function env(g, t, peak, a, dur, rel) {
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.setTargetAtTime(peak * 0.55, t + a, dur * 0.4);
  g.gain.setTargetAtTime(0, t + dur, rel);
}

// weiches E-Piano: Sinus + leiser, verstimmter Dreieck, etwas Glocke beim Anschlag
function keys(m, t, dur, vel) {
  const g = ctx.createGain(), f = ctx.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = 1500;
  f.connect(g).connect(bus);
  env(g, t, 0.06 * vel, 0.012, dur, 0.25);
  for (const [type, det, lvl] of [['sine', 0, 1], ['triangle', 6, 0.35], ['sine', -5, 0.5]]) {
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.type = type; o.frequency.value = hz(m); o.detune.value = det; og.gain.value = lvl;
    o.connect(og).connect(f); o.start(t); o.stop(t + dur + 1.2);
  }
  const b = ctx.createOscillator(), bg = ctx.createGain();
  b.frequency.value = hz(m) * 4; bg.gain.setValueAtTime(0.012 * vel, t); bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
  b.connect(bg).connect(bus); b.start(t); b.stop(t + 0.3);
}

function bass(m, t, dur) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.value = hz(m);
  env(g, t, 0.2, 0.02, dur, 0.12);
  o.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.6);
}

function kick(t) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
  g.gain.setValueAtTime(0.55, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
  o.connect(g).connect(bus); o.start(t); o.stop(t + 0.4);
}

function hit(t, type, freq, q, peak, len, rate = 1) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; s.playbackRate.value = rate;
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  s.connect(f).connect(g).connect(bus); s.start(t, Math.random() * 0.5); s.stop(t + len + 0.02);
}

function snare(t) {
  hit(t, 'bandpass', 1800, 0.7, 0.22, 0.18);
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(200, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.08);
  g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
  o.connect(g).connect(bus); o.start(t); o.stop(t + 0.12);
}

function melodyNote(m, t) {
  const o = ctx.createOscillator(), g = ctx.createGain(), d = ctx.createDelay(1), fb = ctx.createGain();
  o.type = 'triangle'; o.frequency.value = hz(m);
  env(g, t, 0.035, 0.03, S16 * 3, 0.3);
  // kleines Echo
  d.delayTime.value = S16 * 3; fb.gain.value = 0.32;
  o.connect(g); g.connect(bus); g.connect(d); d.connect(fb).connect(d); fb.connect(bus);
  o.start(t); o.stop(t + 2.5);
}

function schedule(i, t) {
  const s = i % 16, bar = Math.floor(i / 16), ch = CHORDS[bar % CHORDS.length];
  if (s % 2 === 1) t += S16 * SWING;
  const human = (Math.random() - 0.5) * 0.008;
  t += human;

  if (s === 0) { ch.notes.forEach((n, k) => keys(n, t + k * 0.018, S16 * 7, 1)); bass(ch.bass, t, S16 * 6); }
  if (s === 10) ch.notes.forEach((n, k) => keys(n, t + k * 0.015, S16 * 4, 0.6));
  if (s === 8) bass(ch.bass + 7, t, S16 * 2);
  if (s === 14 && bar % 2 === 1) bass(ch.bass + 12, t, S16);

  // Drums setzen erst ab Takt 2 ein, dann hört es sich an wie ein Intro
  if (bar >= 1) {
    if (KICK.includes(s)) kick(t);
    if (SNARE.includes(s)) snare(t);
    if (s % 2 === 0) hit(t, 'highpass', 7000, 0.6, s % 4 === 0 ? 0.05 : 0.03, 0.04);
    else if (Math.random() < 0.15) hit(t, 'highpass', 7500, 0.6, 0.018, 0.03);
  }
  // Melodie ab Takt 4, nur ab und zu
  if (bar >= 4 && s % 2 === 0 && Math.random() < 0.18) melodyNote(MELODY[Math.floor(Math.random() * MELODY.length)], t);
}

function tick() {
  while (nextTime < ctx.currentTime + 0.15) {
    schedule(step, nextTime);
    step++;
    nextTime += S16;
  }
}

function run() {
  clearInterval(timer);
  nextTime = Math.max(nextTime, ctx.currentTime + 0.05);
  timer = setInterval(tick, 25);
}

// Startet leise und wird langsam lauter. Gibt false zurück, wenn der Browser keinen Ton erlaubt.
export function startMusic(fade = FADE_IN) {
  ctx = ctx || audio();
  if (!ctx) return false;
  if (!master) build();
  playing = true;
  run();
  const g = master.gain, now = ctx.currentTime;
  g.cancelScheduledValues(now);
  g.setValueAtTime(g.value, now);
  // erst ganz leise, dann langsam auf volle Lautstärke
  g.linearRampToValueAtTime(VOLUME * 0.25, now + fade * 0.4);
  g.linearRampToValueAtTime(VOLUME, now + fade);
  return true;
}

export function stopMusic(fade = 1.2) {
  if (!ctx || !master) return;
  playing = false;
  const g = master.gain, now = ctx.currentTime;
  g.cancelScheduledValues(now);
  g.setValueAtTime(g.value, now);
  g.linearRampToValueAtTime(0, now + fade);
  setTimeout(() => { if (!playing) clearInterval(timer); }, fade * 1000 + 50);
}

export const musicPlaying = () => playing;
