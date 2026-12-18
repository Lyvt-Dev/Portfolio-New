// Rig für ein R15-Modell aus Blockbench: alle Würfel hängen an einem sauberen R15-Skelett
// und werden per Bone-Rotation bewegt (Walk-Animation ↔ frei definierte Pose).
// Die Blockbench-Pose wird ignoriert, nur Würfel + Skin werden übernommen.
import * as THREE from '../vendor/three.module.min.js';
import { cubeGeometry, fixLayerVoxels, loadTexture } from './bbmodel.js';
import { walkEuler } from './walk.js';

const DEG = Math.PI / 180;

// Sauberes R15-Skelett (klassische 4-px-Arme): Name, Pivot, Eltern, Box (x0,z0,x1,z1 – y kommt aus dem Bereich)
const SKELETON = [
  ['LowerTorso', [0, 12, 0], null, [-4, -2, 4, 2], 12, 17],
  ['UpperTorso', [0, 17, 0], 'LowerTorso', [-4, -2, 4, 2], 17, 24],
  ['Head', [0, 24, 0], 'UpperTorso', [-4, -4, 4, 4], 24, 32],
  ['RightUpperArm', [5, 22, 0], 'UpperTorso', [4, -2, 8, 2], 19, 24],
  ['RightLowerArm', [6, 19, 0], 'RightUpperArm', [4, -2, 8, 2], 14, 19],
  ['RightHand', [6, 14, 0], 'RightLowerArm', [4, -2, 8, 2], 12, 14],
  ['LeftUpperArm', [-5, 22, 0], 'UpperTorso', [-8, -2, -4, 2], 19, 24],
  ['LeftLowerArm', [-6, 19, 0], 'LeftUpperArm', [-8, -2, -4, 2], 14, 19],
  ['LeftHand', [-6, 14, 0], 'LeftLowerArm', [-8, -2, -4, 2], 12, 14],
  ['RightUpperLeg', [1.9, 12, 0], 'LowerTorso', [-0.1, -2, 3.9, 2], 7, 12],
  ['RightLowerLeg', [1.9, 7, 0], 'RightUpperLeg', [-0.1, -2, 3.9, 2], 2, 7],
  ['RightFoot', [1.9, 2, 0], 'RightLowerLeg', [-0.1, -2, 3.9, 2], 0, 2],
  ['LeftUpperLeg', [-1.9, 12, 0], 'LowerTorso', [-3.9, -2, 0.1, 2], 7, 12],
  ['LeftLowerLeg', [-1.9, 7, 0], 'LeftUpperLeg', [-3.9, -2, 0.1, 2], 2, 7],
  ['LeftFoot', [-1.9, 2, 0], 'LeftLowerLeg', [-3.9, -2, 0.1, 2], 0, 2],
];
const BONE = Object.fromEntries(SKELETON.map(s => [s[0], s]));

// Overlay-Layer des Skins (wie beim Erzeugen der 3D-Pixel) und auf welche R15-Teile sie fallen
const LAYERS = [
  { mn: [-4, 24, -4], mx: [4, 32, 4], uv: [32, 0], depth: 0.6, segs: ['Head'] },
  { mn: [-4, 12, -2], mx: [4, 24, 2], uv: [16, 32], depth: 0.45, segs: ['LowerTorso', 'UpperTorso'] },
  { mn: [4, 12, -2], mx: [8, 24, 2], uv: [40, 32], depth: 0.45, segs: ['RightUpperArm', 'RightLowerArm', 'RightHand'] },
  { mn: [-8, 12, -2], mx: [-4, 24, 2], uv: [48, 48], depth: 0.45, segs: ['LeftUpperArm', 'LeftLowerArm', 'LeftHand'] },
  { mn: [-0.1, 0, -2], mx: [3.9, 12, 2], uv: [0, 32], depth: 0.45, segs: ['RightUpperLeg', 'RightLowerLeg', 'RightFoot'] },
  { mn: [-3.9, 0, -2], mx: [0.1, 12, 2], uv: [0, 48], depth: 0.45, segs: ['LeftUpperLeg', 'LeftLowerLeg', 'LeftFoot'] },
];

function faceDefs(mn, mx, u, v) {
  const [x0, y0, z0] = mn, [x1, y1, z1] = mx;
  const w = Math.round(x1 - x0), h = Math.round(y1 - y0), d = Math.round(z1 - z0);
  return {
    up:    { r: [u + d, v, w, d],             U: [0, x1, x0], V: [2, z1, z0], n: [0, 1, 0], ext: [0, 2] },
    down:  { r: [u + d + w, v, w, d],         U: [0, x1, x0], V: [2, z1, z0], n: [0, -1, 0], ext: [0, 2] },
    east:  { r: [u, v + d, d, h],             U: [2, z1, z0], V: [1, y1, y0], n: [1, 0, 0], ext: [] },
    north: { r: [u + d, v + d, w, h],         U: [0, x1, x0], V: [1, y1, y0], n: [0, 0, -1], ext: [0] },
    west:  { r: [u + d + w, v + d, d, h],     U: [2, z0, z1], V: [1, y1, y0], n: [-1, 0, 0], ext: [] },
    south: { r: [u + 2 * d + w, v + d, w, h], U: [0, x0, x1], V: [1, y1, y0], n: [0, 0, 1], ext: [0] },
  };
}

function segmentFor(segs, y) {
  const list = segs.map(n => BONE[n]);
  let s = list.find(b => y > b[4] && y < b[5]);
  if (!s) s = y >= list[0][5] - 1 ? list.reduce((m, q) => (q[5] > m[5] ? q : m)) : list.reduce((m, q) => (q[4] < m[4] ? q : m));
  return s[0];
}

// Ruhelage eines 3D-Pixels aus seinem Namen (face_u_v)
function restVoxel(face, tu, tv) {
  for (const L of LAYERS) {
    const f = faceDefs(L.mn, L.mx, ...L.uv)[face];
    const [ru, rv, rw, rh] = f.r;
    if (tu < ru || tu >= ru + rw || tv < rv || tv >= rv + rh) continue;
    const i = tu - ru, j = tv - rv;
    const c = [0, 0, 0], from = [0, 0, 0], to = [0, 0, 0];
    c[f.U[0]] = f.U[1] + (f.U[2] - f.U[1]) * ((i + 0.5) / rw);
    c[f.V[0]] = f.V[1] + (f.V[2] - f.V[1]) * ((j + 0.5) / rh);
    for (let k = 0; k < 3; k++) {
      if (f.n[k]) {
        const s = f.n[k] > 0 ? L.mx[k] : L.mn[k];
        from[k] = f.n[k] > 0 ? s : s - L.depth; to[k] = f.n[k] > 0 ? s + L.depth : s;
      } else {
        from[k] = c[k] - 0.5; to[k] = c[k] + 0.5;
        if (f.ext.includes(k)) {
          if (from[k] <= L.mn[k] + 1e-6) from[k] -= L.depth;
          if (to[k] >= L.mx[k] - 1e-6) to[k] += L.depth;
        }
      }
    }
    const center = from.map((v, k) => (v + to[k]) / 2);
    return { center, bone: segmentFor(L.segs, center[1]) };
  }
  return null;
}

function restBase(name) {
  const b = BONE[name];
  if (!b) return null;
  const [x0, z0, x1, z1] = b[3];
  return { center: [(x0 + x1) / 2, (b[4] + b[5]) / 2, (z0 + z1) / 2], bone: name };
}

export async function loadRig(url) {
  const model = await (await fetch(url)).json();
  const texW = model.resolution?.width || 64, texH = model.resolution?.height || 64;
  const tex = await loadTexture(model.textures[0].source);
  const mat = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5 });

  const groups = new Map((model.groups || []).map(g => [g.uuid, g]));
  const groupsByChild = new Map();
  (function walk(nodes, parent) {
    for (const n of nodes) {
      if (typeof n === 'string') { if (parent) groupsByChild.set(n, parent); } else walk(n.children || [], n.uuid);
    }
  })(model.outliner, null);
  fixLayerVoxels(model.elements, groupsByChild);

  const pos = [], nor = [], uv = [], idx = [];
  const els = [];
  for (const e of model.elements) {
    if (e.visibility === false || e.export === false || (e.type && e.type !== 'cube')) continue;
    const inf = e.inflate || 0;
    const from = e.from.map(x => x - inf), to = e.to.map(x => x + inf);
    const center = from.map((v, k) => (v + to[k]) / 2);
    const m = /^(up|down|north|south|east|west)_(\d+)_(\d+)$/.exec(e.name);
    const rest = m ? restVoxel(m[1], +m[2], +m[3]) : restBase(e.name);
    if (!rest) continue; // unbekannte Teile (z. B. Zubehör) gehören nicht zum Reset-Rig

    const g = cubeGeometry(from, to, e.faces, texW, texH, center);
    const start = pos.length / 3;
    for (const i of g.idx) idx.push(i + start);
    pos.push(...g.pos); nor.push(...g.nor); uv.push(...g.uv);
    els.push({
      name: e.name, start, count: g.pos.length / 3,
      local: Float32Array.from(g.pos), localN: Float32Array.from(g.nor),
      rest,
    });
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, mat);
  const object = new THREE.Group();
  object.add(mesh);

  const boneW = {};
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpP = new THREE.Vector3();
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  const e = new THREE.Euler(0, 0, 0, 'ZYX');
  const v = new THREE.Vector3(), n = new THREE.Vector3();
  const headEl = els.find(x => x.name === 'Head');
  const head = new THREE.Vector3();
  const quat = r => new THREE.Quaternion().setFromEuler(e.set(r[0] * DEG, r[1] * DEG, r[2] * DEG, 'ZYX'));
  let minY = 0;

  // t = Walk-Zeit, w = 0 → Walk-Animation, 1 → Ziel-Pose.
  // pose = { Bone: [x, y, z] (Grad, ZYX wie Blockbench), root: { pivot: [x, y, z], rot: [x, y, z] } }
  function update(t, w, pose = {}) {
    const root = pose.root;
    const rootM = new THREE.Matrix4();
    if (root) {
      qa.identity().slerp(quat(root.rot), w);
      const p = root.pivot;
      rootM.makeTranslation(p[0], p[1], p[2]).multiply(tmpM.makeRotationFromQuaternion(qa))
        .multiply(new THREE.Matrix4().makeTranslation(-p[0], -p[1], -p[2]));
    }
    for (const [name, pivot, parent] of SKELETON) {
      qa.copy(quat(walkEuler(name, t) || [0, 0, 0]));
      qb.copy(quat(pose[name] || [0, 0, 0]));
      qa.slerp(qb, w);
      const pp = parent ? BONE[parent][1] : [0, 0, 0];
      boneW[name] = (parent ? boneW[parent].clone() : rootM.clone())
        .multiply(tmpM.makeTranslation(pivot[0] - pp[0], pivot[1] - pp[1], pivot[2] - pp[2]))
        .multiply(new THREE.Matrix4().makeRotationFromQuaternion(qa));
    }
    const P = geo.attributes.position.array, N = geo.attributes.normal.array;
    minY = Infinity;
    for (const el of els) {
      const bp = BONE[el.rest.bone][1], c = el.rest.center;
      const R = boneW[el.rest.bone].clone().multiply(tmpM.makeTranslation(c[0] - bp[0], c[1] - bp[1], c[2] - bp[2]));
      R.decompose(tmpP, tmpQ, v);
      if (el === headEl) head.copy(tmpP);
      for (let i = 0; i < el.count; i++) {
        const o3 = (el.start + i) * 3, l3 = i * 3;
        v.set(el.local[l3], el.local[l3 + 1], el.local[l3 + 2]).applyQuaternion(tmpQ).add(tmpP);
        n.set(el.localN[l3], el.localN[l3 + 1], el.localN[l3 + 2]).applyQuaternion(tmpQ);
        P[o3] = v.x; P[o3 + 1] = v.y; P[o3 + 2] = v.z;
        N[o3] = n.x; N[o3 + 1] = n.y; N[o3 + 2] = n.z;
        if (v.y < minY) minY = v.y;
      }
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.normal.needsUpdate = true;
    geo.computeBoundingSphere();
    // in der Ziel-Pose steht der tiefste Punkt auf dem Boden
    object.position.set(0, -minY * w, 0);
  }

  update(0, 0);
  const height = 32;

  return {
    object, mesh, update, height,
    headPos: out => out.copy(head).add(object.position),
    // Matrix eines Bones: bildet Skin-Koordinaten der Ruhelage in den Modellraum der aktuellen Pose ab
    bone: (name, out) => {
      const bp = BONE[name][1];
      return out.makeTranslation(object.position.x, object.position.y, object.position.z)
        .multiply(boneW[name]).multiply(tmpM.makeTranslation(-bp[0], -bp[1], -bp[2]));
    },
    // Punkt (Skin-Koordinaten der Ruhelage) im Modellraum der aktuellen Pose
    point: (bone, p, out) => {
      const bp = BONE[bone][1];
      return out.set(p[0] - bp[0], p[1] - bp[1], p[2] - bp[2]).applyMatrix4(boneW[bone]).add(object.position);
    },
  };
}
