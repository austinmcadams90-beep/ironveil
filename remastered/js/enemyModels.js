// Remaster enemy models, built from the four concept-art families:
//   trooper    -> A  slim gunmetal-blue combat android, single red visor, forearm rifle
//   juggernaut -> B  rusty hazard-yellow foundry mech: grille head, cannon arm, claw, steam stacks, rocket pods
//   spitter    -> C  black-chitin biomech with magenta veins, eyeless head, glowing acid sac
//   ripper     -> D  olive four-legged walker drone, red lens cluster, twin blade arms
//   volatile   -> D  small spider bomb with a glowing core
// Models face +Z with their feet at y = 0. Static parts are merged per joint so each enemy costs few draw calls.
import { THREE } from './core.js';
import { pbr } from './assets.js';
import { side, top, rbox, lathe, tube, cyl, sphere, torus, capsule, put, group, hazardTex } from './kit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const STYLE = {
  trooper: { eye: 0xff2030 },
  ripper: { eye: 0xff2a14 },
  volatile: { eye: 0xff7a10 },
  spitter: { eye: 0xff38c8 },
  juggernaut: { eye: 0xff7010 },
};

let HZ; const hazard = () => HZ || (HZ = hazardTex());
const S = (o) => new THREE.MeshStandardMaterial(o);
const tex = (name, rep, o) => pbr(name, rep, o) || S(o);
const plate = (rep) => { const p = pbr('metal_plate_02', rep); return p ? p.normalMap : null; };
const hdr = (hex, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k) });

// Per-enemy material set (body gets the hit-flash, so every enemy needs its own copy).
export function familyMats(typeId, base) {
  const m = { ...base };
  m.metal = S({ color: 0x9aa3ad, metalness: 1, roughness: 0.28 });
  switch (typeId) {
    case 'trooper':
      m.body = S({ color: 0x6a84a6, metalness: 0.72, roughness: 0.36, normalMap: plate(2), normalScale: new THREE.Vector2(0.6, 0.6) });
      m.dark = S({ color: 0x23272e, metalness: 0.7, roughness: 0.42 });
      m.black = S({ color: 0x0c0d10, metalness: 0.4, roughness: 0.55 });
      break;
    case 'ripper': case 'volatile':
      m.body = S({ color: 0x7d8248, metalness: 0.45, roughness: 0.52, normalMap: plate(2), normalScale: new THREE.Vector2(0.7, 0.7) });
      m.dark = S({ color: 0x2b2d25, metalness: 0.65, roughness: 0.5 });
      m.black = S({ color: 0x101112, metalness: 0.4, roughness: 0.55 });
      m.hazard = S({ map: hazard(), metalness: 0.3, roughness: 0.6 });
      break;
    case 'spitter': {
      const r = pbr('rusty_metal_sheet', 2);
      m.body = new THREE.MeshPhysicalMaterial({ color: 0x18141c, metalness: 0.15, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.25, normalMap: r ? r.normalMap : null, normalScale: new THREE.Vector2(0.8, 0.8) });
      m.dark = S({ color: 0x0b090d, metalness: 0.2, roughness: 0.5 });
      m.black = S({ color: 0x2a1f2c, metalness: 0.3, roughness: 0.35 });
      m.vein = hdr(0xff38c8, 2.4);
      m.sac = new THREE.MeshStandardMaterial({ color: 0x501040, emissive: new THREE.Color(0xff38c8), emissiveIntensity: 1.3, roughness: 0.15, transparent: true, opacity: 0.88 });
      break;
    }
    case 'juggernaut': {
      const r = pbr('rusty_metal_sheet', 1.5);
      m.body = S({ color: 0xd9a21c, metalness: 0.35, roughness: 0.62, normalMap: r ? r.normalMap : null, roughnessMap: r ? r.roughnessMap : null, normalScale: new THREE.Vector2(1.3, 1.3) });
      m.dark = tex('rusty_metal_sheet', 1.5, { color: 0xb09080 });
      m.black = S({ color: 0x1b1a19, metalness: 0.8, roughness: 0.5 });
      m.hazard = S({ map: hazard(), metalness: 0.3, roughness: 0.6, normalMap: r ? r.normalMap : null });
      m.copper = S({ color: 0xc0703c, metalness: 1, roughness: 0.32 });
      m.hot = hdr(0xff6a10, 2.2);
      break;
    }
  }
  return m;
}

// ---------------- builders ----------------
const keep = (o) => { o.userData.keep = true; return o; };
// leg made of two tubes (hip -> knee -> foot), with joints; used by the walker drones and the biomech
function tubeLeg(hip, m, knee, foot, r1, r2, upperMat, lowerMat) {
  put(hip, sphere(r1 * 1.5, 10, 8), m.metal);
  put(hip, tube([[0, 0, 0], [knee[0] * 0.55, knee[1] * 0.9, knee[2] * 0.55], knee], r1, 10, 7), upperMat);
  put(hip, sphere(r1 * 1.35, 10, 8), m.dark, ...knee);
  const mid = [(knee[0] + foot[0]) / 2 + (foot[0] - knee[0]) * 0.1, (knee[1] + foot[1]) / 2, (knee[2] + foot[2]) / 2];
  put(hip, tube([knee, mid, foot], r2, 10, 7), lowerMat);
  const tip = put(hip, cyl(r2 * 0.9, 0.004, r2 * 4, 8), m.metal, foot[0], foot[1] - r2 * 1.4, foot[2]);
  return tip;
}

export const MODELS = {
  // ===== A: combat android =====
  trooper(m, P) {
    const g = new THREE.Group();
    P.legs = [];
    for (const s of [-1, 1]) {
      const hip = group(g, s * 0.13, 0.95, 0);
      put(hip, sphere(0.075, 12, 10), m.black);
      put(hip, capsule(0.058, 0.28), m.black, 0, -0.22, 0);
      put(hip, rbox(0.13, 0.32, 0.15, 0.045), m.body, s * 0.006, -0.2, 0.012);
      put(hip, rbox(0.02, 0.18, 0.1, 0.008), m.dark, s * 0.068, -0.2, 0.01);
      const knee = group(hip, 0, -0.45, 0);
      put(knee, sphere(0.058, 12, 10), m.metal);
      put(knee, rbox(0.1, 0.1, 0.07, 0.03), m.body, 0, 0.0, 0.055);
      put(knee, capsule(0.046, 0.3), m.black, 0, -0.22, -0.01);
      put(knee, side([[0.07, -0.05, 0.02], [0.075, -0.3, 0.03], [0.04, -0.4], [-0.05, -0.38], [-0.065, -0.1, 0.03]], 0.115, { r: 0.02, bevel: 0.012 }), m.body);
      put(knee, side([[0.15, -0.445, 0.02], [0.14, -0.5, 0.008], [-0.07, -0.5, 0.008], [-0.085, -0.445, 0.02], [-0.03, -0.405, 0.03], [0.07, -0.415, 0.03]], 0.1, { r: 0.012, bevel: 0.01 }), m.dark);
      P.legs.push({ hip, knee, s });
    }
    put(g, rbox(0.32, 0.14, 0.2, 0.05), m.dark, 0, 0.98, 0);
    const torso = group(g, 0, 0.95, 0); P.torso = torso;
    for (let i = 0; i < 3; i++) put(torso, cyl(0.1 + i * 0.012, 0.11 + i * 0.012, 0.05, 16), m.black, 0, 0.1 + i * 0.058, 0);
    // V-shaped chest shell
    put(torso, side([[0.14, 0.3, 0.05], [0.16, 0.52, 0.06], [0.06, 0.64, 0.04], [-0.12, 0.62, 0.05], [-0.15, 0.36, 0.05], [-0.08, 0.26, 0.04], [0.06, 0.25, 0.04]], 0.4, { r: 0.04, bevel: 0.03, seg: 3 }), m.body);
    put(torso, rbox(0.46, 0.12, 0.24, 0.05), m.body, 0, 0.52, -0.005);
    put(torso, rbox(0.2, 0.16, 0.03, 0.012), m.dark, 0, 0.43, 0.158);
    put(torso, rbox(0.06, 0.012, 0.02, 0.005), m.eye, 0, 0.47, 0.172);
    put(torso, rbox(0.28, 0.3, 0.12, 0.03), m.dark, 0, 0.44, -0.17); // power pack
    for (let i = 0; i < 4; i++) put(torso, rbox(0.22, 0.012, 0.02, 0.005), m.black, 0, 0.34 + i * 0.05, -0.232);
    put(torso, cyl(0.045, 0.055, 0.08, 12), m.black, 0, 0.66, 0);
    const head = group(torso, 0, 0.7, 0); P.head = head;
    const helm = put(head, sphere(0.115, 18, 14), m.body, 0, 0.1, -0.005); helm.scale.set(0.88, 1, 1.05);
    put(head, rbox(0.2, 0.075, 0.07, 0.03), m.dark, 0, 0.1, 0.07);
    put(head, capsule(0.022, 0.12, 'x', 4, 10), m.eye, 0, 0.105, 0.104);
    put(head, rbox(0.13, 0.05, 0.05, 0.02), m.dark, 0, 0.035, 0.07); // jaw
    for (const s of [-1, 1]) put(head, cyl(0.035, 0.035, 0.03, 14, 'x'), m.metal, s * 0.105, 0.09, -0.01);
    put(head, rbox(0.018, 0.06, 0.12, 0.008), m.dark, 0, 0.215, -0.02);
    // arms (pivot at the shoulder, pointing forward to aim)
    P.arms = [];
    for (const s of [-1, 1]) {
      const sh = group(torso, s * 0.29, 0.56, 0); P.arms.push(sh);
      put(sh, sphere(0.065, 12, 10), m.black);
      const pad = put(sh, sphere(0.1, 14, 10), m.body, s * 0.02, 0.03, 0); pad.scale.set(1.05, 0.75, 1.1);
      put(sh, capsule(0.045, 0.18), m.black, 0, -0.13, 0);
      put(sh, rbox(0.09, 0.16, 0.1, 0.03), m.body, 0, -0.13, 0.01);
      put(sh, sphere(0.05, 10, 8), m.metal, 0, -0.27, 0);
      put(sh, capsule(0.042, 0.2), m.black, 0, -0.4, 0);
      put(sh, rbox(0.1, 0.2, 0.105, 0.035), m.body, 0, -0.4, 0.01);
      put(sh, rbox(0.07, 0.08, 0.06, 0.02), m.dark, 0, -0.55, 0.0); // hand
    }
    P.arms[0].rotation.set(-1.15, 0, 0.35); P.arms[1].rotation.set(-1.25, 0, -0.05);
    // forearm rifle on the right arm (on the arm's +z side, which faces up when aiming)
    const gun = group(P.arms[1], 0, -0.42, 0.09); P.gun = gun;
    put(gun, rbox(0.06, 0.3, 0.07, 0.015), m.dark, 0, 0, 0);
    put(gun, rbox(0.04, 0.2, 0.02, 0.008), m.eye, 0, -0.02, 0.04);
    put(gun, cyl(0.018, 0.018, 0.28, 10), m.metal, 0, -0.27, 0.0);
    put(gun, cyl(0.026, 0.026, 0.06, 10), m.dark, 0, -0.39, 0.0);
    P.muzzleObj = keep(group(gun, 0, -0.44, 0));
    return g;
  },

  // ===== B: foundry mech =====
  juggernaut(m, P) {
    const g = new THREE.Group();
    P.legs = [];
    for (const s of [-1, 1]) {
      const hip = group(g, s * 0.44, 1.3, 0);
      put(hip, cyl(0.16, 0.16, 0.24, 16, 'x'), m.dark);
      put(hip, rbox(0.3, 0.6, 0.34, 0.06), m.body, 0, -0.32, 0);
      put(hip, rbox(0.24, 0.28, 0.03, 0.01), m.hazard, 0, -0.3, 0.175);
      put(hip, cyl(0.035, 0.035, 0.45, 8), m.metal, 0, -0.33, -0.2);
      put(hip, cyl(0.05, 0.05, 0.16, 8), m.black, 0, -0.18, -0.2);
      const knee = group(hip, 0, -0.65, 0);
      put(knee, cyl(0.14, 0.14, 0.3, 16, 'x'), m.dark);
      put(knee, rbox(0.3, 0.22, 0.12, 0.05), m.body, 0, 0.02, 0.17);
      put(knee, side([[0.17, -0.02, 0.05], [0.2, -0.38, 0.05], [0.12, -0.54], [-0.14, -0.54], [-0.19, -0.1, 0.05]], 0.3, { r: 0.04, bevel: 0.025 }), m.body);
      put(knee, cyl(0.1, 0.1, 0.34, 14, 'x'), m.dark, 0, -0.56, 0);
      put(knee, side([[0.4, -0.58, 0.04], [0.38, -0.65, 0.02], [-0.24, -0.65, 0.02], [-0.26, -0.58, 0.03], [-0.12, -0.5, 0.04], [0.26, -0.5, 0.04]], 0.44, { r: 0.03, bevel: 0.02 }), m.dark);
      put(knee, rbox(0.4, 0.04, 0.08, 0.015), m.hazard, 0, -0.55, 0.36);
      P.legs.push({ hip, knee, s });
    }
    put(g, rbox(0.78, 0.3, 0.52, 0.08), m.dark, 0, 1.32, 0);
    const torso = group(g, 0, 1.3, 0); P.torso = torso;
    put(torso, cyl(0.32, 0.36, 0.2, 18), m.black, 0, 0.12, 0);
    put(torso, side([[0.42, 0.18, 0.08], [0.52, 0.56, 0.1], [0.4, 1.02, 0.12], [-0.28, 1.1, 0.12], [-0.46, 0.72, 0.1], [-0.36, 0.2, 0.08]], 1.12, { r: 0.08, bevel: 0.05, seg: 2 }), m.body);
    put(torso, rbox(0.74, 0.26, 0.05, 0.02), m.hazard, 0, 0.42, 0.5, [-0.25, 0, 0]);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 5; i++) put(torso, rbox(0.03, 0.04, 0.4, 0.012), m.black, s * 0.575, 0.5 + i * 0.08, -0.03); // side grille
      for (const [y, z] of [[0.25, 0.42], [0.85, 0.34], [0.95, -0.2], [0.3, -0.3]]) put(torso, cyl(0.022, 0.022, 0.02, 8, 'x'), m.metal, s * 0.565, y, z);
    }
    // steam stacks
    for (const s of [-1, 1]) {
      const st = group(torso, s * 0.28, 1.05, -0.34); st.rotation.x = -0.18;
      put(st, cyl(0.075, 0.085, 0.6, 14), m.dark, 0, 0.22, 0);
      for (let i = 0; i < 3; i++) put(st, torus(0.085, 0.014, 'y', 6, 18), m.copper, 0, 0.02 + i * 0.16, 0);
      put(st, cyl(0.09, 0.075, 0.06, 14), m.black, 0, 0.53, 0);
      put(st, cyl(0.055, 0.055, 0.02, 12), m.hot, 0, 0.56, 0);
    }
    // grille head, low between the shoulders
    const head = group(torso, 0, 0.9, 0.42); P.head = head;
    put(head, rbox(0.44, 0.32, 0.36, 0.05), m.body, 0, 0, 0);
    put(head, rbox(0.46, 0.07, 0.38, 0.03), m.dark, 0, 0.17, -0.01);
    put(head, rbox(0.36, 0.12, 0.02, 0.01), m.black, 0, 0.065, 0.178);
    for (const s of [-1, 1]) put(head, rbox(0.09, 0.05, 0.02, 0.012), m.eye, s * 0.1, 0.065, 0.19);
    for (let i = 0; i < 6; i++) put(head, rbox(0.022, 0.14, 0.03, 0.008), m.dark, -0.125 + i * 0.05, -0.07, 0.185);
    // shoulder rocket pods
    P.pods = [];
    for (const s of [-1, 1]) {
      const pod = group(torso, s * 0.7, 1.12, -0.04); P.pods.push(pod);
      put(pod, rbox(0.36, 0.32, 0.52, 0.05), m.body);
      put(pod, rbox(0.37, 0.08, 0.53, 0.02), m.hazard, 0, -0.1, 0);
      for (let i = 0; i < 4; i++) {
        const x = (i % 2 - 0.5) * 0.16, y = (Math.floor(i / 2) - 0.5) * 0.14 + 0.03;
        put(pod, cyl(0.055, 0.055, 0.06, 12, 'z'), m.black, x, y, 0.27);
        put(pod, cyl(0.035, 0.035, 0.01, 10, 'z'), m.eye, x, y, 0.3);
      }
    }
    // arms: shoulder pivots hang down, the forearm is bent forward at the elbow
    P.arms = [];
    for (const s of [-1, 1]) {
      const sh = group(torso, s * 0.8, 0.78, 0.05); P.arms.push(sh);
      put(sh, sphere(0.17, 14, 10), m.dark);
      put(sh, rbox(0.42, 0.26, 0.5, 0.06), m.body, s * 0.04, 0.1, 0);
      put(sh, rbox(0.43, 0.06, 0.51, 0.02), m.hazard, s * 0.04, 0.0, 0);
      put(sh, rbox(0.24, 0.48, 0.26, 0.05), m.body, 0, -0.3, 0);
      put(sh, cyl(0.03, 0.03, 0.4, 8), m.metal, s * 0.1, -0.3, -0.12);
      const el = group(sh, 0, -0.56, 0); el.rotation.x = -1.0;
      put(el, cyl(0.12, 0.12, 0.28, 14, 'x'), m.dark);
      if (s < 0) { // claw
        put(el, rbox(0.3, 0.44, 0.3, 0.06), m.body, 0, -0.26, 0);
        put(el, rbox(0.31, 0.06, 0.31, 0.02), m.hazard, 0, -0.12, 0);
        put(el, cyl(0.12, 0.14, 0.1, 12), m.dark, 0, -0.52, 0);
        for (let i = 0; i < 3; i++) {
          const a = i / 3 * Math.PI * 2 + 0.5, cx = Math.cos(a), cz = Math.sin(a);
          put(el, tube([[cx * 0.09, -0.56, cz * 0.09], [cx * 0.17, -0.68, cz * 0.17], [cx * 0.14, -0.82, cz * 0.14], [cx * 0.06, -0.9, cz * 0.06]], 0.032, 12, 7), m.metal);
        }
      } else { // cannon
        put(el, rbox(0.28, 0.3, 0.3, 0.06), m.body, 0, -0.18, 0);
        put(el, lathe([[0.15, 0], [0.15, 0.12], [0.11, 0.15], [0.11, 0.62], [0.13, 0.64], [0.13, 0.74], [0.075, 0.74], [0.075, 0.5]], 18, 'y'), m.black, 0, -0.3, 0, [Math.PI, 0, 0]);
        for (let i = 0; i < 5; i++) put(el, torus(0.12, 0.016, 'y', 6, 18), m.copper, 0, -0.5 - i * 0.06, 0);
        put(el, torus(0.1, 0.018, 'y', 6, 18), m.hot, 0, -1.035, 0);
        put(el, rbox(0.06, 0.2, 0.06, 0.02), m.hazard, 0, -0.42, 0.13);
        P.muzzleObj = keep(group(el, 0, -1.08, 0));
      }
    }
    return g;
  },

  // ===== C: biomech =====
  spitter(m, P) {
    const g = new THREE.Group();
    const body = group(g, 0, 0.85, 0); P.torso = body;
    put(body, sphere(0.32, 18, 14), m.body, 0, 0, 0.15).scale.set(1, 0.85, 1.15);
    put(body, sphere(0.36, 18, 14), m.body, 0, 0.04, -0.36).scale.set(1.05, 0.9, 1.25);
    for (let i = 0; i < 7; i++) { const z = 0.38 - i * 0.15, r = 0.27 + Math.sin(i / 6 * Math.PI) * 0.1; put(body, torus(r, 0.022, 'z', 6, 22), m.dark, 0, 0.03, z).scale.set(1, 0.88, 1); }
    for (const s of [-1, 1]) {
      put(body, tube([[s * 0.08, 0.26, 0.4], [s * 0.16, 0.3, 0.08], [s * 0.14, 0.34, -0.3], [s * 0.06, 0.24, -0.76]], 0.011, 18, 5), m.vein);
      put(body, tube([[s * 0.28, 0.02, 0.3], [s * 0.36, 0.06, -0.1], [s * 0.36, 0.0, -0.5], [s * 0.22, -0.06, -0.78]], 0.009, 18, 5), m.vein);
      for (let i = 0; i < 4; i++) put(body, cyl(0.025, 0.002, 0.12, 6), m.black, s * 0.1, 0.34 - i * 0.01, 0.2 - i * 0.2, [-0.5, 0, s * 0.4]);
    }
    put(body, lathe([[0.16, 0], [0.12, 0.12], [0.06, 0.24], [0.01, 0.3]], 12), m.body, 0, 0.0, -0.75); // tail tip
    // acid sac on the back, held in a rib cage
    P.sac = keep(put(body, sphere(0.25, 18, 14), m.sac, 0, 0.36, -0.3));
    for (let i = 0; i < 3; i++) { const t = put(body, torus(0.265, 0.018, 'x', 6, 22), m.dark, 0, 0.36, -0.3); t.rotation.z = (i - 1) * 0.55; }
    // eyeless head with sensor pits and a ribbed spitting growth
    const head = group(body, 0, 0.02, 0.5); P.head = head;
    put(head, sphere(0.17, 16, 12), m.body, 0, 0.02, 0.02).scale.set(0.9, 0.78, 1.35);
    put(head, side([[0.2, 0.1, 0.03], [-0.12, 0.19, 0.05], [-0.2, 0.12], [0.1, 0.06]], 0.06, { r: 0.02, bevel: 0.015 }), m.dark);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) put(head, sphere(0.018, 8, 6), m.vein, s * (0.09 + i * 0.012), 0.05 - i * 0.03, 0.15 - i * 0.03);
      put(head, tube([[s * 0.08, -0.07, 0.1], [s * 0.13, -0.1, 0.22], [s * 0.05, -0.13, 0.3]], 0.016, 10, 6), m.black); // mandibles
    }
    put(head, lathe([[0.05, 0], [0.072, 0.03], [0.055, 0.06], [0.075, 0.09], [0.058, 0.12], [0.078, 0.15], [0.06, 0.18], [0.07, 0.21], [0.03, 0.22]], 14), m.dark, 0, -0.04, 0.16, [0, Math.PI, 0]);
    put(head, cyl(0.03, 0.03, 0.01, 10, 'z'), m.vein, 0, -0.04, 0.385);
    P.muzzleObj = keep(group(head, 0, -0.04, 0.42));
    // four insect legs
    P.legs = [];
    for (const sz of [1, -1]) for (const sx of [-1, 1]) {
      const hip = group(body, sx * 0.24, -0.1, sz > 0 ? 0.22 : -0.34);
      tubeLeg(hip, m, [sx * 0.42, 0.34, sz * 0.12], [sx * 0.68, -0.72, sz * 0.32], 0.045, 0.03, m.body, m.dark);
      P.legs.push({ hip, s: sx * sz, knee: null });
    }
    return g;
  },

  // ===== D: four-legged walker drone =====
  ripper(m, P) {
    const g = new THREE.Group();
    const body = group(g, 0, 0.72, 0); P.torso = body;
    put(body, top([[-0.22, 0.38, 0.06], [0.22, 0.38, 0.06], [0.34, 0.05, 0.05], [0.26, -0.42, 0.06], [-0.26, -0.42, 0.06], [-0.34, 0.05, 0.05]], 0.2, { r: 0.04, bevel: 0.03 }), m.body);
    put(body, top([[-0.18, 0.3], [0.18, 0.3], [0.26, 0.0], [0.2, -0.34], [-0.2, -0.34], [-0.26, 0.0]], 0.1, { r: 0.03, bevel: 0.02 }), m.dark, 0, -0.12, 0);
    put(body, rbox(0.3, 0.07, 0.44, 0.03), m.dark, 0, 0.13, -0.06);
    for (let i = 0; i < 5; i++) put(body, rbox(0.24, 0.02, 0.025, 0.008), m.black, 0, 0.17, 0.1 - i * 0.07);
    put(body, rbox(0.12, 0.03, 0.12, 0.012), m.hazard, 0, 0.115, 0.25);
    for (const s of [-1, 1]) {
      put(body, cyl(0.007, 0.007, 0.36, 5), m.metal, s * 0.13, 0.32, -0.3, [-0.25, 0, s * 0.12]);
      put(body, sphere(0.018, 8, 6), m.eye, s * 0.152, 0.49, -0.345);
      put(body, rbox(0.04, 0.1, 0.18, 0.015), m.dark, s * 0.3, 0.02, -0.15);
    }
    // lens-cluster head
    const head = group(body, 0, 0.02, 0.42); P.head = head;
    put(head, rbox(0.3, 0.2, 0.22, 0.06), m.dark, 0, 0, 0.02);
    put(head, rbox(0.32, 0.05, 0.2, 0.02), m.body, 0, 0.1, 0.0);
    put(head, cyl(0.06, 0.06, 0.04, 16, 'z'), m.black, 0, 0, 0.13);
    put(head, sphere(0.05, 14, 10), m.eye, 0, 0, 0.14);
    put(head, torus(0.06, 0.01, 'z', 6, 18), m.metal, 0, 0, 0.152);
    for (const [x, y] of [[-0.1, 0.05], [0.1, 0.05], [-0.1, -0.05], [0.1, -0.05]]) { put(head, cyl(0.026, 0.026, 0.03, 10, 'z'), m.black, x, y, 0.13); put(head, sphere(0.02, 8, 6), m.eye, x, y, 0.14); }
    // twin blade arms (concept's twin guns, as a melee stalker)
    P.blades = [];
    for (const s of [-1, 1]) {
      const a = group(body, s * 0.2, -0.06, 0.36); a.rotation.y = s * 0.25;
      put(a, cyl(0.04, 0.04, 0.18, 10, 'z'), m.dark, 0, 0, 0.06);
      put(a, cyl(0.03, 0.03, 0.04, 10, 'z'), m.metal, 0, 0, 0.17);
      const bl = put(a, side([[0.14, 0.02, 0.005], [0.62, 0.0, 0.01], [0.82, -0.07], [0.58, -0.05, 0.01], [0.14, -0.03, 0.005]], 0.02, { r: 0.003, bevel: 0.004 }), m.blade);
      bl.userData.keep = true;
      P.blades.push(a);
    }
    P.legs = [];
    for (const sz of [1, -1]) for (const sx of [-1, 1]) {
      const hip = group(body, sx * 0.3, -0.04, sz * 0.25);
      tubeLeg(hip, m, [sx * 0.38, 0.3, sz * 0.12], [sx * 0.62, -0.63, sz * 0.28], 0.04, 0.028, m.body, m.dark);
      put(hip, rbox(0.1, 0.06, 0.12, 0.02), m.body, sx * 0.2, 0.2, sz * 0.06, [0, 0, -sx * 0.7]);
      P.legs.push({ hip, s: sx * sz, knee: null });
    }
    return g;
  },

  // ===== D: spider bomb =====
  volatile(m, P) {
    const g = new THREE.Group();
    const body = group(g, 0, 0.5, 0); P.torso = body;
    put(body, sphere(0.3, 20, 14), m.body);
    put(body, cyl(0.303, 0.303, 0.08, 24), m.hazard, 0, -0.02, 0);
    put(body, cyl(0.2, 0.25, 0.06, 18), m.dark, 0, 0.27, 0);
    P.core = keep(put(body, sphere(0.14, 16, 12), m.eye, 0, 0.0, 0.2));
    put(body, torus(0.15, 0.022, 'z', 6, 20), m.metal, 0, 0.0, 0.265);
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2; put(body, rbox(0.05, 0.05, 0.12, 0.015), m.dark, Math.cos(a) * 0.29, 0.1, Math.sin(a) * 0.29); }
    put(body, cyl(0.006, 0.006, 0.22, 5), m.metal, 0.08, 0.4, -0.05);
    put(body, sphere(0.02, 8, 6), m.eye, 0.08, 0.52, -0.05);
    P.legs = [];
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * Math.PI * 2 + Math.PI / 4, dx = Math.cos(a), dz = Math.sin(a);
      const hip = group(body, dx * 0.22, -0.1, dz * 0.22);
      tubeLeg(hip, m, [dx * 0.24, 0.16, dz * 0.24], [dx * 0.42, -0.36, dz * 0.42], 0.03, 0.022, m.body, m.dark);
      P.legs.push({ hip, s: i % 2 ? 1 : -1, knee: null });
    }
    return g;
  },
};

export const HIT = {
  trooper: [[0, 1.75, 0, 0.17, 'head'], [0, 1.4, 0, 0.3, 'body'], [0, 1.0, 0, 0.24, 'body'], [0, 0.5, 0, 0.22, 'body']],
  juggernaut: [[0, 2.2, 0.42, 0.26, 'head'], [0, 1.95, -0.02, 0.72, 'body'], [0, 1.3, 0, 0.5, 'body'], [-0.44, 0.6, 0, 0.34, 'body'], [0.44, 0.6, 0, 0.34, 'body'], [-0.75, 2.4, -0.05, 0.38, 'body'], [0.75, 2.4, -0.05, 0.38, 'body'], [-0.82, 1.45, 0.35, 0.34, 'body'], [0.82, 1.45, 0.35, 0.34, 'body']],
  spitter: [[0, 0.86, 0.6, 0.19, 'head'], [0, 0.85, 0.05, 0.42, 'body'], [0, 0.85, -0.45, 0.36, 'body'], [0, 1.21, -0.3, 0.27, 'sac']],
  ripper: [[0, 0.74, 0.52, 0.17, 'head'], [0, 0.72, 0.08, 0.36, 'body'], [0, 0.72, -0.28, 0.3, 'body']],
  volatile: [[0, 0.5, 0.22, 0.17, 'head'], [0, 0.5, 0, 0.34, 'body']],
};

// Merge the static meshes under each joint, per material, into one mesh (cached per type).
const BAKED = new Map();
export function bake(typeId, root, mats) {
  const roleOf = new Map(Object.entries(mats).map(([k, v]) => [v, k]));
  let gi = 0;
  const visit = (node) => {
    const id = gi++;
    const buckets = {};
    for (const ch of [...node.children]) {
      if (ch.isMesh) { if (!ch.userData.keep && roleOf.has(ch.material)) (buckets[roleOf.get(ch.material)] ||= []).push(ch); }
      else visit(ch);
    }
    for (const [role, list] of Object.entries(buckets)) {
      if (list.length < 2) continue;
      const key = typeId + '|' + id + '|' + role;
      let geo = BAKED.get(key);
      if (!geo) {
        geo = mergeGeometries(list.map((mm) => {
          mm.updateMatrix();
          const gg = mm.geometry.index ? mm.geometry.toNonIndexed() : mm.geometry.clone();
          for (const a of Object.keys(gg.attributes)) if (a !== 'position' && a !== 'normal' && a !== 'uv') gg.deleteAttribute(a);
          gg.clearGroups(); gg.applyMatrix4(mm.matrix);
          return gg;
        }));
        if (!geo) continue;
        geo.userData.shared = true; BAKED.set(key, geo);
      }
      const mesh = new THREE.Mesh(geo, list[0].material); mesh.castShadow = true;
      for (const mm of list) node.remove(mm);
      node.add(mesh);
    }
  };
  visit(root);
}
