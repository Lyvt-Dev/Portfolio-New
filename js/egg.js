// Easteregg: Lyvt steht da, erzählt ein bisschen über sich und gestikuliert dazu.
import * as THREE from '../vendor/three.module.min.js';
import { loadRig } from './rig.js';
import { blip, unlock } from './steps.js';

const MODEL = '/assets/models/Lyvt_R15.bbmodel';
const SKIN = '/assets/skins/Lyvt.png';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ------------------------------------------------------------ Text + Gesten */

// g = Geste während der Zeile (siehe GESTURES)
const LINES = [
  { g: 'wave', de: 'Oh, hey! Du hast das Easteregg gefunden.', en: 'Oh, hey! You found the easter egg.' },
  { g: 'self', de: 'Ich bin Lyvt, Developer und 3D-Modeler aus Deutschland.', en: "I'm Lyvt, a developer and 3D modeler from Germany." },
  { g: 'explain', de: 'Meistens baue ich Sachen rund um Minecraft: Plugins, Server, Clients und Launcher.', en: 'Mostly I build things around Minecraft: plugins, servers, clients and launchers.' },
  { g: 'type', de: 'Geschrieben wird das in Rust, Java, C++, TypeScript oder Kotlin. Je nachdem, was gerade passt.', en: 'I write it in Rust, Java, C++, TypeScript or Kotlin. Whatever fits best.' },
  { g: 'idea', de: 'Gerade arbeite ich an meinem neuesten Projekt.', en: "Right now I'm working on my newest project." },
  { g: 'shrug', de: 'Mehr darf ich dazu noch nicht verraten.', en: "I can't tell you more about it yet." },
  { g: 'proud', de: 'Und das Modell, das hier gerade redet? Hab ich selbst in Blockbench gebaut.', en: 'And the model talking to you right now? I built it myself in Blockbench.' },
  { g: 'open', de: 'Außerdem bin ich Co-Owner vom Coconut Clan.', en: "I'm also co-owner of the Coconut Clan." },
  { g: 'think', de: 'Mein Setup? NixOS mit Hyprland. Natürlich.', en: 'My setup? NixOS with Hyprland. Obviously.' },
  { g: 'wave', de: 'Okay, genug geredet. Schau dich ruhig weiter um!', en: "Okay, enough talking. Feel free to look around!" },
];

// Grad, ZYX wie in Blockbench. "Right" = Modell +x = im Bild links.
// x positiv = Arm nach vorne, z positiv = rechter Arm zur Seite hoch (links: negativ)
const IDLE = {
  LowerTorso: [0, 0, 0], UpperTorso: [0, 0, 0], Head: [0, 0, 0],
  RightUpperArm: [0, 0, 5], RightLowerArm: [8, 0, 0], RightHand: [0, 0, 0],
  LeftUpperArm: [0, 0, -5], LeftLowerArm: [8, 0, 0], LeftHand: [0, 0, 0],
  RightUpperLeg: [0, 0, 1.5], RightLowerLeg: [0, 0, 0], RightFoot: [0, 0, 0],
  LeftUpperLeg: [0, 0, -1.5], LeftLowerLeg: [0, 0, 0], LeftFoot: [0, 0, 0],
};

// Jede Geste: feste Pose (überschreibt IDLE) + optional eine Bewegung pro Frame (t in s)
const GESTURES = {
  idle: { pose: {} },
  wave: {
    pose: { LeftUpperArm: [0, 0, -150], LeftLowerArm: [0, 0, 20], Head: [0, -6, -4], UpperTorso: [0, 0, -2] },
    move: (p, t) => { p.LeftLowerArm[2] = 20 + Math.sin(t * 11) * 26; },
  },
  self: {
    pose: { RightUpperArm: [42, 0, -12], RightLowerArm: [92, 0, 0], RightHand: [0, 0, 0], Head: [6, 0, 0] },
    move: (p, t) => { p.RightLowerArm[0] = 92 + Math.sin(t * 5) * 6; },
  },
  explain: {
    pose: { RightUpperArm: [34, 0, 14], RightLowerArm: [52, 0, 0], LeftUpperArm: [34, 0, -14], LeftLowerArm: [52, 0, 0] },
    move: (p, t) => {
      p.RightUpperArm[0] = 34 + Math.sin(t * 4.2) * 9;
      p.LeftUpperArm[0] = 34 + Math.sin(t * 4.2 + 2.2) * 9;
      p.UpperTorso[1] = Math.sin(t * 2.1) * 5;
    },
  },
  type: {
    pose: { RightUpperArm: [50, 0, 4], RightLowerArm: [42, 0, 0], LeftUpperArm: [50, 0, -4], LeftLowerArm: [42, 0, 0], Head: [-10, 0, 0] },
    move: (p, t) => {
      p.RightLowerArm[0] = 42 + Math.sin(t * 22) * 5;
      p.LeftLowerArm[0] = 42 + Math.sin(t * 22 + 1.7) * 5;
    },
  },
  idea: {
    pose: { LeftUpperArm: [150, 0, -8], LeftLowerArm: [12, 0, 0], Head: [10, -10, 0], UpperTorso: [-3, 0, 0] },
    move: (p, t) => { p.LeftUpperArm[0] = 150 + Math.sin(t * 3) * 5; },
  },
  shrug: {
    pose: { RightUpperArm: [10, 0, 32], RightLowerArm: [70, 0, -10], LeftUpperArm: [10, 0, -32], LeftLowerArm: [70, 0, 10], Head: [0, 0, 12], UpperTorso: [0, 0, 2] },
    move: (p, t) => { const k = Math.max(0, Math.sin(t * 3)); p.RightUpperArm[2] = 32 + k * 8; p.LeftUpperArm[2] = -32 - k * 8; },
  },
  proud: {
    pose: { RightUpperArm: [0, 0, 52], RightLowerArm: [0, 0, -100], RightHand: [0, 0, -8], LeftUpperArm: [0, 0, -52], LeftLowerArm: [0, 0, 100], LeftHand: [0, 0, 8], UpperTorso: [-6, 0, 0], Head: [8, 0, 0] },
  },
  open: {
    pose: { RightUpperArm: [16, 0, 72], RightLowerArm: [22, 0, 0], LeftUpperArm: [16, 0, -72], LeftLowerArm: [22, 0, 0], Head: [6, 0, 0] },
    move: (p, t) => { p.UpperTorso[0] = -3 + Math.sin(t * 2) * 2; },
  },
  think: {
    pose: { RightUpperArm: [52, 0, -18], RightLowerArm: [122, 0, 0], LeftUpperArm: [36, 0, -8], LeftLowerArm: [86, 0, 0], Head: [8, 14, -8] },
    move: (p, t) => { p.Head[1] = 14 + Math.sin(t * 1.4) * 4; },
  },
};

/* ------------------------------------------------------------ Kopf aus dem Skin (Logo + Favicon) */

const skinImg = new Image();
skinImg.onload = () => {
  const c = document.querySelector('.brand-head');
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(skinImg, 8, 8, 8, 8, 0, 0, 8, 8);
  g.drawImage(skinImg, 40, 8, 8, 8, 0, 0, 8, 8);
  const link = document.createElement('link');
  link.rel = 'icon';
  link.href = c.toDataURL();
  document.head.append(link);
};
skinImg.src = SKIN;

/* ------------------------------------------------------------ 3D-Bühne */

const stage = document.querySelector('#stage');
const renderer = new THREE.WebGLRenderer({ canvas: stage, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(24, 1, 1, 1000);
scene.add(new THREE.HemisphereLight(0xffffff, 0x262626, 2.1));
const key = new THREE.DirectionalLight(0xffffff, 2.1);
key.position.set(40, 60, 90);
scene.add(key);
const rim = new THREE.DirectionalLight(0xffffff, 1.2);
rim.position.set(-70, 40, -60);
scene.add(rim);

const turn = new THREE.Group();
scene.add(turn);

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const viewH = innerWidth <= 820 ? 44 : 56, feetAt = 0.84;
  const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const cy = (feetAt - 0.5) * viewH;
  camera.position.set(0, cy + 3, viewH / (2 * tanH));
  camera.lookAt(0, cy, 0);
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

const look = { x: 0, y: 0, tx: 0, ty: 0 };
addEventListener('pointermove', e => {
  look.tx = (e.clientX / innerWidth) * 2 - 1;
  look.ty = (e.clientY / innerHeight) * 2 - 1;
}, { passive: true });

/* ------------------------------------------------------------ Sprechen */

const textEl = document.querySelector('.egg-text');
const countEl = document.querySelector('.egg-count');
const liveEl = document.querySelector('#egg-live');
const playBtn = document.querySelector('#egg-play');
const nextBtn = document.querySelector('#egg-next');
const againBtn = document.querySelector('#egg-again');
const lang = () => (document.documentElement.lang === 'en' ? 'en' : 'de');
const pad = n => String(n).padStart(2, '0');
countEl.textContent = `00 / ${pad(LINES.length)}`;

const CPS = 30;            // Buchstaben pro Sekunde
const LINE_PAUSE = 1.4;    // Pause nach jeder Zeile
let lineIdx = -1, shown = 0, wait = 0, talking = false, gesture = 'idle', energy = 0, blipN = 0;

function showLine(i) {
  lineIdx = i;
  shown = 0;
  wait = 0;
  gesture = LINES[i].g;
  textEl.textContent = '';
  countEl.textContent = `${pad(i + 1)} / ${pad(LINES.length)}`;
  liveEl.textContent = LINES[i][lang()];
}

function start() {
  unlock();
  talking = true;
  document.body.classList.add('talking');
  playBtn.hidden = true;
  againBtn.hidden = true;
  nextBtn.hidden = false;
  showLine(0);
}
playBtn.addEventListener('click', start);
againBtn.addEventListener('click', start);
nextBtn.addEventListener('click', () => {
  const full = LINES[lineIdx][lang()];
  if (shown < full.length) { shown = full.length; textEl.textContent = full; }
  else next();
});

function next() {
  if (lineIdx + 1 < LINES.length) showLine(lineIdx + 1);
  else finish();
}
function finish() {
  talking = false;
  gesture = 'idle';
  nextBtn.hidden = true;
  againBtn.hidden = false;
  document.body.classList.remove('talking');
}

document.addEventListener('langchange', () => {
  if (lineIdx < 0) return;
  const full = LINES[lineIdx][lang()];
  shown = Math.min(shown, full.length);
  textEl.textContent = full.slice(0, Math.floor(shown));
  liveEl.textContent = full;
});

function speak(dt) {
  if (!talking) return;
  const full = LINES[lineIdx][lang()];
  if (shown < full.length) {
    if (wait > 0) { wait -= dt; return; }
    const before = Math.floor(shown);
    shown = Math.min(full.length, shown + dt * CPS);
    for (let i = before; i < Math.floor(shown); i++) {
      const ch = full[i];
      if (/[.!?]/.test(ch)) { wait = 0.32; shown = i + 1; break; }
      if (/[,:;]/.test(ch)) { wait = 0.16; shown = i + 1; break; }
      if (/[a-zäöüß0-9]/i.test(ch)) {
        energy = 1;
        // nicht jeden Buchstaben piepen, sonst klingt es nach Maschinengewehr
        if (blipN++ % 2 === 0) blip(0.9 + ((ch.charCodeAt(0) * 7) % 13) / 40, /[aeiouäöü]/i.test(ch) ? 1 : 0.7);
      }
    }
    textEl.textContent = full.slice(0, Math.floor(shown));
  } else {
    wait += dt;
    if (wait > LINE_PAUSE) next();
  }
}

/* ------------------------------------------------------------ Animation */

const cur = structuredClone(IDLE);
const pose = structuredClone(IDLE);
const clock = new THREE.Clock();
let rig = null;

function loop() {
  requestAnimationFrame(loop);
  if (!rig || document.hidden) return;
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  speak(dt);

  // Ziel-Pose = IDLE + Geste (+ Bewegung), weich nachgezogen
  const G = GESTURES[gesture] || GESTURES.idle;
  for (const k in IDLE) pose[k] = [...(G.pose[k] || IDLE[k])];
  if (G.move && !reduceMotion) G.move(pose, t);
  const k = 1 - Math.exp(-dt * 7);
  for (const b in cur) for (let i = 0; i < 3; i++) cur[b][i] += (pose[b][i] - cur[b][i]) * k;

  // Reden: Kopf nickt mit den Silben, Atmen, Kopf folgt etwas der Maus
  energy *= Math.exp(-dt * 9);
  look.x += (look.tx - look.x) * (1 - Math.pow(0.02, dt));
  look.y += (look.ty - look.y) * (1 - Math.pow(0.02, dt));
  const breathe = Math.sin(t * 1.6);
  const out = structuredClone(cur);
  out.Head[0] += energy * 4 + look.y * 6;
  out.Head[1] += -look.x * 12;
  out.UpperTorso[0] += breathe * 0.6;
  out.RightUpperArm[2] += breathe * 0.8;
  out.LeftUpperArm[2] -= breathe * 0.8;
  rig.update(0, 1, out);

  turn.rotation.y = Math.PI + 14 * Math.PI / 180;
  renderer.render(scene, camera);
}

loadRig(MODEL).then(r => {
  rig = r;
  turn.add(rig.object);
  resize();
  document.body.classList.add('stage-ready');
  // ?line=3 springt direkt zu einer Zeile (zum Testen der Gesten)
  const q = new URLSearchParams(location.search).get('line');
  if (q !== null) { start(); showLine(Math.min(LINES.length - 1, +q || 0)); }
  loop();
});
