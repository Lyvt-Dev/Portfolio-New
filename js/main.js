import * as THREE from '../vendor/three.module.min.js';
import { loadRig } from './rig.js';
import { walkBob } from './walk.js';
import { step, unlock, key as keyClick } from './steps.js';
import { startMusic, stopMusic, musicPlaying } from './lofi.js';
import { loadLaptop } from './laptop.js';

const MODEL = 'assets/models/Lyvt_R15.bbmodel';
const LAPTOP = 'assets/models/laptop.bbmodel';
const SKIN = 'assets/skins/Lyvt.png';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(location.search).has('still');

// Pose: lehnt mit dem rechten Arm an der linken Seitenkante, Beine gekreuzt,
// linker Arm hält den Laptop unter dem Arm, Kopf schaut nach rechts zu den Fakten.
// Grad, Reihenfolge ZYX wie in Blockbench. "Right" = Modell +x = im Bild links (er schaut zur Kamera).
const LEAN = {
  root: { pivot: [2, 0, 0], rot: [0, 0, -11] },
  LowerTorso: [0, 0, 0],
  UpperTorso: [0, -6, 4],
  Head: [4, 26, 7],
  RightUpperArm: [-8, 0, 124],
  RightLowerArm: [0, 0, -10],
  RightHand: [0, 0, 46],
  LeftUpperArm: [0, 0, -6],
  LeftLowerArm: [6, 0, 0],
  LeftHand: [0, 0, 0],
  RightUpperLeg: [0, 0, 0],
  RightLowerLeg: [0, 0, 0],
  RightFoot: [0, 0, 0],
  LeftUpperLeg: [12, 0, 17],
  LeftLowerLeg: [-8, 0, 0],
  LeftFoot: [8, 0, 0],
};
// Danach: lehnt nur noch mit der Schulter an der Kante, hält den Laptop mit links und tippt mit rechts.
const TYPE = {
  root: { pivot: [2, 0, 0], rot: [0, 0, -11] },
  LowerTorso: [0, 0, 0],
  UpperTorso: [4, -4, 4],
  Head: [-24, 6, 3],
  RightUpperArm: [-18, 0, -44],
  RightLowerArm: [92, 0, 0],
  RightHand: [0, 0, 0],
  LeftUpperArm: [4, 0, -6],
  LeftLowerArm: [52, 0, 0],
  LeftHand: [0, 0, 0],
  RightUpperLeg: [0, 0, 0],
  RightLowerLeg: [0, 0, 0],
  RightFoot: [0, 0, 0],
  LeftUpperLeg: [12, 0, 17],
  LeftLowerLeg: [-8, 0, 0],
  LeftFoot: [8, 0, 0],
};
const SHOULDER_PTS = [[8, 23.6, -2], [8, 23.6, 2], [8, 21.5, -2], [8, 21.5, 2], [8.3, 22.6, 0]];
const PULL = 1.3;        // Sekunden: Laptop rausholen, aufklappen, Arm von der Wand
const LAPTOP_SCALE = 0.5;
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
let homeX = 0, typeX = 0, startX = 60;          // Endposition (Hand an der Kante) und Start rechts außerhalb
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

// Verschiebung, damit die Punkte eines Bones in dieser Pose genau an der linken Bildkante liegen
function edgeShift(p, bone, pts, tanH) {
  rig.update(0, 1, p);
  turn.rotation.y = Math.PI + BASE_TURN * Math.PI / 180;
  turn.position.set(0, 0, 0);
  turn.updateMatrix();
  let shift = -Infinity;
  for (const q of pts) {
    v.copy(rig.point(bone, q, new THREE.Vector3()).applyMatrix4(turn.matrix)).applyMatrix4(camera.matrixWorldInverse);
    shift = Math.max(shift, v.z * tanH * camera.aspect - v.x);
  }
  return shift;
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
  typeX = edgeShift(TYPE, 'RightUpperArm', SHOULDER_PTS, tanH) + 0.1;
  computeOffer();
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
  // Musik erst, wenn er lehnt: leise anfangen, langsam lauter
  if (soundOn) setTimeout(() => { if (startMusic()) setMusicBtn(true); }, 500);
}

// Hält die rechte Hand zur Kamera hin, auf der Hand erscheint die Ton-Frage
const OFFER = {
  LowerTorso: [0, 0, 0],
  UpperTorso: [2, 0, 0],
  Head: [0, 0, 0],
  RightUpperArm: [30, 0, 58],
  RightLowerArm: [40, 0, 0],
  RightHand: [0, 0, 0],
  LeftUpperArm: [0, 0, -5],
  LeftLowerArm: [8, 0, 0],
  RightUpperLeg: [0, 0, 1.5],
  LeftUpperLeg: [0, 0, -1.5],
};
const STOP = 0.7, STOP_DIST = 4;    // abbremsen + zur Kamera drehen
const GO = 0.55, GO_DIST = 2.5;     // wieder losgehen
const OFFER_WAIT = 9;               // ohne Auswahl geht er nach so vielen Sekunden ohne Ton weiter
const OFFER_HAND = [6, 12.5, 0];    // Punkt auf der Handfläche (Ruhelage)

let offerX = 0;
function computeOffer() {
  // holder so, dass die hingehaltene Hand genau in der Bildmitte ist
  rig.update(0, 1, OFFER);
  turn.rotation.y = Math.PI;
  turn.position.set(0, 0, 0);
  turn.updateMatrix();
  offerX = -rig.point('RightHand', OFFER_HAND, new THREE.Vector3()).applyMatrix4(turn.matrix).x;
}

let soundOn = false;
let phase = reduceMotion ? 'rest' : 'in';
let pt = 0, animT = 0, phaseX = 0;
const pose = {};
const offerEl = document.querySelector('.offer');
const handV = new THREE.Vector3();

function setPhase(p) { phase = p; pt = 0; phaseX = holder.position.x; }

function chooseSound(on) {
  if (phase !== 'offer') return;
  if (on) { unlock(); soundOn = true; }
  offerEl.classList.remove('show');
  setTimeout(() => { offerEl.hidden = true; }, 400);
  setPhase('go');
}
offerEl.querySelector('[data-sound="on"]').addEventListener('click', () => chooseSound(true));
offerEl.querySelector('[data-sound="off"]').addEventListener('click', () => chooseSound(false));

function placeOffer() {
  rig.point('RightHand', OFFER_HAND, handV);
  turn.localToWorld(handV).project(camera);
  const r = stage.getBoundingClientRect(), hr = hero.getBoundingClientRect();
  offerEl.style.left = `${r.left - hr.left + (handV.x + 1) / 2 * r.width}px`;
  offerEl.style.top = `${r.top - hr.top + (1 - handV.y) / 2 * r.height}px`;
}

// Schritt-Geräusch, wenn ein Fuß aufsetzt (Bein ganz vorne: animT bei 0,25 / 0,75 Zyklen)
let lastStep = Math.floor(-0.5);
const stepPos = new THREE.Vector3();
function stepSound(gain) {
  holder.getWorldPosition(stepPos).project(camera);
  // außerhalb des Bilds leiser, je weiter weg desto leiser
  const off = Math.max(0, Math.abs(stepPos.x) - 1);
  step(stepPos.x * 0.7, Math.max(0, 1 - off * 1.5) * gain);
}
function footsteps(w) {
  const n = Math.floor(animT * 2 - 0.5);
  if (n > lastStep) { lastStep = n; if (w < 0.35) stepSound(0.8); }
}

// Posen mischen (Grad), u = 0 -> a, 1 -> b
function mixPose(a, b, u, out) {
  for (const k in b) {
    if (k === 'root') continue;
    const A = a[k] || [0, 0, 0], B = b[k];
    out[k] = [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u, A[2] + (B[2] - A[2]) * u];
  }
  out.root = b.root;
  return out;
}

/* ------------------------------------------------------------ Laptop */

let laptop = null;
const S = LAPTOP_SCALE;
// unter dem linken Arm, zugeklappt, hochkant (Skin-Koordinaten des linken Oberarms)
const CARRY = new THREE.Matrix4().makeTranslation(-3.85, 16, 0)
  .multiply(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, -1, 0)))
  .multiply(new THREE.Matrix4().makeScale(S, S, S));
// vor dem Bauch auf der linken Hand, Tastatur zu ihm (Skin-Koordinaten des Oberkörpers)
const HOLD = new THREE.Matrix4().makeTranslation(-1, 17, -5.4)
  .multiply(new THREE.Matrix4().makeRotationY(Math.PI))
  .multiply(new THREE.Matrix4().makeScale(S, S, S));
const mA = new THREE.Matrix4(), mB = new THREE.Matrix4();
const pA = new THREE.Vector3(), pB = new THREE.Vector3(), qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), sA = new THREE.Vector3(), sB = new THREE.Vector3();

// u = 0 unter dem Arm, 1 in der Hand
function placeLaptop(u, open) {
  if (!laptop) return;
  rig.bone('LeftUpperArm', mA).multiply(CARRY);
  if (u <= 0) laptop.object.matrix.copy(mA);
  else {
    rig.bone('UpperTorso', mB).multiply(HOLD);
    if (u >= 1) laptop.object.matrix.copy(mB);
    else {
      mA.decompose(pA, qA, sA); mB.decompose(pB, qB, sB);
      pA.lerp(pB, u); pA.y += Math.sin(u * Math.PI) * 2.5;   // beim Rausholen kurz anheben
      laptop.object.matrix.compose(pA, qA.slerp(qB, u), sA.lerp(sB, u));
    }
  }
  laptop.setOpen(open);
}

/* ------------------------------------------------------------ Website "wird gerade gecodet" */

let coding = false;
const CODE_CPS = 120;
function sourceFor(el) {
  const txt = e => e.textContent.trim().replace(/\s+/g, ' ');
  if (el.matches('h1')) return `<h1>${txt(el)}</h1>`;
  if (el.matches('.intro-kicker')) return `<p class="kicker">${txt(el)}</p>`;
  if (el.matches('.intro-lead')) return `<p class="lead">${txt(el)}</p>`;
  if (el.querySelector('dt')) return `<dt>${txt(el.querySelector('dt'))}</dt> <dd>${txt(el.querySelector('dd'))}</dd>`;
  if (el.matches('.intro-actions')) return [...el.querySelectorAll('a')].map(a => `<a class="btn">${txt(a)}</a>`).join(' ');
  if (el.matches('a')) return `<a href="${el.getAttribute('href')}">${txt(el)}</a>`;
  return txt(el);
}
function startCoding() {
  if (coding) return;
  coding = true;
  const els = [...document.querySelectorAll('.intro .fact, .scroll-hint.fact')];
  if (reduceMotion) { finishCoding(els); return; }
  let i = 0, n = 0, src = '', pause = 0.25, keyN = 0, last = performance.now();
  const tick = now => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (pause > 0) { pause -= dt; requestAnimationFrame(tick); return; }
    const el = els[i];
    if (!src) { src = sourceFor(el); n = 0; el.classList.add('typing'); }
    const before = Math.floor(n);
    n = Math.min(src.length, n + dt * CODE_CPS);
    for (let k = before; k < Math.floor(n); k++) if (src[k] !== ' ' && keyN++ % 2 === 0 && soundOn) keyClick();
    el.dataset.src = src.slice(0, Math.floor(n));
    if (n >= src.length) {
      // "kompilieren": Quelltext weg, fertiges Element blendet ein
      el.classList.remove('typing');
      el.classList.add('coded');
      delete el.dataset.src;
      src = ''; i++; pause = 0.12;
      if (i >= els.length) { finishCoding([]); return; }
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
let codedAt = 0;
function finishCoding(els) {
  for (const el of els) el.classList.add('coded');
  codedAt = clock.elapsedTime;
  document.body.classList.add('coded');
}

function loop() {
  cancelAnimationFrame(rafId);
  if (!running || document.hidden || !rig) return;
  rafId = requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  pt += dt;

  // Phasen: rein bis zur Mitte -> zur Kamera drehen, Hand hinhalten (Ton?) -> weiter nach links -> anlehnen
  //         -> Laptop rausholen -> tippen (Website wird "gecodet")
  let w = 0, turnDeg = -90, target = OFFER, x = holder.position.x, s = 0, hold = 0, open = 0;
  switch (phase) {
    case 'in':
      if (pt < START_DELAY) break;
      x -= WALK_SPEED * dt;
      if (x <= offerX + STOP_DIST) { x = offerX + STOP_DIST; holder.position.x = x; setPhase('stop'); }
      break;
    case 'stop': {
      s = Math.min(1, pt / STOP);
      x = phaseX - STOP_DIST * Math.sin(s * Math.PI / 2);
      w = smooth(s);
      turnDeg = -90 * (1 - w);
      if (s > 0.6 && !lastPlant1) { lastPlant1 = true; stepSound(0.45); }
      if (s >= 1) { setPhase('offer'); offerEl.hidden = false; requestAnimationFrame(() => offerEl.classList.add('show')); }
      break;
    }
    case 'offer':
      w = 1; turnDeg = 0; x = offerX;
      if (pt > OFFER_WAIT) chooseSound(false);
      break;
    case 'go': {
      s = Math.min(1, pt / GO);
      w = 1 - smooth(s);
      turnDeg = -90 * smooth(s);
      x = phaseX - GO_DIST * s * s;
      if (s >= 1) setPhase('walk');
      break;
    }
    case 'walk':
      x -= WALK_SPEED * dt;
      if (x <= homeX + SETTLE_DIST) { x = homeX + SETTLE_DIST; holder.position.x = x; setPhase('settle'); }
      break;
    case 'settle': {
      s = Math.min(1, pt / SETTLE);
      w = smooth(s);
      target = LEAN;
      turnDeg = -90 + (BASE_TURN + 90) * w;
      x = phaseX - SETTLE_DIST * smooth(Math.min(1, s * 1.4));
      if (s > 0.55 && !lastPlant2) { lastPlant2 = true; stepSound(0.45); }
      if (s > 0.82) markLeaned();
      if (s >= 1) setPhase('lean');
      break;
    }
    case 'lean':
      // kurz so stehen bleiben, dann den Laptop holen
      w = 1; target = LEAN; turnDeg = BASE_TURN; x = homeX;
      if (pt > 0.5) setPhase('pull');
      break;
    case 'pull': {
      w = 1; turnDeg = BASE_TURN;
      const u = smooth(Math.min(1, pt / PULL));
      target = mixPose(LEAN, TYPE, u, mixed);
      hold = smooth(Math.min(1, pt / (PULL * 0.8)));
      open = smooth(Math.min(1, Math.max(0, (pt - PULL * 0.55) / (PULL * 0.6))));
      x = homeX + (typeX - homeX) * u;
      if (pt > PULL * 1.15) { setPhase('type'); startCoding(); }
      break;
    }
    case 'type':
      w = 1; target = TYPE; turnDeg = BASE_TURN; x = typeX; hold = 1; open = 1;
      startCoding();
      // Seite fertig "gecodet": noch kurz weitertippen, dann Laptop wegpacken
      if (codedAt && t - codedAt > 1.2) setPhase('stow');
      break;
    case 'stow': {
      // umgekehrt zum Rausholen: zuklappen, unter den Arm, Hand wieder an die Kante
      w = 1; turnDeg = BASE_TURN;
      const u = smooth(Math.min(1, Math.max(0, (pt - PULL * 0.3) / PULL)));
      target = mixPose(TYPE, LEAN, u, mixed);
      open = 1 - smooth(Math.min(1, pt / (PULL * 0.45)));
      hold = 1 - smooth(Math.min(1, Math.max(0, (pt - PULL * 0.35) / (PULL * 0.8))));
      x = typeX + (homeX - typeX) * u;
      if (pt > PULL * 1.35) setPhase('rest');
      break;
    }
    case 'rest':
      // lehnt einfach wieder lässig an der Kante
      w = 1; target = LEAN; turnDeg = BASE_TURN; x = homeX;
      markLeaned();
      startCoding();
      break;
  }
  if (phase === 'in' && pt < START_DELAY) x = startX;
  holder.position.x = x;
  animT += dt * ANIM_RATE * (1 - w);

  // Idle: Kopf folgt leicht der Maus, ruhiges Atmen
  look.x += (look.tx - look.x) * (1 - Math.pow(0.02, dt));
  look.y += (look.ty - look.y) * (1 - Math.pow(0.02, dt));
  const breathe = Math.sin(t * 1.6);
  if (target !== mixed) Object.assign(pose, target); else Object.assign(pose, mixed);
  if (target === LEAN) {
    pose.Head = [LEAN.Head[0] + look.y * 10, LEAN.Head[1] - look.x * 22, LEAN.Head[2]];
    pose.UpperTorso = [LEAN.UpperTorso[0] + breathe * 0.5, LEAN.UpperTorso[1], LEAN.UpperTorso[2]];
    pose.LeftUpperArm = [LEAN.LeftUpperArm[0], LEAN.LeftUpperArm[1], LEAN.LeftUpperArm[2] - breathe * 0.6];
  } else if (target === TYPE) {
    // tippen: schnell während er die Seite "codet", danach in kurzen Schüben
    const burst = coding && !document.body.classList.contains('coded') ? 1 : Math.max(0, Math.sin(t * 0.8) - 0.1) * 0.8;
    const tap = Math.sin(t * 17) * burst;
    pose.RightLowerArm = [TYPE.RightLowerArm[0] + tap * 5, 0, 0];
    pose.RightUpperArm = [TYPE.RightUpperArm[0], 0, TYPE.RightUpperArm[2] + Math.sin(t * 4.3) * 4 * burst];
    pose.RightHand = [Math.sin(t * 17 + 1.2) * 10 * burst, 0, 0];
    pose.Head = [TYPE.Head[0] - look.y * 3 + Math.sin(t * 9) * 0.8 * burst, TYPE.Head[1] - look.x * 8, TYPE.Head[2]];
    pose.UpperTorso = [TYPE.UpperTorso[0] + breathe * 0.5, TYPE.UpperTorso[1], TYPE.UpperTorso[2]];
  } else if (target === OFFER) {
    pose.Head = [look.y * 8, -look.x * 16, 0];
    pose.UpperTorso = [OFFER.UpperTorso[0] + breathe * 0.5, 0, 0];
    pose.RightUpperArm = [OFFER.RightUpperArm[0] + breathe * 0.8, OFFER.RightUpperArm[1], OFFER.RightUpperArm[2]];
  }
  rig.update(animT, w, pose);
  placeLaptop(hold, open);

  turn.position.y = (1 - w) * walkBob(animT * 360);
  turn.rotation.y = Math.PI + turnDeg * Math.PI / 180;
  shadow.position.x = target === OFFER ? 0 : w * 2.5;
  turn.updateMatrixWorld();
  if (phase === 'offer') placeOffer();

  footsteps(w);
  renderer.render(scene, camera);
}
const mixed = {};
let lastPlant1 = false, lastPlant2 = false;

Promise.all([loadRig(MODEL), loadLaptop(LAPTOP)]).then(([r, l]) => {
  rig = r;
  laptop = l;
  turn.add(rig.object, laptop.object);
  resize();
  holder.position.x = phase === 'rest' ? homeX : startX;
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

/* ------------------------------------------------------------ Cookie-Hinweis */

const cookie = document.querySelector('.cookie');
function showCookie() {
  cookie.hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(() => cookie.classList.add('show')));
}
function hideCookie() {
  cookie.classList.remove('show');
  setTimeout(() => { if (!cookie.classList.contains('show')) cookie.hidden = true; }, 600);
}
for (const b of cookie.querySelectorAll('[data-consent]')) b.addEventListener('click', () => {
  const yes = b.dataset.consent === 'yes';
  try {
    localStorage.setItem('consent', yes ? 'yes' : 'no');
    if (yes) localStorage.setItem('lang', document.documentElement.lang);
    else localStorage.removeItem('lang');
  } catch {}
  hideCookie();
});
document.querySelector('.cookie-open').addEventListener('click', showCookie);

let consent = null;
try { consent = localStorage.getItem('consent'); } catch {}
// erst zeigen, wenn er sich angelehnt hat, damit nichts den Auftritt stört
if (!consent) {
  const wait = () => document.body.classList.contains('coded') ? setTimeout(showCookie, 1500) : setTimeout(wait, 250);
  wait();
}

/* ------------------------------------------------------------ Musik an/aus */

const musicBtn = document.querySelector('.music-btn');
let wantMusic = false;
function setMusicBtn(on) {
  wantMusic = on;
  musicBtn.hidden = false;
  musicBtn.setAttribute('aria-pressed', String(on));
}
musicBtn.addEventListener('click', () => {
  if (musicPlaying()) { stopMusic(); setMusicBtn(false); }
  else { unlock(); setTimeout(() => setMusicBtn(startMusic(4)), 50); }
});
// im Hintergrund-Tab pausieren, beim Zurückkommen sanft wieder einblenden
document.addEventListener('visibilitychange', () => {
  if (!wantMusic) return;
  if (document.hidden) stopMusic(0.3);
  else startMusic(3);
});
