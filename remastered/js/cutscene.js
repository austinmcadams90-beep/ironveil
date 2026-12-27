// Story scenes: an intro, one before each mission, and an ending. Painted shots with a slow camera drift tell the story;
// live 3D shots on a small lit stage introduce the new hostiles and weapons, using the same models the mission uses.
// Click or Space moves on a shot, SKIP or Esc ends the scene. The next mission loads while the first shots play.
import { THREE, G, clamp } from './core.js';
import * as A from './audio.js';
import * as EN from './enemies.js';
import { W, buildViewModel } from './weapons.js';
import { LEVELS } from './levels.js';

const $ = (id) => document.getElementById(id);
const art = (n) => `assets/story/${n}.jpg`;
// Each shot: vo = voice clip (sfx/vo), len = its length in seconds (used when sound is off), text = caption.
// foes / guns: [id, the word in the caption that brings it on, a line for its card].
const SCENES = {
  mission0: [
    { art: art('intro1'), vo: 'in1', len: 6.2, text: 'Foundry Nine was built to run without people. Three days ago, it stopped letting them leave.' },
    { art: art('intro2'), vo: 'in2', len: 14.4, text: 'No demands. No survivors. Just furnaces burning day and night, and war machines rolling off the line. They take their orders from a signal above the clouds. From something we have started calling the Veil.' },
    { art: art('intro3'), vo: 'in3', len: 9.4, text: 'You are Ironveil. One operative, dropped where an army would be seen coming. Get inside. Get below. Find out who is giving the orders.' },
    { vo: 'in4', len: 17.7, text: 'Know what you are walking into. Sentinels hold the line and strafe. Blighters lob acid, so keep moving. Rippers hunt low and fast, and the ones that glow do not stop to bite: they detonate. When the floor shakes, that is a Juggernaut. Bring explosives.',
      foes: [['trooper', 'Know', 'Rifle drone. Strafes and fires in bursts.'], ['spitter', 'Blighters', 'Lobs acid that pools where it lands.'], ['ripper', 'Rippers', 'Fast and low. Pounces.'], ['volatile', 'glow', 'Runs at you and detonates. Shoot it near its friends.'], ['juggernaut', 'When', 'Armoured rocket platform. Shrugs off bullets.']] },
    { vo: 'in5', len: 10.5, text: 'You drop with a pistol and a submachine gun. The foundry guard left better. Take the Warden rifle, the Breacher shotgun, and the Mortar grenade launcher, wherever you find them.', guns: [['smg', 'You'], ['rifle', 'Take'], ['shotgun', 'Breacher'], ['launcher', 'Mortar']] },
    { goal: 0, vo: 'in6', len: 9.5, text: 'The freight lift is your only way down, and it has no power. Recover three power cells from the foundry floor. Then ride it down. Good hunting, Ironveil.' },
  ],
  mission1: [
    { art: art('veil1'), vo: 've1', len: 9.2, text: 'The lift dropped you onto Foundry Nine\'s cargo rail. The rail did the rest. Eleven kilometres of magnets, pointed at the sky.' },
    { art: 'assets/art/veil.jpg', vo: 've2', len: 9.5, text: 'This is the Veil. Older than our cities, and not empty. The machines were only its hands. Now you meet what was moving them.' },
    { vo: 've3', len: 12.1, text: 'Its crew are the Veilborn. Acolytes throw living acid. Stalkers close before you can aim. Drifters hang overhead, and a Brood Drifter keeps making more. Kill that one first.',
      foes: [['trooper', 'Its', 'Line infantry. Fires in bursts and flanks.'], ['spitter', 'Acolytes', 'Throws living acid. Keep moving.'], ['ripper', 'Stalkers', 'Closes the distance in seconds.'], ['wasp', 'Drifters', 'Floats overhead. Weak to shock.'], ['hive', 'Brood', 'Spawns drifters. Priority target.']] },
    { vo: 've4', len: 10.9, text: 'Three weapons are waiting on board. The Helix plasma rifle. The Longshot sniper, for the long halls. And the Frostbite. Freeze them, then shatter them.', guns: [['plasma', 'Three'], ['sniper', 'Longshot'], ['cryo', 'And']] },
    { goal: 1, vo: 've5', len: 8.5, text: 'Pull three nav shards from the star-chart chambers. Take the airlock sigil. Reach an escape pod. Those shards will tell us where this ship has been.' },
  ],
  mission2: [
    { art: art('ash1'), vo: 'as1', len: 12.2, text: 'The shards held one entry, repeated for thirty years. Kharon. Reactor Four. The meltdown was never an accident, and your pod is following the same path down.' },
    { art: 'assets/art/ashfall.jpg', vo: 'as2', len: 7.1, text: 'The Veil dropped a scout here, and left it transmitting. Everything that stayed behind grew up in its light.' },
    { vo: 'as3', len: 12.5, text: 'The ghouls were the night shift. They still walk it. Glowspitters carry the reactor in their throats. Rad hounds hunt in packs. Bloaters burst. And a Behemoth does not notice bullets.',
      foes: [['trooper', 'The', 'Reactor crew, still on shift. Still armed.'], ['spitter', 'Glowspitters', 'Lobs glowing bile that pools.'], ['ripper', 'Rad', 'Fast. Never alone.'], ['volatile', 'Bloaters', 'Bursts at close range. Pop it early.'], ['juggernaut', 'And', 'Huge and thick-skinned. Use fire or rockets.']] },
    { vo: 'as4', len: 8.8, text: 'So do not use bullets. Burn them with the Inferno. Chain them with the Arc Coil. And save the Hellfire rockets for the Behemoths.', guns: [['flame', 'So'], ['tesla', 'Chain'], ['rocket', 'And']] },
    { goal: 2, vo: 'as5', len: 9.3, text: 'Recover three isotope cells from the scout\'s wreckage. Find the reactor access card. Then get to the VTOL, before Kharon keeps you too.' },
  ],
  mission3: [
    { art: art('abyss1'), vo: 'ab1', len: 13.0, text: 'Every cell was tuned to one frequency, aimed straight down. The Hadal Trench. Ten thousand, nine hundred metres. The Veil was never the master. It was answering a call.' },
    { art: 'assets/art/abyss.jpg', vo: 'ab2', len: 10.1, text: 'Under the spire sleeps the Mother. The foundry, the Veil, Kharon. All of it, so that she could be found, and fed.' },
    { vo: 'ab3', len: 11.8, text: 'Her children come first. Deep Ones in the dark. Trench Stalkers behind you. Bloom Mines drifting where you want to run. And Hulks, wearing the pressure like armour.',
      foes: [['trooper', 'Her', 'Her soldiers. They hunt in the dark.'], ['ripper', 'Trench', 'Comes from behind. Listen for it.'], ['volatile', 'Bloom', 'Drifts at you, then bursts.'], ['juggernaut', 'And', 'Slow, armoured, relentless.']] },
    { vo: 'ab4', len: 14.3, text: 'Then her. When both her arms rise, jump. When her tentacles lift, spores will follow you, so shoot them down or run. When her eye burns, find cover. And never stand inside the reach of those scythes.',
      foes: [['colossus', 'Then', 'ARMS UP: jump · TENTACLES UP: shoot the spores · EYE BURNS: cover · SCYTHES: stay out of reach']],
      poses: [['idle', 'Then'], ['slamUp', 'When both'], ['slamDown', 'jump'], ['spores', 'When her tentacles'], ['spray', 'When her eye'], ['swipeUp0', 'And never'], ['swipe0', 'inside']] },
    { vo: 'ab5', len: 9.2, text: 'Two last weapons went down with the station. The Lancer, a railgun that goes through anything. And the Ravager, which does not need to.', guns: [['rail', 'Two'], ['minigun', 'And']] },
    { goal: 3, vo: 'ab6', len: 7.1, text: 'Plant charges on three resonance pylons and cut her signal. Then open her chamber. End this, Ironveil.' },
  ],
  ending: [
    { art: art('out1'), vo: 'ou1', len: 5.6, text: 'The Mother is dead. And without her voice, the spire has nothing left to hold it up.' },
    { art: art('out2'), vo: 'ou2', len: 7.2, text: 'In orbit, the Veil went dark for the first time in ten thousand years. It broke apart before sunrise.' },
    { art: art('intro1'), dim: true, vo: 'ou3', len: 6.8, text: 'At Foundry Nine, every machine stopped where it stood. One by one, the furnaces went out.' },
    { art: art('out3'), at: 'center 15%', vo: 'ou4', len: 13.2, text: 'They found you at dawn, floating above eleven kilometres of silence. No one will say your name on the news. But they will all see the sun come up. Rest now, Ironveil. You have earned it.' },
    { art: art('out3'), end: true, len: 12, text: '' },
  ],
};

// ---------------- the 3D stage ----------------
export const stage = { scene: null, camera: new THREE.PerspectiveCamera(32, 1, 0.05, 80), live: false };
let key, rim, fill, ring, bars, pieces = [], now = null;
function buildStage() {
  const s = stage.scene = new THREE.Scene(); s.background = new THREE.Color(0x05080c); s.fog = new THREE.Fog(0x05080c, 9, 24);
  s.add(new THREE.HemisphereLight(0xb8c8e0, 0x18140f, 0.9));
  key = new THREE.SpotLight(0xfff0dc, 260, 0, 0.6, 0.6, 2); key.position.set(-5, 8, 8); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0004; s.add(key, key.target);
  rim = new THREE.SpotLight(0xffffff, 340, 0, 0.8, 0.7, 2); rim.position.set(5, 6, -7); s.add(rim, rim.target);
  fill = new THREE.DirectionalLight(0xffffff, 0.8); fill.position.set(6, 2, 6); s.add(fill);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 48), new THREE.MeshStandardMaterial({ color: 0x0a0c10, roughness: 0.5, metalness: 0.4, envMapIntensity: 0.15 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; s.add(floor);
  ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 8, 96), new THREE.MeshBasicMaterial()); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; s.add(ring);
  bars = new THREE.Group(); const bm = new THREE.MeshBasicMaterial(); bars.userData.m = bm; // light strips on the back wall
  for (let i = -5; i <= 5; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.06, 7, 0.06), bm); b.position.set(i * 3.4 + (i % 2) * 0.5, 3.2, -11 - Math.abs(i % 3) * 1.5); bars.add(b); }
  s.add(bars);
}
function preparePieces(shots, accent) {
  const c = new THREE.Color(accent);
  ring.material.color.copy(c).multiplyScalar(2.2); bars.userData.m.color.copy(c).multiplyScalar(0.7); rim.color.copy(c).lerp(new THREE.Color(0xffffff), 0.8); // nearly white, so each creature keeps its own colours
  for (const sh of shots) {
    if (sh.foes) sh.items = sh.foes.map(([id, cue, desc]) => { const p = EN.showpiece(id); return { p, cue, name: p.name, sub: p.boss ? 'BOSS' : 'HOSTILE', desc: p.boss && !p.mother ? 'The voice behind all of it. Bring everything you have.' : desc, h: p.h, obj: p.group }; });
    if (sh.guns) sh.items = sh.guns.map(([id, cue]) => {
      const b = buildViewModel(id), g = new THREE.Group(), box = new THREE.Box3().setFromObject(b.g), c0 = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
      b.g.position.copy(c0).negate(); const k = 2.1 / Math.max(size.x, size.y, size.z); const inner = new THREE.Group(); inner.add(b.g); inner.scale.setScalar(k); g.add(inner);
      b.g.traverse((o) => { if (o.isMesh) { o.castShadow = true; if (o.material.envMapIntensity !== undefined) o.material.envMapIntensity = 0.9; } });
      return { gun: true, cue, name: W[id].name, sub: W[id].cls, desc: W[id].desc, h: 1.5, obj: g };
    });
    for (const it of sh.items || []) { it.obj.visible = false; stage.scene.add(it.obj); pieces.push(it); }
  }
}
function clearPieces() { for (const it of pieces) { stage.scene.remove(it.obj); if (it.p) it.p.dispose(); } pieces = []; now = null; }
function show(it) {
  if (now) now.obj.visible = false;
  now = it; it.obj.visible = true; it.t = 0;
  ring.scale.setScalar(it.gun ? 1.1 : Math.max(0.8, it.h * 0.5));
  key.target.position.set(0, it.h * 0.5, 0); rim.target.position.set(0, it.h * 0.5, 0);
  const k = Math.max(1, it.h / 2.4); key.position.set(-5 * k, 7 * k, 8 * k); rim.position.set(5 * k, 5 * k, -6 * k); key.intensity = (it.gun ? 230 : it.p && it.p.boss ? 150 : 210) * k * k; rim.intensity = (it.gun ? 260 : 90) * k * k; // same light on a 1 m hound and a 7 m boss
  const c = $('csCard'); c.classList.remove('on'); void c.offsetWidth;
  $('csSub').textContent = it.sub; $('csName').textContent = it.name; $('csDesc').textContent = it.desc; c.classList.add('on');
}
function updateStage(dt) {
  if (!now) return;
  const it = now, cam = stage.camera, w = innerWidth, h = innerHeight; it.t += dt;
  if (it.p) it.p.update(dt);
  cam.aspect = w / h;
  const wide = w > h * 1.1; // put the model on the right and the name card on the left (or stack them on a tall screen)
  cam.setViewOffset(w, h, wide ? -w * 0.17 : 0, wide ? h * 0.045 : h * 0.12, w, h); // the caption bar is taller than the top one
  stage.scene.fog.near = 9 + it.h * 2.4; stage.scene.fog.far = 24 + it.h * 4;
  const e = 1 - Math.exp(-it.t * 1.2), cy = it.gun ? 1.35 : it.h * 0.5;
  if (it.gun) { it.obj.position.y = 1.35 + Math.sin(G.time * 1.3) * 0.03; it.obj.rotation.set(0.08, 1.05 + it.t * 0.24, 0); }
  const need = (it.gun ? 1.5 : it.h * 1.85) / (2 * Math.tan(cam.fov * Math.PI / 360)); // fit the height...
  const d = Math.max(need, (it.gun ? 2.6 : it.h * 1.05) / (2 * Math.tan(cam.fov * Math.PI / 360) * cam.aspect * (wide ? 0.6 : 0.95))) * (1.22 - e * 0.12 - it.t * 0.006); // ...and the width, easing in
  const a = it.gun ? 0 : -0.55 + e * 0.2 + it.t * 0.035;
  cam.position.set(Math.sin(a) * d, cy + d * (it.gun ? 0.12 : 0.07), Math.cos(a) * d); cam.lookAt(0, cy, 0); cam.updateProjectionMatrix();
}

// ---------------- playback ----------------
let run = null;
export const playing = () => !!run;
const cueAt = (text, word) => Math.max(0, text.indexOf(word)) / Math.max(1, text.length);
// Captions go up a sentence or two at a time, in step with the voice.
function captions(text) {
  const parts = (text.match(/[^.?!]+[.?!]+\s*/g) || [text]).reduce((o, s) => { const l = o[o.length - 1]; if (l !== undefined && (l + s).length < 84) o[o.length - 1] = l + s; else o.push(s); return o; }, []);
  let n = 0; return parts.map((s) => { const at = n / text.length; n += s.length; return { at, s: s.trim() }; });
}
// Plays a scene. ready: promise for the mission's models (3D shots wait for it). Resolves when it ends or is skipped.
export function playScene(id, { env = () => null, ready = Promise.resolve(), accent = 0x30d8ff, compile = null } = {}) {
  if (run) run.finish();
  const shots = SCENES[id].map((s) => ({ ...s }));
  return new Promise((resolve) => {
    const R = run = { shots, i: -1, t: 0, len: 1, voice: null, ready: false, waiting: false, flip: 0, caps: [], cap: -1, item: -1, pose: -1 };
    A.preloadVoice(shots.map((s) => s.vo).filter(Boolean));
    for (const s of shots) if (s.art) new Image().src = s.art;
    ready.then(() => {
      if (run !== R) return;
      if (!stage.scene) buildStage(); stage.scene.environment = env();
      if (shots.some((s) => s.foes || s.guns)) { preparePieces(shots, accent); if (compile) { pieces.forEach((p) => p.obj.visible = true); stage.camera.position.set(0, 2, 8); try { compile(stage.scene, stage.camera); } catch (e) { } pieces.forEach((p) => p.obj.visible = false); } }
      R.ready = true; if (R.waiting) R.go(R.i + 1);
    });
    R.go = (i) => {
      const s = shots[i];
      if (!s) { R.finish(); return; }
      if ((s.foes || s.guns) && !R.ready) { R.waiting = true; $('csHint').textContent = 'LOADING…'; return; } // hold the painted shot until the models are in
      R.waiting = false; $('csHint').textContent = G.touch ? 'TAP TO CONTINUE' : 'CLICK OR SPACE TO CONTINUE';
      R.i = i; R.t = 0; R.cap = R.item = R.pose = -1; R.caps = captions(s.text); R.len = s.len;
      if (R.voice) R.voice.stop(); R.voice = s.vo ? A.playVoice(s.vo) : null;
      const a3d = !!s.items; stage.live = a3d;
      $('cutscene').classList.toggle('stage', a3d); $('csCard').classList.remove('on'); $('csGoal').hidden = s.goal === undefined; $('csEnd').hidden = !s.end; $('csCap').textContent = '';
      if (now && !a3d) { now.obj.visible = false; now = null; }
      if (!a3d) {
        const src = s.goal !== undefined ? LEVELS[s.goal].art : s.art, prev = $('csArt' + R.flip), img = $('csArt' + (R.flip ^= 1));
        img.style.backgroundImage = `url(${src})`; img.style.backgroundPosition = s.at || ''; img.className = 'csart on ' + ['kb1', 'kb2', 'kb3'][i % 3] + (s.dim ? ' dim' : '') + (s.goal !== undefined || s.end ? ' dark' : ''); img.style.animation = 'none'; void img.offsetWidth; img.style.animation = '';
        prev.classList.remove('on');
      }
      if (s.goal !== undefined) {
        const d = LEVELS[s.goal], o = d.objective;
        $('csNum').textContent = `MISSION ${s.goal + 1}`; $('csTitle').textContent = d.name; $('csPlace').textContent = d.place;
        $('csList').innerHTML = [`${o.verb} ${o.count} ${o.item.toLowerCase()}s`, o.key ? `Find the ${o.key.toLowerCase()}` : null, o.boss ? 'Kill the Mother' : null, o.exit].filter(Boolean).map((t) => `<li>${t}</li>`).join('');
      }
    };
    R.finish = () => {
      if (run !== R) return;
      run = null; stage.live = false; if (R.voice) R.voice.stop(); A.duckMusic(false); clearPieces();
      $('cutscene').hidden = true; for (const k of [0, 1]) { $('csArt' + k).className = 'csart'; $('csArt' + k).style.backgroundImage = ''; }
      resolve();
    };
    $('cutscene').hidden = false; A.duckMusic(true); R.go(0);
  });
}
export function updateScene(dt) {
  const R = run; if (!R || R.i < 0) return;
  const s = R.shots[R.i];
  if (R.voice && R.voice.pending) dt = Math.min(dt, R.t < 0.05 ? 0 : dt); // wait for the clip, so picture and voice start together
  R.t += dt;
  const k = clamp(R.t / R.len, 0, 1);
  for (let c = R.caps.length - 1; c >= 0; c--) if (k >= R.caps[c].at) { if (c !== R.cap) { R.cap = c; $('csCap').textContent = R.caps[c].s; } break; }
  if (s.items) {
    for (let c = s.items.length - 1; c >= 0; c--) if (k >= cueAt(s.text, s.items[c].cue)) { if (c !== R.item) { R.item = c; show(s.items[c]); } break; }
    if (s.poses && now && now.p && now.p.mother) for (let c = s.poses.length - 1; c >= 0; c--) if (k >= cueAt(s.text, s.poses[c][1])) { if (c !== R.pose) { R.pose = c; const n = s.poses[c][0]; now.p.mother.set(n, /Down|swipe\d/.test(n) ? 14 : 4); } break; }
    updateStage(dt);
  }
  if (R.t > R.len + (s.end ? 0 : 0.9) && !R.waiting) R.go(R.i + 1);
}
export const nextShot = () => { if (run && !run.waiting && run.t > 0.25) run.go(run.i + 1); };
export const skipScene = () => { if (run) run.finish(); };

$('csSkip').onclick = (e) => { e.stopPropagation(); A.sfxUI('select'); skipScene(); };
$('cutscene').addEventListener('click', nextShot);
addEventListener('keydown', (e) => {
  if (!run) return;
  if (e.code === 'Escape') skipScene(); else if (['Space', 'Enter', 'ArrowRight'].includes(e.code)) { if (!e.repeat) nextShot(); } else return;
  e.preventDefault(); e.stopImmediatePropagation();
}, true);
