// Arsenal: definitions, procedural viewmodels, firing (hitscan, pellets, projectiles, beams, cones, chains), melee & grenades.
import { G, THREE, rand, clamp, lerp, damp, raycastWorld, makeHit, raySphere } from './core.js';
import * as A from './audio.js';
import * as FX from './fx.js';
import { ASSETS } from './assets.js';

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
let M;
function mats() {
  if (M) return M;
  const std = (o) => new THREE.MeshStandardMaterial(o);
  M = {
    metal: std({ color: 0x24272d, metalness: 0.85, roughness: 0.42 }),
    steel: std({ color: 0x6a717c, metalness: 1, roughness: 0.3 }),
    poly: std({ color: 0x16181d, metalness: 0.15, roughness: 0.62 }),
    tan: std({ color: 0x6d5c47, metalness: 0.1, roughness: 0.7 }),
    olive: std({ color: 0x3f4a33, metalness: 0.2, roughness: 0.6 }),
    copper: std({ color: 0xb8673a, metalness: 1, roughness: 0.3 }),
    red: std({ color: 0x8a1a1a, metalness: 0.3, roughness: 0.5 }),
    glass: std({ color: 0x0a1020, metalness: 1, roughness: 0.05 }),
  };
  // remaster: scanned steel micro-detail on every gun surface
  const T = ASSETS.tex.metal_plate_02;
  if (T) for (const k of ['metal', 'steel', 'olive', 'tan', 'poly', 'copper', 'red']) {
    const m = M[k], n = T.normal.clone(), r = T.arm.clone();
    n.repeat.set(0.45, 0.45); r.repeat.set(0.45, 0.45); n.needsUpdate = r.needsUpdate = true;
    m.normalMap = n; m.normalScale = new THREE.Vector2(0.55, 0.55); m.roughnessMap = r; m.roughness = Math.min(1, m.roughness + 0.25); m.needsUpdate = true;
  }
  return M;
}
const glowMat = (hex, k = 3) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k) });

function box(g, w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m;
}
function cyl(g, r1, r2, len, mat, x, y, z, seg = 16, axis = 'z') {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, len, seg), mat);
  if (axis === 'z') m.rotation.x = Math.PI / 2; else if (axis === 'x') m.rotation.z = Math.PI / 2;
  m.position.set(x, y, z); g.add(m); return m;
}
function torus(g, r, t, mat, x, y, z) { const m = new THREE.Mesh(new THREE.TorusGeometry(r, t, 8, 24), mat); m.position.set(x, y, z); g.add(m); return m; }

// ---------------- viewmodels ----------------
const BUILD = {
  pistol(m) {
    const g = new THREE.Group(), p = {};
    p.slide = box(g, 0.04, 0.045, 0.21, m.metal, 0, 0.035, -0.06);
    box(g, 0.036, 0.03, 0.17, m.poly, 0, 0.0, -0.05);
    box(g, 0.034, 0.11, 0.05, m.poly, 0, -0.06, 0.02, 0.25);
    box(g, 0.012, 0.03, 0.02, m.poly, 0, -0.025, -0.03);
    cyl(g, 0.008, 0.008, 0.03, m.steel, 0, 0.035, -0.18);
    box(g, 0.006, 0.006, 0.006, glowMat(0x40ff80, 4), 0.01, 0.06, 0.03); box(g, 0.006, 0.006, 0.006, glowMat(0x40ff80, 4), -0.01, 0.06, 0.03);
    box(g, 0.006, 0.008, 0.006, glowMat(0x40ff80, 4), 0, 0.062, -0.15);
    box(g, 0.041, 0.006, 0.12, glowMat(0xffaa30, 2), 0, 0.02, -0.08);
    return { g, p, muzzle: new THREE.Vector3(0, 0.035, -0.2), hip: [0.17, -0.17, -0.38], ads: [0, -0.1, -0.3] };
  },
  smg(m) {
    const g = new THREE.Group(), p = {};
    box(g, 0.05, 0.07, 0.28, m.metal, 0, 0.02, -0.08);
    box(g, 0.052, 0.02, 0.2, m.poly, 0, 0.065, -0.08);
    p.mag = box(g, 0.03, 0.16, 0.04, m.poly, 0, -0.08, -0.13, -0.12);
    box(g, 0.035, 0.1, 0.045, m.poly, 0, -0.06, 0.02, 0.3);
    cyl(g, 0.022, 0.022, 0.14, m.poly, 0, 0.025, -0.29);
    cyl(g, 0.014, 0.014, 0.18, m.steel, 0, 0.0, 0.14, 8); cyl(g, 0.014, 0.014, 0.18, m.steel, 0, 0.05, 0.14, 8);
    box(g, 0.02, 0.07, 0.02, m.metal, 0, 0.025, 0.23);
    box(g, 0.053, 0.008, 0.16, glowMat(0xffd020, 2.5), 0, 0.03, -0.08);
    box(g, 0.03, 0.03, 0.05, m.metal, 0, 0.09, -0.06); box(g, 0.008, 0.008, 0.003, glowMat(0xff3030, 3), 0, 0.093, -0.035);
    return { g, p, muzzle: new THREE.Vector3(0, 0.025, -0.37), hip: [0.17, -0.17, -0.36], ads: [0, -0.12, -0.28] };
  },
  rifle(m) {
    const g = new THREE.Group(), p = {};
    box(g, 0.055, 0.08, 0.34, m.metal, 0, 0.02, -0.06);
    box(g, 0.06, 0.07, 0.24, m.olive, 0, 0.02, -0.33);
    for (let i = 0; i < 5; i++) box(g, 0.062, 0.012, 0.025, m.poly, 0, 0.04, -0.25 - i * 0.04);
    cyl(g, 0.011, 0.011, 0.2, m.steel, 0, 0.02, -0.55, 10);
    cyl(g, 0.018, 0.018, 0.05, m.metal, 0, 0.02, -0.65, 10);
    p.mag = box(g, 0.035, 0.15, 0.06, m.poly, 0, -0.09, -0.12, -0.25);
    box(g, 0.04, 0.11, 0.05, m.poly, 0, -0.07, 0.03, 0.3);
    box(g, 0.05, 0.08, 0.2, m.olive, 0, 0.0, 0.2);
    cyl(g, 0.024, 0.024, 0.14, m.metal, 0, 0.1, -0.06);
    cyl(g, 0.02, 0.02, 0.005, glowMat(0xff2040, 3), 0, 0.1, -0.135);
    box(g, 0.02, 0.03, 0.03, m.metal, 0, 0.075, -0.06);
    box(g, 0.061, 0.006, 0.2, glowMat(0x30e0ff, 2.5), 0, -0.012, -0.33);
    return { g, p, muzzle: new THREE.Vector3(0, 0.02, -0.68), hip: [0.18, -0.18, -0.38], ads: [0, -0.1, -0.27] };
  },
  shotgun(m) {
    const g = new THREE.Group(), p = {};
    box(g, 0.06, 0.08, 0.26, m.metal, 0, 0.02, -0.03);
    cyl(g, 0.02, 0.02, 0.56, m.metal, 0, 0.045, -0.4, 12);
    cyl(g, 0.017, 0.017, 0.46, m.steel, 0, 0.0, -0.36, 12);
    p.pump = box(g, 0.065, 0.06, 0.16, m.tan, 0, 0.0, -0.36);
    for (let i = 0; i < 4; i++) box(g, 0.067, 0.008, 0.01, m.poly, 0, 0.0, -0.3 - i * 0.04);
    box(g, 0.045, 0.11, 0.05, m.tan, 0, -0.06, 0.08, 0.35);
    box(g, 0.05, 0.075, 0.24, m.tan, 0, -0.01, 0.24, 0.05);
    for (let i = 0; i < 4; i++) cyl(g, 0.009, 0.009, 0.04, glowMat(0xff5020, 1.6), 0.036, 0.03 - i * 0.0, -0.02 + i * 0.045, 8, 'y');
    box(g, 0.008, 0.012, 0.008, glowMat(0xffa020, 4), 0, 0.07, -0.66);
    return { g, p, muzzle: new THREE.Vector3(0, 0.045, -0.7), hip: [0.18, -0.19, -0.36], ads: [0, -0.115, -0.28] };
  },
  sniper(m) {
    const g = new THREE.Group(), p = {};
    box(g, 0.055, 0.08, 0.4, m.metal, 0, 0.02, -0.06);
    cyl(g, 0.014, 0.016, 0.62, m.metal, 0, 0.03, -0.56, 12);
    cyl(g, 0.026, 0.026, 0.12, m.metal, 0, 0.03, -0.9, 10);
    for (let i = 0; i < 4; i++) box(g, 0.054, 0.004, 0.02, m.poly, 0, 0.03, -0.86 - i * 0.025);
    cyl(g, 0.032, 0.032, 0.28, m.poly, 0, 0.115, -0.08, 16);
    cyl(g, 0.04, 0.032, 0.06, m.poly, 0, 0.115, -0.24, 16); cyl(g, 0.038, 0.032, 0.05, m.poly, 0, 0.115, 0.08, 16);
    cyl(g, 0.034, 0.034, 0.004, glowMat(0x2080ff, 2), 0, 0.115, -0.272, 16);
    box(g, 0.02, 0.04, 0.03, m.metal, 0, 0.07, -0.0); box(g, 0.02, 0.04, 0.03, m.metal, 0, 0.07, -0.16);
    p.bolt = cyl(g, 0.008, 0.008, 0.07, m.steel, 0.04, 0.04, 0.04, 8, 'x');
    p.mag = box(g, 0.04, 0.08, 0.07, m.poly, 0, -0.05, -0.05);
    box(g, 0.04, 0.11, 0.05, m.poly, 0, -0.07, 0.1, 0.3);
    box(g, 0.05, 0.09, 0.26, m.tan, 0, -0.01, 0.28); box(g, 0.04, 0.03, 0.12, m.tan, 0, 0.05, 0.26);
    box(g, 0.056, 0.005, 0.3, glowMat(0x30a0ff, 2.5), 0, -0.02, -0.1);
    return { g, p, muzzle: new THREE.Vector3(0, 0.03, -0.97), hip: [0.18, -0.19, -0.38], ads: [0, -0.115, -0.2] };
  },
  plasma(m) {
    const g = new THREE.Group(), p = {};
    box(g, 0.08, 0.1, 0.36, m.poly, 0, 0.02, -0.06);
    box(g, 0.07, 0.03, 0.3, m.steel, 0, 0.085, -0.08);
    cyl(g, 0.03, 0.04, 0.3, m.metal, 0, 0.02, -0.36, 16);
    p.coils = [];
    for (let i = 0; i < 4; i++) { const t = torus(g, 0.045, 0.008, glowMat(0x50ff90, 3), 0, 0.02, -0.28 - i * 0.06); p.coils.push(t); }
    p.cell = cyl(g, 0.025, 0.025, 0.12, glowMat(0x50ff90, 2.5), 0, -0.06, -0.08, 12, 'z');
    box(g, 0.04, 0.11, 0.05, m.poly, 0, -0.07, 0.04, 0.3);
    p.vents = [];
    for (let i = 0; i < 3; i++) { const v = box(g, 0.085, 0.01, 0.04, glowMat(0xff3010, 0.0), 0, 0.05, 0.02 - i * 0.06); p.vents.push(v); }
    box(g, 0.06, 0.07, 0.15, m.poly, 0, 0.0, 0.2);
    return { g, p, muzzle: new THREE.Vector3(0, 0.02, -0.53), hip: [0.18, -0.19, -0.4], ads: [0, -0.14, -0.3] };
  },
  rocket(m) {
    const g = new THREE.Group(), p = {};
    cyl(g, 0.075, 0.075, 0.9, m.olive, 0, 0.05, -0.15, 20);
    cyl(g, 0.085, 0.085, 0.08, m.metal, 0, 0.05, -0.6, 20); cyl(g, 0.085, 0.085, 0.08, m.metal, 0, 0.05, 0.28, 20);
    p.head = cyl(g, 0.0, 0.05, 0.12, m.red, 0, 0.05, -0.62, 12);
    p.head.rotation.x = -Math.PI / 2;
    box(g, 0.04, 0.12, 0.05, m.poly, 0, -0.07, -0.05, 0.25); box(g, 0.04, 0.1, 0.05, m.poly, 0, -0.06, -0.3, 0.1);
    box(g, 0.05, 0.06, 0.12, m.metal, -0.09, 0.09, -0.15);
    box(g, 0.003, 0.03, 0.03, glowMat(0xff2020, 4), -0.09, 0.1, -0.21);
    p.laser = box(g, 0.015, 0.015, 0.05, glowMat(0xff2020, 2), 0.08, 0.02, -0.4);
    for (let i = 0; i < 3; i++) box(g, 0.152, 0.01, 0.02, glowMat(0xffa020, 2), 0, 0.05, -0.45 + i * 0.3);
    return { g, p, muzzle: new THREE.Vector3(0, 0.05, -0.66), hip: [0.2, -0.17, -0.35], ads: [0.05, -0.15, -0.28] };
  },
  launcher(m) {
    const g = new THREE.Group(), p = {};
    p.drum = new THREE.Group(); g.add(p.drum); p.drum.position.set(0, 0.0, -0.12);
    cyl(p.drum, 0.075, 0.075, 0.16, m.metal, 0, 0, 0, 6);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; cyl(p.drum, 0.022, 0.022, 0.165, glowMat(0xffa030, 1.2), Math.cos(a) * 0.045, Math.sin(a) * 0.045, 0, 8); }
    cyl(g, 0.045, 0.045, 0.32, m.metal, 0, 0.04, -0.35, 14);
    cyl(g, 0.05, 0.05, 0.03, m.steel, 0, 0.04, -0.51, 14);
    box(g, 0.05, 0.05, 0.3, m.poly, 0, 0.065, -0.05);
    box(g, 0.04, 0.11, 0.05, m.poly, 0, -0.08, 0.05, 0.3);
    box(g, 0.045, 0.08, 0.05, m.poly, 0, -0.06, -0.33);
    box(g, 0.05, 0.06, 0.2, m.poly, 0, 0.0, 0.2);
    box(g, 0.004, 0.025, 0.004, glowMat(0xffa030, 4), 0, 0.1, -0.15);
    return { g, p, muzzle: new THREE.Vector3(0, 0.04, -0.53), hip: [0.19, -0.18, -0.38], ads: [0, -0.15, -0.3] };
  },
  rail(m) {
    const g = new THREE.Group(), p = {};
    box(g, 0.08, 0.09, 0.32, m.metal, 0, 0.0, 0.0);
    box(g, 0.018, 0.035, 0.62, m.steel, 0.03, 0.03, -0.42); box(g, 0.018, 0.035, 0.62, m.steel, -0.03, 0.03, -0.42);
    p.core = box(g, 0.02, 0.012, 0.6, glowMat(0x40b0ff, 1), 0, 0.03, -0.42);
    p.rings = [];
    for (let i = 0; i < 5; i++) { const r = torus(g, 0.055, 0.01, glowMat(0x40b0ff, 1), 0, 0.03, -0.2 - i * 0.11); p.rings.push(r); }
    box(g, 0.04, 0.11, 0.05, m.poly, 0, -0.08, 0.06, 0.3);
    box(g, 0.06, 0.08, 0.2, m.poly, 0, -0.01, 0.24);
    cyl(g, 0.03, 0.03, 0.14, m.copper, 0, -0.06, -0.08, 12);
    box(g, 0.03, 0.04, 0.12, m.metal, 0, 0.07, -0.02); box(g, 0.02, 0.02, 0.003, glowMat(0x40b0ff, 5), 0, 0.075, -0.081);
    return { g, p, muzzle: new THREE.Vector3(0, 0.03, -0.74), hip: [0.18, -0.18, -0.38], ads: [0, -0.13, -0.28] };
  },
  flame(m) {
    const g = new THREE.Group(), p = {};
    box(g, 0.07, 0.08, 0.3, m.metal, 0, 0.03, -0.05);
    cyl(g, 0.05, 0.05, 0.28, m.red, 0, -0.06, -0.12, 16);
    cyl(g, 0.052, 0.052, 0.02, m.steel, 0, -0.06, -0.02, 16); cyl(g, 0.052, 0.052, 0.02, m.steel, 0, -0.06, -0.22, 16);
    cyl(g, 0.02, 0.03, 0.3, m.metal, 0, 0.03, -0.35, 12);
    cyl(g, 0.035, 0.03, 0.06, m.steel, 0, 0.03, -0.52, 12);
    p.pilot = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), glowMat(0x50a0ff, 4)); p.pilot.position.set(0, 0.0, -0.53); g.add(p.pilot);
    cyl(g, 0.008, 0.008, 0.25, m.copper, 0.04, 0.0, -0.3, 6); cyl(g, 0.008, 0.008, 0.25, m.copper, -0.04, 0.0, -0.3, 6);
    box(g, 0.04, 0.11, 0.05, m.poly, 0, -0.08, 0.08, 0.3);
    box(g, 0.05, 0.07, 0.2, m.poly, 0, 0.0, 0.22);
    box(g, 0.072, 0.008, 0.1, glowMat(0xff6020, 2.5), 0, 0.06, -0.08);
    return { g, p, muzzle: new THREE.Vector3(0, 0.03, -0.56), hip: [0.18, -0.19, -0.38], ads: [0.1, -0.18, -0.36] };
  },
  tesla(m) {
    const g = new THREE.Group(), p = {};
    box(g, 0.07, 0.09, 0.3, m.metal, 0, 0.0, 0.0);
    for (let i = 0; i < 6; i++) torus(g, 0.04, 0.012, m.copper, 0, 0.0, -0.18 - i * 0.025);
    p.orb = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), glowMat(0xb080ff, 3)); p.orb.position.set(0, 0.0, -0.38); g.add(p.orb);
    p.prongs = [];
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + Math.PI / 2; const c = cyl(g, 0.006, 0.01, 0.2, m.steel, Math.cos(a) * 0.05, Math.sin(a) * 0.05, -0.38, 6); p.prongs.push(c); }
    box(g, 0.04, 0.11, 0.05, m.poly, 0, -0.08, 0.06, 0.3);
    box(g, 0.05, 0.07, 0.18, m.poly, 0, -0.01, 0.22);
    cyl(g, 0.02, 0.02, 0.1, glowMat(0xb080ff, 2), 0.045, 0.03, 0.02, 10);
    return { g, p, muzzle: new THREE.Vector3(0, 0.0, -0.4), hip: [0.18, -0.17, -0.38], ads: [0, -0.12, -0.3] };
  },
  cryo(m) {
    const g = new THREE.Group(), p = {};
    box(g, 0.07, 0.08, 0.3, m.steel, 0, 0.03, -0.05);
    p.tanks = [];
    for (const x of [-0.045, 0.045]) { cyl(g, 0.03, 0.03, 0.22, m.metal, x, -0.05, -0.1, 12); p.tanks.push(cyl(g, 0.022, 0.022, 0.16, glowMat(0x9fe8ff, 2), x, -0.05, -0.1, 12)); }
    cyl(g, 0.025, 0.05, 0.16, m.metal, 0, 0.03, -0.32, 16);
    torus(g, 0.05, 0.008, glowMat(0x9fe8ff, 3), 0, 0.03, -0.4);
    box(g, 0.04, 0.11, 0.05, m.poly, 0, -0.08, 0.08, 0.3);
    box(g, 0.05, 0.07, 0.18, m.poly, 0, 0.0, 0.22);
    return { g, p, muzzle: new THREE.Vector3(0, 0.03, -0.42), hip: [0.18, -0.18, -0.38], ads: [0.08, -0.17, -0.36] };
  },
  minigun(m) {
    const g = new THREE.Group(), p = {};
    box(g, 0.13, 0.13, 0.3, m.metal, 0, 0, 0.05);
    p.barrels = new THREE.Group(); p.barrels.position.set(0, 0, -0.1); g.add(p.barrels);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; cyl(p.barrels, 0.012, 0.012, 0.62, m.steel, Math.cos(a) * 0.04, Math.sin(a) * 0.04, -0.3, 8); }
    for (const z of [-0.12, -0.38, -0.58]) cyl(p.barrels, 0.06, 0.06, 0.02, m.metal, 0, 0, z, 16);
    box(g, 0.1, 0.12, 0.16, m.olive, 0.11, -0.04, 0.05);
    box(g, 0.03, 0.03, 0.2, m.poly, 0, 0.11, 0.0); box(g, 0.03, 0.06, 0.03, m.poly, 0, 0.085, 0.09); box(g, 0.03, 0.06, 0.03, m.poly, 0, 0.085, -0.09);
    box(g, 0.04, 0.12, 0.05, m.poly, 0, -0.11, 0.12, 0.3);
    p.heat = box(g, 0.132, 0.01, 0.1, glowMat(0xff4010, 0), 0, 0.066, -0.05);
    return { g, p, muzzle: new THREE.Vector3(0, 0, -0.72), hip: [0.2, -0.22, -0.42], ads: [0.12, -0.2, -0.38] };
  },
};

// ---------------- runtime ----------------
export const arsenal = {
  owned: {}, state: {}, current: 'pistol', last: 'pistol', models: {},
  cooldown: 0, reloading: 0, reloadTotal: 0, switching: 0, ads: 0, recoilZ: 0, recoilRot: 0, spin: 0, charge: 0,
  heat: 0, overheated: 0, triggerHeld: false, triggerPressed: false, adsHeld: false, burstShots: 0, spreadBloom: 0,
  melee: 0, grenades: 2, grenadeCd: 0, flameTick: 0, pumpT: 0,
};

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
    const b = BUILD[w.id](m);
    b.g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    // gloves
    const glove = new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.8, metalness: 0.1 });
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.09), glove); hand.position.set(0, -0.07, 0.04); hand.rotation.x = 0.3; b.g.add(hand);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.4, 10), new THREE.MeshStandardMaterial({ color: 0x2e3326, roughness: 0.85 }));
    arm.rotation.x = Math.PI / 2 - 0.35; arm.position.set(0.02, -0.14, 0.24); b.g.add(arm);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.03, 0.12), new THREE.MeshStandardMaterial({ color: 0x14161a, metalness: 0.4, roughness: 0.5 }));
    pad.position.set(0.02, -0.1, 0.2); pad.rotation.x = -0.35; b.g.add(pad);
    if (b.p.mag) b.p.mag.userData.y0 = b.p.mag.position.y;
    b.hip[2] -= 0.13; b.hip[1] -= 0.015; b.hip[0] += 0.02; b.ads[2] -= 0.05;
    b.g.traverse(o => { if (o.isMesh && o.material.isMeshStandardMaterial) o.material.envMapIntensity = 0.75; });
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
  const vl2 = new THREE.DirectionalLight(0xff7aa0, 0.6); vl2.position.set(2, -0.5, -1); vmScene.add(vl2);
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
    if (s.mag < stat(w, 'mag') && s.reserve > 0 && !arsenal.triggerPressed) { arsenal.reloadTotal = arsenal.reloading = stat(w, 'reload'); return; }
    arsenal.pumpT = 0.4; A.sfxPump();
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
    if (w.shellReload && arsenal.triggerPressed && s.mag > 0) { arsenal.reloading = 0; arsenal.pumpT = 0.3; }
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
  if (arsenal.reloading > 0) {
    const t = 1 - arsenal.reloading / arsenal.reloadTotal, e = Math.sin(t * Math.PI);
    y -= e * 0.09; rx -= e * 0.5; rz += e * 0.35;
    if (b.p.mag) b.p.mag.position.y = b.p.mag.userData.y0 - (t < 0.5 ? t * 0.3 : (1 - t) * 0.3);
    if (b.p.drum) b.p.drum.rotation.z += dt * 6;
  } else if (b.p.mag && b.p.mag.userData.y0 !== undefined) b.p.mag.position.y = b.p.mag.userData.y0;
  // switch
  if (arsenal.switching > 0) { const e = arsenal.switching / 0.35; y -= e * e * 0.3; rx -= e * 0.8; }
  // melee
  if (arsenal.melee > 0) { const t = 1 - arsenal.melee / 0.45, e = Math.sin(t * Math.PI); x -= e * 0.18; z -= e * 0.18; ry += e * 0.9; rz -= e * 0.4; }
  // pump/bolt
  if (b.p.pump) b.p.pump.position.z = -0.36 + Math.sin(clamp(1 - arsenal.pumpT / 0.55, 0, 1) * Math.PI) * 0.09 * (arsenal.pumpT > 0 ? 1 : 0);
  if (b.p.bolt) { const e = arsenal.pumpT > 0 ? Math.sin((1 - arsenal.pumpT / 0.9) * Math.PI) : 0; b.p.bolt.position.z = 0.04 + e * 0.08; rz += e * 0.15; }
  if (b.p.slide) b.p.slide.position.z = -0.06 + Math.max(0, arsenal.cooldown) * 0.4;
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
