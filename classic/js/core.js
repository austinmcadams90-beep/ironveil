// Shared state, math helpers and the collision world.
import * as THREE from 'three';
export { THREE };

export const G = {
  state: 'title',          // title | playing | paused | upgrade | dead | console
  time: 0,                 // total game time
  dt: 0,
  enemyTimeScale: 1,
  difficulty: 1,           // 0 recruit, 1 veteran, 2 nightmare
  quality: 1,              // 0 performance, 1 high, 2 ultra
  settings: { sens: 1, fov: 80, volume: 0.8, music: 0.5 },
  cheats: {},
  cheatsUsed: false,
  stats: { kills: 0, headshots: 0, shots: 0, hits: 0, damage: 0, score: 0, timeAlive: 0, bestCombo: 1 },
};

export const rand = (a, b) => a + Math.random() * (b - a);
export const randi = (a, b) => Math.floor(rand(a, b + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const TAU = Math.PI * 2;

export function angleDiff(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

// ---------- collision world (axis-aligned boxes) ----------
export const colliders = [];
export function addCollider(minX, minY, minZ, maxX, maxY, maxZ, tag = 'wall') {
  const b = { min: new THREE.Vector3(minX, minY, minZ), max: new THREE.Vector3(maxX, maxY, maxZ), tag };
  colliders.push(b);
  return b;
}

const _n = new THREE.Vector3();
// Ray vs AABB (slab). Returns t or Infinity; writes face normal to out.
export function rayBox(o, d, b, maxT, outN) {
  let tmin = 0, tmax = maxT, axis = -1, sign = 0;
  for (let i = 0; i < 3; i++) {
    const oi = i === 0 ? o.x : i === 1 ? o.y : o.z;
    const di = i === 0 ? d.x : i === 1 ? d.y : d.z;
    const mn = i === 0 ? b.min.x : i === 1 ? b.min.y : b.min.z;
    const mx = i === 0 ? b.max.x : i === 1 ? b.max.y : b.max.z;
    if (Math.abs(di) < 1e-9) {
      if (oi < mn || oi > mx) return Infinity;
    } else {
      let t1 = (mn - oi) / di, t2 = (mx - oi) / di, s = -1;
      if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; s = 1; }
      if (t1 > tmin) { tmin = t1; axis = i; sign = s; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return Infinity;
    }
  }
  if (axis < 0) return Infinity; // origin inside
  if (outN) { outN.set(0, 0, 0); outN.setComponent(axis, sign); }
  return tmin;
}

export function raycastWorld(o, d, maxT, out) {
  let best = maxT, hit = false;
  for (let i = 0; i < colliders.length; i++) {
    const t = rayBox(o, d, colliders[i], best, _n);
    if (t < best) { best = t; hit = true; if (out) out.normal.copy(_n); }
  }
  // floor plane
  if (d.y < -1e-6) {
    const t = -o.y / d.y;
    if (t > 0 && t < best) { best = t; hit = true; if (out) out.normal.set(0, 1, 0); }
  }
  if (out) { out.t = best; out.hit = hit; out.point.copy(o).addScaledVector(d, best); }
  return hit ? best : Infinity;
}
export const makeHit = () => ({ t: 0, hit: false, normal: new THREE.Vector3(), point: new THREE.Vector3() });

const _d = new THREE.Vector3();
export function lineOfSight(a, b) {
  _d.subVectors(b, a);
  const len = _d.length();
  if (len < 1e-4) return true;
  _d.divideScalar(len);
  for (let i = 0; i < colliders.length; i++) {
    if (rayBox(a, _d, colliders[i], len, null) < len) return false;
  }
  return true;
}

// Push a vertical cylinder out of boxes (XZ). feetY..feetY+h is its span.
export function resolveCylinder(pos, r, h) {
  let hitWall = false;
  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    if (pos.y + h <= b.min.y + 0.01 || pos.y >= b.max.y - 0.01) continue;
    const cx = clamp(pos.x, b.min.x, b.max.x);
    const cz = clamp(pos.z, b.min.z, b.max.z);
    const dx = pos.x - cx, dz = pos.z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 < r * r) {
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        pos.x += (dx / d) * (r - d);
        pos.z += (dz / d) * (r - d);
      } else {
        // center inside box: push along smallest axis
        const px1 = pos.x - b.min.x, px2 = b.max.x - pos.x, pz1 = pos.z - b.min.z, pz2 = b.max.z - pos.z;
        const m = Math.min(px1, px2, pz1, pz2);
        if (m === px1) pos.x = b.min.x - r; else if (m === px2) pos.x = b.max.x + r;
        else if (m === pz1) pos.z = b.min.z - r; else pos.z = b.max.z + r;
      }
      hitWall = true;
    }
  }
  return hitWall;
}

// Highest walkable surface under (x,z) at or below maxY
export function groundAt(x, z, r, maxY) {
  let g = 0;
  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    if (b.max.y > maxY || b.max.y <= g) continue;
    if (x + r * 0.7 < b.min.x || x - r * 0.7 > b.max.x || z + r * 0.7 < b.min.z || z - r * 0.7 > b.max.z) continue;
    g = b.max.y;
  }
  return g;
}

// Ceiling above a point
export function ceilingAt(x, z, r, minY) {
  let c = Infinity;
  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    if (b.min.y < minY || b.min.y >= c) continue;
    if (x + r < b.min.x || x - r > b.max.x || z + r < b.min.z || z - r > b.max.z) continue;
    c = b.min.y;
  }
  return c;
}

// ray vs sphere: returns t or Infinity
export function raySphere(o, d, c, r, maxT) {
  const ox = o.x - c.x, oy = o.y - c.y, oz = o.z - c.z;
  const b = ox * d.x + oy * d.y + oz * d.z;
  const cc = ox * ox + oy * oy + oz * oz - r * r;
  const disc = b * b - cc;
  if (disc < 0) return Infinity;
  const s = Math.sqrt(disc);
  let t = -b - s;
  if (t < 0) t = -b + s;
  if (t < 0 || t > maxT) return Infinity;
  return t;
}

// simple seeded noise for textures
export function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
