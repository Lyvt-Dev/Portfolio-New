import * as THREE from '../vendor/three.module.min.js';
import { loadRig } from './rig.js';
import { walkBob } from './walk.js';
import { step } from './steps.js';

const MODEL = 'assets/models/Lyvt_R15.bbmodel';
const SKIN = 'assets/skins/Lyvt.png';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(location.search).has('still');

// Pose: lehnt mit dem rechten Arm an der linken Seitenkante, Beine gekreuzt,
// linke Hand an der Hüfte, Kopf schaut nach rechts zu den Fakten.
// Grad, Reihenfolge ZYX wie in Blockbench. "Right" = Modell +x = im Bild links (er schaut zur Kamera).
const LEAN = {
  root: { pivot: [2, 0, 0], rot: [0, 0, -11] },
  LowerTorso: [0, 0, 0],
  UpperTorso: [0, -6, 4],
  Head: [4, 26, 7],
  RightUpperArm: [-8, 0, 124],
  RightLowerArm: [0, 0, -10],
  RightHand: [0, 0, 46],
  LeftUpperArm: [0, 0, -52],
  LeftLowerArm: [0, 0, 100],
  LeftHand: [0, 0, 8],
  RightUpperLeg: [0, 0, 0],
  RightLowerLeg: [0, 0, 0],
  RightFoot: [0, 0, 0],
  LeftUpperLeg: [12, 0, 17],
  LeftLowerLeg: [-8, 0, 0],
  LeftFoot: [8, 0, 0],
};
const BASE_TURN = 12;    // Grad, positiv = dreht sich etwas nach rechts zum Text
const WALK_SPEED = 26;   // Modell-Pixel pro Sekunde
const ANIM_RATE = 1.3;   // Schrittfrequenz passend zur Geschwindigkeit
const SETTLE = 1.0;      // Sekunden für Umdrehen + Anlehnen
const SETTLE_DIST = 5;   // so viel geht er während des Anlehnens noch zur Wand
const START_DELAY = 0.2;

/* ------------------------------------------------------------ Kopf aus dem Skin (Logo + Favicon) */

const skinImg = new Image();
skinImg.onload = () => {
  const c = document.querySelector('.brand-head');
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(skinImg, 8, 8, 8, 8, 0, 0, 8, 8);
  g.drawImage(skinImg, 40, 8, 8, 8, 0, 0, 8, 8);
  const f = document.createElement('canvas');
  f.width = f.height = 64;
  const fg = f.getContext('2d');
  fg.imageSmoothingEnabled = false;
  fg.drawImage(c, 0, 0, 64, 64);
  const link = document.createElement('link');
  link.rel = 'icon';
  link.href = f.toDataURL();
  document.head.append(link);
};
skinImg.src = SKIN;

/* ------------------------------------------------------------ 3D-Bühne */

const stage = document.querySelector('#stage');
const hero = document.querySelector('.hero');
const wallHit = document.querySelector('.wall-hit');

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

function shadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(0,0,0,0.85)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.35)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const holder = new THREE.Group();   // Position auf dem Boden
const turn = new THREE.Group();     // Blickrichtung
holder.add(turn);
const shadow = new THREE.Mesh(
  new THREE.PlaneGeometry(24, 13),
  new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }),
);
shadow.rotation.x = -Math.PI / 2;
shadow.position.y = 0.05;
holder.add(shadow);
scene.add(holder);

let rig = null;
let homeX = 0, startX = 60;          // Endposition (Hand an der Kante) und Start rechts außerhalb
const HAND_PTS = [[4, 11.6, -2.4], [8, 11.6, -2.4], [4, 11.6, 2.4], [8, 11.6, 2.4], [8.4, 13, 0], [3.6, 13, 0]];
const v = new THREE.Vector3();

// Weltpunkte der rechten Hand in der fertigen Pose (holder bei x = 0)
function handPoints() {
  rig.update(0, 1, LEAN);
  turn.rotation.y = Math.PI + BASE_TURN * Math.PI / 180;
  turn.position.set(0, 0, 0);
  turn.updateMatrix();
  return HAND_PTS.map(p => rig.point('RightHand', p, new THREE.Vector3()).applyMatrix4(turn.matrix));
}

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const mobile = innerWidth <= 820;
  const viewH = mobile ? 46 : 55;      // sichtbare Höhe in Modell-Pixeln
  const feetAt = mobile ? 0.9 : 0.8;   // Füße bei x % der Höhe
  const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const dist = viewH / (2 * tanH);
  const cy = (feetAt - 0.5) * viewH;
  camera.position.set(0, cy + 3, dist);
  camera.lookAt(0, cy, 0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  if (!rig) return;

  // holder so verschieben, dass die Hand genau an der linken Bildkante liegt
  let shift = -Infinity;
  for (const p of handPoints()) {
    v.copy(p).applyMatrix4(camera.matrixWorldInverse);
    const edge = v.z * tanH * camera.aspect;      // x der linken Kante in dieser Tiefe (v.z < 0)
    shift = Math.max(shift, edge - v.x);
  }
  homeX = shift + 0.1;
  startX = dist * tanH * camera.aspect + 14;
}
addEventListener('resize', resize);

/* ------------------------------------------------------------ Kopf folgt der Maus */

const look = { x: 0, y: 0, tx: 0, ty: 0 };
addEventListener('pointermove', e => {
  look.tx = (e.clientX / innerWidth) * 2 - 1;
  look.ty = (e.clientY / innerHeight) * 2 - 1;
}, { passive: true });

/* ------------------------------------------------------------ Animation */

let running = true;
new IntersectionObserver(([en]) => { running = en.isIntersecting; if (running) loop(); }).observe(hero);
document.addEventListener('visibilitychange', () => { if (!document.hidden && running) loop(); });

const clock = new THREE.Clock(false);
const smooth = x => x * x * (3 - 2 * x);
const pose = structuredClone(LEAN);
let leaned = false;
let rafId = 0;

function markLeaned() {
  if (leaned) return;
  leaned = true;
  // Leuchten an der Wand auf Höhe der Hand
  const p = handPoints().reduce((a, b) => (a.x < b.x ? a : b)).clone();
  p.x += homeX;
  p.project(camera);
  const r = stage.getBoundingClientRect(), hr = hero.getBoundingClientRect();
  wallHit.parentElement.style.setProperty('--hit-y', `${r.top - hr.top + (1 - p.y) / 2 * r.height}px`);
  document.body.classList.add('leaned');
}

// Schritt-Geräusch, wenn ein Fuß aufsetzt (Bein ganz vorne: animT bei 0,25 / 0,75 Zyklen)
let lastStep = -1, lastPlant = false;
const stepPos = new THREE.Vector3();
function footsteps(animT, s) {
  if (reduceMotion) return;
  const n = Math.floor(animT * 2 - 0.5);
  if (n > lastStep && n >= 0 && s < 0.3) {
    lastStep = n;
    holder.getWorldPosition(stepPos).project(camera);
    // außerhalb des Bilds leiser, je weiter weg desto leiser
    const off = Math.max(0, Math.abs(stepPos.x) - 1);
    step(stepPos.x * 0.7, Math.max(0, 1 - off * 1.5) * 0.8);
  }
  // letzter Schritt beim Anlehnen
  if (!lastPlant && s > 0.55) {
    lastPlant = true;
    holder.getWorldPosition(stepPos).project(camera);
    step(stepPos.x * 0.7, 0.45);
  }
}

function loop() {
  cancelAnimationFrame(rafId);
  if (!running || document.hidden || !rig) return;
  rafId = requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  // Phasen: von rechts reinlaufen -> umdrehen + an die Kante lehnen -> lässig stehen
  const walkDist = Math.max(0, startX - homeX - SETTLE_DIST);
  const walkTime = walkDist / WALK_SPEED;
  const tl = reduceMotion ? 1e9 : t - START_DELAY;
  const walked = Math.min(Math.max(tl, 0), walkTime) * WALK_SPEED;
  const s = Math.min(1, Math.max(0, (tl - walkTime) / SETTLE));
  const w = smooth(s);
  const animT = Math.max(tl, 0) * ANIM_RATE;

  holder.position.x = startX - walked - SETTLE_DIST * smooth(Math.min(1, s * 1.4));

  // Idle: Kopf folgt leicht der Maus, ruhiges Atmen
  look.x += (look.tx - look.x) * (1 - Math.pow(0.02, dt));
  look.y += (look.ty - look.y) * (1 - Math.pow(0.02, dt));
  const breathe = Math.sin(t * 1.6);
  pose.Head = [LEAN.Head[0] + look.y * 10, LEAN.Head[1] - look.x * 22, LEAN.Head[2]];
  pose.UpperTorso = [LEAN.UpperTorso[0] + breathe * 0.5, LEAN.UpperTorso[1], LEAN.UpperTorso[2]];
  pose.LeftUpperArm = [LEAN.LeftUpperArm[0], LEAN.LeftUpperArm[1], LEAN.LeftUpperArm[2] - breathe * 1.2];
  rig.update(animT, w, pose);

  turn.position.y = (1 - w) * walkBob(animT * 360);
  turn.rotation.y = Math.PI + (-90 + (BASE_TURN + 90) * w) * Math.PI / 180;
  shadow.position.x = w * 2.5;

  footsteps(animT, s);
  if (s > 0.82) markLeaned();
  renderer.render(scene, camera);
}

loadRig(MODEL).then(r => {
  rig = r;
  turn.add(rig.object);
  resize();
  holder.position.x = startX;
  document.body.classList.add('stage-ready');
  clock.start();
  loop();
});

/* ------------------------------------------------------------ Nav + Einblenden */

const nav = document.querySelector('.nav');
addEventListener('scroll', () => nav.classList.toggle('scrolled', scrollY > 12), { passive: true });

const io = new IntersectionObserver(entries => {
  for (const en of entries) if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
}, { threshold: 0.15 });
document.querySelectorAll('.reveal').forEach(el => io.observe(el));

/* ------------------------------------------------------------ Handy-Menü */

const menuBtn = document.querySelector('.menu-btn');
function setMenu(open) {
  nav.classList.toggle('open', open);
  document.body.classList.toggle('menu-open', open);
  menuBtn.setAttribute('aria-expanded', String(open));
}
menuBtn.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
document.querySelectorAll('.nav-links a').forEach(a => a.addEventListener('click', () => setMenu(false)));
addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });
matchMedia('(min-width: 821px)').addEventListener('change', e => { if (e.matches) setMenu(false); });
