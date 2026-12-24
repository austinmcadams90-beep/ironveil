// Level builder: turns a campaign level definition into geometry, colliders, doors, areas, props, lighting and weather.
import { G, THREE, colliders, addCollider, clamp, damp } from './core.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeFloor, makePanel, makeCrate, makeGlow } from './textures.js';
import { CELL, rasterize } from './levels.js';
import { puff, sparks, glowAt } from './fx.js';
import * as A from './audio.js';
import { ASSETS, pbr, prop } from './assets.js';

// kept for enemy AI compatibility (no jump pads indoors)
export const world = { jumpPads: [], spawnPoints: [], portals: [], pickupSpots: [], vents: [], animated: [] };

const skyVert = `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*p; gl_Position.z = gl_Position.w; }`;
const skyFrag = `
varying vec3 vDir; uniform float uTime; uniform vec3 uHor, uMid, uTop; uniform float uAurora, uSpace;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<6;i++){ s+=a*n(p); p*=2.03; a*=0.5; } return s; }
void main(){
  vec3 d = normalize(vDir); float y = d.y;
  vec3 col = mix(uHor, uMid, smoothstep(-0.02, 0.18, y));
  col = mix(col, uTop, smoothstep(0.15, 0.7, y));
  vec2 uv = d.xz / max(0.08, y + 0.15) * 1.4;
  float c = fbm(uv + vec2(uTime*0.01, uTime*0.004)), c2 = fbm(uv*2.3 - vec2(uTime*0.006, 0.0));
  float cloud = smoothstep(0.45, 0.85, c*0.7 + c2*0.4) * smoothstep(-0.05, 0.25, y) * (1.0 - uSpace);
  col = mix(col, mix(uTop*1.5, uHor*0.6, smoothstep(0.35, 0.0, y)), cloud*0.8);
  float a = sin(d.x*3.0 + uTime*0.15 + fbm(d.xz*3.0)*4.0) * 0.5 + 0.5;
  col += vec3(0.1,0.9,0.5) * uAurora * a * smoothstep(0.15, 0.5, y) * smoothstep(0.9, 0.4, y) * (0.6 + 0.4*fbm(d.xz*6.0 + uTime*0.05));
  vec2 sp = vec2(atan(d.z, d.x)*120.0, y*240.0);
  col += vec3(step(0.996 - uSpace*0.006, h(floor(sp))) * mix(smoothstep(0.15, 0.5, y), 1.0, uSpace) * (1.0 - cloud));
  if (uSpace > 0.5) {
    float neb = fbm(d.xy*2.2 + d.z) * fbm(d.zy*3.1 - 1.7);
    col += vec3(0.35,0.12,0.6) * smoothstep(0.15, 0.45, neb) * 0.5 + vec3(0.05,0.25,0.5) * smoothstep(0.25, 0.5, fbm(d.xz*4.0+3.0)*neb*2.0) * 0.4;
    vec3 pc = normalize(vec3(0.55, -0.35, -0.76)); float pd = dot(d, pc);
    if (pd > 0.86) { // the Earth: oceans, cloud bands, a thin bright limb
      vec2 q = vec2(atan(d.z, d.x), d.y) * 6.0;
      float land = smoothstep(0.52, 0.56, fbm(q + 11.0)), cl = smoothstep(0.5, 0.75, fbm(q*1.7 + vec2(uTime*0.003, 0.0)));
      vec3 e = mix(vec3(0.02,0.1,0.32), vec3(0.12,0.22,0.08), land); e = mix(e, vec3(0.9), cl*0.8);
      float lit = smoothstep(0.86, 0.99, pd) * 0.9 + 0.1;
      col = mix(col, e * lit * 1.4, smoothstep(0.86, 0.865, pd));
    }
    col += vec3(0.25,0.55,1.2) * exp(-abs(pd - 0.862)*120.0) * 0.8;
  }
  col += uHor * 0.35 * exp(-abs(y)*18.0);
  if (y < 0.0 && uSpace < 0.5) col = mix(col, uTop*0.6, smoothstep(0.0, -0.1, y));
  gl_FragColor = vec4(col, 1.0);
}`;

let root = null, skyMat = null, weather = null, zoneLights = [], padFx = null, texCache = {};
export let level = null;

function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const cx = (x) => (x + 0.5) * CELL, cz = (y) => (y + 0.5) * CELL;

function disposeTree(o) {
  o.traverse(m => {
    if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose();
    if (m.material) (Array.isArray(m.material) ? m.material : [m.material]).forEach(mt => { if (!mt.userData.shared) mt.dispose(); });
  });
}

// box geometry with world-space UVs (one texture repeat per `uvs` metres)
function worldBox(x0, y0, z0, x1, y1, z1, uvs = 4) {
  const w = x1 - x0, h = y1 - y0, d = z1 - z0;
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv, pos = g.attributes.position, nor = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i));
    const px = pos.getX(i) + x0 + w / 2, py = pos.getY(i) + y0 + h / 2, pz = pos.getZ(i) + z0 + d / 2;
    if (ny > 0.5) uv.setXY(i, px / uvs, pz / uvs); else if (nx > 0.5) uv.setXY(i, pz / uvs, py / uvs); else uv.setXY(i, px / uvs, py / uvs);
  }
  g.translate(x0 + w / 2, y0 + h / 2, z0 + d / 2);
  return g;
}

function textures(def) {
  if (texCache[def.id]) return texCache[def.id];
  const t = def.theme;
  const fl = makeFloor(), pn = makePanel(512, t.wall), cr = makeCrate();
  const ce = t.ceiling ? makePanel(256, [(t.ceiling >> 16 & 255), (t.ceiling >> 8 & 255), (t.ceiling & 255)]) : null;
  return texCache[def.id] = { fl, pn, cr, ce };
}

export function buildLevel(def, scene, renderer) {
  disposeLevel(scene);
  root = new THREE.Group(); scene.add(root);
  const T = def.theme, wallH = def.wallH;
  const R = rasterize(def);
  const { grid, roomOf, W, H } = R;
  const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? 0 : grid[y * W + x];
  const rng = mulberry(def.id.length * 977 + 13);

  // ---------- atmosphere ----------
  scene.fog = new THREE.FogExp2(T.fog, T.fogD);
  scene.background = new THREE.Color(T.fog);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const skyU = () => ({ uTime: { value: 0 }, uHor: { value: new THREE.Color(...(T.sky ? T.sky[0] : [0.3, 0.3, 0.35])) }, uMid: { value: new THREE.Color(...(T.sky ? T.sky[1] : [0.15, 0.15, 0.2])) }, uTop: { value: new THREE.Color(...(T.sky ? T.sky[2] : [0.05, 0.05, 0.08])) }, uAurora: { value: def.id === 'cryo' ? 1 : 0 }, uSpace: { value: T.space || 0 } });
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), new THREE.ShaderMaterial({ vertexShader: skyVert, fragmentShader: skyFrag, uniforms: skyU(), side: THREE.BackSide })));
  const s1 = new THREE.MeshBasicMaterial({ color: new THREE.Color(T.accent).multiplyScalar(3) }), s2 = new THREE.MeshBasicMaterial({ color: new THREE.Color(T.light).multiplyScalar(3) });
  for (let i = 0; i < 6; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(60, 1, 1), i % 2 ? s1 : s2); s.position.set(0, 20, -40 + i * 16); envScene.add(s); }
  if (scene.environment) scene.environment.dispose();
  scene.environment = ASSETS.hdr ? pmrem.fromEquirectangular(ASSETS.hdr).texture : pmrem.fromScene(envScene, 0.04).texture;
  pmrem.dispose();
  if (T.sky) {
    skyMat = new THREE.ShaderMaterial({ vertexShader: skyVert, fragmentShader: skyFrag, uniforms: skyU(), side: THREE.BackSide, depthWrite: false, fog: false });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 24), skyMat); sky.frustumCulled = false; sky.renderOrder = -1; root.add(sky);
  } else skyMat = null;

  root.add(new THREE.HemisphereLight(T.hemi[0], T.hemi[1], T.hemi[2]));
  const sun = new THREE.DirectionalLight(T.sun[0], T.sun[1]);
  const mx = W * CELL / 2, mz = H * CELL / 2;
  sun.position.set(mx - 40, 70, mz - 50); sun.target.position.set(mx, 0, mz);
  sun.castShadow = !def.roof && G.quality > 0;
  const sm = G.quality === 2 ? 4096 : 2048; sun.shadow.mapSize.set(sm, sm); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
  const ext = Math.max(W, H) * CELL * 0.6;
  Object.assign(sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: 260 });
  root.add(sun); root.add(sun.target); G.moon = sun;
  zoneLights = [];
  for (let i = 0; i < (G.quality === 0 ? 3 : 6); i++) { const l = new THREE.PointLight(T.light, 0, 26, 1.6); l.position.set(0, -10, 0); root.add(l); zoneLights.push({ l, target: 0, zone: null }); }

  // ---------- materials ----------
  const tx = textures(def);
  [tx.fl.map, tx.fl.roughnessMap, tx.fl.normalMap].forEach(t => t.repeat.set(W * CELL / 8, H * CELL / 8));
  const TX = T.tex || { floor: 'concrete_floor_worn_001', wall: 'factory_wall', pillar: 'rusty_metal_sheet', plate: 'metal_plate_02', door: 'painted_metal_shutter' };
  const TN = T.tint || { floor: 0xffffff, wall: 0x8a9a8a, pillar: 0xffffff, door: 0xb8c0c8 };
  const REAL = !!(ASSETS.tex[TX.floor] && ASSETS.tex[TX.wall]);
  const floorMat = REAL ? pbr(TX.floor, 1, { envMapIntensity: 1.1, color: TN.floor }) : new THREE.MeshStandardMaterial({ map: tx.fl.map, roughnessMap: tx.fl.roughnessMap, normalMap: tx.fl.normalMap, color: T.floor, roughness: 1, metalness: 0.35, envMapIntensity: 1.2 });
  const wallMat = REAL ? pbr(TX.wall, 1, { color: TN.wall }) : new THREE.MeshStandardMaterial({ map: tx.pn.map, normalMap: tx.pn.normalMap, roughnessMap: tx.pn.roughnessMap, emissiveMap: tx.pn.emissiveMap, emissive: new THREE.Color(T.accent), emissiveIntensity: 1.4, metalness: 0.5, roughness: 1 });
  const pillarMat = REAL ? pbr(TX.pillar, 1, { color: TN.pillar }) : null;
  const crateMat = new THREE.MeshStandardMaterial({ map: tx.cr.map, normalMap: tx.cr.normalMap, metalness: 0.5, roughness: 0.6, color: def.id === 'labs' ? 0xc8d4dc : def.id === 'cryo' ? 0xb8c8d8 : def.id === 'hive' ? 0x8a5a6a : 0xffffff });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x22252c, metalness: 0.85, roughness: 0.35 });
  const neonA = new THREE.MeshBasicMaterial({ color: new THREE.Color(T.accent).multiplyScalar(2.2) });
  const neonB = new THREE.MeshBasicMaterial({ color: new THREE.Color(T.accent2).multiplyScalar(1.8) });
  const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(T.light).multiplyScalar(2.2) });

  // ---------- floor & ceiling ----------
  if (REAL) {
    const rep = W * CELL / 4, repZ = H * CELL / 4;
    for (const k of ['map', 'normalMap', 'aoMap', 'metalnessMap']) floorMat[k].repeat.set(rep, repZ);
    if (T.weather === 'rain' || T.weather === 'bubbles') { floorMat.roughnessMap = tx.fl.roughnessMap; floorMat.roughnessMap.repeat.set(W * CELL / 8, H * CELL / 8); } // wet puddles
    floorMat.metalness = 0.25; floorMat.roughness = 0.95;
    // corridors get riveted steel plates
    const plate = pbr(TX.plate, 1, { envMapIntensity: 1, color: TN.floor }) || pbr('metal_plate_02', 1, { envMapIntensity: 1 });
    const plates = [];
    def.corridors.forEach(c => c.cells.forEach(([x, y]) => { const g = new THREE.PlaneGeometry(CELL, CELL); g.rotateX(-Math.PI / 2); g.translate(cx(x), 0.012, cz(y)); plates.push(g); }));
    if (plates.length) { const pm = new THREE.Mesh(mergeGeometries(plates), plate); pm.receiveShadow = true; root.add(pm); }
  }
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W * CELL, H * CELL), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.position.set(mx, 0, mz); floor.receiveShadow = true; root.add(floor);
  if (def.roof) {
    const cm = new THREE.MeshStandardMaterial({ map: tx.ce.map, normalMap: tx.ce.normalMap, emissiveMap: tx.ce.emissiveMap, emissive: new THREE.Color(T.light), emissiveIntensity: 0.9, metalness: 0.4, roughness: 0.8 });
    [cm.map, cm.normalMap, cm.emissiveMap].forEach(t => { t.repeat.set(W * CELL / 8, H * CELL / 8); });
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W * CELL, H * CELL), cm);
    ceil.rotation.x = Math.PI / 2; ceil.position.set(mx, wallH, mz); root.add(ceil);
  }

  // ---------- walls (only the visible shell, merged into rectangles) ----------
  const shell = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (at(x, y) !== 0) continue;
    let s = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (at(x + dx, y + dy) !== 0) s = 1;
    shell[y * W + x] = s;
  }
  const used = new Uint8Array(W * H), wallGeos = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; if (!shell[i] || used[i]) continue;
    let w = 1; while (x + w < W && shell[i + w] && !used[i + w]) w++;
    let h = 1; outer: while (y + h < H) { for (let k = 0; k < w; k++) { const j = (y + h) * W + x + k; if (!shell[j] || used[j]) break outer; } h++; }
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) used[yy * W + xx] = 1;
    wallGeos.push(worldBox(x * CELL, 0, y * CELL, (x + w) * CELL, wallH, (y + h) * CELL, REAL ? 3 : 4));
    addCollider(x * CELL, 0, y * CELL, (x + w) * CELL, wallH + 4, (y + h) * CELL);
  }
  // door lintels
  const DOOR_H = 3.7;
  for (const d of R.doors) { wallGeos.push(worldBox(d.x * CELL, DOOR_H, d.y * CELL, (d.x + 1) * CELL, wallH, (d.y + 1) * CELL)); addCollider(d.x * CELL, DOOR_H + 0.3, d.y * CELL, (d.x + 1) * CELL, wallH + 4, (d.y + 1) * CELL, 'lintel'); }
  const walls = new THREE.Mesh(mergeGeometries(wallGeos), wallMat); walls.castShadow = true; walls.receiveShadow = true; root.add(walls);
  wallGeos.forEach(g => g.dispose());

  // ---------- zones (flood fill over floor, doors separate) ----------
  const zoneOf = new Int16Array(W * H).fill(-1), zones = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (at(x, y) !== 1 || zoneOf[y * W + x] >= 0) continue;
    const z = { id: zones.length, cells: [], room: -1, corridor: -1, doors: [], visited: false, state: 'idle', revealed: false, live: [] };
    const st = [[x, y]]; zoneOf[y * W + x] = z.id;
    while (st.length) {
      const [a, b] = st.pop(); z.cells.push([a, b]);
      if (roomOf[b * W + a] >= 0) z.room = roomOf[b * W + a];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = a + dx, ny = b + dy; if (at(nx, ny) === 1 && zoneOf[ny * W + nx] < 0) { zoneOf[ny * W + nx] = z.id; st.push([nx, ny]); } }
    }
    zones.push(z);
  }
  def.corridors.forEach((c, ci) => { if (c.cells.length) { const z = zones[zoneOf[c.cells[0][1] * W + c.cells[0][0]]]; if (z.room < 0) z.corridor = ci; } });
  for (const z of zones) {
    const rd = z.room >= 0 ? def.rooms[z.room] : null, cd = z.corridor >= 0 ? def.corridors[z.corridor] : null;
    z.def = rd || cd || {};
    z.name = rd ? rd.name : 'SERVICE CORRIDOR';
    z.enemies = z.def.enemies || {}; z.wave2 = z.def.wave2 || null; z.boss = rd?.boss || null;
    let sx = 0, sy = 0; for (const [a, b] of z.cells) { sx += a; sy += b; }
    z.center = new THREE.Vector3(cx(sx / z.cells.length - 0.5), 0, cz(sy / z.cells.length - 0.5));
    const xs = z.cells.map(c => c[0]), ys = z.cells.map(c => c[1]);
    z.box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }

  // ---------- doors ----------
  const doors = []; let sharedPanel = null;
  const frameMat = darkMat;
  for (const d of R.doors) {
    const alongX = at(d.x - 1, d.y) === 0 && at(d.x + 1, d.y) === 0; // walls left/right -> passage runs along z, panel spans x
    const g = new THREE.Group(); g.position.set(cx(d.x), 0, cz(d.y)); if (!alongX) g.rotation.y = Math.PI / 2; root.add(g);
    const statusMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const panelMat = sharedPanel || (sharedPanel = (REAL && pbr(TX.door, 0.5, { color: TN.door })) || new THREE.MeshStandardMaterial({ map: tx.pn.map, normalMap: tx.pn.normalMap, color: 0x9aa4b0, metalness: 0.7, roughness: 0.45 }));
    const panels = [];
    for (const s of [-1, 1]) {
      const p = new THREE.Group(); g.add(p);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(2, DOOR_H, 0.35), panelMat); slab.position.set(s * 1, DOOR_H / 2, 0); slab.castShadow = true; p.add(slab);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.12, DOOR_H * 0.7, 0.4), statusMat); stripe.position.set(s * 0.12, DOOR_H / 2, 0); p.add(stripe);
      const chev = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.18, 0.38), new THREE.MeshStandardMaterial({ color: 0xd9ab00, metalness: 0.3, roughness: 0.6 })); chev.position.set(s * 1, 0.4, 0); p.add(chev);
      panels.push({ p, s });
    }
    for (const s of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.35, DOOR_H + 0.2, 0.9), frameMat); post.position.set(s * 2.0, DOOR_H / 2, 0); g.add(post); }
    const top = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.3, 0.9), frameMat); top.position.set(0, DOOR_H, 0); g.add(top);
    const light = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.12, 0.95), statusMat); light.position.set(0, DOOR_H + 0.25, 0); g.add(light);
    const col = alongX ? addCollider(d.x * CELL, 0, cz(d.y) - 0.3, (d.x + 1) * CELL, DOOR_H, cz(d.y) + 0.3, 'door') : addCollider(cx(d.x) - 0.3, 0, d.y * CELL, cx(d.x) + 0.3, DOOR_H, (d.y + 1) * CELL, 'door');
    const closedMin = col.min.clone(), closedMax = col.max.clone();
    const nz = [];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const zi = zoneOf[(d.y + dy) * W + d.x + dx]; if (at(d.x + dx, d.y + dy) === 1 && zi >= 0 && !nz.includes(zi)) nz.push(zi); }
    const door = { x: d.x, y: d.y, pos: new THREE.Vector3(cx(d.x), 0, cz(d.y)), g, panels, statusMat, col, closedMin, closedMax, open: 0, want: false, lock: d.lock, sealed: false, zones: nz, denyT: 0, wasOpen: false };
    nz.forEach(zi => zones[zi].doors.push(door));
    doors.push(door);
  }

  // ---------- room contents ----------
  const items = [], occupied = new Uint8Array(W * H);
  const nearDoor = (x, y) => R.doors.some(d => Math.abs(d.x - x) <= 1 && Math.abs(d.y - y) <= 1);
  let start = null, exit = null, bossSpot = null;
  def.rooms.forEach((r, ri) => {
    const center = [r.x + Math.floor(r.w / 2), r.y + Math.floor(r.h / 2)];
    const free = [];
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (!nearDoor(x, y) && !(x === center[0] && y === center[1])) free.push([x, y]);
    for (let i = free.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [free[i], free[j]] = [free[j], free[i]]; }
    // keep the inner ring of cells next to the centre open for movement
    const take = (pred) => { const k = free.findIndex(pred || (() => true)); if (k < 0) return null; const c = free.splice(k, 1)[0]; return c; };
    const pos = (c, jit = 0.6) => new THREE.Vector3(cx(c[0]) + (rng() - 0.5) * jit, 0, cz(c[1]) + (rng() - 0.5) * jit);
    let centerUsed = false;
    const useCenter = () => { centerUsed = true; occupied[center[1] * W + center[0]] = 1; return new THREE.Vector3(cx(center[0]), 0, cz(center[1])); };
    if (r.start) start = { pos: useCenter(), room: ri };
    if (r.exit) exit = { pos: useCenter(), room: ri };
    if (r.boss) bossSpot = { pos: new THREE.Vector3(cx(center[0]), 0, cz(center[1]) - 4), type: r.boss };
    for (let i = 0; i < (r.obj || 0); i++) items.push({ kind: 'objective', pos: !centerUsed ? useCenter() : pos(take()) });
    if (r.key) items.push({ kind: 'key', pos: pos(take()) });
    if (r.weapon) items.push({ kind: 'weapon', weapon: r.weapon, pos: pos(take(c => Math.abs(c[0] - center[0]) + Math.abs(c[1] - center[1]) <= 3) || take()) });
    for (const k of (r.items || [])) { const c = take(); if (c) items.push({ kind: k, pos: pos(c) }); }
    // cover: crates & pillars (never directly next to the centre so the room stays navigable)
    const coverOK = (c) => Math.abs(c[0] - center[0]) + Math.abs(c[1] - center[1]) >= 2;
    for (let i = 0; i < (r.crates || 0); i++) {
      const c = take(coverOK); if (!c) break; occupied[c[1] * W + c[0]] = 1;
      const x0 = cx(c[0]) + (rng() - 0.5), z0 = cz(c[1]) + (rng() - 0.5), wide = rng() < 0.4;
      const hw = wide ? 1.5 : 0.9, hd = 0.9;
      const crate = def.theme.deco === 'alien' ? alienPod(wide) : prop('old_military_crate', { width: wide ? 2.8 : 1.8 });
      if (crate) {
        const rot = rng() < 0.5 ? 0 : Math.PI / 2, sz = crate.userData.size;
        crate.position.set(x0, 0, z0); crate.rotation.y = rot + (rng() - 0.5) * 0.15; root.add(crate);
        const ex = (rot ? sz.z : sz.x) / 2, ez = (rot ? sz.x : sz.z) / 2;
        addCollider(x0 - ex, 0, z0 - ez, x0 + ex, sz.y, z0 + ez, 'prop');
        const top = rng() < 0.5 && def.theme.deco !== 'alien' ? prop('old_military_crate', { width: 1.5 }) : null;
        if (top) { top.position.set(x0 + (rng() - 0.5) * 0.3, sz.y, z0); top.rotation.y = rot + rng() * 0.4; root.add(top); addCollider(x0 - ex * 0.8, sz.y, z0 - ez * 0.8, x0 + ex * 0.8, sz.y + top.userData.size.y, z0 + ez * 0.8, 'prop'); }
      } else {
        root.add(solidMesh(x0 - hw, 0, z0 - hd, x0 + hw, 1.25, z0 + hd, crateMat));
        if (!wide && rng() < 0.5) root.add(solidMesh(x0 - 0.65, 1.25, z0 - 0.65, x0 + 0.65, 2.4, z0 + 0.65, crateMat));
      }
    }
    for (let i = 0; i < (r.pillars || 0); i++) {
      const c = take(coverOK); if (!c) break; occupied[c[1] * W + c[0]] = 1;
      const x0 = cx(c[0]), z0 = cz(c[1]);
      root.add(solidMesh(x0 - 0.8, 0, z0 - 0.8, x0 + 0.8, wallH, z0 + 0.8, pillarMat || wallMat));
      const ring = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.1, 1.7), i % 2 ? neonA : neonB); ring.position.set(x0, 2.2, z0); root.add(ring);
    }
    decorate(def, r, take, coverOK, occupied, W, wallH, rng, { darkMat, neonA, neonB, crateMat });
    if (REAL && def.theme.deco !== 'alien') wallDressing(r, rng);
    // trims along the room's walls + ceiling lamps
    const x0 = r.x * CELL, z0 = r.y * CELL, x1 = (r.x + r.w) * CELL, z1 = (r.y + r.h) * CELL;
    for (const yy of [0.12, wallH - 0.35]) {
      const m = yy < 1 ? neonA : neonB;
      [[x0, z0 + 0.06, x1, z0 + 0.06], [x0, z1 - 0.06, x1, z1 - 0.06]].forEach(([a, b, c2]) => { const s = new THREE.Mesh(new THREE.BoxGeometry(c2 - a, 0.08, 0.08), m); s.position.set((a + c2) / 2, yy, b); root.add(s); });
      [[x0 + 0.06, z0, x0 + 0.06, z1], [x1 - 0.06, z0, x1 - 0.06, z1]].forEach(([a, b, , d2]) => { const s = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, d2 - b), m); s.position.set(a, yy, (b + d2) / 2); root.add(s); });
    }
    if (def.roof) {
      for (let y = r.y; y < r.y + r.h; y += 2) for (let x = r.x; x < r.x + r.w; x += 2) {
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.5), lampMat); lamp.position.set(cx(x), wallH - 0.08, cz(y)); root.add(lamp);
      }
    } else {
      // wall-mounted floodlights for open-roof levels
      for (const [lx, lz] of [[x0 + 0.4, (z0 + z1) / 2], [x1 - 0.4, (z0 + z1) / 2]]) { const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.5, 1.6), lampMat); lamp.position.set(lx, wallH - 1.2, lz); root.add(lamp); }
    }
  });
  // corridor lamps
  for (const z of zones) if (z.room < 0) z.cells.forEach(([x, y], i) => { if (i % 2) return; const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.1, 0.6), lampMat); lamp.position.set(cx(x), def.roof ? wallH - 0.08 : 3.9, cz(y)); root.add(lamp); });

  // ---------- extraction pad ----------
  if (exit) {
    const g = new THREE.Group(); g.position.copy(exit.pos); root.add(g);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.6, 0.25, 40), darkMat); base.position.y = 0.12; base.receiveShadow = true; g.add(base);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xff3030, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.08, 8, 64), ringMat); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.28; g.add(ring);
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xff3030, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.2, wallH, 40, 1, true), beamMat); beam.position.y = wallH / 2; g.add(beam);
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2; const post = new THREE.Mesh(new THREE.BoxGeometry(0.25, 2.4, 0.25), darkMat); post.position.set(Math.cos(a) * 2.6, 1.2, Math.sin(a) * 2.6); g.add(post); const tip = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), ringMat); tip.position.set(Math.cos(a) * 2.6, 2.5, Math.sin(a) * 2.6); g.add(tip); }
    exit.ringMat = ringMat; exit.beamMat = beamMat; exit.ring = ring; exit.active = false;
  }

  // ---------- weather ----------
  weather = makeWeather(T.weather, def.roof, wallH);
  if (weather) root.add(weather.obj);

  // start orientation: face the first door out of the start room
  const sz = zones[zoneOf[Math.floor(start.pos.z / CELL) * W + Math.floor(start.pos.x / CELL)]];
  const fd = sz.doors[0];
  const yaw = fd ? Math.atan2(-(fd.pos.x - start.pos.x), -(fd.pos.z - start.pos.z)) : 0;

  level = {
    def, W, H, grid, zoneOf, zones, doors, items, start: { pos: start.pos, yaw, zone: sz }, exit, bossSpot, wallH,
    bounds: { minX: CELL, maxX: (W - 1) * CELL, minZ: CELL, maxZ: (H - 1) * CELL },
    zoneAt(x, z) { const gx = Math.floor(x / CELL), gy = Math.floor(z / CELL); if (gx < 0 || gy < 0 || gx >= W || gy >= H) return null; const zi = zoneOf[gy * W + gx]; return zi >= 0 ? zones[zi] : null; },
    cellType(x, z) { return at(Math.floor(x / CELL), Math.floor(z / CELL)); },
    // spawn points inside a zone, away from the player and from cover
    spawnPoints(zone, avoid, n, minD = 9) {
      let cells = zone.cells.filter(([x, y]) => !occupied[y * W + x]);
      const far = cells.filter(([x, y]) => Math.hypot(cx(x) - avoid.x, cz(y) - avoid.z) >= minD);
      if (far.length >= Math.min(n, 2)) cells = far;
      cells = cells.map(c => [c, Math.hypot(cx(c[0]) - avoid.x, cz(c[1]) - avoid.z) + Math.random() * 10]).sort((a, b) => b[1] - a[1]).map(a => a[0]);
      const out = [];
      for (let i = 0; i < n; i++) { const c = cells[i % Math.max(1, cells.length)]; out.push(new THREE.Vector3(cx(c[0]) + (Math.random() - 0.5) * 1.6, 0, cz(c[1]) + (Math.random() - 0.5) * 1.6)); }
      return out;
    },
  };
  G.level = level;
  G.bounds = level.bounds;
  return level;

  // Veil cargo: chitin seed pods with a glowing seam (stand-ins for crates, same footprint and collision)
  function alienPod(wide) {
    const g = new THREE.Group(), w = wide ? 2.6 : 1.6, hgt = wide ? 1.3 : 1.5;
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 14), alienMat()); shell.scale.set(w, hgt * 0.95, 1.5); shell.position.y = hgt * 0.47; shell.castShadow = true; shell.receiveShadow = true; g.add(shell);
    const seam = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.025, 6, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(T.accent).multiplyScalar(2.4) })); seam.scale.set(w * 1.01, 1.52, 1); seam.rotation.x = Math.PI / 2; seam.position.y = hgt * 0.47; g.add(seam);
    g.userData.size = new THREE.Vector3(w, hgt, 1.5); return g;
  }
  function alienMat() { return alienMat.m ||= (pbr(TX.wall, 0.5, { color: 0x7050a0, metalness: 0.3, envMapIntensity: 1.2 }) || new THREE.MeshStandardMaterial({ color: 0x3a2850, roughness: 0.35, metalness: 0.4 })); }
  function solidMesh(x0, y0, z0, x1, y1, z1, mat) {
    addCollider(x0, y0, z0, x1, y1, z1, 'prop');
    const m = new THREE.Mesh(worldBox(x0, y0, z0, x1, y1, z1, 2), mat); m.castShadow = true; m.receiveShadow = true; return m;
  }
  // pipes and utility boxes bolted to the room walls (purely visual, flush with the wall)
  function wallDressing(r, rng) {
    const x0 = r.x * CELL, z0 = r.y * CELL, x1 = (r.x + r.w) * CELL, z1 = (r.y + r.h) * CELL;
    const sides = [[x0, z0, x1, z0, 0], [x1, z1, x0, z1, Math.PI], [x0, z1, x0, z0, Math.PI / 2], [x1, z0, x1, z1, -Math.PI / 2]];
    for (const [ax, az, bx, bz, rot] of sides) {
      const len = Math.hypot(bx - ax, bz - az), n = Math.floor(len / 7);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5 + (rng() - 0.5) * 0.4) / n, px = ax + (bx - ax) * t, pz = az + (bz - az) * t;
        const nx = Math.sin(rot), nz = Math.cos(rot);
        if (R.doors.some(d => Math.hypot(cx(d.x) - px, cz(d.y) - pz) < 4)) continue;
        const kind = rng();
        const o = kind < 0.6 ? prop('modular_industrial_pipes_01', { height: 3.2 }) : prop('utility_box_01', { height: 1.3 });
        if (!o) continue;
        o.position.set(px + nx * 0.18, kind < 0.6 ? 1.3 : 0.9, pz + nz * 0.18); o.rotation.y = rot; root.add(o);
      }
    }
  }
  function decorate(def, r, take, coverOK, occ, W, wallH, rng, M) {
    const kind = def.theme.deco, n = 2 + Math.floor(rng() * 3);
    for (let i = 0; i < n; i++) {
      const c = take(coverOK); if (!c) return; occ[c[1] * W + c[0]] = 1;
      const x = cx(c[0]) + (rng() - 0.5), z = cz(c[1]) + (rng() - 0.5);
      if (kind === 'industrial' && REAL && ASSETS.models.barrel_03 && ASSETS.models.portable_generator && ASSETS.models.propane_tank) {
        const pick = rng();
        if (pick < 0.45) { for (let k = 0; k < 3; k++) { const b = prop('barrel_03', { height: 1.05 }); b.position.set(x + (k - 1) * 0.72, 0, z + (k % 2) * 0.55); b.rotation.y = rng() * 6; root.add(b); } addCollider(x - 1.1, 0, z - 0.35, x + 1.1, 1.05, z + 0.9, 'prop'); }
        else if (pick < 0.75) { const g = prop('portable_generator', { width: 1.3 }); g.position.set(x, 0, z); g.rotation.y = rng() * 6; root.add(g); addCollider(x - 0.7, 0, z - 0.7, x + 0.7, g.userData.size.y, z + 0.7, 'prop'); const t = prop('propane_tank', { height: 0.8 }); t.position.set(x + 1.0, 0, z + 0.3); root.add(t); }
        else { for (let k = 0; k < 4; k++) { const t = prop('propane_tank', { height: 0.85 }); t.position.set(x + (k % 2) * 0.5 - 0.25, 0, z + Math.floor(k / 2) * 0.5 - 0.25); t.rotation.y = rng() * 6; root.add(t); } addCollider(x - 0.55, 0, z - 0.55, x + 0.55, 0.85, z + 0.55, 'prop'); }
      } else if (kind === 'industrial') {
        for (let k = 0; k < 3; k++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.3, 16), new THREE.MeshStandardMaterial({ color: k % 2 ? 0xb8401a : 0x3a5a7a, metalness: 0.6, roughness: 0.5 })); b.position.set(x + (k - 1) * 0.95, 0.65, z + (k % 2) * 0.5); b.castShadow = true; root.add(b); }
        addCollider(x - 1.5, 0, z - 0.5, x + 1.5, 1.3, z + 1.0, 'prop');
        const haz = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.12, 16), M.neonA); haz.position.set(x, 1.0, z); root.add(haz);
      } else if (kind === 'lab') {
        if (rng() < 0.5) {
          const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 2.6, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0xbfe8ff, metalness: 0.1, roughness: 0.05, transparent: true, opacity: 0.25, side: THREE.DoubleSide })); tube.position.set(x, 1.6, z); root.add(tube);
          const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 1.8, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x40ff90).multiplyScalar(1.3), transparent: true, opacity: 0.6 })); liquid.position.set(x, 1.3, z); root.add(liquid);
          const spec = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), M.darkMat); spec.position.set(x, 1.6, z); root.add(spec); world.animated.push({ type: 'bob', m: spec, y0: 1.6, ph: rng() * 6 });
          for (const yy of [0.15, 3.0]) { const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.3, 20), M.darkMat); cap.position.set(x, yy, z); root.add(cap); }
          addCollider(x - 0.7, 0, z - 0.7, x + 0.7, 3.1, z + 0.7, 'prop');
        } else {
          const t = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.1, 1.1), new THREE.MeshStandardMaterial({ color: 0xe8eef2, metalness: 0.2, roughness: 0.3 })); t.position.set(x, 1.0, z); t.castShadow = true; root.add(t);
          const legs = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.95, 0.9), M.darkMat); legs.position.set(x, 0.48, z); root.add(legs);
          const scr = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.05), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x30ffd0).multiplyScalar(1.4) })); scr.position.set(x - 0.5, 1.35, z - 0.3); scr.rotation.x = -0.2; root.add(scr);
          addCollider(x - 1.2, 0, z - 0.55, x + 1.2, 1.05, z + 0.55, 'prop');
        }
      } else if (kind === 'alien') { // crystal clusters growing out of the deck, ribbed chitin stalks
        const cry = new THREE.MeshStandardMaterial({ color: 0x60e8ff, emissive: new THREE.Color(rng() < 0.5 ? T.accent : T.accent2), emissiveIntensity: 1.1, metalness: 0.2, roughness: 0.1, transparent: true, opacity: 0.9 });
        for (let k = 0; k < 5; k++) { const h = 0.8 + rng() * 2.2; const cr = new THREE.Mesh(new THREE.OctahedronGeometry(0.35 + rng() * 0.25, 0), cry); cr.scale.set(1, h * 1.6, 1); cr.position.set(x + (rng() - 0.5) * 1.4, h * 0.5, z + (rng() - 0.5) * 1.4); cr.rotation.set((rng() - 0.5) * 0.6, rng() * 3, (rng() - 0.5) * 0.6); root.add(cr); }
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.45, wallH * 0.8, 7, 6), alienMat()); stalk.position.set(x - 0.9, wallH * 0.4, z + 0.8); stalk.rotation.z = (rng() - 0.5) * 0.3; root.add(stalk);
        addCollider(x - 1, 0, z - 1, x + 1, 1.8, z + 1, 'prop');
      } else if (kind === 'fallout') { // leaking waste drums, rubble, a warning sign
        const glowG = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x8aff30).multiplyScalar(1.6) });
        if (REAL && ASSETS.models.barrel_03 && rng() < 0.6) {
          for (let k = 0; k < 3; k++) { const b = prop('barrel_03', { height: 1.05 }); b.position.set(x + (k - 1) * 0.72, 0, z + (k % 2) * 0.55); b.rotation.set(k === 2 ? 1.45 : 0, rng() * 6, 0); if (k === 2) b.position.y = 0.36; root.add(b); }
          const pool = new THREE.Mesh(new THREE.CircleGeometry(0.9, 20), glowG); pool.rotation.x = -Math.PI / 2; pool.position.set(x + 0.9, 0.02, z + 0.6); root.add(pool);
          addCollider(x - 1.1, 0, z - 0.35, x + 1.1, 1.05, z + 0.9, 'prop');
        } else {
          const rub = pbr(TX.wall, 0.5, { color: 0x9a9080 }) || M.darkMat;
          for (let k = 0; k < 6; k++) { const sz = 0.3 + rng() * 0.7; const b = new THREE.Mesh(new THREE.DodecahedronGeometry(sz, 0), rub); b.position.set(x + (rng() - 0.5) * 1.8, sz * 0.5, z + (rng() - 0.5) * 1.8); b.rotation.set(rng() * 3, rng() * 3, rng() * 3); b.castShadow = true; root.add(b); }
          const sign = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.04), new THREE.MeshStandardMaterial({ color: 0xffd020, emissive: 0x302800, roughness: 0.6 })); sign.position.set(x, 1.6, z); sign.rotation.set(0.1, rng() * 3, 0.785); root.add(sign);
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 6), M.darkMat); post.position.set(x, 0.8, z); root.add(post);
          addCollider(x - 1, 0, z - 1, x + 1, 1.2, z + 1, 'prop');
        }
      } else if (kind === 'abyss') { // bioluminescent anemones and swaying kelp
        const stem = new THREE.MeshStandardMaterial({ color: 0x1a3a30, roughness: 0.6 });
        for (let k = 0; k < 4; k++) { const h = 2 + rng() * (wallH - 3); const kelp = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, h, 5, 4), stem); kelp.position.set(x + (rng() - 0.5) * 1.6, h / 2, z + (rng() - 0.5) * 1.6); root.add(kelp); world.animated.push({ type: 'sway', m: kelp, ph: rng() * 6 }); }
        const bulb = new THREE.MeshStandardMaterial({ color: 0x103830, emissive: new THREE.Color(rng() < 0.5 ? T.accent : T.accent2), emissiveIntensity: 1.4, roughness: 0.3 });
        for (let k = 0; k < 3; k++) { const s = 0.25 + rng() * 0.3; const an = new THREE.Mesh(new THREE.SphereGeometry(s, 12, 8), bulb); an.scale.y = 0.7; an.position.set(x + (rng() - 0.5) * 1.4, s * 0.5, z + (rng() - 0.5) * 1.4); root.add(an); world.animated.push({ type: 'pulse', m: an, s, ph: rng() * 6 }); }
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.8, 1), pbr(TX.wall, 0.5, { color: 0x6a8a90 }) || M.darkMat); rock.scale.y = 0.6; rock.position.set(x, 0.3, z); rock.castShadow = true; root.add(rock);
        addCollider(x - 1, 0, z - 1, x + 1, 1.2, z + 1, 'prop');
      } else if (kind === 'ice') {
        const iceMat = new THREE.MeshStandardMaterial({ color: 0xbfe6ff, emissive: 0x2a80c0, emissiveIntensity: 0.6, metalness: 0.1, roughness: 0.08, transparent: true, opacity: 0.85 });
        for (let k = 0; k < 4; k++) { const h = 1 + rng() * 2.2; const cr = new THREE.Mesh(new THREE.ConeGeometry(0.3 + rng() * 0.3, h, 5), iceMat); cr.position.set(x + (rng() - 0.5) * 1.6, h / 2, z + (rng() - 0.5) * 1.6); cr.rotation.set((rng() - 0.5) * 0.5, rng() * 3, (rng() - 0.5) * 0.5); root.add(cr); }
        const drift = new THREE.Mesh(new THREE.SphereGeometry(1.3, 16, 8), new THREE.MeshStandardMaterial({ color: 0xf2f8ff, roughness: 0.9 })); drift.scale.set(1, 0.3, 1); drift.position.set(x, 0, z); root.add(drift);
        addCollider(x - 1, 0, z - 1, x + 1, 1.6, z + 1, 'prop');
      } else {
        const podMat = new THREE.MeshStandardMaterial({ color: 0x5a1a3a, emissive: 0xff2a8a, emissiveIntensity: 1.2, roughness: 0.3, metalness: 0.1 });
        for (let k = 0; k < 3; k++) { const s = 0.45 + rng() * 0.4; const pod = new THREE.Mesh(new THREE.SphereGeometry(s, 14, 10), podMat); pod.scale.y = 1.3; pod.position.set(x + (rng() - 0.5) * 1.6, s * 1.1, z + (rng() - 0.5) * 1.6); root.add(pod); world.animated.push({ type: 'pulse', m: pod, s, ph: rng() * 6 }); }
        const tend = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.4, wallH, 8), new THREE.MeshStandardMaterial({ color: 0x3a1020, roughness: 0.4, metalness: 0.2 })); tend.position.set(x + 0.8, wallH / 2, z - 0.8); tend.rotation.z = 0.15; root.add(tend);
        addCollider(x - 1, 0, z - 1, x + 1, 1.4, z + 1, 'prop');
      }
    }
  }
}

function makeWeather(kind, roof, wallH) {
  if (!kind) return null;
  if (kind === 'rain') {
    const N = G.quality === 0 ? (G.touch ? 800 : 1500) : 3500, pos = new Float32Array(N * 6), vel = new Float32Array(N);
    for (let i = 0; i < N; i++) { const x = (Math.random() - 0.5) * 80, y = Math.random() * 30, z = (Math.random() - 0.5) * 80; pos.set([x, y, z, x + 0.04, y + 0.7, z], i * 6); vel[i] = 20 + Math.random() * 8; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    const obj = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x8090c0, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false }));
    obj.frustumCulled = false;
    return { kind, obj, pos, vel, N, line: true };
  }
  const N = kind === 'ash' ? (G.quality === 0 ? 900 : 2200) : kind === 'bubbles' ? (G.touch ? 300 : 600) : kind === 'snow' ? (G.quality === 0 ? (G.touch ? 800 : 1500) : 3000) : (G.touch ? 400 : 700);
  const pos = new Float32Array(N * 3), vel = new Float32Array(N * 3);
  const top = roof ? wallH - 0.2 : 26;
  for (let i = 0; i < N; i++) {
    pos.set([(Math.random() - 0.5) * 60, Math.random() * top, (Math.random() - 0.5) * 60], i * 3);
    if (kind === 'snow') vel.set([(Math.random() - 0.5) * 1.5 + 1.2, -(1.5 + Math.random() * 1.5), (Math.random() - 0.5) * 1.5], i * 3);
    else if (kind === 'ash') vel.set([(Math.random() - 0.5) * 0.8 + 0.5, -(0.5 + Math.random() * 0.7), (Math.random() - 0.5) * 0.8], i * 3);
    else if (kind === 'bubbles') vel.set([(Math.random() - 0.5) * 0.2, 0.8 + Math.random() * 1.2, (Math.random() - 0.5) * 0.2], i * 3);
    else if (kind === 'spores') vel.set([(Math.random() - 0.5) * 0.4, 0.2 + Math.random() * 0.4, (Math.random() - 0.5) * 0.4], i * 3);
    else vel.set([(Math.random() - 0.5) * 0.15, (Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.15], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  const col = kind === 'snow' ? 0xffffff : kind === 'ash' ? 0x9a9488 : kind === 'bubbles' ? 0xa0fff0 : kind === 'motes' ? 0x60d0ff : kind === 'spores' ? 0xff60c0 : 0xd8fff0;
  const mat = new THREE.PointsMaterial({ color: col, size: kind === 'snow' ? 0.12 : kind === 'ash' ? 0.07 : kind === 'bubbles' ? 0.08 : kind === 'motes' ? 0.06 : kind === 'spores' ? 0.1 : 0.04, map: makeGlow(64), transparent: true, opacity: kind === 'snow' ? 0.85 : kind === 'ash' ? 0.7 : 0.6, depthWrite: false, blending: kind === 'snow' || kind === 'ash' ? THREE.NormalBlending : THREE.AdditiveBlending, sizeAttenuation: true });
  const obj = new THREE.Points(g, mat); obj.frustumCulled = false;
  return { kind, obj, pos, vel, N, top };
}

export function disposeLevel(scene) {
  if (root) { scene.remove(root); disposeTree(root); root = null; }
  colliders.length = 0; world.animated.length = 0; weather = null; level = null; G.level = null;
}

// Light the areas closest to the player with a fixed pool of point lights (avoids shader recompiles).
let lightZone = -2;
function updateZoneLights(p) {
  if (!level) return;
  const z = level.zoneAt(p.x, p.z), id = z ? z.id : -1;
  if (id === lightZone) return;
  lightZone = id;
  const sorted = level.zones.map(zz => [zz, zz.center.distanceTo(p) - (zz.room >= 0 ? 6 : 0)]).sort((a, b) => a[1] - b[1]).slice(0, zoneLights.length);
  sorted.forEach(([zz], i) => {
    const L = zoneLights[i];
    L.l.position.set(zz.center.x, level.wallH - 1.2, zz.center.z);
    const size = zz.cells.length;
    L.target = zz.room >= 0 ? clamp(25 + size * 1.2, 30, 90) : 14;
    L.l.distance = zz.room >= 0 ? 14 + Math.sqrt(size) * 4 : 12;
  });
}

const _dummy = new THREE.Vector3();
export function updateWorld(dt, camPos) {
  if (!level) return;
  if (skyMat) skyMat.uniforms.uTime.value += dt;
  updateZoneLights(camPos);
  for (const L of zoneLights) L.l.intensity = damp(L.l.intensity, L.target * (G.quality === 0 ? 0.7 : 1), 3, dt);
  // doors
  for (const d of level.doors) {
    const target = d.want ? 1 : 0;
    const prev = d.open;
    d.open = clamp(d.open + (target > d.open ? dt * 2.6 : -dt * 3.2), 0, 1);
    for (const { p, s } of d.panels) p.position.x = s * d.open * 1.95;
    const solid = d.open < 0.75;
    if (solid) { d.col.min.copy(d.closedMin); d.col.max.copy(d.closedMax); } else { d.col.min.set(0, -50, 0); d.col.max.set(0, -49, 0); }
    if (prev === 0 && d.open > 0) A.sfxDoor(d.pos, true);
    if (prev > 0.98 && d.open < 0.98 && !d.want) A.sfxDoor(d.pos, false);
    const c = d.lock ? 0xff2a2a : d.sealed ? 0xff8a10 : 0x30ff9a;
    d.statusMat.color.setHex(c).multiplyScalar(d.sealed ? 2 + Math.sin(G.time * 8) : 2);
  }
  // exit
  const ex = level.exit;
  if (ex) {
    const col = ex.active ? 0x40ff90 : 0xff3030;
    ex.ringMat.color.setHex(col).multiplyScalar(ex.active ? 2.5 + Math.sin(G.time * 5) : 1.2);
    ex.beamMat.color.setHex(col); ex.beamMat.opacity = ex.active ? 0.22 + Math.sin(G.time * 4) * 0.06 : 0.05;
    ex.ring.rotation.z += dt * (ex.active ? 2 : 0.3);
    if (ex.active && Math.random() < dt * 20) glowAt(ex.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 4, 0.3, (Math.random() - 0.5) * 4)), [0.4, 3, 1], 0.15, 1.2, new THREE.Vector3(0, 3, 0));
  }
  for (const a of world.animated) {
    if (a.type === 'bob') a.m.position.y = a.y0 + Math.sin(G.time * 1.2 + a.ph) * 0.15;
    else if (a.type === 'sway') { a.m.rotation.z = Math.sin(G.time * 0.9 + a.ph) * 0.12; a.m.rotation.x = Math.cos(G.time * 0.7 + a.ph) * 0.1; }
    else if (a.type === 'pulse') { const k = 1 + Math.sin(G.time * 2 + a.ph) * 0.07; a.m.scale.set(k, 1.3 * k, k); }
  }
  // weather follows the camera
  const w = weather;
  if (w) {
    const p = w.pos;
    if (w.line) {
      for (let i = 0; i < w.N; i++) {
        const o = i * 6; let y = p[o + 1] - w.vel[i] * dt, x = p[o], z = p[o + 2];
        if (y < 0 || Math.abs(x - camPos.x) > 40 || Math.abs(z - camPos.z) > 40) { y = 20 + Math.random() * 12; x = camPos.x + (Math.random() - 0.5) * 80; z = camPos.z + (Math.random() - 0.5) * 80; }
        p[o] = x; p[o + 1] = y; p[o + 2] = z; p[o + 3] = x + 0.04; p[o + 4] = y + 0.7; p[o + 5] = z;
      }
    } else {
      const v = w.vel;
      for (let i = 0; i < w.N; i++) {
        const o = i * 3;
        p[o] += v[o] * dt + (w.kind === 'snow' ? Math.sin(G.time + i) * 0.4 * dt : 0); p[o + 1] += v[o + 1] * dt; p[o + 2] += v[o + 2] * dt;
        if (p[o + 1] < 0 || p[o + 1] > w.top || Math.abs(p[o] - camPos.x) > 30 || Math.abs(p[o + 2] - camPos.z) > 30) {
          p[o] = camPos.x + (Math.random() - 0.5) * 60; p[o + 2] = camPos.z + (Math.random() - 0.5) * 60;
          p[o + 1] = w.kind === 'snow' ? w.top * (0.6 + Math.random() * 0.4) : w.kind === 'spores' ? Math.random() * 0.5 : Math.random() * w.top;
        }
      }
    }
    w.obj.geometry.attributes.position.needsUpdate = true;
  }
}
