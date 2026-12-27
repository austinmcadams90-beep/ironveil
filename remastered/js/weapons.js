// Arsenal: definitions, procedural viewmodels, firing (hitscan, pellets, projectiles, beams, cones, chains), melee & grenades.
import { G, THREE, rand, clamp, lerp, damp, raycastWorld, makeHit, raySphere } from './core.js';
import * as A from './audio.js';
import * as FX from './fx.js';
import { ASSETS } from './assets.js';
import { cached, side, rbox, lathe, tube, cyl, sphere, torus, capsule, put, group, glow, hazardTex, holoTex } from './kit.js';

// ---------------- definitions ----------------
export const WEAPONS = [
  { id: 'pistol', name: 'M9 VIPER', cls: 'SIDEARM', key: '1', kind: 'hitscan', dmg: 30, rpm: 420, auto: false, mag: 12, reserve: Infinity, maxReserve: Infinity, reload: 1.05, spread: 0.012, ads: 0.002, recoil: 0.022, head: 2.2, range: 90, snd: 'pistol', tracer: 0xffd080, type: 'bullet', desc: 'Reliable semi-auto. Infinite reserve. Headshots x2.2.' },
  { id: 'smg', name: 'HORNET SMG', cls: 'SMG', key: '2', kind: 'hitscan', dmg: 14, rpm: 960, auto: true, mag: 40, reserve: 200, maxReserve: 400, reload: 1.55, spread: 0.034, ads: 0.014, recoil: 0.011, head: 1.6, range: 55, snd: 'smg', tracer: 0xffe090, type: 'bullet', desc: 'Blistering fire rate, poor range.' },
  { id: 'rifle', name: 'AR-7 WARDEN', cls: 'ASSAULT RIFLE', key: '3', kind: 'hitscan', dmg: 25, rpm: 630, auto: true, mag: 30, reserve: 180, maxReserve: 300, reload: 1.9, spread: 0.018, ads: 0.003, recoil: 0.017, head: 2.0, range: 120, snd: 'rifle', tracer: 0xffd070, type: 'bullet', desc: 'Accurate full-auto all-rounder.' },
  { id: 'shotgun', name: 'BREACHER-12', cls: 'SHOTGUN', key: '4', kind: 'hitscan', pellets: 10, dmg: 14, rpm: 78, auto: false, mag: 8, reserve: 40, maxReserve: 64, reload: 0.42, shellReload: true, spread: 0.085, ads: 0.06, recoil: 0.085, head: 1.4, range: 30, falloff: 12, snd: 'shotgun', tracer: 0xffc070, type: 'bullet', pump: true, knock: 9, desc: '10-pellet pump action. Devastating up close.' },
  { id: 'sniper', name: 'LONGSHOT .50', cls: 'SNIPER RIFLE', key: '5', kind: 'hitscan', dmg: 165, rpm: 46, auto: false, mag: 5, reserve: 25, maxReserve: 45, reload: 2.5, spread: 0.07, ads: 0, recoil: 0.07, head: 3.0, range: 300, pierce: 3, snd: 'sniper', tracer: 0xbfe6ff, type: 'bullet', scope: true, zoom: 4.5, bolt: true, desc: 'Pierces 3 targets. Headshots x3. Hold RMB to scope.' },
  { id: 'plasma', name: 'HELIX PLASMA', cls: 'ENERGY RIFLE', key: '6', kind: 'projectile', proj: 'plasma', speed: 75, dmg: 30, splash: 14, splashR: 1.6, rpm: 540, auto: true, mag: 60, reserve: 240, maxReserve: 360, reload: 2.0, heatPer: 0.055, spread: 0.02, ads: 0.008, recoil: 0.008, head: 1.5, snd: 'plasma', color: 0x6dff9a, type: 'energy', desc: 'Splashing bolts. Overheats under sustained fire.' },
  { id: 'rocket', name: 'HELLFIRE RPG', cls: 'LAUNCHER', key: '7', kind: 'projectile', proj: 'rocket', speed: 34, dmg: 120, splash: 150, splashR: 5.5, rpm: 62, auto: false, mag: 4, reserve: 16, maxReserve: 28, reload: 2.6, spread: 0.004, ads: 0.0, recoil: 0.06, head: 1, snd: 'rocket', color: 0xff6a20, type: 'explosive', desc: 'Hold RMB to laser-guide rockets in flight.' },
  { id: 'launcher', name: 'MORTAR-6', cls: 'GRENADE LAUNCHER', key: '8', kind: 'projectile', proj: 'grenade', speed: 26, dmg: 40, splash: 115, splashR: 4.8, rpm: 140, auto: false, mag: 6, reserve: 24, maxReserve: 36, reload: 2.3, spread: 0.01, ads: 0.004, recoil: 0.045, head: 1, snd: 'launcher', color: 0xffa030, type: 'explosive', desc: 'Bouncing grenades detonate on contact with hostiles.' },
  { id: 'rail', name: 'LANCER RAILGUN', cls: 'RAILGUN', key: '9', kind: 'charge', dmg: 260, rpm: 60, auto: false, mag: 6, reserve: 24, maxReserve: 36, reload: 2.4, chargeTime: 0.85, spread: 0.0, ads: 0, recoil: 0.09, head: 2.0, range: 400, snd: 'rail', color: 0x40b0ff, type: 'rail', desc: 'Hold to charge. Pierces everything, including shields.' },
  { id: 'flame', name: 'INFERNO-X', cls: 'FLAMETHROWER', key: '0', kind: 'cone', dmg: 7, tick: 20, range: 10, cone: 0.32, rpm: 1200, auto: true, mag: 150, reserve: 300, maxReserve: 450, reload: 2.2, spread: 0, ads: 0, recoil: 0, head: 1, snd: 'flame', color: 0xff7020, type: 'fire', burn: 16, desc: 'Ignites hostiles. Burns around energy shields.' },
  { id: 'tesla', name: 'ARC COIL', cls: 'TESLA PROJECTOR', key: '-', kind: 'chain', dmg: 36, chains: 4, chainR: 9, range: 32, rpm: 250, auto: true, mag: 40, reserve: 160, maxReserve: 240, reload: 2.0, spread: 0, ads: 0, recoil: 0.01, head: 1, snd: 'tesla', color: 0xb080ff, type: 'shock', desc: 'Lightning chains between 5 targets. Fries drones.' },
  { id: 'cryo', name: 'FROSTBITE', cls: 'CRYO PROJECTOR', key: '=', kind: 'cone', dmg: 4, tick: 20, range: 14, cone: 0.22, rpm: 1200, auto: true, mag: 200, reserve: 400, maxReserve: 600, reload: 2.0, spread: 0, ads: 0, recoil: 0, head: 1, snd: 'cryo', color: 0x9fe8ff, type: 'cryo', chill: 9, desc: 'Slows, then freezes. Frozen foes take +50% and shatter.' },
  { id: 'minigun', name: 'RAVAGER', cls: 'ROTARY CANNON', key: 'M', kind: 'hitscan', dmg: 17, rpm: 1900, auto: true, spin: 0.75, mag: 300, reserve: 600, maxReserve: 900, reload: 4.0, spread: 0.05, ads: 0.035, recoil: 0.006, head: 1.4, range: 90, snd: 'minigun', tracer: 0xffc060, type: 'bullet', heavy: true, desc: 'Spins up to 1900 RPM. Slows you while firing.' },
];
export const W = Object.fromEntries(WEAPONS.map(w => [w.id, w]));

// ---------------- materials ----------------
// Four art families from the concept sheet:
//   A military realism (pistol, SMG, rifle, sniper)       B white/teal sci-fi (plasma, cryo)
//   C industrial foundry (shotgun, launchers, minigun, flamer)   D neon cyberpunk (railgun, tesla)
let M;
function texSet(name, rep) {
  const T = ASSETS.tex[name]; if (!T) return null;
  const c = (t) => { const x = t.clone(); x.repeat.set(rep, rep); x.needsUpdate = true; return x; };
  return { map: c(T.map), normal: c(T.normal), arm: c(T.arm) };
}
function mats() {
  if (M) return M;
  const std = (o) => new THREE.MeshStandardMaterial(o), phys = (o) => new THREE.MeshPhysicalMaterial(o);
  const plate = texSet('metal_plate_02', 7), rust = texSet('rusty_metal_sheet', 5);
  const detail = (m, s = 0.5) => { if (plate) { m.normalMap = plate.normal; m.normalScale = new THREE.Vector2(s, s); m.roughnessMap = plate.arm; } return m; };
  M = {
    // A: military
    poly: detail(std({ color: 0x17191d, metalness: 0.1, roughness: 0.66 }), 0.3),
    tan: detail(std({ color: 0x8c7856, metalness: 0.12, roughness: 0.72 }), 0.3),
    gun: detail(std({ color: 0x25282d, metalness: 0.85, roughness: 0.42 }), 0.45),
    steel: detail(std({ color: 0x80868f, metalness: 1, roughness: 0.3 }), 0.3),
    rubber: std({ color: 0x0c0d0f, metalness: 0, roughness: 0.92 }),
    lens: phys({ color: 0x1a0606, metalness: 0.3, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02 }),
    // C: industrial
    rust: rust ? std({ map: rust.map, normalMap: rust.normal, roughnessMap: rust.arm, metalnessMap: rust.arm, metalness: 1, roughness: 1, normalScale: new THREE.Vector2(1.2, 1.2) })
      : std({ color: 0x6a4630, metalness: 0.7, roughness: 0.75 }),
    iron: detail(std({ color: 0x2e2b28, metalness: 0.9, roughness: 0.58 }), 0.8),
    copper: detail(std({ color: 0xc0703c, metalness: 1, roughness: 0.3 }), 0.25),
    brass: std({ color: 0xc8a050, metalness: 1, roughness: 0.28 }),
    heated: detail(std({ color: 0x4a3428, metalness: 1, roughness: 0.4, emissive: 0xff4a10, emissiveIntensity: 0.35 }), 0.6),
    hazard: std({ map: hazardTex(), metalness: 0.35, roughness: 0.62, normalMap: rust ? rust.normal : null }),
    shell: std({ color: 0x8a1a12, metalness: 0.2, roughness: 0.45 }),
    // B: sci-fi
    ceramic: phys({ color: 0xbfc4ca, metalness: 0.02, roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.22 }),
    graphite: detail(std({ color: 0x2b2e34, metalness: 0.55, roughness: 0.48 }), 0.25),
    // D: cyberpunk
    lacquer: phys({ color: 0x08080b, metalness: 0.35, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.04 }),
    chrome: std({ color: 0xdfe4ec, metalness: 1, roughness: 0.07 }),
    holo: new THREE.MeshBasicMaterial({ map: holoTex(), color: new THREE.Color(1.8, 1.8, 1.8) }),
    crystal: phys({ color: 0x9a40ff, emissive: 0x7020e0, emissiveIntensity: 1.6, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.82 }),
    // gloves
    glove: std({ color: 0x1c1e21, roughness: 0.82, metalness: 0.05 }),
    sleeve: std({ color: 0x343a2c, roughness: 0.9, metalness: 0 }),
    knuckle: std({ color: 0x121316, roughness: 0.45, metalness: 0.5 }),
  };
  return M;
}

// ---------------- shared parts ----------------
const _o3 = new THREE.Object3D();
function picatinny(g, m, z0, z1, y, w = 0.022) {
  const len = z0 - z1;
  put(g, rbox(w, 0.007, len, 0.0015), m, 0, y, (z0 + z1) / 2, null, false);
  const n = Math.max(1, Math.floor(len / 0.011));
  const im = new THREE.InstancedMesh(cached('tooth' + w, () => new THREE.BoxGeometry(w + 0.003, 0.005, 0.0055)), m, n);
  for (let i = 0; i < n; i++) { _o3.position.set(0, y + 0.005, z0 - 0.006 - i * 0.011); _o3.updateMatrix(); im.setMatrixAt(i, _o3.matrix); }
  g.add(im); return im;
}
function rivets(g, m, pts, x, r = 0.0045) { for (const [y, z] of pts) for (const s of [-1, 1]) put(g, cyl(r, r, 0.006, 8, 'x'), m, s * x, y, z, null, false); }
function guard(g, m, z0, z1, yTop, yBot, r = 0.004) {
  put(g, tube([[0, yTop, z0], [0, yBot + 0.004, z0 - 0.006], [0, yBot, (z0 + z1) / 2], [0, yBot + 0.006, z1 + 0.004], [0, yTop, z1]], r, 20, 6), m);
}
function trigger(g, m, z, y) { put(g, side([[z, y], [z - 0.006, y - 0.012, 0.004], [z - 0.002, y - 0.026, 0.003], [z + 0.006, y - 0.024], [z + 0.004, y - 0.01]], 0.008, { r: 0.002, bevel: 0.001 }), m); }
function grip(g, m, z, y, ang = 0.28, len = 0.115, w = 0.036) {
  const gg = group(g, 0, y, z); gg.rotation.x = ang;
  put(gg, side([[0.026, 0.0, 0.006], [-0.024, 0.0, 0.006], [-0.026, -len * 0.3, 0.012], [-0.022, -len, 0.01], [0.03, -len, 0.01], [0.03, -len * 0.5, 0.02]], w, { r: 0.006, bevel: 0.004 }), m);
  for (let i = 0; i < 3; i++) put(gg, rbox(w - 0.004, 0.005, 0.014, 0.002), m, 0, -0.03 - i * 0.025, -0.02, [0, 0, 0], false); // finger grooves
  return gg;
}
function dot(g, m, mL, z, y, r = 0.02, len = 0.055, col = 0xff2030) {
  put(g, lathe([[0, 0], [r * 0.9, 0], [r, 0.006], [r, len - 0.006], [r * 0.9, len], [0, len]], 20), m, 0, y, z + len / 2);
  put(g, rbox(r * 1.4, 0.016, len * 0.7, 0.003), m, 0, y - r - 0.004, z, null, false);
  put(g, cyl(r * 0.8, r * 0.8, 0.003, 20, 'z'), mL, 0, y, z - len / 2 - 0.001, null, false);
  put(g, cyl(r * 0.25, r * 0.25, 0.002, 10, 'z'), glow(col, 4), 0, y, z + len / 2 - 0.004, null, false);
  put(g, cyl(0.0035, 0.0035, 0.012, 8, 'x'), m, r + 0.004, y, z, null, false);
  put(g, cyl(0.0035, 0.0035, 0.012, 8, 'y'), m, 0, y + r + 0.004, z, null, false);
}
function canister(g, m, mGlow, x, y, z, r, len, axis = 'z') {
  const c = group(g, x, y, z); if (axis === 'y') c.rotation.x = Math.PI / 2;
  put(c, cyl(r * 0.78, r * 0.78, len * 0.86, 16, 'z'), mGlow, 0, 0, 0, null, false);
  for (const s of [-1, 1]) put(c, lathe([[0, 0], [r, 0], [r * 1.05, 0.006], [r * 1.05, len * 0.12], [r * 0.8, len * 0.14], [0, len * 0.14]], 18), m, 0, 0, s * len * 0.5, [0, s > 0 ? 0 : Math.PI, 0]);
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4; put(c, cyl(0.0035, 0.0035, len * 0.8, 6, 'z'), m, Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95, 0, null, false); }
  return c;
}
function neon(g, hex, k, x, y, z, w, h, d) { return put(g, rbox(w, h, d, Math.min(w, h) * 0.45, 1), glow(hex, k * 0.55), x, y, z, null, false); }

// ---------------- Tripo models ----------------
// How each generated model sits in the hand. Positions come from the reference image: the model's
// bounding-box centre goes to `center`, the grip lands where the procedural guns put theirs (z ~0.09).
const FIT = {
  shotgun: {
    center: [0, 0.008, -0.08], length: 0.8, muzzle: [0, 0.07, -0.48], hip: [0.19, -0.2, -0.37], ads: [0, -0.18, -0.3],
    glow: { pos: [0, -0.017, -0.085], r: 0.031, len: 0.144, color: 0xff7a20 },
  },
  rifle: { center: [0, 0.0, -0.1], length: 0.8, muzzle: [0, 0.03, -0.5], hip: [0.19, -0.2, -0.37], ads: [0, -0.16, -0.3] },
  plasma: { center: [0, 0.0, -0.06], length: 0.72, muzzle: [0, 0.03, -0.42], hip: [0.19, -0.2, -0.37], ads: [0, -0.16, -0.3], selfLit: 0.35 },
  pistol: { center: [0, 0.03, -0.02], length: 0.34, hip: [0.17, -0.17, -0.34], muzzleUp: 0.5 },
  smg: { center: [0, 0.01, -0.06], length: 0.6, muzzleUp: 0.45 },
  sniper: { center: [0, 0.0, -0.16], length: 1.0, muzzleUp: 0.2, turn: -Math.PI / 2 },
  rocket: { center: [0, -0.02, -0.2], length: 0.72, hip: [0.25, -0.26, -0.5], muzzleUp: 0.0 },
  launcher: { center: [0, -0.01, -0.08], length: 0.58, hip: [0.21, -0.22, -0.42], muzzleUp: 0.1, selfLit: 0.2 },
  flame: { center: [0, 0.0, -0.16], length: 0.6, hip: [0.23, -0.26, -0.48], muzzleUp: 0.45 },
  tesla: { center: [0, 0.0, -0.08], length: 0.7, muzzleUp: 0.15, selfLit: 0.12 },
  cryo: { center: [0, -0.02, -0.1], length: 0.62, hip: [0.21, -0.23, -0.42], muzzleUp: 0.0 },
  minigun: { center: [0, -0.02, -0.14], length: 0.8, hip: [0.22, -0.24, -0.42], muzzleUp: 0.0, turn: -Math.PI / 2 },
  rail: { center: [0, 0.0, -0.12], length: 0.85, muzzle: [0, 0.02, -0.54], hip: [0.19, -0.2, -0.37], ads: [0, -0.15, -0.3], flip: true, selfLit: 0.6 },
};
// Moving parts for generated models. Each model is one solid mesh, so a part is cut out of it by region:
// u runs muzzle (0) -> rear (1), v runs bottom (0) -> top (1), measured on the fitted model's bounding box.
// Triangles whose centre falls in the region move into their own group, which the normal animation code drives.
const PARTS = {
  pistol: { cut: { slide: [[0.0, 0.95], [0.72, 1.0]] } },
  smg: { cut: { mag: [[0.42, 0.54], [0.0, 0.5]] } },
  rifle: { cut: { mag: [[0.46, 0.61], [0.0, 0.48]] } },
  shotgun: { cut: { pump: [[0.27, 0.59], [0.18, 0.53]] }, rod: true },
  sniper: { bolt: true },
  launcher: { cut: { drum: [[0.17, 0.63], [0.3, 1.0]] } },
  minigun: { cut: { barrels: [[0.0, 0.37], [0.46, 0.95]] } },
  tesla: { coils: { u: [0.09, 0.39], v: [0.55, 0.86], n: 5 } },
  cryo: { tank: { u: [0.29, 0.69], v: [0.79, 1.0] } },
  rail: { core: { u: 0.6, v: 0.45, r: 0.022 }, rings: { u: [0.05, 0.3], v: 0.45, r: 0.03, n: 4 } },
  flame: { pilot: true },
};
// Working the action. Both are driven by the time since the shot, 0..1.
const PUMP_T = 0.55, BOLT_T = 0.9;
const BOLT = { at: [0, 0.045, 0.058], rest: -0.55, lift: 1.05, pull: 0.065 };
export function pumpPose(b, left) { // left = seconds of the stroke still to go; returns how far back the pump is
  const d = left > 0 ? Math.sin(clamp(1 - left / PUMP_T, 0, 1) * Math.PI) * 0.06 : 0;
  if (b.p.pump) b.p.pump.position.z = (b.p.pump.userData.z0 ?? -0.36) + d;
  return d;
}
export function boltPose(b, left) { // reach for the knob, lift, pull, push, lower, back to the grip
  const B = b.p.boltH; if (!B) return;
  const u = left > 0 ? clamp(1 - left / BOLT_T, 0, 1) : 0, s = (a, c) => smooth01((u - a) / (c - a));
  const reach = s(0.02, 0.22) - s(0.76, 0.98), lift = s(0.22, 0.32) - s(0.66, 0.76), pull = s(0.32, 0.48) - s(0.5, 0.66);
  B.rotation.z = BOLT.rest + lift * BOLT.lift; B.position.z = BOLT.at[2] + pull * BOLT.pull;
  const R = b.p.handR; if (!R || !R.userData.p0) return;
  const p0 = R.userData.p0, kx = BOLT.at[0] + Math.cos(B.rotation.z) * 0.056 + 0.022, ky = BOLT.at[1] + Math.sin(B.rotation.z) * 0.056 - 0.03, kz = B.position.z + 0.012;
  const out = Math.sin(clamp(reach, 0, 1) * Math.PI) * 0.05; // swing wide of the stock on the way
  R.position.set(lerp(p0.x, kx, reach) + out, lerp(p0.y, ky, reach), lerp(p0.z, kz, reach)); R.rotation.set(0, reach * 0.35, -reach * 0.35);
}
// Shell by shell reload. t runs 0..1 for each shell: the hand drops to the belt for a round, brings it to the loading port and pushes it in.
// hold (0..1) blends in from the normal grip and stays up between shells, so the gun is not bounced for every round.
const PORT = [-0.06, -0.012, 0.125], BELT = [-0.13, -0.3, 0.16];
export function shellPose(b, hold, t) {
  const L = b.p.handL; if (!L || !L.userData.p0) return;
  const p0 = L.userData.p0, away = smooth01(t / 0.42) - smooth01((t - 0.42) / 0.42), push = smooth01((t - 0.84) / 0.16) * (1 - smooth01(t / 0.1)) + (1 - smooth01(t / 0.12));
  const at = (i) => lerp(PORT[i], BELT[i], away);
  L.position.set(lerp(p0.x, at(0), hold) + push * hold * 0.012, lerp(p0.y, at(1), hold), lerp(p0.z, at(2), hold) - push * hold * 0.022);
  L.rotation.set(hold * 0.35, hold * -0.25, hold * -0.75);
  if (!L.userData.shell) { // the round in the fingers
    const S = L.userData.shell = new THREE.Group(), hull = new THREE.Mesh(new THREE.CylinderGeometry(0.0105, 0.0105, 0.05, 18), new THREE.MeshStandardMaterial({ color: 0xb01c14, roughness: 0.45 }));
    const brass = new THREE.Mesh(new THREE.CylinderGeometry(0.0112, 0.0118, 0.016, 18), new THREE.MeshStandardMaterial({ color: 0xd8a848, metalness: 0.95, roughness: 0.28 })); brass.position.y = -0.03;
    S.add(hull, brass); S.position.set(-0.043, 0.044, -0.04); S.rotation.set(-Math.PI / 2, 0, 0); L.add(S);
  }
  L.userData.shell.visible = hold > 0.3 && t > 0.4 && t < 0.97;
}
const _pa = new THREE.Vector3(), _pb = new THREE.Vector3(), _pc = new THREE.Vector3();
function cutPart(g, root, lo, hi) {
  const part = new THREE.Group(), taken = [];
  const meshes = []; root.traverse((o) => { if (o.isMesh && o.geometry.index) meshes.push(o); });
  for (const m of meshes) {
    const geo = m.geometry, idx = geo.index.array, pos = geo.attributes.position, M = m.matrixWorld;
    const keep = [], take = [];
    for (let t = 0; t < idx.length; t += 3) {
      _pa.fromBufferAttribute(pos, idx[t]).applyMatrix4(M);
      _pb.fromBufferAttribute(pos, idx[t + 1]).applyMatrix4(M);
      _pc.fromBufferAttribute(pos, idx[t + 2]).applyMatrix4(M);
      const cy = (_pa.y + _pb.y + _pc.y) / 3, cz = (_pa.z + _pb.z + _pc.z) / 3;
      (cy >= lo.y && cy <= hi.y && cz >= lo.z && cz <= hi.z ? take : keep).push(idx[t], idx[t + 1], idx[t + 2]);
    }
    if (!take.length) continue;
    const sub = (list) => { const n = new THREE.BufferGeometry(); for (const k in geo.attributes) n.setAttribute(k, geo.attributes[k]); n.setIndex(list); n.boundingSphere = geo.boundingSphere; n.boundingBox = geo.boundingBox; n.userData.shared = true; return n; };
    m.geometry = sub(keep);
    const pm = new THREE.Mesh(sub(take), m.material); pm.matrixAutoUpdate = false; pm.userData.M = M.clone();
    taken.push(pm);
  }
  part.position.set(0, (lo.y + hi.y) / 2, (lo.z + hi.z) / 2); g.add(part); part.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(part.matrixWorld).invert();
  for (const pm of taken) { pm.matrix.multiplyMatrices(inv, pm.userData.M); part.add(pm); }
  return part;
}
function addParts(id, g, pivot, p) {
  const P = PARTS[id]; if (!P) return;
  g.updateMatrixWorld(true);
  const fb = new THREE.Box3().setFromObject(pivot), H = fb.max.y - fb.min.y, L = fb.max.z - fb.min.z, cx = (fb.min.x + fb.max.x) / 2;
  const Y = (v) => fb.min.y + v * H, Z = (u) => fb.min.z + u * L;
  for (const [name, [[u0, u1], [v0, v1]]] of Object.entries(P.cut || {}))
    p[name] = cutPart(g, pivot, new THREE.Vector3(0, Y(v0), Z(u0)), new THREE.Vector3(0, Y(v1), Z(u1)));
  if (p.slide) p.slide.userData.z0 = p.slide.position.z;
  if (p.pump) p.pump.userData.z0 = p.pump.position.z;
  if (P.rod) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.2, 12), new THREE.MeshStandardMaterial({ color: 0x3a3d42, metalness: 0.9, roughness: 0.35 })); r.rotation.x = Math.PI / 2; r.position.set(cx, -0.004, -0.2); g.add(r); } // the rod the pump slides on
  if (P.bolt) { // bolt with a handle, turned and pulled by the right hand
    const m = new THREE.MeshStandardMaterial({ color: 0x8b9097, metalness: 0.95, roughness: 0.28 }), dk = new THREE.MeshStandardMaterial({ color: 0x17191c, metalness: 0.5, roughness: 0.5 }), B = p.boltH = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.1, 16), m); shaft.rotation.x = Math.PI / 2; shaft.position.z = -0.03;
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0055, 0.05, 12), m); arm.rotation.z = Math.PI / 2; arm.position.x = 0.028;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.0115, 18, 14), dk); knob.position.x = 0.056;
    B.add(shaft, arm, knob); B.position.set(...BOLT.at); B.rotation.z = BOLT.rest; g.add(B);
  }
  if (P.coils) { // glowing windings between the copper coils; they flare as the projector heats up
    const c = P.coils, r = (c.v[1] - c.v[0]) * H / 2;
    p.coils = [];
    for (let i = 0; i < c.n; i++) p.coils.push(put(g, torus(r * 1.04, 0.0035, 'z', 6, 28), glow(0x40ffd8, 2.6), cx, Y((c.v[0] + c.v[1]) / 2), Z(c.u[0] + (c.u[1] - c.u[0]) * (i + 0.5) / c.n), null, false));
  }
  if (P.tank) { // coolant canister: soft additive glow over the glass
    const t = P.tank, r = (t.v[1] - t.v[0]) * H / 2 * 0.8, len = (t.u[1] - t.u[0]) * L;
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 1.8, 2.2), transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false });
    p.tanks = [put(g, cyl(r, r, len * 0.9, 20, 'z'), m, cx, Y((t.v[0] + t.v[1]) / 2), Z((t.u[0] + t.u[1]) / 2), null, false)];
  }
  if (P.core) { // railgun: charge core and accelerator rings that brighten and spin while charging
    p.core = put(g, sphere(P.core.r, 16, 12), glow(0x40b0ff, 1), cx, Y(P.core.v), Z(P.core.u), null, false);
    const R = P.rings; p.rings = [];
    for (let i = 0; i < R.n; i++) p.rings.push(put(g, torus(R.r, 0.004, 'z', 6, 6), glow(0x40b0ff, 1), cx, Y(R.v), Z(R.u[0] + (R.u[1] - R.u[0]) * i / (R.n - 1)), null, false));
  }
  return fb;
}

function modelGun(id) {
  const F = FIT[id], src = ASSETS.guns[id].scene;
  const g = new THREE.Group(), p = {};
  const raw = src.clone(true), mdl = new THREE.Group(); mdl.add(raw);
  // some generated models lie along X instead of Z: turn them so the barrel runs front-to-back
  const b0 = new THREE.Box3().setFromObject(raw).getSize(new THREE.Vector3());
  if (b0.x > b0.z) raw.rotation.y = F.turn ?? Math.PI / 2;
  mdl.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(mdl), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const k = F.length / Math.max(size.x, size.y, size.z);
  const pivot = new THREE.Group(); pivot.rotation.y = F.flip ? 0 : Math.PI; pivot.scale.setScalar(k); // model's muzzle faces +Z; the game's faces -Z
  // neon guns: let the painted colours light themselves, so strips and energy cells read as glowing
  if (F.selfLit) mdl.traverse((o) => { if (o.isMesh && o.material.map) { o.material.emissiveMap = o.material.map; o.material.emissive.setScalar(F.selfLit); } });
  mdl.position.sub(c); pivot.add(mdl); pivot.position.set(...F.center); g.add(pivot);
  if (F.glow) { // the canister is opaque in the model, so lay a soft additive glow over it
    const gm = new THREE.MeshBasicMaterial({ color: new THREE.Color(F.glow.color).multiplyScalar(1.6), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
    p.glow = put(g, cyl(F.glow.r, F.glow.r, F.glow.len, 20, 'z'), gm, ...F.glow.pos, null, false);
  }
  // defaults worked out from the model's size: sights line up with the camera when aiming, flash at the front tip
  const halfH = size.y * k / 2, halfL = size.z * k / 2;
  const muzzle = F.muzzle || [0, F.center[1] + halfH * (F.muzzleUp ?? 0.25), F.center[2] - halfL];
  const ads = F.ads || [0, -(F.center[1] + halfH) + (F.adsDrop ?? 0), -0.3];
  const hip = F.hip || [0.19, -0.2, -0.37];
  addParts(id, g, pivot, p);
  if (p.glow && p.pump) { p.glow.position.sub(p.pump.position); p.pump.add(p.glow); }
  if (PARTS[id] && PARTS[id].pilot) p.pilot = put(g, sphere(0.012, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 1.4, 4), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }), muzzle[0], muzzle[1], muzzle[2] + 0.01, null, false);
  return { g, p, muzzle: new THREE.Vector3(...muzzle), hip: [...hip], ads: [...ads], model: true };
}
// A fresh copy of a weapon's model, for the armory viewer on the pause screen.
export function buildViewModel(id) {
  const b = ASSETS.guns[id] && FIT[id] ? modelGun(id) : BUILD[id](mats());
  return b;
}

// ---------------- viewmodels ----------------
const BUILD = {
  // ===== A: military =====
  pistol(m) {
    const g = new THREE.Group(), p = {};
    const sl = group(g, 0, 0, -0.06); p.slide = sl;
    put(sl, side([[0.105, 0.014], [0.105, 0.05, 0.006], [0.094, 0.058, 0.004], [-0.098, 0.058, 0.005], [-0.106, 0.048, 0.004], [-0.106, 0.014]], 0.036, { r: 0.003, bevel: 0.0035 }), m.gun);
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) put(sl, rbox(0.002, 0.03, 0.003, 0.0008, 1), m.poly, s * 0.0185, 0.038, 0.098 - i * 0.006, null, false);
    put(sl, rbox(0.004, 0.014, 0.05, 0.002), m.poly, 0.018, 0.045, -0.005, null, false); // ejection port
    put(sl, cyl(0.011, 0.011, 0.012, 16, 'z'), m.steel, 0, 0.035, -0.105, null, false);
    put(sl, cyl(0.005, 0.005, 0.014, 12, 'z'), m.rubber, 0, 0.035, -0.11, null, false);
    put(sl, rbox(0.012, 0.008, 0.012, 0.002), m.poly, 0, 0.062, 0.09, null, false); put(sl, rbox(0.006, 0.009, 0.008, 0.002), m.poly, 0, 0.062, -0.09, null, false);
    for (const x of [-0.0035, 0.0035]) put(sl, sphere(0.0018, 6, 4), glow(0x40ff80, 5), x, 0.066, 0.096, null, false);
    put(sl, sphere(0.002, 6, 4), glow(0x40ff80, 5), 0, 0.067, -0.094, null, false);
    put(g, side([[0.055, 0.014], [-0.165, 0.014], [-0.167, -0.006, 0.006], [-0.06, -0.012], [0.055, -0.012]], 0.034, { r: 0.004 }), m.poly);
    picatinny(g, m.poly, -0.08, -0.16, -0.015, 0.02);
    const gr = grip(g, m.poly, 0.035, -0.004, 0.24, 0.125, 0.034);
    for (const s of [-1, 1]) put(gr, side([[0.02, -0.02], [-0.016, -0.02], [-0.016, -0.1, 0.006], [0.022, -0.1, 0.006]], 0.004, { r: 0.004, bevel: 0.001 }), m.tan, s * 0.0175, 0, 0, null, false);
    put(gr, rbox(0.038, 0.012, 0.058, 0.003), m.gun, 0, -0.128, 0.003, null, false);
    guard(g, m.poly, -0.01, -0.062, -0.01, -0.044); trigger(g, m.steel, -0.03, -0.014);
    put(g, rbox(0.035, 0.003, 0.1, 0.001), glow(0xffaa30, 1.8), 0, 0.0, -0.09, null, false);
    return { g, p, muzzle: new THREE.Vector3(0, 0.035, -0.2), hip: [0.17, -0.17, -0.38], ads: [0, -0.1, -0.3] };
  },
  smg(m) {
    const g = new THREE.Group(), p = {};
    put(g, side([[0.07, 0.058, 0.01], [-0.215, 0.058, 0.008], [-0.225, 0.004, 0.008], [-0.15, -0.014], [-0.06, -0.016], [-0.035, -0.036, 0.004], [0.02, -0.036], [0.07, -0.006, 0.01]], 0.05, { r: 0.006 }), m.gun);
    put(g, side([[0.04, 0.07], [-0.19, 0.07], [-0.2, 0.052], [0.04, 0.052]], 0.052, { r: 0.004 }), m.tan);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) put(g, rbox(0.003, 0.016, 0.024, 0.002), m.poly, s * 0.026, 0.022, -0.06 - i * 0.034, null, false);
    picatinny(g, m.poly, 0.03, -0.17, 0.074, 0.02);
    put(g, lathe([[0, 0], [0.021, 0], [0.024, 0.006], [0.024, 0.13], [0.02, 0.14], [0.01, 0.146], [0, 0.146]], 20), m.gun, 0, 0.028, -0.222);
    for (let i = 0; i < 4; i++) put(g, torus(0.0242, 0.0016, 'z', 6, 24), m.poly, 0, 0.028, -0.25 - i * 0.025, null, false);
    put(g, cyl(0.008, 0.008, 0.004, 12, 'z'), m.rubber, 0, 0.028, -0.37, null, false);
    const mag = group(g, 0, -0.01, -0.13); mag.rotation.x = -0.1; p.mag = mag;
    put(mag, side([[0.02, 0], [-0.02, 0], [-0.024, -0.15, 0.005], [0.018, -0.15, 0.005]], 0.03, { r: 0.004 }), m.poly);
    put(mag, rbox(0.034, 0.012, 0.048, 0.003), m.gun, 0, -0.152, -0.003, null, false);
    grip(g, m.poly, 0.04, -0.01, 0.3, 0.11, 0.036);
    guard(g, m.poly, 0.0, -0.05, -0.016, -0.05); trigger(g, m.steel, -0.02, -0.018);
    put(g, cyl(0.007, 0.007, 0.2, 10, 'z'), m.steel, 0.018, 0.04, 0.16, null, false); put(g, cyl(0.007, 0.007, 0.2, 10, 'z'), m.steel, -0.018, 0.04, 0.16, null, false);
    put(g, cyl(0.007, 0.007, 0.17, 10, 'z'), m.steel, 0, -0.005, 0.15, null, false);
    put(g, rbox(0.05, 0.085, 0.022, 0.008), m.rubber, 0, 0.018, 0.265, null, false);
    dot(g, m.gun, m.lens, -0.04, 0.1, 0.016, 0.045);
    put(g, sphere(0.003, 6, 4), glow(0xffd020, 5), 0.026, 0.045, 0.03, null, false);
    return { g, p, muzzle: new THREE.Vector3(0, 0.028, -0.37), hip: [0.17, -0.17, -0.36], ads: [0, -0.127, -0.28] };
  },
  rifle(m) {
    const g = new THREE.Group(), p = {};
    put(g, side([[0.075, 0.0], [0.075, 0.052, 0.006], [0.06, 0.062, 0.004], [-0.22, 0.062, 0.004], [-0.225, 0.0]], 0.052, { r: 0.004 }), m.gun); // upper
    put(g, side([[0.065, 0.002], [0.062, -0.03, 0.006], [0.02, -0.036], [-0.015, -0.052, 0.006], [-0.1, -0.052, 0.006], [-0.125, -0.034], [-0.2, -0.026, 0.006], [-0.2, 0.002]], 0.048, { r: 0.004 }), m.gun); // lower
    put(g, rbox(0.004, 0.018, 0.06, 0.002), m.poly, 0.026, 0.03, -0.03, null, false); // ejection port
    put(g, cyl(0.007, 0.007, 0.02, 10, 'x'), m.steel, 0.032, 0.036, 0.03, null, false); // forward assist
    put(g, rbox(0.03, 0.01, 0.018, 0.003), m.gun, 0, 0.066, 0.07, null, false); // charging handle
    // M-LOK handguard
    put(g, side([[-0.215, 0.058], [-0.515, 0.058], [-0.53, 0.046], [-0.53, -0.018], [-0.515, -0.03], [-0.215, -0.03]], 0.06, { r: 0.008, bevel: 0.004 }), m.tan);
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) put(g, rbox(0.003, 0.012, 0.032, 0.0045, 1), m.poly, s * 0.0305, 0.016, -0.26 - i * 0.052, null, false);
    for (let i = 0; i < 4; i++) put(g, rbox(0.012, 0.003, 0.03, 0.004, 1), m.poly, 0, -0.0315, -0.27 - i * 0.06, null, false);
    picatinny(g, m.poly, 0.07, -0.52, 0.066, 0.022);
    put(g, lathe([[0.011, 0], [0.011, 0.14]], 14), m.steel, 0, 0.022, -0.52);
    put(g, lathe([[0, 0], [0.016, 0], [0.018, 0.004], [0.018, 0.056], [0.014, 0.062], [0.006, 0.064], [0, 0.064]], 18), m.gun, 0, 0.022, -0.655);
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) put(g, rbox(0.004, 0.006, 0.01, 0.002), m.rubber, s * 0.016, 0.022, -0.67 - i * 0.015, null, false);
    put(g, rbox(0.014, 0.05, 0.02, 0.005), m.gun, 0, 0.054, -0.5, null, false); // front sight post
    const mag = group(g, 0, -0.03, -0.085); mag.rotation.x = -0.18; p.mag = mag;
    put(mag, side([[0.03, 0], [-0.03, 0], [-0.04, -0.06], [-0.055, -0.13, 0.008], [-0.012, -0.142, 0.008], [0.006, -0.07], [0.03, -0.02]], 0.03, { r: 0.004 }), m.poly);
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) put(mag, rbox(0.002, 0.008, 0.03, 0.002), m.gun, s * 0.0155, -0.03 - i * 0.03, -0.005 - i * 0.008, null, false);
    grip(g, m.poly, 0.04, -0.03, 0.32, 0.11, 0.038);
    guard(g, m.gun, 0.02, -0.04, -0.034, -0.064); trigger(g, m.steel, -0.005, -0.035);
    put(g, lathe([[0.017, 0], [0.017, 0.15]], 16), m.gun, 0, 0.022, 0.21); // buffer tube (runs back)
    put(g, side([[0.12, 0.042], [0.29, 0.04, 0.008], [0.305, 0.028], [0.305, -0.07, 0.006], [0.275, -0.085, 0.01], [0.2, -0.03], [0.12, -0.006, 0.006]], 0.046, { r: 0.008, bevel: 0.004 }), m.tan);
    put(g, rbox(0.05, 0.11, 0.016, 0.006), m.rubber, 0, -0.015, 0.31, null, false);
    dot(g, m.gun, m.lens, -0.04, 0.108, 0.022, 0.06);
    put(g, rbox(0.004, 0.004, 0.2, 0.0015, 1), glow(0x30e0ff, 2.2), 0.031, 0.0, -0.37, null, false);
    return { g, p, muzzle: new THREE.Vector3(0, 0.022, -0.72), hip: [0.18, -0.18, -0.38], ads: [0, -0.108, -0.27] };
  },
  sniper(m) {
    const g = new THREE.Group(), p = {};
    put(g, lathe([[0, 0], [0.022, 0], [0.024, 0.008], [0.024, 0.3], [0.02, 0.32], [0, 0.32]], 20), m.gun, 0, 0.03, 0.12);
    put(g, side([[0.13, 0.012], [-0.44, 0.012, 0.006], [-0.45, -0.024, 0.006], [-0.1, -0.034], [-0.07, -0.06, 0.006], [0.0, -0.06, 0.006], [0.02, -0.04], [0.13, -0.03]], 0.052, { r: 0.006, bevel: 0.004 }), m.tan);
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) put(g, rbox(0.003, 0.012, 0.03, 0.0045, 1), m.poly, s * 0.0265, -0.006, -0.16 - i * 0.045, null, false);
    put(g, lathe([[0.017, 0], [0.017, 0.05], [0.014, 0.07], [0.013, 0.72]], 16), m.gun, 0, 0.03, -0.2);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; put(g, rbox(0.003, 0.003, 0.5, 0.001, 1), m.rubber, Math.cos(a) * 0.0145, 0.03 + Math.sin(a) * 0.0145, -0.55, null, false); }
    put(g, lathe([[0, 0], [0.022, 0], [0.025, 0.005], [0.025, 0.075], [0.02, 0.08], [0, 0.08]], 18), m.gun, 0, 0.03, -0.91);
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) put(g, rbox(0.004, 0.012, 0.012, 0.002), m.rubber, s * 0.023, 0.03, -0.93 - i * 0.02, null, false);
    // scope
    put(g, lathe([[0, 0], [0.036, 0], [0.039, 0.01], [0.037, 0.06], [0.022, 0.09], [0.022, 0.22], [0.03, 0.26], [0.04, 0.3], [0.042, 0.36], [0, 0.36]], 24), m.poly, 0, 0.115, 0.12);
    put(g, cyl(0.034, 0.034, 0.003, 24, 'z'), glow(0x2080ff, 1.6), 0, 0.115, -0.241, null, false);
    put(g, cyl(0.035, 0.035, 0.002, 24, 'z'), m.lens, 0, 0.115, -0.243, null, false);
    put(g, cyl(0.014, 0.014, 0.026, 16, 'y'), m.poly, 0, 0.15, -0.035, null, false); put(g, cyl(0.014, 0.014, 0.026, 16, 'x'), m.poly, 0.036, 0.115, -0.035, null, false);
    for (const z of [0.02, -0.1]) put(g, rbox(0.03, 0.06, 0.02, 0.005), m.gun, 0, 0.078, z, null, false);
    const bolt = group(g, 0.04, 0.04, 0.04); p.bolt = bolt;
    put(bolt, cyl(0.005, 0.005, 0.045, 8, 'x'), m.steel, -0.018, 0, 0, null, false); put(bolt, sphere(0.011, 12, 8), m.rubber, 0.006, -0.004, 0, null, false);
    const mag = group(g, 0, -0.03, -0.05); p.mag = mag;
    put(mag, rbox(0.042, 0.07, 0.075, 0.004), m.poly, 0, -0.03, 0, null, false);
    grip(g, m.poly, 0.1, -0.02, 0.35, 0.11, 0.038);
    guard(g, m.gun, 0.07, 0.015, -0.03, -0.062); trigger(g, m.steel, 0.05, -0.03);
    put(g, side([[0.13, 0.04], [0.41, 0.036, 0.01], [0.43, 0.02], [0.43, -0.09, 0.008], [0.395, -0.1, 0.01], [0.31, -0.05], [0.2, -0.04], [0.13, -0.02]], 0.046, { r: 0.01, bevel: 0.004 }), m.tan);
    put(g, rbox(0.04, 0.03, 0.14, 0.008), m.poly, 0, 0.056, 0.28, null, false);
    put(g, rbox(0.05, 0.13, 0.016, 0.006), m.rubber, 0, -0.03, 0.437, null, false);
    for (const s of [-1, 1]) put(g, cyl(0.005, 0.005, 0.2, 8, 'z'), m.gun, s * 0.012, -0.034, -0.32, null, false); // folded bipod
    put(g, rbox(0.004, 0.004, 0.26, 0.0015, 1), glow(0x30a0ff, 2.2), 0.0265, -0.02, -0.12, null, false);
    return { g, p, muzzle: new THREE.Vector3(0, 0.03, -0.99), hip: [0.18, -0.19, -0.38], ads: [0, -0.115, -0.2] };
  },

  // ===== C: industrial foundry =====
  shotgun(m) {
    const g = new THREE.Group(), p = {};
    put(g, side([[0.12, 0.074, 0.01], [-0.14, 0.074, 0.008], [-0.15, -0.022, 0.006], [-0.03, -0.03], [0.0, -0.046], [0.08, -0.046], [0.12, -0.012, 0.01]], 0.064, { r: 0.006, bevel: 0.005 }), m.rust);
    rivets(g, m.iron, [[0.06, 0.1], [0.06, 0.03], [0.06, -0.04], [0.06, -0.11], [-0.012, 0.09], [-0.012, -0.12]], 0.033);
    put(g, tube([[0.033, 0.07, 0.11], [0.033, 0.07, -0.135], [0.033, -0.018, -0.14]], 0.0028, 20, 5), m.iron); // weld bead
    put(g, lathe([[0.023, 0], [0.023, 0.48], [0.026, 0.49], [0.026, 0.55], [0, 0.55]], 16), m.iron, 0, 0.046, -0.14);
    for (let i = 0; i < 6; i++) put(g, torus(0.026, 0.004, 'z', 6, 20), m.copper, 0, 0.046, -0.2 - i * 0.04, null, false);
    put(g, lathe([[0.027, 0], [0.03, 0.01], [0.03, 0.05], [0.024, 0.06]], 16), m.heated, 0, 0.046, -0.63);
    put(g, lathe([[0.018, 0], [0.018, 0.44], [0.014, 0.46]], 14), m.iron, 0, 0.0, -0.14);
    const pump = group(g, 0, 0, -0.36); p.pump = pump;
    put(pump, side([[0.08, 0.026], [-0.08, 0.026], [-0.086, -0.028], [0.086, -0.028]], 0.072, { r: 0.012, bevel: 0.006 }), m.iron);
    for (let i = 0; i < 6; i++) put(pump, rbox(0.076, 0.006, 0.01, 0.003), m.rubber, 0, -0.03, -0.06 + i * 0.024, null, false);
    grip(g, m.iron, 0.11, -0.02, 0.36, 0.11, 0.04);
    guard(g, m.iron, 0.07, 0.0, -0.04, -0.072); trigger(g, m.steel, 0.045, -0.042);
    put(g, side([[0.11, 0.05], [0.33, 0.034, 0.012], [0.355, 0.02], [0.355, -0.085, 0.01], [0.32, -0.095, 0.012], [0.2, -0.045], [0.11, -0.032]], 0.052, { r: 0.012, bevel: 0.005 }), m.hazard);
    put(g, rbox(0.056, 0.13, 0.018, 0.007), m.rubber, 0, -0.03, 0.36, null, false);
    for (let i = 0; i < 4; i++) { put(g, cyl(0.0095, 0.0095, 0.034, 10, 'y'), m.shell, 0.037, 0.035, -0.06 + i * 0.026, null, false); put(g, cyl(0.0098, 0.0098, 0.01, 10, 'y'), m.brass, 0.037, 0.012, -0.06 + i * 0.026, null, false); put(g, cyl(0.006, 0.006, 0.004, 8, 'y'), glow(0xff6020, 2.2), 0.037, 0.053, -0.06 + i * 0.026, null, false); }
    put(g, rbox(0.006, 0.05, 0.11, 0.002), m.iron, 0.034, 0.03, -0.02, null, false);
    put(g, sphere(0.005, 8, 6), glow(0xffa020, 4), 0, 0.075, -0.66, null, false);
    return { g, p, muzzle: new THREE.Vector3(0, 0.046, -0.7), hip: [0.18, -0.19, -0.36], ads: [0, -0.125, -0.28] };
  },
  launcher(m) {
    const g = new THREE.Group(), p = {};
    const drum = group(g, 0, 0, -0.12); p.drum = drum;
    put(drum, cyl(0.078, 0.078, 0.16, 6, 'z'), m.rust);
    for (const z of [-0.085, 0.085]) put(drum, cyl(0.082, 0.082, 0.012, 6, 'z'), m.iron, 0, 0, z, null, false);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; put(drum, cyl(0.021, 0.021, 0.004, 12, 'z'), glow(0xff8020, 1.6), Math.cos(a) * 0.046, Math.sin(a) * 0.046, -0.092, null, false); put(drum, cyl(0.004, 0.004, 0.17, 6, 'z'), m.copper, Math.cos(a + 0.52) * 0.07, Math.sin(a + 0.52) * 0.07, 0, null, false); }
    put(g, lathe([[0.046, 0], [0.046, 0.32]], 18), m.iron, 0, 0.04, -0.2);
    for (let i = 0; i < 7; i++) put(g, cyl(0.062, 0.062, 0.008, 18, 'z'), m.copper, 0, 0.04, -0.26 - i * 0.032, null, false);
    put(g, lathe([[0.05, 0], [0.054, 0.01], [0.054, 0.03], [0.048, 0.034]], 18), m.heated, 0, 0.04, -0.5);
    put(g, side([[0.12, 0.09], [-0.22, 0.09], [-0.22, 0.06], [0.12, 0.06]], 0.05, { r: 0.008 }), m.iron);
    rivets(g, m.copper, [[0.075, 0.08], [0.075, -0.02], [0.075, -0.18]], 0.026, 0.004);
    put(g, rbox(0.044, 0.07, 0.05, 0.008), m.iron, 0, -0.07, -0.33, [0.15, 0, 0], false);
    grip(g, m.iron, 0.1, -0.03, 0.3, 0.11, 0.04);
    put(g, side([[0.08, 0.04], [0.3, 0.03, 0.01], [0.32, -0.07, 0.01], [0.28, -0.08], [0.16, -0.03], [0.08, -0.02]], 0.05, { r: 0.012 }), m.hazard);
    canister(g, m.iron, glow(0xff7a20, 2.2), 0.06, 0.03, 0.08, 0.022, 0.12);
    put(g, sphere(0.004, 6, 4), glow(0xffa030, 5), 0, 0.1, -0.15, null, false);
    return { g, p, muzzle: new THREE.Vector3(0, 0.04, -0.54), hip: [0.19, -0.18, -0.38], ads: [0, -0.15, -0.3] };
  },
  rocket(m) {
    const g = new THREE.Group(), p = {};
    put(g, lathe([[0.075, 0], [0.075, 0.9]], 28), m.rust, 0, 0.05, 0.3);
    put(g, lathe([[0.06, 0], [0.086, 0], [0.09, 0.02], [0.09, 0.09], [0.07, 0.1]], 28), m.iron, 0, 0.05, -0.5);
    put(g, lathe([[0.07, 0], [0.09, 0.01], [0.095, 0.08], [0.08, 0.1]], 28), m.iron, 0, 0.05, 0.36);
    for (const z of [-0.3, -0.05, 0.2]) { put(g, torus(0.077, 0.006, 'z', 6, 32), m.iron, 0, 0.05, z, null, false); }
    const head = put(g, lathe([[0, 0], [0.052, 0], [0.05, 0.03], [0.03, 0.09], [0.008, 0.12], [0, 0.125]], 18), m.shell, 0, 0.05, -0.56); p.head = head;
    put(g, tube([[0.07, 0.09, 0.25], [0.085, 0.07, 0.1], [0.085, 0.07, -0.3], [0.07, 0.09, -0.45]], 0.007, 24, 6), m.copper);
    put(g, rbox(0.05, 0.065, 0.13, 0.008), m.iron, -0.095, 0.095, -0.15, null, false);
    put(g, rbox(0.003, 0.034, 0.034, 0.002), glow(0xff2020, 3.5), -0.122, 0.1, -0.21, null, false);
    p.laser = put(g, cyl(0.008, 0.008, 0.05, 10, 'z'), glow(0xff2020, 2), 0.085, 0.0, -0.4, null, false);
    put(g, rbox(0.03, 0.03, 0.08, 0.006), m.iron, 0.085, 0.0, -0.36, null, false);
    grip(g, m.iron, -0.04, -0.02, 0.22, 0.12, 0.04);
    put(g, rbox(0.04, 0.1, 0.05, 0.01), m.iron, 0, -0.06, -0.3, [0.1, 0, 0], false);
    canister(g, m.iron, glow(0xff7a20, 2.2), -0.085, -0.01, 0.05, 0.026, 0.16);
    for (const z of [-0.45, -0.15, 0.15]) put(g, rbox(0.155, 0.012, 0.02, 0.004), m.hazard, 0, 0.05, z, null, false);
    return { g, p, muzzle: new THREE.Vector3(0, 0.05, -0.66), hip: [0.2, -0.17, -0.35], ads: [0.05, -0.15, -0.28] };
  },
  minigun(m) {
    const g = new THREE.Group(), p = {};
    put(g, side([[0.2, 0.07, 0.02], [-0.08, 0.07, 0.02], [-0.1, 0.0, 0.02], [-0.08, -0.07, 0.02], [0.2, -0.07, 0.02]], 0.13, { r: 0.02, bevel: 0.008 }), m.rust);
    for (let i = 0; i < 6; i++) put(g, rbox(0.15, 0.13, 0.008, 0.004), m.iron, 0, 0, 0.17 - i * 0.022, null, false); // motor fins
    rivets(g, m.iron, [[0.05, 0.0], [-0.05, 0.0], [0.05, -0.06], [-0.05, -0.06]], 0.067);
    const bar = group(g, 0, 0, -0.1); p.barrels = bar;
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; put(bar, lathe([[0.012, 0], [0.012, 0.6], [0.015, 0.61], [0.015, 0.63]], 10), m.steel, Math.cos(a) * 0.04, Math.sin(a) * 0.04, 0); }
    for (const z of [-0.12, -0.38]) put(bar, cyl(0.062, 0.062, 0.018, 20, 'z'), m.iron, 0, 0, z, null, false);
    put(bar, lathe([[0.052, 0], [0.064, 0.01], [0.064, 0.05], [0.058, 0.06]], 20), m.heated, 0, 0, -0.56);
    put(g, cyl(0.07, 0.07, 0.06, 24, 'z'), m.iron, 0, 0, -0.07, null, false);
    const heat = put(g, rbox(0.134, 0.008, 0.1, 0.003), new THREE.MeshBasicMaterial({ color: 0x000000 }), 0, 0.071, 0.0, null, false); p.heat = heat;
    put(g, tube([[0.065, -0.02, 0.05], [0.12, -0.06, 0.04], [0.13, -0.11, 0.06]], 0.014, 16, 8), m.copper);
    put(g, rbox(0.1, 0.11, 0.15, 0.012), m.hazard, 0.13, -0.13, 0.06, null, false);
    grip(g, m.iron, 0.14, -0.06, 0.3, 0.1, 0.042);
    canister(g, m.iron, glow(0xff7a20, 2.2), -0.08, 0.04, 0.08, 0.024, 0.16);
    return { g, p, muzzle: new THREE.Vector3(0, 0, -0.72), hip: [0.2, -0.22, -0.42], ads: [0.12, -0.2, -0.38] };
  },
  flame(m) {
    const g = new THREE.Group(), p = {};
    put(g, side([[0.12, 0.075, 0.01], [-0.16, 0.075, 0.01], [-0.18, -0.02, 0.008], [-0.05, -0.03], [0.04, -0.03], [0.12, -0.01, 0.01]], 0.07, { r: 0.008, bevel: 0.005 }), m.rust);
    rivets(g, m.iron, [[0.06, 0.08], [0.06, -0.02], [0.06, -0.12], [-0.01, -0.15]], 0.036);
    const ribs = []; for (let i = 0; i <= 12; i++) { const t = i / 12; ribs.push([0.05 + (i % 2 ? 0.012 : 0), t * 0.26]); }
    put(g, lathe([[0, 0], [0.045, 0], ...ribs, [0.03, 0.27], [0, 0.27]], 24), m.copper, 0, 0.03, -0.18);
    put(g, lathe([[0.03, 0], [0.034, 0.01], [0.034, 0.08], [0.026, 0.11], [0.02, 0.12]], 18), m.heated, 0, 0.03, -0.44);
    put(g, torus(0.058, 0.004, 'z', 6, 28), glow(0x60b0ff, 1.4), 0, 0.03, -0.18, null, false);
    p.pilot = put(g, sphere(0.012, 10, 8), glow(0x50a0ff, 4), 0, 0.0, -0.53, null, false);
    put(g, cyl(0.004, 0.004, 0.36, 6, 'z'), m.copper, 0, 0.0, -0.36, null, false);
    canister(g, m.iron, glow(0xff7a20, 2.4), 0, -0.07, -0.08, 0.045, 0.24);
    put(g, tube([[0.04, -0.05, 0.02], [0.06, 0.0, -0.05], [0.055, 0.03, -0.15]], 0.006, 16, 6), m.copper);
    put(g, tube([[-0.04, -0.05, 0.02], [-0.06, 0.0, -0.05], [-0.055, 0.03, -0.15]], 0.006, 16, 6), m.copper);
    grip(g, m.iron, 0.1, -0.02, 0.32, 0.11, 0.04);
    put(g, side([[0.1, 0.05], [0.32, 0.035, 0.012], [0.34, -0.07, 0.01], [0.3, -0.08], [0.18, -0.035], [0.1, -0.025]], 0.05, { r: 0.012 }), m.hazard);
    put(g, rbox(0.006, 0.012, 0.09, 0.003), glow(0xff6020, 2.2), 0.036, 0.055, -0.06, null, false);
    return { g, p, muzzle: new THREE.Vector3(0, 0.03, -0.56), hip: [0.18, -0.19, -0.38], ads: [0.1, -0.18, -0.36] };
  },

  // ===== B: white/teal sci-fi =====
  plasma(m) {
    const g = new THREE.Group(), p = {};
    put(g, side([[0.25, 0.055, 0.025], [0.06, 0.07, 0.03], [-0.08, 0.075, 0.02], [-0.3, 0.06, 0.02], [-0.34, 0.03, 0.015], [-0.34, -0.015, 0.012], [-0.14, -0.03], [-0.11, -0.06, 0.012], [-0.06, -0.062, 0.012], [-0.035, -0.032], [0.1, -0.032], [0.12, -0.1, 0.012], [0.25, -0.1, 0.03]], 0.074, { r: 0.012, bevel: 0.007, seg: 3 }), m.ceramic);
    put(g, side([[0.2, -0.04], [-0.3, -0.026], [-0.3, -0.008], [0.2, -0.02]], 0.078, { r: 0.004 }), m.graphite);
    put(g, rbox(0.004, 0.035, 0.12, 0.006), m.graphite, 0.0385, 0.012, 0.04, null, false); // cell window frame
    p.cell = put(g, cyl(0.016, 0.016, 0.1, 16, 'z'), glow(0x40ffd8, 2.6), 0.03, 0.012, 0.04, null, false);
    put(g, lathe([[0.03, 0], [0.034, 0.01], [0.034, 0.18], [0.026, 0.2], [0.018, 0.2]], 20), m.graphite, 0, 0.02, -0.33);
    p.coils = [];
    for (let i = 0; i < 4; i++) p.coils.push(put(g, torus(0.038, 0.0055, 'z', 8, 28), glow(0x40ffd8, 2.6), 0, 0.02, -0.37 - i * 0.04, null, false));
    for (const s of [-1, 1]) neon(g, 0x40ffd8, 2.4, s * 0.039, 0.035, -0.18, 0.003, 0.005, 0.2);
    p.vents = [];
    for (let i = 0; i < 3; i++) p.vents.push(put(g, rbox(0.05, 0.006, 0.03, 0.002), new THREE.MeshBasicMaterial({ color: 0x000000 }), 0, 0.072, 0.12 - i * 0.045, null, false));
    put(g, rbox(0.03, 0.03, 0.06, 0.008), m.graphite, 0, 0.095, -0.08, null, false);
    put(g, rbox(0.004, 0.026, 0.004, 0.0015), m.graphite, 0.013, 0.123, -0.1, null, false); put(g, rbox(0.004, 0.026, 0.004, 0.0015), m.graphite, -0.013, 0.123, -0.1, null, false);
    put(g, rbox(0.024, 0.022, 0.002, 0.001), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 1.6, 1.4), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }), 0, 0.122, -0.1, null, false);
    put(g, sphere(0.003, 6, 4), glow(0x40ffd8, 5), 0, 0.122, -0.1, null, false);
    grip(g, m.graphite, -0.05, -0.03, 0.22, 0.09, 0.036);
    return { g, p, muzzle: new THREE.Vector3(0, 0.02, -0.53), hip: [0.18, -0.19, -0.4], ads: [0, -0.142, -0.3] };
  },
  cryo(m) {
    const g = new THREE.Group(), p = {};
    put(g, side([[0.2, 0.06, 0.025], [-0.15, 0.07, 0.025], [-0.22, 0.04, 0.015], [-0.22, -0.01, 0.012], [-0.04, -0.025], [0.04, -0.025], [0.2, -0.02, 0.02]], 0.07, { r: 0.012, bevel: 0.007, seg: 3 }), m.ceramic);
    p.tanks = [];
    for (const x of [-0.045, 0.045]) {
      put(g, cyl(0.03, 0.03, 0.22, 16, 'z'), m.graphite, x, -0.05, -0.1, null, false);
      p.tanks.push(put(g, cyl(0.024, 0.024, 0.2, 16, 'z'), glow(0x9fe8ff, 2), x, -0.05, -0.1, null, false));
      for (const z of [-0.2, 0.0]) put(g, torus(0.031, 0.004, 'z', 6, 20), m.ceramic, x, -0.05, z, null, false);
    }
    put(g, lathe([[0.03, 0], [0.034, 0.02], [0.05, 0.14], [0.054, 0.16], [0.046, 0.17]], 22), m.ceramic, 0, 0.03, -0.24);
    put(g, torus(0.05, 0.006, 'z', 8, 28), glow(0x9fe8ff, 3), 0, 0.03, -0.405, null, false);
    for (let i = 0; i < 3; i++) put(g, torus(0.036 + i * 0.004, 0.003, 'z', 6, 24), m.graphite, 0, 0.03, -0.29 - i * 0.03, null, false);
    for (const s of [-1, 1]) neon(g, 0x9fe8ff, 2.4, s * 0.037, 0.04, -0.02, 0.003, 0.005, 0.18);
    grip(g, m.graphite, 0.1, -0.02, 0.3, 0.1, 0.036);
    put(g, side([[0.18, 0.04], [0.3, 0.03, 0.01], [0.32, -0.06, 0.01], [0.28, -0.07], [0.18, -0.02]], 0.05, { r: 0.012 }), m.ceramic);
    return { g, p, muzzle: new THREE.Vector3(0, 0.03, -0.42), hip: [0.18, -0.18, -0.38], ads: [0.08, -0.17, -0.36] };
  },

  // ===== D: neon cyberpunk =====
  rail(m) {
    const g = new THREE.Group(), p = {};
    put(g, side([[0.22, 0.05, 0.004], [0.0, 0.06, 0.002], [-0.14, 0.05, 0.002], [-0.16, -0.01, 0.002], [-0.04, -0.035, 0.002], [0.06, -0.035, 0.002], [0.08, -0.07, 0.004], [0.16, -0.07, 0.004], [0.22, -0.03, 0.004]], 0.08, { r: 0.003, bevel: 0.006 }), m.lacquer);
    for (const s of [-1, 1]) put(g, side([[-0.12, 0.05], [-0.72, 0.045, 0.004], [-0.72, 0.016, 0.004], [-0.12, 0.012]], 0.016, { r: 0.002, bevel: 0.003 }), m.chrome, s * 0.03, 0, 0);
    p.core = put(g, rbox(0.016, 0.01, 0.58, 0.004), glow(0x40b0ff, 1), 0, 0.03, -0.42, null, false);
    p.rings = [];
    for (let i = 0; i < 5; i++) p.rings.push(put(g, torus(0.046, 0.007, 'z', 6, 6), glow(0x40b0ff, 1), 0, 0.03, -0.22 - i * 0.11, null, false));
    for (const s of [-1, 1]) { neon(g, 0xff30c0, 3, s * 0.0415, 0.04, 0.05, 0.003, 0.006, 0.26); neon(g, 0x30f0ff, 3, s * 0.0415, -0.02, -0.02, 0.003, 0.004, 0.18); }
    put(g, rbox(0.002, 0.04, 0.08, 0.001), m.holo, 0.0425, 0.012, 0.11, null, false);
    put(g, rbox(0.03, 0.04, 0.1, 0.004), m.lacquer, 0, 0.08, 0.0, null, false);
    put(g, rbox(0.024, 0.028, 0.002, 0.001), glow(0x30f0ff, 1.2), 0, 0.083, -0.051, null, false);
    grip(g, m.lacquer, 0.12, -0.04, 0.3, 0.1, 0.038);
    put(g, cyl(0.026, 0.026, 0.14, 16, 'z'), m.crystal, 0, -0.06, -0.06, null, false);
    for (const z of [-0.13, 0.01]) put(g, cyl(0.03, 0.03, 0.012, 16, 'z'), m.chrome, 0, -0.06, z, null, false);
    put(g, side([[0.2, 0.04], [0.32, 0.03, 0.004], [0.34, -0.06, 0.004], [0.29, -0.07], [0.2, -0.02]], 0.05, { r: 0.003, bevel: 0.005 }), m.lacquer);
    neon(g, 0xff30c0, 3, 0, 0.034, 0.27, 0.052, 0.004, 0.1);
    return { g, p, muzzle: new THREE.Vector3(0, 0.03, -0.74), hip: [0.18, -0.18, -0.38], ads: [0, -0.15, -0.28] };
  },
  tesla(m) {
    const g = new THREE.Group(), p = {};
    put(g, side([[0.2, 0.05, 0.004], [-0.12, 0.055, 0.003], [-0.16, 0.02, 0.003], [-0.16, -0.03, 0.003], [-0.03, -0.045], [0.06, -0.045], [0.08, -0.08, 0.004], [0.16, -0.08, 0.004], [0.2, -0.03, 0.004]], 0.08, { r: 0.003, bevel: 0.006 }), m.lacquer);
    for (let i = 0; i < 7; i++) put(g, torus(0.04, 0.009, 'z', 8, 24), i % 2 ? m.chrome : m.copper, 0, 0.0, -0.17 - i * 0.022, null, false);
    put(g, cyl(0.028, 0.028, 0.16, 16, 'z'), m.crystal, 0, 0.0, -0.24, null, false);
    p.orb = put(g, sphere(0.034, 18, 14), glow(0xb080ff, 3), 0, 0.0, -0.38, null, false);
    p.prongs = [];
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + Math.PI / 2; p.prongs.push(put(g, tube([[Math.cos(a) * 0.035, Math.sin(a) * 0.035, -0.31], [Math.cos(a) * 0.06, Math.sin(a) * 0.06, -0.37], [Math.cos(a) * 0.04, Math.sin(a) * 0.04, -0.44]], 0.005, 12, 6), m.chrome)); }
    for (const s of [-1, 1]) { neon(g, 0xb080ff, 3, s * 0.0415, 0.03, 0.02, 0.003, 0.006, 0.26); neon(g, 0x30f0ff, 3, s * 0.0415, -0.025, -0.05, 0.003, 0.004, 0.16); }
    put(g, rbox(0.002, 0.04, 0.07, 0.001), m.holo, 0.0425, 0.005, 0.1, null, false);
    grip(g, m.lacquer, 0.12, -0.05, 0.3, 0.1, 0.038);
    put(g, side([[0.2, 0.04], [0.3, 0.03, 0.004], [0.32, -0.06, 0.004], [0.27, -0.07], [0.2, -0.02]], 0.05, { r: 0.003, bevel: 0.005 }), m.lacquer);
    put(g, cyl(0.016, 0.016, 0.1, 12, 'z'), glow(0xb080ff, 2), 0.045, 0.035, 0.02, null, false);
    return { g, p, muzzle: new THREE.Vector3(0, 0.0, -0.4), hip: [0.18, -0.17, -0.38], ads: [0, -0.12, -0.3] };
  },
};

// Simple gloved firing hand + sleeve: used when the scanned hand models aren't loaded (Lite mode).
function simpleHand(g, m) {
  const h = group(g, 0, -0.075, 0.05); h.rotation.x = 0.3; h.userData.hand = true;
  put(h, rbox(0.052, 0.075, 0.07, 0.018), m.glove, 0.0, 0, 0.01, null, false);
  for (let i = 0; i < 3; i++) put(h, capsule(0.0105, 0.035, 'x'), m.glove, -0.006, 0.018 - i * 0.022, -0.03, null, false);
  put(h, rbox(0.012, 0.05, 0.04, 0.004), m.knuckle, -0.029, 0.0, -0.022, null, false);
  put(h, capsule(0.012, 0.03, 'z'), m.glove, 0.024, 0.04, -0.012, [0.3, 0, 0], false); // thumb
  put(h, rbox(0.054, 0.02, 0.05, 0.006), m.knuckle, 0.0, 0.04, 0.03, null, false);
  const a = group(g, 0.02, -0.14, 0.24); a.rotation.x = Math.PI / 2 - 0.35; a.userData.hand = true;
  put(a, capsule(0.046, 0.32, 'y'), m.sleeve, 0, 0, 0, null, false);
  put(a, cyl(0.05, 0.05, 0.05, 16, 'y'), m.glove, 0, 0.17, 0, null, false);
  put(a, rbox(0.075, 0.12, 0.035, 0.01), m.knuckle, 0, 0.05, -0.04, null, false);
}

// Where the hands hold each gun, in the gun's own space (metres; -Z is the muzzle). r: centre of the firing fist on the
// pistol grip. l: where the other palm meets the gun; "fist" closes that hand round an upright foregrip instead.
const HOLD = {
  pistol: { r: [0.002, -0.002, 0.11], l: [-0.036, -0.022, 0.085], dir: [0.25, 0.25, -0.9], palm: [1, 0.05, 0.15], curl: [0.9, 0.9], thumb: [1.0, -0.75] },
  smg: { r: [0, -0.002, 0.036], l: [0, 0.045, -0.18] },
  rifle: { r: [0, -0.058, 0.095], l: [0, 0.018, -0.24] },
  shotgun: { r: [0, -0.075, 0.108], l: [0, -0.055, -0.09] },
  sniper: { r: [0, -0.085, 0.045], l: [0, -0.012, -0.2] },
  plasma: { r: [0, -0.052, 0.028], l: [0, 0.0, -0.2] },
  rocket: { r: [0, -0.135, -0.07], l: [0, -0.125, -0.312], fist: true },
  launcher: { r: [-0.072, -0.08, 0.018], l: [-0.075, -0.085, -0.21], fist: true },
  rail: { r: [0, -0.06, 0.042], l: [0, -0.02, -0.26] },
  flame: { r: [0, -0.07, 0.085], l: [0, -0.075, -0.19] },
  tesla: { r: [0, -0.06, 0.06], l: [0, -0.02, -0.1] },
  cryo: { r: [0, -0.115, 0.035], l: [0, -0.09, -0.2] },
  minigun: { r: [0, -0.125, -0.125], l: [-0.085, -0.05, -0.2], dir: [0.4, 0.5, -0.8], palm: [0.8, 0.6, 0] },
};
let sleeveGeo = null, sleeveMat = null;
const HAND_K = 0.4; // the hand + forearm model is one unit long
const smooth01 = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
// How each hand model is built: f = where the fingers point, n = where the palm faces, t = the index/thumb side, c = the point
// that touches the gun. thumb: base and direction of the thumb. Both models are left hands; the right hand is a mirror image.
const HAND = {
  grip: { f: V3(1, 0, 0), n: V3(0, 0, 1), t: V3(0, 1, 0), c: V3(0.2, -0.03, 0), thumb: [V3(0.13, 0.045, 0.01), V3(0.78, 0.62, 0.05).normalize(), 0.05] },
  cradle: { f: V3(0, 0, 1), n: V3(-0.42, 0.907, 0), t: V3(0.907, 0.42, 0), c: V3(0.02, 0.055, 0.25), thumb: [V3(0.09, 0.04, 0.09), V3(-0.12, 0.74, 0.66).normalize(), 0.06] },
};
const posed = {};
// Bends the model's fingers and thumb (it has no bones): curl = [knuckle, middle joint] angles toward the palm, thumb = [forward, across the palm].
function poseHand(kind, curl, thumb) {
  const key = kind + curl + '|' + thumb; if (posed[key]) return posed[key];
  const H = HAND[kind], src = ASSETS.hands[kind].scene, out = new THREE.Group(); src.updateMatrixWorld(true);
  const inv = src.matrixWorld.clone().invert(), p = V3(), q = V3(), nr = V3(), rq = new THREE.Quaternion(), I = new THREE.Quaternion();
  const [tb, td, tr] = H.thumb, tAx = td.clone().cross(H.f).normalize();
  const turn = (piv, ax, ang, w) => { if (w <= 0 || !ang) return; rq.setFromAxisAngle(ax, ang * w); p.sub(piv).applyQuaternion(rq).add(piv); nr.applyQuaternion(rq); };
  const bAx = H.f.clone().cross(H.n).normalize(); // turning about this moves the fingertips toward the palm side
  src.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld)), P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) {
      p.fromBufferAttribute(P, i); nr.fromBufferAttribute(N, i);
      q.copy(p).sub(tb); const along = q.dot(td), off = q.addScaledVector(td, -along).length();
      const wT = smooth01((along + 0.02) / 0.09) * (1 - smooth01((off - tr) / 0.035));
      if (wT > 0) { turn(tb, H.f, thumb[1], wT); turn(tb, tAx, thumb[0], wT); }
      else if (kind === 'cradle') {
        const f = p.dot(H.f), side = p.dot(H.t);
        const mid = -0.055 - Math.abs(side - 0.05) * 0.1; // height of the finger bones above the palm plane
        const j = (at) => H.f.clone().multiplyScalar(at).addScaledVector(H.t, side).addScaledVector(H.n, mid);
        if (f > 0.24) { const j2 = j(0.375), j1 = j(0.285); turn(j2, bAx, curl[1], smooth01((f - 0.35) / 0.05)); turn(j1, bAx, curl[0], smooth01((f - 0.25) / 0.07)); }
      }
      P.setXYZ(i, p.x, p.y, p.z); N.setXYZ(i, nr.x, nr.y, nr.z);
    }
    out.add(new THREE.Mesh(g, o.material));
  });
  return posed[key] = out;
}
// Puts a hand in a holder whose origin is the point that touches the gun. fwd: where the fingers point, palm: where the palm faces.
function placeHand(g, kind, right, at, fwd, palm, curl = [0, 0], thumb = [0, 0]) {
  const H = HAND[kind], h = new THREE.Group(), inner = new THREE.Group(), flip = new THREE.Group(), mdl = poseHand(kind, curl, thumb).clone(true);
  // upper sleeve, so the cut end of the forearm never shows
  const up2 = new THREE.Mesh(sleeveGeo ||= new THREE.CylinderGeometry(0.115, 0.13, 0.7, 20, 1, true), sleeveMat ||= new THREE.MeshStandardMaterial({ color: 0x6b6853, roughness: 0.95, side: THREE.DoubleSide }));
  if (kind === 'grip') { up2.rotation.z = -Math.PI / 2; up2.position.set(-0.8, -0.02, 0); } else { up2.quaternion.setFromUnitVectors(V3(0, 1, 0), V3(0.06, 0.15, 1).normalize()); up2.position.set(-0.052, -0.125, -0.8); }
  mdl.add(up2); mdl.position.copy(H.c).negate(); flip.add(mdl); inner.add(flip);
  // model axes -> hand axes (x = thumb side, y = palm, z = fingers), then -> the gun's axes. A right hand is the mirror image in x.
  const toHand = new THREE.Matrix4().makeBasis(H.t, H.n, H.f).transpose();
  flip.applyMatrix4(right ? toHand.premultiply(new THREE.Matrix4().makeScale(-1, 1, 1)) : toHand);
  const z = V3(...fwd).normalize(), y = V3(...palm); y.addScaledVector(z, -y.dot(z)).normalize();
  inner.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z)); inner.scale.setScalar(HAND_K);
  h.add(inner); h.position.set(...at); h.userData.hand = true; h.userData.p0 = h.position.clone(); g.add(h);
  return h;
}
// Both hands on the gun. They are children of the gun, so they follow its sway, recoil and reload dips; the left hand
// also travels on its own (magazine changes, the pump). Returned in b.p as handR / handL.
function addHands(id, b, m) {
  const H = HOLD[id];
  if (!ASSETS.hands.grip || !ASSETS.hands.cradle || !H || !b.model) { simpleHand(b.g, m); return; }
  b.p.handR = placeHand(b.g, 'grip', true, H.r, [-0.22, 0.3, -1], [-1, 0, 0.22], undefined, H.rt || [0.55, 0.35]);
  if (H.fist) b.p.handL = placeHand(b.g, 'grip', false, H.l, [0.5, 0.4, -1], [1, 0, 0.5], undefined, [0.55, 0.35]);
  else b.p.handL = placeHand(b.g, 'cradle', false, H.l, H.dir || [0.6, 0.35, -0.72], H.palm || [-0.1, 1, 0.2], H.curl || [0.75, 0.6], H.thumb || [0, 0]);
}

// ---------------- runtime ----------------
export const arsenal = {
  owned: {}, state: {}, current: 'pistol', last: 'pistol', models: {},
  cooldown: 0, reloading: 0, reloadTotal: 0, switching: 0, ads: 0, recoilZ: 0, recoilRot: 0, spin: 0, charge: 0,
  heat: 0, overheated: 0, triggerHeld: false, triggerPressed: false, adsHeld: false, burstShots: 0, spreadBloom: 0,
  melee: 0, grenades: 2, grenadeCd: 0, flameTick: 0, pumpT: 0,
};

let shellHold = 0, shellFed = false; // shotgun reload: how far the gun is raised, and whether a round has just gone in
let vmScene, vmRoot, vmCam, muzzleFlash, muzzleLight, laserDot;
const projectiles = [];
const hit = makeHit();
const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _v = new THREE.Vector3(), _m = new THREE.Vector3();

export function initWeapons(viewScene, viewCam) {
  vmScene = viewScene; vmCam = viewCam;
  const m = mats();
  vmRoot = new THREE.Group(); vmCam.add(vmRoot);
  // arms/gloves
  for (const w of WEAPONS) {
    const b = ASSETS.guns[w.id] && FIT[w.id] ? modelGun(w.id) : BUILD[w.id](m);
    b.g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    addHands(w.id, b, m);
    if (b.p.mag) b.p.mag.userData.y0 = b.p.mag.position.y;
    b.hip[2] -= 0.2; b.hip[1] -= 0.01; b.hip[0] += 0.025; b.ads[2] -= 0.05;
    b.g.traverse(o => { if (o.isMesh && o.material.isMeshStandardMaterial) o.material.envMapIntensity = b.model ? 0.5 : 0.75; });
    b.g.visible = false; vmRoot.add(b.g);
    arsenal.models[w.id] = b;
    arsenal.state[w.id] = { mag: w.mag, reserve: w.reserve, level: 0 };
  }
  // muzzle flash: star sprite planes
  const fm = new THREE.MeshBasicMaterial({ map: FX_flashTex(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: new THREE.Color(4, 3, 2), side: THREE.DoubleSide });
  muzzleFlash = new THREE.Group();
  for (let i = 0; i < 3; i++) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), fm); pl.rotation.y = i * Math.PI / 3; pl.rotation.x = Math.PI / 2 * (i === 2 ? 1 : 0); muzzleFlash.add(pl); }
  muzzleFlash.visible = false; vmRoot.add(muzzleFlash);
  muzzleLight = new THREE.PointLight(0xffaa55, 0, 3, 2); vmRoot.add(muzzleLight);
  const vl = new THREE.DirectionalLight(0xc8d0ff, 1.4); vl.position.set(-1, 2, 1); vmScene.add(vl);
  const vl2 = new THREE.DirectionalLight(0xffa070, 0.45); vl2.position.set(2, -0.5, -1); vmScene.add(vl2);
  vmScene.add(new THREE.HemisphereLight(0x8a8cc0, 0x2a2018, 0.7));
  laserDot = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.3, 0.3) }));
  laserDot.visible = false; G.scene.add(laserDot);
}

function FX_flashTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,200,120,0.8)'); g.addColorStop(1, 'rgba(255,120,40,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  x.globalCompositeOperation = 'lighter'; x.fillStyle = 'rgba(255,220,160,0.9)';
  for (let i = 0; i < 6; i++) { x.save(); x.translate(64, 64); x.rotate(i * Math.PI / 3 + 0.3); x.beginPath(); x.moveTo(0, -4); x.lineTo(62, 0); x.lineTo(0, 4); x.fill(); x.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function resetArsenal() {
  for (const w of WEAPONS) { arsenal.owned[w.id] = false; arsenal.state[w.id] = { mag: w.mag, reserve: w.reserve, level: 0 }; }
  arsenal.owned.pistol = true; arsenal.owned.smg = true;
  arsenal.grenades = 2; arsenal.heat = 0; arsenal.overheated = 0; arsenal.charge = 0; arsenal.spin = 0;
  equip('smg', true);
}

export function stat(w, key) {
  const lv = arsenal.state[w.id].level;
  const perk = G.perks || {};
  switch (key) {
    case 'dmg': return w.dmg * (1 + 0.2 * lv) * (perk.dmgMul || 1);
    case 'mag': return Math.round(w.mag * (1 + 0.25 * lv) * (perk.magMul || 1));
    case 'reload': return w.reload * (1 - 0.12 * lv) * (perk.reloadMul || 1);
    case 'rpm': return w.rpm * (1 + 0.08 * lv) * (perk.rpmMul || 1);
  }
}

export function unlock(id) {
  if (arsenal.owned[id]) { const s = arsenal.state[id], w = W[id]; s.reserve = Math.min(w.maxReserve, s.reserve + stat(w, 'mag') * 2); return false; }
  arsenal.owned[id] = true; const w = W[id]; arsenal.state[id].mag = stat(w, 'mag'); return true;
}

export function equip(id, instant = false) {
  if (!arsenal.owned[id] || (id === arsenal.current && !instant)) return;
  if (id !== arsenal.current) arsenal.last = arsenal.current;
  arsenal.models[arsenal.current].g.visible = false;
  arsenal.current = id; arsenal.reloading = 0; arsenal.charge = 0; arsenal.spin = 0;
  arsenal.models[id].g.visible = true;
  arsenal.switching = instant ? 0 : 0.35; arsenal.cooldown = Math.max(arsenal.cooldown, instant ? 0 : 0.3);
  A.loopSet('flame', false); A.loopSet('spin', false);
  if (!instant) A.sfxSwitch();
  G.hud && G.hud.weaponChanged();
}
export function cycle(dir) {
  const list = WEAPONS.filter(w => arsenal.owned[w.id]);
  const i = list.findIndex(w => w.id === arsenal.current);
  equip(list[(i + dir + list.length) % list.length].id);
}

export function startReload() {
  const w = W[arsenal.current], s = arsenal.state[w.id];
  if (arsenal.reloading > 0 || s.mag >= stat(w, 'mag') || s.reserve <= 0 || G.cheats.ammo) return;
  arsenal.reloadTotal = arsenal.reloading = w.shellReload ? stat(w, 'reload') : stat(w, 'reload');
  arsenal.charge = 0;
  A.sfxReload(0, w.shellReload);
}
function finishReload() {
  const w = W[arsenal.current], s = arsenal.state[w.id];
  if (w.shellReload) {
    s.mag++; if (s.reserve !== Infinity) s.reserve--;
    A.sfxReload(1, w.shellReload);
    if (s.mag < stat(w, 'mag') && s.reserve > 0 && !arsenal.triggerPressed) { arsenal.reloadTotal = arsenal.reloading = stat(w, 'reload'); shellFed = true; return; }
    arsenal.pumpT = PUMP_T + 0.16; setTimeout(() => A.sfxPump(), 160); // the hand gets back to the pump first
  } else {
    const need = stat(w, 'mag') - s.mag, take = Math.min(need, s.reserve);
    s.mag += take; if (s.reserve !== Infinity) s.reserve -= take;
    A.sfxReload(1, w.shellReload);
  }
  arsenal.reloading = 0;
}

function consume(w, n = 1) {
  if (G.cheats.ammo) return true;
  const s = arsenal.state[w.id];
  if (s.mag < n) return false;
  s.mag -= n; return true;
}

function spreadNow(w) {
  const P = G.player;
  let s = lerp(w.spread, w.ads, arsenal.ads);
  const move = Math.min(1, Math.hypot(P.vel.x, P.vel.z) / 8);
  s *= 1 + move * 0.8 + (P.grounded ? 0 : 0.8) + arsenal.spreadBloom;
  if (P.crouch) s *= 0.75;
  return s;
}
export function crosshairSpread() { const w = W[arsenal.current]; return w.kind === 'cone' ? 0.03 : spreadNow(w); }

function aimDir(out, spread) {
  const cam = G.camera;
  cam.getWorldDirection(out);
  if (spread > 0) {
    const r = Math.sqrt(Math.random()) * spread, a = Math.random() * Math.PI * 2;
    _v.set(Math.cos(a) * r, Math.sin(a) * r, 0).applyQuaternion(cam.quaternion);
    out.add(_v).normalize();
  }
  return out;
}

function muzzleWorld(out) {
  const b = arsenal.models[arsenal.current];
  out.copy(b.muzzle); b.g.localToWorld(out);
  // viewmodel space -> camera space -> world: vmRoot is child of vmCam which mirrors main camera transform
  return out;
}

function muzzleFx(w, scale = 1) {
  const b = arsenal.models[arsenal.current];
  muzzleFlash.position.copy(b.muzzle).applyMatrix4(b.g.matrix);
  muzzleFlash.rotation.z = Math.random() * 6.28;
  muzzleFlash.scale.setScalar(scale * rand(0.8, 1.2));
  muzzleFlash.visible = true; muzzleFlash.userData.t = 0.045;
  muzzleLight.position.copy(muzzleFlash.position); muzzleLight.intensity = 3 * scale; muzzleLight.color.setHex(w.color || 0xffaa55);
  const wp = muzzleWorld(_m);
  FX.flash(wp, w.color || 0xffaa55, 4 * scale, 9, 0.06);
}

function kick(w, mul = 1) {
  const P = G.player;
  const k = w.recoil * mul * (1 - arsenal.ads * 0.35) * (G.perks?.recoilMul || 1);
  P.recoilPitch += k; P.recoilYaw += rand(-k, k) * 0.45;
  arsenal.recoilZ += 0.04 + k * 0.6; arsenal.recoilRot += k * 1.6;
  arsenal.spreadBloom = Math.min(1.5, arsenal.spreadBloom + k * 6);
  G.addShake(k * 1.4);
}

// --- hitscan with pierce ---
function fireRay(w, dir, dmg, opts = {}) {
  const cam = G.camera; _o.copy(cam.position);
  const range = w.range || 100;
  const wt = raycastWorld(_o, dir, range, hit);
  const endT = hit.hit ? wt : range;
  const hits = G.enemies.raycastAll(_o, dir, endT);
  let pierce = (w.pierce || 0) + (G.perks?.pierce || 0) + 1, stopAt = endT, struck = false;
  for (const h of hits) {
    if (pierce <= 0) break;
    const p = _o.clone().addScaledVector(dir, h.t);
    let d = dmg;
    if (w.falloff && h.t > w.falloff) d *= Math.max(0.3, 1 - (h.t - w.falloff) / (range - w.falloff));
    const res = G.enemies.damage(h.e, d, { head: h.head, part: h.part, type: w.type, point: p, dir, weapon: w.id, knock: w.knock || 2 });
    struck = true;
    if (h.part === 'shield' && w.type !== 'rail') { stopAt = h.t; pierce = 0; break; }
    pierce--;
    if (pierce <= 0) stopAt = h.t;
  }
  if (G.enemies.popOnRay(_o, dir, stopAt)) struck = true; // the Mother's spores can be shot down
  const end = _o.clone().addScaledVector(dir, stopAt);
  if (!struck || stopAt === endT) {
    if (hit.hit && stopAt >= endT - 0.01) {
      FX.decal(hit.point, hit.normal, opts.decal || 0.14);
      FX.sparks(hit.point, opts.sparks || 5, [4, 2.6, 1.2], 6, hit.normal, 0.04, 0.35);
      if (Math.random() < 0.3) FX.puff(hit.point, 1, [0.3, 0.3, 0.32], 0.25, 0.4, 0.8, 0.4);
      A.sfxImpact(hit.point, 'metal');
      if (G.perks?.ricochet && Math.random() < 0.35) ricochet(hit.point, dir, hit.normal, dmg * 0.6);
      if (G.perks?.explosive && Math.random() < 0.12) { FX.explosion(hit.point.clone(), 1.8); A.sfxExplosion(hit.point, 0.5); G.enemies.radiusDamage(hit.point.clone(), 2.5, dmg * 1.5, { type: 'explosive' }); }
    }
  }
  if (opts.tracer !== false) {
    const mz = muzzleWorld(_m.clone());
    if (Math.random() < (opts.tracerChance ?? 1)) FX.tracer(mz, end, w.tracer || 0xffe0a0, opts.tw || 0.02, opts.tl || 0.06, 3);
  }
  return end;
}
function ricochet(p, dir, n, dmg) {
  const r = dir.clone().reflect(n);
  const target = G.enemies.nearest(p, 18);
  if (target) r.copy(target.center).sub(p).normalize();
  const o = p.clone().addScaledVector(n, 0.05);
  const t = raycastWorld(o, r, 25, hit);
  const hs = G.enemies.raycastAll(o, r, hit.hit ? t : 25);
  const end = o.clone().addScaledVector(r, hs[0] ? hs[0].t : (hit.hit ? t : 25));
  if (hs[0]) G.enemies.damage(hs[0].e, dmg, { head: hs[0].head, part: hs[0].part, type: 'bullet', point: end, dir: r });
  FX.tracer(o, end, 0xffa040, 0.015, 0.1, 3);
}

// --- projectiles ---
const projGeo = {};
function spawnProjectile(w, dir, opts = {}) {
  const mz = muzzleWorld(new THREE.Vector3());
  // start from camera to avoid wall clipping, but render from muzzle
  const start = G.camera.position.clone().addScaledVector(dir, 0.6);
  let mesh;
  if (w.proj === 'plasma') {
    projGeo.plasma ||= new THREE.SphereGeometry(0.12, 12, 8);
    mesh = new THREE.Mesh(projGeo.plasma, new THREE.MeshBasicMaterial({ color: new THREE.Color(w.color).multiplyScalar(5) }));
  } else if (w.proj === 'rocket') {
    mesh = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.5, 10), mats().olive); body.rotation.x = Math.PI / 2; mesh.add(body);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.15, 10), mats().red); tip.rotation.x = -Math.PI / 2; tip.position.z = -0.32; mesh.add(tip);
    const fire = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 4, 1) })); fire.position.z = 0.3; mesh.add(fire);
  } else if (w.proj === 'grenade' || w.proj === 'frag') {
    projGeo.gren ||= new THREE.SphereGeometry(0.09, 12, 8);
    mesh = new THREE.Mesh(projGeo.gren, mats().olive);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 1, 0.2) })); led.position.y = 0.08; mesh.add(led);
  }
  mesh.position.copy(mz);
  G.scene.add(mesh);
  const speed = opts.speed || w.speed;
  const vel = dir.clone().multiplyScalar(speed);
  if (w.proj === 'grenade' || w.proj === 'frag') { vel.y += opts.lob ?? 3.5; vel.add(G.player.vel.clone().multiplyScalar(0.5)); }
  projectiles.push({ w, mesh, pos: start, render: mz.clone(), vel, life: w.proj === 'frag' ? 2.2 : w.proj === 'grenade' ? 1.6 : 5, kind: w.proj, guided: w.proj === 'rocket', bounces: 0, dmg: opts.dmg || stat(w, 'dmg'), splash: (opts.splash || w.splash) * (G.perks?.dmgMul || 1) });
}

function explodeProjectile(p, at) {
  const w = p.w;
  const r = w.splashR * (G.perks?.blastMul || 1);
  if (p.kind === 'plasma') {
    FX.sparks(at, 14, [0.8, 4, 1.6], 6, null, 0.06, 0.4);
    FX.glowAt(at, [1, 5, 2], 1.2, 0.15);
    FX.flash(at, w.color, 5, 6, 0.1);
    G.enemies.radiusDamage(at, r, p.splash, { type: 'energy', point: at, falloffMin: 0.4 });
    A.sfxImpact(at, 'shield');
  } else {
    FX.explosion(at, r * 0.85, p.kind === 'rocket' ? 0xff6a20 : 0xffa030);
    A.sfxExplosion(at, 1.1);
    G.enemies.radiusDamage(at, r, p.splash, { type: 'explosive', point: at });
    // self damage (reduced)
    const d = G.player.pos.clone().setY(G.player.pos.y + 0.9).distanceTo(at);
    if (d < r) {
      G.player.hurt(p.splash * 0.3 * (1 - d / r), at, true);
      const push = G.player.pos.clone().sub(at).setY(0).normalize().multiplyScalar(10 * (1 - d / r));
      G.player.vel.add(push); G.player.vel.y += 7 * (1 - d / r); // rocket jump!
    }
  }
  G.scene.remove(p.mesh);
}

function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.life -= dt;
    if (p.guided && arsenal.current === 'rocket' && arsenal.adsHeld) {
      // steer toward laser point
      const tgt = laserDot.visible ? laserDot.position : null;
      if (tgt) { _v.copy(tgt).sub(p.pos).normalize().multiplyScalar(p.vel.length()); p.vel.lerp(_v, Math.min(1, dt * 4)); }
    }
    if (p.kind === 'grenade' || p.kind === 'frag') p.vel.y -= 22 * dt;
    const step = p.vel.length() * dt;
    _d.copy(p.vel).normalize();
    const t = raycastWorld(p.pos, _d, step, hit);
    // enemy collision
    const eh = G.enemies.raycastAll(p.pos, _d, hit.hit ? t : step, 0.25)[0];
    if (eh) {
      const at = p.pos.clone().addScaledVector(_d, eh.t);
      if (p.kind === 'plasma' || p.kind === 'rocket' || p.kind === 'grenade') {
        G.enemies.damage(eh.e, p.dmg, { head: eh.head, part: eh.part, type: p.w.type, point: at, dir: _d.clone(), knock: 6 });
        explodeProjectile(p, at); projectiles.splice(i, 1); continue;
      }
    }
    if (hit.hit) {
      const at = hit.point.clone();
      if (p.kind === 'grenade' || p.kind === 'frag') {
        p.pos.copy(at).addScaledVector(hit.normal, 0.1);
        p.vel.reflect(hit.normal).multiplyScalar(0.5);
        if (p.bounces++ < 8 && p.vel.length() > 2) A.sfxGrenadeBounce(at);
      } else { explodeProjectile(p, at); projectiles.splice(i, 1); continue; }
    } else p.pos.addScaledVector(p.vel, dt);
    if (p.life <= 0) { explodeProjectile(p, p.pos.clone()); projectiles.splice(i, 1); continue; }
    // render position converges from muzzle to true path
    p.render.lerp(p.pos, Math.min(1, dt * 14));
    p.mesh.position.copy(p.render);
    if (p.kind === 'rocket') {
      p.mesh.lookAt(_v.copy(p.render).add(p.vel));
      p.mesh.rotateY(Math.PI);
      FX.puff(p.render, 1, [0.35, 0.33, 0.33], 0.35, 0.2, 1.2, 0.5);
      FX.glowAt(p.render, [5, 2.2, 0.6], 0.35, 0.12);
    } else if (p.kind === 'plasma') {
      FX.glowAt(p.render, [0.5, 3, 1.1], 0.4, 0.12);
    } else {
      p.mesh.rotation.x += dt * 10;
      if (Math.random() < 0.3) FX.glowAt(p.render, [4, 0.6, 0.1], 0.12, 0.1);
    }
  }
}

// --- fire dispatch ---
function tryFire(dt) {
  const w = W[arsenal.current], s = arsenal.state[w.id];
  if (arsenal.switching > 0 || arsenal.melee > 0) return;
  const P = G.player;
  if (P.sprinting && !w.heavy) return;

  // minigun spin
  if (w.spin) {
    arsenal.spin = clamp(arsenal.spin + (arsenal.triggerHeld ? dt / w.spin : -dt / (w.spin * 1.5)), 0, 1);
    A.loopSet('spin', arsenal.spin > 0.01, arsenal.spin);
    if (arsenal.spin < 1) return;
  }
  // railgun charge
  if (w.kind === 'charge') {
    if (arsenal.reloading > 0) return;
    if (arsenal.triggerHeld && arsenal.cooldown <= 0 && (s.mag > 0 || G.cheats.ammo)) {
      const prev = arsenal.charge;
      arsenal.charge = Math.min(1, arsenal.charge + dt / (w.chargeTime * (G.perks?.reloadMul || 1)));
      if (Math.floor(prev * 8) !== Math.floor(arsenal.charge * 8)) A.sfxCharge(arsenal.charge);
      return;
    }
    if (!arsenal.triggerHeld && arsenal.charge > 0.12) { fireRail(w, arsenal.charge); arsenal.charge = 0; }
    else if (!arsenal.triggerHeld) arsenal.charge = Math.max(0, arsenal.charge - dt * 3);
    return;
  }
  if (w.kind === 'cone') {
    const firing = arsenal.triggerHeld && arsenal.reloading <= 0 && (s.mag > 0 || G.cheats.ammo);
    A.loopSet(w.id === 'flame' ? 'flame' : 'cryo', firing);
    if (!firing) { if (arsenal.triggerPressed && s.mag <= 0) { A.sfxDry(); startReload(); } return; }
    arsenal.flameTick -= dt;
    while (arsenal.flameTick <= 0) {
      arsenal.flameTick += 1 / w.tick;
      if (!consume(w)) break;
      fireCone(w);
    }
    return;
  }

  if (arsenal.cooldown > 0 || arsenal.reloading > 0) return;
  const want = w.auto ? arsenal.triggerHeld : arsenal.triggerPressed;
  if (!want) return;
  if (w.id === 'plasma' && arsenal.overheated > 0) { if (arsenal.triggerPressed) A.sfxDry(); return; }
  if (s.mag <= 0 && !G.cheats.ammo) { if (arsenal.triggerPressed) A.sfxDry(); startReload(); return; }
  consume(w);
  arsenal.cooldown += 60 / stat(w, 'rpm');
  if (arsenal.cooldown < 0) arsenal.cooldown = 60 / stat(w, 'rpm');
  G.stats.shots++;
  const dmg = stat(w, 'dmg') * (G.cheats.onehit ? 100 : 1);

  if (w.kind === 'hitscan') {
    const n = w.pellets || 1;
    for (let i = 0; i < n; i++) fireRay(w, aimDir(_d, spreadNow(w)), dmg, { tracerChance: n > 1 ? 0.6 : w.id === 'minigun' ? 0.6 : 1, tw: w.id === 'sniper' ? 0.04 : 0.02, tl: w.id === 'sniper' ? 0.25 : 0.05, decal: n > 1 ? 0.1 : 0.14, sparks: n > 1 ? 2 : 5 });
    muzzleFx(w, w.id === 'shotgun' ? 1.8 : w.id === 'sniper' ? 2 : w.id === 'pistol' ? 0.9 : 1.1);
    if (w.pump) arsenal.pumpT = 0.55;
    if (w.bolt) arsenal.pumpT = 0.9;
    // shell eject
    const ej = muzzleWorld(new THREE.Vector3()); ej.addScaledVector(G.camera.getWorldDirection(_v), -0.4);
    FX.glowAt(ej, [1.4, 1.0, 0.4], 0.03, 0.4, new THREE.Vector3(rand(1, 2), rand(1.5, 3), rand(-0.5, 0.5)).applyQuaternion(G.camera.quaternion), 12, 0);
  } else if (w.kind === 'projectile') {
    spawnProjectile(w, aimDir(_d, spreadNow(w)), { dmg });
    muzzleFx(w, w.proj === 'plasma' ? 0.8 : 1.6);
    if (w.heatPer) { arsenal.heat += w.heatPer; if (arsenal.heat >= 1) { arsenal.heat = 1; arsenal.overheated = 1.8; A.sfxOverheat(); } }
    if (w.proj === 'rocket') FX.puff(muzzleWorld(new THREE.Vector3()), 6, [0.4, 0.4, 0.42], 0.5, 1, 1.5, 0.5);
  } else if (w.kind === 'chain') {
    fireChain(w, dmg);
    muzzleFx(w, 0.8);
  }
  kick(w);
  A.sfxShot(w.snd); G.onFire && G.onFire(w);
  G.player.noise = 1;
}

function fireRail(w, charge) {
  if (!consume(w)) return;
  arsenal.cooldown = 60 / stat(w, 'rpm');
  G.stats.shots++;
  const dmg = stat(w, 'dmg') * (0.3 + 0.7 * charge) * (G.cheats.onehit ? 100 : 1);
  const dir = aimDir(_d, 0).clone();
  const o = G.camera.position.clone();
  const t = raycastWorld(o, dir, 400, hit);
  const end = hit.hit ? t : 400;
  const hits = G.enemies.raycastAll(o, dir, end, 0.15);
  for (const h of hits) G.enemies.damage(h.e, dmg, { head: h.head, part: h.part, type: 'rail', point: o.clone().addScaledVector(dir, h.t), dir, knock: 12 * charge });
  const mz = muzzleWorld(new THREE.Vector3()), ep = o.clone().addScaledVector(dir, end);
  FX.tracer(mz, ep, 0x60c0ff, 0.09 * (0.4 + charge), 0.5, 5);
  FX.tracer(mz, ep, 0xffffff, 0.025, 0.25, 4);
  // spiral
  const side = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(side, dir);
  for (let i = 0; i < Math.min(end, 80) * 4; i++) {
    const s = i * 0.25, a = s * 2.2;
    const p = mz.clone().addScaledVector(dir, s).addScaledVector(side, Math.cos(a) * 0.15).addScaledVector(up, Math.sin(a) * 0.15);
    FX.glowAt(p, [0.6, 1.6, 4], 0.12, rand(0.4, 0.8), new THREE.Vector3(rand(-0.2, 0.2), rand(0, 0.3), rand(-0.2, 0.2)));
  }
  if (hit.hit) { FX.decal(hit.point, hit.normal, 0.45, true); FX.sparks(hit.point, 30, [1, 2.5, 6], 10, hit.normal, 0.07, 0.6); FX.flash(hit.point, 0x60c0ff, 12, 8, 0.2); }
  muzzleFx(w, 2.2);
  kick(w, 0.6 + charge);
  A.sfxShot('rail'); G.onFire && G.onFire(w);
  G.player.noise = 1;
}

function fireCone(w) {
  const cam = G.camera, dir = cam.getWorldDirection(_d).clone();
  const mz = muzzleWorld(new THREE.Vector3());
  const dmg = stat(w, 'dmg') * (G.cheats.onehit ? 100 : 1);
  // particles
  for (let i = 0; i < 4; i++) {
    const v = dir.clone().add(new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(w.cone * 0.7)).normalize().multiplyScalar(w.range * rand(1.2, 1.8));
    if (w.type === 'fire') FX.glowAt(mz, [rand(3, 5), rand(1, 2), 0.3], rand(0.15, 0.3), rand(0.4, 0.6), v, -3, 1.5, 2.2);
    else FX.glowAt(mz, [1.2, 2.4, 3.2], rand(0.12, 0.25), rand(0.5, 0.8), v, 0, 1.6, 1.8);
  }
  if (w.type === 'fire' && Math.random() < 0.3) FX.puff(mz.clone().addScaledVector(dir, 3), 1, [0.12, 0.1, 0.1], 0.6, 1, 1.4, 0.35);
  if (w.type === 'cryo' && Math.random() < 0.3) FX.puff(mz.clone().addScaledVector(dir, 2), 1, [0.7, 0.85, 0.95], 0.5, 0.8, 1, 0.25);
  if (Math.random() < 0.2) FX.flash(mz.clone().addScaledVector(dir, 2), w.color, 6, 8, 0.08);
  G.enemies.coneDamage(cam.position, dir, w.range, w.cone, dmg, { type: w.type, weapon: w.id, burn: w.burn, chill: w.chill });
  G.player.noise = 1;
  arsenal.recoilZ = Math.min(arsenal.recoilZ + 0.004, 0.02);
}

function fireChain(w, dmg) {
  const o = G.camera.position.clone(), dir = aimDir(_d, 0.01).clone();
  const mz = muzzleWorld(new THREE.Vector3());
  // find first target: aim-assist cone
  const first = G.enemies.bestInCone(o, dir, w.range, 0.12);
  if (!first) {
    const t = raycastWorld(o, dir, w.range, hit);
    const end = o.clone().addScaledVector(dir, hit.hit ? t : w.range);
    FX.bolt(mz, end, w.color, 0.03, 0.1, 10, 0.6);
    if (hit.hit) FX.sparks(hit.point, 10, [2.5, 1.5, 5], 6, hit.normal, 0.05, 0.4);
    return;
  }
  const struck = new Set(); let cur = first, from = mz, d = dmg;
  for (let i = 0; i <= w.chains + (G.perks?.chains || 0) && cur; i++) {
    struck.add(cur);
    FX.bolt(from, cur.center, w.color, 0.035, 0.14, 8, 0.7);
    FX.bolt(from, cur.center, 0xffffff, 0.012, 0.08, 6, 0.4);
    G.enemies.damage(cur, d, { type: 'shock', point: cur.center.clone(), dir, knock: 1, stun: 0.18 });
    FX.sparks(cur.center, 8, [2.5, 1.5, 5], 5, null, 0.05, 0.3);
    from = cur.center.clone(); d *= 0.82;
    cur = G.enemies.nearest(from, w.chainR, struck);
  }
}

// --- melee & grenades ---
export function melee() {
  if (arsenal.melee > 0 || arsenal.switching > 0) return;
  arsenal.melee = 0.45; arsenal.reloading = 0;
  const hitE = G.enemies.bestInCone(G.camera.position, G.camera.getWorldDirection(_d), 2.6, 0.6);
  A.sfxMelee(!!hitE);
  if (hitE) {
    const dmg = 75 * (G.perks?.meleeMul || 1) * (G.cheats.onehit ? 100 : 1);
    G.enemies.damage(hitE, dmg, { type: 'melee', point: hitE.center.clone(), dir: _d.clone(), knock: 14 });
    G.addShake(0.35); G.hitstop = 0.05;
  }
}
export function throwGrenade() {
  if (arsenal.grenadeCd > 0 || (arsenal.grenades <= 0 && !G.cheats.ammo)) return;
  if (!G.cheats.ammo) arsenal.grenades--;
  arsenal.grenadeCd = 0.8;
  const fw = { proj: 'frag', speed: 20, splash: 160, splashR: 6, color: 0xff7a2a, type: 'explosive', id: 'frag' };
  spawnProjectile(fw, G.camera.getWorldDirection(new THREE.Vector3()), { lob: 5, dmg: 30, splash: 160 });
  A.sfxSwitch();
}

// --- per-frame ---
let bobT = 0, swayX = 0, swayY = 0;
export function updateWeapons(dt, input) {
  const w = W[arsenal.current], s = arsenal.state[w.id], b = arsenal.models[w.id], P = G.player;
  arsenal.cooldown = Math.max(-0.02, arsenal.cooldown - dt);
  arsenal.switching = Math.max(0, arsenal.switching - dt);
  arsenal.melee = Math.max(0, arsenal.melee - dt);
  arsenal.grenadeCd = Math.max(0, arsenal.grenadeCd - dt);
  arsenal.pumpT = Math.max(0, arsenal.pumpT - dt);
  arsenal.spreadBloom = Math.max(0, arsenal.spreadBloom - dt * 3);
  if (arsenal.overheated > 0) { arsenal.overheated -= dt; arsenal.heat = Math.max(0, arsenal.heat - dt * 0.6); }
  else arsenal.heat = Math.max(0, arsenal.heat - dt * (arsenal.triggerHeld && w.id === 'plasma' ? 0.15 : 0.5));

  arsenal.triggerHeld = input.fire; arsenal.triggerPressed = input.firePressed; arsenal.adsHeld = input.ads;
  if (arsenal.reloading > 0) {
    arsenal.reloading -= dt;
    if (w.shellReload && arsenal.triggerPressed && s.mag > 0) { arsenal.reloading = 0; arsenal.pumpT = PUMP_T; }
    else if (arsenal.reloading <= 0) finishReload();
  }
  if (s.mag <= 0 && arsenal.reloading <= 0 && !G.cheats.ammo && s.reserve > 0 && arsenal.cooldown <= 0 && w.kind !== 'cone') startReload();
  if (G.cheats.ammo) { s.mag = stat(w, 'mag'); arsenal.grenades = Math.max(arsenal.grenades, 3); if (w.id === 'plasma') { arsenal.heat = 0; arsenal.overheated = 0; } }

  if (G.state === 'playing') tryFire(dt);
  if (w.kind !== 'cone') A.loopSet('flame', false);
  if (!w.spin) A.loopSet('spin', false);
  updateProjectiles(dt);

  // ADS
  const canAds = input.ads && arsenal.reloading <= 0 && !P.sprinting && arsenal.switching <= 0;
  arsenal.ads = damp(arsenal.ads, canAds ? 1 : 0, 14, dt);

  // laser for rocket
  if (w.id === 'rocket' && input.ads) {
    const o = G.camera.position, d = G.camera.getWorldDirection(_d);
    const t = raycastWorld(o, d, 200, hit);
    const eh = G.enemies.raycastAll(o, d, hit.hit ? t : 200)[0];
    laserDot.position.copy(o).addScaledVector(d, eh ? eh.t : (hit.hit ? t : 200)); laserDot.visible = true;
  } else laserDot.visible = false;

  // ---------- viewmodel animation ----------
  const speed = Math.hypot(P.vel.x, P.vel.z);
  bobT += dt * (P.grounded ? speed * 1.25 : 0);
  const bobAmt = (1 - arsenal.ads * 0.85) * Math.min(1, speed / 6) * (P.grounded ? 1 : 0.2);
  swayX = damp(swayX, -input.mdx * 0.0009, 10, dt); swayY = damp(swayY, input.mdy * 0.0009, 10, dt);
  arsenal.recoilZ = damp(arsenal.recoilZ, 0, 16, dt); arsenal.recoilRot = damp(arsenal.recoilRot, 0, 12, dt);
  const hip = b.hip, ads = b.ads, k = arsenal.ads;
  let x = lerp(hip[0], ads[0], k), y = lerp(hip[1], ads[1], k), z = lerp(hip[2], ads[2], k);
  x += Math.cos(bobT) * 0.012 * bobAmt + swayX * (1 - k * 0.7);
  y += -Math.abs(Math.sin(bobT)) * 0.012 * bobAmt + swayY * (1 - k * 0.7) + Math.sin(G.time * 1.6) * 0.002 * (1 - k);
  z += arsenal.recoilZ * (w.heavy ? 0.5 : 1);
  let rx = arsenal.recoilRot, ry = swayX * 2, rz = swayX * 3;
  if (P.sprinting && !w.heavy) { x -= 0.05; y -= 0.04; rz += 0.5; ry += 0.45; rx -= 0.15; }
  if (P.sliding) { rz += 0.25; y -= 0.02; }
  y -= Math.min(0.06, Math.max(-0.04, P.vel.y * -0.004));
  // reload animation
  const shells = !!w.shellReload && !!b.p.handL;
  shellHold = damp(shellHold, shells && arsenal.reloading > 0 ? 1 : 0, arsenal.reloading > 0 ? 13 : 20, dt);
  if (shells) {
    const h = shellHold, t = arsenal.reloading > 0 ? 1 - arsenal.reloading / arsenal.reloadTotal : 1, nudge = arsenal.reloading > 0 && shellFed ? Math.max(0, 1 - t / 0.25) : 0;
    x -= h * 0.05; y += h * 0.015; rx += h * 0.16 + nudge * h * 0.025; ry -= h * 0.3; rz -= h * 0.32; z -= nudge * h * 0.006;
    if (arsenal.reloading <= 0) shellFed = false;
  } else if (arsenal.reloading > 0) {
    const t = 1 - arsenal.reloading / arsenal.reloadTotal, e = Math.sin(t * Math.PI);
    y -= e * 0.09; rx -= e * 0.5; rz += e * 0.35;
    if (b.p.mag) b.p.mag.position.y = b.p.mag.userData.y0 - (t < 0.5 ? t * 0.3 : (1 - t) * 0.3);
    if (b.p.drum) b.p.drum.rotation.z += dt * 6;
  } else if (b.p.mag && b.p.mag.userData.y0 !== undefined) b.p.mag.position.y = b.p.mag.userData.y0;
  // hands: the left one fetches magazines, feeds shells and works the pump; the right one works the bolt
  if (b.p.handL) {
    const L = b.p.handL, p0 = L.userData.p0; let e = 0;
    if (arsenal.reloading > 0) { const t = 1 - arsenal.reloading / arsenal.reloadTotal; e = shells ? 0 : 1; e *= smooth01(t / 0.18) * smooth01((1 - t) / 0.22); }
    const pump = b.p.pump ? pumpPose(b, arsenal.pumpT) : 0;
    L.position.set(p0.x - e * 0.05, p0.y - e * 0.17, p0.z + e * 0.1 + pump); L.rotation.set(-e * 0.35, 0, e * 0.4);
    if (shells) { if (shellHold > 0.004) { shellPose(b, shellHold, arsenal.reloading > 0 ? 1 - arsenal.reloading / arsenal.reloadTotal : 1); L.position.z += pump; } else if (L.userData.shell) L.userData.shell.visible = false; }
  }
  if (b.p.boltH) { boltPose(b, arsenal.pumpT); if (arsenal.pumpT > 0) rz += Math.sin((1 - arsenal.pumpT / BOLT_T) * Math.PI) * 0.08; }
  // switch
  if (arsenal.switching > 0) { const e = arsenal.switching / 0.35; y -= e * e * 0.3; rx -= e * 0.8; }
  // melee
  if (arsenal.melee > 0) { const t = 1 - arsenal.melee / 0.45, e = Math.sin(t * Math.PI); x -= e * 0.18; z -= e * 0.18; ry += e * 0.9; rz -= e * 0.4; }
  // pump/bolt
  if (b.p.pump) pumpPose(b, arsenal.pumpT);
  if (b.p.bolt) { const e = arsenal.pumpT > 0 ? Math.sin((1 - arsenal.pumpT / 0.9) * Math.PI) : 0; b.p.bolt.position.z = 0.04 + e * 0.08; rz += e * 0.15; }
  if (b.p.slide) b.p.slide.position.z = (b.p.slide.userData.z0 ?? -0.06) + Math.max(0, arsenal.cooldown) * 0.4;
  if (b.p.barrels) b.p.barrels.rotation.z += dt * arsenal.spin * 50;
  if (b.p.heat) b.p.heat.material.color.setRGB(arsenal.spin * 3, arsenal.spin * 0.6, 0);
  if (b.p.coils) b.p.coils.forEach((c, i) => { c.material.color.setRGB(0.3 + arsenal.heat * 4, 3 - arsenal.heat * 2.5, 0.9 - arsenal.heat * 0.8); c.scale.setScalar(1 + Math.sin(G.time * 10 + i) * 0.05); });
  if (b.p.vents) b.p.vents.forEach(v => v.material.color.setRGB(arsenal.heat * 5, arsenal.heat * 0.8, 0));
  if (b.p.core) { const c = 0.5 + arsenal.charge * 5; b.p.core.material.color.setRGB(0.25 * c, 0.7 * c, 1.6 * c); b.p.rings.forEach((r, i) => { r.material.color.setRGB(0.25 * c, 0.7 * c, 1.6 * c); r.rotation.z += dt * (1 + arsenal.charge * 20); }); x += rand(-1, 1) * arsenal.charge * 0.002; }
  if (b.p.pilot) { b.p.pilot.scale.setScalar(rand(0.8, 1.3)); }
  if (b.p.orb) { b.p.orb.scale.setScalar(1 + Math.sin(G.time * 20) * 0.1); if (Math.random() < dt * 8) FX.bolt(muzzleWorld(new THREE.Vector3()), muzzleWorld(new THREE.Vector3()).add(new THREE.Vector3(rand(-0.1, 0.1), rand(-0.1, 0.1), rand(-0.1, 0.1))), 0xb080ff, 0.006, 0.05, 3, 0.03); }
  if (b.p.tanks) b.p.tanks.forEach(t => t.material.color.setRGB(0.6 + Math.sin(G.time * 3) * 0.2, 1.8, 2.2));
  if (w.scope && k > 0.85) { b.g.visible = false; } else b.g.visible = true;
  b.g.position.set(x, y, z); b.g.rotation.set(rx, ry, rz);

  if (muzzleFlash.visible) { muzzleFlash.userData.t -= dt; if (muzzleFlash.userData.t <= 0) { muzzleFlash.visible = false; muzzleLight.intensity = 0; } }
}

export function clearProjectiles() { for (const p of projectiles) G.scene.remove(p.mesh); projectiles.length = 0; }
