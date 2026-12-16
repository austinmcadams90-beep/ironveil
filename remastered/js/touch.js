// Touch controls for phones and tablets: floating move stick (left thumb), drag-to-look (right thumb),
// on-screen action buttons, weapon swipe, haptics, and a landscape guard. Only active on touch-first devices.
import { G, clamp } from './core.js';

export const T = { active: false, mx: 0, my: 0, mag: 0, sprint: false };
const $ = (id) => document.getElementById(id);

export function isTouchDevice() {
  const coarse = matchMedia('(pointer: coarse)').matches, fine = matchMedia('(any-pointer: fine)').matches;
  return coarse && (!fine || navigator.maxTouchPoints > 0) && ('ontouchstart' in window || navigator.maxTouchPoints > 0);
}

let api, stick, knob, lookId = null, lookX = 0, lookY = 0, moveId = null, ox = 0, oy = 0, fireId = null, fireX = 0, fireY = 0;
const R = 58; // stick radius in px

export function initTouch(a) {
  api = a; T.active = true;
  document.body.classList.add('touch');
  $('touchUI').hidden = false;
  stick = $('stick'); knob = $('stickKnob');
  const left = $('tLeft'), right = $('tRight');

  // ---- move stick (floating: appears where the left thumb lands) ----
  left.addEventListener('pointerdown', (e) => {
    if (moveId !== null || G.state !== 'playing') return;
    moveId = e.pointerId; left.setPointerCapture(e.pointerId);
    ox = e.clientX; oy = e.clientY;
    stick.style.transform = `translate(${ox}px, ${oy}px)`; stick.classList.add('on');
    setKnob(0, 0); e.preventDefault();
  });
  left.addEventListener('pointermove', (e) => {
    if (e.pointerId !== moveId) return;
    let dx = e.clientX - ox, dy = e.clientY - oy;
    const d = Math.hypot(dx, dy);
    // drag past the rim and the stick follows your thumb
    if (d > R * 1.25) { const k = (d - R * 1.25) / d; ox += dx * k; oy += dy * k; stick.style.transform = `translate(${ox}px, ${oy}px)`; dx = e.clientX - ox; dy = e.clientY - oy; }
    const m = Math.min(1, Math.hypot(dx, dy) / R);
    const a = Math.atan2(dy, dx);
    T.mx = Math.cos(a) * m; T.my = Math.sin(a) * m; T.mag = m < 0.12 ? 0 : m;
    T.sprint = m > 0.96 && T.my < -0.6;
    stick.classList.toggle('sprint', T.sprint);
    setKnob(Math.cos(a) * m * R, Math.sin(a) * m * R);
  });
  const endMove = (e) => { if (e.pointerId !== moveId) return; moveId = null; T.mx = T.my = T.mag = 0; T.sprint = false; stick.classList.remove('on', 'sprint'); };
  left.addEventListener('pointerup', endMove); left.addEventListener('pointercancel', endMove);

  // ---- look (right half) ----
  right.addEventListener('pointerdown', (e) => {
    if (lookId !== null || G.state !== 'playing') return;
    lookId = e.pointerId; right.setPointerCapture(e.pointerId); lookX = e.clientX; lookY = e.clientY; e.preventDefault();
  });
  right.addEventListener('pointermove', (e) => { if (e.pointerId !== lookId) return; look(e.clientX - lookX, e.clientY - lookY); lookX = e.clientX; lookY = e.clientY; });
  const endLook = (e) => { if (e.pointerId === lookId) lookId = null; };
  right.addEventListener('pointerup', endLook); right.addEventListener('pointercancel', endLook);

  // ---- fire: hold to shoot, and drag while holding to aim ----
  const fire = $('tbFire');
  fire.addEventListener('pointerdown', (e) => { if (G.state !== 'playing') return; fireId = e.pointerId; fire.setPointerCapture(e.pointerId); fireX = e.clientX; fireY = e.clientY; api.fire(true); fire.classList.add('down'); e.preventDefault(); });
  fire.addEventListener('pointermove', (e) => { if (e.pointerId !== fireId) return; look(e.clientX - fireX, e.clientY - fireY); fireX = e.clientX; fireY = e.clientY; });
  const endFire = (e) => { if (e.pointerId !== fireId) return; fireId = null; api.fire(false); fire.classList.remove('down'); };
  fire.addEventListener('pointerup', endFire); fire.addEventListener('pointercancel', endFire);

  // ---- tap buttons ----
  const tap = (id, fn, hold) => {
    const b = $(id);
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (G.state !== 'playing' && id !== 'tbPause') return; b.classList.add('down'); fn(true); buzz(8); });
    const up = () => { b.classList.remove('down'); if (hold) fn(false); };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
  };
  tap('tbAds', () => { api.adsToggle(); $('tbAds').classList.toggle('lit', api.adsOn()); });
  tap('tbJump', () => api.jump());
  tap('tbReload', () => api.reload());
  tap('tbGren', () => api.grenade());
  tap('tbMelee', () => api.melee());
  tap('tbDash', () => api.dash());
  tap('tbCrouch', (on) => api.crouch(on), true);
  tap('tbPause', () => api.pause());

  // ---- weapon panel: tap = next, swipe = next / previous ----
  const wp = document.querySelector('#hud .weapon');
  let sx = null, sid = null;
  wp.addEventListener('pointerdown', (e) => { sx = e.clientX; sid = e.pointerId; e.stopPropagation(); });
  wp.addEventListener('pointerup', (e) => {
    if (e.pointerId !== sid || G.state !== 'playing') return;
    const dx = e.clientX - sx; api.cycle(dx < -25 ? -1 : 1); buzz(10); sid = null;
  });

  // ---- secret: tap the score five times to open the code terminal ----
  let taps = [];
  $('score').parentElement.addEventListener('pointerdown', (e) => {
    const now = performance.now(); taps = taps.filter(t => now - t < 3000); taps.push(now);
    if (taps.length >= 5 && G.state === 'playing') { taps = []; api.console(); }
  });

  // ---- landscape guard ----
  const orient = () => { const portrait = innerHeight > innerWidth * 1.3; /* near-square screens (foldables) are fine either way */ document.body.classList.toggle('portrait', portrait); if (portrait && G.state === 'playing') api.pause(); };
  addEventListener('resize', orient); addEventListener('orientationchange', orient); orient();

  // unlock audio on the very first touch (iOS needs a gesture)
  addEventListener('pointerdown', () => api.audio(), { once: true, capture: true });
}

function setKnob(x, y) { knob.style.transform = `translate(${x}px, ${y}px)`; }

// look sensitivity scales with the settings slider; aim assist slows the crosshair over a target
function look(dx, dy) {
  const P = G.player;
  const zoom = api.zoom();
  const friction = G.assistTarget ? 0.55 : 1;
  const s = 0.0052 * G.settings.sens * zoom * friction;
  P.yaw -= dx * s; P.pitch = clamp(P.pitch - dy * s * 0.85, -1.4, 1.4);
  api.mouse(dx, dy);
}

let lastBuzz = 0;
export function buzz(ms) {
  if (!T.active || !navigator.vibrate) return;
  const now = performance.now(); if (now - lastBuzz < 60) return; lastBuzz = now;
  try { navigator.vibrate(ms); } catch (e) { }
}

export function goFullscreen() {
  if (!T.active) return;
  const el = document.documentElement;
  try {
    const p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : el.webkitRequestFullscreen && el.webkitRequestFullscreen();
    if (p && p.then) p.then(() => { try { screen.orientation.lock('landscape').catch(() => { }); } catch (e) { } }).catch(() => { });
  } catch (e) { }
}
