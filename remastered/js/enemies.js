// Hostiles: 10 enemy archetypes + the Colossus boss, elite modifiers, status effects, AI, projectiles and breakable bodies.
import { G, THREE, rand, randi, pick, clamp, lerp, damp, angleDiff, colliders, rayBox, resolveCylinder, groundAt, lineOfSight, raycastWorld, makeHit, raySphere } from './core.js';
import * as A from './audio.js';
import * as FX from './fx.js';
import { W } from './weapons.js';
import { world } from './world.js';
import { makeMotherRig } from './motherrig.js';
import { ASSETS } from './assets.js';
import { MODELS as NEW_MODELS, HIT as NEW_HIT, STYLE as NEW_STYLE, familyMats, bake } from './enemyModels.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

// ---------------- remaster: animated robot enemies (CC0 "RobotExpressive" by Quaternius) ----------------
const ROBOT_TYPES = {
  trooper:    { h: 1.85, color: 0x3d5068, grey: 0x9aa3ad, gun: true },
  ripper:     { h: 1.3, color: 0x8a1c1c, grey: 0x5a5f66, blades: true },
  volatile:   { h: 1.0, color: 0x1e1e22, grey: 0x4a4f56, core: true },
  spitter:    { h: 1.6, color: 0x4f7a26, grey: 0x7a8070, sac: true },
  juggernaut: { h: 2.9, color: 0x2a2e34, grey: 0x5e646c, pods: true, gun: true },
};
const ROBOT_HIT = (h) => [[0, 0.83 * h, 0.04 * h, 0.17 * h, 'head'], [0, 0.6 * h, 0, 0.19 * h, 'body'], [0, 0.4 * h, 0, 0.16 * h, 'body'], [0, 0.17 * h, 0, 0.14 * h, 'body']];
const corpses = [];
function buildRobot(typeId, mats, P) {
  const RB = ROBOT_TYPES[typeId], A0 = ASSETS.robot, h = RB.h;
  const g = new THREE.Group();
  const m = cloneSkinned(A0.scene);
  const k = h / A0.height;
  m.scale.multiplyScalar(k); m.position.y = -A0.minY * k;
  g.add(m);
  const bones = {};
  m.traverse((o) => {
    if (o.isBone && !bones[o.name]) bones[o.name] = o;
    if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; const n = o.material.name; o.material = n === 'Main' ? mats.body : n === 'Grey' ? mats.dark : mats.black; }
  });
  const mixer = new THREE.AnimationMixer(m), actions = {};
  for (const clip of A0.animations) actions[clip.name] = mixer.clipAction(clip);
  for (const n of ['Death', 'Jump']) if (actions[n]) { actions[n].setLoop(THREE.LoopOnce, 1); actions[n].clampWhenFinished = true; }
  P.robot = { mixer, actions, cur: null };
  P.attach = [];
  const att = (obj, boneName, off) => { const b = bones[boneName]; if (!b) return; g.add(obj); P.attach.push({ obj, b, off }); };
  // glowing eyes on the visor
  for (const x of [-0.055, 0.055]) { const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028 * h, 8, 6), mats.eye); att(eye, 'Head', new THREE.Vector3(x * h, 0.08 * h, 0.15 * h)); }
  if (RB.gun) {
    const gun = new THREE.Group(); const s = h / 1.85;
    gun.add(Object.assign(new THREE.Mesh(new THREE.BoxGeometry(0.09 * s, 0.11 * s, 0.62 * s), mats.dark), { castShadow: true }));
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.095 * s, 0.025 * s, 0.4 * s), mats.eye); strip.position.y = 0.04 * s; gun.add(strip);
    const tip = new THREE.Object3D(); tip.position.z = 0.36 * s; gun.add(tip); P.muzzleObj = tip;
    att(gun, 'LowerArm.R', new THREE.Vector3(0, 0, 0.22 * s)); P.gun = gun;
  }
  if (RB.blades) { P.blades = []; for (const side of ['L', 'R']) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.09, 0.75), mats.blade); b.geometry.translate(0, 0, 0.35); att(b, 'LowerArm.' + side, new THREE.Vector3(0, 0, 0.1)); P.blades.push(b); } }
  if (RB.core) { P.core = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), mats.eye); att(P.core, 'Torso', new THREE.Vector3(0, 0.02, 0.17)); }
  if (RB.sac) { P.sac = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), mats.sac); att(P.sac, 'Torso', new THREE.Vector3(0, 0.12, -0.3)); P.muzzle = new THREE.Vector3(0, 1.25, 0.4); }
  if (RB.pods) {
    P.pods = [];
    for (const side of ['L', 'R']) {
      const pod = new THREE.Group(); const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.42, 0.62), mats.dark); box.castShadow = true; pod.add(box);
      for (let i = 0; i < 4; i++) { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 8), mats.eye); t.rotation.x = Math.PI / 2; t.position.set((i % 2 - 0.5) * 0.2, (Math.floor(i / 2) - 0.5) * 0.18, 0.32); pod.add(t); }
      att(pod, 'Shoulder.' + side, new THREE.Vector3(side === 'L' ? 0.12 : -0.12, 0.35, -0.05)); P.pods.push(pod);
    }
  }
  robotPlay({ P }, 'Idle');
  return g;
}
// ---------------- remaster: enemies made with Tripo from the concept art, rigged and animated there ----------------
// Clip names map onto the same states the robot enemies use.
const TRIPO = {
  trooper:    { model: 'trooper', h: 1.95, attack: 'shoot', muzzle: ['R_Hand', 0, 0, 0.12] },
  juggernaut: { model: 'juggernaut', h: 3.0, attack: 'shoot', muzzle: ['R_Hand', 0, 0, 0.3], pods: ['Spine02', 0.55, 0.45, -0.2] },
  spitter:    { model: 'spitter', h: 1.95, attack: 'slash', muzzle: ['R_Hand', 0, 0, 0.15], sac: ['R_Forearm', 0, 0, 0.04] },
  ripper:     { model: 'ripper', h: 1.25, quad: true },
  volatile:   { model: 'volatile', h: 1.2, static: true, walker: true, core: [0.62, 0.2] }, // a three-legged walking mine
};
// Each later mission brings its own creatures: every role has its own model, and models with
// no rig (floating things, the trench boss) are animated in code instead. 'static' models keep the original procedural
// archetype's parts (hidden) so that type's AI still has its rotors, arms and gun mounts to drive.
const BIPED = (model, h, x = {}) => ({ model, h, muzzle: ['R_Hand', 0, 0, 0.12], ...x });
const TRIPO_SETS = {
  veil: {
    trooper: BIPED('veilborn', 2.05),
    spitter: BIPED('acolyte', 2.15, { sac: ['R_Forearm', 0, 0, 0.04] }),
    ripper: BIPED('veilstalker', 1.85),
    juggernaut: BIPED('veilbrute', 3.2, { pods: ['Spine02', 0.55, 0.45, -0.2], wide: 1.7 }),
    wasp: { model: 'drifter', h: 1.0, static: true },
    hive: { model: 'brooddrifter', h: 1.25, static: true, long: 1 },
    volatile: { model: 'sporemine', h: 0.95, static: true, lift: 0.45, core: [0.55, 0.2] },
  },
  ashfall: {
    trooper: BIPED('ghoul', 1.9),
    spitter: BIPED('glowspitter', 1.9, { sac: ['Head', 0, -0.05, 0.04] }),
    ripper: { model: 'hound', h: 1.3, quad: true, rot: 0, alt: BIPED('ghoul', 1.75, { tint: 0xc08060 }) }, // a mutant hound (a feral ghoul if it can't load)
    volatile: BIPED('bloater', 1.85, { core: true, wide: 1.8 }),
    juggernaut: BIPED('behemoth', 3.3, { pods: ['Spine02', 0.55, 0.45, -0.2], wide: 1.8 }),
  },
  abyss: {
    trooper: BIPED('deepone', 2.0),
    spitter: BIPED('brinecaster', 2.05, { sac: ['R_Forearm', 0, 0, 0.04] }),
    ripper: BIPED('trenchstalker', 1.85),
    juggernaut: BIPED('abyssalhulk', 3.3, { spread: [0.45, 0.3], stiff: ['R_Forearm', 'R_ForearmTwist01', 'R_ForearmTwist02', 'R_Hand'], pods: ['Spine02', 0.55, 0.45, -0.2], wide: 1.8 }),
    wasp: { model: 'lantern', h: 1.0, static: true, long: 0.7 },
    hive: { model: 'broodqueen', h: 1.3, static: true, long: 1 },
    volatile: { model: 'bloommine', h: 1.0, static: true, lift: 0.4, core: [0.55, 0.2] },
    colossus: { model: 'mother', h: 7.0, static: true, heavy: true, rig: true },
  },
};
// the creature models for the current mission (falls back to Mission 1's set)
function tripoFor(typeId) {
  const set = G.level && G.level.def.enemySet && TRIPO_SETS[G.level.def.enemySet];
  let C = set ? set[typeId] : TRIPO[typeId];
  if (C && C.alt && !(ASSETS.enemies && ASSETS.enemies[C.model])) C = C.alt;
  return C && ASSETS.enemies && ASSETS.enemies[C.model] ? C : null;
}
// Tripo's 'shoot' preset is a dive into a sideways kneel, so shooters keep their gait and fire straight ahead instead.
const CLIP_STATE = { idle: 'Idle', walk: 'Walking', run: 'Running', slash: 'Punch', fall: 'Death', 'preset:quadruped:walk': 'Walking' };
// Floaters and walkers: spheres around the model where it is really drawn (its underside sits 'lift' above the enemy's position).
function staticHits(C) {
  const h = C.h, y = (C.lift || 0) + h * 0.52, H = [[0, y + h * 0.06, h * 0.3, h * 0.22, 'head'], [0, y, 0, h * 0.5, 'body']];
  if (C.long) H.push([0, y, C.long * h * 0.75, h * 0.4, 'body'], [0, y, -C.long * h * 0.75, h * 0.35, 'body']), H[0][2] = C.long * h * 1.05;
  return H;
}
function tripoHits(C, h) {
  if (C.quad) return [[0, 0.78 * h, 0.3 * h, 0.2 * h, 'head'], [0, 0.6 * h, -0.02 * h, 0.36 * h, 'body'], [0, 0.3 * h, 0, 0.32 * h, 'body']];
  const w = C.wide || (C.model === 'juggernaut' ? 1.35 : 1);
  return [[0, 0.88 * h, 0.02 * h, 0.085 * h * w, 'head'], [0, 0.68 * h, 0, 0.15 * h * w, 'body'], [0, 0.5 * h, 0, 0.14 * h * w, 'body'], [0, 0.25 * h, 0, 0.13 * h * w, 'body'],
    [-0.17 * h * w, 0.66 * h, 0.03 * h, 0.08 * h * w, 'body'], [0.17 * h * w, 0.66 * h, 0.03 * h, 0.08 * h * w, 'body']];
}
function buildTripo(C, mats, P) {
  const A0 = ASSETS.enemies[C.model], h = C.h;
  const g = new THREE.Group();
  const m = cloneSkinned(A0.scene);
  const k = h / A0.height;
  m.scale.multiplyScalar(k); m.position.y = -A0.minY * k;
  m.rotation.y = C.rot ?? -Math.PI / 2; // Tripo's rig faces +X; the game's enemies face +Z
  P.tripoModel = m; P.baseRot = m.rotation.y;
  g.add(m);
  const bones = {};
  m.traverse((o) => {
    if (o.isBone && !bones[o.name]) bones[o.name] = o;
    if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; o.material = mats.body; }
  });
  const mixer = new THREE.AnimationMixer(m), actions = {};
  for (const clip of A0.animations) { const st = CLIP_STATE[clip.name]; if (st && !actions[st]) actions[st] = mixer.clipAction(clip); }
  if (C.quad) { // the walker only has a walk cycle: idle is the same gait barely moving, running is it sped up
    const walk = A0.animations[0];
    actions.Idle = mixer.clipAction(walk.clone()); actions.Idle.timeScale = 0.12;
    actions.Running = mixer.clipAction(Object.assign(walk.clone(), { name: 'run' }));
    actions.Punch = mixer.clipAction(Object.assign(walk.clone(), { name: 'pounce' })); actions.Punch.timeScale = 2.5;
  }
  if (actions.Death) { actions.Death.setLoop(THREE.LoopOnce, 1); actions.Death.clampWhenFinished = true; }
  P.robot = { mixer, actions, cur: null, tripo: true };
  P.attach = [];
  const att = (obj, boneName, off) => { const b = bones[boneName]; if (!b) return null; g.add(obj); P.attach.push({ obj, b, off }); return obj; };
  if (C.muzzle) { const [b, x, y, z] = C.muzzle; P.muzzleObj = att(new THREE.Object3D(), b, new THREE.Vector3(x * h, y * h, z * h)); }
  if (C.pods) { const [b, x, y, z] = C.pods; P.pods = [-1, 1].map((sd) => att(new THREE.Object3D(), b, new THREE.Vector3(sd * x, y, z))).filter(Boolean); }
  if (C.sac) { const [b, x, y, z] = C.sac; P.sac = att(new THREE.Mesh(new THREE.SphereGeometry(0.075 * h, 14, 10), mats.sac), b, new THREE.Vector3(x * h, y * h, z * h)); } // acid gland on the weapon arm
  if (C.core) { // the bomb drone's glowing payload, slung under its body
    const spine = Object.keys(bones).find((n) => /Spine/i.test(n)) || Object.keys(bones)[0];
    P.core = att(new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), mats.eye), spine, new THREE.Vector3(0, -0.12, 0.05));
  }
  if (C.spread) P.spread = [['R_Upperarm', -C.spread[0]], ['L_Upperarm', C.spread[1]]].map(([n, a]) => [bones[n], a]).filter(([b]) => b);
  if (C.stiff) P.stiff = C.stiff.filter((n) => bones[n]).map((n) => [bones[n], bones[n].quaternion.clone(), bones[n].quaternion.clone()]); // hold these as sculpted (a great claw doesn't bend like a wrist)
  robotPlay({ P }, 'Idle');
  return g;
}
// A model with no rig: wrap the archetype's own procedural build (hidden, but still carrying the parts its AI moves) and
// show the Tripo mesh, which then bobs, sways, breathes and leans in code.
function buildStatic(C, mats, P, procedural) {
  const A0 = ASSETS.enemies[C.model], h = C.h, g = new THREE.Group();
  const proc = procedural(); proc.traverse((o) => { if (o.isMesh) o.visible = false; }); g.add(proc);
  const holder = new THREE.Group(); holder.position.y = C.lift || 0; g.add(holder);
  const anim = A0.animations && A0.animations.length;
  const m = anim ? cloneSkinned(A0.scene) : A0.scene.clone(true), k = h / A0.height;
  m.scale.setScalar(k); m.position.y = -A0.minY * k; m.rotation.y = C.rot ?? -Math.PI / 2; // Tripo models face +X
  m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = !anim; o.material = mats.body; } });
  holder.add(m);
  if (C.core) { P.core = new THREE.Mesh(new THREE.SphereGeometry(C.core[1] * h, 16, 12), mats.eye); P.core.position.set(0, h * C.core[0], 0); /* buried in the body until it swells to blow */ holder.add(P.core); }
  P.walker = !!C.walker; P.tripoModel = null; P.staticModel = holder; P.staticH = h; P.staticPh = Math.random() * 10;
  let mixer = { update() {}, timeScale: 1 };
  if (C.rig) P.mother = makeMotherRig(m, holder); // she is posed in code: Tripo's clip creases her front tentacles
  if (anim && !P.mother) { // a rigged floater (the drifter's tentacles): loop its one clip, a little out of step with the others
    mixer = new THREE.AnimationMixer(m); const a = mixer.clipAction(A0.animations[0]);
    a.timeScale = (C.animSpeed || 1) * rand(0.85, 1.15); a.play(); mixer.update(Math.random() * 3);
  }
  P.robot = { mixer, actions: {}, cur: null, tripo: true, static: true };
  return g;
}
function updateStatic(e, dt, spd) {
  const m = e.P.staticModel, h = e.P.staticH, t = G.time + e.P.staticPh, heavy = e.T.boss;
  const fz = e.frozen > 0 ? 0 : 1;
  const at = fz ? (e.stun > 0 ? dt * 0.2 : dt) : 0;
  e.P.robot.mixer.update(at); if (e.P.mother) e.P.mother.update(at);
  if (e.P.walker) { // stumps along on stiff legs: a hop and a roll per step, planted when it stops
    const w = Math.min(1, spd / 3) * fz; e.stepT = (e.stepT || 0) + dt * (4 + spd * 1.6) * fz;
    m.position.y = Math.abs(Math.sin(e.stepT)) * 0.09 * w;
    m.rotation.z = Math.cos(e.stepT) * 0.13 * w; m.rotation.x = damp(m.rotation.x, 0.12 * w, 6, dt); m.rotation.y = Math.sin(e.stepT) * 0.12 * w;
    return;
  }
  m.position.y = (m.userData.y0 ??= m.position.y) + Math.sin(t * (heavy ? 0.8 : 2.2)) * h * (heavy ? 0.015 : 0.06) * fz;
  const br = 1 + Math.sin(t * (heavy ? 1.1 : 3.1)) * (heavy ? 0.02 : 0.05) * fz;
  m.scale.set(1 / Math.sqrt(br), br, 1 / Math.sqrt(br));
  // lean into the direction of travel, sway while idle
  const c = Math.cos(e.yaw), s = Math.sin(e.yaw), fwd = e.vel.x * s + e.vel.z * c, side = e.vel.x * c - e.vel.z * s;
  m.rotation.x = damp(m.rotation.x, clamp(fwd * 0.05, -0.35, 0.35) + Math.sin(t * 1.3) * 0.04, 5, dt);
  m.rotation.z = damp(m.rotation.z, clamp(-side * 0.05, -0.35, 0.35) + Math.cos(t * 1.1) * 0.04, 5, dt);
  if (e.punchT > 0) m.rotation.x -= Math.sin(e.punchT / 0.7 * Math.PI) * 0.08;
  e.punchT = (e.punchT || 0) - dt;
}
// Enemies face the player while they strafe and back off. Turn the body part-way into the direction it is stepping (so a
// sideways move reads as a diagonal stride rather than a glide), play the walk backwards when it backpedals, and square
// up to the player while it is firing.
function tripoStride(e, dt, spd) {
  const m = e.P.tripoModel, R = e.P.robot;
  let want = 0, dir = 1;
  if (spd > 0.5 && !(e.burst > 0) && !(e.punchT > 0)) {
    const rel = angleDiff(e.yaw, Math.atan2(e.vel.x, e.vel.z)); // movement heading relative to facing
    if (Math.abs(rel) <= 1.75) want = clamp(rel, -0.8, 0.8);
    else { dir = -1; want = clamp(rel - Math.sign(rel) * Math.PI, -0.8, 0.8); }
  }
  e.strideYaw = (e.strideYaw || 0) + (want - (e.strideYaw || 0)) * Math.min(1, dt * 7);
  m.rotation.y = e.P.baseRot + e.strideYaw;
  for (const n of ['Walking', 'Running']) if (R.actions[n]) R.actions[n].timeScale = Math.abs(R.actions[n].timeScale) * dir;
}
function robotPlay(e, name, fade = 0.2) {
  const R = e.P.robot; if (!R || R.cur === name || !R.actions[name]) return;
  const next = R.actions[name]; next.reset().setEffectiveWeight(1).fadeIn(fade).play();
  if (R.cur && R.actions[R.cur]) R.actions[R.cur].fadeOut(fade);
  R.cur = name;
}
const _bw = new THREE.Vector3();
// Broad creatures: hold the arms out from the body so a big claw or fist isn't buried in the thigh (the clips are made for slim humans).
const _sq = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _ax = new THREE.Vector3();
function unspread(P) { if (P.stiff) for (const o of P.stiff) o[0].quaternion.copy(o[2]); if (P.spread) for (const o of P.spread) if (o[2]) o[0].quaternion.copy(o[2]); } // the mixer skips tracks that haven't changed, so undo first
function spreadArms(P) {
  if (P.stiff) for (const [b, q, was] of P.stiff) { was.copy(b.quaternion); b.quaternion.copy(q); }
  if (!P.spread) return;
  P.tripoModel.updateMatrixWorld(true);
  for (const o of P.spread) { const [b, a] = o; (o[2] ||= new THREE.Quaternion()).copy(b.quaternion); // turn the upper arm about the body's own front-back axis
    _ax.set(1, 0, 0).transformDirection(P.tripoModel.matrixWorld);
    b.parent.getWorldQuaternion(_pq); _ax.applyQuaternion(_pq.invert());
    b.quaternion.premultiply(_sq.setFromAxisAngle(_ax, a));
  }
}
function updateAttachments(e) {
  if (!e.P.attach) return;
  for (const a of e.P.attach) { a.b.getWorldPosition(_bw); e.group.worldToLocal(_bw); a.obj.position.copy(_bw).add(a.off); }
}
function updateRobot(e, dt, spd) {
  const R = e.P.robot;
  e.punchT = (e.punchT || 0) - dt;
  let want = 'Idle';
  if (e.attack === 'slam' || e.punchT > 0) want = 'Punch';
  else if (!e.grounded && !e.T.flying) want = 'Jump';
  else if (spd > 3.6) want = 'Running';
  else if (spd > 0.35) want = 'Walking';
  if (want === 'Running' && !R.actions.Running) want = 'Walking'; // the heavies and casters have no run
  robotPlay(e, want);
  if (R.actions.Running) R.actions.Running.timeScale = clamp(spd / 6, 0.7, 1.6);
  if (R.actions.Walking) R.actions.Walking.timeScale = clamp(spd / 2.2, 0.6, 1.5);
  if (R.static) { updateStatic(e, dt, spd); return; }
  if (R.tripo) tripoStride(e, dt, spd);
  unspread(e.P);
  R.mixer.update(e.frozen > 0 ? 0 : e.stun > 0 ? dt * 0.2 : dt);
  spreadArms(e.P);
  updateAttachments(e);
}

export const list = [];
const debris = [], eproj = [], pools = [], waves = [];
const hit = makeHit();
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _d = new THREE.Vector3(), _c = new THREE.Vector3();

// ---------------- archetypes ----------------
export const TYPES = {
  trooper:   { name: 'SENTINEL', hp: 70, speed: 4.2, r: 0.45, h: 1.85, score: 100, cost: 2, minWave: 1, color: 0x3b414c, eye: 0xff2a2a, ai: 'trooper', desc: 'Rifle drone. Strafes and fires bolt bursts.' },
  ripper:    { name: 'RIPPER', hp: 45, speed: 8.0, r: 0.5, h: 1.2, score: 90, cost: 1.5, minWave: 1, color: 0x4a2c2c, eye: 0xff8a10, ai: 'ripper', desc: 'Fast blade-limbed stalker. Pounces.' },
  volatile:  { name: 'VOLATILE', hp: 30, speed: 7.2, r: 0.45, h: 1.0, score: 80, cost: 1.5, minWave: 2, color: 0x2a2a2a, eye: 0xff6a00, ai: 'volatile', desc: 'Suicide unit. Shoot it near its friends.' },
  spitter:   { name: 'BLIGHTER', hp: 85, speed: 3.6, r: 0.6, h: 1.5, score: 120, cost: 2.5, minWave: 2, color: 0x2d3a2a, eye: 0x7aff30, ai: 'spitter', desc: 'Lobs corrosive globs that leave acid pools.' },
  wasp:      { name: 'WASP', hp: 38, speed: 9, r: 0.55, h: 0.6, score: 110, cost: 2, minWave: 3, color: 0x30343c, eye: 0xff3040, ai: 'wasp', flying: true, resist: { shock: 2.0 }, desc: 'Flying gun drone. Weak to shock.' },
  bulwark:   { name: 'BULWARK', hp: 170, speed: 3.0, r: 0.7, h: 2.1, score: 200, cost: 4, minWave: 4, color: 0x3a3f4a, eye: 0x30b0ff, ai: 'bulwark', desc: 'Front energy shield blocks bullets. Flank it or use explosives, fire or arcs.' },
  watcher:   { name: 'WATCHER', hp: 60, speed: 4.5, r: 0.45, h: 2.2, score: 160, cost: 3, minWave: 4, color: 0x2a2e38, eye: 0x9fd8ff, ai: 'watcher', desc: 'Long-range marksman. Break line of sight when its laser locks on.' },
  phantom:   { name: 'PHANTOM', hp: 80, speed: 6, r: 0.45, h: 1.9, score: 180, cost: 3.5, minWave: 6, color: 0x40204a, eye: 0xff40ff, ai: 'phantom', desc: 'Cloaked. Teleports around you.' },
  hive:      { name: 'HIVE MIND', hp: 220, speed: 2.5, r: 0.9, h: 1.6, score: 300, cost: 5, minWave: 7, color: 0x3a3320, eye: 0xffd030, ai: 'hive', flying: true, desc: 'Spawns drones and heals nearby hostiles. Priority target.' },
  juggernaut:{ name: 'JUGGERNAUT', hp: 650, speed: 2.4, r: 1.0, h: 2.9, score: 500, cost: 8, minWave: 8, color: 0x34383e, eye: 0xff5010, ai: 'juggernaut', resist: { bullet: 0.6 }, desc: 'Heavily armored rocket platform. Resists bullets.' },
  colossus:  { name: 'COLOSSUS', hp: 5200, speed: 2.2, r: 2.4, h: 7.0, score: 5000, cost: 0, minWave: 99, color: 0x2c2f36, eye: 0xff2020, ai: 'colossus', boss: true, resist: { bullet: 0.85 }, desc: 'Containment breach. Destroy its core.' },
};

export const ELITES = [
  { id: 'armored', name: 'ARMORED', color: 0xffc040 },
  { id: 'swift', name: 'SWIFT', color: 0x40ffd0 },
  { id: 'shielded', name: 'SHIELDED', color: 0x4090ff },
  { id: 'volatile', name: 'UNSTABLE', color: 0xff6020 },
  { id: 'regen', name: 'REGENERATING', color: 0x60ff60 },
  { id: 'vampiric', name: 'VAMPIRIC', color: 0xff2050 },
];

// ---------------- models ----------------
function std(hex, metal = 0.8, rough = 0.4) { return new THREE.MeshStandardMaterial({ color: hex, metalness: metal, roughness: rough, emissive: 0x000000 }); }
function glow(hex, k = 3) { return new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k) }); }
// shared geometry cache: every enemy of a type reuses the same part shapes
const GEO = new Map();
function geo(key, make) { let g = GEO.get(key); if (!g) { g = make(); GEO.set(key, g); } return g; }
function bx(p, w, h, d, m, x, y, z) { const o = new THREE.Mesh(geo(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)), m); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; }
function sp(p, r, m, x, y, z, ws = 14, hs = 10) { const o = new THREE.Mesh(geo(`s${r},${ws},${hs}`, () => new THREE.SphereGeometry(r, ws, hs)), m); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; }
function cy(p, r1, r2, h, m, x, y, z, seg = 12) { const o = new THREE.Mesh(geo(`c${r1},${r2},${h},${seg}`, () => new THREE.CylinderGeometry(r1, r2, h, seg)), m); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; }
function pivot(p, x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; }

function legPair(root, mats, hipY, spread, thick, len, parts) {
  parts.legs = [];
  for (const s of [-1, 1]) {
    const hip = pivot(root, s * spread, hipY, 0);
    bx(hip, thick, len * 0.5, thick, mats.body, 0, -len * 0.25, 0);
    const knee = pivot(hip, 0, -len * 0.5, 0);
    bx(knee, thick * 0.85, len * 0.5, thick * 0.85, mats.dark, 0, -len * 0.25, 0);
    bx(knee, thick * 1.1, 0.08, thick * 1.6, mats.dark, 0, -len * 0.5 + 0.04, 0.05);
    parts.legs.push({ hip, knee, s });
  }
}

const MODELS = {
  trooper(m, P) {
    const g = new THREE.Group();
    legPair(g, m, 0.95, 0.15, 0.16, 0.95, P);
    const torso = pivot(g, 0, 0.95, 0); P.torso = torso;
    bx(torso, 0.5, 0.55, 0.3, m.body, 0, 0.35, 0);
    bx(torso, 0.4, 0.2, 0.32, m.dark, 0, 0.05, 0);
    bx(torso, 0.2, 0.12, 0.05, m.eye, 0, 0.38, 0.16);
    bx(torso, 0.2, 0.12, 0.35, m.dark, -0.33, 0.55, 0); bx(torso, 0.2, 0.12, 0.35, m.dark, 0.33, 0.55, 0);
    const head = pivot(torso, 0, 0.72, 0); P.head = head;
    bx(head, 0.26, 0.24, 0.28, m.body, 0, 0.08, 0);
    bx(head, 0.24, 0.05, 0.05, m.eye, 0, 0.1, 0.14);
    const armL = pivot(torso, -0.32, 0.5, 0), armR = pivot(torso, 0.32, 0.5, 0); P.arms = [armL, armR];
    bx(armL, 0.12, 0.5, 0.12, m.body, 0, -0.22, 0.05); bx(armR, 0.12, 0.5, 0.12, m.body, 0, -0.22, 0.05);
    armL.rotation.x = -1.1; armR.rotation.x = -1.2;
    const gun = pivot(torso, 0.1, 0.3, 0.45); P.gun = gun;
    bx(gun, 0.08, 0.1, 0.6, m.dark, 0, 0, 0); bx(gun, 0.03, 0.03, 0.2, m.eye, 0, 0.06, 0.1);
    P.muzzle = new THREE.Vector3(0.1, 1.25, 0.8);
    return g;
  },
  ripper(m, P) {
    const g = new THREE.Group();
    const body = pivot(g, 0, 0.7, 0); P.torso = body;
    bx(body, 0.5, 0.35, 0.9, m.body, 0, 0, 0);
    bx(body, 0.36, 0.1, 0.8, m.dark, 0, 0.22, -0.05);
    for (let i = 0; i < 4; i++) bx(body, 0.06, 0.12 + i * 0.03, 0.06, m.dark, 0, 0.3 + i * 0.03, -0.3 + i * 0.18);
    const head = pivot(body, 0, 0.1, 0.5); P.head = head;
    bx(head, 0.3, 0.22, 0.3, m.body, 0, 0, 0.1);
    for (const [x, y] of [[-0.08, 0.05], [0.08, 0.05], [-0.05, -0.03], [0.05, -0.03]]) sp(head, 0.03, m.eye, x, y, 0.26, 6, 4);
    P.legs = []; P.blades = [];
    for (const [x, z] of [[-0.3, 0.3], [0.3, 0.3], [-0.3, -0.35], [0.3, -0.35]]) {
      const hip = pivot(body, x, -0.1, z);
      bx(hip, 0.08, 0.6, 0.08, m.dark, 0, -0.3, 0);
      P.legs.push({ hip, s: Math.sign(x) * Math.sign(z), knee: null });
    }
    for (const s of [-1, 1]) {
      const a = pivot(body, s * 0.3, 0.15, 0.4);
      const bl = bx(a, 0.03, 0.08, 0.8, m.eye, 0, 0, 0.4); bl.material = m.blade;
      a.rotation.y = s * 0.3; a.rotation.x = 0.3; P.blades.push(a);
    }
    return g;
  },
  volatile(m, P) {
    const g = new THREE.Group();
    const body = pivot(g, 0, 0.55, 0); P.torso = body;
    sp(body, 0.38, m.body, 0, 0, 0, 16, 12);
    P.core = sp(body, 0.24, m.eye, 0, 0, 0.18, 12, 8);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; bx(body, 0.06, 0.06, 0.3, m.dark, Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0).lookAt(0, 0, 0); }
    P.legs = [];
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.78; const hip = pivot(body, Math.cos(a) * 0.25, -0.2, Math.sin(a) * 0.25); bx(hip, 0.05, 0.4, 0.05, m.dark, 0, -0.18, 0); hip.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); P.legs.push({ hip, s: i % 2 ? 1 : -1 }); }
    return g;
  },
  spitter(m, P) {
    const g = new THREE.Group();
    const body = pivot(g, 0, 0.9, 0); P.torso = body;
    sp(body, 0.5, m.body, 0, 0, 0, 16, 12).scale.set(1, 0.8, 1.1);
    P.sac = sp(body, 0.38, m.eye, 0, 0.25, -0.25, 16, 12); P.sac.material = m.sac;
    const head = pivot(body, 0, 0.15, 0.45); P.head = head;
    bx(head, 0.3, 0.25, 0.25, m.dark, 0, 0, 0);
    cy(head, 0.08, 0.12, 0.2, m.dark, 0, 0.0, 0.18).rotation.x = Math.PI / 2;
    sp(head, 0.05, m.eye, -0.1, 0.08, 0.13, 6, 4); sp(head, 0.05, m.eye, 0.1, 0.08, 0.13, 6, 4);
    P.legs = [];
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; const hip = pivot(body, Math.sin(a) * 0.35, -0.2, Math.cos(a) * 0.35); const l = bx(hip, 0.1, 0.8, 0.1, m.dark, 0, -0.35, 0); hip.rotation.set(Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35); P.legs.push({ hip, s: i % 2 ? 1 : -1 }); }
    P.muzzle = new THREE.Vector3(0, 1.1, 0.7);
    return g;
  },
  wasp(m, P) {
    const g = new THREE.Group();
    const body = pivot(g, 0, 0, 0); P.torso = body;
    bx(body, 0.5, 0.2, 0.6, m.body, 0, 0, 0);
    bx(body, 0.3, 0.15, 0.3, m.dark, 0, -0.15, 0.05);
    sp(body, 0.08, m.eye, 0, -0.05, 0.32, 8, 6);
    P.rotors = [];
    for (const [x, z] of [[-0.45, 0.35], [0.45, 0.35], [-0.45, -0.35], [0.45, -0.35]]) {
      bx(body, 0.4, 0.04, 0.06, m.dark, x * 0.55, 0.05, z * 0.55).rotation.y = Math.atan2(x, z);
      const r = pivot(body, x, 0.1, z); P.rotors.push(r);
      const blade = bx(r, 0.5, 0.01, 0.05, m.blade, 0, 0, 0); blade.castShadow = false;
      bx(r, 0.05, 0.01, 0.5, m.blade, 0, 0, 0).castShadow = false;
    }
    bx(body, 0.05, 0.05, 0.3, m.dark, 0.12, -0.15, 0.25); bx(body, 0.05, 0.05, 0.3, m.dark, -0.12, -0.15, 0.25);
    P.muzzle = new THREE.Vector3(0, -0.15, 0.45);
    return g;
  },
  bulwark(m, P) {
    const g = new THREE.Group();
    legPair(g, m, 1.0, 0.25, 0.26, 1.0, P);
    const torso = pivot(g, 0, 1.0, 0); P.torso = torso;
    bx(torso, 0.85, 0.75, 0.55, m.body, 0, 0.4, 0);
    bx(torso, 0.6, 0.3, 0.58, m.dark, 0, 0.0, 0);
    bx(torso, 0.3, 0.1, 0.05, m.eye, 0, 0.55, 0.28);
    bx(torso, 0.35, 0.3, 0.6, m.dark, -0.58, 0.7, 0); bx(torso, 0.35, 0.3, 0.6, m.dark, 0.58, 0.7, 0);
    const head = pivot(torso, 0, 0.88, 0.05); P.head = head;
    bx(head, 0.3, 0.26, 0.32, m.body, 0, 0.08, 0); bx(head, 0.26, 0.05, 0.05, m.eye, 0, 0.1, 0.16);
    const armL = pivot(torso, -0.6, 0.55, 0.1), armR = pivot(torso, 0.6, 0.55, 0.1); P.arms = [armL, armR];
    bx(armL, 0.2, 0.7, 0.2, m.body, 0, -0.3, 0); bx(armR, 0.22, 0.7, 0.22, m.body, 0, -0.3, 0); bx(armR, 0.3, 0.3, 0.3, m.dark, 0, -0.7, 0);
    armL.rotation.x = -1.3;
    const sh = pivot(torso, -0.1, 0.25, 0.85); P.shield = sh;
    bx(sh, 1.3, 1.7, 0.06, m.dark, 0, 0, -0.06).scale.set(1, 1, 1);
    const fld = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.9), m.field); fld.position.z = 0.02; sh.add(fld); P.field = fld;
    bx(sh, 1.32, 0.05, 0.08, m.eye, 0, 0.86, 0); bx(sh, 1.32, 0.05, 0.08, m.eye, 0, -0.86, 0);
    return g;
  },
  watcher(m, P) {
    const g = new THREE.Group();
    legPair(g, m, 1.15, 0.13, 0.12, 1.15, P);
    const torso = pivot(g, 0, 1.15, 0); P.torso = torso;
    bx(torso, 0.36, 0.6, 0.24, m.body, 0, 0.32, 0);
    for (let i = 0; i < 3; i++) bx(torso, 0.5 - i * 0.08, 0.06, 0.3, m.dark, 0, 0.1 + i * 0.2, -0.02);
    const head = pivot(torso, 0, 0.72, 0); P.head = head;
    bx(head, 0.22, 0.28, 0.24, m.body, 0, 0.1, 0);
    P.lens = cy(head, 0.08, 0.08, 0.06, m.eye, 0, 0.12, 0.13, 16); P.lens.rotation.x = Math.PI / 2;
    const gun = pivot(torso, 0.2, 0.35, 0.3); P.gun = gun;
    bx(gun, 0.07, 0.09, 1.3, m.dark, 0, 0, 0.3); cy(gun, 0.04, 0.04, 0.2, m.dark, 0, 0.09, 0.1).rotation.x = Math.PI / 2;
    const arm = pivot(torso, 0.25, 0.55, 0); bx(arm, 0.1, 0.45, 0.1, m.body, 0, -0.2, 0.1); arm.rotation.x = -1.2;
    // laser
    const lz = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.2, 0.2), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    lz.visible = false; P.laser = lz; G.scene.add(lz);
    P.muzzle = new THREE.Vector3(0.2, 1.5, 1.25);
    return g;
  },
  phantom(m, P) {
    const g = MODELS.trooper(m, P);
    g.traverse(o => { if (o.isMesh && o.material === m.body) o.material = m.ghost; });
    for (const s of [-1, 1]) { const c = bx(P.torso, 0.05, 0.9, 0.5, m.ghost, s * 0.3, 0.1, -0.2); c.rotation.z = s * 0.2; }
    return g;
  },
  hive(m, P) {
    const g = new THREE.Group();
    const body = pivot(g, 0, 0, 0); P.torso = body;
    sp(body, 0.6, m.body, 0, 0, 0, 20, 14);
    P.core = sp(body, 0.35, m.eye, 0, 0, 0.35, 16, 10);
    P.plates = pivot(body, 0, 0, 0);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; const pl = bx(P.plates, 0.35, 0.5, 0.06, m.dark, Math.cos(a) * 0.85, 0, Math.sin(a) * 0.85); pl.lookAt(0, 0, 0); }
    P.tent = [];
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; const t = pivot(body, Math.cos(a) * 0.35, -0.45, Math.sin(a) * 0.35); bx(t, 0.06, 0.8, 0.06, m.dark, 0, -0.4, 0); P.tent.push(t); }
    const hb = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.5, 0.4), transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
    hb.visible = false; G.scene.add(hb); P.beam = hb;
    return g;
  },
  juggernaut(m, P) {
    const g = new THREE.Group();
    legPair(g, m, 1.3, 0.38, 0.38, 1.3, P);
    const torso = pivot(g, 0, 1.3, 0); P.torso = torso;
    bx(torso, 1.3, 1.0, 0.85, m.body, 0, 0.55, 0);
    bx(torso, 0.9, 0.4, 0.9, m.dark, 0, 0.0, 0);
    for (let i = 0; i < 3; i++) bx(torso, 0.5, 0.06, 0.05, m.eye, 0, 0.35 + i * 0.13, 0.44);
    const head = pivot(torso, 0, 1.15, 0.15); P.head = head;
    bx(head, 0.4, 0.3, 0.4, m.body, 0, 0.1, 0); bx(head, 0.34, 0.06, 0.05, m.eye, 0, 0.12, 0.21);
    P.pods = [];
    for (const s of [-1, 1]) {
      const pod = pivot(torso, s * 0.9, 1.15, -0.1); P.pods.push(pod);
      bx(pod, 0.5, 0.45, 0.7, m.dark, 0, 0, 0);
      for (let i = 0; i < 4; i++) cy(pod, 0.07, 0.07, 0.05, m.eye, (i % 2 - 0.5) * 0.22, (Math.floor(i / 2) - 0.5) * 0.2, 0.36, 8).rotation.x = Math.PI / 2;
    }
    const armL = pivot(torso, -0.85, 0.7, 0), armR = pivot(torso, 0.85, 0.7, 0); P.arms = [armL, armR];
    for (const a of P.arms) { bx(a, 0.32, 0.9, 0.32, m.body, 0, -0.4, 0); bx(a, 0.45, 0.4, 0.45, m.dark, 0, -0.95, 0); }
    return g;
  },
  colossus(m, P) {
    const g = new THREE.Group();
    legPair(g, m, 3.4, 1.1, 0.8, 3.4, P);
    const torso = pivot(g, 0, 3.4, 0); P.torso = torso;
    bx(torso, 3.2, 2.0, 2.2, m.body, 0, 1.0, 0);
    bx(torso, 2.4, 0.9, 2.3, m.dark, 0, -0.1, 0);
    for (let i = 0; i < 5; i++) bx(torso, 2.0, 0.08, 0.06, m.eye, 0, 0.5 + i * 0.25, 1.12);
    for (const s of [-1, 1]) { bx(torso, 0.9, 1.2, 2.0, m.dark, s * 2.0, 1.6, 0); }
    const head = pivot(torso, 0, 2.4, 0.6); P.head = head;
    bx(head, 1.0, 0.7, 0.9, m.body, 0, 0.2, 0);
    P.core = sp(head, 0.32, m.eye, 0, 0.2, 0.5, 16, 12);
    bx(head, 0.8, 0.1, 0.05, m.eye, 0, 0.45, 0.46);
    const gunArm = pivot(torso, 2.0, 1.4, 0.3), podArm = pivot(torso, -2.0, 1.4, 0.3); P.arms = [podArm, gunArm];
    bx(gunArm, 0.7, 2.0, 0.7, m.body, 0, -0.9, 0);
    const mg = pivot(gunArm, 0, -1.9, 0.6); P.mg = mg;
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; cy(mg, 0.08, 0.08, 1.8, m.dark, Math.cos(a) * 0.22, Math.sin(a) * 0.22, 0.6, 8).rotation.x = Math.PI / 2; }
    bx(podArm, 0.7, 1.8, 0.7, m.body, 0, -0.8, 0);
    const pod = pivot(podArm, 0, -1.5, 0.3); bx(pod, 1.2, 1.0, 1.3, m.dark, 0, 0, 0);
    for (let i = 0; i < 9; i++) cy(pod, 0.1, 0.1, 0.05, m.eye, (i % 3 - 1) * 0.32, (Math.floor(i / 3) - 1) * 0.28, 0.66, 8).rotation.x = Math.PI / 2;
    P.pod = pod;
    // back vents
    for (let i = 0; i < 3; i++) cy(torso, 0.25, 0.3, 1.4, m.dark, (i - 1) * 0.9, 2.3, -0.9, 10);
    return g;
  },
};

// hit spheres [x,y,z,r,part]
const HIT = {
  trooper: [[0, 1.75, 0, 0.18, 'head'], [0, 1.35, 0, 0.32, 'body'], [0, 0.9, 0, 0.28, 'body'], [0, 0.45, 0, 0.22, 'body']],
  phantom: [[0, 1.75, 0, 0.18, 'head'], [0, 1.35, 0, 0.32, 'body'], [0, 0.9, 0, 0.28, 'body'], [0, 0.45, 0, 0.22, 'body']],
  ripper: [[0, 0.82, 0.6, 0.2, 'head'], [0, 0.7, 0.1, 0.36, 'body'], [0, 0.7, -0.35, 0.3, 'body']],
  volatile: [[0, 0.55, 0.18, 0.2, 'head'], [0, 0.55, 0, 0.4, 'body']],
  spitter: [[0, 1.05, 0.5, 0.2, 'head'], [0, 0.9, 0, 0.52, 'body'], [0, 1.15, -0.25, 0.36, 'sac']],
  wasp: [[0, 0, 0.3, 0.12, 'head'], [0, 0, 0, 0.38, 'body']],
  bulwark: [[0, 2.0, 0.05, 0.2, 'head'], [0, 1.45, 0, 0.5, 'body'], [0, 0.9, 0, 0.42, 'body'], [0, 0.45, 0, 0.3, 'body'], [-0.1, 1.25, 0.9, 0.95, 'shield']],
  watcher: [[0, 1.98, 0.02, 0.17, 'head'], [0, 1.5, 0, 0.28, 'body'], [0, 1.05, 0, 0.22, 'body'], [0, 0.5, 0, 0.2, 'body']],
  hive: [[0, 0, 0.35, 0.3, 'head'], [0, 0, 0, 0.75, 'body']],
  juggernaut: [[0, 2.62, 0.15, 0.26, 'head'], [0, 1.9, 0, 0.75, 'body'], [0, 1.2, 0, 0.6, 'body'], [0, 0.6, 0, 0.5, 'body'], [-0.9, 2.45, -0.1, 0.4, 'body'], [0.9, 2.45, -0.1, 0.4, 'body']],
  colossus: [[0, 6.0, 1.1, 0.55, 'head'], [0, 4.5, 0, 1.7, 'body'], [0, 3.2, 0, 1.3, 'body'], [-1.1, 1.8, 0, 0.6, 'body'], [1.1, 1.8, 0, 0.6, 'body'], [-1.1, 0.6, 0, 0.55, 'body'], [1.1, 0.6, 0, 0.55, 'body'], [2.0, 3.4, 0.6, 0.6, 'body'], [-2.0, 3.4, 0.6, 0.6, 'body']],
};

let tagLayer, tags = [];
export function initEnemies() {
  tagLayer = document.getElementById('tagLayer');
  for (let i = 0; i < 24; i++) {
    const d = document.createElement('div'); d.className = 'etag'; d.innerHTML = '<span class="en"></span><div class="eb"><i class="es"></i><i class="eh"></i></div>'; d.style.display = 'none';
    tagLayer.appendChild(d); tags.push(d);
  }
}

// Keeping hostiles readable without painting a glow over them. Every enemy material carries its own soft, neutral light:
//  - a key light from over the player's shoulder, multiplied by the surface's own texture, with dark textures lifted a little
//  - a thin pale edge on upward-facing outlines that grows with distance, where detail is too small to help
//  - less haze than the scenery behind, so they do not sink into the fog
// uTint is only used by elites, whose colour tells the player which kind they are.
export const LIFT = { fill: { value: 1 }, edge: { value: 1 }, haze: { value: 0.3 } };
function addLift(mat, tint, gain = 1) {
  const uTint = { value: tint ? tint.clone() : new THREE.Color(0, 0, 0) }, uGain = mat.userData.lift = { value: gain }; // uGain: how much of it this one gets
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTint, uGain, uFill: LIFT.fill, uEdge: LIFT.edge, uHaze: LIFT.haze });
    sh.fragmentShader = 'uniform vec3 uTint; uniform float uGain, uFill, uEdge, uHaze;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    {
      vec3 vd = normalize(vViewPosition); float farK = smoothstep(7.0, 28.0, length(vViewPosition));
      float lum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
      vec3 own = diffuseColor.rgb * clamp(sqrt(0.16 / max(lum, 0.004)), 0.75, 2.6);
      float key = dot(normal, normalize(vec3(-0.5, 0.62, 0.6))) * 0.5 + 0.5; key *= key;
      totalEmissiveRadiance += own * key * uFill * uGain * (0.42 + 0.6 * farK);
      float rimF = 1.0 - clamp(abs(dot(normalize(nonPerturbedNormal), vd)), 0.0, 1.0), up = smoothstep(-0.25, 0.7, nonPerturbedNormal.y);
      totalEmissiveRadiance += (mix(own, vec3(0.75, 0.82, 0.9), 0.3) * up * uEdge * uGain * (0.25 + 0.75 * farK) + uTint) * pow(rimF, 3.5);
    }`).replace('#include <fog_fragment>', `
    #ifdef USE_FOG
      #ifdef FOG_EXP2
        float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
      #else
        float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
      #endif
      gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor * uHaze);
    #endif`);
  };
  mat.customProgramCacheKey = () => 'iv-lift';
}

function flyMax() { return G.level ? G.level.wallH - 1.1 : 8; }
function addsNear(boss, types, n, elite) {
  const pts = G.level && boss.zone ? G.level.spawnPoints(boss.zone, G.player.pos, n, 8) : [];
  pts.forEach(p => { const c = spawn(pick(types), p, { elite, zone: boss.zone }); });
}
// Per-level cosmetic parts so every mission's hostiles look different.
function addExtras(kind, P, group, mats, T) {
  const host = P.head || P.torso || group;
  const s = T.h > 4 ? 3 : T.h > 2.5 ? 1.6 : 1;
  if (kind === 'antenna') {
    for (const x of [-0.08, 0.08]) { const a = new THREE.Mesh(new THREE.CylinderGeometry(0.012 * s, 0.012 * s, 0.35 * s, 5), mats.dark); a.position.set(x * s, 0.35 * s, -0.02); host.add(a); const t = new THREE.Mesh(new THREE.SphereGeometry(0.035 * s, 6, 4), mats.eye); t.position.set(x * s, 0.53 * s, -0.02); host.add(t); }
    if (P.torso) { const pack = new THREE.Mesh(new THREE.BoxGeometry(0.3 * s, 0.35 * s, 0.15 * s), mats.dark); pack.position.set(0, 0.35 * s, -0.25 * s); P.torso.add(pack); const vial = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * s, 0.05 * s, 0.25 * s, 8), mats.eye); vial.position.set(0.1 * s, 0.4 * s, -0.33 * s); P.torso.add(vial); }
  } else if (kind === 'spikes') {
    const ice = new THREE.MeshStandardMaterial({ color: 0xd8f0ff, emissive: 0x3090ff, emissiveIntensity: 0.8, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.9 });
    const tgt = P.torso || group;
    for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.06 * s, (0.3 + Math.random() * 0.25) * s, 5), ice); c.position.set((i - 2) * 0.1 * s, 0.55 * s, -0.15 * s); c.rotation.x = -0.5; tgt.add(c); }
    for (const x of [-1, 1]) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.05 * s, 0.3 * s, 5), ice); c.position.set(x * 0.3 * s, 0.6 * s, 0); c.rotation.z = -x * 0.8; tgt.add(c); }
  } else if (kind === 'pods') {
    const tgt = P.torso || group;
    for (let i = 0; i < 4; i++) { const p = new THREE.Mesh(new THREE.SphereGeometry((0.07 + Math.random() * 0.06) * s, 10, 8), mats.eye); p.position.set((Math.random() - 0.5) * 0.45 * s, (0.2 + Math.random() * 0.4) * s, -0.18 * s); tgt.add(p); }
    for (let i = 0; i < 3; i++) { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.015 * s, 0.04 * s, 0.5 * s, 5), mats.dark); t.position.set((i - 1) * 0.15 * s, 0.6 * s, -0.2 * s); t.rotation.x = -0.7 + Math.random() * 0.3; t.rotation.z = (i - 1) * 0.4; tgt.add(t); }
  }
}

// ---------------- spawning ----------------
export function spawn(typeId, pos, opts = {}) {
  const T = TYPES[typeId];
  const elite = opts.elite ? (typeof opts.elite === 'string' ? ELITES.find(e => e.id === opts.elite) : pick(ELITES)) : null;
  const skin = G.skin || null;
  const TR = tripoFor(typeId);
  const NEW = NEW_MODELS[typeId];
  const eyeHex = NEW ? NEW_STYLE[typeId].eye : skin ? skin.eye : T.eye;
  const RB = !NEW && ASSETS.robot && ROBOT_TYPES[typeId];
  const bodyCol = RB ? new THREE.Color(RB.color) : new THREE.Color(T.color).multiplyScalar(1.7);
  if (skin && !RB) bodyCol.lerp(new THREE.Color(skin.body), 0.72);
  const mats = {
    body: std(bodyCol.getHex(), RB ? 0.55 : 0.7, RB ? 0.36 : 0.4), dark: std(RB ? RB.grey : skin ? skin.dark : 0x16181c, 0.7, 0.45), black: std(0x0e0f12, 0.4, 0.5), eye: glow(eyeHex, 4),
    blade: new THREE.MeshStandardMaterial({ color: 0xbfc6d0, metalness: 1, roughness: 0.15, emissive: new THREE.Color(eyeHex), emissiveIntensity: 0.6 }),
    sac: new THREE.MeshStandardMaterial({ color: 0x2a5a10, emissive: new THREE.Color(typeId === 'spitter' && !(skin && skin.names.spitter) ? T.eye : eyeHex), emissiveIntensity: 0.8, roughness: 0.2, transparent: true, opacity: 0.9 }),
    field: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 1.2, 3.5), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    ghost: new THREE.MeshStandardMaterial({ color: T.color, metalness: 0.9, roughness: 0.2, transparent: true, opacity: 0.35, emissive: new THREE.Color(T.eye), emissiveIntensity: 0.3 }),
  };
  if (NEW) Object.assign(mats, familyMats(typeId, mats));
  if (TR && typeId === 'spitter') { const c = skin && skin.names.spitter ? skin.eye : T.eye; mats.sac.color.set(c).multiplyScalar(0.3); mats.sac.emissive.set(c); } // the gland glows the colour of the acid
  if (TR) { mats.body = ASSETS.enemies[TR.model].material.clone(); mats.body.envMapIntensity = 0.6; if (TR.tint) { mats.body.color.lerp(new THREE.Color(TR.tint), 0.35); } }
  if (elite) { mats.body.color.lerp(new THREE.Color(elite.color), TR ? 0.1 : 0.45); }
  const tint = elite ? new THREE.Color(elite.color).multiplyScalar(0.22) : null;
  for (const m of [mats.body, mats.dark, mats.black, mats.ghost, mats.blade]) addLift(m, tint, T.boss ? 0.4 : 1); // bosses are huge and close to their own lights: a full share would grey them out
  const P = {};
  const proc = () => NEW ? NEW(mats, P) : MODELS[typeId](mats, P);
  const group = TR ? (TR.static ? buildStatic(TR, mats, P, proc) : buildTripo(TR, mats, P)) : NEW ? NEW(mats, P) : RB ? buildRobot(typeId, mats, P) : MODELS[typeId](mats, P);
  if (NEW && !TR) bake(typeId, group, mats);
  if (skin && skin.extra) addExtras(skin.extra, P, group, mats, T);
  const diffHp = [0.75, 1, 1.35][G.difficulty];
  const waveHp = 1 + Math.max(0, (G.wave || 1) - 1) * 0.07;
  let hp = T.hp * diffHp * (T.boss ? 1 : waveHp);
  if (elite) hp *= 2.2;
  const scale = (elite ? 1.15 : 1) * (opts.scale || 1);
  group.scale.setScalar(scale);
  const e = {
    id: Math.random(), type: typeId, T, group, P, mats, elite, zone: opts.zone || null, name: (skin && skin.names[typeId]) || T.name,
    pos: pos.clone(), vel: new THREE.Vector3(), yaw: Math.atan2(G.player.pos.x - pos.x, G.player.pos.z - pos.z), vy: 0, grounded: true,
    hp, maxHp: hp, shield: elite?.id === 'shielded' ? hp * 0.5 : 0, maxShield: elite?.id === 'shielded' ? hp * 0.5 : 0, shieldHp: typeId === 'bulwark' ? 320 * diffHp : 0,
    scale, state: 'spawn', t: 0, cd: rand(1, 2.5), cd2: rand(3, 6), stun: 0, burnT: 0, burnDps: 0, chill: 0, frozen: 0, flash: 0,
    alive: true, spawnT: T.flying ? 0.6 : 1.0, center: new THREE.Vector3(), strafe: Math.random() < 0.5 ? -1 : 1, strafeT: rand(1, 3),
    losT: 0, los: false, hoverY: T.flying ? Math.min(rand(3.5, 6.5), flyMax()) : 0, walk: Math.random() * 10, lastHit: -10, children: 0, parent: opts.parent || null,
    burst: 0, aimT: 0, phase: 1, attack: null, attackT: 0, padCd: 0, hitPlayerCd: 0, speedMul: elite?.id === 'swift' ? 1.5 : 1, regenDelay: 0,
    hitSpheres: (TR && !TR.static ? tripoHits(TR, TR.h) : TR && !TR.heavy ? staticHits(TR) : TR ? (NEW ? NEW_HIT[typeId] : HIT[typeId]) : NEW ? NEW_HIT[typeId] : RB ? ROBOT_HIT(RB.h) : HIT[typeId]).map(h => ({ x: h[0] * scale, y: h[1] * scale, z: h[2] * scale, r: h[3] * scale, part: h[4], w: new THREE.Vector3() })),
  };
  const fit = TR && !TR.static && ASSETS.enemies[TR.model].spheres;
  if (fit) { // humanoids: hit areas ride on the skeleton
    const bones = {}, k = TR.h / ASSETS.enemies[TR.model].height * scale; P.tripoModel.traverse((o) => { if (o.isBone) bones[o.name] = o; });
    e.hitSpheres = fit.map((h) => ({ bone: bones[h.bone], c: h.c, r: h.r * k, part: h.part, w: new THREE.Vector3() }));
  }
  if (elite?.id === 'shielded') {
    const bub = new THREE.Mesh(new THREE.SphereGeometry(T.h * 0.65, 24, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.8, 2.5), transparent: true, opacity: 0.15, blending: THREE.AdditiveBlending, depthWrite: false }));
    bub.position.y = T.h * 0.5; group.add(bub); P.bubble = bub;
  }
  if (T.flying) e.pos.y = e.hoverY;
  group.position.copy(e.pos);
  if (!T.flying) group.position.y = -T.h * scale;
  group.rotation.y = e.yaw;
  G.scene.add(group); if (fit) group.updateMatrixWorld(true);
  list.push(e);
  if (opts.silent) { e.spawnT = 0; return e; }
  if (T.boss) { A.sfxRoar(pos, 1.8); G.hud && G.hud.boss(e); }
  else A.sfxSpawn(pos);
  FX.ring(pos.clone().setY(0.05), elite ? elite.color : T.eye, 3, 0.6);
  return e;
}

// ---------------- hit tests ----------------
function updateSpheres(e) {
  const c = Math.cos(e.yaw), s = Math.sin(e.yaw);
  const big = G.cheats.bighead ? 2.6 : 1;
  for (const h of e.hitSpheres) {
    if (h.bone) h.w.copy(h.c).applyMatrix4(h.bone.matrixWorld);
    else h.w.set(e.group.position.x + h.x * c + h.z * s, e.group.position.y + h.y, e.group.position.z - h.x * s + h.z * c);
    h.rr = h.part === 'head' ? h.r * big : h.r;
  }
  const b = e.hitSpheres[1] || e.hitSpheres[0];
  e.center.copy(b.w);
}

export function raycastAll(o, d, maxT, pad = 0) {
  const out = [];
  for (const e of list) {
    if (!e.alive || e.spawnT > 0.5) continue;
    // broad phase
    _v.subVectors(e.center, o); const along = _v.dot(d);
    if (along < -3 || along > maxT + 3) continue;
    let best = Infinity, part = null;
    for (const h of e.hitSpheres) {
      if (h.part === 'shield' && e.shieldHp <= 0) continue;
      const t = raySphere(o, d, h.w, h.rr + pad, maxT);
      if (t < best || (h.part === 'head' && t < best + 0.05 && part !== 'shield')) { if (t < Infinity) { best = t; part = h.part; } }
    }
    if (best < Infinity) out.push({ e, t: best, head: part === 'head', part });
  }
  out.sort((a, b) => a.t - b.t);
  return out;
}

export function nearest(p, r, exclude) {
  let best = null, bd = r * r;
  for (const e of list) {
    if (!e.alive || e.spawnT > 0.5 || (exclude && exclude.has(e))) continue;
    const d2 = e.center.distanceToSquared(p);
    if (d2 < bd && lineOfSight(p, e.center)) { bd = d2; best = e; }
  }
  return best;
}

export function bestInCone(o, dir, range, ang) {
  let best = null, bs = Infinity; const cosA = Math.cos(ang);
  for (const e of list) {
    if (!e.alive || e.spawnT > 0.5) continue;
    _v.subVectors(e.center, o); const dist = _v.length(); if (dist > range + e.T.r) continue;
    const c = _v.dot(dir) / dist; if (c < cosA) continue;
    const score = dist * (2 - c);
    if (score < bs && lineOfSight(o, e.center)) { bs = score; best = e; }
  }
  return best;
}

// ---------------- damage ----------------
export function damage(e, amount, info = {}) {
  if (!e.alive) return { killed: false };
  const T = e.T;
  let mult = 1;
  const type = info.type || 'bullet';
  if (info.part === 'shield' && type !== 'rail') {
    // bulwark shield absorbs
    if (type === 'bullet' || type === 'energy') {
      e.shieldHp -= amount;
      FX.sparks(info.point || e.center, 6, [0.6, 1.6, 5], 5, null, 0.05, 0.3);
      A.sfxImpact(info.point || e.center, 'shield');
      if (e.P.field) e.P.field.material.opacity = 0.9;
      if (e.shieldHp <= 0) breakShield(e);
      G.hud && G.hud.hitmarker(false, false, true);
      return { killed: false, blocked: true };
    }
  }
  if (info.head) mult *= (info.weapon && W[info.weapon] ? W[info.weapon].head : 1.5) * (G.perks?.headMul || 1);
  if (info.part === 'sac') mult *= 1.8;
  if (T.resist && T.resist[type] !== undefined) mult *= T.resist[type];
  if (e.frozen > 0) mult *= 1.5;
  if (e.elite?.id === 'armored') mult *= 0.6;
  if (G.perks?.executioner && e.hp / e.maxHp < 0.3) mult *= 1.35;
  let dmg = amount * mult;
  if (G.cheats.onehit) dmg = Math.max(dmg, e.hp + e.shield + 1);
  e.lastHit = G.time; e.regenDelay = 4;
  // elite energy shield
  let shieldHit = false;
  if (e.shield > 0) {
    const s = Math.min(e.shield, dmg * (type === 'shock' ? 2 : 1));
    e.shield -= s; dmg -= s / (type === 'shock' ? 2 : 1); shieldHit = true;
    if (e.shield <= 0 && e.P.bubble) { e.P.bubble.visible = false; FX.sparks(e.center, 30, [0.6, 1.6, 5], 8, null, 0.06, 0.5); }
  }
  e.hp -= Math.max(0, dmg);
  e.flash = 0.08;
  G.stats.hits++; G.stats.damage += amount * mult;
  if (info.stun) e.stun = Math.max(e.stun, info.stun * (T.boss ? 0.1 : 1));
  if (info.burn) { e.burnT = 3.5; e.burnDps = info.burn; }
  if (info.chill && e.frozen <= 0) { e.chill += info.chill * (T.boss ? 0.15 : 1); if (e.chill >= 100) { e.frozen = 2.6; e.chill = 0; freezeLook(e, true); } }
  if (info.knock && info.dir && !T.boss) {
    const mass = T.hp > 400 ? 6 : T.hp > 150 ? 2.5 : 1;
    e.vel.addScaledVector(info.dir, info.knock / mass).setY(0);
  }
  const p = info.point || e.center;
  if (type !== 'fire' && type !== 'cryo') {
    if (!shieldHit) FX.blood(p, info.head ? 10 : 4, e.type === 'spitter' ? [0.6, 2.2, 0.2] : [0.15, 1.4, 2]);
    else FX.sparks(p, 6, [0.6, 1.6, 5], 5, null, 0.05, 0.3);
    A.sfxImpact(p, shieldHit ? 'shield' : 'flesh');
  }
  const killed = e.hp <= 0;
  const showNum = type !== 'fire' && type !== 'cryo' || Math.random() < 0.15;
  if (showNum && amount * mult >= 1) FX.damageNumber(p, amount * mult, killed ? 'kill' : info.head ? 'crit' : shieldHit ? 'shield' : type === 'fire' ? 'fire' : type === 'cryo' ? 'cryo' : '');
  if (type !== 'fire' && type !== 'cryo' || killed) G.hud && G.hud.hitmarker(info.head, killed);
  if (type === 'fire' || type === 'cryo') G.hud && G.hud.hitmarker(false, false, false, true);
  if (killed) kill(e, info);
  return { killed };
}

function breakShield(e) {
  e.shieldHp = 0;
  if (e.P.shield) {
    const wp = new THREE.Vector3(); e.P.shield.getWorldPosition(wp);
    FX.sparks(wp, 50, [0.6, 1.8, 6], 10, null, 0.08, 0.8); FX.flash(wp, 0x4090ff, 10, 8, 0.3);
    e.P.shield.visible = false;
  }
  A.sfxExplosion(e.center, 0.4);
  G.hud && G.hud.feed('SHIELD BROKEN', 'info');
}

function freezeLook(e, on) {
  e.group.traverse(o => { if (o.isMesh && o.material.emissive) { if (on) { o.userData.em = o.material.emissive.getHex(); o.material.emissive.setRGB(0.25, 0.55, 0.9); } else if (o.userData.em !== undefined) o.material.emissive.setHex(o.userData.em); } });
  if (on) FX.puff(e.center, 6, [0.7, 0.85, 1], 0.6, 0.6, 1.2, 0.4);
}

export function radiusDamage(p, r, dmg, info = {}) {
  popNear(p, r);
  let n = 0;
  for (const e of list) {
    if (!e.alive || e.spawnT > 0.5) continue;
    let best = Infinity;
    for (const h of e.hitSpheres) { if (h.part === 'shield') continue; best = Math.min(best, Math.max(0, h.w.distanceTo(p) - h.r)); }
    if (best > r) continue;
    if (!lineOfSight(p, e.center) && best > 1) continue;
    const k = 1 - (best / r) * (1 - (info.falloffMin ?? 0.25));
    _d.subVectors(e.center, p).setY(0.3).normalize();
    damage(e, dmg * k * (G.cheats.onehit ? 100 : 1), { ...info, point: e.center.clone(), dir: _d.clone(), knock: info.type === 'explosive' ? 14 * k : 1, part: 'body', head: false });
    n++;
  }
  return n;
}

export function coneDamage(o, dir, range, cone, dmg, info) {
  const cosA = Math.cos(cone);
  for (let i = eproj.length - 1; i >= 0; i--) if (eproj[i].pop) { _v.subVectors(eproj[i].pos, o); const d = _v.length(); if (d < range && _v.dot(dir) / d > cosA) popSpore(i); }
  for (const e of list) {
    if (!e.alive || e.spawnT > 0.5) continue;
    _v.subVectors(e.center, o); const dist = _v.length();
    if (dist > range + e.T.r) continue;
    if (_v.dot(dir) / dist < cosA - e.T.r / Math.max(1, dist) * 0.5) continue;
    if (!lineOfSight(o, e.center)) continue;
    damage(e, dmg * (1 - dist / (range * 1.6)), { ...info, point: e.center.clone().add(new THREE.Vector3(rand(-0.3, 0.3), rand(-0.3, 0.5), rand(-0.3, 0.3))), dir, part: 'body' });
  }
}

// ---------------- death ----------------
function kill(e, info) {
  e.alive = false;
  const T = e.T;
  const frozen = e.frozen > 0;
  G.onKill && G.onKill(e, info);
  if (e.P.laser) { G.scene.remove(e.P.laser); }
  if (e.P.beam) { G.scene.remove(e.P.beam); }
  if (e.parent) e.parent.children--;
  const big = T.boss || T.hp > 400;
  A.sfxEnemyDeath(e.center, big);
  if (e.P.robot && !frozen) {
    robotPlay(e, 'Death', 0.1); corpses.push({ e, t: e.P.mother ? 6 : 2.8, tip: !e.P.robot.actions.Death && !e.P.mother });
    if (e.P.mother) e.P.mother.set('dead', 1.6);
    if (e.P.gun) e.P.gun.visible = false;
    FX.sparks(e.center, big ? 60 : 24, [4, 2.4, 1], 9, null, 0.06, 0.7);
    FX.blood(e.center, 16, e.type === 'spitter' ? [0.6, 2.2, 0.2] : [0.15, 1.4, 2]);
    FX.puff(e.center, big ? 14 : 5, [0.15, 0.15, 0.17], big ? 1.5 : 0.7, 1, 1.8, 0.5);
    FX.flash(e.center, T.eye, big ? 20 : 6, big ? 18 : 7, 0.25);
  } else if (frozen) {
    for (let i = 0; i < 40; i++) FX.glowAt(e.center, [1.2, 2, 2.6], rand(0.06, 0.16), rand(0.6, 1.2), new THREE.Vector3(rand(-6, 6), rand(1, 7), rand(-6, 6)), 16, 0.5);
    FX.puff(e.center, 10, [0.75, 0.88, 1], 0.7, 1.5, 1.4, 0.5);
    G.hud && G.hud.feed('SHATTERED', 'cryo');
    G.scene.remove(e.group);
  } else {
    // break apart into physical debris
    e.group.updateMatrixWorld(true);
    const meshes = []; e.group.traverse(o => { if (o.isMesh) meshes.push(o); });
    for (const m of meshes) {
      if (debris.length > 260) { const d0 = debris.shift(); G.scene.remove(d0.m); }
      G.scene.attach(m);
      const out = m.position.clone().sub(e.center).normalize();
      const force = info.type === 'explosive' ? 9 : 4;
      const v = new THREE.Vector3(out.x * rand(1, force), rand(2, force + 2), out.z * rand(1, force));
      if (info.dir) v.addScaledVector(info.dir, info.type === 'rail' ? 10 : 3);
      debris.push({ m, v, av: new THREE.Vector3(rand(-8, 8), rand(-8, 8), rand(-8, 8)), life: rand(2.5, 4), ground: 0 });
    }
    G.scene.remove(e.group);
    FX.sparks(e.center, big ? 60 : 24, [4, 2.4, 1], 9, null, 0.06, 0.7);
    FX.blood(e.center, 16, e.type === 'spitter' ? [0.6, 2.2, 0.2] : [0.15, 1.4, 2]);
    FX.puff(e.center, big ? 14 : 5, [0.15, 0.15, 0.17], big ? 1.5 : 0.7, 1, 1.8, 0.5);
    FX.flash(e.center, T.eye, big ? 20 : 6, big ? 18 : 7, 0.25);
  }
  if (e.type === 'volatile' || e.elite?.id === 'volatile') detonate(e.center.clone(), e.type === 'volatile' ? 4.5 : 4, 45);
  if (e.type === 'spitter') acidPool(e.pos.clone().setY(0.03), 2.6, 4);
  if (T.boss) {
    for (let i = 0; i < 6; i++) setTimeout(() => { const p = e.center.clone().add(new THREE.Vector3(rand(-3, 3), rand(-3, 3), rand(-3, 3))); FX.explosion(p, 5, 0xff5020); A.sfxExplosion(p, 1.4); }, i * 180);
  }
}

function detonate(p, r, dmg, hex = 0xff6a10) {
  FX.explosion(p, r, hex); A.sfxExplosion(p, 1);
  // damages enemies (chain reactions) and player
  radiusDamage(p, r, dmg * 2.2, { type: 'explosive', point: p });
  const d = G.player.eye.distanceTo(p);
  if (d < r) G.player.hurt(dmg * (1 - d / r * 0.6) * dmgMul(), p);
}

// Spores can be shot out of the air: called with every bullet's path and every blast.
function popSpore(i) { const p = eproj[i]; G.scene.remove(p.m); eproj.splice(i, 1); FX.sparks(p.pos, 14, [0.4, 3, 2.4], 6, null, 0.06, 0.45); FX.flash(p.pos, p.hex, 6, 6, 0.12); A.sfxImpact(p.pos, 'flesh'); }
export function popOnRay(o, dir, maxT) { let n = 0; for (let i = eproj.length - 1; i >= 0; i--) if (eproj[i].pop && raySphere(o, dir, eproj[i].pos, 0.55, maxT) < Infinity) { popSpore(i); n++; } return n; }
function popNear(at, r) { for (let i = eproj.length - 1; i >= 0; i--) if (eproj[i] && eproj[i].pop && eproj[i].pos.distanceTo(at) < r) popSpore(i); }

function dmgMul() { return [0.35, 0.6, 0.95][G.difficulty]; }

// ---------------- projectiles ----------------
const projGeo = new THREE.SphereGeometry(1, 10, 8);
const projMats = {};
function projMat(hex) { return projMats[hex] ||= new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(4) }); }
function shoot(e, from, dir, speed, dmg, kind, opts = {}) {
  if (e && e.P && e.P.robot && e.P.robot.tripo) e.punchT = 0.7; // play the firing animation
  let hex = { bolt: 0xff3020, acid: 0x70ff20, rocket: 0xff7a20, plasma: 0xff40ff, heavy: 0xffc040, snipe: 0xff2020 }[kind];
  if (opts.hex) hex = opts.hex;
  const m = new THREE.Mesh(projGeo, projMat(hex));
  const size = { bolt: 0.09, acid: 0.22, rocket: 0.16, plasma: 0.14, heavy: 0.07, snipe: 0.06 }[kind] * (opts.size || 1);
  m.scale.set(size, size, kind === 'bolt' || kind === 'heavy' || kind === 'snipe' ? size * 5 : size);
  m.position.copy(from); G.scene.add(m);
  eproj.push({ m, pos: from.clone(), vel: dir.clone().multiplyScalar(speed), dmg: dmg * dmgMul(), kind, life: opts.life || 4, grav: opts.grav || 0, homing: opts.homing || 0, hex, src: e, pop: !!opts.pop });
}

function leadTarget(from, speed, acc = 1) {
  const P = G.player;
  const tgt = P.eye.clone().add(new THREE.Vector3(0, -0.35, 0));
  const t = from.distanceTo(tgt) / speed;
  tgt.addScaledVector(P.vel, t * acc * (G.difficulty === 2 ? 1 : 0.7));
  const err = [0.08, 0.05, 0.03][G.difficulty] * from.distanceTo(tgt) * 0.1;
  tgt.add(new THREE.Vector3(rand(-err, err), rand(-err, err), rand(-err, err)));
  return tgt.sub(from).normalize();
}

function updateProjectiles(dt) {
  const P = G.player;
  for (let i = eproj.length - 1; i >= 0; i--) {
    const p = eproj[i];
    p.life -= dt;
    if (p.homing) { _v.copy(P.eye).sub(p.pos).normalize().multiplyScalar(p.vel.length()); p.vel.lerp(_v, Math.min(1, dt * p.homing)); }
    p.vel.y -= p.grav * dt;
    const step = p.vel.length() * dt; _d.copy(p.vel).normalize();
    const t = raycastWorld(p.pos, _d, step, hit);
    // player hit (capsule approx)
    const ps = P.pos.clone(); ps.y += P.height * 0.5;
    const tp = raySphere(p.pos, _d, ps, p.kind === 'acid' ? 0.75 : 0.55, step);
    const tp2 = raySphere(p.pos, _d, P.eye, 0.4, step);
    const tpp = Math.min(tp, tp2);
    if (tpp < Infinity && (!hit.hit || tpp < t)) {
      const at = p.pos.clone().addScaledVector(_d, tpp);
      if (p.kind === 'rocket') detonate(at, 3, p.dmg / dmgMul(), p.pop ? p.hex : undefined);
      else if (p.kind === 'acid') { P.hurt(p.dmg, p.pos); acidPool(new THREE.Vector3(at.x, 0.03, at.z), 2.2, 3); FX.glowAt(at, [0.6, 2.5, 0.2], 1, 0.3); }
      else { P.hurt(p.dmg, p.src ? p.src.pos : p.pos); if (p.src?.elite?.id === 'vampiric') p.src.hp = Math.min(p.src.maxHp, p.src.hp + p.dmg * 2); }
      G.scene.remove(p.m); eproj.splice(i, 1); continue;
    }
    if (hit.hit || p.life <= 0) {
      const at = hit.hit ? hit.point : p.pos;
      if (p.kind === 'rocket') detonate(at.clone(), 3, p.dmg / dmgMul(), p.pop ? p.hex : undefined);
      else if (p.kind === 'acid') { acidPool(new THREE.Vector3(at.x, Math.max(0.03, at.y + 0.02), at.z), 2.4, 4); FX.sparks(at, 10, [0.6, 2.5, 0.2], 4, hit.normal, 0.06, 0.4); }
      else { FX.sparks(at, 4, FX.color(p.hex).map(c => c * 3), 4, hit.normal, 0.04, 0.25); if (hit.hit) FX.decal(at, hit.normal, 0.12); }
      G.scene.remove(p.m); eproj.splice(i, 1); continue;
    }
    p.pos.addScaledVector(p.vel, dt);
    p.m.position.copy(p.pos);
    p.m.lookAt(_v.copy(p.pos).add(p.vel));
    if (p.kind === 'rocket') { FX.puff(p.pos, 1, [0.3, 0.3, 0.3], 0.3, 0.2, 1, 0.5); FX.glowAt(p.pos, [5, 2, 0.5], 0.3, 0.1); }
    else if (p.kind === 'acid') FX.glowAt(p.pos, [0.4, 2, 0.15], 0.25, 0.25, null, 2);
    else if (Math.random() < 0.5) FX.glowAt(p.pos, FX.color(p.hex).map(c => c * 1.5), 0.15, 0.08);
  }
}

const poolGeo = new THREE.CircleGeometry(1, 28); poolGeo.rotateX(-Math.PI / 2);
function acidPool(p, r, life) {
  const m = new THREE.Mesh(poolGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 1.6, 0.1), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.position.copy(p); m.scale.setScalar(0.1); G.scene.add(m);
  pools.push({ m, pos: p, r, life, max: life });
}

function shockwave(p, maxR, dmg, hex = 0xff6020) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(1, hex === 0xff6020 ? 0.15 : 0.055, 6, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(hex === 0xff6020 ? 4 : 1.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(p.x, 0.3, p.z); G.scene.add(m);
  waves.push({ m, pos: p.clone().setY(0), r: 0.5, maxR, speed: 15, dmg, hit: false });
}

// ---------------- AI ----------------
function moveToward(e, target, speed, dt, keepDist = 0) {
  _d.set(target.x - e.pos.x, 0, target.z - e.pos.z);
  const dist = _d.length(); if (dist < 0.01) return dist;
  _d.divideScalar(dist);
  if (keepDist && dist < keepDist) _d.negate();
  steer(e, _d, speed, dt);
  return dist;
}
const _probe = new THREE.Vector3(), _pd = new THREE.Vector3();
function steer(e, dir, speed, dt) {
  // obstacle avoidance by probing
  const T = e.T;
  if (!T.flying) {
    _probe.set(e.pos.x, e.pos.y + 0.5, e.pos.z);
    let best = dir.clone(), clear = probeClear(_probe, dir, 2.2 + T.r);
    if (!clear) {
      for (const a of [0.6, -0.6, 1.2, -1.2, 1.8, -1.8]) {
        const ang = a * e.strafe;
        _pd.set(dir.x * Math.cos(ang) - dir.z * Math.sin(ang), 0, dir.x * Math.sin(ang) + dir.z * Math.cos(ang));
        if (probeClear(_probe, _pd, 2.2 + T.r)) { best.copy(_pd); break; }
      }
    }
    dir = best;
  }
  // separation
  for (const o of list) {
    if (o === e || !o.alive) continue;
    const dx = e.pos.x - o.pos.x, dz = e.pos.z - o.pos.z, d2 = dx * dx + dz * dz, rr = (T.r + o.T.r) * 1.3;
    if (d2 < rr * rr && d2 > 1e-4) { const d = Math.sqrt(d2); dir.x += dx / d * 0.8; dir.z += dz / d * 0.8; }
  }
  dir.normalize();
  const sm = speed * 0.78 * e.speedMul * (1 - e.chill / 160) * G.enemyTimeScale;
  e.vel.x = damp(e.vel.x, dir.x * sm, 6, dt); e.vel.z = damp(e.vel.z, dir.z * sm, 6, dt);
}
function probeClear(o, d, len) {
  for (const b of colliders) if (rayBox(o, d, b, len, null) < len) return false;
  return true;
}
function face(e, target, dt, rate = 8) {
  const want = Math.atan2(target.x - e.pos.x, target.z - e.pos.z);
  e.yaw += angleDiff(e.yaw, want) * Math.min(1, dt * rate);
}
function muzzle(e) {
  if (e.P.muzzleObj) return e.P.muzzleObj.getWorldPosition(new THREE.Vector3());
  const m = e.P.muzzle || new THREE.Vector3(0, e.T.h * 0.7, 0.5);
  const c = Math.cos(e.yaw), s = Math.sin(e.yaw), k = e.scale;
  return new THREE.Vector3(e.group.position.x + (m.x * c + m.z * s) * k, e.group.position.y + m.y * k, e.group.position.z + (-m.x * s + m.z * c) * k);
}
function playerTarget(e) {
  // ground melee units route to jump pads when the player is up high
  const P = G.player;
  if (!e.T.flying && P.pos.y > 2.4 && e.pos.y < 1) {
    let best = null, bd = Infinity;
    for (const pad of world.jumpPads) { const d = pad.pos.distanceTo(P.pos) + pad.pos.distanceTo(e.pos) * 0.5; if (d < bd) { bd = d; best = pad; } }
    if (best) return best.pos;
  }
  return P.pos;
}

const AI = {
  trooper(e, dt, P, dist) {
    const prefer = e.los ? 14 : 4;
    e.strafeT -= dt; if (e.strafeT <= 0) { e.strafe *= -1; e.strafeT = rand(1.2, 3); }
    const tgt = playerTarget(e);
    if (dist > prefer + 4 || !e.los) moveToward(e, tgt, e.T.speed, dt);
    else {
      _w.set(P.pos.x - e.pos.x, 0, P.pos.z - e.pos.z).normalize();
      _d.set(-_w.z * e.strafe, 0, _w.x * e.strafe);
      if (dist < prefer - 4) _d.addScaledVector(_w, -1);
      steer(e, _d.normalize(), e.T.speed * 0.7, dt);
    }
    face(e, P.pos, dt);
    if (e.los && e.cd <= 0 && dist < 45) { e.burst = e.type === 'phantom' ? 4 : 3; e.cd = rand(1.6, 2.6) / (e.elite?.id === 'swift' ? 1.3 : 1); e.burstT = 0; }
    if (e.burst > 0) {
      e.burstT -= dt;
      if (e.burstT <= 0) { e.burstT = 0.14; e.burst--; const m = muzzle(e); shoot(e, m, leadTarget(m, 32), 32, e.type === 'phantom' ? 7 : 6, e.type === 'phantom' ? 'plasma' : 'bolt'); A.sfxEnemyShot(m, 'zap'); FX.flash(m, e.T.eye, 3, 5, 0.05); }
    }
  },
  phantom(e, dt, P, dist) {
    AI.trooper(e, dt, P, dist);
    e.cd2 -= dt;
    if (e.cd2 <= 0) {
      e.cd2 = rand(3, 5);
      FX.sparks(e.center, 20, [3, 0.6, 3], 5, null, 0.05, 0.4); A.sfxTeleport(e.center);
      for (let k = 0; k < 10; k++) {
        const a = rand(0, 6.28), r = rand(8, 15), nx = P.pos.x + Math.cos(a) * r, nz = P.pos.z + Math.sin(a) * r;
        if (Math.abs(nx) < 47 && Math.abs(nz) < 47 && groundAt(nx, nz, 0.5, 20) === 0) { e.pos.set(nx, 0, nz); break; }
      }
      FX.sparks(new THREE.Vector3(e.pos.x, 1, e.pos.z), 20, [3, 0.6, 3], 5, null, 0.05, 0.4);
    }
    e.mats.ghost.opacity = 0.18 + Math.abs(Math.sin(G.time * 3 + e.id * 10)) * 0.3 + (e.burst > 0 ? 0.4 : 0);
  },
  ripper(e, dt, P, dist) {
    const tgt = playerTarget(e);
    if (e.state === 'leap') {
      if (e.grounded && e.t > 0.2) e.state = 'chase';
    } else {
      moveToward(e, tgt, e.T.speed, dt);
      if (dist < 7 && dist > 2.5 && e.cd <= 0 && e.grounded && Math.abs(P.pos.y - e.pos.y) < 3) {
        e.state = 'leap'; e.t = 0; e.cd = rand(2, 3);
        _d.set(P.pos.x - e.pos.x, 0, P.pos.z - e.pos.z).normalize();
        e.vel.copy(_d).multiplyScalar(10.5); e.vy = 6; e.grounded = false; A.sfxRoar(e.pos, 0.6);
      }
    }
    face(e, P.pos, dt, 12);
    meleeCheck(e, P, dist, 1.9, 14);
  },
  volatile(e, dt, P, dist) {
    if (e.state === 'arming') {
      e.t += 0; e.armT -= dt; e.vel.multiplyScalar(0.9);
      if (Math.floor(e.armT * 10) % 2 === 0) A.sfxTelegraph(e.pos, 1.5);
      e.P.core.scale.setScalar(1 + (0.7 - e.armT) * 1.2);
      if (e.armT <= 0) { e.hp = 0; damage(e, 1, { type: 'explosive' }); }
      return;
    }
    moveToward(e, playerTarget(e), e.T.speed, dt);
    face(e, P.pos, dt, 12);
    e.P.core.scale.setScalar(1 + Math.sin(G.time * 12) * 0.1);
    if (dist < 2.6) { e.state = 'arming'; e.armT = 0.7; }
  },
  spitter(e, dt, P, dist) {
    const prefer = 16;
    if (!e.los || dist > prefer + 6) moveToward(e, playerTarget(e), e.T.speed, dt);
    else moveToward(e, P.pos, e.T.speed * 0.6, dt, prefer - 3);
    face(e, P.pos, dt);
    if (e.P.sac) { const near = e.cd < 0.5 ? (0.5 - e.cd) * 2 : 0; e.P.sac.scale.setScalar(0.62 + Math.sin(G.time * 4) * 0.05 + near * 0.6); e.mats.sac.emissiveIntensity = 0.8 + near * 1.6; } // small and dim at rest, swelling as a warning just before it spits
    if (e.cd <= 0 && dist < 32 && e.los) {
      e.cd = rand(2.6, 3.6);
      const m = muzzle(e); const tgt = P.pos.clone().addScaledVector(P.vel, 0.6);
      const dx = tgt.x - m.x, dz = tgt.z - m.z, h = Math.hypot(dx, dz);
      const tFlight = clamp(h / 14, 0.6, 2.0), g = 14;
      const vy = (tgt.y + 0.5 - m.y + 0.5 * g * tFlight * tFlight) / tFlight;
      const v = new THREE.Vector3(dx / tFlight, vy, dz / tFlight);
      const sp = v.length();
      shoot(e, m, v.normalize(), sp, 14, 'acid', { grav: g, life: 5 });
      A.sfxEnemyShot(m, 'spit');
    }
  },
  wasp(e, dt, P, dist) {
    e.strafeT -= dt; if (e.strafeT <= 0) { e.strafe *= -1; e.strafeT = rand(2, 4); e.hoverY = Math.min(flyMax(), rand(3, 7) + Math.max(0, P.pos.y)); }
    _w.set(P.pos.x - e.pos.x, 0, P.pos.z - e.pos.z); const hd = _w.length(); _w.normalize();
    _d.set(-_w.z * e.strafe, 0, _w.x * e.strafe);
    if (hd > 14) _d.addScaledVector(_w, 1.5); else if (hd < 7) _d.addScaledVector(_w, -1);
    steer(e, _d.normalize(), e.T.speed, dt);
    e.pos.y = damp(e.pos.y, e.hoverY + Math.sin(G.time * 2 + e.id * 10) * 0.4, 2, dt);
    face(e, P.pos, dt, 10);
    for (const r of e.P.rotors) r.rotation.y += dt * 40;
    e.P.torso.rotation.z = damp(e.P.torso.rotation.z, -e.strafe * 0.25, 4, dt);
    if (e.los && e.cd <= 0 && dist < 35) { e.cd = rand(1.0, 1.8); const m = muzzle(e); shoot(e, m, leadTarget(m, 38), 38, 5, 'bolt'); A.sfxEnemyShot(m, 'zap'); }
  },
  bulwark(e, dt, P, dist) {
    moveToward(e, playerTarget(e), e.T.speed, dt);
    face(e, P.pos, dt, 3.5);
    if (e.P.field) { e.P.field.material.opacity = damp(e.P.field.material.opacity, 0.3 + Math.sin(G.time * 5) * 0.06, 6, dt); }
    if (dist < 3 && e.cd <= 0) { e.cd = 1.6; e.attack = 'slam'; e.attackT = 0.45; A.sfxRoar(e.pos, 1.1); }
    if (e.attack === 'slam') {
      e.attackT -= dt; if (e.P.arms) e.P.arms[1].rotation.x = -2.6 * Math.sin((1 - e.attackT / 0.45) * Math.PI);
      if (e.attackT <= 0) { e.attack = null; if (dist < 3.3) { P.hurt(26 * dmgMul(), e.pos); P.vel.add(_w.set(P.pos.x - e.pos.x, 0, P.pos.z - e.pos.z).normalize().multiplyScalar(12)); P.vel.y += 4; } FX.ring(e.pos.clone().setY(0.05), 0x30b0ff, 3.5, 0.4); G.addShake(0.3); }
    }
  },
  watcher(e, dt, P, dist) {
    const prefer = 28;
    if (e.state !== 'aim') {
      if (!e.los || dist > 45) moveToward(e, playerTarget(e), e.T.speed, dt);
      else moveToward(e, P.pos, e.T.speed * 0.8, dt, prefer);
      face(e, P.pos, dt);
      if (e.los && e.cd <= 0 && dist < 70) { e.state = 'aim'; e.aimT = [2.0, 1.6, 1.25][G.difficulty]; e.aimMax = e.aimT; A.sfxTelegraph(e.pos, 0.6); }
      e.P.laser.visible = false;
    } else {
      e.vel.multiplyScalar(0.85);
      face(e, P.pos, dt, 4);
      e.aimT -= dt;
      const m = muzzle(e); const aim = P.eye.clone().sub(m); const len = aim.length(); aim.normalize();
      const t = raycastWorld(m, aim, len, hit);
      const blocked = hit.hit && t < len - 0.3;
      const L = e.P.laser; L.visible = true; L.position.copy(m); L.lookAt(P.eye);
      const k = 1 - e.aimT / e.aimMax;
      L.scale.set(0.012 + k * 0.03, 0.012 + k * 0.03, blocked ? t : len);
      L.material.opacity = 0.4 + k * 0.6 * (Math.sin(G.time * 40) * 0.2 + 0.8);
      if (Math.floor(e.aimT * 6) !== Math.floor((e.aimT + dt) * 6)) A.sfxTelegraph(e.pos, 0.8 + k);
      G.hud && !blocked && G.hud.warn(k);
      if (blocked && e.aimT < e.aimMax - 0.4) { e.state = 'move'; e.cd = 1.2; L.visible = false; }
      else if (e.aimT <= 0) {
        e.state = 'move'; e.cd = rand(3, 4.5); L.visible = false;
        if (!blocked) { P.hurt(34 * dmgMul(), e.pos); }
        FX.tracer(m, blocked ? m.clone().addScaledVector(aim, t) : P.eye.clone().add(new THREE.Vector3(0, -0.3, 0)), 0xff3030, 0.05, 0.25, 5);
        A.sfxEnemyShot(m, 'snipe'); FX.flash(m, 0xff3030, 8, 8, 0.1);
      }
    }
  },
  hive(e, dt, P, dist) {
    e.pos.y = damp(e.pos.y, Math.min(3.5, flyMax() - 0.8) + Math.sin(G.time + e.id * 10) * 0.5, 2, dt);
    if (dist < 18) moveToward(e, P.pos, e.T.speed, dt, 20); else moveToward(e, P.pos, e.T.speed, dt);
    face(e, P.pos, dt, 2);
    e.P.plates.rotation.y += dt * 1.2; e.P.tent.forEach((t, i) => { t.rotation.x = Math.sin(G.time * 2 + i) * 0.4; t.rotation.z = Math.cos(G.time * 2 + i) * 0.4; });
    e.P.core.scale.setScalar(1 + Math.sin(G.time * 3) * 0.12);
    // spawn
    if (e.cd <= 0 && e.children < 4 && list.length < 26) {
      e.cd = rand(6, 9);
      for (let k = 0; k < 2; k++) { const c = spawn(Math.random() < 0.6 ? 'wasp' : 'ripper', e.pos.clone().add(new THREE.Vector3(rand(-2, 2), 0, rand(-2, 2))).setY(0), { parent: e, zone: e.zone }); c.spawnT = 0.3; e.children++; }
      FX.sparks(e.center, 30, [4, 3, 0.5], 6, null, 0.06, 0.5); A.sfxSpawn(e.center);
    }
    // heal beam
    let tgt = null, lo = 0.95;
    for (const o of list) if (o !== e && o.alive && !o.T.boss && o.hp / o.maxHp < lo && o.center.distanceTo(e.center) < 14) { lo = o.hp / o.maxHp; tgt = o; }
    if (tgt) { tgt.hp = Math.min(tgt.maxHp, tgt.hp + 22 * dt); e.P.beam.visible = true; e.P.beam.position.copy(e.center); e.P.beam.lookAt(tgt.center); e.P.beam.scale.set(0.06, 0.06, e.center.distanceTo(tgt.center)); if (Math.random() < 0.3) FX.glowAt(tgt.center, [2, 2, 0.3], 0.3, 0.3, new THREE.Vector3(0, 2, 0)); }
    else e.P.beam.visible = false;
  },
  juggernaut(e, dt, P, dist) {
    if (!e.attack) moveToward(e, playerTarget(e), e.T.speed, dt);
    else e.vel.multiplyScalar(0.9);
    face(e, P.pos, dt, 2.5);
    if (!e.attack && e.cd <= 0 && e.los && dist > 6) { e.attack = 'rockets'; e.attackT = 1.0; e.fired = 0; e.cd = rand(4.5, 6); }
    if (!e.attack && e.cd2 <= 0 && dist < 6) { e.attack = 'slam'; e.attackT = 0.9; e.cd2 = 3.5; A.sfxRoar(e.pos, 1.5); }
    if (e.attack === 'rockets') {
      e.attackT -= dt;
      const want = Math.floor((1 - e.attackT) * 4);
      while (e.fired < Math.min(4, want)) {
        const pod = e.P.pods[e.fired % 2]; const wp = new THREE.Vector3(); pod.getWorldPosition(wp);
        const dir = leadTarget(wp, 18).add(new THREE.Vector3(0, 0.4, 0)).normalize();
        shoot(e, wp, dir, 18, 22, 'rocket', { homing: 1.2, life: 6 }); A.sfxEnemyShot(wp, 'rocket'); e.fired++;
        FX.puff(wp, 4, [0.4, 0.4, 0.4], 0.5, 1, 1.4, 0.5);
      }
      if (e.attackT <= 0) e.attack = null;
    } else if (e.attack === 'slam') {
      e.attackT -= dt;
      (e.P.arms || []).forEach(a => a.rotation.x = -2.8 * Math.sin(clamp(1 - e.attackT / 0.9, 0, 1) * Math.PI));
      if (e.attackT <= 0) { e.attack = null; shockwave(e.pos, 12, 30); G.addShake(0.6); FX.puff(e.pos.clone().setY(0.3), 12, [0.3, 0.28, 0.25], 1.2, 3, 1.5, 0.6); A.sfxExplosion(e.pos, 0.8); }
    }
  },
  // The Mother (Mission 4). Every attack has its own wind-up pose, so you can read what is coming:
  // one arm drawn back = scythe swipe, both arms up = slam (jump), tentacles rising = homing spores, eye burning = brine.
  mother(e, dt, P, dist) {
    const M = e.P.mother, hpK = e.hp / e.maxHp, feed = (t) => G.hud.feed(t, 'boss');
    const reach = 8.5, sp = [1, 1.15, 1.4][e.phase - 1];
    const go = (name, t) => { e.attack = name; e.attackT = t; e.fired = 0; e.struck = false; e.lastAtk = name; };
    if ((hpK < 0.6 && e.phase === 1) || (hpK < 0.3 && e.phase === 2)) { // she screams, and calls her children
      e.phase++; go('roar', 2.2); M.set('roar', 6); A.sfxRoar(e.pos, 1 + e.phase * 0.5); G.addShake(0.8);
      feed(e.phase === 2 ? 'THE MOTHER SCREAMS — HER CHILDREN ANSWER' : 'SHE IS DYING — SHE KNOWS IT');
      if (e.phase === 2) addsNear(e, ['ripper', 'volatile', 'trooper'], 4, false); else addsNear(e, ['wasp'], 2, true);
    }
    e.P.core.scale.setScalar(0.001); // the Colossus's reactor core has no place on her
    if (!e.attack) {
      moveToward(e, P.pos, e.T.speed * sp, dt, [11, 8.5, 6][e.phase - 1]); face(e, P.pos, dt, 1.6);
      if (e.cd <= 0) {
        const opts = dist < reach + 1 ? ['swipe', 'swipe', 'slam'] : ['spray', 'spores', 'slam'];
        if (e.phase >= 2) opts.push(dist < reach + 1 ? 'swipe' : 'spores', 'slam');
        const next = pick(opts.filter((o) => o !== e.lastAtk || o === 'swipe'));
        e.cd = rand(1.3, 2.1) / sp;
        if (next === 'swipe') { e.arm = e.arm ? 0 : 1; e.combo = e.phase; go('swipe', 1.0 / sp); M.set('swipeUp' + e.arm, 6); A.sfxTelegraph(e.pos, 0.6); }
        else if (next === 'slam') { go('slam', 1.45); M.set('slamUp', 4); A.sfxRoar(e.pos, 1.6); feed('BOTH ARMS RISE — JUMP!'); }
        else if (next === 'spores') { go('spores', 3.0); M.set('spores', 3.5); A.sfxTelegraph(e.pos, 0.5); feed('SPORES — SHOOT THEM DOWN OR KEEP MOVING'); }
        else { go('spray', 3.3); M.set('spray', 5); A.sfxTelegraph(e.pos, 0.8); feed('HER EYE BURNS — FIND COVER'); }
      }
      return;
    }
    e.vel.multiplyScalar(0.9); e.attackT -= dt;
    const done = (cd = 0) => { e.attack = null; e.cd = Math.max(e.cd, cd); M.set('idle', 2.5); };
    if (e.attack === 'roar') { if (Math.random() < 0.5) G.addShake(0.05); if (e.attackT <= 0) done(0.6); }
    else if (e.attack === 'swipe') { // wind-up, strike at 0.38 s to go, then either the other arm or recover
      if (!e.struck) face(e, P.pos, dt, 2.2);
      if (!e.struck && e.attackT < 0.38) {
        e.struck = true; M.set('swipe' + e.arm, 16); A.sfxDash(); A.sfxMelee(false);
        const tip = M.scythe(e.arm, new THREE.Vector3()); FX.puff(tip, 4, [0.2, 0.35, 0.4], 0.8, 2, 0.8, 0.4);
        const front = Math.abs(angleDiff(e.yaw, Math.atan2(P.pos.x - e.pos.x, P.pos.z - e.pos.z))) < 1.15;
        if (dist < reach && front && P.pos.y - e.pos.y < 3.5) {
          P.hurt(30 * dmgMul(), e.pos); G.addShake(0.5); FX.blood(P.eye, 6, [2, 0.2, 0.1]);
          const k = 11 / Math.max(0.5, dist); P.vel.x += (P.pos.x - e.pos.x) * k; P.vel.z += (P.pos.z - e.pos.z) * k; P.vel.y = Math.max(P.vel.y, 4);
        }
      }
      if (e.attackT <= 0) {
        if (--e.combo > 0 && dist < reach + 1.5) { e.arm = e.arm ? 0 : 1; go('swipe', 0.75 / sp); M.set('swipeUp' + e.arm, 9); } else done(0.7);
      }
    } else if (e.attack === 'slam') {
      if (!e.struck) face(e, P.pos, dt, 0.8);
      if (!e.struck && e.attackT < 0.42) { e.struck = true; M.set('slamDown', 15); }
      if (e.struck && !e.fired && e.attackT < 0.26) {
        e.fired = 1; shockwave(e.pos, 40, 32, 0x20ffd0); G.addShake(1); A.sfxExplosion(e.pos, 2);
        for (const i of [0, 1]) { const t = M.scythe(i, new THREE.Vector3()).setY(0.3); FX.puff(t, 10, [0.25, 0.32, 0.34], 1.6, 4, 1.6, 0.6); FX.sparks(t, 20, [0.4, 2.6, 2.2], 9, null, 0.07, 0.6); }
        if (e.phase === 3) e.wave2 = 0.5;
      }
      if (e.attackT <= -0.35) done(0.5);
    } else if (e.attack === 'spores') { // tentacles rise, tips glow, then let go one after another
      face(e, P.pos, dt, 0.8);
      const n = [5, 7, 9][e.phase - 1], tip = M.tip((Math.random() * 6) | 0, new THREE.Vector3());
      if (Math.random() < 0.7) FX.glowAt(tip, [0.4, 3, 2.4], 0.35, 0.4, new THREE.Vector3(0, 1, 0));
      const want = Math.min(n, Math.floor((2.0 - e.attackT) / 1.6 * n) + 1);
      while (e.attackT < 2.0 && e.fired < want) {
        const wp = M.tip(e.fired, new THREE.Vector3()), dir = new THREE.Vector3(rand(-0.5, 0.5), 1, rand(-0.5, 0.5)).normalize();
        shoot(e, wp, dir, 8.5, 16, 'rocket', { homing: 1.5, life: 8, hex: 0x30ffd0, size: 1.7, pop: true }); A.sfxEnemyShot(wp, 'acid'); FX.puff(wp, 3, [0.2, 0.5, 0.45], 0.5, 1, 1, 0.5); e.fired++;
      }
      if (e.attackT <= 0) done(0.4);
    } else if (e.attack === 'spray') { // the eye charges for 0.8 s, then rakes a line of brine bolts across you
      face(e, P.pos, dt, 1.1);
      const eye = M.eye(new THREE.Vector3()); eye.x += Math.sin(e.yaw) * 1.1; eye.z += Math.cos(e.yaw) * 1.1;
      if (e.attackT > 2.5) { FX.glowAt(eye, [0.6, 4, 3.4], 0.5 + (3.3 - e.attackT) * 1.4, 0.12); FX.flash(eye, 0x40ffe0, 10 * (3.4 - e.attackT), 12, 0.06); }
      else {
        e.mgT = (e.mgT || 0) - dt;
        while (e.mgT <= 0 && e.attackT > 0) {
          e.mgT += 0.075 / sp;
          const dir = leadTarget(eye, 40, 0.5), w = Math.sin(e.attackT * 5) * 0.09; dir.x += Math.cos(e.yaw) * w + rand(-0.02, 0.02); dir.z -= Math.sin(e.yaw) * w; dir.y += rand(-0.025, 0.025); dir.normalize();
          shoot(e, eye, dir, 40, 6, 'heavy', { hex: 0x40ffe0, size: 1.5 }); if (e.fired++ % 2 === 0) A.sfxEnemyShot(eye, 'heavy'); FX.flash(eye, 0x40ffe0, 8, 9, 0.05);
        }
      }
      if (e.attackT <= 0) done(0.4);
    }
  },
  colossus(e, dt, P, dist) {
    if (e.P.mother) {
      if (e.wave2 > 0) { e.wave2 -= dt; if (e.wave2 <= 0) shockwave(e.pos, 40, 28, 0x20ffd0); }
      AI.mother(e, dt, P, dist); return;
    }
    const hpK = e.hp / e.maxHp;
    if (hpK < 0.6 && e.phase === 1) { e.phase = 2; G.hud.feed(e.name + ' ENRAGED', 'boss'); A.sfxRoar(e.pos, 2); addsNear(e, ['ripper', 'volatile', 'trooper'], 4, false); }
    if (hpK < 0.3 && e.phase === 2) { e.phase = 3; G.hud.feed('CORE CRITICAL — FINAL PHASE', 'boss'); A.sfxRoar(e.pos, 2.4); addsNear(e, ['wasp'], 2, true); }
    const sp = e.phase === 3 ? 1.4 : 1;
    if (!e.attack) { moveToward(e, P.pos, e.T.speed * sp, dt, 12); face(e, P.pos, dt, 1.5); }
    else { e.vel.multiplyScalar(0.92); face(e, P.pos, dt, e.attack === 'sweep' ? 1.2 : 0.6); }
    e.P.core.scale.setScalar(1 + Math.sin(G.time * (4 + e.phase * 3)) * 0.15);
    if (!e.attack && e.cd <= 0) {
      const opts = ['sweep', 'barrage', dist < 14 ? 'stomp' : 'sweep'];
      if (e.phase >= 2) opts.push('barrage', 'stomp');
      e.attack = pick(opts);
      e.attackT = { sweep: 2.8, barrage: 2.0, stomp: 1.3 }[e.attack]; e.fired = 0; e.cd = rand(1.4, 2.4) / sp;
      if (e.attack === 'stomp') A.sfxRoar(e.pos, 2);
      G.hud.feed({ sweep: 'MINIGUN SWEEP', barrage: 'ROCKET BARRAGE', stomp: 'SEISMIC STOMP — JUMP!' }[e.attack], 'boss');
    }
    if (e.attack === 'sweep') {
      e.attackT -= dt; e.P.mg.rotation.z += dt * 30;
      e.mgT = (e.mgT || 0) - dt;
      if (e.mgT <= 0 && e.attackT < 2.4) {
        e.mgT = 0.06 / sp; const wp = new THREE.Vector3(); e.P.mg.getWorldPosition(wp);
        const dir = leadTarget(wp, 45, 0.5); dir.x += rand(-0.06, 0.06); dir.y += rand(-0.03, 0.03); dir.normalize();
        shoot(e, wp, dir, 45, 5, 'heavy'); if (e.fired++ % 2 === 0) A.sfxEnemyShot(wp, 'heavy'); FX.flash(wp, 0xffc040, 6, 8, 0.05);
      }
      if (e.attackT <= 0) e.attack = null;
    } else if (e.attack === 'barrage') {
      e.attackT -= dt;
      const want = Math.floor((2 - e.attackT) * (e.phase === 3 ? 6 : 4));
      while (e.fired < want) {
        const wp = new THREE.Vector3(); e.P.pod.getWorldPosition(wp);
        const dir = new THREE.Vector3(rand(-0.4, 0.4), 1, rand(-0.4, 0.4)).normalize();
        shoot(e, wp, dir, 16, 18, 'rocket', { homing: 1.6, life: 7 }); A.sfxEnemyShot(wp, 'rocket'); e.fired++;
      }
      if (e.attackT <= 0) e.attack = null;
    } else if (e.attack === 'stomp') {
      e.attackT -= dt;
      const leg = e.P.legs[0].hip; leg.rotation.x = -0.8 * Math.sin(clamp(1 - e.attackT / 1.3, 0, 1) * Math.PI);
      if (e.attackT <= 0) {
        e.attack = null; shockwave(e.pos, 40, 32, 0xff3020); G.addShake(1); A.sfxExplosion(e.pos, 2);
        if (e.phase === 3) setTimeout(() => shockwave(e.pos, 40, 28, 0xff3020), 450);
        FX.puff(e.pos.clone().setY(0.3), 20, [0.3, 0.28, 0.25], 2, 4, 2, 0.6);
      }
    }
    // footstep shake
    if (Math.abs(Math.sin(e.walk)) < 0.08 && e.vel.length() > 0.5) { G.addShake(0.08); }
  },
};

function meleeCheck(e, P, dist, range, dmg) {
  if (dist < range && Math.abs(P.pos.y - e.pos.y) < 1.8 && e.hitPlayerCd <= 0) {
    e.hitPlayerCd = 0.9 / (e.elite?.id === 'swift' ? 1.3 : 1); e.punchT = 0.45;
    P.hurt(dmg * dmgMul(), e.pos);
    if (e.elite?.id === 'vampiric') e.hp = Math.min(e.maxHp, e.hp + dmg * 2);
    FX.blood(P.eye, 4, [2, 0.2, 0.1]);
  }
}

// ---------------- per-frame ----------------
const _tv = new THREE.Vector3();
export function updateEnemies(dt0) {
  const P = G.player;
  const dt = dt0 * G.enemyTimeScale;
  updateProjectiles(dt);
  let tagI = 0;
  const cam = G.camera, w = innerWidth, h = innerHeight;
  for (let i = list.length - 1; i >= 0; i--) {
    const e = list[i];
    if (!e.alive) { list.splice(i, 1); continue; }
    const T = e.T;
    // spawn rise
    if (e.spawnT > 0) {
      e.spawnT -= dt;
      const k = 1 - Math.max(0, e.spawnT) / (T.flying ? 0.6 : 1);
      e.group.position.set(e.pos.x, T.flying ? e.pos.y : lerp(-T.h * e.scale, e.pos.y, k * k * (3 - 2 * k)), e.pos.z);
      if (Math.random() < 0.6) FX.glowAt(new THREE.Vector3(e.pos.x + rand(-0.6, 0.6), 0.1, e.pos.z + rand(-0.6, 0.6)), FX.color(e.elite ? e.elite.color : T.eye).map(c => c * 3), 0.2, 0.6, new THREE.Vector3(0, 4, 0));
      updateSpheres(e);
      continue;
    }
    e.cd -= dt; e.cd2 -= dt; e.hitPlayerCd -= dt; e.t += dt; e.padCd -= dt;
    // status
    if (e.burnT > 0) {
      e.burnT -= dt; e.hp -= e.burnDps * dt * (e.elite?.id === 'armored' ? 0.6 : 1);
      if (Math.random() < 0.5) FX.glowAt(e.center.clone().add(new THREE.Vector3(rand(-0.3, 0.3), rand(-0.5, 0.5), rand(-0.3, 0.3))), [4, 1.4, 0.2], rand(0.15, 0.35), 0.4, new THREE.Vector3(0, 2.5, 0), -1, 0, 0.5);
      if (e.hp <= 0) { damage(e, 1, { type: 'fire' }); continue; }
    }
    if (e.chill > 0 && e.frozen <= 0) e.chill = Math.max(0, e.chill - dt * 12);
    if (e.elite?.id === 'regen') e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.035 * dt);
    if (e.maxShield > 0) { e.regenDelay -= dt; if (e.regenDelay <= 0 && e.shield < e.maxShield) { e.shield = Math.min(e.maxShield, e.shield + e.maxShield * 0.25 * dt); if (e.P.bubble) e.P.bubble.visible = true; } if (e.P.bubble) e.P.bubble.material.opacity = 0.08 + (e.shield / e.maxShield) * 0.12 + (G.time - e.lastHit < 0.15 ? 0.3 : 0); }
    // LOS (throttled)
    e.losT -= dt;
    const dist = Math.hypot(P.pos.x - e.pos.x, P.pos.z - e.pos.z);
    if (e.losT <= 0) { e.losT = rand(0.2, 0.35); _tv.set(e.pos.x, e.pos.y + T.h * 0.8 * e.scale, e.pos.z); e.los = !G.cheats.ghost && lineOfSight(_tv, P.eye); }
    if (G.cheats.ghost) e.los = false;

    if (e.frozen > 0) {
      e.frozen -= dt; e.vel.multiplyScalar(0.8);
      if (e.frozen <= 0) freezeLook(e, false);
    } else if (e.stun > 0) { e.stun -= dt; e.vel.multiplyScalar(0.85); if (Math.random() < 0.3) FX.sparks(e.center, 1, [2, 1.5, 5], 3, null, 0.04, 0.2); }
    else if (P.alive && !G.cheats.ghost) (AI[e.type] || AI.trooper)(e, dt, P, dist);
    else { e.vel.multiplyScalar(0.9); }

    // physics
    e.pos.x += e.vel.x * dt; e.pos.z += e.vel.z * dt;
    if (!T.flying) {
      e.vy -= 24 * dt; e.pos.y += e.vy * dt;
      const g = groundAt(e.pos.x, e.pos.z, T.r, e.pos.y + 0.6);
      if (e.pos.y <= g) { if (!e.grounded && e.vy < -8) G.addShake(T.hp > 400 ? 0.3 : 0); e.pos.y = g; e.vy = 0; e.grounded = true; } else e.grounded = false;
      // jump pads
      if (e.grounded && e.padCd <= 0) for (const pad of world.jumpPads) if (Math.hypot(pad.pos.x - e.pos.x, pad.pos.z - e.pos.z) < 1.3 && !T.boss && T.hp < 400) { e.vy = pad.v.y; e.vel.set(pad.v.x, 0, pad.v.z); e.grounded = false; e.padCd = 1.5; e.state = 'leap'; e.t = 0; }
      if (!e.grounded) { e.vel.multiplyScalar(1 - 0.2 * dt); }
      else if (e.state === 'leap' && e.t > 0.3) e.state = 'chase';
      _tv.copy(e.pos);
      if (!T.boss) resolveCylinder(e.pos, T.r * e.scale, T.h * e.scale);
    } else {
      e.pos.y = Math.max(1.5, e.pos.y);
      if (e.type === 'hive') {}
      _tv.set(e.pos.x, e.pos.y - 0.3, e.pos.z); resolveCylinder(_tv, T.r, 0.6); e.pos.x = _tv.x; e.pos.z = _tv.z;
    }
    const B = G.bounds; if (B) { e.pos.x = clamp(e.pos.x, B.minX, B.maxX); e.pos.z = clamp(e.pos.z, B.minZ, B.maxZ); }
    if (T.flying) e.pos.y = Math.min(e.pos.y, flyMax());
    e.group.position.copy(e.pos);
    e.group.rotation.y = e.yaw;

    // animation
    const spd = Math.hypot(e.vel.x, e.vel.z);
    if (e.P.robot) updateRobot(e, dt, spd);
    e.walk += dt * spd * (T.boss ? 0.6 : 2.2);
    if (e.P.legs) for (const L of e.P.legs) {
      const a = Math.sin(e.walk + (L.s > 0 ? 0 : Math.PI)) * Math.min(1, spd / 3) * 0.7;
      if (L.knee) { L.hip.rotation.x = a; L.knee.rotation.x = Math.max(0, -a) * 1.2 + 0.1; }
      else L.hip.rotation.x = (L.hip.userData.rx0 ??= L.hip.rotation.x) + a * 0.6;
    }
    if (e.P.torso && !T.flying) e.P.torso.position.y = (e.P.torso.userData.y0 ??= e.P.torso.position.y) + Math.abs(Math.sin(e.walk)) * 0.04 * e.scale;
    if (e.P.head && e.los) { e.P.head.rotation.x = clamp(-Math.atan2(P.eye.y - (e.pos.y + T.h), dist) , -0.5, 0.5); }
    if (e.P.blades) e.P.blades.forEach((b, k) => b.rotation.x = 0.3 + Math.sin(G.time * 10 + k * 3) * (e.state === 'leap' ? 0.8 : 0.2));
    // flash
    if (e.flash > 0) { e.flash -= dt0; e.mats.body.emissive.setRGB(e.flash > 0 ? 1.5 : 0, e.flash > 0 ? 1.5 : 0, e.flash > 0 ? 1.5 : 0); }
    if (e.elite && Math.random() < dt * 6) FX.glowAt(e.center.clone().add(new THREE.Vector3(rand(-0.4, 0.4), rand(-0.6, 0.6), rand(-0.4, 0.4))), FX.color(e.elite.color).map(c => c * 2.5), 0.12, 0.6, new THREE.Vector3(0, 1.5, 0));
    updateSpheres(e);

    // tag (elite name / health bar)
    if (!T.boss && tagI < tags.length && (e.elite || G.time - e.lastHit < 3)) {
      _tv.set(e.pos.x, e.pos.y + T.h * e.scale + 0.45, e.pos.z).project(cam);
      if (_tv.z < 1 && dist < 45) {
        const d = tags[tagI++];
        d.style.display = 'block';
        d.style.transform = `translate(${(_tv.x * 0.5 + 0.5) * w}px,${(-_tv.y * 0.5 + 0.5) * h}px) translate(-50%,-100%)`;
        d.firstChild.textContent = e.elite ? `${e.elite.name} ${e.name}` : e.name;
        d.firstChild.style.color = e.elite ? '#' + new THREE.Color(e.elite.color).getHexString() : '';
        d.querySelector('.eh').style.width = Math.max(0, e.hp / e.maxHp * 100) + '%';
        d.querySelector('.es').style.width = e.maxShield ? (e.shield / e.maxShield * 100) + '%' : '0%';
      }
    }
  }
  for (; tagI < tags.length; tagI++) tags[tagI].style.display = 'none';

  // robot corpses: finish the death animation, then sink into the floor
  for (let i = corpses.length - 1; i >= 0; i--) {
    const c = corpses[i]; c.t -= dt0;
    unspread(c.e.P); c.e.P.robot.mixer.update(dt0); updateAttachments(c.e);
    if (c.e.P.mother) { c.e.P.mother.update(dt0); if (c.t < 2.5) c.e.group.position.y -= dt0 * 0.9; }
    if (c.tip) { c.e.group.rotation.z = Math.min(1.5, c.e.group.rotation.z + dt0 * 4); c.e.P.robot.mixer.timeScale = 0; }
    if (c.e.T.flying && c.e.group.position.y > 0.4) c.e.group.position.y = Math.max(0.4, c.e.group.position.y - dt0 * 7); // drifters drop out of the air
    else if (c.t < 0.9) c.e.group.position.y -= dt0 * 1.4;
    if (c.t <= 0) { G.scene.remove(c.e.group); corpses.splice(i, 1); }
  }
  // debris physics
  for (let i = debris.length - 1; i >= 0; i--) {
    const d = debris[i];
    d.life -= dt0;
    d.v.y -= 20 * dt0;
    d.m.position.addScaledVector(d.v, dt0);
    d.m.rotation.x += d.av.x * dt0; d.m.rotation.y += d.av.y * dt0; d.m.rotation.z += d.av.z * dt0;
    if (d.m.position.y < 0.08) { d.m.position.y = 0.08; d.v.y *= -0.3; d.v.x *= 0.6; d.v.z *= 0.6; d.av.multiplyScalar(0.6); }
    if (d.life < 1) d.m.scale.multiplyScalar(1 - dt0 * 2);
    if (d.life <= 0) { G.scene.remove(d.m); debris.splice(i, 1); }
    else if (Math.random() < dt0 * 2 && d.life > 1.5) FX.puff(d.m.position, 1, [0.15, 0.15, 0.15], 0.3, 0.3, 1, 0.4);
  }
  // acid pools
  for (let i = pools.length - 1; i >= 0; i--) {
    const p = pools[i]; p.life -= dt;
    p.m.scale.setScalar(Math.min(p.r, p.m.scale.x + dt * 8));
    p.m.material.opacity = 0.55 * Math.min(1, p.life);
    if (Math.random() < 0.3) FX.glowAt(p.pos.clone().add(new THREE.Vector3(rand(-p.r, p.r) * 0.7, 0, rand(-p.r, p.r) * 0.7)), [0.4, 2, 0.1], 0.15, 0.5, new THREE.Vector3(0, 1, 0));
    if (Math.hypot(P.pos.x - p.pos.x, P.pos.z - p.pos.z) < p.r && Math.abs(P.pos.y - p.pos.y) < 0.5) P.hurt(18 * dmgMul() * dt, null, false, true);
    if (p.life <= 0) { G.scene.remove(p.m); pools.splice(i, 1); }
  }
  // shockwaves
  for (let i = waves.length - 1; i >= 0; i--) {
    const s = waves[i]; s.r += s.speed * dt;
    s.m.scale.setScalar(s.r); s.m.material.opacity = 1 - s.r / s.maxR;
    if (Math.random() < 0.8) { const a = rand(0, 6.28); FX.glowAt(new THREE.Vector3(s.pos.x + Math.cos(a) * s.r, 0.2, s.pos.z + Math.sin(a) * s.r), [4, 1.5, 0.4], 0.4, 0.3, new THREE.Vector3(0, 2, 0)); }
    const pd = Math.hypot(P.pos.x - s.pos.x, P.pos.z - s.pos.z);
    if (!s.hit && Math.abs(pd - s.r) < 0.9 && P.pos.y < 0.6 + groundAt(P.pos.x, P.pos.z, 0.3, P.pos.y + 0.1)) { s.hit = true; P.hurt(s.dmg * dmgMul(), s.pos); P.vel.y += 6; }
    if (s.r >= s.maxR) { G.scene.remove(s.m); waves.splice(i, 1); }
  }
}

// One hostile on its own, for the cutscenes: same model and materials as in the mission, standing at the origin facing +Z.
export function showpiece(type) {
  const e = spawn(type, new THREE.Vector3(), { silent: true }), TR = tripoFor(type), g = e.group;
  list.splice(list.indexOf(e), 1); G.scene.remove(g); if (e.P.laser) G.scene.remove(e.P.laser); if (e.P.beam) G.scene.remove(e.P.beam);
  const h = TR ? TR.h : e.T.h; e.yaw = 0; e.vel.set(0, 0, 0); g.rotation.set(0, 0, 0); g.position.set(0, e.T.flying ? 0.45 : 0, 0);
  if (e.P.mother && e.P.core) e.P.core.scale.setScalar(0.001);
  else if (type === 'volatile' && e.P.core) { e.mats.eye.color.multiplyScalar(0.22); e.P.core.scale.setScalar(0.35); } // close up, its core would white out the shot
  if (e.P.sac) { e.P.sac.scale.setScalar(0.4); e.mats.sac.emissiveIntensity = 0.5; }
  for (const m of Object.values(e.mats)) if (m && m.userData && m.userData.lift) m.userData.lift.value = e.T.boss ? 0.12 : 0.4; // the stage has its own lamps
  const low = TR && TR.lift ? TR.lift * 0.6 : 0; g.position.y -= low;
  return {
    group: g, h: h + (e.T.flying ? 0.9 : 0) + (TR && TR.lift ? TR.lift * 0.8 : 0), name: e.name, boss: !!e.T.boss, mother: e.P.mother || null,
    update(dt) { if (e.P.robot) updateRobot(e, dt, 0); else if (e.P.torso) e.P.torso.rotation.y = Math.sin(G.time * 0.8) * 0.12; },
    dispose() { for (const m of Object.values(e.mats)) if (m && m.dispose && !m.userData.shared) m.dispose(); },
  };
}

export function prewarmProjectiles(at) {
  for (const k of ['bolt', 'acid', 'rocket', 'plasma', 'heavy']) shoot(null, at.clone(), new THREE.Vector3(0, -1, 0), 0.001, 0, k, { life: 0.01 });
  acidPool(at.clone(), 1, 0.01); shockwave(at.clone(), 1, 0);
}
export function clearAll() {
  for (const c of corpses) G.scene.remove(c.e.group); corpses.length = 0;
  for (const e of list) { G.scene.remove(e.group); if (e.P.laser) G.scene.remove(e.P.laser); if (e.P.beam) G.scene.remove(e.P.beam); }
  list.length = 0;
  for (const p of eproj) G.scene.remove(p.m); eproj.length = 0;
  for (const d of debris) G.scene.remove(d.m); debris.length = 0;
  for (const p of pools) G.scene.remove(p.m); pools.length = 0;
  for (const s of waves) G.scene.remove(s.m); waves.length = 0;
  for (const t of tags) t.style.display = 'none';
}

export function killAll() { for (const e of [...list]) if (e.alive) damage(e, 1e7, { type: 'explosive', point: e.center.clone() }); }
