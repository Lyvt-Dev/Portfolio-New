// Walk-Animation aus succubus.bbmodel (animation.succubus.walk, 1 s Loop), übertragen auf unsere Rigs.
// Werte in Grad wie in Blockbench, additiv auf eine neutrale Pose. Flügel/Schwanz/Haare gibt es bei uns nicht.
import * as THREE from '../vendor/three.module.min.js';

const R = Math.PI / 180;
const sin = d => Math.sin(d * R), cos = d => Math.cos(d * R);

// a = anim_time * 360
const CURVES = {
  // Seite bei -x (im Succubus-Modell "right_*")
  legNeg:     a => [sin(a) * 24, 0, 1.5],
  shinNeg:    a => [Math.max(0, cos(a)) * -32 - 4, 0, 0],
  armNeg:     a => [sin(a) * -16, 0, -6],
  forearmNeg: a => [12 - sin(a) * 8, 0, 0],
  // Seite bei +x ("left_*")
  legPos:     a => [sin(a) * -24, 0, -1.5],
  shinPos:    a => [Math.max(0, -cos(a)) * -32 - 4, 0, 0],
  armPos:     a => [sin(a) * 16, 0, 6],
  forearmPos: a => [12 + sin(a) * 8, 0, 0],
  // Rumpf: body + hips zusammen auf den unteren Teil, chest auf den oberen
  lower:      a => [-2, sin(a) * 9, sin(a) * 2 - sin(a) * 5],
  upper:      a => [cos(a * 2) * 0.8, sin(a) * -7, sin(a) * -2],
  head:       a => [-(1 - cos(a * 2) * 0.8), sin(a) * 4, sin(a - 30) * 3],
};

// Bone-Namen unserer Modelle -> Kurve (R15 und R6). "Left" liegt bei uns auf -x.
const MAP = {
  LeftUpperLeg: 'legNeg', LeftLowerLeg: 'shinNeg', LeftUpperArm: 'armNeg', LeftLowerArm: 'forearmNeg',
  RightUpperLeg: 'legPos', RightLowerLeg: 'shinPos', RightUpperArm: 'armPos', RightLowerArm: 'forearmPos',
  LowerTorso: 'lower', UpperTorso: 'upper', Head: 'head',
  'Left Leg': 'legNeg', 'Left Arm': 'armNeg', 'Right Leg': 'legPos', 'Right Arm': 'armPos',
  Waist: 'lower', Body: 'upper',
};

export const WALK_CYCLE = 1; // Sekunden pro Doppelschritt (wie im Original)

// Höhe des Körpers über dem Boden (root-Position der Animation)
export const walkBob = a => 0.281 + cos(a * 2) * 0.228 + sin(a * 2) * 0.184;

// Sammelt alle Bones eines geladenen Modells mit ihrer Blockbench-Pose
export function collectBones(root) {
  const bones = [];
  root.traverse(o => {
    if (o.userData.bone) bones.push({ obj: o, pose: o.quaternion.clone(), curve: CURVES[MAP[o.name]] || null });
  });
  return bones;
}

const e = new THREE.Euler(0, 0, 0, 'ZYX');
const q = new THREE.Quaternion();

// t = Animationszeit in s, w = 0 → reine Walk-Animation, 1 → Blockbench-Pose
export function applyWalk(bones, t, w) {
  const a = (t / WALK_CYCLE) * 360;
  for (const b of bones) {
    if (b.curve) {
      const [x, y, z] = b.curve(a);
      e.set(x * R, y * R, z * R, 'ZYX');
      q.setFromEuler(e);
    } else {
      q.identity();
    }
    b.obj.quaternion.copy(q).slerp(b.pose, w);
  }
}

// Walk-Rotation (Grad) für einen Bone-Namen, oder null wenn der Bone nicht animiert wird
export function walkEuler(name, t) {
  const c = CURVES[MAP[name]];
  return c ? c((t / WALK_CYCLE) * 360) : null;
}
