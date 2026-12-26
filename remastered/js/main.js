// IRONVEIL — main loop, renderer & post-processing, player controller, mission director, pickups, upgrades, menus, cheat console.
import { G, THREE, rand, randi, pick, clamp, lerp, damp, angleDiff, resolveCylinder, groundAt, colliders, raycastWorld, makeHit } from './core.js';
import { T as TOUCH, initTouch, isTouchDevice, buzz, goFullscreen } from './touch.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { loadAssets, loadLevelAssets, ASSETS, LITE } from './assets.js';
import { initArmory, openArmory, closeArmory } from './armory.js';
import * as A from './audio.js';
import * as FX from './fx.js';
import { buildLevel, updateWorld, world } from './world.js';
import { LEVELS, CELL } from './levels.js';
import { drawFullMap } from './map.js';
import { WEAPONS, W, arsenal, initWeapons, resetArsenal, updateWeapons, equip, cycle, startReload, melee, throwGrenade, unlock, stat, clearProjectiles } from './weapons.js';
import * as EN from './enemies.js';
import { hud } from './hud.js';
import { playScene, updateScene, stage } from './cutscene.js';

const $ = (id) => document.getElementById(id);
const store = { get(k, d) { try { const v = localStorage.getItem('iv_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('iv_' + k, JSON.stringify(v)); } catch (e) { } } };
Object.assign(G.settings, store.get('settings', {}));
G.difficulty = store.get('difficulty', 1);
G.touch = isTouchDevice();
G.quality = store.get('quality', G.touch ? 0 : 1);

// ---------------- renderer ----------------
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); G.scene = scene;
const camera = new THREE.PerspectiveCamera(G.settings.fov, innerWidth / innerHeight, 0.05, 1200); G.camera = camera;
scene.add(camera);
const vmScene = new THREE.Scene();
const vmCam = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.01, 10); vmScene.add(vmCam);

const composer = new EffectComposer(renderer);
const rp = new RenderPass(scene, camera); composer.addPass(rp);
// ambient occlusion (soft contact shadows) on Ultra, desktop only
const gtao = G.touch ? null : new GTAOPass(scene, camera, innerWidth, innerHeight); if (gtao) { gtao.enabled = false; composer.addPass(gtao); }
const vp = new RenderPass(vmScene, vmCam); vp.clear = false; vp.clearDepth = true; composer.addPass(vp);
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.62, 0.5, 0.86); composer.addPass(bloom);
composer.addPass(new OutputPass());
const smaa = new SMAAPass(innerWidth * renderer.getPixelRatio(), innerHeight * renderer.getPixelRatio()); composer.addPass(smaa); // edge anti-aliasing
const post = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uDamage: { value: 0 }, uLow: { value: 0 }, uAb: { value: 0 }, uSlow: { value: 0 }, uGod: { value: 0 }, uRes: { value: new THREE.Vector2(innerWidth, innerHeight) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime,uDamage,uLow,uAb,uSlow,uGod; uniform vec2 uRes; varying vec2 vUv;
  float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
  void main(){
    vec2 c = vUv-0.5; float r = length(c);
    float ab = 0.0012 + uAb*0.012 + uDamage*0.006;
    vec3 col; col.r = texture2D(tDiffuse, vUv - c*ab).r; col.g = texture2D(tDiffuse, vUv).g; col.b = texture2D(tDiffuse, vUv + c*ab).b;
    float lum = dot(col, vec3(0.299,0.587,0.114));
    col = mix(col, vec3(lum), uLow*0.55 + uSlow*0.25);
    col = mix(col, col*vec3(0.8,0.95,1.25), uSlow*0.6);
    col *= 1.0 - smoothstep(0.35, 0.95, r)*0.55;
    float edge = smoothstep(0.25, 0.85, r);
    float pulse = 0.6 + 0.4*sin(uTime*6.0);
    col = mix(col, vec3(0.6,0.0,0.02), edge*clamp(uDamage*0.8 + uLow*0.45*pulse, 0.0, 0.85));
    col += vec3(0.9,0.75,0.2)*edge*uGod*0.12;
    col += (h(vUv*uRes + fract(uTime)*100.0)-0.5)*0.035;
    gl_FragColor = vec4(col, 1.0);
  }`,
});
composer.addPass(post);

function applyQuality() {
  const q = G.quality;
  renderer.setPixelRatio(Math.min(devicePixelRatio, q === 2 ? 2 : q === 1 ? 1.25 : 0.85));
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(innerWidth, innerHeight);
  bloom.enabled = !(G.touch && q === 0); bloom.strength = q === 0 ? 0.5 : 0.62;
  if (G.moon) G.moon.castShadow = q > 0;
  if (gtao) gtao.enabled = q === 2;
  smaa.enabled = !(G.touch && q === 0);
}

// ---------------- build ----------------
// load the remaster's textures, props, lighting and robot before building anything
{
  const lt = document.querySelector('#loading div'), bar = document.getElementById('loadBar');
  await loadAssets((k) => { const pct = Math.round(k * 100); if (lt) lt.textContent = `LOADING FOUNDRY 9 · ${pct}%`; if (bar) bar.style.width = pct + '%'; });
}
FX.initFX(scene);
initWeapons(vmScene, vmCam);
EN.initEnemies();
hud.init();
G.hud = hud; G.enemies = EN; G.audioHit = A.sfxHit;
G.onFire = (w) => buzz(w.heavy || w.kind === 'charge' || w.pellets || w.proj === 'rocket' ? 28 : 12);
applyQuality();

// ---------------- player ----------------
const P = {
  pos: new THREE.Vector3(0, 0, 20), vel: new THREE.Vector3(), yaw: 0, pitch: 0, eye: new THREE.Vector3(),
  height: 1.7, hp: 175, maxHp: 175, armor: 0, maxArmor: 100, grounded: true, alive: true,
  sprinting: false, crouch: false, sliding: 0, slideDir: new THREE.Vector3(), dashT: 0, dashCd: 0, dashMax: 2.2, dashDir: new THREE.Vector3(),
  jumps: 0, coyote: 0, recoilPitch: 0, recoilYaw: 0, noise: 0, lastHurt: -10, hurtSnd: 0, stepDist: 0, landDip: 0, iframes: 0, speedBuff: 0,
  hurt(dmg, from, self = false, silent = false) {
    if (!P.alive || G.state !== 'playing') return;
    if (G.cheats.god || P.iframes > 0) { if (!silent) hud.damageDir(from); return; }
    dmg *= (G.perks.armorMul || 1);
    if (P.armor > 0) { const a = Math.min(P.armor, dmg * 0.75); P.armor -= a; dmg -= a; }
    P.hp -= dmg; P.lastHurt = G.time; if (!silent) buzz(dmg > 20 ? 60 : 30); G.stats.taken = (G.stats.taken || 0) + Math.max(0, dmg);
    if (G.cheats.life) P.hp = Math.max(P.hp, P.maxHp);
    if (!silent) {
      G.dmgFx = Math.min(1, G.dmgFx + dmg / 40);
      if (from) hud.damageDir(from);
      if (G.time - P.hurtSnd > 0.25) { A.sfxHurt(); P.hurtSnd = G.time; }
      G.addShake(Math.min(0.5, dmg / 60));
    } else G.dmgFx = Math.min(0.5, G.dmgFx + dmg / 200);
    if (P.hp <= 0) die();
  },
};
G.player = P;
G.perks = {}; G.perkList = [];
G.shake = 0; G.dmgFx = 0; G.hitstop = 0; G.comboMult = 1; G.comboT = 0; G.combo = 0; G.wave = 0;
G.addShake = (v) => { G.shake = Math.min(1.2, G.shake + v); };

// ---------------- input ----------------
const keys = {}, input = { fire: false, firePressed: false, ads: false, mdx: 0, mdy: 0 };
let locked = false;
addEventListener('keydown', (e) => {
  if (G.state === 'console') { if (e.target && e.target.id === 'conField') { if (e.key === 'Enter') { e.preventDefault(); submitConsole(); } else if (e.key === 'Escape') closeConsole(); return; } consoleKey(e); e.preventDefault(); return; }
  if (e.code === 'Backquote' || e.code === 'Backslash') { if (G.state === 'playing') openConsole(); e.preventDefault(); return; }
  if (keys[e.code]) return;
  keys[e.code] = true;
  if (G.state !== 'playing') { if (e.code === 'KeyP' && G.state === 'paused') resume(); return; }
  const slot = { Digit1: 'pistol', Digit2: 'smg', Digit3: 'rifle', Digit4: 'shotgun', Digit5: 'sniper', Digit6: 'plasma', Digit7: 'rocket', Digit8: 'launcher', Digit9: 'rail', Digit0: 'flame', Minus: 'tesla', Equal: 'cryo', KeyM: 'minigun' }[e.code];
  if (slot) equip(slot);
  if (e.code === 'KeyR') startReload();
  if (e.code === 'KeyQ' || e.code === 'Tab') equip(arsenal.last);
  if (e.code === 'KeyF' || e.code === 'KeyV') melee();
  if (e.code === 'KeyG') throwGrenade();
  if (e.code === 'Space') jump();
  if (e.code === 'KeyE' || e.code === 'KeyX') dash();
  if (e.code === 'KeyP') pause();
  if (['Space', 'Tab', 'ControlLeft'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
canvas.addEventListener('mousedown', (e) => {
  if (G.touch) return;
  if (G.state === 'playing' && !locked) { lock(); return; }
  if (e.button === 0) { input.fire = true; input.firePressed = true; }
  if (e.button === 2) input.ads = true;
});
addEventListener('mouseup', (e) => { if (G.touch) return; if (e.button === 0) input.fire = false; if (e.button === 2) input.ads = false; });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('wheel', (e) => { if (G.state === 'playing' && Math.abs(e.deltaY) > 2) cycle(e.deltaY > 0 ? 1 : -1); }, { passive: true });
addEventListener('mousemove', (e) => {
  if (!locked || (G.state !== 'playing')) return;
  const zoom = arsenal.ads > 0.5 ? (W[arsenal.current].scope ? 0.3 : 0.7) : 1;
  const s = 0.0022 * G.settings.sens * zoom;
  P.yaw -= e.movementX * s; P.pitch -= e.movementY * s;
  P.pitch = clamp(P.pitch, -1.5, 1.5);
  input.mdx += e.movementX; input.mdy += e.movementY;
});
function lock() { if (G.touch) return; try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => { }); } catch (e) { } }
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === canvas;
  if (!locked && G.state === 'playing') pause();
});
addEventListener('blur', () => { for (const k in keys) keys[k] = false; input.fire = input.ads = false; });

function jump() {
  if (!P.alive) return;
  const maxJ = G.perks.doubleJump ? 2 : 1;
  if (P.grounded || P.coyote > 0) { P.vel.y = 8.6 * (G.cheats.speed ? 1.25 : 1); P.grounded = false; P.coyote = 0; P.jumps = 1; P.sliding = 0; A.sfxJump(); }
  else if (P.jumps < maxJ) { P.vel.y = 8.2; P.jumps++; A.sfxJump(); FX.ring(P.pos.clone(), 0x40d8ff, 1.5, 0.3); }
}
function dash() {
  if (P.dashCd > 0 || !P.alive) return;
  const f = wishDir(); if (f.lengthSq() < 0.01) f.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
  P.dashDir.copy(f).normalize(); P.dashT = 0.16; P.dashCd = P.dashMax; P.iframes = 0.2;
  A.sfxDash(); G.addShake(0.15);
}
function wishDir() {
  const f = new THREE.Vector3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)), r = new THREE.Vector3(Math.cos(P.yaw), 0, -Math.sin(P.yaw));
  const v = new THREE.Vector3();
  if (keys.KeyW || keys.ArrowUp) v.add(f); if (keys.KeyS || keys.ArrowDown) v.sub(f);
  if (keys.KeyD || keys.ArrowRight) v.add(r); if (keys.KeyA || keys.ArrowLeft) v.sub(r);
  if (TOUCH.mag > 0 && v.lengthSq() === 0) { v.addScaledVector(f, -TOUCH.my).addScaledVector(r, TOUCH.mx); return v; } // analog stick
  return v.lengthSq() > 0 ? v.normalize() : v;
}

// ---------------- player update ----------------
function updatePlayer(dt) {
  const grav = G.cheats.lowgrav ? 9 : 24;
  const wish = wishDir();
  const crouchKey = keys.KeyC || keys.ControlLeft;
  const firingHeavy = arsenal.current === 'minigun' && arsenal.spin > 0.3;
  P.sprinting = !!(keys.ShiftLeft || keys.ShiftRight || TOUCH.sprint) && wish.lengthSq() > 0 && !crouchKey && !input.ads && P.grounded !== null && !firingHeavy && !(input.fire && !W[arsenal.current].heavy);
  // slide start
  if (crouchKey && P.sprinting === false && P.grounded && P.sliding <= 0 && Math.hypot(P.vel.x, P.vel.z) > 7.5 && !P.crouch) {
    P.sliding = 0.75; P.slideDir.set(P.vel.x, 0, P.vel.z).normalize();
    P.vel.x = P.slideDir.x * 13; P.vel.z = P.slideDir.z * 13; A.sfxDash();
  }
  P.crouch = !!crouchKey;
  const targetH = P.crouch || P.sliding > 0 ? 1.05 : 1.7;
  P.height = damp(P.height, targetH, 14, dt);

  let speed = P.sprinting ? 9.6 : P.crouch ? 3.4 : 6.4;
  if (input.ads) speed *= 0.65;
  if (firingHeavy) speed *= 0.55;
  if (G.cheats.speed) speed *= 1.8;
  if (P.speedBuff > 0) speed *= 1.3;
  speed *= G.perks.speedMul || 1;

  if (P.dashT > 0) {
    P.dashT -= dt;
    P.vel.x = P.dashDir.x * 26; P.vel.z = P.dashDir.z * 26;
    if (Math.random() < 0.8) FX.glowAt(P.pos.clone().setY(P.pos.y + 1), [0.5, 1.8, 3], 0.4, 0.25);
  } else if (P.sliding > 0) {
    P.sliding -= dt;
    P.vel.x *= 1 - dt * 1.4; P.vel.z *= 1 - dt * 1.4;
    if (!crouchKey) P.sliding = 0;
    if (Math.random() < 0.6) FX.sparks(P.pos.clone().setY(P.pos.y + 0.05), 1, [4, 2.4, 1], 2, null, 0.03, 0.3);
  } else if (P.grounded) {
    const accel = 60;
    const tx = wish.x * speed, tz = wish.z * speed;
    P.vel.x = damp(P.vel.x, tx, wish.lengthSq() ? 12 : 10, dt);
    P.vel.z = damp(P.vel.z, tz, wish.lengthSq() ? 12 : 10, dt);
  } else {
    // air control
    const ax = wish.x * speed, az = wish.z * speed;
    P.vel.x += (ax - P.vel.x) * Math.min(1, dt * 2.2);
    P.vel.z += (az - P.vel.z) * Math.min(1, dt * 2.2);
  }
  P.dashCd = Math.max(0, P.dashCd - dt); P.iframes -= dt; P.speedBuff -= dt;

  // integrate
  P.vel.y -= grav * dt;
  const prevY = P.pos.y;
  P.pos.x += P.vel.x * dt; P.pos.z += P.vel.z * dt;
  resolveCylinder(P.pos, 0.4, P.height);
  P.pos.y += P.vel.y * dt;
  const g = groundAt(P.pos.x, P.pos.z, 0.4, prevY + 0.55);
  const wasGrounded = P.grounded;
  if (P.pos.y <= g) {
    if (!wasGrounded) { const fall = -P.vel.y; if (fall > 6) { A.sfxLand(fall); P.landDip = Math.min(0.25, fall * 0.012); G.addShake(fall > 14 ? 0.15 : 0); } }
    P.pos.y = g; P.vel.y = 0; P.grounded = true; P.jumps = 0; P.coyote = 0.12;
  } else {
    if (wasGrounded && P.vel.y <= 0 && P.pos.y - g < 0.6 && P.pos.y - g > 0.01 && P.sliding <= 0) { P.pos.y = g; P.vel.y = 0; }
    else { P.grounded = false; P.coyote -= dt; }
  }
  if (G.bounds) { P.pos.x = clamp(P.pos.x, G.bounds.minX, G.bounds.maxX); P.pos.z = clamp(P.pos.z, G.bounds.minZ, G.bounds.maxZ); }
  // footsteps
  const hs = Math.hypot(P.vel.x, P.vel.z);
  if (P.grounded && P.sliding <= 0) { P.stepDist += hs * dt; if (P.stepDist > (P.sprinting ? 2.6 : 2.1)) { P.stepDist = 0; A.sfxStep(); } }
  P.landDip = damp(P.landDip, 0, 8, dt);
  P.eye.set(P.pos.x, P.pos.y + P.height - 0.1 - P.landDip, P.pos.z);
  // regen perk
  if (G.perks.regen && G.time - P.lastHurt > 4 && P.hp < P.maxHp) P.hp = Math.min(P.maxHp, P.hp + 4 * dt);
  if (G.cheats.life) P.hp = Math.max(P.hp, P.maxHp);
  if (P.hp > P.maxHp) P.hp = Math.max(P.maxHp, P.hp - dt * 2); // overheal decays
}

// ---------------- camera ----------------
const lockHit = makeHit(); let touchFireHeld = false;
let baseFov = G.settings.fov, roll = 0;
function updateCamera(dt) {
  const w = W[arsenal.current];
  // touch aim assist: slow the crosshair over a target and gently pull toward it while firing
  if (G.touch && G.state === 'playing') {
    const t = EN.bestInCone(camera.position, camera.getWorldDirection(new THREE.Vector3()), 45, 0.075);
    G.assistTarget = t;
    if (t && input.fire) {
      const dx = t.center.x - P.eye.x, dy = t.center.y - P.eye.y, dz = t.center.z - P.eye.z;
      const k = Math.min(1, dt * 3) * 0.45;
      P.yaw += angleDiff(P.yaw, Math.atan2(-dx, -dz)) * k;
      P.pitch += (Math.atan2(dy, Math.hypot(dx, dz)) - P.pitch) * k;
    }
  } else G.assistTarget = null;
  // touch auto-fire: shoot whenever the crosshair sits on a hostile in range with a clear line of fire
  G.autoLock = null;
  if (G.touch && G.state === 'playing' && P.alive && G.settings.autofire !== false) {
    const dir = camera.getWorldDirection(new THREE.Vector3());
    const wt = raycastWorld(camera.position, dir, 200, lockHit);
    const h = EN.raycastAll(camera.position, dir, lockHit.hit ? wt : 200, 0.2)[0];
    const range = w.kind === 'cone' ? w.range + 1 : (w.range || 90);
    if (h && h.t <= range && !(w.type === 'explosive' && h.t < 5)) G.autoLock = h.e;
  }
  if (G.touch) {
    const auto = !!G.autoLock && !(w.kind === 'charge' && arsenal.charge >= 1);
    input.fire = touchFireHeld || auto;
    if (auto && !w.auto) input.firePressed = true;
  }
  // recoil recovery
  const rec = P.recoilPitch; P.recoilPitch = damp(P.recoilPitch, 0, 9, dt); P.pitch += (rec - P.recoilPitch) * 0.55; // part of the recoil sticks
  const recY = P.recoilYaw; P.recoilYaw = damp(P.recoilYaw, 0, 9, dt); P.yaw += (recY - P.recoilYaw) * 0.4;
  G.shake = Math.max(0, G.shake - dt * 1.8);
  const sh = G.shake * G.shake, t = G.time * 40;
  const right = Math.cos(P.yaw) * P.vel.x - Math.sin(P.yaw) * P.vel.z;
  roll = damp(roll, -right * 0.004 + (P.sliding > 0 ? 0.06 : 0), 8, dt);
  camera.position.copy(P.eye);
  camera.rotation.order = 'YXZ';
  camera.rotation.set(P.pitch + P.recoilPitch * 0.45 + Math.sin(t * 1.3) * sh * 0.04, P.yaw + P.recoilYaw * 0.6 + Math.sin(t * 1.7) * sh * 0.04, roll + Math.sin(t) * sh * 0.03);
  let fov = G.settings.fov;
  if (P.sprinting) fov += 7; if (P.dashT > 0) fov += 14; if (P.sliding > 0) fov += 5;
  if (arsenal.ads > 0.01) fov = lerp(fov, w.scope ? G.settings.fov / (w.zoom || 4) : G.settings.fov * 0.78, arsenal.ads);
  camera.fov = damp(camera.fov, fov, 14, dt); camera.updateProjectionMatrix();
  camera.zoomScale = G.settings.fov / camera.fov;
  vmCam.position.copy(camera.position); vmCam.quaternion.copy(camera.quaternion);
  vmCam.updateMatrixWorld(true);
  A.setListener(P.pos.x, P.pos.z, P.yaw);
}

// ---------------- pickups ----------------
G.pickups = [];
const pickGeo = { cross: new THREE.BoxGeometry(0.5, 0.16, 0.16), cross2: new THREE.BoxGeometry(0.16, 0.5, 0.16), crate: new THREE.BoxGeometry(0.55, 0.35, 0.4), hex: new THREE.CylinderGeometry(0.3, 0.3, 0.1, 6), gren: new THREE.SphereGeometry(0.14, 12, 8), base: new THREE.CylinderGeometry(0.45, 0.5, 0.06, 24) };
const ITEM_COL = { health: 0x40ff80, armor: 0x40a8ff, ammo: 0xffc040, grenade: 0xff7030, weapon: 0xffa030, objective: 0xffe040, key: 0xffd040 };
function spawnPickup(kind, pos, timed = true, weapon = null) {
  const g = new THREE.Group();
  const col = kind === 'objective' && M ? M.def.theme.accent : ITEM_COL[kind];
  const em = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 2.2, metalness: 0.3, roughness: 0.3 });
  const body = new THREE.Group(); g.add(body);
  let beacon = false;
  if (kind === 'health') { body.add(new THREE.Mesh(pickGeo.cross, em)); body.add(new THREE.Mesh(pickGeo.cross2, em)); }
  else if (kind === 'armor') { const h = new THREE.Mesh(pickGeo.hex, em); h.rotation.x = Math.PI / 2; body.add(h); }
  else if (kind === 'ammo') { body.add(new THREE.Mesh(pickGeo.crate, new THREE.MeshStandardMaterial({ color: 0x3f4a33, metalness: 0.4, roughness: 0.5 }))); const s = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.41), em); body.add(s); }
  else if (kind === 'weapon') {
    const m = arsenal.models[weapon].g.clone(); m.visible = true; m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.setScalar(1.7);
    m.children.filter(ch => ch.userData.hand).forEach(ch => m.remove(ch)); // drop the glove and arm (only those: the gun model itself must stay)
    body.add(m); beacon = true;
  } else if (kind === 'objective') {
    beacon = true;
    const lid = M ? M.def.id : 'foundry', PC = ASSETS.props.powercell;
    if ((lid === 'foundry' || lid === 'ashfall') && PC) {
      // the power cell (made with Tripo from concept art); Kharon's isotope cells are the same canister, glowing green
      const m = PC.scene.clone(true), k = 0.85 / PC.size.y;
      m.scale.setScalar(k); m.position.set(-PC.center.x * k, -PC.center.y * k, -PC.center.z * k);
      if (lid === 'ashfall') m.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.lerp(new THREE.Color(0x9aff60), 0.35); o.material.emissive = new THREE.Color(0x40ff20); o.material.emissiveIntensity = 0.25; } });
      body.add(m);
      const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.22, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(lid === 'ashfall' ? 0x60ff30 : 0xff8a30).multiplyScalar(1.6), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
      body.add(glow); body.userData.slow = true;
    } else if (lid === 'veil') {
      // a nav shard: a long violet-cyan crystal with two splinters, held in a slow-turning field ring
      const cm = new THREE.MeshStandardMaterial({ color: 0x80e8ff, emissive: new THREE.Color(col), emissiveIntensity: 1.6, metalness: 0.1, roughness: 0.05, transparent: true, opacity: 0.92 });
      const c0 = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), cm); c0.scale.set(1, 2.6, 1); body.add(c0);
      for (const sd of [-1, 1]) { const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), cm); c.scale.set(1, 2.4, 1); c.position.set(sd * 0.22, -0.15, 0.05 * sd); c.rotation.z = sd * 0.4; body.add(c); }
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.015, 6, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xb050ff).multiplyScalar(2.5) })); ring.rotation.x = Math.PI / 2; body.add(ring);
    } else if (lid === 'abyss') {
      // a resonance pylon of the alien spire, with a demolition charge clamped to it once you reach it
      const pm = new THREE.MeshStandardMaterial({ color: 0x1a2a34, metalness: 0.5, roughness: 0.35 });
      const col0 = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.32, 1.9, 7), pm); col0.position.y = -0.15; body.add(col0);
      for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.3 - i * 0.05, 0.03, 6, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(2.4) })); r.rotation.x = Math.PI / 2; r.position.y = -0.6 + i * 0.5; body.add(r); }
      const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), em); tip.position.y = 0.95; tip.scale.y = 1.6; body.add(tip);
      body.userData.still = true;
    } else {
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), em); body.add(core);
      for (let i = 0; i < 2; i++) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55 + i * 0.12, 0.025, 6, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(2.5) })); ring.rotation.x = Math.PI / 2 + i * 0.6; body.add(ring); }
    }
  } else if (kind === 'key') {
    const card = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.35, 0.04), em); body.add(card);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.05), new THREE.MeshBasicMaterial({ color: 0x101010 })); strip.position.y = 0.08; body.add(strip);
    beacon = true;
  } else { body.add(new THREE.Mesh(pickGeo.gren, new THREE.MeshStandardMaterial({ color: 0x3f4a33, metalness: 0.5, roughness: 0.4 }))); const s = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.02, 6, 16), em); s.rotation.x = Math.PI / 2; body.add(s); }
  body.position.y = beacon ? 1.1 : 0.7;
  const base = new THREE.Mesh(pickGeo.base, new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(2), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
  base.position.y = 0.04; if (beacon) base.scale.setScalar(1.8); g.add(base);
  if (beacon) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.5, 6, 16, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(0.8), transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); b.position.y = 3; g.add(b); }
  g.position.copy(pos); g.position.y = Math.max(pos.y, groundAt(pos.x, pos.z, 0.3, pos.y + 1.5));
  scene.add(g);
  G.pickups.push({ kind, g, body, pos: g.position, life: timed ? 22 : 1e9, col, weapon, beacon });
}
G.spawnPickup = spawnPickup;
function updatePickups(dt) {
  for (let i = G.pickups.length - 1; i >= 0; i--) {
    const p = G.pickups[i];
    p.life -= dt;
    if (!p.body.userData.still) { p.body.rotation.y += dt * (p.body.userData.slow ? 0.8 : 2); p.body.position.y = (p.beacon ? 1.1 : 0.7) + Math.sin(G.time * 3 + i) * 0.1; }
    p.g.visible = p.life > 5 || Math.sin(G.time * 16) > 0;
    if (Math.random() < dt * 4) FX.glowAt(p.pos.clone().add(new THREE.Vector3(rand(-0.3, 0.3), 0.1, rand(-0.3, 0.3))), FX.color(p.col).map(c => c * 2), 0.08, 0.8, new THREE.Vector3(0, 1.2, 0));
    const d = Math.hypot(p.pos.x - P.pos.x, p.pos.z - P.pos.z);
    let took = false;
    if (G.state === 'playing' && d < 1.4 && Math.abs(p.pos.y - P.pos.y) < 1.6) {
      if (p.kind === 'health' && P.hp < P.maxHp) { P.hp = Math.min(P.maxHp, P.hp + 35); took = true; hud.pickup('+35 HEALTH', 'health'); }
      else if (p.kind === 'armor' && P.armor < P.maxArmor) { P.armor = Math.min(P.maxArmor, P.armor + 40); took = true; hud.pickup('+40 ARMOR', 'armor'); }
      else if (p.kind === 'ammo') {
        for (const w of WEAPONS) if (arsenal.owned[w.id] && w.reserve !== Infinity) { const s = arsenal.state[w.id]; s.reserve = Math.min(w.maxReserve, s.reserve + Math.ceil(w.maxReserve * (w.id === arsenal.current ? 0.35 : 0.15))); }
        took = true; hud.pickup('AMMO RESUPPLY', 'ammo');
      } else if (p.kind === 'grenade' && arsenal.grenades < (G.perks.grenMax || 3)) { arsenal.grenades++; took = true; hud.pickup('+1 FRAG', 'ammo'); }
      else if (p.kind === 'weapon') {
        const fresh = unlock(p.weapon); took = true;
        if (fresh) { equip(p.weapon); hud.banner(W[p.weapon].name, 'NEW WEAPON · ' + W[p.weapon].desc.toUpperCase(), 2600, 'clear'); hud.feed('ACQUIRED: ' + W[p.weapon].name, 'elite'); }
        else hud.pickup(W[p.weapon].name + ' AMMO', 'ammo');
      } else if (p.kind === 'objective') {
        took = true; M.objGot++; G.stats.score += 500;
        hud.banner(`${M.def.objective.item} ${M.objGot}/${M.objNeed}`, M.objGot >= M.objNeed ? 'ALL OBJECTIVES SECURED' : `${M.objNeed - M.objGot} REMAINING`, 2200, 'clear'); A.sfxObjective();
      } else if (p.kind === 'key') {
        took = true; M.hasKey = true; hud.banner(M.def.objective.key, 'LOCKED DOORS CAN NOW BE OPENED', 2200, 'clear'); A.sfxObjective();
      }
    }
    if (took) { if (p.kind !== 'objective' && p.kind !== 'key') A.sfxPickup(p.kind); FX.sparks(p.pos.clone().setY(p.pos.y + 0.7), 16, FX.color(p.col).map(c => c * 3), 4, null, 0.05, 0.4); }
    if (took || p.life <= 0) { scene.remove(p.g); G.pickups.splice(i, 1); }
  }
}

// ---------------- kills / scoring ----------------
const streaks = { 5: 'KILLING SPREE', 10: 'RAMPAGE', 15: 'UNSTOPPABLE', 25: 'GODLIKE', 40: 'IRONVEIL' };
G.onKill = (e, info) => {
  G.stats.kills++; if (info.head) G.stats.headshots++;
  G.combo++; G.comboT = 3.5;
  G.comboMult = Math.min(6, 1 + Math.floor(G.combo / 3) * 0.5);
  G.stats.bestCombo = Math.max(G.stats.bestCombo, G.comboMult);
  const pts = Math.round(e.T.score * G.comboMult * (e.elite ? 2.5 : 1) * (info.head ? 1.5 : 1));
  G.stats.score += pts;
  hud.feed(`+${pts}  ${e.elite ? e.elite.name + ' ' : ''}${e.name}${info.head ? '  ✦ HEADSHOT' : ''}${e.frozen > 0 ? '  ❄' : ''}`, info.head ? 'head' : e.elite ? 'elite' : '');
  if (streaks[G.combo]) { hud.banner(streaks[G.combo], `${G.combo} KILL STREAK`, 1400, 'streak'); A.sfxUI('level'); }
  if (G.perks.siphon) P.hp = Math.min(P.maxHp, P.hp + G.perks.siphon);
  if (G.perks.adrenaline) P.speedBuff = 2.5;
  // drops
  const sc = G.perks.scavenger ? 1.6 : 1;
  const r = Math.random();
  const at = e.pos.clone(); at.y = 0;
  if (e.T.boss) { spawnPickup('health', at.clone().add(new THREE.Vector3(2, 0, 0))); spawnPickup('armor', at.clone().add(new THREE.Vector3(-2, 0, 0))); spawnPickup('ammo', at.clone().add(new THREE.Vector3(0, 0, 2))); }
  else if (e.elite) spawnPickup(pick(['health', 'armor', 'ammo', 'grenade']), at);
  else if (r < 0.2 * sc) spawnPickup('ammo', at);
  else if (r < 0.28 * sc) spawnPickup('health', at);
  else if (r < 0.33 * sc) spawnPickup('armor', at);
  else if (r < 0.36 * sc) spawnPickup('grenade', at);
  if (e.T.boss && M) M.bossDead = true;
};

// ---------------- mission director ----------------
// Areas wake up only when the player first enters them; their doors seal until the area is cleared.
let M = null, spawnQ = [], spawnQT = 0;
const bossName = (def) => { const n = def.skin.names.colossus || 'COLOSSUS'; return /^THE /.test(n) ? n : 'the ' + n; };
function makeMission(i) {
  const def = LEVELS[i];
  const objCount = def.rooms.reduce((a, r) => a + (r.obj || 0), 0);
  return {
    idx: i, def, title: `MISSION ${i + 1} · ${def.name}`, objGot: 0, objNeed: objCount, hasKey: false,
    needKey: def.rooms.some(r => r.key), needBoss: !!def.objective.boss, bossDead: false, zone: null, exitT: 0, exitOn: false,
    areaText: '', areaHot: false, cleared: 0, t0: G.time,
    lines() {
      const o = this.def.objective, out = [{ text: `${o.verb} ${o.item.toLowerCase()}s`, count: `${this.objGot}/${this.objNeed}`, done: this.objGot >= this.objNeed }];
      if (this.needKey) out.push({ text: `Find the ${o.key.toLowerCase()}`, done: this.hasKey });
      if (this.needBoss) out.push({ text: `Destroy ${bossName(this.def)}`, done: this.bossDead, dim: this.objGot < this.objNeed });
      out.push({ text: o.exit, done: false, dim: !this.exitOn });
      return out;
    },
  };
}
function reveal(z) {
  z.revealed = true;
  for (const d of z.doors) for (const zi of d.zones) G.level.zones[zi].revealed = true;
}
function enemyList(spec) {
  const out = [], mul = [0.75, 1, 1.25][G.difficulty];
  for (const [t, n] of Object.entries(spec || {})) { const k = Math.max(1, Math.round(n * mul)); for (let i = 0; i < k; i++) out.push(t); }
  return out;
}
function queueSpawns(z, types) {
  const pts = G.level.spawnPoints(z, P.pos, types.length, z.room >= 0 ? 9 : 6);
  const eliteP = 0.04 + M.idx * 0.05 + (G.difficulty === 2 ? 0.06 : 0);
  types.forEach((t, i) => spawnQ.push({ type: t, pos: pts[i], zone: z, elite: t !== 'colossus' && Math.random() < eliteP }));
  z.pending = (z.pending || 0) + types.length;
}
function enterZone(z) {
  reveal(z);
  if (z.visited) return;
  z.visited = true;
  const types = enemyList(z.enemies);
  if (z.boss) types.unshift(z.boss);
  if (types.length) {
    z.state = 'active'; z.sealPending = true;
    queueSpawns(z, types);
    A.sfxAlarm();
    if (z.boss) hud.banner('WARNING: ' + (M.def.skin.names[z.boss] || EN.TYPES[z.boss].name), 'IT KNOWS YOU ARE HERE', 2600, 'boss');
    else hud.banner(z.name, 'HOSTILES DETECTED · DOORS SEALING', 1600, 'boss');
  } else {
    z.state = 'cleared';
    if (z.room >= 0) hud.banner(z.name, 'AREA CLEAR', 1200);
  }
}
function updateMission(dt) {
  const L = G.level; if (!L || !M) return;
  // staggered spawning
  spawnQT -= dt;
  while (spawnQ.length && spawnQT <= 0) {
    const q = spawnQ.shift(); spawnQT = 0.14;
    const e = EN.spawn(q.type, q.pos, { zone: q.zone, elite: q.elite, scale: q.type === 'colossus' ? Math.min(1, (L.wallH - 1) / 7) : 1 });
    q.zone.pending--;
  }
  const z = L.zoneAt(P.pos.x, P.pos.z);
  if (z && z !== M.zone) { M.zone = z; enterZone(z); }
  // area states
  for (const zz of L.zones) {
    if (zz.state !== 'active') continue;
    if (zz.sealPending && zz.doors.every(d => d.pos.distanceTo(P.pos) > 2.6) && L.zoneAt(P.pos.x, P.pos.z) === zz) { zz.sealPending = false; zz.doors.forEach(d => d.sealed = true); }
    const alive = EN.list.filter(e => e.alive && e.zone === zz).length + (zz.pending || 0);
    zz.alive = alive;
    if (alive === 0) {
      if (zz.wave2 && !zz.w2) {
        zz.w2 = true; queueSpawns(zz, enemyList(zz.wave2)); A.sfxAlarm();
        hud.banner('REINFORCEMENTS', zz.name, 1600, 'boss');
      } else {
        zz.state = 'cleared'; M.cleared++;
        for (const d of zz.doors) if (!d.zones.some(zi => L.zones[zi] !== zz && L.zones[zi].state === 'active')) d.sealed = false;
        G.stats.score += 250;
        hud.banner('AREA SECURED', zz.name, 1500, 'clear'); A.sfxUI('level');
      }
    }
  }
  // doors
  const objDone = M.objGot >= M.objNeed;
  for (const d of L.doors) {
    if (d.lock === 'key' && M.hasKey) d.lock = null;
    if (d.lock === 'obj' && objDone) d.lock = null;
    const dist = Math.hypot(d.pos.x - P.pos.x, d.pos.z - P.pos.z);
    d.want = !d.lock && !d.sealed && dist < 5.5;
    d.denyT -= dt;
    if ((d.lock || d.sealed) && dist < 3.4 && d.denyT <= 0) {
      d.denyT = 2.5; A.sfxDenied();
      hud.pickup(d.lock === 'key' ? 'LOCKED · REQUIRES ' + M.def.objective.key : d.lock === 'obj' ? `SEALED · ${M.def.objective.verb.toUpperCase()} ALL ${M.def.objective.item}S FIRST` : 'DOOR SEALED · CLEAR THE AREA', 'locked');
    }
  }
  // extraction
  const ready = objDone && (!M.needBoss || M.bossDead);
  if (ready && !M.exitOn) { M.exitOn = true; if (L.exit) L.exit.active = true; hud.banner('EXTRACTION ONLINE', M.def.objective.exit.toUpperCase(), 2600, 'clear'); A.sfxObjective(); }
  if (M.exitOn && L.exit && Math.hypot(L.exit.pos.x - P.pos.x, L.exit.pos.z - P.pos.z) < 2.3) {
    M.exitT += dt; hud.pickup(`EXTRACTING ${Math.min(100, Math.round(M.exitT / 1.5 * 100))}%`, 'health');
    if (M.exitT >= 1.5) completeLevel();
  } else M.exitT = 0;
  // area readout
  const cz = L.zoneAt(P.pos.x, P.pos.z);
  if (cz) { M.areaHot = cz.state === 'active'; M.areaText = cz.name + (cz.state === 'active' ? ` · ${cz.alive ?? 0} HOSTILES` : cz.visited ? ' · SECURED' : ''); }
}

// ---------------- campaign flow ----------------
let checkpoint = null;
function snapshot() {
  return { arsenal: JSON.parse(JSON.stringify({ owned: arsenal.owned, state: Object.fromEntries(Object.entries(arsenal.state).map(([k, v]) => [k, { ...v, reserve: v.reserve === Infinity ? -1 : v.reserve }])), grenades: arsenal.grenades, current: arsenal.current })),
    P: { hp: Math.max(P.hp, P.maxHp * 0.6), maxHp: P.maxHp, armor: P.armor, maxArmor: P.maxArmor, dashMax: P.dashMax }, perks: { ...G.perks }, perkList: [...G.perkList], perkCount: { ...perkCount }, stats: { ...G.stats } };
}
function restore(cp) {
  const a = cp.arsenal; Object.assign(arsenal.owned, a.owned);
  for (const [k, v] of Object.entries(a.state)) Object.assign(arsenal.state[k], { ...v, reserve: v.reserve === -1 ? Infinity : v.reserve });
  arsenal.grenades = a.grenades;
  Object.assign(P, cp.P); G.perks = { ...cp.perks }; G.perkList = [...cp.perkList];
  for (const k in perkCount) delete perkCount[k]; Object.assign(perkCount, cp.perkCount);
  G.stats = { ...cp.stats };
  equip(arsenal.owned[a.current] ? a.current : 'pistol', true); hud.perks();
}
function loadLevel(i) {
  EN.clearAll(); clearProjectiles();
  for (const p of G.pickups) scene.remove(p.g); G.pickups = []; spawnQ = [];
  const def = LEVELS[i];
  G.skin = def.skin; G.wave = 1 + i * 2;
  const L = buildLevel(def, scene, renderer);
  vmScene.environment = scene.environment;
  applyQuality();
  M = makeMission(i); G.mission = M;
  for (const it of L.items) spawnPickup(it.kind, it.pos, false, it.weapon);
  prewarm(def);
  P.pos.copy(L.start.pos); P.vel.set(0, 0, 0); P.yaw = L.start.yaw; P.pitch = 0; P.alive = true;
  M.zone = L.start.zone; L.start.zone.visited = true; L.start.zone.state = 'cleared'; reveal(L.start.zone);
  return L;
}
// Compile every shader this level can need while the briefing is up, so nothing stalls the first time it appears.
function prewarm(def) {
  const types = new Set(def.rooms.flatMap(r => [...Object.keys(r.enemies || {}), ...Object.keys(r.wave2 || {}), ...(r.boss ? [r.boss] : [])]));
  ['wasp', 'ripper', 'trooper', 'volatile'].forEach(t => types.add(t)); // hive and boss adds
  const far = P.pos.clone().add(new THREE.Vector3(0, -30, 0));
  const tmp = [...types].map(t => EN.spawn(t, far, { silent: true, elite: t === 'trooper' ? 'shielded' : false }));
  EN.prewarmProjectiles(far);
  const hidden = [];
  for (const sc of [scene, vmScene]) sc.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true; } });
  try { renderer.compile(scene, camera); renderer.compile(vmScene, vmCam); } catch (e) { }
  hidden.forEach(o => o.visible = false);
  EN.clearAll();
}
// Each mission's creatures and surfaces load behind its briefing (the key art and story show straight away).
let briefSeq = 0;
const sceneOpts = () => ({ env: () => scene.environment, compile: (s, c) => renderer.compile(s, c) });
async function showBriefing(i, story = false) {
  const def = LEVELS[i], seq = ++briefSeq;
  G.state = 'loading';
  ['title', 'gameover', 'pausem', 'complete', 'upgrade', 'missions'].forEach(id => $(id).hidden = true);
  $('hud').hidden = true;
  $('briefing').style.backgroundImage = def.art ? `linear-gradient(90deg, rgba(5,8,12,.94) 0%, rgba(5,8,12,.82) 45%, rgba(5,8,12,.35) 100%), url(${def.art})` : '';
  $('brNum').textContent = `MISSION ${i + 1} OF ${LEVELS.length}`;
  $('brName').textContent = def.name; $('brPlace').textContent = def.place; $('brText').textContent = def.brief;
  $('brObj').innerHTML = ''; $('brThreats').innerHTML = ''; $('brWeapons').textContent = '';
  const bb = $('btnBegin'); bb.disabled = true; bb.innerHTML = 'PREPARING 0%';
  // new mission: play its story scene while everything loads behind it (retries and restarts go straight to the briefing)
  let loaded, watching = story;
  if (story) {
    G.state = 'cutscene'; A.playAmbience(null);
    playScene('mission' + i, { ...sceneOpts(), ready: new Promise((r) => loaded = r), accent: def.theme.accent }).then(() => {
      if (seq !== briefSeq) return;
      watching = false; $('briefing').hidden = false; G.state = bb.disabled ? 'loading' : 'briefing'; A.playAmbience(def.ambience);
    });
  } else $('briefing').hidden = false;
  await loadLevelAssets(def, (k) => { if (seq === briefSeq) bb.innerHTML = `PREPARING ${Math.round(k * 100)}%`; });
  if (seq !== briefSeq) return;
  bb.disabled = false; bb.innerHTML = 'BEGIN MISSION <span>▶</span>';
  loadLevel(i);
  checkpoint = snapshot();
  if (!watching) G.state = 'briefing';
  $('brNum').textContent = `MISSION ${i + 1} OF ${LEVELS.length}`;
  $('brName').textContent = def.name; $('brPlace').textContent = def.place; $('brText').textContent = def.brief;
  const o = def.objective;
  $('brObj').innerHTML = [`${o.verb} ${M.objNeed} ${o.item.toLowerCase()}s`, o.key ? `Find the ${o.key.toLowerCase()}` : null, o.boss ? `Destroy ${bossName(def)}` : null, o.exit].filter(Boolean).map(t => `<li>${t}</li>`).join('');
  const types = [...new Set(def.rooms.flatMap(r => [...Object.keys(r.enemies || {}), ...Object.keys(r.wave2 || {}), ...(r.boss ? [r.boss] : [])]))];
  $('brThreats').innerHTML = types.map(t => `<span>${def.skin.names[t] || EN.TYPES[t].name}</span>`).join('');
  const wps = def.rooms.filter(r => r.weapon).map(r => W[r.weapon].name);
  $('brWeapons').textContent = wps.length ? wps.join(' · ') : '—';
  A.setMusicIntensity(0.15);
  if (!watching) A.playAmbience(def.ambience);
  if (loaded) loaded();
}
function beginMission() {
  $('briefing').hidden = true; $('hud').hidden = false;
  G.state = 'playing'; lock(); M.t0 = G.time;
  hud.weaponChanged();
  hud.banner(M.def.name, M.def.place, 2600);
}
function completeLevel() {
  if (G.state !== 'playing') return;
  G.state = 'complete'; input.fire = input.ads = false;
  A.loopSet('flame', false); A.loopSet('spin', false); A.sfxComplete();
  document.exitPointerLock && document.exitPointerLock();
  const s = G.stats, c = checkpoint.stats, t = G.time - M.t0;
  const kills = s.kills - c.kills, shots = s.shots - c.shots, hits = s.hits - c.hits, taken = (s.taken || 0) - (c.taken || 0);
  const acc = shots ? Math.min(100, Math.round(hits / shots * 100)) : 0;
  const totalAreas = G.level.zones.filter(z => Object.keys(z.enemies).length || z.boss).length;
  const grade = taken < P.maxHp * 0.5 && acc >= 40 ? 'S' : taken < P.maxHp * 1.2 ? 'A' : taken < P.maxHp * 2.5 ? 'B' : 'C';
  const bonus = { S: 5000, A: 3000, B: 1500, C: 500 }[grade];
  s.score += bonus;
  const unlocked = store.get('unlocked', 0); if (M.idx + 1 > unlocked) store.set('unlocked', Math.min(LEVELS.length - 1, M.idx + 1));
  const last = M.idx === LEVELS.length - 1 || G.standalone;
  $('cpTitle').textContent = M.idx === LEVELS.length - 1 && !G.standalone ? 'CAMPAIGN COMPLETE' : 'MISSION COMPLETE';
  $('cpSub').textContent = `${M.def.name} · ${M.def.place}`;
  $('cpStory').textContent = M.def.outro || '';
  $('cpGrade').textContent = grade; $('cpGrade').className = 'grade g' + grade;
  $('cpStats').innerHTML = [
    ['TIME', fmtTime(t)], ['HOSTILES DESTROYED', kills], ['HEADSHOTS', s.headshots - c.headshots], ['ACCURACY', acc + '%'],
    ['DAMAGE TAKEN', Math.round(taken)], ['AREAS SECURED', `${M.cleared}/${totalAreas}`], [M.def.objective.item + 'S', `${M.objGot}/${M.objNeed}`], ['RATING BONUS', '+' + bonus.toLocaleString()],
    ['MISSION SCORE', Math.floor(s.score - c.score).toLocaleString()], ['TOTAL SCORE', Math.floor(s.score).toLocaleString()],
  ].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
  $('btnNext').textContent = last && M.idx !== LEVELS.length - 1 ? 'RETURN TO TITLE' : 'CONTINUE ▶';
  if (last && !G.standalone && !G.cheatsUsed && s.score > store.get('best', 0)) store.set('best', Math.floor(s.score));
  $('complete').hidden = false; $('hud').hidden = true;
}
// ---------------- upgrades ----------------
const PERKS = [
  { id: 'vitality', name: 'REINFORCED FRAME', icon: '✚', desc: '+25 max health and full heal.', max: 3, apply() { P.maxHp += 25; P.hp = P.maxHp; } },
  { id: 'plating', name: 'REACTIVE PLATING', icon: '⬢', desc: '+25 max armor. Gain 50 armor at the start of every wave.', max: 1, apply() { P.maxArmor += 25; G.perks.plating = 1; P.armor = P.maxArmor; } },
  { id: 'doubleJump', name: 'GRAV BOOTS', icon: '⇈', desc: 'Jump again in mid-air.', max: 1, apply() { G.perks.doubleJump = 1; } },
  { id: 'siphon', name: 'SIPHON CORE', icon: '♡', desc: 'Every kill restores 4 health.', max: 2, apply() { G.perks.siphon = (G.perks.siphon || 0) + 4; } },
  { id: 'adrenaline', name: 'ADRENAL SURGE', icon: '↑', desc: 'Kills grant +30% move speed for 2.5s.', max: 1, apply() { G.perks.adrenaline = 1; } },
  { id: 'quickhands', name: 'QUICK HANDS', icon: '↻', desc: 'Reload and charge 20% faster.', max: 2, apply() { G.perks.reloadMul = (G.perks.reloadMul || 1) * 0.8; } },
  { id: 'overclock', name: 'OVERCLOCK', icon: '≫', desc: 'All weapons fire 12% faster.', max: 2, apply() { G.perks.rpmMul = (G.perks.rpmMul || 1) * 1.12; } },
  { id: 'heavy', name: 'HOLLOW POINTS', icon: '✦', desc: 'All weapon damage +12%.', max: 3, apply() { G.perks.dmgMul = (G.perks.dmgMul || 1) * 1.12; } },
  { id: 'headhunter', name: 'HEADHUNTER', icon: '◎', desc: 'Headshot damage +30%.', max: 2, apply() { G.perks.headMul = (G.perks.headMul || 1) * 1.3; } },
  { id: 'ricochet', name: 'RICOCHET', icon: '↯', desc: 'Bullets that hit walls can bounce into nearby enemies.', max: 1, apply() { G.perks.ricochet = 1; } },
  { id: 'explosive', name: 'VOLATILE ROUNDS', icon: '✸', desc: 'Bullets that hit surfaces sometimes explode.', max: 1, apply() { G.perks.explosive = 1; } },
  { id: 'demolitions', name: 'DEMOLITIONS', icon: '◉', desc: 'Explosion radius +30%.', max: 1, apply() { G.perks.blastMul = 1.3; } },
  { id: 'frag', name: 'FRAG BANDOLIER', icon: '●', desc: 'Carry 2 more grenades and refill them now.', max: 1, apply() { G.perks.grenMax = 5; arsenal.grenades = 5; } },
  { id: 'dash', name: 'PHASE THRUSTERS', icon: '➤', desc: 'Dash cooldown −40%.', max: 1, apply() { P.dashMax *= 0.6; } },
  { id: 'steady', name: 'STABILIZERS', icon: '≡', desc: 'Recoil −40%.', max: 1, apply() { G.perks.recoilMul = 0.6; } },
  { id: 'scavenger', name: 'SCAVENGER', icon: '▤', desc: 'Enemies drop supplies 60% more often.', max: 1, apply() { G.perks.scavenger = 1; } },
  { id: 'executioner', name: 'EXECUTIONER', icon: '⊗', desc: '+35% damage to enemies under 30% health.', max: 1, apply() { G.perks.executioner = 1; } },
  { id: 'regen', name: 'NANITE REPAIR', icon: '✲', desc: 'Regenerate health after 4s without taking damage.', max: 1, apply() { G.perks.regen = 1; } },
  { id: 'arc', name: 'ARC AMPLIFIER', icon: 'ϟ', desc: 'Lightning chains to 2 extra targets.', max: 1, need: 'tesla', apply() { G.perks.chains = 2; } },
  { id: 'pierce', name: 'PENETRATOR', icon: '⇶', desc: 'Bullets pierce one additional enemy.', max: 1, apply() { G.perks.pierce = 1; } },
  { id: 'brawler', name: 'BRAWLER', icon: '◈', desc: 'Melee damage x2.5.', max: 1, apply() { G.perks.meleeMul = 2.5; } },
  { id: 'thick', name: 'DERMAL WEAVE', icon: '▣', desc: 'Take 15% less damage.', max: 2, apply() { G.perks.armorMul = (G.perks.armorMul || 1) * 0.85; } },
  { id: 'swift', name: 'SERVO LEGS', icon: '»', desc: 'Move 10% faster.', max: 1, apply() { G.perks.speedMul = 1.1; } },
];
const perkCount = {};
function openUpgrade() {
  G.state = 'upgrade';
  document.exitPointerLock && document.exitPointerLock();
  input.fire = input.ads = false;
  const cards = [];
  const unowned = WEAPONS.filter(w => !arsenal.owned[w.id]);
  const upgradable = WEAPONS.filter(w => arsenal.owned[w.id] && arsenal.state[w.id].level < 3);
  const perks = PERKS.filter(p => (perkCount[p.id] || 0) < p.max && (!p.need || arsenal.owned[p.need]));
  // order unlocks roughly by power
  const order = ['rifle', 'shotgun', 'plasma', 'launcher', 'sniper', 'tesla', 'flame', 'cryo', 'rocket', 'rail', 'minigun'];
  const nextW = order.filter(id => !arsenal.owned[id]).slice(0, 4).sort(() => Math.random() - 0.5);

  const shuffled = perks.sort(() => Math.random() - 0.5);
  while (cards.length < 3) {
    if (upgradable.length && Math.random() < 0.4) { const w = upgradable.splice(randi(0, upgradable.length - 1), 1)[0]; cards.push({ kind: 'upgrade', w }); }
    else if (shuffled.length) cards.push({ kind: 'perk', p: shuffled.shift() });
    else break;
  }
  $('upWave').textContent = `${M.def.name} COMPLETE · PREPARE FOR MISSION ${M.idx + 2}`;
  $('upCards').innerHTML = cards.map((c, i) => {
    if (c.kind === 'weapon') return `<button class="card weapon" data-i="${i}"><div class="ck">NEW WEAPON</div><div class="ci">${weaponGlyph(c.w)}</div><div class="ct">${c.w.name}</div><div class="cc">${c.w.cls}</div><div class="cd">${c.w.desc}</div><div class="cs">${weaponStats(c.w)}</div><div class="kb">[${i + 1}]</div></button>`;
    if (c.kind === 'upgrade') { const lv = arsenal.state[c.w.id].level; return `<button class="card upgrade" data-i="${i}"><div class="ck">WEAPON MOD · MK ${lv + 1}</div><div class="ci">${weaponGlyph(c.w)}</div><div class="ct">${c.w.name}</div><div class="cc">${'◆'.repeat(lv + 1)}${'◇'.repeat(2 - lv)}</div><div class="cd">+20% damage, +25% magazine, 12% faster reload, +8% fire rate.</div><div class="kb">[${i + 1}]</div></button>`; }
    return `<button class="card perk" data-i="${i}"><div class="ck">AUGMENT${c.p.max > 1 ? ` · ${(perkCount[c.p.id] || 0) + 1}/${c.p.max}` : ''}</div><div class="ci glyph">${c.p.icon}</div><div class="ct">${c.p.name}</div><div class="cd">${c.p.desc}</div><div class="kb">[${i + 1}]</div></button>`;
  }).join('');
  $('upgrade').hidden = false;
  const choose = (i) => {
    const c = cards[i]; if (!c) return;
    if (c.kind === 'weapon') { unlock(c.w.id); equip(c.w.id); hud.feed('ACQUIRED: ' + c.w.name, 'elite'); }
    else if (c.kind === 'upgrade') { arsenal.state[c.w.id].level++; arsenal.state[c.w.id].mag = stat(c.w, 'mag'); hud.feed(c.w.name + ' UPGRADED', 'elite'); }
    else { c.p.apply(); perkCount[c.p.id] = (perkCount[c.p.id] || 0) + 1; G.perkList.push(c.p); hud.perks(); hud.feed('AUGMENT: ' + c.p.name, 'elite'); }
    // resupply between missions
    for (const w of WEAPONS) if (arsenal.owned[w.id] && w.reserve !== Infinity) { const s = arsenal.state[w.id]; s.reserve = Math.min(w.maxReserve, s.reserve + Math.ceil(w.maxReserve * 0.25)); }
    P.hp = Math.max(P.hp, P.maxHp); P.armor = Math.max(P.armor, 50);
    A.sfxUI('select');
    $('upgrade').hidden = true;
    removeEventListener('keydown', upKey);
    showBriefing(M.idx + 1, true);
  };
  $('upCards').querySelectorAll('.card').forEach(b => { b.onclick = () => choose(+b.dataset.i); b.onmouseenter = () => A.sfxUI('hover'); });
  const upKey = (e) => { if (['Digit1', 'Digit2', 'Digit3'].includes(e.code) && G.state === 'upgrade') choose(+e.code.slice(5) - 1); };
  addEventListener('keydown', upKey);
}
function weaponStats(w) {
  const dps = Math.round(w.dmg * (w.pellets || 1) * (w.kind === 'cone' ? w.tick : w.rpm / 60));
  return `<span>DMG ${w.dmg}${w.pellets ? '×' + w.pellets : ''}</span><span>RPM ${w.kind === 'cone' ? 'STREAM' : w.rpm}</span><span>MAG ${w.mag}</span><span>DPS ~${dps}</span>`;
}
function weaponGlyph(w) {
  const c = '#' + new THREE.Color(w.color || w.tracer || 0xffc060).getHexString();
  const shapes = {
    pistol: '<rect x="20" y="22" width="44" height="10"/><rect x="24" y="32" width="12" height="20" transform="rotate(12 30 32)"/>',
    smg: '<rect x="14" y="22" width="56" height="12"/><rect x="34" y="34" width="8" height="22"/><rect x="22" y="34" width="9" height="14"/><rect x="70" y="25" width="12" height="6"/>',
    rifle: '<rect x="8" y="24" width="70" height="10"/><rect x="78" y="27" width="14" height="4"/><rect x="38" y="34" width="9" height="18" transform="rotate(-12 42 34)"/><rect x="24" y="34" width="8" height="14"/><rect x="40" y="16" width="16" height="7"/>',
    shotgun: '<rect x="6" y="22" width="84" height="8"/><rect x="40" y="30" width="44" height="6"/><rect x="50" y="30" width="18" height="9"/><rect x="6" y="28" width="22" height="12"/>',
    sniper: '<rect x="4" y="26" width="90" height="6"/><rect x="34" y="14" width="30" height="9"/><rect x="4" y="30" width="26" height="12"/><rect x="40" y="32" width="8" height="12"/>',
    plasma: '<rect x="14" y="20" width="50" height="18" rx="5"/><rect x="64" y="25" width="22" height="8"/><circle cx="70" cy="29" r="7" fill="none" stroke-width="3"/><circle cx="80" cy="29" r="7" fill="none" stroke-width="3"/>',
    rocket: '<rect x="6" y="20" width="84" height="16" rx="4"/><rect x="40" y="36" width="8" height="14"/><rect x="60" y="36" width="8" height="10"/><polygon points="90,20 98,28 90,36"/>',
    launcher: '<circle cx="40" cy="30" r="13"/><rect x="50" y="24" width="38" height="12"/><rect x="20" y="40" width="9" height="14"/>',
    rail: '<rect x="10" y="22" width="80" height="5"/><rect x="10" y="33" width="80" height="5"/><rect x="10" y="27" width="80" height="6" opacity="0.5"/><rect x="18" y="38" width="10" height="14"/>',
    flame: '<rect x="14" y="20" width="56" height="10"/><rect x="22" y="31" width="34" height="13" rx="6"/><polygon points="70,20 88,16 88,34 70,30"/>',
    tesla: '<rect x="14" y="22" width="40" height="14"/><circle cx="66" cy="29" r="9"/><line x1="66" y1="29" x2="92" y2="18" stroke-width="3"/><line x1="66" y1="29" x2="92" y2="40" stroke-width="3"/>',
    cryo: '<rect x="14" y="20" width="50" height="12"/><rect x="18" y="33" width="14" height="14" rx="4"/><rect x="36" y="33" width="14" height="14" rx="4"/><polygon points="64,22 86,16 86,36 64,30"/>',
    minigun: '<rect x="10" y="18" width="30" height="24" rx="3"/><rect x="40" y="20" width="52" height="4"/><rect x="40" y="28" width="52" height="4"/><rect x="40" y="36" width="52" height="4"/>',
  };
  return `<svg viewBox="0 0 100 60" fill="${c}" stroke="${c}">${shapes[w.id]}</svg>`;
}

// ---------------- cheat console ----------------
// Codes are stored only as salted hashes. You'll have to be told what they are.
const fnv = (s) => { let x = 0x811c9dc5; for (const ch of 'IV#' + s) { x ^= ch.charCodeAt(0); x = Math.imul(x, 0x01000193) >>> 0; } return x.toString(36); };
const CHEATS = {
  '1nl44cr': () => { WEAPONS.forEach(w => { unlock(w.id); const s = arsenal.state[w.id]; s.mag = stat(w, 'mag'); s.reserve = w.maxReserve; }); return 'ALL WEAPONS UNLOCKED'; },
  '2ck77': () => tog('god', 'GOD MODE'),
  '1gnl18n': () => tog('life', 'INFINITE HEALTH'),
  '17xi8rd': () => tog('ammo', 'INFINITE AMMO'),
  'q1oja3': () => { P.hp = Math.max(P.hp, 200); P.armor = P.maxArmor; return 'HEALTH BOOST: 200 HP OVERCHARGE'; },
  '6mygxt': () => tog('speed', 'SPEED BOOST'),
  '12fas3': () => tog('lowgrav', 'LOW GRAVITY'),
  '7mdk46': () => tog('onehit', 'ONE-HIT KILLS'),
  'yihtj0': () => { const r = tog('slowmo', 'TIME WARP'); G.enemyTimeScale = G.cheats.slowmo ? 0.3 : 1; return r; },
  'xaa6r': () => tog('ghost', 'INVISIBILITY'),
  'xklfga': () => { spawnQ.forEach(q => q.zone.pending--); spawnQ = []; EN.killAll(); return 'ALL HOSTILES DESTROYED'; },
  '13c0rg5': () => { setTimeout(() => { closeConsole(); completeLevel(); }, 50); return `SKIPPING ${M ? M.def.name : 'MISSION'}`; },
  '1d8qbeg': () => { WEAPONS.forEach(w => { if (arsenal.owned[w.id]) { arsenal.state[w.id].level = 3; arsenal.state[w.id].mag = stat(w, 'mag'); } }); return 'OWNED WEAPONS MAXED'; },
  'utmkrx': () => tog('bighead', 'BIG HEAD MODE'),
  'kjx926': () => { CHEATS['1nl44cr'](); WEAPONS.forEach(w => { arsenal.state[w.id].level = 3; arsenal.state[w.id].mag = stat(w, 'mag'); }); G.cheats.god = G.cheats.ammo = true; return 'GODSPEED: EVERYTHING UNLOCKED'; },
  'n77s8x': () => { G.cheats = {}; G.enemyTimeScale = 1; return 'ALL CHEATS DISABLED'; },
};
function tog(k, label) { G.cheats[k] = !G.cheats[k]; return `${label} ${G.cheats[k] ? 'ON' : 'OFF'}`; }
let conBuf = '', prevState = 'playing';
function openConsole() {
  prevState = G.state; G.state = 'console'; conBuf = ''; input.fire = input.ads = false; for (const k in keys) keys[k] = false; $('console').hidden = false; renderConsole();
  if (G.touch) { const f = $('conField'); f.value = ''; f.hidden = false; setTimeout(() => f.focus(), 30); }
}
function submitConsole() {
  if (G.touch) conBuf = $('conField').value;
  const code = conBuf.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const fn = CHEATS[fnv(code)];
  if (fn) { const m = fn(); G.cheatsUsed = true; A.sfxUI('cheat'); renderConsole('✔ ' + m); hud.feed('CHEAT: ' + m, 'cheat'); setTimeout(() => { if (G.state === 'console') closeConsole(); }, 650); }
  else { A.sfxUI('deny'); renderConsole('✖ INVALID CODE'); }
  conBuf = ''; if (G.touch) $('conField').value = ''; renderConsole();
}
function closeConsole() { $('console').hidden = true; G.state = 'playing'; if (G.touch) $('conField').blur(); }
function renderConsole(msg) { $('conIn').textContent = conBuf; if (msg !== undefined) { $('conMsg').textContent = msg; } }
function consoleKey(e) {
  if (e.code === 'Escape' || e.code === 'Backquote' || e.code === 'Backslash') { closeConsole(); return; }
  if (e.code === 'Enter') { submitConsole(); return; }
  if (e.code === 'Backspace') conBuf = conBuf.slice(0, -1);
  else if (e.key.length === 1 && conBuf.length < 24) conBuf += e.key.toUpperCase();
  renderConsole();
}

// ---------------- game flow ----------------
function resetRun() {
  Object.assign(P, { hp: 175, maxHp: 175, armor: 50, maxArmor: 100, alive: true, dashMax: 2.2, dashCd: 0 });
  G.perks = {}; G.perkList = []; for (const k in perkCount) delete perkCount[k]; hud.perks();
  G.stats = { kills: 0, headshots: 0, shots: 0, hits: 0, damage: 0, score: 0, timeAlive: 0, bestCombo: 1, taken: 0 };
  G.combo = 0; G.comboMult = 1; G.comboT = 0; G.cheatsUsed = Object.values(G.cheats).some(Boolean);
  G.enemyTimeScale = G.cheats.slowmo ? 0.3 : 1;
  resetArsenal();
}
function startCampaign(i = 0, standalone = false) {
  A.initAudio();
  resetRun(); G.standalone = standalone;
  // starting later in the campaign: hand over the weapons earlier missions would have given
  for (let j = 0; j < i; j++) LEVELS[j].rooms.forEach(r => { if (r.weapon) unlock(r.weapon); });
  if (i > 0) { P.maxHp += 25 * Math.min(2, i); P.hp = P.maxHp; arsenal.grenades = 3; }
  showBriefing(i, true);
}
function pause() {
  if (G.state !== 'playing') return;
  G.state = 'paused'; input.fire = input.ads = false;
  A.loopSet('flame', false); A.loopSet('spin', false);
  $('pausem').hidden = false;
  $('pmObj').innerHTML = M.lines().map(l => `<div class="ob ${l.done ? 'done' : ''} ${l.dim ? 'dim' : ''}"><i>${l.done ? '✔' : '◇'}</i>${l.text}${l.count ? `<b>${l.count}</b>` : ''}</div>`).join('');
  $('pmTitle').textContent = M.title;
  drawFullMap($('bigMap'));
  document.exitPointerLock && document.exitPointerLock();
}
function resume() { closeArmory(); $('pausem').hidden = true; $('settingsPanel').hidden = true; G.state = 'playing'; lock(); }
function die() {
  P.alive = false; G.state = 'dead'; P.hp = 0;
  A.loopSet('flame', false); A.loopSet('spin', false);
  hud.banner('K.I.A.', '', 1500, 'boss');
  document.exitPointerLock && document.exitPointerLock();
  setTimeout(showGameOver, 1600);
}
function showGameOver() {
  const s = G.stats, c = checkpoint ? checkpoint.stats : s;
  $('goStats').innerHTML = [
    ['MISSION', `${M.idx + 1} · ${M.def.name}`], ['OBJECTIVES', `${M.objGot}/${M.objNeed}`], ['KILLS THIS MISSION', s.kills - c.kills], ['HEADSHOTS', s.headshots - c.headshots],
    ['ACCURACY', s.shots - c.shots ? Math.min(100, Math.round((s.hits - c.hits) / (s.shots - c.shots) * 100)) + '%' : '—'], ['TIME', fmtTime(G.time - M.t0)],
  ].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
  $('goBest').textContent = 'RETRY RESTARTS THE MISSION WITH THE GEAR YOU HAD WHEN IT BEGAN';
  $('gameover').hidden = false; $('hud').hidden = true;
}
// The Mother is dead: the closing scene, then the title.
function ending() {
  G.state = 'cutscene'; $('hud').hidden = true; A.playAmbience(null); A.setMusicIntensity(0.1);
  playScene('ending', sceneOpts()).then(toTitle);
}
const fmtTime = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
function toTitle() {
  EN.clearAll(); clearProjectiles(); spawnQ = [];
  closeArmory();
  ['gameover', 'pausem', 'hud', 'upgrade', 'settingsPanel', 'complete', 'briefing', 'missions'].forEach(id => $(id).hidden = true);
  $('title').hidden = false; G.state = 'title';
  $('bestScore').textContent = store.get('best', 0).toLocaleString();
  document.exitPointerLock && document.exitPointerLock();
  loadLevel(M ? M.idx : 0); A.playAmbience(M.def.ambience); // the last mission's assets are the ones in memory
}

// ---------------- menus ----------------
const DIFF = ['RECRUIT', 'VETERAN', 'NIGHTMARE'], QUAL = ['PERFORMANCE', 'HIGH', 'ULTRA'];
function syncMenu() {
  $('btnDiff').querySelector('b').textContent = DIFF[G.difficulty];
  $('btnQual').querySelector('b').textContent = QUAL[G.quality];
  $('bestScore').textContent = store.get('best', 0).toLocaleString();
}
$('btnDeploy').onclick = () => { goFullscreen(); A.initAudio(); A.sfxUI('select'); startCampaign(0); };
$('btnMissions').onclick = () => {
  A.initAudio(); A.sfxUI('select');
  // every mission can be played on its own: it starts with the weapons earlier missions would have handed over and ends back at the title
  $('msList').innerHTML = LEVELS.map((l, i) => `<button class="mission" data-i="${i}" style="--a:#${new THREE.Color(l.theme.accent).getHexString()}${l.art ? `;background-image:linear-gradient(180deg,rgba(5,8,12,.55),rgba(5,8,12,.92)),url(${l.art});background-size:cover;background-position:center` : ''}"><small>MISSION ${i + 1}</small><b>${l.name}</b><span>${l.place}</span><em>PLAY STANDALONE ▶</em></button>`).join('');
  $('msList').querySelectorAll('.mission').forEach(b => b.onclick = () => { A.sfxUI('select'); startCampaign(+b.dataset.i, true); });
  $('missions').hidden = false;
};
$('btnBegin').onclick = () => { goFullscreen(); A.sfxUI('select'); beginMission(); };
$('btnNext').onclick = () => { A.sfxUI('select'); $('complete').hidden = true; if (M.idx === LEVELS.length - 1) ending(); else if (G.standalone) toTitle(); else openUpgrade(); };
$('btnDiff').onclick = () => { G.difficulty = (G.difficulty + 1) % 3; store.set('difficulty', G.difficulty); A.initAudio(); A.sfxUI('select'); syncMenu(); };
$('btnQual').onclick = () => { G.quality = (G.quality + 1) % 3; store.set('quality', G.quality); applyQuality(); A.initAudio(); A.sfxUI('select'); syncMenu(); };
$('btnManual').onclick = () => { A.initAudio(); A.sfxUI('select'); $('manual').hidden = false; };
$('btnControls').onclick = () => { A.initAudio(); A.sfxUI('select'); $('controls').hidden = false; };
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => { A.sfxUI('select'); b.closest('.modal').hidden = true; });
document.querySelectorAll('button').forEach(b => b.addEventListener('mouseenter', () => A.sfxUI('hover')));
$('btnResume').onclick = resume;
$('btnArmory').onclick = openArmory;
initArmory();
$('btnRestart').onclick = () => { $('pausem').hidden = true; restore(checkpoint); showBriefing(M.idx); };
$('btnQuit').onclick = toTitle;
$('btnSettings').onclick = () => { $('settingsPanel').hidden = !$('settingsPanel').hidden; };
$('btnRetry').onclick = () => { restore(checkpoint); showBriefing(M.idx); };
$('btnTitle').onclick = toTitle;
for (const [id, key, fmt] of [['setSens', 'sens', v => (+v).toFixed(2)], ['setFov', 'fov', v => v], ['setVol', 'volume', v => Math.round(v * 100) + '%'], ['setMus', 'music', v => Math.round(v * 100) + '%']]) {
  if (!$(id)) continue;
  const inp = $(id); inp.value = G.settings[key]; inp.nextElementSibling.textContent = fmt(inp.value);
  inp.oninput = () => { G.settings[key] = +inp.value; inp.nextElementSibling.textContent = fmt(inp.value); store.set('settings', G.settings); A.setVolumes(); };
}
// field manual
$('manWeapons').innerHTML = WEAPONS.map(w => `<div class="mcard"><div class="mi">${weaponGlyph(w)}</div><div><b>${w.name}</b><small>${w.cls} · KEY ${w.key}</small><p>${w.desc}</p><div class="cs">${weaponStats(w)}</div></div></div>`).join('');
$('manEnemies').innerHTML = Object.values(EN.TYPES).map(T => `<div class="mcard"><div class="mi dot" style="--c:#${new THREE.Color(T.eye).getHexString()}"></div><div><b>${T.name}</b><small>${T.boss ? 'BOSS' : 'HOSTILE'} · ${Math.round(T.hp)} HP</small><p>${T.desc}</p></div></div>`).join('')
  + `<div class="mcard wide"><div><b>ELITE MODIFIERS</b><p>${EN.ELITES.map(e => `<span style="color:#${new THREE.Color(e.color).getHexString()}">${e.name}</span>`).join(' · ')} — elites have more health, glow, and always drop supplies.</p></div></div>`;
syncMenu();
if (matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches) $('touchNote').hidden = false;

// ---------------- touch ----------------
if (G.touch) {
  initTouch({
    fire(on) { touchFireHeld = on; input.fire = on; if (on) input.firePressed = true; },
    adsToggle() { input.ads = !input.ads; }, adsOn() { return input.ads; },
    jump, dash, reload: startReload, melee, grenade: throwGrenade, cycle,
    crouch(on) { keys.KeyC = on; },
    pause() { if (G.state === 'playing') pause(); },
    console() { openConsole(); },
    audio() { A.initAudio(); },
    zoom() { return arsenal.ads > 0.5 ? (W[arsenal.current].scope ? 0.3 : 0.6) : 1; },
    mouse(dx, dy) { input.mdx += dx; input.mdy += dy; },
  });
  $('conClose').onclick = () => closeConsole();
  $('btnControls').querySelector('b').textContent = 'TOUCH';
  const af = $('setAuto'); af.checked = G.settings.autofire !== false; af.onchange = () => { G.settings.autofire = af.checked; store.set('settings', G.settings); };
  document.querySelector('#upgrade .hint').textContent = 'TAP A CARD · YOU ALSO GET A HEALTH AND AMMO RESUPPLY';
  $('conGo').onclick = () => submitConsole();
}

// ---------------- loop ----------------
let last = performance.now(), titleT = 0, fpsAcc = 0, fpsN = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (G.hitstop > 0) { G.hitstop -= dt; dt *= 0.2; }
  G.dt = dt;
  const playing = G.state === 'playing';
  const live = playing || G.state === 'dead';
  if (live) {
    G.time += dt; G.stats.timeAlive += playing ? dt : 0;
    if (P.alive) updatePlayer(dt);
    else { P.height = damp(P.height, 0.3, 3, dt); P.eye.set(P.pos.x, P.pos.y + P.height, P.pos.z); P.pitch = damp(P.pitch, 0.4, 2, dt); }
    updateCamera(dt);
    updateWeapons(dt, input);
    EN.updateEnemies(dt);
    if (playing) { updateMission(dt); updatePickups(dt); }
    G.comboT -= dt; if (G.comboT <= 0 && G.combo > 0) { G.combo = 0; G.comboMult = 1; }
    hud.update(dt);
    input.firePressed = false; input.mdx = 0; input.mdy = 0;
  } else if (G.state === 'title' || G.state === 'briefing') {
    titleT += dt; G.time += dt;
    const a = titleT * 0.08, c0 = G.level ? G.level.start.pos : new THREE.Vector3();
    camera.position.set(c0.x + Math.sin(a) * 6, (G.level ? Math.min(3.2, G.level.wallH - 1.2) : 3) + Math.sin(titleT * 0.3) * 0.3, c0.z + Math.cos(a) * 6);
    camera.lookAt(c0.x - Math.sin(a) * 8, 1.6, c0.z - Math.cos(a) * 8); camera.fov = 70; camera.updateProjectionMatrix();
    if (G.state === 'briefing') updatePickups(0);
    vmCam.position.copy(camera.position); vmCam.quaternion.copy(camera.quaternion);
    arsenal.models[arsenal.current].g.visible = false;
  } else if (G.state === 'cutscene') { G.time += dt; updateScene(dt); }
  else if (G.state === 'paused') drawFullMap($('bigMap'));
  if (G.state !== 'title' && G.state !== 'briefing' && arsenal.models[arsenal.current]) { if (G.state !== 'dead' && !(W[arsenal.current].scope && arsenal.ads > 0.85)) arsenal.models[arsenal.current].g.visible = true; if (G.state === 'dead') arsenal.models[arsenal.current].g.visible = false; }
  updateWorld(dt, camera.position);
  FX.updateFX(G.state === 'paused' || G.state === 'upgrade' || G.state === 'console' ? 0 : dt, camera);
  G.dmgFx = Math.max(0, G.dmgFx - dt * 1.6);
  post.uniforms.uTime.value = G.time;
  post.uniforms.uDamage.value = G.dmgFx;
  post.uniforms.uLow.value = G.state === 'title' || G.state === 'briefing' || G.state === 'cutscene' ? 0 : clamp(1 - P.hp / (P.maxHp * 0.35), 0, 1);
  post.uniforms.uAb.value = (P.dashT > 0 ? 0.6 : 0) + (W[arsenal.current].id === 'rail' ? arsenal.charge * 0.3 : 0);
  post.uniforms.uSlow.value = damp(post.uniforms.uSlow.value, G.cheats.slowmo && G.state !== 'title' ? 1 : 0, 4, dt);
  post.uniforms.uGod.value = G.cheats.god && G.state !== 'title' ? 1 : 0;
  const cine = G.state === 'cutscene';
  vp.enabled = G.state !== 'title' && G.state !== 'briefing' && !cine;
  if (cine && !stage.live) return; // a painted shot covers the whole screen
  rp.scene = cine ? stage.scene : scene; rp.camera = cine ? stage.camera : camera; if (gtao) gtao.enabled = G.quality === 2 && !cine;
  composer.render(dt);
}
requestAnimationFrame(frame);

addEventListener('resize', () => {
  camera.aspect = vmCam.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); vmCam.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
  post.uniforms.uRes.value.set(innerWidth, innerHeight);
});
try { toTitle(); } catch (err) { window.__ivFail && window.__ivFail(err.message || String(err)); throw err; }
$('loading').classList.add('done');
// phones can run out of graphics memory; say so instead of showing a frozen screen
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); $('ctxLost').hidden = false; document.exitPointerLock && document.exitPointerLock(); });
if (ASSETS.failed.length) { const n = $('assetNote'); n.hidden = false; n.textContent = 'Some assets could not load on this device and use the original artwork: ' + ASSETS.failed.join(', '); }
if (LITE) { $('liteNote').hidden = false; $('btnHD').onclick = () => location.reload(); }
