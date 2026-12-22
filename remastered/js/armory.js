// Armory: pause-screen 3D viewer for the weapons the player owns.
// Uses its own small renderer while open and releases it on close, so the game's graphics memory is untouched.
import * as THREE from 'three';
import { WEAPONS, arsenal, buildViewModel, stat } from './weapons.js';
import { ASSETS } from './assets.js';

const $ = (id) => document.getElementById(id);
let R = null, scene, cam, env = null, holder = null, cur = null, raf = 0;
let yaw = 0.6, pitch = 0.18, dist = 1.25, spin = true, idle = 0;
const ptrs = new Map(); let pinch0 = 0, dist0 = 0;

// scale every gun to the same on-screen length so small pistols and long rifles both fill the view
function frame(obj) {
  const box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const k = 0.9 / Math.max(size.x, size.y, size.z);
  obj.position.copy(c).multiplyScalar(-k); obj.scale.setScalar(k);
}

function show(id) {
  if (!R) return;
  cur = id;
  if (holder) scene.remove(holder);
  holder = new THREE.Group();
  const b = buildViewModel(id), g = b.g;
  g.visible = true; g.position.set(0, 0, 0); g.rotation.set(0, 0, 0);
  g.traverse((o) => { if (o.isMesh && o.material && o.material.isMeshStandardMaterial) o.material.envMapIntensity = 1; });
  const inner = new THREE.Group(); inner.add(g); inner.rotation.y = Math.PI / 2; // muzzle points right in the default view
  const wrap = new THREE.Group(); wrap.add(inner); frame(wrap); holder.add(wrap);
  scene.add(holder);
  const w = WEAPONS.find((x) => x.id === id), s = arsenal.state[id];
  $('arName').textContent = w.name; $('arCls').textContent = w.cls + (s.level ? ` · MK ${s.level + 1}` : '');
  $('arDesc').textContent = w.desc || '';
  const rows = [
    ['DAMAGE', stat(w, 'dmg') * (w.pellets || 1), 260],
    ['FIRE RATE', w.rpm, 1200],
    ['MAGAZINE', stat(w, 'mag'), 120],
    ['RANGE', w.range || 40, 160],
  ];
  $('arStats').innerHTML = rows.map(([k, v, max]) => `<div class="arStat"><span>${k}</span><i><b style="width:${Math.min(100, Math.round(v / max * 100))}%"></b></i><em>${Math.round(v)}</em></div>`).join('');
  for (const el of $('arList').children) el.setAttribute('aria-pressed', el.dataset.id === id);
}

function loop() {
  raf = requestAnimationFrame(loop);
  const cv = R.domElement, w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.round(w * R.getPixelRatio()) || cv.height !== Math.round(h * R.getPixelRatio())) { R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  if (spin && ptrs.size === 0 && performance.now() > idle) yaw += 0.006;
  cam.position.set(Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist, Math.cos(yaw) * Math.cos(pitch) * dist);
  cam.lookAt(0, 0, 0);
  R.render(scene, cam);
}

function bindControls(cv) {
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); dist0 = dist; } });
  cv.addEventListener('pointermove', (e) => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    if (ptrs.size === 1) { yaw -= (e.clientX - p.x) * 0.01; pitch = Math.max(-1.2, Math.min(1.2, pitch + (e.clientY - p.y) * 0.008)); }
    p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch0) dist = Math.max(0.55, Math.min(2.6, dist0 * pinch0 / d)); }
    idle = performance.now() + 2500;
  });
  const up = (e) => { ptrs.delete(e.pointerId); pinch0 = 0; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', (e) => { e.preventDefault(); dist = Math.max(0.55, Math.min(2.6, dist * (1 + Math.sign(e.deltaY) * 0.1))); }, { passive: false });
}

export function openArmory() {
  const owned = WEAPONS.filter((w) => arsenal.owned[w.id]);
  $('arList').innerHTML = owned.map((w) => `<button class="arPick" data-id="${w.id}" aria-pressed="false"><b>${w.key}</b>${w.name}</button>`).join('');
  for (const el of $('arList').children) el.onclick = () => show(el.dataset.id);
  $('armory').hidden = false;
  if (!R) {
    const cv = $('arCanvas');
    try { R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'low-power' }); }
    catch (e) { $('arDesc').textContent = 'The 3D view could not start on this device.'; return; }
    R.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05; R.outputColorSpace = THREE.SRGBColorSpace;
    scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(32, 1, 0.01, 20);
    scene.add(new THREE.HemisphereLight(0xc0c8dc, 0x2a2420, 0.8));
    const key = new THREE.DirectionalLight(0xffffff, 2.0); key.position.set(2, 3, 2); scene.add(key);
    const rim = new THREE.DirectionalLight(0xff9a50, 1.2); rim.position.set(-2, 1, -2); scene.add(rim);
    if (ASSETS.hdr) { const pm = new THREE.PMREMGenerator(R); env = pm.fromEquirectangular(ASSETS.hdr).texture; pm.dispose(); scene.environment = env; }
    if (!cv.dataset.bound) { bindControls(cv); cv.dataset.bound = '1'; }
    loop();
  }
  yaw = 0.6; pitch = 0.18; dist = 1.25;
  show(owned.some((w) => w.id === arsenal.current) ? arsenal.current : owned[0].id);
  $('arSpin').setAttribute('aria-pressed', spin);
  $('arClose').focus();
}

export function closeArmory() {
  $('armory').hidden = true;
  if (!R) return;
  cancelAnimationFrame(raf);
  if (holder) scene.remove(holder); holder = null;
  if (env) env.dispose(); env = null;
  R.dispose(); R.forceContextLoss(); R = null;
  // a lost context can't be reused, so the next visit gets a fresh canvas
  const old = $('arCanvas'), fresh = old.cloneNode(false); delete fresh.dataset.bound; old.replaceWith(fresh);
}

export function initArmory() {
  $('arClose').onclick = closeArmory;
  $('arSpin').onclick = () => { spin = !spin; $('arSpin').setAttribute('aria-pressed', spin); };
  $('arReset').onclick = () => { yaw = 0.6; pitch = 0.18; dist = 1.25; };
  addEventListener('keydown', (e) => { if (!$('armory').hidden && (e.key === 'Escape' || e.key === 'Backspace')) { e.preventDefault(); closeArmory(); } });
}
