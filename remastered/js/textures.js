// Procedural PBR-ish textures drawn on canvas: albedo, roughness and derived normal maps.
import { THREE, hash2 } from './core.js';

function canvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

function valueNoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, oct = 5) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < oct; i++) { s += a * valueNoise(x * f, y * f); f *= 2; a *= 0.5; } return s; }

// Height canvas -> normal map texture
function normalFromHeight(hc, strength = 2) {
  const w = hc.width, h = hc.height;
  const src = hc.getContext('2d').getImageData(0, 0, w, h).data;
  const nc = canvas(w, h), ctx = nc.getContext('2d'), out = ctx.createImageData(w, h);
  const H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    out.data[i] = (-dx / l * 0.5 + 0.5) * 255; out.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; out.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; out.data[i + 3] = 255;
  }
  ctx.putImageData(out, 0, 0);
  return nc;
}

function tex(c, repeat = 1, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function noiseLayer(ctx, w, h, scale, alphaMul, color, seed = 0) {
  const img = ctx.getImageData(0, 0, w, h), d = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const n = fbm((x + seed) / scale, (y + seed * 1.7) / scale);
    const i = (y * w + x) * 4, a = n * alphaMul;
    d[i] = d[i] * (1 - a) + color[0] * a; d[i + 1] = d[i + 1] * (1 - a) + color[1] * a; d[i + 2] = d[i + 2] * (1 - a) + color[2] * a;
  }
  ctx.putImageData(img, 0, 0);
}

// Large concrete/metal floor tiles with seams, grime and wet patches.
export function makeFloor(size = 512) {
  const a = canvas(size), r = canvas(size), hgt = canvas(size);
  const ac = a.getContext('2d'), rc = r.getContext('2d'), hc = hgt.getContext('2d');
  ac.fillStyle = '#3a3d44'; ac.fillRect(0, 0, size, size);
  hc.fillStyle = '#808080'; hc.fillRect(0, 0, size, size);
  rc.fillStyle = '#b0b0b0'; rc.fillRect(0, 0, size, size);
  const n = 4, s = size / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const v = 50 + Math.floor(hash2(i, j) * 18);
    ac.fillStyle = `rgb(${v},${v + 3},${v + 9})`; ac.fillRect(i * s + 3, j * s + 3, s - 6, s - 6);
    // bolts
    hc.fillStyle = '#c8c8c8'; ac.fillStyle = '#6a6e76';
    for (const [bx, by] of [[12, 12], [s - 12, 12], [12, s - 12], [s - 12, s - 12]]) {
      hc.beginPath(); hc.arc(i * s + bx, j * s + by, 4, 0, 7); hc.fill();
      ac.beginPath(); ac.arc(i * s + bx, j * s + by, 4, 0, 7); ac.fill();
    }
    // tread pattern on some tiles
    if (hash2(i + 9, j + 3) > 0.6) {
      hc.fillStyle = '#a0a0a0';
      for (let k = 0; k < 8; k++) for (let m = 0; m < 8; m++) {
        const x = i * s + 18 + k * (s - 36) / 8, y = j * s + 18 + m * (s - 36) / 8;
        hc.save(); hc.translate(x + 6, y + 6); hc.rotate((k + m) % 2 ? 0.7 : -0.7); hc.fillRect(-7, -2, 14, 4); hc.restore();
      }
    }
  }
  // seams
  hc.strokeStyle = '#202020'; hc.lineWidth = 6; ac.strokeStyle = '#15161a'; ac.lineWidth = 5;
  for (let i = 0; i <= n; i++) { [hc, ac].forEach(c => { c.beginPath(); c.moveTo(i * s, 0); c.lineTo(i * s, size); c.moveTo(0, i * s); c.lineTo(size, i * s); c.stroke(); }); }
  noiseLayer(ac, size, size, 40, 0.55, [20, 18, 16], 3);
  noiseLayer(ac, size, size, 8, 0.25, [90, 92, 98], 11);
  // wet puddles: low roughness
  const img = rc.getImageData(0, 0, size, size), d = img.data;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const p = fbm(x / 90 + 5, y / 90 + 2, 4);
    const i = (y * size + x) * 4, wet = p > 0.55 ? 1 : p > 0.5 ? (p - 0.5) / 0.05 : 0;
    const v = 200 - wet * 175 - fbm(x / 6, y / 6, 2) * 30;
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  rc.putImageData(img, 0, 0);
  return { map: tex(a), roughnessMap: tex(r, 1, false), normalMap: tex(normalFromHeight(hgt, 3), 1, false) };
}

// Sci-fi wall panels
export function makePanel(size = 512, tint = [70, 76, 88]) {
  const a = canvas(size), hgt = canvas(size), r = canvas(size), e = canvas(size);
  const ac = a.getContext('2d'), hc = hgt.getContext('2d'), rc = r.getContext('2d'), ec = e.getContext('2d');
  ac.fillStyle = `rgb(${tint})`; ac.fillRect(0, 0, size, size);
  hc.fillStyle = '#888'; hc.fillRect(0, 0, size, size);
  rc.fillStyle = '#777'; rc.fillRect(0, 0, size, size);
  ec.fillStyle = '#000'; ec.fillRect(0, 0, size, size);
  const rects = [[0, 0, 1, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.25], [0.5, 0.75, 0.5, 0.25]];
  rects.forEach(([x, y, w, h], k) => {
    x *= size; y *= size; w *= size; h *= size;
    const g = hc.createLinearGradient(x, y, x, y + h); g.addColorStop(0, '#b4b4b4'); g.addColorStop(1, '#9a9a9a');
    hc.fillStyle = g; hc.fillRect(x + 8, y + 8, w - 16, h - 16);
    hc.fillStyle = '#5a5a5a'; hc.fillRect(x + 20, y + 20, w - 40, h - 40);
    hc.fillStyle = '#a8a8a8'; hc.fillRect(x + 24, y + 24, w - 48, h - 48);
    const t = 1 + (k % 2) * 0.12;
    ac.fillStyle = `rgb(${tint[0] * t | 0},${tint[1] * t | 0},${tint[2] * t | 0})`; ac.fillRect(x + 8, y + 8, w - 16, h - 16);
    rc.fillStyle = k % 2 ? '#5a5a5a' : '#888'; rc.fillRect(x + 8, y + 8, w - 16, h - 16);
  });
  // vents
  hc.fillStyle = '#303030';
  for (let i = 0; i < 10; i++) hc.fillRect(size * 0.08, size * 0.06 + i * 16, size * 0.3, 7);
  ac.fillStyle = '#1b1d22';
  for (let i = 0; i < 10; i++) ac.fillRect(size * 0.08, size * 0.06 + i * 16, size * 0.3, 7);
  // emissive strip
  ec.fillStyle = '#fff'; ec.fillRect(size * 0.52, size * 0.53, size * 0.44, 6);
  ac.fillStyle = '#aaa'; ac.fillRect(size * 0.52, size * 0.53, size * 0.44, 6);
  // hazard
  ac.save(); ac.beginPath(); ac.rect(size * 0.04, size * 0.9, size * 0.42, size * 0.06); ac.clip();
  for (let i = -2; i < 20; i++) { ac.fillStyle = i % 2 ? '#d9ab00' : '#111'; ac.beginPath(); ac.moveTo(i * 24, size); ac.lineTo(i * 24 + 24, size); ac.lineTo(i * 24 + 54, size * 0.88); ac.lineTo(i * 24 + 30, size * 0.88); ac.fill(); }
  ac.restore();
  noiseLayer(ac, size, size, 30, 0.45, [15, 14, 12], 7);
  noiseLayer(rc, size, size, 20, 0.4, [200, 200, 200], 4);
  return { map: tex(a), normalMap: tex(normalFromHeight(hgt, 2.5), 1, false), roughnessMap: tex(r, 1, false), emissiveMap: tex(e) };
}

// Crate texture
export function makeCrate(size = 256) {
  const a = canvas(size), hgt = canvas(size), ac = a.getContext('2d'), hc = hgt.getContext('2d');
  ac.fillStyle = '#4b5a3c'; ac.fillRect(0, 0, size, size);
  hc.fillStyle = '#999'; hc.fillRect(0, 0, size, size);
  hc.fillStyle = '#ccc'; hc.fillRect(0, 0, size, 18); hc.fillRect(0, size - 18, size, 18); hc.fillRect(0, 0, 18, size); hc.fillRect(size - 18, 0, 18, size);
  ac.fillStyle = '#5d6e4a'; ac.fillRect(0, 0, size, 18); ac.fillRect(0, size - 18, size, 18); ac.fillRect(0, 0, 18, size); ac.fillRect(size - 18, 0, 18, size);
  hc.strokeStyle = '#ccc'; hc.lineWidth = 14; hc.beginPath(); hc.moveTo(18, 18); hc.lineTo(size - 18, size - 18); hc.stroke();
  ac.strokeStyle = '#5d6e4a'; ac.lineWidth = 14; ac.beginPath(); ac.moveTo(18, 18); ac.lineTo(size - 18, size - 18); ac.stroke();
  ac.fillStyle = 'rgba(230,220,180,0.75)'; ac.font = 'bold 22px monospace'; ac.fillText('IV-07', size * 0.58, size * 0.3);
  noiseLayer(ac, size, size, 20, 0.5, [25, 22, 18], 2);
  return { map: tex(a), normalMap: tex(normalFromHeight(hgt, 2), 1, false) };
}

// Distant city windows (emissive)
export function makeWindows(w = 256, h = 512) {
  const c = canvas(w, h), x = c.getContext('2d');
  x.fillStyle = '#05060a'; x.fillRect(0, 0, w, h);
  for (let j = 0; j < h; j += 8) for (let i = 0; i < w; i += 6) {
    const r = Math.random();
    if (r > 0.72) { x.fillStyle = r > 0.97 ? '#5cf' : r > 0.9 ? '#fa6' : '#ffd9a0'; x.globalAlpha = 0.4 + Math.random() * 0.6; x.fillRect(i + 1, j + 2, 3, 4); }
  }
  x.globalAlpha = 1;
  return tex(c);
}

// Glow sprite
export function makeGlow(size = 128, inner = 'rgba(255,255,255,1)') {
  const c = canvas(size), x = c.getContext('2d');
  const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner); g.addColorStop(0.25, 'rgba(255,255,255,0.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// Holographic billboard text
export function makeSign(text, sub, color = '#29e6ff') {
  const c = canvas(1024, 256), x = c.getContext('2d');
  x.fillStyle = 'rgba(0,0,0,0)'; x.clearRect(0, 0, 1024, 256);
  x.shadowColor = color; x.shadowBlur = 30; x.fillStyle = color;
  x.font = '900 120px "Chakra Petch", Impact, sans-serif'; x.textAlign = 'center'; x.fillText(text, 512, 140);
  x.shadowBlur = 10; x.font = '600 36px "Chakra Petch", monospace'; x.fillText(sub, 512, 210);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// Scorch / bullet hole decal
export function makeDecal(size = 64) {
  const c = canvas(size), x = c.getContext('2d');
  const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.25, 'rgba(10,8,6,0.95)'); g.addColorStop(0.5, 'rgba(30,25,20,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
