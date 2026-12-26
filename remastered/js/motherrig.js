// The Mother's body language, posed in code on her own bones: two scythe arms, the head, and the tentacles. A pose is a
// handful of numbers; the rig eases from one to the next (slow wind-up, fast strike) and adds breathing and writhing.
import { THREE } from './core.js';

const REST = { lift: [0, 0], fwd: [0, 0], fold: [0, 0], head: 0, yaw: 0, lean: 0, tent: 0, curl: 0, wave: 0.1, waveSpeed: 1.6, rise: 0.38, reach: 0.4 };
export const POSES = {
  idle: {},
  roar: { lift: [0.75, 0.75], fwd: [-0.25, -0.25], fold: [-0.3, -0.3], head: 0.45, lean: 0.16, tent: 0.35, curl: 0.25, wave: 0.2, waveSpeed: 7, rise: 0.8, reach: 0.1 },
  slamUp: { lift: [1.25, 1.25], fwd: [0.2, 0.2], fold: [-0.2, -0.2], head: 0.3, lean: 0.26, tent: 0.3, curl: 0.2, wave: 0.05, rise: 0.75, reach: 0 },
  slamDown: { lift: [-0.35, -0.35], fwd: [1.0, 1.0], fold: [0.25, 0.25], head: -0.35, lean: -0.22, tent: -0.05, curl: 0, wave: 0.03, rise: 0.8, reach: 1.5 },
  swipeUp0: { lift: [0.8, 0], fwd: [-0.75, 0.1], fold: [-0.35, 0], head: 0.1, yaw: 0.35, lean: 0.05, tent: 0.08, curl: 0.1 },
  swipe0: { lift: [0.05, 0.1], fwd: [1.5, -0.2], fold: [0.35, 0], head: -0.1, yaw: -0.45, lean: -0.16, tent: 0.05, curl: 0.1 },
  swipeUp1: { lift: [0, 0.8], fwd: [0.1, -0.75], fold: [0, -0.35], head: 0.1, yaw: -0.35, lean: 0.05, tent: 0.08, curl: 0.1 },
  swipe1: { lift: [0.1, 0.05], fwd: [-0.2, 1.5], fold: [0, 0.35], head: -0.1, yaw: 0.45, lean: -0.16, tent: 0.05, curl: 0.1 },
  spores: { lift: [-0.15, -0.15], fwd: [-0.3, -0.3], fold: [0.2, 0.2], head: 0.15, lean: 0.08, tent: 1.6, curl: 0.5, wave: 0.16, waveSpeed: 5, rise: 1, reach: 0.55 },
  spray: { lift: [0.3, 0.3], fwd: [-0.45, -0.45], fold: [-0.2, -0.2], head: -0.05, lean: -0.12, tent: 0.12, curl: 0.1, wave: 0.16, waveSpeed: 4 },
  dead: { lift: [-0.5, -0.5], fwd: [0.35, 0.35], fold: [0.5, 0.5], head: -0.75, lean: -0.42, tent: -0.12, curl: -0.18, wave: 0, rise: 0.05, reach: 0.9 },
};
const ARMS = [['bone_8', 'bone_9', 'bone_10', 'bone_11', 'bone_12'], ['bone_13', 'bone_14', 'bone_15', 'bone_16', 'bone_17']]; // +Z side, -Z side
const TENTACLES = [
  ['bone_50', 'bone_51', 'bone_52', 'bone_53'], ['bone_54', 'bone_55', 'bone_56', 'bone_57', 'bone_58'],
  ['bone_59', 'bone_60', 'bone_61', 'bone_62', 'bone_63'], ['bone_43', 'bone_44', 'bone_45', 'bone_46', 'bone_47', 'bone_48'],
  ['bone_68', 'bone_69', 'bone_70', 'bone_71'], ['bone_72', 'bone_73', 'bone_74', 'bone_75'],
  ['bone_83', 'bone_84', 'bone_85'],
];
const BEND = [0.12, 0.06, 1, 0.05, 1, 1, 1]; // the three front tentacles carry the body's skin with them, so they may only bend a little
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const _q = new THREE.Quaternion(), _v = new THREE.Vector3();

// Six more tentacles that uncoil from behind her: her own front ones are part of her skirt and can't rise. One instanced
// mesh; each tentacle is a chain of overlapping beads, thick at the root, with a glowing tip.
const N = 6, SEG = 16, LEN = 0.6;
function backTentacles(holder) {
  const mat = new THREE.MeshStandardMaterial({ color: 0x4a4052, roughness: 0.42, metalness: 0.15, envMapIntensity: 0.7 });
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), mat, N * SEG); mesh.castShadow = true; mesh.frustumCulled = false; holder.add(mesh);
  const tipMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 2.4, 2) });
  const tips = []; for (let i = 0; i < N; i++) { const o = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), tipMat); holder.add(o); tips.push(o); }
  const p = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), M = new THREE.Matrix4();
  return {
    tips,
    update(rise, reach, t, amp) { // rise 0..1: how far they are out; reach: how far they arch over towards the player (+Z)
      for (let i = 0; i < N; i++) {
        const s = i % 2 ? 1 : -1, k = (i >> 1), a = Math.PI + s * (0.35 + k * 0.42); // fan behind her
        p.set(-s * (1.1 + k * 0.75), -0.2, Math.cos(a) * 1.4);
        const h = rise * (1 - k * 0.12); // outer ones stay lower
        let pitch = -0.35 * (1 - h) - 0.12, roll = -s * (0.22 + k * 0.26);
        for (let j = 0; j < SEG; j++) {
          const w = j / (SEG - 1), wave = Math.sin(t * 1.3 - j * 0.45 + i * 1.9) * amp;
          pitch += (reach * 0.16 * w + (1 - h) * 0.3 * w) + wave * 0.06; roll += Math.cos(t * 0.9 - j * 0.4 + i * 2.3) * amp * 0.07 + s * h * 0.012;
          d.set(Math.sin(roll) * Math.cos(pitch), Math.cos(pitch) * Math.cos(roll), Math.sin(pitch)).normalize();
          p.addScaledVector(d, LEN * (0.25 + 0.75 * h));
          const r = 0.42 * (1 - w * 0.82); q.setFromUnitVectors(Y, d); sc.set(r, LEN * 0.85, r);
          mesh.setMatrixAt(i * SEG + j, M.compose(p, q, sc));
        }
        tips[i].position.copy(p).addScaledVector(d, 0.3); tips[i].scale.setScalar(0.5 + h);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

export function makeMotherRig(model, holder = null) {
  const byName = {}; model.traverse((o) => { if (o.isBone) byName[o.name.replace(/^tripo[:]*/, '')] = o; });
  if (!byName.bone_8 || !byName.Head_2) return null; // some other model
  model.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const at = (b) => new THREE.Vector3().setFromMatrixPosition(b.matrixWorld).applyMatrix4(inv); // rest position, model space
  const used = new Map();
  const bone = (name) => { // a bone plus what's needed to turn it about an axis given in model space
    const b = byName[name]; if (!b) return null;
    if (used.has(b)) return used.get(b);
    const pr = new THREE.Quaternion(); for (let p = b.parent; p && p !== model; p = p.parent) pr.premultiply(p.quaternion);
    const r = { b, pr, pi: pr.clone().invert(), base: b.quaternion.clone() }; used.set(b, r); return r;
  };
  const chain = (names) => {
    const bones = names.map(bone).filter(Boolean); if (bones.length < 2) return null;
    const d = at(bones[bones.length - 1].b).sub(at(bones[0].b)); d.y = 0; d.normalize();
    return { bones, axis: new THREE.Vector3().crossVectors(d, Y).normalize(), side: new THREE.Vector3().copy(Y), tip: bones[bones.length - 1].b, ph: bones[0].b.id * 1.7 };
  };
  const arms = ARMS.map(chain), tents = TENTACLES.map((n, i) => { const c = chain(n); if (c) c.k = BEND[i]; return c; }).filter(Boolean);
  const body = bone('0_Left_Limb_0'), neck = bone('Head_1'), head = bone('Head_2'), eye = byName.Head_3 || byName.Head_2;
  const turn = (r, axis, a) => { if (!r || !a) return; _v.copy(axis).applyQuaternion(r.pi); r.b.quaternion.premultiply(_q.setFromAxisAngle(_v, a)); };
  const back = holder ? backTentacles(holder) : null;
  const cur = JSON.parse(JSON.stringify(REST)); let target = REST, rate = 4, t = Math.random() * 10;
  return {
    pose: 'idle',
    // name: which pose to move to; speed: how fast (about 3 = slow wind-up, 14 = strike)
    set(name, speed = 4) { this.pose = name; target = { ...REST, ...POSES[name] }; rate = speed; },
    update(dt) {
      for (const r of used.values()) r.b.quaternion.copy(r.base); // back to the sculpted pose, then lay this frame's over it
      const k = 1 - Math.exp(-rate * dt); t += dt * cur.waveSpeed;
      for (const n in cur) { if (Array.isArray(cur[n])) { cur[n][0] += (target[n][0] - cur[n][0]) * k; cur[n][1] += (target[n][1] - cur[n][1]) * k; } else cur[n] += (target[n] - cur[n]) * k; }
      turn(body, Z, cur.lean); turn(neck, Z, cur.head * 0.4); turn(head, Z, cur.head * 0.6); turn(body, Y, cur.yaw * 0.6); turn(head, Y, cur.yaw * 0.4);
      arms.forEach((A, i) => {
        if (!A) return; const s = i ? -1 : 1, br = Math.sin(t * 0.7 + i * 2) * cur.wave * 0.4;
        turn(A.bones[0], X, -s * (cur.lift[i] * 0.6 + br)); turn(A.bones[0], Y, s * cur.fwd[i] * 0.6);
        turn(A.bones[1], X, -s * cur.lift[i] * 0.4); turn(A.bones[1], Y, s * cur.fwd[i] * 0.4);
        turn(A.bones[2], Z, -cur.fold[i]); turn(A.bones[3], Z, -cur.fold[i] * 0.5);
      });
      for (const T of tents) T.bones.forEach((r, i) => {
        const w = (i + 1) / T.bones.length;
        turn(r, T.axis, T.k * ((i < 2 ? cur.tent * 0.5 : 0) + cur.curl * w * 0.6 + Math.sin(t - i * 0.8 + T.ph) * cur.wave * w * 1.4));
        turn(r, T.side, T.k * Math.sin(t * 0.8 - i * 0.7 + T.ph * 2) * cur.wave * w);
      });
      if (back) back.update(cur.rise, cur.reach, t, 0.35 + cur.wave * 2);
    },
    eye(out) { return eye.getWorldPosition(out); },
    tip(i, out) { return (back ? back.tips[i % N] : tents[i % tents.length].tip).getWorldPosition(out); },
    scythe(i, out) { return arms[i].tip.getWorldPosition(out); },
  };
}
