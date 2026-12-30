import * as THREE from 'three/webgpu';
import { rand, clamp } from './util.js';
// Därme: Seile aus Verlet-Punkten. Ein Ende hängt im Bauch, vom Rest wird immer so viel ausgewickelt, wie gerade daran gezogen wird.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), N = 58, SEG = .085, SUB = 2, SIDE = 7, RING = (N - 1) * SUB + 1, R = .021, a = V(), b = V(), t = V(), n = V(), u = V(), o = V();
export class Guts {
  constructor(scene, mat, collide, fx) {
    this.collide = collide; this.fx = fx; this.scene = scene; this.rope = Array.from({ length: 6 }, () => {
      const g = new THREE.BufferGeometry(), nv = RING * SIDE, col = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), ix = []; for (let i = 0; i < RING; i++) for (let k = 0; k < SIDE; k++) { const f = .5 + .5 * Math.sin(i * 1.9 + Math.sin(i * .37) * 3), v = Math.random(), c = v > .86 ? [.2, .012, .02] : [.36 - f * .13, .1 - f * .06, .082 - f * .045]; col.set(c, (i * SIDE + k) * 3); uv.set([i * .1, k / SIDE], (i * SIDE + k) * 2); if (i < RING - 1) { const p = i * SIDE + k, q = i * SIDE + (k + 1) % SIDE; ix.push(p, q, p + SIDE, q, q + SIDE, p + SIDE); } }
      for (const [k, s] of [['position', 3], ['normal', 3]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(nv * s), s).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(ix); const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.visible = false; scene.add(m);
      return { m, on: false, P: Array.from({ length: N }, V), O: Array.from({ length: N }, V), n: 0, z: null, pin: null, pinT: 0, t: 0, still: 0, drip: 0 }; });
  }
  // z: Figur, v: Tempo des freien Endes, pin: Funktion, die das freie Ende eine Weile festhält (Sägekette, Stiefel)
  spill(z, v, pin, pinT = 0) {
    const had = this.rope.find(r => r.on && r.z === z); if (had) { if (pin) { had.pin = pin; had.pinT = Math.max(had.pinT, pinT); had.still = 0; } return had; }
    const r = this.rope.find(r => !r.on) || this.rope.reduce((p, q) => (q.z ? 0 : 1e3) + q.t > (p.z ? 0 : 1e3) + p.t ? q : p); Object.assign(r, { on: true, z, n: 9, pin, pinT, t: 0, still: 0, drip: 0, tot: 44 + Math.random() * (N - 44) | 0 }); this.anchor(z, a);
    for (let i = 0; i < r.n; i++) { r.P[i].copy(a).add(o.set(rand(-.06, .06), rand(-.06, .04), rand(-.06, .06))); r.O[i].copy(r.P[i]).addScaledVector(v, -.016 * (1 - i / r.n)).add(o.set(rand(-.012, .012), rand(-.02, .004), rand(-.012, .012))); } r.m.visible = true; return r;
  }
  anchor(z, out) { return z.b.spine.localToWorld(out.set(0, -.03, .115 * z.type.w + z.type.belly)); }
  has(z) { return this.rope.some(r => r.on && r.z === z); }
  free(z) { for (const r of this.rope) if (r.z === z) { r.z = null; r.pin = null; r.still = 0; } }
  update(dt) {
    dt = Math.min(dt, .022); if (dt <= 0) return; for (const r of this.rope) {
      if (!r.on) continue; r.t += dt; const { P, O } = r; if (!r.z && r.t > 45) { r.on = r.m.visible = false; continue; } if (r.pin && (r.pinT -= dt) < 0) r.pin = null; let e = null; if (r.z) { if (r.z.state === 'off') { this.free(r.z); r.t = Math.max(r.t, 30); } else e = this.anchor(r.z, b); }
      if (r.still > .7 && !(e && e.distanceToSquared(P[r.n - 1]) > 4e-5)) continue;
      let mv = 0; for (let i = 0; i < r.n; i++) { const p = P[i], q = O[i], fl = p.y < R + .012, d = fl ? .62 : .985; a.copy(p); p.x += (p.x - q.x) * d; p.z += (p.z - q.z) * d; p.y += (p.y - q.y) * .985 - dt * dt * 10; q.copy(a); mv = Math.max(mv, p.distanceToSquared(q)); }
      if (e) { P[r.n - 1].copy(e); // auswickeln, solange Zug darauf ist
        for (let k = 0; k < 4 && r.n < r.tot && P[r.n - 2].distanceTo(e) > SEG * 1.12; k++) { a.subVectors(P[r.n - 2], e).setLength(Math.max(0, P[r.n - 2].distanceTo(e) - SEG)).add(e); P[r.n].copy(e); O[r.n].copy(e); O[r.n - 1].copy(P[r.n - 1].copy(a)); r.n++; } }
      if (r.pin) { const p = r.pin(a); if (p) { P[0].copy(p); O[0].copy(p); } }
      const lo = r.pin ? 1 : 0, hi = e ? r.n - 1 : r.n; for (let it = 0; it < 12; it++) { for (let i = 0; i < r.n - 1; i++) { const p = P[i], q = P[i + 1]; a.subVectors(q, p); const l = a.length() || 1e-6, wa = i < lo ? 0 : 1, wb = i + 1 >= hi ? 0 : 1; if (!(wa + wb) || l < SEG * .55) continue; const c = l > SEG ? (l - SEG) / l : (l - SEG) / l * .15; a.multiplyScalar(c / (wa + wb)); if (wa) p.add(a); if (wb) q.sub(a); } if (it % 4 === 3) for (let i = lo; i < hi; i++) { const p = P[i]; if (p.y < R) p.y = R; if (it === 11 && p.y < 1.3) this.collide(p, R); } }
      // Überdehnt (voll abgewickelt und weitergerissen): das Ende im Bauch reißt ab
      if (e && r.n >= r.tot && P[r.n - 2].distanceTo(e) > SEG * 5) this.free(r.z);
      if ((r.drip -= dt) < 0 && r.t < 9) { r.drip = .03 + r.t * .02; const i = Math.random() * r.n | 0; this.fx.jet(P[i], V(rand(-.2, .2), 0, rand(-.2, .2)), rand(.008, .018)); if (P[i].y < .06 && r.t < 7 && Math.random() < .3) this.fx.splat(V(P[i].x, .012, P[i].z), V(0, 1, 0), rand(.1, .3)); }
      r.still = mv < 3e-6 && !r.pin ? r.still + dt : 0; this.skin(r);
    }
  }
  skin(r) {
    const pa = r.m.geometry.attributes.position, na = r.m.geometry.attributes.normal, P = r.P, last = r.n - 1; n.set(0, 1, 0); for (let i = 0; i < RING; i++) {
      const f = Math.min(i / SUB, last), k = Math.min(f | 0, last - 1), s = f - k, p0 = P[Math.max(0, k - 1)], p1 = P[k], p2 = P[k + 1], p3 = P[Math.min(last, k + 2)], s2 = s * s, s3 = s2 * s; for (const c of ['x', 'y', 'z']) { o[c] = .5 * (2 * p1[c] + (p2[c] - p0[c]) * s + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * s2 + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * s3); t[c] = p2[c] - p1[c]; }
      if (t.lengthSq() < 1e-10) t.set(0, 0, 1); t.normalize(); n.addScaledVector(t, -n.dot(t)); if (n.lengthSq() < 1e-6) n.set(t.y, t.z, t.x).addScaledVector(t, -(t.y * t.x + t.z * t.y + t.x * t.z)); n.normalize(); u.crossVectors(t, n); const w = i / SUB > last ? 0 : R * (1 + .24 * Math.sin(i * 1.9 + Math.sin(i * .37) * 3)) * (i === 0 ? .4 : 1);
      for (let q = 0; q < SIDE; q++) { const g = q / SIDE * 6.2832, c = Math.cos(g), d = Math.sin(g), x = n.x * c + u.x * d, y = n.y * c + u.y * d, z = n.z * c + u.z * d, j = i * SIDE + q; pa.setXYZ(j, o.x + x * w, o.y + y * w, o.z + z * w); na.setXYZ(j, x, y, z); } } pa.needsUpdate = na.needsUpdate = true;
  }
  clear() { for (const r of this.rope) { r.on = r.m.visible = false; r.z = r.pin = null; } }
  demo(on) { if (!on) return this.clear(); const r = this.rope[0]; for (let i = 0; i < N; i++) r.P[i].set(-.7 + i * .02, 1.3, 2); r.n = N; for (const q of this.rope) { q.P.forEach((p, i) => p.copy(r.P[i])); q.n = N; this.skin(q); q.m.visible = true; } }
}
