// Procedural Web Audio: weapon sounds, impacts, enemies, UI and an adaptive synth score.
import { G, clamp, rand } from './core.js';

let ctx = null, master, sfxBus, musicBus, comp, noiseBuf, reverb, reverbSend;
const loops = {};

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16; comp.knee.value = 8; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.2;
  master = ctx.createGain(); master.gain.value = G.settings.volume;
  sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9;
  musicBus = ctx.createGain(); musicBus.gain.value = G.settings.music * 0.55;
  sfxBus.connect(comp); musicBus.connect(comp); comp.connect(master); master.connect(ctx.destination);
  // noise buffer
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // cheap reverb (generated impulse)
  reverb = ctx.createConvolver();
  const len = ctx.sampleRate * 1.8, ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const ch = ir.getChannelData(c); for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
  reverb.buffer = ir;
  reverbSend = ctx.createGain(); reverbSend.gain.value = 0.22;
  reverbSend.connect(reverb); reverb.connect(comp);
  startMusic();
  loadSamples();
}

// ---------------- recorded samples (generated with ElevenLabs, shipped in sfx/) ----------------
const SAMPLE_NAMES = ['pistol', 'smg', 'rifle', 'shotgun', 'sniper', 'plasma', 'rocket', 'launcher', 'rail', 'tesla', 'minigun', 'flame_loop', 'cryo_loop', 'spin_loop',
  'reload', 'shell', 'pump', 'dry', 'switch', 'explosion', 'explosion_small', 'impact_metal', 'impact_robot', 'step', 'land', 'hurt', 'pickup_health', 'pickup_ammo',
  'pickup_weapon', 'pickup_objective', 'door_open', 'door_close', 'door_denied', 'enemy_shot', 'enemy_heavy', 'enemy_death', 'enemy_spawn', 'roar', 'melee', 'dash',
  'alarm', 'complete', 'amb_foundry', 'amb_lab', 'amb_cryo', 'amb_hive'];
const buf = {}, active = {};
function loadSamples() {
  for (const n of SAMPLE_NAMES) {
    fetch('sfx/' + n + '.mp3').then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status))
      .then(ab => ctx.decodeAudioData(ab)).then(b => { buf[n] = b; if (n === pendingAmb) playAmbience(n); }).catch(() => { });
  }
}
// play a sample; returns false if not loaded so callers can fall back to synthesis
function S(name, o = {}) {
  if (!ctx || !buf[name]) return false;
  if ((active[name] || 0) >= (o.voices || 6)) return true;
  const src = ctx.createBufferSource(); src.buffer = buf[name];
  src.playbackRate.value = (o.rate || 1) * (o.vary === 0 ? 1 : 1 + (Math.random() - 0.5) * (o.vary || 0.1));
  let gain = o.gain ?? 1, pan = o.pan || 0;
  if (o.pos) { const sp = spatial(o.pos); gain *= sp.gain; pan = sp.pan; }
  const g = out(pan, gain, o.wet !== false);
  src.connect(g); src.start(ctx.currentTime, o.offset || 0);
  active[name] = (active[name] || 0) + 1;
  src.onended = () => { active[name]--; };
  return true;
}
// ---------------- narration ----------------
const voice = {};
export function preloadVoice(names) {
  if (!ctx) return;
  for (const n of names) voice[n] ||= fetch('sfx/vo/' + n + '.mp3').then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(ab => ctx.decodeAudioData(ab)).catch(() => null);
}
// Starts a voice clip as soon as it has loaded. pending stays true until then (at most 3 s, then the scene carries on without it).
export function playVoice(name) {
  const h = { pending: true, src: null, dead: false, stop() { h.dead = true; h.pending = false; if (h.src) { try { h.src.stop(); } catch (e) { } h.src = null; } } };
  if (!ctx) { h.pending = false; return h; }
  preloadVoice([name]); setTimeout(() => { if (h.pending) h.stop(); }, 3000);
  voice[name].then(b => {
    if (h.dead) return; h.pending = false; if (!b) return;
    const g = ctx.createGain(); g.gain.value = 1.25; h.src = ctx.createBufferSource(); h.src.buffer = b; h.src.connect(g); g.connect(master); h.src.start();
  });
  return h;
}
export function duckMusic(on) { if (ctx) musicBus.gain.setTargetAtTime(G.settings.music * (on ? 0.22 : 0.55), ctx.currentTime, 0.4); }

let ambSrc = null, ambGain = null, pendingAmb = null;
export function playAmbience(name) {
  if (!ctx) return;
  pendingAmb = name;
  if (ambSrc) { try { ambGain.gain.setTargetAtTime(0, ctx.currentTime, 0.4); ambSrc.stop(ctx.currentTime + 2); } catch (e) { } ambSrc = null; }
  if (!name || !buf[name]) return;
  ambSrc = ctx.createBufferSource(); ambSrc.buffer = buf[name]; ambSrc.loop = true;
  ambGain = ctx.createGain(); ambGain.gain.value = 0; ambGain.gain.setTargetAtTime(0.32, ctx.currentTime, 1.5);
  ambSrc.connect(ambGain); ambGain.connect(sfxBus); ambSrc.start();
}
export function sfxDoor(pos, open) { S(open ? 'door_open' : 'door_close', { pos, gain: 0.7, voices: 3 }); }
export function sfxDenied() { if (!S('door_denied', { gain: 0.5, vary: 0 })) sfxUI('deny'); }
export function sfxAlarm() { S('alarm', { gain: 0.35, vary: 0, voices: 1 }); }
export function sfxComplete() { if (!S('complete', { gain: 0.8, vary: 0, wet: false })) sfxUI('level'); }
export function sfxObjective() { if (!S('pickup_objective', { gain: 0.8, vary: 0 })) sfxUI('level'); }

export function setVolumes() {
  if (!ctx) return;
  master.gain.value = G.settings.volume;
  musicBus.gain.value = G.settings.music * 0.55;
}

function out(pan = 0, gain = 1, wet = true) {
  const g = ctx.createGain(); g.gain.value = gain;
  if (ctx.createStereoPanner) {
    const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1);
    g.connect(p); p.connect(sfxBus); if (wet) p.connect(reverbSend);
  } else { g.connect(sfxBus); if (wet) g.connect(reverbSend); }
  return g;
}

function noise(dest, t, dur, type, freq, q, gain, attack = 0.001) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = rand(0.9, 1.1);
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(dest);
  s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  return f;
}
function tone(dest, t, dur, type, f0, f1, gain, attack = 0.002) {
  const o = ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
  return o;
}

// spatial helper: returns {pan, gain} from world position relative to listener
let listener = { x: 0, z: 0, yaw: 0 };
export function setListener(x, z, yaw) { listener.x = x; listener.z = z; listener.yaw = yaw; }
function spatial(pos) {
  if (!pos) return { pan: 0, gain: 1 };
  const dx = pos.x - listener.x, dz = pos.z - listener.z;
  const dist = Math.hypot(dx, dz);
  const ang = Math.atan2(dx, -dz) + listener.yaw; // relative angle
  return { pan: Math.sin(ang) * 0.85, gain: clamp(1 / (1 + dist * 0.07), 0.05, 1) };
}

// ---------------- weapons ----------------
const WS = {
  pistol:   (o, t) => { noise(o, t, 0.16, 'bandpass', 2400, 0.8, 0.9); tone(o, t, 0.12, 'square', 220, 60, 0.35); noise(o, t, 0.35, 'lowpass', 900, 0.5, 0.25); },
  smg:      (o, t) => { noise(o, t, 0.09, 'bandpass', 3000, 0.9, 0.7); tone(o, t, 0.07, 'square', 180, 70, 0.25); },
  rifle:    (o, t) => { noise(o, t, 0.18, 'bandpass', 1700, 0.7, 1.0); tone(o, t, 0.14, 'sawtooth', 140, 40, 0.45); noise(o, t, 0.5, 'lowpass', 700, 0.4, 0.3); },
  shotgun:  (o, t) => { noise(o, t, 0.4, 'lowpass', 2600, 0.5, 1.3); tone(o, t, 0.25, 'sine', 110, 30, 0.9); noise(o, t + 0.02, 0.8, 'lowpass', 500, 0.4, 0.45); },
  sniper:   (o, t) => { noise(o, t, 0.3, 'bandpass', 1300, 0.6, 1.3); tone(o, t, 0.35, 'sawtooth', 120, 25, 0.8); noise(o, t + 0.03, 1.4, 'lowpass', 600, 0.3, 0.5); },
  plasma:   (o, t) => { tone(o, t, 0.18, 'sawtooth', 1400, 180, 0.35); tone(o, t, 0.22, 'sine', 700, 90, 0.4); noise(o, t, 0.08, 'highpass', 4000, 0.6, 0.2); },
  rocket:   (o, t) => { noise(o, t, 0.6, 'bandpass', 800, 0.6, 1.0, 0.02); tone(o, t, 0.5, 'sawtooth', 90, 40, 0.4); },
  rail:     (o, t) => { tone(o, t, 0.6, 'sawtooth', 3200, 60, 0.6); tone(o, t, 0.45, 'sine', 200, 30, 1.0); noise(o, t, 0.9, 'highpass', 2500, 0.5, 0.5); },
  tesla:    (o, t) => { for (let i = 0; i < 4; i++) tone(o, t + i * 0.025, 0.06, 'sawtooth', rand(300, 2400), rand(80, 600), 0.22); noise(o, t, 0.15, 'highpass', 5000, 0.5, 0.35); },
  minigun:  (o, t) => { noise(o, t, 0.06, 'bandpass', 2000, 1.0, 0.7); tone(o, t, 0.05, 'square', 160, 80, 0.25); },
  cryo:     (o, t) => { noise(o, t, 0.12, 'highpass', 6000, 0.5, 0.22); tone(o, t, 0.1, 'sine', 2600, 1800, 0.08); },
  launcher: (o, t) => { tone(o, t, 0.12, 'sine', 180, 60, 0.9); noise(o, t, 0.15, 'lowpass', 1200, 0.5, 0.6); },
};
let mgN = 0;
const SHOT_GAIN = { pistol: 0.75, smg: 0.55, rifle: 0.7, shotgun: 0.9, sniper: 0.95, plasma: 0.6, rocket: 0.8, launcher: 0.7, rail: 0.85, tesla: 0.6, minigun: 0.55 };
export function sfxShot(kind) {
  if (!ctx) return;
  if (kind === 'minigun' && (mgN++ % 4)) return;
  if (SHOT_GAIN[kind] && S(kind, { gain: SHOT_GAIN[kind], vary: 0.08, voices: kind === 'smg' ? 8 : kind === 'minigun' ? 4 : 5 })) return;
  const t = ctx.currentTime, o = out(rand(-0.05, 0.05), 0.55);
  (WS[kind] || WS.pistol)(o, t);
}
export function sfxDry() { if (!ctx || S('dry', { gain: 0.5, voices: 2 })) return; const t = ctx.currentTime; noise(out(0, 0.4, false), t, 0.04, 'highpass', 5000, 1, 0.5); }
export function sfxReload(step, shell) {
  if (!ctx) return;
  if (shell ? (step === 1 && S('shell', { gain: 0.6 })) || (step === 0 && buf.shell) : (step === 0 && S('reload', { gain: 0.6, vary: 0.04 })) || (step === 1 && buf.reload)) return; const t = ctx.currentTime, o = out(0.2, 0.4, false);
  if (step === 0) { noise(o, t, 0.05, 'bandpass', 3500, 3, 0.6); noise(o, t + 0.06, 0.05, 'bandpass', 2000, 3, 0.4); }
  else { noise(o, t, 0.07, 'bandpass', 1800, 2, 0.7); tone(o, t, 0.05, 'square', 900, 400, 0.08); }
}
export function sfxSwitch() { if (!ctx || S('switch', { gain: 0.5, voices: 2 })) return; const t = ctx.currentTime, o = out(0, 0.35, false); noise(o, t, 0.06, 'bandpass', 2600, 2, 0.5); noise(o, t + 0.08, 0.05, 'bandpass', 1500, 2, 0.4); }
export function sfxPump() { if (!ctx || S('pump', { gain: 0.6, voices: 2 })) return; const t = ctx.currentTime, o = out(0.1, 0.45, false); noise(o, t, 0.06, 'bandpass', 1400, 2, 0.8); noise(o, t + 0.12, 0.06, 'bandpass', 2200, 2, 0.8); }
export function sfxCharge(p) { if (!ctx) return; const t = ctx.currentTime; tone(out(0, 0.12, false), t, 0.08, 'sine', 300 + p * 2400, 320 + p * 2500, 0.3); }
export function sfxOverheat() { if (!ctx) return; const t = ctx.currentTime; noise(out(0, 0.5), t, 0.9, 'highpass', 3000, 0.4, 0.6, 0.02); tone(out(0, 0.3), t, 0.4, 'square', 1000, 200, 0.2); }

// continuous loops (flamethrower, minigun spin)
export function loopSet(name, on, param = 1) {
  if (!ctx) return;
  if (name === 'flame' && !on) loopSet('cryo', false);
  const sampleName = { flame: 'flame_loop', cryo: 'cryo_loop', spin: 'spin_loop' }[name];
  let L = loops[name];
  if (on && !L && buf[sampleName]) {
    const g = ctx.createGain(); g.gain.value = 0; g.connect(sfxBus);
    const src = ctx.createBufferSource(); src.buffer = buf[sampleName]; src.loop = true; src.loopStart = 0.15; src.loopEnd = buf[sampleName].duration - 0.15;
    src.connect(g); src.start(); L = loops[name] = { g, src, sample: true };
  }
  if (L && L.sample) {
    const t = ctx.currentTime;
    if (name === 'spin') { L.g.gain.setTargetAtTime(on ? 0.45 * param : 0, t, 0.06); L.src.playbackRate.setTargetAtTime(0.6 + param * 0.5, t, 0.06); }
    else L.g.gain.setTargetAtTime(on ? 0.65 : 0, t, 0.06);
    return;
  }
  if (name === 'cryo') return;
  if (on && !L) {
    const g = ctx.createGain(); g.gain.value = 0; g.connect(sfxBus); g.connect(reverbSend);
    let src, f;
    if (name === 'flame') {
      src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
      f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; f.Q.value = 0.7;
      src.connect(f); f.connect(g);
    } else {
      src = ctx.createOscillator(); src.type = 'sawtooth'; src.frequency.value = 40;
      f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 400; f.Q.value = 2;
      src.connect(f); f.connect(g);
    }
    src.start();
    L = loops[name] = { g, src, f };
  }
  if (!L) return;
  const t = ctx.currentTime;
  if (name === 'flame') { L.g.gain.setTargetAtTime(on ? 0.5 : 0, t, 0.05); L.f.frequency.setTargetAtTime(700 + Math.random() * 500, t, 0.05); }
  else { L.g.gain.setTargetAtTime(on ? 0.12 * param : 0, t, 0.05); L.src.frequency.setTargetAtTime(30 + param * 90, t, 0.05); L.f.frequency.setTargetAtTime(200 + param * 900, t, 0.05); }
}

// ---------------- impacts & world ----------------
export function sfxExplosion(pos, big = 1) {
  if (!ctx) return;
  if (S(big >= 1 ? 'explosion' : 'explosion_small', { pos, gain: Math.min(1.3, 1.1 * big + 0.2), vary: 0.12, voices: 4 })) return; const t = ctx.currentTime, s = spatial(pos), o = out(s.pan, Math.min(1.2, s.gain * 1.1 * big));
  noise(o, t, 1.4 * big, 'lowpass', 1400, 0.5, 1.4, 0.005);
  tone(o, t, 0.9, 'sine', 120, 25, 1.2);
  noise(o, t + 0.05, 2.0 * big, 'lowpass', 300, 0.4, 0.8, 0.05);
}
let impT = 0;
export function sfxImpact(pos, kind = 'metal') {
  if (!ctx) return;
  if (kind !== 'shield') { const now = ctx.currentTime; if (now - impT < 0.035) return; impT = now; if (S(kind === 'flesh' ? 'impact_robot' : 'impact_metal', { pos, gain: 0.45, vary: 0.25, voices: 4 })) return; } const t = ctx.currentTime, s = spatial(pos), o = out(s.pan, s.gain * 0.35, false);
  if (kind === 'flesh') noise(o, t, 0.08, 'lowpass', 900, 1, 0.8);
  else if (kind === 'shield') { tone(o, t, 0.15, 'sine', 1800, 1200, 0.3); noise(o, t, 0.06, 'highpass', 4000, 1, 0.4); }
  else noise(o, t, 0.06, 'bandpass', rand(2500, 5000), 4, 0.8);
}
export function sfxHit(head, kill) {
  if (!ctx) return; const t = ctx.currentTime, o = out(0, 0.3, false);
  if (kill) { tone(o, t, 0.12, 'square', 1200, 1100, 0.18); tone(o, t + 0.05, 0.18, 'square', 1800, 1700, 0.15); }
  else if (head) tone(o, t, 0.12, 'triangle', 2400, 2300, 0.4);
  else tone(o, t, 0.05, 'square', 1500, 1400, 0.12);
}
export function sfxHurt() { if (!ctx || S('hurt', { gain: 0.7, vary: 0.12, voices: 1, wet: false })) return; const t = ctx.currentTime, o = out(0, 0.6, false); noise(o, t, 0.25, 'lowpass', 600, 1, 1); tone(o, t, 0.2, 'sine', 90, 50, 0.6); }
export function sfxPickup(kind) {
  if (!ctx) return;
  const sn = { health: 'pickup_health', armor: 'pickup_health', ammo: 'pickup_ammo', grenade: 'pickup_ammo', weapon: 'pickup_weapon', objective: 'pickup_objective', key: 'pickup_objective' }[kind];
  if (sn && S(sn, { gain: 0.7, vary: 0.04, voices: 2 })) return; const t = ctx.currentTime, o = out(0, 0.35, false);
  const base = kind === 'health' ? 520 : kind === 'armor' ? 380 : kind === 'weapon' ? 300 : 700;
  [0, 0.06, 0.12].forEach((d, i) => tone(o, t + d, 0.15, 'triangle', base * (1 + i * 0.5), base * (1 + i * 0.5), 0.4));
}
export function sfxJump() { if (!ctx) return; const t = ctx.currentTime; noise(out(0, 0.2, false), t, 0.1, 'lowpass', 500, 1, 0.5); }
export function sfxLand(h) { if (!ctx || S('land', { gain: clamp(h * 0.05, 0.2, 0.7), voices: 1, wet: false })) return; const t = ctx.currentTime; noise(out(0, clamp(h * 0.1, 0.1, 0.6), false), t, 0.15, 'lowpass', 300, 1, 1); }
export function sfxStep() { if (!ctx || S('step', { gain: 0.3, vary: 0.25, voices: 2, wet: false })) return; const t = ctx.currentTime; noise(out(rand(-0.2, 0.2), 0.08, false), t, 0.07, 'lowpass', rand(250, 450), 1, 1); }
export function sfxDash() { if (!ctx || S('dash', { gain: 0.55, voices: 1 })) return; const t = ctx.currentTime, o = out(0, 0.45); noise(o, t, 0.35, 'bandpass', 1200, 0.7, 0.9, 0.03); tone(o, t, 0.3, 'sine', 300, 900, 0.2); }
export function sfxJumpPad() { if (!ctx) return; const t = ctx.currentTime, o = out(0, 0.5); tone(o, t, 0.5, 'sine', 120, 900, 0.7); noise(o, t, 0.4, 'highpass', 2000, 0.5, 0.4); }
export function sfxMelee(hit) { if (!ctx || S('melee', { gain: hit ? 0.8 : 0.35, rate: hit ? 1 : 1.4, voices: 2 })) return; const t = ctx.currentTime, o = out(0, 0.5, false); noise(o, t, 0.12, 'bandpass', 900, 1, 0.8, 0.01); if (hit) tone(o, t, 0.15, 'sine', 120, 40, 1); }
export function sfxGrenadeBounce(pos) { if (!ctx) return; const t = ctx.currentTime, s = spatial(pos); noise(out(s.pan, s.gain * 0.3, false), t, 0.05, 'bandpass', 2500, 3, 0.8); }

// ---------------- enemies ----------------
export function sfxEnemyShot(pos, kind = 'zap') {
  if (!ctx) return;
  const sn = { zap: 'enemy_shot', heavy: 'enemy_heavy', snipe: 'enemy_heavy', rocket: 'rocket' }[kind];
  if (sn && S(sn, { pos, gain: kind === 'snipe' ? 1 : 0.6, rate: kind === 'snipe' ? 0.8 : 1, vary: 0.15, voices: 5 })) return; const t = ctx.currentTime, s = spatial(pos), o = out(s.pan, s.gain * 0.45);
  if (kind === 'zap') { tone(o, t, 0.15, 'sawtooth', 900, 200, 0.4); }
  else if (kind === 'heavy') { tone(o, t, 0.3, 'square', 300, 50, 0.6); noise(o, t, 0.3, 'lowpass', 900, 0.5, 0.7); }
  else if (kind === 'snipe') { tone(o, t, 0.4, 'sawtooth', 2000, 100, 0.7); noise(o, t, 0.6, 'bandpass', 1200, 0.6, 0.9); }
  else if (kind === 'spit') { noise(o, t, 0.3, 'bandpass', 600, 1.5, 0.9, 0.03); tone(o, t, 0.25, 'sine', 300, 120, 0.4); }
  else if (kind === 'rocket') { noise(o, t, 0.5, 'bandpass', 700, 0.6, 0.9, 0.02); }
}
export function sfxEnemyDeath(pos, big) {
  if (!ctx) return;
  if (S('enemy_death', { pos, gain: big ? 1.1 : 0.75, rate: big ? 0.75 : 1, vary: 0.2, voices: 4 })) return; const t = ctx.currentTime, s = spatial(pos), o = out(s.pan, s.gain * (big ? 0.9 : 0.5));
  noise(o, t, big ? 1.2 : 0.5, 'lowpass', 1600, 0.6, 1); tone(o, t, 0.4, 'sawtooth', 400, 40, 0.4);
  for (let i = 0; i < 3; i++) noise(o, t + 0.05 + i * 0.06, 0.05, 'bandpass', rand(2000, 5000), 3, 0.5);
}
export function sfxTelegraph(pos, pitch = 1) { if (!ctx) return; const t = ctx.currentTime, s = spatial(pos); tone(out(s.pan, s.gain * 0.4, false), t, 0.09, 'square', 1500 * pitch, 1500 * pitch, 0.25); }
export function sfxRoar(pos, deep = 1) {
  if (!ctx) return;
  if (S('roar', { pos, gain: Math.min(1, 0.4 + deep * 0.3), rate: 1.3 / deep, vary: 0.05, voices: 2 })) return; const t = ctx.currentTime, s = spatial(pos), o = out(s.pan, Math.max(0.3, s.gain));
  tone(o, t, 1.2, 'sawtooth', 160 / deep, 40 / deep, 0.6, 0.1); noise(o, t, 1.2, 'bandpass', 500 / deep, 1, 0.6, 0.1);
}
export function sfxTeleport(pos) { if (!ctx) return; const t = ctx.currentTime, s = spatial(pos); tone(out(s.pan, s.gain * 0.5), t, 0.35, 'sine', 2000, 200, 0.4); }
export function sfxSpawn(pos) { if (!ctx || S('enemy_spawn', { pos, gain: 0.5, vary: 0.2, voices: 3 })) return; const t = ctx.currentTime, s = spatial(pos); tone(out(s.pan, s.gain * 0.35), t, 0.6, 'sine', 80, 600, 0.4, 0.2); }

// ---------------- UI ----------------
export function sfxUI(kind = 'hover') {
  if (!ctx) return; const t = ctx.currentTime, o = out(0, 0.25, false);
  if (kind === 'hover') tone(o, t, 0.05, 'sine', 1800, 1800, 0.15);
  else if (kind === 'select') { tone(o, t, 0.08, 'square', 600, 600, 0.12); tone(o, t + 0.07, 0.12, 'square', 900, 900, 0.12); }
  else if (kind === 'wave') { [0, 0.15, 0.3].forEach((d, i) => tone(o, t + d, 0.5, 'sawtooth', 110 * (i + 1), 110 * (i + 1), 0.3)); }
  else if (kind === 'cheat') { [0, 0.07, 0.14, 0.21].forEach((d, i) => tone(o, t + d, 0.12, 'square', 440 * Math.pow(1.26, i), 440 * Math.pow(1.26, i), 0.18)); }
  else if (kind === 'deny') tone(o, t, 0.25, 'square', 160, 120, 0.2);
  else if (kind === 'level') { [0, 0.1, 0.2, 0.3].forEach((d, i) => tone(o, t + d, 0.3, 'triangle', 523 * Math.pow(1.19, i), 523 * Math.pow(1.19, i), 0.3)); }
}

// ---------------- music ----------------
let musicIntensity = 0, nextBeat = 0, step = 0, musicTimer = null;
export function setMusicIntensity(v) { musicIntensity = v; }
const bassLine = [0, 0, 12, 0, 3, 0, 10, 0, 0, 0, 12, 0, 7, 5, 3, 2];
const roots = [41.2, 41.2, 36.7, 38.9]; // E1, E1, D1, Eb1-ish progression
function startMusic() {
  // pad
  const pad = ctx.createGain(); pad.gain.value = 0.08; pad.connect(musicBus); pad.connect(reverbSend);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600; lp.Q.value = 2; lp.connect(pad);
  [82.4, 123.5, 164.8, 196].forEach((f, i) => {
    for (let k = -1; k <= 1; k += 2) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = k * 9 + i;
      o.connect(lp); o.start();
    }
  });
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07; const lg = ctx.createGain(); lg.gain.value = 350;
  lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
  nextBeat = ctx.currentTime + 0.1;
  musicTimer = setInterval(schedule, 50);
}
function schedule() {
  if (!ctx) return;
  const spb = 60 / 128 / 4; // 16ths at 128 bpm
  while (nextBeat < ctx.currentTime + 0.15) {
    const t = nextBeat, s = step % 16, bar = Math.floor(step / 16) % 4;
    const I = (G.state === 'playing' || G.state === 'upgrade') ? musicIntensity : 0.15;
    if (I > 0.05 && (s % 2 === 0 || I > 0.6)) {
      const f = roots[bar] * Math.pow(2, bassLine[s] / 12) * 2;
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
      const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = 6;
      fl.frequency.setValueAtTime(200 + I * 1600, t); fl.frequency.exponentialRampToValueAtTime(120, t + 0.14);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.14 * Math.min(1, I + 0.3), t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      o.connect(fl); fl.connect(g); g.connect(musicBus); o.start(t); o.stop(t + 0.2);
    }
    if (I > 0.3 && s % 4 === 0) { // kick
      const o = ctx.createOscillator(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      o.connect(g); g.connect(musicBus); o.start(t); o.stop(t + 0.3);
    }
    if (I > 0.5 && s % 2 === 1) noise(musicBus, t, 0.04, 'highpass', 8000, 1, 0.12 * I);
    if (I > 0.5 && (s === 4 || s === 12)) noise(musicBus, t, 0.18, 'bandpass', 1800, 0.8, 0.3 * I);
    nextBeat += spb; step++;
  }
}
