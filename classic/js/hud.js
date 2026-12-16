// Heads-up display: vitals, ammo, weapon rack, radar, hit markers, damage direction, feed, banners, boss bar.
import { G, THREE, clamp } from './core.js';
import { WEAPONS, W, arsenal, stat, crosshairSpread } from './weapons.js';
import { list as enemies } from './enemies.js';
import { drawMap } from './map.js';

const $ = (id) => document.getElementById(id);
let el = {}, radarCtx, bossE = null, hmT = 0, warnT = 0, bannerT = 0;
const dirs = [];

export const hud = {
  init() {
    ['hud', 'hpFill', 'hpGhost', 'hpNum', 'arFill', 'arNum', 'ammoMag', 'ammoRes', 'wName', 'wClass', 'wLevel', 'rack', 'meter', 'meterFill', 'meterLbl',
     'gren', 'dashFill', 'missionName', 'objList', 'areaLine', 'score', 'combo', 'comboFill', 'xh', 'hm', 'feed', 'banner', 'bTitle', 'bSub', 'bossBar', 'bossName', 'bossFill', 'bossGhost',
     'scope', 'radar', 'threat', 'thrN', 'dirLayer', 'cheatTag', 'warn', 'reloadHint', 'perkRow', 'pickupMsg'].forEach(k => el[k] = $(k));
    radarCtx = el.radar.getContext('2d');
    el.rack.innerHTML = WEAPONS.map(w => `<div class="slot" id="slot_${w.id}"><b>${w.key}</b><span>${w.name.split(' ')[0]}</span></div>`).join('');
    for (let i = 0; i < 6; i++) { const d = document.createElement('div'); d.className = 'dmgdir'; el.dirLayer.appendChild(d); dirs.push({ d, t: 0, ang: 0, src: null }); }
  },
  weaponChanged() {
    const w = W[arsenal.current];
    el.wName.textContent = w.name; el.wClass.textContent = w.cls;
    el.wName.parentElement.classList.remove('swap'); void el.wName.offsetWidth; el.wName.parentElement.classList.add('swap');
  },
  hitmarker(head, kill, blocked, dot) {
    if (dot) { if (hmT < 0.04) { el.hm.className = 'hm dot'; hmT = 0.06; } return; }
    el.hm.className = 'hm ' + (kill ? 'kill' : head ? 'head' : blocked ? 'block' : '');
    hmT = kill ? 0.35 : 0.15;
    G.audioHit && G.audioHit(head, kill);
  },
  feed(text, kind = '') {
    const d = document.createElement('div'); d.className = 'fi ' + kind; d.textContent = text;
    el.feed.prepend(d);
    while (el.feed.children.length > 6) el.feed.lastChild.remove();
    setTimeout(() => d.classList.add('out'), 2600); setTimeout(() => d.remove(), 3200);
  },
  banner(title, sub = '', ms = 2200, kind = '') {
    el.bTitle.textContent = title; el.bSub.textContent = sub;
    el.banner.className = 'banner show ' + kind; bannerT = ms / 1000;
  },
  pickup(text, kind) {
    el.pickupMsg.textContent = text; el.pickupMsg.className = 'show ' + kind;
    clearTimeout(this._pt); this._pt = setTimeout(() => el.pickupMsg.className = '', 1400);
  },
  boss(e) { bossE = e; el.bossBar.classList.add('show'); el.bossName.textContent = e.name; },
  damageDir(from) {
    const P = G.player; if (!from) return;
    const d = dirs.find(x => x.t <= 0) || dirs[0];
    d.src = from.clone(); d.t = 1.2;
  },
  warn(k) { warnT = 0.15; el.warn.style.opacity = 0.4 + k * 0.6; },
  perks() {
    const p = G.perkList || [];
    el.perkRow.innerHTML = p.map(x => `<span title="${x.name}">${x.icon}</span>`).join('');
  },
  update(dt) {
    const P = G.player, w = W[arsenal.current], s = arsenal.state[w.id];
    // vitals
    const hpK = clamp(P.hp / P.maxHp, 0, 1);
    el.hpFill.style.width = (hpK * 100) + '%';
    const g = parseFloat(el.hpGhost.style.width || '100');
    el.hpGhost.style.width = Math.max(hpK * 100, g - dt * 40) + '%';
    el.hpNum.textContent = Math.ceil(Math.max(0, P.hp));
    el.hpFill.parentElement.classList.toggle('low', hpK < 0.3);
    el.hpFill.parentElement.classList.toggle('over', P.hp > P.maxHp);
    el.arFill.style.width = clamp(P.armor / P.maxArmor * 100, 0, 100) + '%'; el.arNum.textContent = Math.ceil(P.armor);
    // ammo
    el.ammoMag.textContent = G.cheats.ammo ? '∞' : s.mag;
    el.ammoRes.textContent = G.cheats.ammo || s.reserve === Infinity ? '∞' : s.reserve;
    el.ammoMag.classList.toggle('low', !G.cheats.ammo && s.mag <= Math.ceil(stat(w, 'mag') * 0.25));
    el.wLevel.textContent = '◆'.repeat(s.level) + '◇'.repeat(3 - s.level);
    el.reloadHint.style.display = (!G.cheats.ammo && s.mag === 0 && s.reserve > 0 && arsenal.reloading <= 0 && w.kind !== 'cone') ? 'block' : arsenal.reloading > 0 ? 'block' : 'none';
    el.reloadHint.textContent = arsenal.reloading > 0 ? 'RELOADING' : 'PRESS R TO RELOAD';
    if (!G.cheats.ammo && s.mag === 0 && s.reserve === 0) { el.reloadHint.style.display = 'block'; el.reloadHint.textContent = 'NO AMMO — SWITCH WEAPON'; }
    // special meter
    let m = null, lbl = '';
    if (w.id === 'plasma') { m = arsenal.heat; lbl = arsenal.overheated > 0 ? 'OVERHEAT' : 'HEAT'; }
    else if (w.id === 'rail') { m = arsenal.charge; lbl = arsenal.charge >= 1 ? 'FULL CHARGE' : 'CHARGE'; }
    else if (w.id === 'minigun') { m = arsenal.spin; lbl = 'SPIN'; }
    else if (arsenal.reloading > 0) { m = 1 - arsenal.reloading / arsenal.reloadTotal; lbl = 'RELOAD'; }
    el.meter.style.display = m === null ? 'none' : 'block';
    if (m !== null) { el.meterFill.style.width = (m * 100) + '%'; el.meterLbl.textContent = lbl; el.meter.classList.toggle('hot', (w.id === 'plasma' && (arsenal.overheated > 0 || m > 0.8)) || (w.id === 'rail' && m >= 1)); }
    el.gren.textContent = G.cheats.ammo ? '∞' : arsenal.grenades;
    el.dashFill.style.width = (100 - clamp(P.dashCd / P.dashMax, 0, 1) * 100) + '%';
    // rack
    for (const wp of WEAPONS) {
      const sl = $('slot_' + wp.id);
      sl.className = 'slot' + (arsenal.owned[wp.id] ? ' own' : '') + (wp.id === arsenal.current ? ' cur' : '');
    }
    // wave / score
    el.score.textContent = Math.floor(G.stats.score).toLocaleString();
    el.combo.textContent = 'x' + G.comboMult.toFixed(1);
    el.combo.parentElement.style.opacity = G.comboMult > 1 ? 1 : 0.35;
    el.comboFill.style.width = clamp(G.comboT / 3.5, 0, 1) * 100 + '%';
    if (G.mission) {
      const M = G.mission;
      el.missionName.textContent = M.title;
      const html = M.lines().map(l => `<div class="ob ${l.done ? 'done' : ''} ${l.dim ? 'dim' : ''}"><i>${l.done ? '✔' : '◇'}</i>${l.text}${l.count ? `<b>${l.count}</b>` : ''}</div>`).join('');
      if (html !== el.objList._h) { el.objList.innerHTML = html; el.objList._h = html; }
      el.areaLine.textContent = M.areaText || '';
      el.areaLine.className = M.areaHot ? 'hot' : '';
    }
    // crosshair
    const sp = crosshairSpread();
    const px = clamp(sp * innerHeight / (2 * Math.tan(G.camera.fov * Math.PI / 360)), 3, 80);
    el.xh.style.setProperty('--g', px + 'px');
    el.xh.style.opacity = (arsenal.ads > 0.6 && w.scope) || P.sprinting ? 0 : 1 - arsenal.ads * 0.6;
    el.xh.className = 'xh' + (w.kind === 'cone' ? ' circ' : w.pellets ? ' shot' : '') + (G.autoLock ? ' lock' : '');
    // hitmarker
    hmT -= dt; if (hmT <= 0) el.hm.className = 'hm off';
    // scope
    el.scope.classList.toggle('show', !!w.scope && arsenal.ads > 0.85);
    // banner
    if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) el.banner.classList.remove('show'); }
    // warn
    warnT -= dt; if (warnT <= 0) el.warn.style.opacity = 0;
    // boss
    if (bossE) {
      const k = clamp(bossE.hp / bossE.maxHp, 0, 1);
      el.bossFill.style.width = k * 100 + '%';
      const gg = parseFloat(el.bossGhost.style.width || '100'); el.bossGhost.style.width = Math.max(k * 100, gg - dt * 15) + '%';
      if (!bossE.alive || !enemies.includes(bossE)) { bossE = null; setTimeout(() => el.bossBar.classList.remove('show'), 800); }
    }
    // damage direction
    for (const d of dirs) {
      if (d.t <= 0) { d.d.style.opacity = 0; continue; }
      d.t -= dt;
      const ang = Math.atan2(d.src.x - P.pos.x, d.src.z - P.pos.z);
      const rel = -(ang - (P.yaw + Math.PI));
      d.d.style.transform = `translate(-50%,-50%) rotate(${rel}rad) translateY(-130px)`;
      d.d.style.opacity = Math.min(1, d.t * 1.5);
    }
    el.cheatTag.style.display = Object.values(G.cheats).some(Boolean) ? 'block' : 'none';
    el.cheatTag.textContent = 'CHEATS: ' + Object.entries(G.cheats).filter(([k, v]) => v).map(([k]) => k.toUpperCase()).join(' · ');
    drawMap(radarCtx, 200, 200, { cx: G.player.pos.x, cz: G.player.pos.z, scale: 2.4, rotate: true, round: true });
    const n = enemies.filter(e => e.alive).length;
    el.thrN.textContent = n; el.threat.classList.toggle('near', n > 0);
  },
};

