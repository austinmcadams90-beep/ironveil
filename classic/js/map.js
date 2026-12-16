// Tactical map drawing shared by the HUD minimap (heading-up, local) and the pause-screen mission map (north-up, whole level).
import { G } from './core.js';
import { CELL } from './levels.js';
import { list as enemies } from './enemies.js';

const ITEM_COL = { health: '#4dff8a', armor: '#4aa8ff', ammo: '#ffb02e', grenade: '#ff8a40', weapon: '#ffd060', objective: '#ffe14d', key: '#ffe14d' };

export function drawMap(c, W, H, o) {
  const L = G.level, P = G.player; if (!L) return;
  const s = o.scale;                       // pixels per metre
  c.save();
  c.clearRect(0, 0, W, H);
  if (o.round) { c.beginPath(); c.arc(W / 2, H / 2, W / 2 - 2, 0, Math.PI * 2); c.clip(); }
  c.fillStyle = 'rgba(4,9,14,0.82)'; c.fillRect(0, 0, W, H);
  c.translate(W / 2, H / 2);
  if (o.rotate) c.rotate(P.yaw);
  c.translate(-o.cx * s, -o.cz * s);
  const cur = L.zoneAt(P.pos.x, P.pos.z);
  const cs = CELL * s;
  // floors
  for (const z of L.zones) {
    if (!z.revealed) continue;
    const active = z.state === 'active';
    c.fillStyle = z === cur ? 'rgba(80,210,255,0.42)' : active ? 'rgba(255,90,60,0.32)' : z.visited ? 'rgba(80,190,230,0.22)' : 'rgba(120,140,160,0.12)';
    for (const [x, y] of z.cells) c.fillRect(x * cs, y * cs, cs + 0.5, cs + 0.5);
  }
  // outlines of revealed areas (edges against non-floor)
  c.strokeStyle = 'rgba(140,220,255,0.55)'; c.lineWidth = Math.max(1, s * 0.5);
  c.beginPath();
  for (const z of L.zones) {
    if (!z.revealed) continue;
    for (const [x, y] of z.cells) {
      const t = (dx, dy) => L.grid[(y + dy) * L.W + x + dx] === 0;
      if (t(0, -1)) { c.moveTo(x * cs, y * cs); c.lineTo((x + 1) * cs, y * cs); }
      if (t(0, 1)) { c.moveTo(x * cs, (y + 1) * cs); c.lineTo((x + 1) * cs, (y + 1) * cs); }
      if (t(-1, 0)) { c.moveTo(x * cs, y * cs); c.lineTo(x * cs, (y + 1) * cs); }
      if (t(1, 0)) { c.moveTo((x + 1) * cs, y * cs); c.lineTo((x + 1) * cs, (y + 1) * cs); }
    }
  }
  c.stroke();
  // doors
  for (const d of L.doors) {
    if (!d.zones.some(zi => L.zones[zi].revealed)) continue;
    c.fillStyle = d.lock ? '#ff3b3b' : d.sealed ? '#ff9a20' : d.open > 0.5 ? '#40ff9a' : '#2fbf80';
    const p = 0.28 * cs; c.fillRect(d.x * cs + p, d.y * cs + p, cs - 2 * p, cs - 2 * p);
  }
  // exit
  if (L.exit && L.zones[L.zoneAt(L.exit.pos.x, L.exit.pos.z).id].revealed) {
    c.strokeStyle = L.exit.active ? '#40ff90' : '#ff4040'; c.lineWidth = 2;
    c.beginPath(); c.arc(L.exit.pos.x * s, L.exit.pos.z * s, Math.max(5, 2.4 * s), 0, Math.PI * 2); c.stroke();
    if (o.labels) { c.fillStyle = c.strokeStyle; c.font = '600 11px "Chakra Petch", sans-serif'; c.textAlign = 'center'; c.fillText('EXTRACTION', L.exit.pos.x * s, L.exit.pos.z * s + Math.max(5, 2.4 * s) + 13); }
  }
  // pickups
  const pulse = 0.6 + 0.4 * Math.sin(G.time * 6);
  for (const p of (G.pickups || [])) {
    const z = L.zoneAt(p.pos.x, p.pos.z); if (!z || !z.revealed) continue;
    const big = p.kind === 'objective' || p.kind === 'key' || p.kind === 'weapon';
    c.fillStyle = ITEM_COL[p.kind] || '#fff';
    c.save(); c.translate(p.pos.x * s, p.pos.z * s); if (o.rotate) c.rotate(-P.yaw);
    if (big) { c.globalAlpha = p.kind === 'weapon' ? 1 : pulse; c.rotate(Math.PI / 4); const r = p.kind === 'weapon' ? 3.5 : 5; c.fillRect(-r, -r, r * 2, r * 2); }
    else { c.beginPath(); c.arc(0, 0, 2.6, 0, Math.PI * 2); c.fill(); }
    c.restore();
  }
  // enemies
  for (const e of enemies) {
    if (!e.alive) continue;
    const r = e.T.boss ? 7 : e.elite ? 4 : 3;
    c.fillStyle = e.T.boss ? '#ff2020' : e.elite ? '#' + e.elite.color.toString(16).padStart(6, '0') : '#ff4a5a';
    c.beginPath(); c.arc(e.pos.x * s, e.pos.z * s, r, 0, Math.PI * 2); c.fill();
  }
  // room labels
  if (o.labels) {
    c.textAlign = 'center'; c.font = '600 11px "Chakra Petch", sans-serif';
    for (const z of L.zones) if (z.revealed && z.room >= 0) { c.fillStyle = z.visited ? 'rgba(220,240,255,0.85)' : 'rgba(160,180,200,0.6)'; c.fillText(z.visited ? z.name : 'UNEXPLORED', z.center.x * s, (z.box[1] * CELL + 6) * s + 10); }
  }
  // player
  c.save(); c.translate(P.pos.x * s, P.pos.z * s); c.rotate(-P.yaw);
  c.fillStyle = '#ffffff'; c.shadowColor = '#29e6ff'; c.shadowBlur = 8;
  const a = o.labels ? 9 : 7;
  c.beginPath(); c.moveTo(0, -a); c.lineTo(a * 0.7, a * 0.7); c.lineTo(0, a * 0.3); c.lineTo(-a * 0.7, a * 0.7); c.fill();
  c.restore();
  c.restore();
  if (o.round) { c.strokeStyle = 'rgba(80,220,255,0.6)'; c.lineWidth = 2; c.beginPath(); c.arc(W / 2, H / 2, W / 2 - 2, 0, Math.PI * 2); c.stroke(); c.fillStyle = 'rgba(143,166,184,0.9)'; c.font = '600 10px "Share Tech Mono", monospace'; c.textAlign = 'center'; c.fillText('N', W / 2 + Math.sin(-P.yaw) * (W / 2 - 12), H / 2 - Math.cos(-P.yaw) * (W / 2 - 12) + 4); }
}

export function drawFullMap(canvas) {
  const L = G.level; if (!L) return;
  const c = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const xs = [], ys = [];
  for (const z of L.zones) if (z.revealed) { xs.push(z.box[0], z.box[2] + 1); ys.push(z.box[1], z.box[3] + 1); }
  const minX = Math.min(...xs) * CELL - 6, maxX = Math.max(...xs) * CELL + 6, minZ = Math.min(...ys) * CELL - 6, maxZ = Math.max(...ys) * CELL + 6;
  const scale = Math.min(W / (maxX - minX), H / (maxZ - minZ), 6);
  drawMap(c, W, H, { cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2, scale, rotate: false, labels: true });
}
