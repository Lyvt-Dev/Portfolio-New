// Laptop aus Blockbench (assets/models/laptop.bbmodel): Unterteil + aufklappbarer Bildschirm.
import * as THREE from '../vendor/three.module.min.js';
import { cubeGeometry, loadTexture } from './bbmodel.js';

const DEG = Math.PI / 180;
export const OPEN = 18;      // Grad, Bildschirm etwas nach hinten geneigt
export const CLOSED = -90;   // Bildschirm liegt auf der Tastatur

export async function loadLaptop(url) {
  const model = await (await fetch(url)).json();
  const texW = model.resolution?.width || 64, texH = model.resolution?.height || 64;
  const tex = await loadTexture(model.textures[0].source);
  const mat = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5 });

  const mesh = el => {
    const g = cubeGeometry(el.from, el.to, el.faces, texW, texH, el.origin);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2));
    geo.setIndex(g.idx);
    const m = new THREE.Mesh(geo, mat);
    m.position.fromArray(el.origin);
    return m;
  };
  const base = model.elements.find(e => e.name === 'base');
  const disp = model.elements.find(e => e.name === 'display');

  const object = new THREE.Group();
  object.add(mesh(base));
  const lid = new THREE.Group();          // Drehpunkt am Scharnier
  lid.position.fromArray(disp.origin);
  const dm = mesh(disp);
  dm.position.set(0, 0, 0);
  lid.add(dm);
  object.add(lid);
  object.matrixAutoUpdate = false;

  // open: 0 = zu, 1 = offen
  function setOpen(open) {
    lid.rotation.x = (CLOSED + (OPEN - CLOSED) * open) * DEG;
    // zugeklappt etwas anheben, damit der Deckel nicht im Unterteil steckt
    lid.position.y = disp.origin[1] + 0.5 * (1 - open);
  }
  setOpen(0);
  return { object, setOpen };
}
