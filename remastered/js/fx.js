// Visual effects: GPU particles, tracers, lightning, decals, dynamic lights, explosions, damage numbers.
import { G, THREE, rand, clamp } from './core.js';
import { makeDecal } from './textures.js';

const MAXP = 6000;
class Particles {
  constructor(scene, additive) {
    this.n = additive ? (G.quality === 0 ? 2500 : MAXP) : (G.quality === 0 ? 900 : 1800);
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(this.n * 3); this.col = new Float32Array(this.n * 3);
    this.size = new Float32Array(this.n); this.alpha = new Float32Array(this.n);
    this.vel = new Float32Array(this.n * 3); this.life = new Float32Array(this.n); this.max = new Float32Array(this.n);
    this.grav = new Float32Array(this.n); this.drag = new Float32Array(this.n); this.grow = new Float32Array(this.n); this.a0 = new Float32Array(this.n);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    const m = new THREE.ShaderMaterial({
      uniforms: { scale: { value: window.innerHeight * 0.5 } },
      vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA; uniform float scale;
        void main(){ vC=color; vA=alpha; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize = size*scale/max(0.1,-mv.z); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: additive
        ? `varying vec3 vC; varying float vA; void main(){ float d=length(gl_PointCoord-0.5)*2.0; float a=pow(max(0.0,1.0-d),1.6)*vA; if(a<0.003) discard; gl_FragColor=vec4(vC*a,a); }`
        : `varying vec3 vC; varying float vA; void main(){ vec2 p=gl_PointCoord-0.5; float d=length(p)*2.0; float a=smoothstep(1.0,0.2,d)*vA; if(a<0.003) discard; gl_FragColor=vec4(vC,a); }`,
      transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mat = m;
    this.points = new THREE.Points(g, m); this.points.frustumCulled = false; this.points.renderOrder = additive ? 3 : 2;
    scene.add(this.points);
    this.cursor = 0; this.geo = g;
  }
  spawn(x, y, z, vx, vy, vz, r, gC, b, size, life, grav = 0, drag = 0, grow = 0, alpha = 1) {
    const i = this.cursor; this.cursor = (this.cursor + 1) % this.n;
    const i3 = i * 3;
    this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z;
    this.vel[i3] = vx; this.vel[i3 + 1] = vy; this.vel[i3 + 2] = vz;
    this.col[i3] = r; this.col[i3 + 1] = gC; this.col[i3 + 2] = b;
    this.size[i] = size; this.life[i] = life; this.max[i] = life; this.grav[i] = grav; this.drag[i] = drag; this.grow[i] = grow; this.a0[i] = alpha; this.alpha[i] = alpha;
  }
  update(dt) {
    const n = this.n, p = this.pos, v = this.vel;
    for (let i = 0; i < n; i++) {
      if (this.life[i] <= 0) { if (this.alpha[i] !== 0) this.alpha[i] = 0; continue; }
      this.life[i] -= dt;
      const i3 = i * 3, dr = Math.max(0, 1 - this.drag[i] * dt);
      v[i3] *= dr; v[i3 + 1] = v[i3 + 1] * dr - this.grav[i] * dt; v[i3 + 2] *= dr;
      p[i3] += v[i3] * dt; p[i3 + 1] += v[i3 + 1] * dt; p[i3 + 2] += v[i3 + 2] * dt;
      if (p[i3 + 1] < 0.02 && this.grav[i] > 0) { p[i3 + 1] = 0.02; v[i3 + 1] *= -0.35; v[i3] *= 0.6; v[i3 + 2] *= 0.6; }
      this.size[i] += this.grow[i] * dt;
      const t = this.life[i] / this.max[i];
      this.alpha[i] = this.a0[i] * Math.min(1, t * 2.5) * (t > 0.92 ? (1 - t) / 0.08 : 1);
      if (this.life[i] <= 0) this.alpha[i] = 0;
    }
    const a = this.geo.attributes;
    a.position.needsUpdate = true; a.alpha.needsUpdate = true; a.size.needsUpdate = true; a.color.needsUpdate = true;
  }
}

let glow, smoke, scene;
const tracers = [], decals = [], lights = [], rings = [], balls = [], numbers = [];
let tracerGeo, decalGeo, decalMat, scorchMat;

export function initFX(sc) {
  scene = sc;
  glow = new Particles(scene, true);
  smoke = new Particles(scene, false);
  tracerGeo = new THREE.BoxGeometry(1, 1, 1); tracerGeo.translate(0, 0, 0.5);
  for (let i = 0; i < 90; i++) {
    const m = new THREE.Mesh(tracerGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.visible = false; m.frustumCulled = false; m.renderOrder = 4; scene.add(m); tracers.push({ m, life: 0, max: 1, w: 1 });
  }
  decalGeo = new THREE.PlaneGeometry(1, 1);
  const dt = makeDecal();
  decalMat = new THREE.MeshBasicMaterial({ map: dt, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, opacity: 0.9 });
  scorchMat = new THREE.MeshBasicMaterial({ map: dt, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, opacity: 0.85 });
  for (let i = 0; i < 160; i++) {
    const m = new THREE.Mesh(decalGeo, decalMat); m.visible = false; m.renderOrder = 1; scene.add(m); decals.push(m);
  }
  const nl = G.quality === 0 ? 3 : 6;
  for (let i = 0; i < nl; i++) {
    const l = new THREE.PointLight(0xffaa55, 0, 12, 2); l.position.set(0, -50, 0); scene.add(l); lights.push({ l, life: 0, max: 1, i0: 0 });
  }
  const ringGeo = new THREE.RingGeometry(0.85, 1, 48); ringGeo.rotateX(-Math.PI / 2);
  for (let i = 0; i < 10; i++) {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffaa55, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.visible = false; scene.add(m); rings.push({ m, life: 0, max: 1, r: 1 });
  }
  const ballGeo = new THREE.SphereGeometry(1, 20, 14);
  for (let i = 0; i < 10; i++) {
    const m = new THREE.Mesh(ballGeo, new THREE.MeshBasicMaterial({ color: 0xffaa55, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.visible = false; scene.add(m); balls.push({ m, life: 0, max: 1, r: 1 });
  }
  const layer = document.getElementById('dmgLayer');
  for (let i = 0; i < 40; i++) {
    const d = document.createElement('div'); d.className = 'dmgnum'; d.style.display = 'none'; layer.appendChild(d);
    numbers.push({ d, life: 0, pos: new THREE.Vector3(), vy: 0 });
  }
}

export const color = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };

export function sparks(p, n, col = [4, 2.4, 1], speed = 8, normal = null, size = 0.06, life = 0.4) {
  for (let i = 0; i < n; i++) {
    let vx = rand(-1, 1), vy = rand(-0.3, 1.2), vz = rand(-1, 1);
    if (normal) { vx += normal.x * 1.5; vy += normal.y * 1.5; vz += normal.z * 1.5; }
    const s = speed * rand(0.3, 1);
    glow.spawn(p.x, p.y, p.z, vx * s, vy * s, vz * s, col[0], col[1], col[2], size * rand(0.6, 1.4), life * rand(0.5, 1.2), 14, 1.5);
  }
}
export function puff(p, n, col = [0.25, 0.25, 0.27], size = 0.6, speed = 1, life = 1.6, alpha = 0.5) {
  for (let i = 0; i < n; i++) smoke.spawn(p.x + rand(-0.2, 0.2), p.y + rand(-0.2, 0.2), p.z + rand(-0.2, 0.2), rand(-1, 1) * speed, rand(0.2, 1.2) * speed, rand(-1, 1) * speed, col[0], col[1], col[2], size * rand(0.6, 1.2), life * rand(0.7, 1.3), -0.4, 1.2, size * 1.2, alpha);
}
export function glowAt(p, col, size, life, vel = null, grav = 0, drag = 0, grow = 0) {
  glow.spawn(p.x, p.y, p.z, vel ? vel.x : 0, vel ? vel.y : 0, vel ? vel.z : 0, col[0], col[1], col[2], size, life, grav, drag, grow);
}
export function blood(p, n, col = [0.1, 1.2, 1.6]) { // synthetic coolant
  for (let i = 0; i < n; i++) glow.spawn(p.x, p.y, p.z, rand(-3, 3), rand(0, 4), rand(-3, 3), col[0], col[1], col[2], rand(0.04, 0.1), rand(0.3, 0.7), 12, 1);
}

const _up = new THREE.Vector3(0, 1, 0);
export function tracer(a, b, hex = 0xffe0a0, width = 0.025, life = 0.07, intensity = 3) {
  const t = tracers.find(t => t.life <= 0) || tracers[0];
  const len = a.distanceTo(b); if (len < 0.01) return;
  t.m.position.copy(a); t.m.lookAt(b); t.m.scale.set(width, width, len);
  t.m.material.color.setHex(hex).multiplyScalar(intensity);
  t.m.material.opacity = 1; t.m.visible = true; t.life = t.max = life; t.w = width;
}
export function bolt(a, b, hex = 0x88ccff, width = 0.04, life = 0.12, segs = 8, jag = 0.5) {
  const p0 = a.clone(), dir = b.clone().sub(a), len = dir.length();
  const side = new THREE.Vector3().crossVectors(dir, _up).normalize(); const up2 = new THREE.Vector3().crossVectors(side, dir).normalize();
  let prev = p0;
  for (let i = 1; i <= segs; i++) {
    const t = i / segs, nxt = a.clone().addScaledVector(dir, t);
    if (i < segs) { const j = jag * Math.min(1, len / 6); nxt.addScaledVector(side, rand(-j, j)).addScaledVector(up2, rand(-j, j)); }
    tracer(prev, nxt, hex, width, life, 4);
    prev = nxt;
  }
}

const _q = new THREE.Vector3();
export function decal(point, normal, size = 0.18, scorch = false) {
  const m = decals.shift(); decals.push(m);
  m.material = scorch ? scorchMat : decalMat;
  m.position.copy(point).addScaledVector(normal, 0.012);
  _q.copy(m.position).add(normal); m.lookAt(_q);
  m.rotateZ(rand(0, 6.28)); m.scale.setScalar(size * rand(0.8, 1.2)); m.visible = true;
}

export function flash(p, hex = 0xffaa55, intensity = 6, dist = 10, life = 0.06) {
  if (!lights.length) return;
  let L = lights[0];
  for (const l of lights) if (l.life <= 0) { L = l; break; } else if (l.life < L.life) L = l;
  L.l.position.copy(p); L.l.color.setHex(hex); L.l.distance = dist; L.i0 = intensity * (G.quality === 0 ? 0.7 : 1); L.l.intensity = L.i0; L.life = L.max = life;
}

export function ring(p, hex, radius, life = 0.5) {
  const r = rings.find(r => r.life <= 0) || rings[0];
  r.m.position.copy(p); r.m.position.y += 0.05; r.m.material.color.setHex(hex).multiplyScalar(2.5); r.r = radius; r.life = r.max = life; r.m.visible = true; r.m.scale.setScalar(0.1);
}
export function fireball(p, hex, radius, life = 0.35) {
  const b = balls.find(b => b.life <= 0) || balls[0];
  b.m.position.copy(p); b.m.material.color.setHex(hex).multiplyScalar(3); b.r = radius; b.life = b.max = life; b.m.visible = true; b.m.scale.setScalar(0.1);
}

export function explosion(p, radius = 4, hex = 0xff7a2a, opts = {}) {
  const c = color(hex);
  flash(p, hex, 40 * (radius / 4), radius * 5, 0.35);
  fireball(p, hex, radius * 0.8, 0.35);
  ring(p.clone().setY(Math.max(0.05, p.y < 1.5 ? 0.05 : p.y)), hex, radius * 1.6, 0.5);
  for (let i = 0; i < 70 * (radius / 4); i++) {
    const v = new THREE.Vector3(rand(-1, 1), rand(-0.4, 1), rand(-1, 1)).normalize().multiplyScalar(rand(2, 9) * radius / 4);
    glow.spawn(p.x, p.y, p.z, v.x, v.y, v.z, c[0] * 3, c[1] * 2.2, c[2] * 1.5, rand(0.4, 1.1) * radius / 4, rand(0.3, 0.7), -1, 3, 1.5);
  }
  sparks(p, 40, [5, 3, 1.2], 16, null, 0.07, 0.9);
  if (!opts.noSmoke) puff(p, 18, [0.12, 0.11, 0.11], 1.4 * radius / 4, 1.8, 2.4, 0.7);
  for (let i = 0; i < 10; i++) glow.spawn(p.x, p.y, p.z, rand(-8, 8), rand(4, 12), rand(-8, 8), 0.6, 0.35, 0.25, 0.12, rand(1, 1.8), 18, 0.5); // debris
  if (p.y < 1.2) decal(new THREE.Vector3(p.x, 0, p.z), _up, radius * 0.9, true);
  if (G.player) {
    const d = G.player.pos.distanceTo(p);
    G.addShake(clamp(1.2 - d / (radius * 6), 0, 1) * 0.9);
  }
}

export function damageNumber(p, amount, kind = 'normal') {
  const n = numbers.find(n => n.life <= 0) || numbers[0];
  n.pos.copy(p); n.pos.x += rand(-0.3, 0.3); n.pos.y += rand(0.1, 0.4); n.vy = 1.4; n.life = 0.9;
  n.d.textContent = Math.round(amount);
  n.d.className = 'dmgnum ' + kind;
  n.d.style.display = 'block';
}

const _v = new THREE.Vector3();
export function updateFX(dt, camera) {
  glow.update(dt); smoke.update(dt);
  glow.mat.uniforms.scale.value = smoke.mat.uniforms.scale.value = window.innerHeight * 0.5 * (camera.zoomScale || 1);
  for (const t of tracers) if (t.life > 0) {
    t.life -= dt; const k = Math.max(0, t.life / t.max);
    t.m.material.opacity = k; t.m.scale.x = t.m.scale.y = t.w * (0.4 + 0.6 * k);
    if (t.life <= 0) t.m.visible = false;
  }
  for (const L of lights) if (L.life > 0) {
    L.life -= dt; L.l.intensity = L.i0 * Math.max(0, L.life / L.max);
    if (L.life <= 0) { L.l.intensity = 0; }
  }
  for (const r of rings) if (r.life > 0) {
    r.life -= dt; const k = 1 - r.life / r.max;
    r.m.scale.setScalar(0.1 + r.r * (1 - Math.pow(1 - k, 3))); r.m.material.opacity = 1 - k;
    if (r.life <= 0) r.m.visible = false;
  }
  for (const b of balls) if (b.life > 0) {
    b.life -= dt; const k = 1 - b.life / b.max;
    b.m.scale.setScalar(0.2 + b.r * Math.sqrt(k)); b.m.material.opacity = (1 - k) * 0.9;
    if (b.life <= 0) b.m.visible = false;
  }
  const w = window.innerWidth, h = window.innerHeight;
  for (const n of numbers) if (n.life > 0) {
    n.life -= dt; n.pos.y += n.vy * dt; n.vy *= 0.92;
    _v.copy(n.pos).project(camera);
    if (_v.z > 1 || n.life <= 0) { n.d.style.display = 'none'; continue; }
    n.d.style.transform = `translate(${(_v.x * 0.5 + 0.5) * w}px,${(-_v.y * 0.5 + 0.5) * h}px) translate(-50%,-50%) scale(${0.8 + n.life * 0.5})`;
    n.d.style.opacity = Math.min(1, n.life * 3);
  }
}
