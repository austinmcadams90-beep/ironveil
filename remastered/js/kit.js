// Modelling kit: smooth, bevelled procedural geometry used by the remastered weapons and enemies.
// Everything is cached by key so repeated parts (and every enemy of a type) share one GPU buffer.
import { THREE } from './core.js';

const CACHE = new Map();
export function cached(key, make) { let g = CACHE.get(key); if (!g) { g = make(); g.userData.shared = true; CACHE.set(key, g); } return g; }

// Polygon -> Shape, every corner optionally rounded. pts: [[x, y, r?], ...]
export function polyShape(pts, defR = 0) {
  const s = new THREE.Shape(), n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i], r = p[2] ?? defR;
    if (r <= 0) { i === 0 ? s.moveTo(p[0], p[1]) : s.lineTo(p[0], p[1]); continue; }
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const ra = Math.min(r, la * 0.45), rb = Math.min(r, lb * 0.45);
    const p1 = [p[0] + (a[0] - p[0]) / la * ra, p[1] + (a[1] - p[1]) / la * ra];
    const p2 = [p[0] + (b[0] - p[0]) / lb * rb, p[1] + (b[1] - p[1]) / lb * rb];
    i === 0 ? s.moveTo(p1[0], p1[1]) : s.lineTo(p1[0], p1[1]);
    s.quadraticCurveTo(p[0], p[1], p2[0], p2[1]);
  }
  s.closePath();
  return s;
}

// Side-profile extrusion. pts are [z, y] (z negative = forward), extruded `width` along X, centred on x=0.
export function side(pts, width, { r = 0.004, bevel = 0.0035, seg = 2 } = {}) {
  return cached('side' + JSON.stringify(pts) + width + r + bevel + seg, () => {
    const b = Math.min(bevel, width * 0.3);
    const g = new THREE.ExtrudeGeometry(polyShape(pts, r), { depth: Math.max(0.0005, width - 2 * b), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelSegments: seg, curveSegments: 5 });
    g.rotateY(-Math.PI / 2); // shape x -> world z, extrusion -> world -x
    g.translate((width - 2 * b) / 2, 0, 0);
    return g;
  });
}
// Top-view extrusion (pts are [x, z]), extruded `height` upward, centred on y=0.
export function top(pts, height, { r = 0.004, bevel = 0.0035, seg = 2 } = {}) {
  return cached('top' + JSON.stringify(pts) + height + r + bevel + seg, () => {
    const b = Math.min(bevel, height * 0.3);
    const g = new THREE.ExtrudeGeometry(polyShape(pts.map(p => [p[0], -p[1], p[2]]), r), { depth: Math.max(0.0005, height - 2 * b), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelSegments: seg, curveSegments: 5 });
    g.rotateX(-Math.PI / 2);
    g.translate(0, -(height - 2 * b) / 2, 0);
    return g;
  });
}
// Front-view extrusion (pts are [x, y]), extruded `depth` along Z, centred on z=0.
export function front(pts, depth, { r = 0.004, bevel = 0.0035, seg = 2 } = {}) {
  return cached('front' + JSON.stringify(pts) + depth + r + bevel + seg, () => {
    const b = Math.min(bevel, depth * 0.3);
    const g = new THREE.ExtrudeGeometry(polyShape(pts, r), { depth: Math.max(0.0005, depth - 2 * b), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelSegments: seg, curveSegments: 6 });
    g.translate(0, 0, -(depth - 2 * b) / 2);
    return g;
  });
}
// Rounded box (every edge filleted).
export function rbox(w, h, d, r = 0.006, seg = 2) {
  return cached(`rb${w},${h},${d},${r},${seg}`, () => {
    r = Math.min(r, w / 2.2, h / 2.2, d / 2.2);
    const iw = w / 2 - r, ih = h / 2 - r;
    const s = new THREE.Shape();
    s.moveTo(-iw, -h / 2); s.lineTo(iw, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -ih);
    s.lineTo(w / 2, ih); s.quadraticCurveTo(w / 2, h / 2, iw, h / 2); s.lineTo(-iw, h / 2);
    s.quadraticCurveTo(-w / 2, h / 2, -w / 2, ih); s.lineTo(-w / 2, -ih); s.quadraticCurveTo(-w / 2, -h / 2, -iw, -h / 2);
    const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.0005, d - 2 * r), bevelEnabled: true, bevelThickness: r, bevelSize: r * 0.999, bevelSegments: seg, curveSegments: 3 });
    g.translate(0, 0, -(d - 2 * r) / 2);
    return g;
  });
}
// Lathe along -Z: pts are [radius, distance-forward]. axis 'y' keeps it vertical (distance = height).
export function lathe(pts, seg = 20, axis = 'z') {
  return cached('lathe' + JSON.stringify(pts) + seg + axis, () => {
    const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(Math.max(0.0001, p[0]), p[1])), seg);
    if (axis === 'z') g.rotateX(-Math.PI / 2);
    return g;
  });
}
export function tube(points, r, seg = 24, rs = 8) {
  return cached('tube' + JSON.stringify(points) + r + seg + rs, () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), seg, r, rs, false));
}
export function cyl(r1, r2, h, seg = 16, axis = 'y') {
  return cached(`cy${r1},${r2},${h},${seg},${axis}`, () => {
    const g = new THREE.CylinderGeometry(r1, r2, h, seg);
    if (axis === 'z') g.rotateX(Math.PI / 2); else if (axis === 'x') g.rotateZ(Math.PI / 2);
    return g;
  });
}
export function sphere(r, ws = 16, hs = 12) { return cached(`sp${r},${ws},${hs}`, () => new THREE.SphereGeometry(r, ws, hs)); }
export function torus(r, t, axis = 'z', rs = 8, ts = 24) {
  return cached(`to${r},${t},${axis},${rs},${ts}`, () => { const g = new THREE.TorusGeometry(r, t, rs, ts); if (axis === 'y') g.rotateX(Math.PI / 2); else if (axis === 'x') g.rotateY(Math.PI / 2); return g; });
}
export function capsule(r, len, axis = 'y', cs = 6, rs = 12) {
  return cached(`ca${r},${len},${axis}`, () => { const g = new THREE.CapsuleGeometry(r, len, cs, rs); if (axis === 'z') g.rotateX(Math.PI / 2); else if (axis === 'x') g.rotateZ(Math.PI / 2); return g; });
}

// Place a mesh. rot = [rx, ry, rz]
export function put(parent, geo, mat, x = 0, y = 0, z = 0, rot, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (rot) m.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
  m.castShadow = shadow;
  parent.add(m);
  return m;
}
export function group(parent, x = 0, y = 0, z = 0) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }
// Mirror helper: calls fn(sign) for -1 and +1.
export function both(fn) { fn(-1); fn(1); }

// Unlit HDR glow (bloom picks it up).
export const glow = (hex, k = 3) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k) });

// Procedural textures
let _haz;
export function hazardTex() {
  if (_haz) return _haz;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#c99a12'; x.fillRect(0, 0, 128, 128);
  x.fillStyle = '#141414';
  for (let i = -128; i < 256; i += 48) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 24, 0); x.lineTo(i + 24 - 128, 128); x.lineTo(i - 128, 128); x.fill(); }
  // grime and wear
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${40 + Math.random() * 40},${25 + Math.random() * 20},10,${Math.random() * 0.35})`; x.fillRect(Math.random() * 128, Math.random() * 128, 1 + Math.random() * 4, 1 + Math.random() * 3); }
  _haz = new THREE.CanvasTexture(c); _haz.wrapS = _haz.wrapT = THREE.RepeatWrapping; _haz.colorSpace = THREE.SRGBColorSpace; _haz.repeat.set(9, 9);
  return _haz;
}
// Small emissive "holo screen" texture with abstract readouts.
let _holo;
export function holoTex() {
  if (_holo) return _holo;
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d');
  x.fillStyle = '#020610'; x.fillRect(0, 0, 128, 64);
  x.strokeStyle = '#30f0ff'; x.lineWidth = 2; x.strokeRect(3, 3, 122, 58);
  x.fillStyle = '#ff40d0'; for (let i = 0; i < 6; i++) x.fillRect(10 + i * 10, 44 - i * 5, 7, 10 + i * 5);
  x.strokeStyle = '#30f0ff'; x.beginPath(); x.arc(96, 32, 16, 0, Math.PI * 1.5); x.stroke();
  x.beginPath(); x.moveTo(84, 32); x.lineTo(108, 32); x.moveTo(96, 20); x.lineTo(96, 44); x.stroke();
  _holo = new THREE.CanvasTexture(c); _holo.colorSpace = THREE.SRGBColorSpace;
  return _holo;
}
