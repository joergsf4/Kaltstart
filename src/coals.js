import * as THREE from 'three/webgpu';
import { rand, clamp } from './util.js';
import { rainy } from './fx.js';
// Grillkohlen: liegen in der Schale, bis der Grill umfliegt, dann einzelne glühende Brocken mit Funken und Dampf
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), o = V(), a = V(), q = new THREE.Quaternion(), s = V(), m = new THREE.Matrix4(), c = new THREE.Color();
export class Coals {
  // hooks: sweep(alt, neu, r, v), collide(p, r), burn(p, kohle), hiss(p), light
  constructor(scene, list, fx, hooks) {
    Object.assign(this, { fx, hooks, out: false, body: null, warm: 1, snd: 0 }); this.L = list.map(l => ({ p0: l.p, r: l.s * .5, hot: l.hot, p: l.p.clone(), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rand(6), rand(6), rand(6))), v: V(), w: V(), h: 0, still: 0, met: null, seed: rand(9) }));
    this.mesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshBasicMaterial(), list.length); this.mesh.frustumCulled = false; scene.add(this.mesh); this.home = hooks.light.position.clone(); this.reset();
  }
  reset() { this.out = false; this.body = null; this.warm = 1; this.hooks.light.position.copy(this.home); for (const k of this.L) { k.p.copy(k.p0); k.v.set(0, 0, 0); k.h = k.hot ? 1 : .12; k.still = 0; k.met = null; } this.write(0); }
  // Der Grill hat sich gelöst: im nächsten Schritt fliegen die Kohlen mit seinem Schwung heraus
  spill(b) { if (!this.out && !this.body) this.body = b; }
  release() {
    const b = this.body; this.body = null; this.out = true; const at = this.home; for (const k of this.L) { const f = rand(.2, .95); k.v.set(b.v.x * f + rand(-1.5, 1.5), b.v.y * .3 + rand(.4, 2.9), b.v.z * f + rand(-1.5, 1.5)); k.w.set(rand(-14, 14), rand(-14, 14), rand(-14, 14)); }
    this.fx.sparks(at, V(b.v.x * .4, 1.3, b.v.z * .4), 80, [8, 2.6, .4]); for (let i = 0; i < 16; i++) this.fx.flame(at, V(b.v.x * rand(.2, .8) + rand(-1, 1), rand(.6, 2.6), b.v.z * rand(.2, .8) + rand(-1, 1)), rand(1, 1.8)); this.fx.smoke(at, V(b.v.x * .3, 1.5, b.v.z * .3), 12, .14, .06); this.hooks.hiss(at);
  }
  kick(p, dir, v) { if (!this.out) return; for (const k of this.L) { const x = k.p.x - p.x, z = k.p.z - p.z, d = Math.hypot(x, z); if (d < 1.4 && k.p.y < .8 && (x * dir.x + z * dir.z) / (d || 1) > .4) { k.v.addScaledVector(dir, v * rand(.5, 1.1)).add(V(rand(-1, 1), rand(1, 3), rand(-1, 1))); k.still = 0; k.met = null; if (k.h > .3) this.fx.sparks(k.p, UP, 3, [7, 2, .3]); } } }
  update(dt, t) {
    if (dt <= 0) return; if (this.body) this.release(); if (!this.out) { if (Math.random() < dt * 8) this.write(t); return; }
    this.snd -= dt; let H = 0; a.set(0, 0, 0); for (const k of this.L) {
      const wet = rainy(k.p.x, k.p.z); k.h = Math.max(0, k.h - dt * (wet ? .11 : .045) * (k.still > .3 ? 1 : .5)); if (k.hot) { H += k.h; a.addScaledVector(k.p, k.h); }
      if (k.still <= .3) {
        k.v.y -= 10.5 * dt; o.copy(k.p); k.p.addScaledVector(k.v, dt); if (k.p.distanceToSquared(o) > .002) this.hooks.sweep(o, k.p, k.r, k.v); o.copy(k.p); this.hooks.collide(k.p, k.r); o.subVectors(k.p, o); if (o.lengthSq() > 1e-9) { o.normalize(); const d = k.v.dot(o); if (d < 0) k.v.addScaledVector(o, -1.3 * d).multiplyScalar(.7); }
        if (k.p.y < k.r) { const hit = -k.v.y; k.p.y = k.r; k.v.y *= -.32; k.v.x *= .7; k.v.z *= .7; k.w.multiplyScalar(.6); if (hit > 1.2 && k.h > .2) { this.fx.sparks(k.p, UP, 4, [7, 2.2, .35]); if (wet) this.steam(k, 2); } }
        k.still = k.v.lengthSq() < .05 ? k.still + dt : 0; const l = k.w.length() * dt; if (l > 1e-4) k.q.premultiply(q.setFromAxisAngle(s.copy(k.w).normalize(), l)); if (k.h > .3 && k.v.lengthSq() > 1.5 && Math.random() < dt * 34) this.fx.glow.emit(k.p, V(k.v.x * .3 + rand(-.3, .3), k.v.y * .3 + rand(0, .6), k.v.z * .3 + rand(-.3, .3)), { life: rand(.25, .7), size: .013, g: 2, drag: 1, color: [7, 2.1, .3], stretch: .25 });
      } else if (wet && k.h > .08 && Math.random() < dt * 1.6) this.steam(k, 1);
      if (k.h > .3) this.hooks.burn(k);
    }
    this.warm = clamp(H / 14); const L = this.hooks.light; if (H > .05) { a.divideScalar(H); L.position.lerp(a.setY(a.y + .45), 1 - Math.exp(-7 * dt)); } this.write(t);
  }
  steam(k, n) { this.fx.smoke(k.p, V(0, 1.4, 0), n, .05, .055); if (this.snd < 0) { this.snd = rand(.18, .5); this.hooks.hiss(k.p); } }
  write(t) { this.L.forEach((k, i) => { this.mesh.setMatrixAt(i, m.compose(k.p, k.q, s.setScalar(k.r))); const f = k.h * k.h * (.8 + .2 * Math.sin(t * 7 + k.seed * 9)); this.mesh.setColorAt(i, c.setRGB(.018 + 6 * f, .015 + .95 * f * k.h, .014 + .09 * f)); }); this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true; }
}
