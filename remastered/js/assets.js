// Loads the remaster's real assets: Poly Haven PBR textures, props and HDRI (all CC0).
// If anything fails to load, the game falls back to its procedural art.
import { THREE, G } from './core.js';

// Downscale a texture's image (keeps aspect ratio); used on phones to save graphics memory.
function shrink(t, max) {
  const img = t && t.image;
  if (!img || !img.width || Math.max(img.width, img.height) <= max) return;
  const k = max / Math.max(img.width, img.height), c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  t.image = c; t.needsUpdate = true;
}
function shrinkAll(max) {
  const seen = new Set(), one = (t) => { if (t && !seen.has(t)) { seen.add(t); shrink(t, max); } };
  for (const s of Object.values(ASSETS.tex)) { one(s.map); one(s.normal); one(s.arm); }
  for (const m of [...Object.values(ASSETS.models), ...Object.values(ASSETS.guns), ...Object.values(ASSETS.enemies), ...Object.values(ASSETS.props), ...Object.values(ASSETS.hands)]) m.scene.traverse((o) => { if (o.isMesh && o.material) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) one(o.material[k]); });
}
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

export const ASSETS = { tex: {}, models: {}, guns: {}, enemies: {}, props: {}, hands: {}, robot: null, hdr: null, failed: [] };

const TEXTURES = ['concrete_floor_worn_001', 'metal_plate_02', 'factory_wall', 'rusty_metal_sheet', 'painted_metal_shutter'];
// Weapons with a scanned-style model (made with Tripo from concept art); the rest use procedural models.
export const GUN_MODELS = ['pistol', 'smg', 'rifle', 'shotgun', 'sniper', 'plasma', 'rocket', 'launcher', 'rail', 'flame', 'tesla', 'cryo', 'minigun'];
// Enemies made with Tripo from concept art, rigged and animated there (clips: idle, walk, run, attack, fall).
export const ENEMY_MODELS = ['trooper', 'juggernaut', 'spitter', 'ripper', 'volatile'];
const MODELS = ['old_military_crate', 'barrel_03', 'propane_tank', 'utility_box_01', 'portable_generator', 'modular_industrial_pipes_01'];

// binary assets (robot .glb, sky .hdr) are shipped base64-wrapped in JSON so the artifact host can serve them
async function unpack(url) {
  const j = await (await fetch(url)).json();
  const bin = atob(j.b64), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

// Lite mode lasts for one load only (tapped from the loading screen); it never sticks.
export const LITE = (() => {
  try {
    localStorage.removeItem('iv_lite'); // clear the old sticky setting from earlier builds
    const once = sessionStorage.getItem('iv_lite_once') === '1';
    sessionStorage.removeItem('iv_lite_once');
    return once;
  } catch (e) { return false; }
})();
export async function loadAssets(onProgress = () => { }) {
  if (LITE) { onProgress(1); return ASSETS; } // Lite mode: original procedural art, far less memory
  const tl = new THREE.TextureLoader(), gl = new GLTFLoader(), hl = new RGBELoader();
  const jobs = [];
  let done = 0;
  const track = (p) => { jobs.push(p); p.finally(() => onProgress(++done / jobs.length)); return p; };
  const tex = (url, srgb) => new Promise((res) => tl.load(url, (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; res(t);
  }, undefined, () => res(null)));

  for (const name of TEXTURES) {
    track(Promise.all([tex(`assets/textures/${name}/Diffuse.jpg`, true), tex(`assets/textures/${name}/nor_gl.jpg`), tex(`assets/textures/${name}/arm.jpg`)])
      .then(([map, normal, arm]) => { if (map && normal && arm) ASSETS.tex[name] = { map, normal, arm }; else ASSETS.failed.push(name + ' texture'); }));
  }
  for (const name of MODELS) {
    const url = `assets/models/${name}/${name}.json`;
    track(gl.loadAsync(url).catch(() => gl.loadAsync(url)).then((g) => {
      const scene = g.scene;
      scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.geometry.userData.shared = true; if (o.material) { o.material.envMapIntensity = 0.9; o.material.userData.shared = true; } } });
      const box = new THREE.Box3().setFromObject(scene);
      ASSETS.models[name] = { scene, size: box.getSize(new THREE.Vector3()), min: box.min.clone() };
    }).catch((err) => { ASSETS.failed.push(name); console.warn('IRONVEIL: model failed to load, using simple shapes instead:', name, err); }));
  }
  for (const id of GUN_MODELS) {
    track(unpack(`assets/guns/${id}.json`).then((buf) => gl.parseAsync(buf, '')).then((g) => {
      g.scene.traverse((o) => { if (o.isMesh) { o.geometry.userData.shared = true; o.material.userData.shared = true; } });
      ASSETS.guns[id] = { scene: g.scene };
    }).catch((err) => { ASSETS.failed.push(id + ' model'); console.warn('IRONVEIL: gun model failed to load, using the procedural one:', id, err); }));
  }
  for (const id of ENEMY_MODELS) track(loadEnemy(id));
  track(loadProp('powercell'));
  for (const id of ['grip', 'cradle']) { // gloved hands for the first-person view
    track(unpack(`assets/hands/${id}.json`).then((buf) => gl.parseAsync(buf, '')).then((g) => {
      g.scene.traverse((o) => { if (o.isMesh) { o.geometry.userData.shared = true; o.material.userData.shared = true; } });
      ASSETS.hands[id] = { scene: g.scene };
    }).catch((err) => { ASSETS.failed.push(id + ' hand'); console.warn('IRONVEIL: hand model failed to load, using the simple glove:', id, err); }));
  }
  track(unpack('assets/hdri/kloppenheim_02.json').then((buf) => {
    const d = hl.parse(buf);
    const t = new THREE.DataTexture(d.data, d.width, d.height, THREE.RGBAFormat, d.type);
    t.colorSpace = THREE.LinearSRGBColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.flipY = true;
    t.mapping = THREE.EquirectangularReflectionMapping; t.needsUpdate = true; ASSETS.hdr = t;
  }).catch(() => { ASSETS.failed.push('night-sky lighting'); }));

  await Promise.all(jobs);
  if (G.touch) shrinkAll(512); // phones: quarter the graphics memory the textures use
  return ASSETS;
}


// Hit areas for a rigged humanoid: one sphere per bone, fitted to the skin that bone moves, so shots land on whatever
// shape the creature has and follow its limbs. Centres are in each bone's own space, radii in model units.
function fitBoneSpheres(scene) {
  let sm = null; scene.traverse((o) => { if (o.isSkinnedMesh && !sm) sm = o; }); if (!sm) return null;
  const P = sm.geometry.attributes.position, J = sm.geometry.attributes.skinIndex, W = sm.geometry.attributes.skinWeight, sk = sm.skeleton;
  const own = sk.bones.map(() => []), get = (a, i, k) => (k === 0 ? a.getX(i) : k === 1 ? a.getY(i) : k === 2 ? a.getZ(i) : a.getW(i));
  for (let i = 0; i < P.count; i++) {
    let b = 0; for (let k = 1; k < 4; k++) if (get(W, i, k) > get(W, i, b)) b = k;
    own[get(J, i, b)].push(new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(sm.bindMatrix));
  }
  const out = [];
  own.forEach((vs, i) => {
    const name = sk.bones[i].name; if (vs.length < P.count * 0.006) return;
    const c = vs.reduce((a, v) => a.add(v), new THREE.Vector3()).divideScalar(vs.length);
    const d = vs.map((v) => v.distanceTo(c)).sort((a, b) => a - b);
    out.push({ bone: name, c: c.applyMatrix4(sk.boneInverses[i]), r: d[Math.floor(d.length * 0.72)], part: 'body' });
  });
  // whichever bone carries the most skin counts as the head (some short-necked creatures hang theirs on the neck bones) and the chest
  const first = (names) => names.map((n) => out.find((o) => o.bone === n)).find(Boolean);
  const head = first(['Head', 'NeckTwist02', 'NeckTwist01']), chest = first(['Spine02', 'Spine01', 'Waist', 'Pelvis', 'Hip']);
  if (!chest) return null;
  if (head) head.part = 'head';
  return [...(head ? [head] : [{ ...chest, r: 0.001 }]), chest, ...out.filter((o) => o !== head && o !== chest)]; // [1] is the point the game aims at
}
// One creature model (base64 .glb from Tripo, rigged + animated, or static), loaded when a mission needs it.
const _gl = new GLTFLoader();
function loadEnemy(id) {
  if (ASSETS.enemies[id]) return Promise.resolve();
  const gl = _gl;
  return unpack(`assets/enemies/${id}.json`).then((buf) => gl.parseAsync(buf, '')).then((g) => {
      let mat = null;
      g.scene.traverse((o) => { if (o.isMesh) { o.geometry.userData.shared = true; mat ||= o.material; } });
      if (!g.animations.length) { g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; } }); }
      g.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(g.scene, true);
      let spheres = null; const hip = g.scene.getObjectByName('Hip');
      if (hip && hip.isBone && g.animations.some((c) => c.name === 'idle')) { // humanoids: stand the hips over the origin, where the game aims and tests hits
        const w = hip.getWorldPosition(new THREE.Vector3()), mid = new THREE.Group(); mid.name = 'centred';
        mid.add(...g.scene.children); g.scene.add(mid); mid.position.set(-w.x, 0, -w.z); g.scene.updateMatrixWorld(true);
        spheres = fitBoneSpheres(g.scene);
      }
      // Keep the clips in place: the creature moves by game logic, not by the animation's root motion. Tripo's clips carry
      // the hips forward (run/walk/shoot travel up to ~3 m a loop), so pin the horizontal part of the hip and root tracks to
      // the rest pose (each clip starts from a different spot, up to a metre off) and keep only the vertical part (bobbing, crouching, falling down).
      const bones = {}; g.scene.traverse((o) => { if (o.isBone) bones[o.name] = o; });
      const up = new THREE.Vector3(), inv = new THREE.Matrix4(), k = new THREE.Vector3(), h0 = new THREE.Vector3();
      for (const clip of g.animations) for (const tr of clip.tracks) {
        const [name, prop] = tr.name.split('.'); const b = bones[name];
        if (prop !== 'position' || !b || (b.parent && b.parent.isBone && !(b.parent.parent && !b.parent.parent.isBone))) continue; // top bone and its children only
        inv.copy(b.parent.matrixWorld).invert(); up.set(0, 1, 0).transformDirection(inv); // world up, in the track's own frame
        const v = tr.values; h0.copy(b.position); h0.addScaledVector(up, -h0.dot(up));
        for (let i = 0; i < v.length; i += 3) { const d = k.fromArray(v, i).dot(up); k.copy(up).multiplyScalar(d).add(h0); k.toArray(v, i); }
      }
      ASSETS.enemies[id] = { scene: g.scene, animations: g.animations, material: mat, height: box.max.y - box.min.y, minY: box.min.y, box, spheres };
    }).catch((err) => { ASSETS.failed.push(id + ' model'); console.warn('IRONVEIL: enemy model failed to load, using the procedural one:', id, err); });
}

// Static models made with Tripo (objective items): base64 .glb, centred and measured.
function loadProp(id) {
  if (ASSETS.props[id]) return Promise.resolve();
  return unpack(`assets/props/${id}.json`).then((buf) => _gl.parseAsync(buf, '')).then((g) => {
    g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.geometry.userData.shared = true; if (o.material) o.material.userData.shared = true; } });
    const box = new THREE.Box3().setFromObject(g.scene);
    ASSETS.props[id] = { scene: g.scene, size: box.getSize(new THREE.Vector3()), center: box.getCenter(new THREE.Vector3()), min: box.min.clone() };
  }).catch((err) => { console.warn('IRONVEIL: prop failed to load:', id, err); });
}
const _tl = new THREE.TextureLoader();
function loadTex(name) {
  if (ASSETS.tex[name]) return Promise.resolve();
  const tex = (url, srgb) => new Promise((res) => _tl.load(url, (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (G.touch) shrink(t, 512); res(t); }, undefined, () => res(null)));
  return Promise.all([tex(`assets/textures/${name}/Diffuse.jpg`, true), tex(`assets/textures/${name}/nor_gl.jpg`), tex(`assets/textures/${name}/arm.jpg`)])
    .then(([map, normal, arm]) => { if (map && normal && arm) ASSETS.tex[name] = { map, normal, arm }; else ASSETS.failed.push(name + ' texture'); });
}
function freeTree(root) { root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) if (o.material[k]) o.material[k].dispose(); o.material.dispose(); } }); }
// Before a mission: load its creature models and surface textures, and release the ones the last mission used that this
// one doesn't (keeps graphics memory to one mission's worth on low-end PCs and phones).
export async function loadLevelAssets(def, onProgress = () => { }) {
  if (LITE) { onProgress(1); return; }
  const needE = new Set(def.enemyModels || ENEMY_MODELS), needT = new Set(def.theme.tex ? Object.values(def.theme.tex) : TEXTURES);
  for (const id of Object.keys(ASSETS.enemies)) if (!needE.has(id)) { freeTree(ASSETS.enemies[id].scene); delete ASSETS.enemies[id]; }
  for (const name of Object.keys(ASSETS.tex)) if (!needT.has(name)) { const t = ASSETS.tex[name]; t.map.dispose(); t.normal.dispose(); t.arm.dispose(); delete ASSETS.tex[name]; for (const k of Object.keys(texCache)) if (k.startsWith(name + '@')) { const c = texCache[k]; c.map.dispose(); c.normal.dispose(); c.arm.dispose(); delete texCache[k]; } }
  const jobs = [...[...needE].map(loadEnemy), ...[...needT].map(loadTex)];
  let done = 0; jobs.forEach((p) => p.finally(() => onProgress(++done / jobs.length)));
  await Promise.all(jobs);
  if (G.touch) shrinkAll(512);
}

// PBR material from a Poly Haven texture set (ARM = ambient occlusion / roughness / metalness packed in R/G/B)
const texCache = {};
export function pbr(name, repeat = 1, opts = {}) {
  const s = ASSETS.tex[name];
  if (!s) return null;
  // one set of GPU textures per texture+tiling, shared by every material that uses it (phones run out of memory otherwise)
  const key = name + '@' + repeat;
  const t = texCache[key] || (texCache[key] = (() => {
    const c = (x0) => { const x = x0.clone(); x.repeat.set(repeat, repeat); x.needsUpdate = true; return x; };
    return { map: c(s.map), normal: c(s.normal), arm: c(s.arm) };
  })());
  return new THREE.MeshStandardMaterial({
    map: t.map, normalMap: t.normal, aoMap: t.arm, roughnessMap: t.arm, metalnessMap: t.arm,
    roughness: 1, metalness: 1, envMapIntensity: 0.8, ...opts,
  });
}

// Static prop clone scaled so its largest horizontal side (or its height) matches the target in metres
export function prop(name, { width, height } = {}) {
  const m = ASSETS.models[name];
  if (!m) return null;
  const o = m.scene.clone(true);
  const k = height ? height / m.size.y : width / Math.max(m.size.x, m.size.z);
  o.scale.setScalar(k);
  o.position.y = -m.min.y * k;
  const g = new THREE.Group(); g.add(o);
  g.userData.size = m.size.clone().multiplyScalar(k);
  return g;
}
