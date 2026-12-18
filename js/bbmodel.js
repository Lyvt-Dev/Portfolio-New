// Lädt eine Blockbench-.bbmodel (Würfel-Modelle) 1:1 in three.js:
// Gruppen-Hierarchie, Pivots, Rotationen (Euler ZYX wie Blockbench), Würfel-Rotationen, Inflate, Pro-Flächen-UV.
import * as THREE from '../vendor/three.module.min.js';

const DEG = Math.PI / 180;

// UV-Ausrichtung pro Fläche wie im Java-Blockmodell (so rechnet auch Blockbench):
// [konstante Achse, Seite, u-Achse, u läuft von min→max?, v-Achse, v läuft von min→max?]
const FACES = {
  north: { k: 2, side: -1, a: 0, aRev: true,  b: 1, bRev: true },
  south: { k: 2, side: 1,  a: 0, aRev: false, b: 1, bRev: true },
  east:  { k: 0, side: 1,  a: 2, aRev: true,  b: 1, bRev: true },
  west:  { k: 0, side: -1, a: 2, aRev: false, b: 1, bRev: true },
  up:    { k: 1, side: 1,  a: 0, aRev: false, b: 2, bRev: false },
  down:  { k: 1, side: -1, a: 0, aRev: false, b: 2, bRev: true },
};

export function cubeGeometry(from, to, faces, texW, texH, origin) {
  const pos = [], nor = [], uv = [], idx = [];
  for (const [name, f] of Object.entries(faces)) {
    const F = FACES[name];
    if (!F || f.texture === null || f.texture === undefined || !f.uv) continue;
    let [u0, v0, u1, v1] = f.uv;
    const base = pos.length / 3;
    const n = [0, 0, 0]; n[F.k] = F.side;
    const A0 = F.aRev ? to[F.a] : from[F.a], A1 = F.aRev ? from[F.a] : to[F.a];
    const B0 = F.bRev ? to[F.b] : from[F.b], B1 = F.bRev ? from[F.b] : to[F.b];
    const c = F.side > 0 ? to[F.k] : from[F.k];
    // UV-Ecken, optional gedreht (Blockbench: 0/90/180/270)
    let corners = [[u0, v0], [u1, v0], [u0, v1], [u1, v1]];
    const r = ((f.rotation || 0) % 360 + 360) % 360;
    for (let i = 0; i < r / 90; i++) corners = [corners[2], corners[0], corners[3], corners[1]];
    [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([s, t], i) => {
      const p = [0, 0, 0];
      p[F.k] = c; p[F.a] = A0 + (A1 - A0) * s; p[F.b] = B0 + (B1 - B0) * t;
      pos.push(p[0] - origin[0], p[1] - origin[1], p[2] - origin[2]);
      nor.push(...n);
      uv.push(corners[i][0] / texW, 1 - corners[i][1] / texH);
    });
    const e1 = [0, 0, 0], e2 = [0, 0, 0];
    e1[F.a] = A1 - A0; e2[F.b] = B1 - B0;
    const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    if (cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] > 0) idx.push(base, base + 1, base + 3, base, base + 3, base + 2);
    else idx.push(base, base + 3, base + 1, base, base + 2, base + 3);
  }
  return { pos, nor, uv, idx };
}

function mergeInto(acc, g, matrix) {
  const off = acc.pos.length / 3;
  const v = new THREE.Vector3(), nv = new THREE.Vector3();
  const nm = new THREE.Matrix3().getNormalMatrix(matrix);
  for (let i = 0; i < g.pos.length; i += 3) {
    v.set(g.pos[i], g.pos[i + 1], g.pos[i + 2]).applyMatrix4(matrix);
    nv.set(g.nor[i], g.nor[i + 1], g.nor[i + 2]).applyMatrix3(nm).normalize();
    acc.pos.push(v.x, v.y, v.z);
    acc.nor.push(nv.x, nv.y, nv.z);
  }
  acc.uv.push(...g.uv);
  for (const i of g.idx) acc.idx.push(i + off);
}

function toGeometry(acc) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(acc.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(acc.nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(acc.uv, 2));
  g.setIndex(acc.idx);
  return g;
}

// 3D-Layer-Pixel oben/unten lagen in den generierten Modellen gespiegelt – hier korrigieren
// (oben: in x und z um die Mitte des Grundwürfels spiegeln, unten: nur in x).
export function fixLayerVoxels(elements, groupsByChild) {
  const byGroup = new Map();
  for (const e of elements) {
    const g = groupsByChild.get(e.uuid) || 'root';
    if (!byGroup.has(g)) byGroup.set(g, []);
    byGroup.get(g).push(e);
  }
  for (const list of byGroup.values()) {
    const base = list.find(e => !/^(up|down|north|south|east|west)_\d+_\d+$/.test(e.name));
    if (!base) continue;
    const cx = (base.from[0] + base.to[0]) / 2, cz = (base.from[2] + base.to[2]) / 2;
    for (const e of list) {
      const m = /^(up|down)_\d+_\d+$/.exec(e.name);
      if (!m) continue;
      [e.from[0], e.to[0]] = [2 * cx - e.to[0], 2 * cx - e.from[0]];
      if (m[1] === 'up') [e.from[2], e.to[2]] = [2 * cz - e.to[2], 2 * cz - e.from[2]];
    }
  }
}

export function loadTexture(src) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const t = new THREE.Texture(img);
      t.magFilter = THREE.NearestFilter;
      t.minFilter = THREE.NearestFilter;
      t.generateMipmaps = false;
      t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true;
      res(t);
    };
    img.onerror = rej;
    img.src = src;
  });
}

// Gibt { root, bounds } zurück. root enthält die Gruppen als verschachtelte THREE.Groups.
export async function loadBBModel(url) {
  const model = await (await fetch(url)).json();
  const texW = model.resolution?.width || 64, texH = model.resolution?.height || 64;
  const tex = await loadTexture(model.textures[0].source);
  const mat = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5 });

  const elements = new Map(model.elements.map(e => [e.uuid, e]));
  const groups = new Map((model.groups || []).map(g => [g.uuid, g]));

  // Eltern-Gruppe jedes Elements aus dem Outliner
  const groupsByChild = new Map();
  (function walk(nodes, parent) {
    for (const n of nodes) {
      if (typeof n === 'string') { if (parent) groupsByChild.set(n, parent); }
      else { walk(n.children || [], n.uuid); }
    }
  })(model.outliner, null);
  fixLayerVoxels(model.elements, groupsByChild);

  const root = new THREE.Group();

  function build(nodes, parentObj, parentOrigin) {
    const acc = { pos: [], nor: [], uv: [], idx: [] };
    for (const n of nodes) {
      if (typeof n === 'string') {
        const e = elements.get(n);
        if (!e || e.visibility === false || e.export === false || e.type && e.type !== 'cube') continue;
        const inf = e.inflate || 0;
        const from = e.from.map(x => x - inf), to = e.to.map(x => x + inf);
        const o = e.origin || [0, 0, 0];
        const geo = cubeGeometry(from, to, e.faces, texW, texH, o);
        const m = new THREE.Matrix4();
        const r = e.rotation || [0, 0, 0];
        m.makeRotationFromEuler(new THREE.Euler(r[0] * DEG, r[1] * DEG, r[2] * DEG, 'ZYX'));
        m.setPosition(o[0] - parentOrigin[0], o[1] - parentOrigin[1], o[2] - parentOrigin[2]);
        mergeInto(acc, geo, m);
      } else {
        const g = groups.get(n.uuid) || n;
        if (g.visibility === false) continue;
        const o = g.origin || [0, 0, 0];
        const obj = new THREE.Group();
        obj.name = g.name || '';
        obj.userData.bone = true;
        obj.position.set(o[0] - parentOrigin[0], o[1] - parentOrigin[1], o[2] - parentOrigin[2]);
        const r = g.rotation || [0, 0, 0];
        obj.rotation.set(r[0] * DEG, r[1] * DEG, r[2] * DEG, 'ZYX');
        parentObj.add(obj);
        build(n.children || [], obj, o);
      }
    }
    if (acc.idx.length) parentObj.add(new THREE.Mesh(toGeometry(acc), mat));
  }
  build(model.outliner, root, [0, 0, 0]);

  root.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(root);
  return { root, bounds };
}
