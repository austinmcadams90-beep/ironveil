// Loads the remaster's real assets: Poly Haven PBR textures, props and HDRI (all CC0) and the CC0
// "RobotExpressive" animated robot by Quaternius. If anything fails to load, the game falls back to its procedural art.
import { THREE } from './core.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

export const ASSETS = { tex: {}, models: {}, robot: null, hdr: null };

const TEXTURES = ['concrete_floor_worn_001', 'metal_plate_02', 'factory_wall', 'rusty_metal_sheet', 'painted_metal_shutter'];
const MODELS = ['old_military_crate', 'barrel_03', 'propane_tank', 'utility_box_01', 'portable_generator', 'modular_industrial_pipes_01'];

// binary assets (robot .glb, sky .hdr) are shipped base64-wrapped in JSON so the artifact host can serve them
async function unpack(url) {
  const j = await (await fetch(url)).json();
  const bin = atob(j.b64), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

export async function loadAssets(onProgress = () => { }) {
  const tl = new THREE.TextureLoader(), gl = new GLTFLoader(), hl = new RGBELoader();
  const jobs = [];
  let done = 0;
  const track = (p) => { jobs.push(p); p.finally(() => onProgress(++done / jobs.length)); return p; };
  const tex = (url, srgb) => new Promise((res) => tl.load(url, (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; res(t);
  }, undefined, () => res(null)));

  for (const name of TEXTURES) {
    track(Promise.all([tex(`assets/textures/${name}/Diffuse.jpg`, true), tex(`assets/textures/${name}/nor_gl.jpg`), tex(`assets/textures/${name}/arm.jpg`)])
      .then(([map, normal, arm]) => { if (map && normal && arm) ASSETS.tex[name] = { map, normal, arm }; }));
  }
  for (const name of MODELS) {
    track(gl.loadAsync(`assets/models/${name}/${name}.json`).then((g) => {
      const scene = g.scene;
      scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.geometry.userData.shared = true; if (o.material) { o.material.envMapIntensity = 0.9; o.material.userData.shared = true; } } });
      const box = new THREE.Box3().setFromObject(scene);
      ASSETS.models[name] = { scene, size: box.getSize(new THREE.Vector3()), min: box.min.clone() };
    }).catch(() => { }));
  }
  track(unpack('assets/robot/RobotExpressive.json').then((buf) => gl.parseAsync(buf, 'assets/robot/')).then((g) => {
    // measure after the rig's x100 scale has been applied to the world matrices (precise box follows the skinned vertices)
    g.scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(g.scene, true);
    ASSETS.robot = { scene: g.scene, animations: g.animations, height: box.max.y - box.min.y, minY: box.min.y };
  }).catch(() => { }));
  track(unpack('assets/hdri/kloppenheim_02.json').then((buf) => {
    const d = hl.parse(buf);
    const t = new THREE.DataTexture(d.data, d.width, d.height, THREE.RGBAFormat, d.type);
    t.colorSpace = THREE.LinearSRGBColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.flipY = true;
    t.mapping = THREE.EquirectangularReflectionMapping; t.needsUpdate = true; ASSETS.hdr = t;
  }).catch(() => { }));

  await Promise.all(jobs);
  return ASSETS;
}

// PBR material from a Poly Haven texture set (ARM = ambient occlusion / roughness / metalness packed in R/G/B)
export function pbr(name, repeat = 1, opts = {}) {
  const s = ASSETS.tex[name];
  if (!s) return null;
  const c = (t) => { const x = t.clone(); x.repeat.set(repeat, repeat); x.needsUpdate = true; return x; };
  return new THREE.MeshStandardMaterial({
    map: c(s.map), normalMap: c(s.normal), aoMap: c(s.arm), roughnessMap: c(s.arm), metalnessMap: c(s.arm),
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
