// Armory: pause-screen 3D viewer for the weapons the player owns.
// Uses its own small renderer while open and releases it on close, so the game's graphics memory is untouched.
import * as THREE from 'three';
import { WEAPONS, arsenal, buildViewModel, stat } from './weapons.js';
import { ASSETS } from './assets.js';
import * as A from './audio.js';

const $ = (id) => document.getElementById(id);
let R = null, scene, cam, env = null, holder = null, cur = null, raf = 0;
let yaw = 0.6, pitch = 0.18, dist = 1.25, spin = true, idle = 0;
const ptrs = new Map(); let pinch0 = 0, dist0 = 0;

// ---- test fire: the gun's own sound, recoil, moving parts, muzzle flash and what it shoots, inside the viewer ----
let B = null, held = false, cd = 0, kickZ = 0, kickR = 0, spinUp = 0, heat = 0, pumpT = 0, last = 0, flashT = 0;
const fx = [], add = THREE.AdditiveBlending;
let flash = null;
function glowMat(hex, k = 3, op = 1) { return new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), transparent: true, opacity: op, blending: add, depthWrite: false }); }
function flashTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(0.25, 'rgba(255,200,120,.9)'); g.addColorStop(1, 'rgba(255,120,20,0)');
  x.fillStyle = g; x.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, r = i % 2 ? 12 : 32; x.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function makeFlash() {
  const m = new THREE.MeshBasicMaterial({ map: flashTex(), transparent: true, blending: add, depthWrite: false, side: THREE.DoubleSide });
  const g = new THREE.Group(); for (let i = 0; i < 3; i++) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(i ? 0.26 : 0.16, i ? 0.13 : 0.16), m); if (i === 1) { pl.rotation.y = Math.PI / 2; pl.position.z = -0.05; } if (i === 2) { pl.rotation.set(Math.PI / 2, 0, Math.PI / 2); pl.position.z = -0.05; } g.add(pl); } // one facing down the barrel, two side-on long flames
  g.visible = false; return g;
}
// a line from a to b drawn as a thin glowing box (in the gun's own space: the muzzle points along -Z)
function beam(a, b, hex, w, life, k = 3) {
  const d = b.clone().sub(a), m = new THREE.Mesh(new THREE.BoxGeometry(w, w, d.length()), glowMat(hex, k));
  m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.clone().normalize());
  B.g.add(m); fx.push({ m, life, t: life, fade: true });
}
function bolt(a, b, hex) {
  const pts = [a.clone()], n = 9;
  for (let i = 1; i < n; i++) { const p = a.clone().lerp(b, i / n); p.x += (Math.random() - 0.5) * 0.08; p.y += (Math.random() - 0.5) * 0.08; pts.push(p); }
  pts.push(b.clone());
  for (let i = 0; i < pts.length - 1; i++) beam(pts[i], pts[i + 1], hex, 0.014, 0.12, 5);
}
function fireOnce(w) {
  const mz = B.muzzle.clone(), fwd = new THREE.Vector3(0, 0, -1), far = (d) => mz.clone().addScaledVector(fwd, d);
  const col = w.color || w.tracer || 0xffaa55;
  if (w.snd) A.sfxShot(w.snd);
  const kickK = Math.min(1, (w.recoil || 0.01) * 14);
  kickZ += 0.02 + kickK * 0.06; kickR += kickK * 0.25;
  const showFlash = w.kind === 'hitscan' || w.kind === 'projectile' || w.kind === 'charge';
  if (showFlash) { flash.position.copy(mz); flash.children[0].rotation.z = Math.random() * 6; flash.scale.setScalar((w.pellets ? 1.6 : w.heavy ? 0.8 : 1) * (0.8 + Math.random() * 0.4)); flash.visible = true; flashT = 0.07; flash.children[0].material.color.setHex(w.kind === 'hitscan' ? 0xffffff : col); }
  if (w.kind === 'hitscan') {
    for (let i = 0; i < (w.pellets || 1); i++) {
      const s = (w.spread || 0.01) * (w.pellets ? 1 : 0.5), dir = new THREE.Vector3((Math.random() - 0.5) * s * 2, (Math.random() - 0.5) * s * 2, -1).normalize();
      const len = 0.35 + Math.random() * 0.25, st = mz.clone().addScaledVector(dir, 0.05);
      const m = new THREE.Mesh(new THREE.BoxGeometry(w.id === 'sniper' ? 0.02 : 0.013, w.id === 'sniper' ? 0.02 : 0.013, len), glowMat(w.tracer || 0xffd080, 3));
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir); m.position.copy(st).addScaledVector(dir, len / 2); B.g.add(m);
      fx.push({ m, vel: dir.multiplyScalar(w.id === 'sniper' ? 7 : 4.5), life: 0.35, t: 0.35 });
    }
    // spent casing out of the right side
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.022, 8), new THREE.MeshStandardMaterial({ color: 0xc89a40, metalness: 1, roughness: 0.3 }));
    c.position.set(mz.x + 0.02, mz.y + 0.01, mz.z * 0.35); c.rotation.z = Math.PI / 2; B.g.add(c);
    fx.push({ m: c, vel: new THREE.Vector3(0.6 + Math.random() * 0.3, 0.9 + Math.random() * 0.4, 0.1), grav: 4, spin: 20, life: 0.7, t: 0.7 });
    if (w.pump) pumpT = 0.55; if (w.bolt) pumpT = 0.9;
  } else if (w.kind === 'projectile') {
    let m;
    if (w.proj === 'rocket') { m = new THREE.Group(); const body = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.14, 10), new THREE.MeshStandardMaterial({ color: 0x5a6040, metalness: 0.4, roughness: 0.6 })); body.rotation.x = Math.PI / 2; m.add(body); const fire = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), glowMat(0xff8a30, 4)); fire.position.z = 0.09; m.add(fire); }
    else m = new THREE.Mesh(new THREE.SphereGeometry(w.proj === 'plasma' ? 0.03 : 0.022, 12, 8), w.proj === 'plasma' ? glowMat(col, 4) : new THREE.MeshStandardMaterial({ color: 0x4a5030, metalness: 0.5, roughness: 0.5 }));
    m.position.copy(far(0.03)); B.g.add(m);
    const v = fwd.clone().multiplyScalar(w.proj === 'grenade' ? 2.2 : w.proj === 'rocket' ? 3 : 5); if (w.proj === 'grenade') v.y += 0.8;
    fx.push({ m, vel: v, grav: w.proj === 'grenade' ? 2.5 : 0, trail: w.proj === 'rocket' ? 0xffa040 : w.proj === 'plasma' ? col : 0, life: 1.4, t: 1.4, pop: w.proj !== 'plasma' });
  } else if (w.kind === 'charge') {
    beam(far(0.02), far(1.6), col, 0.035, 0.4, 4); beam(far(0.02), far(1.6), 0xffffff, 0.012, 0.3, 5);
  } else if (w.kind === 'chain') {
    for (let i = 0; i < 2; i++) bolt(far(0.01), far(1.2 + Math.random() * 0.8).add(new THREE.Vector3((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.4, 0)), col);
    heat = Math.min(1, heat + 0.08);
  } else if (w.kind === 'cone') {
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), glowMat(w.id === 'flame' ? (Math.random() < 0.5 ? 0xff6a10 : 0xffb030) : col, w.id === 'flame' ? 2.2 : 1.4, 0.8));
      m.position.copy(far(0.02)); B.g.add(m);
      const c = w.cone || 0.3; fx.push({ m, vel: new THREE.Vector3((Math.random() - 0.5) * c, (Math.random() - 0.5) * c + (w.id === 'flame' ? 0.15 : 0), -1).multiplyScalar(1.6 + Math.random()), grow: 6, life: 0.45, t: 0.45, fade: true });
    }
  }
}
function updateFire(dt) {
  if (!B) return;
  const w = WEAPONS.find((x) => x.id === cur);
  cd -= dt; pumpT = Math.max(0, pumpT - dt);
  if (w.spin) spinUp = held ? Math.min(1, spinUp + dt / w.spin) : Math.max(0, spinUp - dt * 1.5);
  if (held && cd <= 0 && (!w.spin || spinUp >= 1)) {
    cd = 60 / w.rpm; fireOnce(w);
    if (!w.auto) held = false;
  }
  heat = Math.max(0, heat - dt * 0.6);
  kickZ += (0 - kickZ) * Math.min(1, dt * 14); kickR += (0 - kickR) * Math.min(1, dt * 10);
  B.g.position.z = kickZ; B.g.rotation.x = kickR;
  if (B.p.barrels) B.p.barrels.rotation.z += dt * spinUp * 50;
  if (B.p.slide) B.p.slide.position.z = (B.p.slide.userData.z0 ?? -0.06) + Math.max(0, cd) * 0.4 * (w.auto ? 0 : 1) + Math.max(0, Math.min(cd, 0.06));
  if (B.p.pump) B.p.pump.position.z = (B.p.pump.userData.z0 ?? -0.36) + (pumpT > 0 ? Math.sin((1 - pumpT / 0.55) * Math.PI) * 0.09 : 0);
  if (B.p.bolt) B.p.bolt.position.z = 0.04 + (pumpT > 0 ? Math.sin((1 - pumpT / 0.9) * Math.PI) * 0.08 : 0);
  if (B.p.drum && cd > 0 && w.proj === 'grenade') B.p.drum.rotation.z += dt * 6;
  if (B.p.coils) B.p.coils.forEach((c, i) => { c.material.color.setRGB(0.3 + heat * 4, 3 - heat * 2.5, 0.9 - heat * 0.8); c.scale.setScalar(1 + Math.sin(performance.now() / 100 + i) * 0.05 * (1 + heat * 3)); });
  if (B.p.core) { const c = 0.5 + Math.max(0, cd) * 4; B.p.core.material.color.setRGB(0.25 * c, 0.7 * c, 1.6 * c); B.p.rings.forEach((r) => r.rotation.z += dt * (1 + c * 6)); }
  if (B.p.pilot) B.p.pilot.scale.setScalar(held ? 1.6 + Math.random() : 0.8 + Math.random() * 0.5);
  if (flash.visible && (flashT -= dt) <= 0) flash.visible = false;
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i]; f.t -= dt;
    if (f.vel) { if (f.grav) f.vel.y -= f.grav * dt; f.m.position.addScaledVector(f.vel, dt); }
    if (f.spin) f.m.rotation.x += f.spin * dt;
    if (f.grow) f.m.scale.setScalar(1 + (f.life - f.t) * f.grow);
    if (f.fade && f.m.material) f.m.material.opacity = Math.max(0, f.t / f.life);
    if (f.trail && Math.random() < 0.8) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 4), glowMat(f.trail, 2, 0.7)); s.position.copy(f.m.position); B.g.add(s); fx.push({ m: s, life: 0.25, t: 0.25, fade: true, grow: 3 }); }
    if (f.t <= 0) {
      if (f.pop) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), glowMat(0xff8a30, 3, 0.9)); e.position.copy(f.m.position); B.g.add(e); fx.push({ m: e, life: 0.3, t: 0.3, fade: true, grow: 8 }); }
      B.g.remove(f.m); f.m.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && !o.material.map) o.material.dispose(); }); fx.splice(i, 1);
    }
  }
}
function clearFx() { if (B) for (const f of fx) B.g.remove(f.m); fx.length = 0; held = false; spinUp = heat = kickZ = kickR = pumpT = 0; cd = 0; }


// scale every gun to the same on-screen length so small pistols and long rifles both fill the view
function frame(obj) {
  const box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const k = 0.9 / Math.max(size.x, size.y, size.z);
  obj.position.copy(c).multiplyScalar(-k); obj.scale.setScalar(k);
}

function show(id) {
  if (!R) return;
  clearFx();
  cur = id;
  if (holder) scene.remove(holder);
  holder = new THREE.Group();
  const b = buildViewModel(id), g = b.g; B = b;
  flash ||= makeFlash(); g.add(flash);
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
  const now = performance.now(), dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; updateFire(dt);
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
  clearFx(); B = null; flash = null;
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
  // FIRE: tap for one shot, hold for automatic weapons (and to spin up the rotary cannon)
  const fb = $('arFire'), down = (e) => { e.preventDefault(); held = true; idle = performance.now() + 2500; }, up = () => { held = false; };
  fb.addEventListener('pointerdown', down); fb.addEventListener('pointerup', up); fb.addEventListener('pointerleave', up); fb.addEventListener('pointercancel', up);
  fb.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) down(e); });
  fb.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') up(); });
  addEventListener('keydown', (e) => { if (!$('armory').hidden && e.code === 'KeyF' && !e.repeat) held = true; });
  addEventListener('keyup', (e) => { if (e.code === 'KeyF') held = false; });
  addEventListener('keydown', (e) => { if (!$('armory').hidden && (e.key === 'Escape' || e.key === 'Backspace')) { e.preventDefault(); closeArmory(); } });
}

