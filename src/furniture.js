import * as THREE from 'three/webgpu';
import { clamp } from './util.js';
// Bewegliche Einrichtung. Solange ein Stück unberührt steht, steckt es in den verschmolzenen Netzen des Levels und kostet nichts.
// Beim ersten Stoß wird sein Bereich dort zusammengeklappt und durch ein eigenes Netz mit Starrkörperphysik ersetzt.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), GRAV = 13, MU = .6, VMAX = 15, WMAX = 16;
const a1 = V(), a2 = V(), a3 = V(), a4 = V(), a5 = V(), a6 = V(), qa = new THREE.Quaternion(), ma = new THREE.Matrix4(), a5q = new THREE.Quaternion(), AX = ['x', 'y', 'z'];
const PTS = []; for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (Math.abs(x) + Math.abs(y) + Math.abs(z) > 1) PTS.push([x, y, z]); // Ecken und Kantenmitten

export class Furniture {
  // hooks: ray(o,d,max) nur starre Welt, ceiling(x,z,y), hit(body,p,tempo), screen(b), nav()
  constructor(scene, list, colliders, hooks) {
    Object.assign(this, { scene, colliders, hooks, live: [], contacts: [], nc: 0, ignore: new Set(), pending: [], wait: 0, broke: [], shards: [] }); this.all = [];
    for (const L of list) {
      const inv = L.frame.clone().invert(), box = new THREE.Box3(); for (const r of L.parts) { const p = r.mesh.geometry.attributes.position; for (let i = r.start; i < r.start + r.count; i++) box.expandByPoint(a1.fromBufferAttribute(p, i).applyMatrix4(inv)); }
      for (const s of L.scr) { const p = s.mesh.geometry.attributes.position; for (let i = 0; i < p.count; i += 7) box.expandByPoint(a1.fromBufferAttribute(p, i).applyMatrix4(s.mesh.matrixWorld).applyMatrix4(inv)); }
      const h = box.getSize(V()).multiplyScalar(.5).max(V(.015, .015, .015)), c = box.getCenter(V()).applyMatrix4(L.frame), q0 = new THREE.Quaternion().setFromRotationMatrix(L.frame);
      const b = { id: this.all.length, m: L.m, inv: 1 / L.m, h, r: h.length(), c0: c, q0, p: c.clone(), q: q0.clone(), v: V(), w: V(), ax: [V(), V(), V()], ii: V(3 / (L.m * (h.y * h.y + h.z * h.z)), 3 / (L.m * (h.x * h.x + h.z * h.z)), 3 / (L.m * (h.x * h.x + h.y * h.y))), parts: L.parts, bits: L.bits, hp: 0, scr: L.scr, cols: L.cols, kind: L.kind || L.cols.find(k => k.kind !== 'nav')?.kind || 'plastic', moved: false, awake: false, still: 0, snd: 0, stick: [], ign: new Set(), near: [], sc: null };
      for (const k of b.cols) k.body = b; this.axes(b); b.aabb = this.bounds(b); b.max = b.kind === 'glass' && b.m < 3 ? 7 : Math.min(170, 29 + b.m * 1.75); b.hp = b.max; this.all.push(b);
    } this.full = this.all;
  }
  axes(b) { ma.makeRotationFromQuaternion(b.q); ma.extractBasis(b.ax[0], b.ax[1], b.ax[2]); }
  bounds(b, out = new THREE.Box3()) { const e = a6; for (const k of AX) e[k] = Math.abs(b.ax[0][k]) * b.h.x + Math.abs(b.ax[1][k]) * b.h.y + Math.abs(b.ax[2][k]) * b.h.z; out.min.subVectors(b.p, e); out.max.addVectors(b.p, e); return out; }
  // ---------- Herauslösen und Zurücksetzen ----------
  wake(b) {
    if (b.gone) return; if (b.sc?.on) { b.sc.on = false; this.hooks.nav(); } b.still = 0; const slept = !b.awake; if (slept) { b.awake = true; this.live.push(b); } if (b.moved) { if (slept) this.stir(b); return; } b.moved = true;
    this.build(b);
    for (const r of b.parts) { const p = r.mesh.geometry.attributes.position; p.array.fill(0, r.start * 3, (r.start + r.count) * 3); p.addUpdateRange(r.start * 3, r.count * 3); p.needsUpdate = true; }
    b.p.copy(b.c0); b.q.copy(b.q0); b.v.set(0, 0, 0); b.w.set(0, 0, 0); this.place(b); this.scene.add(b.group); b.group.updateMatrixWorld(true); for (const s of b.scr) b.group.attach(s.mesh); this.hooks.wake?.(b);
    if (b.cols.length) { for (const k of b.cols) k.on = false; this.hooks.nav(); }
    // Was schon ineinander steckt (Stuhl unterm Tisch), stößt sich nicht ab
    b.ign.clear(); for (const k of this.colliders) if (k.on && k.kind !== 'nav' && k.kind !== 'wall' && this.depth(b, k) > .03) b.ign.add(k);
    for (const o of this.live) if (o !== b && o.p.distanceTo(b.p) < o.r + b.r && this.overlap(b, o) > .025) this.ignore.add(this.key(b, o));
    // Was darauf steht, verliert den Halt
    const A = b.aabb; for (const o of this.all) if (!o.moved && Math.abs(o.aabb.min.y - A.max.y) < .08 && ['x', 'z'].every(k => Math.min(A.max[k], o.aabb.max[k]) - Math.max(A.min[k], o.aabb.min[k]) > .25 * Math.min(o.aabb.max[k] - o.aabb.min[k], A.max[k] - A.min[k]))) this.wake(o);
  }
  // Eigenes Netz aus dem Bereich im Levelnetz schneiden
  build(b) { if (b.group) return; b.group = new THREE.Group(); const im = new THREE.Matrix4().compose(b.c0, b.q0, a1.set(1, 1, 1)).invert(); for (const r of b.parts) { const src = r.mesh.geometry.attributes, g = new THREE.BufferGeometry(); for (const k in src) { const n = src[k].itemSize; g.setAttribute(k, new THREE.BufferAttribute(src[k].array.slice(r.start * n, (r.start + r.count) * n), n, src[k].normalized)); } r.save = src.position.array.slice(r.start * 3, (r.start + r.count) * 3); g.applyMatrix4(im); const m = new THREE.Mesh(g, r.mesh.material); m.castShadow = r.mesh.userData.casts; m.receiveShadow = true; b.group.add(m); } }
  // Beim Laden einmal zeigen, was die Gasflasche auf einen Schlag löst: Grafikdaten liegen dann bereit
  demo(on, c, R) { for (const b of this.all) { if (b.moved || b.c0.distanceTo(c) > R) continue; this.build(b); b.group.traverse(o => o.frustumCulled = !on); if (on) { this.place(b); this.scene.add(b.group); } else this.scene.remove(b.group); } }
  // Ruhende Stücke, die an b lehnen oder darauf liegen, wecken
  stir(b) { const A = this.bounds(b, new THREE.Box3()).expandByScalar(.05); for (const o of this.all) if (o !== b && o.moved && !o.awake && A.intersectsBox(this.bounds(o))) this.wake(o); }
  key(a, b) { return Math.min(a.id, b.id) * 1000 + Math.max(a.id, b.id); }
  depth(b, k) { const B = this.bounds(b); return Math.min(B.max.x - k.min.x, k.max.x - B.min.x, B.max.y - k.min.y, k.max.y - B.min.y, B.max.z - k.min.z, k.max.z - B.min.z); }
  overlap(a, b) { const A = this.bounds(a), B = this.bounds(b); return Math.min(A.max.x - B.min.x, B.max.x - A.min.x, A.max.y - B.min.y, B.max.y - A.min.y, A.max.z - B.min.z, B.max.z - A.min.z); }
  reset() {
    for (const s of this.shards) this.sweepUp(s); this.shards = []; this.broke = []; this.all = this.full; for (const b of this.all) { b.gone = false; b.dying = null; b.hp = b.max; for (const s of b.scr) s.mesh.visible = true; }
    for (const b of this.all) { if (!b.moved) continue; b.moved = b.awake = false; for (const r of b.parts) { const p = r.mesh.geometry.attributes.position; p.array.set(r.save, r.start * 3); p.addUpdateRange(r.start * 3, r.count * 3); p.needsUpdate = true; } b.p.copy(b.c0); b.q.copy(b.q0); b.v.set(0, 0, 0); b.w.set(0, 0, 0); this.place(b); b.group.updateMatrixWorld(true); for (const s of b.scr) this.scene.attach(s.mesh); this.scene.remove(b.group); for (const k of b.cols) k.on = true; if (b.sc) b.sc.on = false; b.stick = []; }
    this.live = []; this.pending = []; this.ignore.clear();
  }
  place(b) { this.axes(b); b.group.position.copy(b.p); b.group.quaternion.copy(b.q); if (b.scr.length || b.stick.length) { b.group.updateMatrixWorld(true); for (const s of b.scr) { s.pos.setFromMatrixPosition(s.mesh.matrixWorld); s.dir.set(0, 0, 1).transformDirection(s.mesh.matrixWorld); } b.stick = b.stick.filter(s => s.set.move(s.e, a1.copy(s.p).applyQuaternion(b.q).add(b.p), qa.copy(b.q).multiply(s.q))); } }
  // Aufkleber (Blut, Einschüsse) wandern mit
  glue(b, set, e) { const iq = b.q.clone().invert(); b.stick.push({ set, e, p: e.p.clone().sub(b.p).applyQuaternion(iq), q: iq.multiply(e.q) }); if (b.stick.length > 40) b.stick.shift(); }
  // ---------- Stöße ----------
  // Weltvektor mal inverser Trägheitstensor
  ang(b, v, out) { const x = v.dot(b.ax[0]) * b.ii.x, y = v.dot(b.ax[1]) * b.ii.y, z = v.dot(b.ax[2]) * b.ii.z; return out.set(0, 0, 0).addScaledVector(b.ax[0], x).addScaledVector(b.ax[1], y).addScaledVector(b.ax[2], z); }
  // Impuls J (N·s) an Punkt p, Tempozuwachs begrenzt auf cap
  push(b, p, J, cap = 9, spin = .6) { this.wake(b); const k = Math.min(1, cap * b.m / (J.length() || 1)); b.v.addScaledVector(J, b.inv * k).clampLength(0, VMAX); a1.subVectors(p, b.p); for (const e of AX) a1[e] = clamp(a1[e], -b.r, b.r); a2.crossVectors(a1, J).multiplyScalar(k * spin); b.w.add(this.ang(b, a2, a3)).clampLength(0, WMAX); }
  closest(b, p, out) { a1.subVectors(p, b.p); out.copy(b.p); AX.forEach((k, i) => out.addScaledVector(b.ax[i], clamp(a1.dot(b.ax[i]), -b.h[k], b.h[k]))); return out; }
  // Strahl gegen bewegte Stücke und solche ohne eigene Kollisionsbox
  ray(o, d, max) { let best = null, t = max; for (const b of this.all) { if (!b.moved && b.cols.length) continue; a1.subVectors(b.p, o); const s = a1.dot(d); if (s < -b.r || s > t + b.r || a1.lengthSq() - s * s > b.r * b.r) continue; let t0 = 0, t1 = t, ax = -1, sg = 0; for (let i = 0; i < 3; i++) { const e = a1.dot(b.ax[i]), f = d.dot(b.ax[i]) || 1e-9, h = b.h[AX[i]]; let q = (e - h) / f, r = (e + h) / f, g = -1; if (q > r) { [q, r] = [r, q]; g = 1; } if (q > t0) { t0 = q; ax = i; sg = g; } if (r < t1) t1 = r; if (t0 > t1) break; } if (t0 <= t1 && ax >= 0) { t = t0; best = { t, b, ax, sg }; } } return best && { t, b: best.b, n: best.b.ax[best.ax].clone().multiplyScalar(best.sg), kind: best.b.kind }; }
  // Stücke vor den Füßen: nach Abstand sortiert
  front(p, dir, reach, y0 = .5) { const L = [], q = V(p.x, y0, p.z); for (const b of this.all) { if (b.p.distanceTo(q) > reach + b.r) continue; const c = this.closest(b, q, V()), x = c.x - p.x, z = c.z - p.z, d = Math.hypot(x, z); if (d > reach || c.y > 1.35 || d > .3 && (x * dir.x + z * dir.z) / d < .62) continue; L.push({ b, d, p: c }); } return L.sort((a, b) => a.d - b.d); }
  // Kugel (geschleuderter Körper) rammt Einrichtung; liefert den übertragenen Anteil
  ram(c, r, v, m) { let lost = 0; const sp = v.length(); for (const b of this.all) { if (b.p.distanceToSquared(c) > (r + b.r) ** 2) continue; const q = this.closest(b, c, a4); if (q.distanceToSquared(c) > r * r) continue; a5.subVectors(b.p, c); if (a5.dot(v) < 0 || b.v.dot(v) > sp * sp * .6) continue; const k = m * b.m / (m + b.m) * 1.15; this.push(b, q.clone(), v.clone().multiplyScalar(k).add(V(0, k * sp * .22, 0)), sp * 1.1); lost = Math.max(lost, b.m / (m + b.m)); this.hooks.hit(b, b.p, sp); this.hurt(b, sp * 2.6, a5.copy(v).normalize()); } return lost; }
  blast(C, R, v, see) { for (const b of this.all) { const d = Math.max(.4, b.p.distanceTo(C)); if (d > R || !see(b)) continue; const k = v * (1 - d / R) * (1.25 - Math.min(.75, b.m / 110)); if (k < .8) continue; a4.subVectors(b.p, C).setY(0).normalize().multiplyScalar(k).setY(k * .75); this.push(b, V(b.p.x + (Math.random() - .5) * b.h.x, b.p.y - b.h.y * .7, b.p.z + (Math.random() - .5) * b.h.z), a4.clone().multiplyScalar(b.m), 14, .35); this.hurt(b, 150 * (1 - d / R), a4.normalize()); } }
  // ---------- Bruch ----------
  hurt(b, d, dir) { if (b.gone || b.dying) return; b.hp -= d; if (b.hp > 0) return; b.dying = (dir ? dir.clone() : V()); this.broke.push(b); }
  // In die Einzelteile zerlegen, aus denen das Stück gebaut ist; große Netze am Stück werden entlang zufälliger Zellen zerrissen
  shatter(b) {
    this.wake(b); this.stir(b); b.gone = true; b.awake = false; if (b.sc) b.sc.on = false; this.live = this.live.filter(o => o !== b); this.all = this.all.filter(o => o !== b); this.scene.remove(b.group); for (const s of b.stick) s.set.drop(s.e); b.stick = []; for (const s of b.scr) { if (!s.dead) this.hooks.screen(s); s.mesh.visible = false; } this.hooks.nav();
    const n = clamp(Math.round(3 + b.m / 14), 3, 8), seed = Array.from({ length: n }, () => V((Math.random() * 2 - 1) * b.h.x, (Math.random() * 2 - 1) * b.h.y, (Math.random() * 2 - 1) * b.h.z)), cell = Array.from({ length: n }, () => new Map()), near = p => { let k = 0, m = 1e9; for (let i = 0; i < n; i++) { const d = seed[i].distanceToSquared(p); if (d < m) { m = d; k = i; } } return k; };
    b.parts.forEach((r, c) => { const pos = b.group.children[c].geometry.attributes.position, give = (k, s, l) => { const M = cell[k]; (M.get(c) || M.set(c, []).get(c)).push([s, l]); }, box = new THREE.Box3(); for (const t of b.bits) { if (t.mesh !== r.mesh || t.start < r.start || t.start >= r.start + r.count) continue; const s = t.start - r.start; box.makeEmpty(); for (let i = s; i < s + t.count; i++) box.expandByPoint(a1.fromBufferAttribute(pos, i)); if (t.count > 300 && box.getSize(a2).length() > b.r * .9) for (let i = s; i < s + t.count; i += 3) { a1.fromBufferAttribute(pos, i); a3.fromBufferAttribute(pos, i + 1); a1.add(a3); a3.fromBufferAttribute(pos, i + 2); give(near(a1.add(a3).divideScalar(3)), i, 3); } else give(near(box.getCenter(a1)), s, t.count); } });
    for (const M of cell) { if (!M.size) continue; const g = new THREE.Group(), box = new THREE.Box3(); for (const [c, L] of M) { const src = b.group.children[c], A = src.geometry.attributes, N = L.reduce((s, l) => s + l[1], 0), q = new THREE.BufferGeometry(); for (const k in A) { const w = A[k].itemSize, out = new A[k].array.constructor(N * w); let o = 0; for (const [s, l] of L) { out.set(A[k].array.subarray(s * w, (s + l) * w), o); o += l * w; } q.setAttribute(k, new THREE.BufferAttribute(out, w, A[k].normalized)); } q.computeBoundingBox(); box.union(q.boundingBox); g.add(new THREE.Mesh(q, src.material)); }
      const c = box.getCenter(V()), h = box.getSize(V()).multiplyScalar(.5), big = h.length() > .16; for (const m of g.children) { m.geometry.translate(-c.x, -c.y, -c.z); m.castShadow = big; m.receiveShadow = true; } const o = c.clone().applyQuaternion(b.q); g.position.copy(b.p).add(o); g.quaternion.copy(b.q); this.scene.add(g); const s = 1.6 + Math.random() * 1.8, thin = h.x < h.y ? h.x < h.z ? 'x' : 'z' : h.y < h.z ? 'y' : 'z';
      this.shards.push({ g, h, thin, v: b.v.clone().multiplyScalar(.6).addScaledVector(o.normalize(), s).addScaledVector(b.dying, 1.5 + Math.random() * 2.5).add(V(0, 1 + Math.random() * 1.8, 0)), w: V(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(14), t: 0, life: 7 + Math.random() * 4, still: 0 }); }
    while (this.shards.length > 44) this.sweepUp(this.shards.shift()); this.hooks.broken(b);
  }
  sweepUp(s) { this.scene.remove(s.g); for (const m of s.g.children) m.geometry.dispose(); }
  // Trümmer: fallen, legen sich flach und versinken nach einigen Sekunden; sie halten niemanden auf
  debris(dt) {
    this.shards = this.shards.filter(s => {
      s.t += dt; const p = s.g.position, q = s.g.quaternion; if (s.t > s.life) { p.y -= dt * Math.max(.12, s.h[s.thin] * 2.4); if (s.t < s.life + 1.2) return true; this.sweepUp(s); return false; } if (s.still > .4) return true;
      s.v.y -= GRAV * dt; const l = s.v.length() * dt; if (l > .04) { const w = this.hooks.ray(p, a1.copy(s.v).normalize(), l + .03); if (w) { const vn = s.v.dot(w.n); if (vn < 0) s.v.addScaledVector(w.n, -1.3 * vn).multiplyScalar(.7); } } p.addScaledVector(s.v, dt); const a = s.w.length() * dt; if (a > 1e-4) q.premultiply(qa.setFromAxisAngle(a2.copy(s.w).normalize(), a));
      ma.makeRotationFromQuaternion(q); ma.extractBasis(a1, a2, a3); const e = Math.abs(a1.y) * s.h.x + Math.abs(a2.y) * s.h.y + Math.abs(a3.y) * s.h.z; if (p.y < e) { p.y = e; if (s.v.y < -1.6 && !s.hit) { s.hit = true; this.hooks.clack(p); } s.v.y = Math.max(0, s.v.y * -.22); s.v.x *= .8; s.v.z *= .8; s.w.multiplyScalar(.7); const up = s.thin === 'x' ? a1 : s.thin === 'y' ? a2 : a3; a4.set(0, up.y < 0 ? -1 : 1, 0); q.premultiply(qa.setFromUnitVectors(up, a4).slerp(a5q, Math.exp(-9 * dt))).normalize(); s.still = s.v.lengthSq() < .06 && Math.abs(up.y) > .995 ? s.still + dt : 0; } return true;
    });
  }
  // ---------- Simulation ----------
  contact(a, o, x, y, z, nx, ny, nz, d) { const c = this.contacts[this.nc] ||= { r: V(), s: V(), n: V(), t: V(), f: V() }; this.nc++; c.a = a; c.o = o; c.n.set(nx, ny, nz); c.r.set(x - a.p.x, y - a.p.y, z - a.p.z); if (o) c.s.set(x - o.p.x, y - o.p.y, z - o.p.z); c.d = d; c.j = 0; c.f.set(0, 0, 0); const vn = this.rel(c, a1).dot(c.n); c.e = vn < -1.2 ? -vn * .22 : 0; c.k = 1 / this.eff(c, c.n); if (vn < -1.3) this.bang(a, o, -vn, x, y, z); return vn; }
  bang(a, o, sp, x, y, z) { if (a.snd > 0) return; a.snd = .13; a1.set(x, y, z); this.hooks.hit(a, a1, sp); if (sp > 3.6) for (const s of a.scr) if (!s.dead) this.hooks.screen(s); }
  rel(c, out) { out.crossVectors(c.a.w, c.r).add(c.a.v); if (c.o?.awake) out.sub(a2.crossVectors(c.o.w, c.s)).sub(c.o.v); return out; }
  eff(c, n) { let k = c.a.inv + this.ang(c.a, a2.crossVectors(c.r, n), a3).cross(c.r).dot(n); if (c.o?.awake) k += c.o.inv + this.ang(c.o, a2.crossVectors(c.s, n), a3).cross(c.s).dot(n); return k; }
  impulse(c, n, j) { c.a.v.addScaledVector(n, j * c.a.inv); c.a.w.addScaledVector(this.ang(c.a, a2.crossVectors(c.r, n), a3), j); if (c.o?.awake) { c.o.v.addScaledVector(n, -j * c.o.inv); c.o.w.addScaledVector(this.ang(c.o, a2.crossVectors(c.s, n), a3), -j); } }
  // Punkte gegen einen achsparallelen Kasten; die Seite bestimmt der Schwerpunkt, damit nichts durch dünne Wände rutscht
  versusBox(b, k) {
    let hit = false; for (const s of PTS) { a5.copy(b.p).addScaledVector(b.ax[0], s[0] * b.h.x).addScaledVector(b.ax[1], s[1] * b.h.y).addScaledVector(b.ax[2], s[2] * b.h.z); const p = a5; if (p.x <= k.min.x || p.x >= k.max.x || p.y <= k.min.y || p.y >= k.max.y || p.z <= k.min.z || p.z >= k.max.z) continue; let bd = 1e9, ax = null, sg = 0; for (let ps = 0; ps < 2 && !ax; ps++) for (const e of AX) { if (ps || b.p[e] < k.min[e]) { const d = p[e] - k.min[e]; if (d < bd) { bd = d; ax = e; sg = -1; } } if (ps || b.p[e] > k.max[e]) { const d = k.max[e] - p[e]; if (d < bd) { bd = d; ax = e; sg = 1; } } } hit = true; if (b.ign.has(k)) return true; const vn = this.contact(b, null, p.x, p.y, p.z, ax === 'x' ? sg : 0, ax === 'y' ? sg : 0, ax === 'z' ? sg : 0, bd);
      if (k.body && !k.body.moved && vn < -1.4 && b.m * -vn > k.body.m * .5) { const o = k.body; a4.copy(b.v); this.nc--; this.wake(o); this.ignore.delete(this.key(b, o)); o.v.addScaledVector(a4, Math.min(.6, b.m / (b.m + o.m))); return true; } } if (!hit) b.ign.delete(k); return hit;
  }
  versusBody(a, o) { // Punkte von a im Kasten von o
    let hit = false; const ig = this.ignore.has(this.key(a, o)); a6.subVectors(a.p, o.p); const cx = [a6.dot(o.ax[0]), a6.dot(o.ax[1]), a6.dot(o.ax[2])]; for (const s of PTS) { a5.copy(a.p).addScaledVector(a.ax[0], s[0] * a.h.x).addScaledVector(a.ax[1], s[1] * a.h.y).addScaledVector(a.ax[2], s[2] * a.h.z); a4.subVectors(a5, o.p); let bd = 1e9, ax = -1, sg = 0, inside = true; const L = [0, 0, 0]; for (let i = 0; i < 3; i++) { L[i] = a4.dot(o.ax[i]); if (Math.abs(L[i]) >= o.h[AX[i]]) { inside = false; break; } } if (!inside) continue; hit = true; if (ig) return true; for (let ps = 0; ps < 2 && ax < 0; ps++) for (let i = 0; i < 3; i++) if (ps || Math.abs(cx[i]) > o.h[AX[i]]) { const g = Math.sign(ps ? L[i] : cx[i]) || 1, d = o.h[AX[i]] - g * L[i]; if (d < bd) { bd = d; ax = i; sg = g; } }
      const n = o.ax[ax], vn = this.contact(a, o, a5.x, a5.y, a5.z, n.x * sg, n.y * sg, n.z * sg, bd); if (!o.awake && vn < -1.2 && a.m * -vn > o.m * .4) this.wake(o); } return hit;
  }
  step(h) {
    const L = this.live.slice(); this.nc = 0; for (const b of L) { b.v.y -= GRAV * h; b.v.multiplyScalar(1 - .12 * h); b.w.multiplyScalar(1 - .9 * h); }
    for (const b of L) {
      for (const s of PTS) { const y = b.p.y + b.ax[0].y * s[0] * b.h.x + b.ax[1].y * s[1] * b.h.y + b.ax[2].y * s[2] * b.h.z; if (y > 0 && y < 2.8) continue; a5.copy(b.p).addScaledVector(b.ax[0], s[0] * b.h.x).addScaledVector(b.ax[1], s[1] * b.h.y).addScaledVector(b.ax[2], s[2] * b.h.z); if (y <= 0) this.contact(b, null, a5.x, y, a5.z, 0, 1, 0, -y); else if (this.hooks.ceiling(b.p.x, b.p.z)) this.contact(b, null, a5.x, y, a5.z, 0, -1, 0, y - 2.8); }
      for (const k of b.near) if (k.on) this.versusBox(b, k);
      for (const o of this.all) { if (o === b || !o.moved || o.awake && o.id < b.id || o.p.distanceToSquared(b.p) > (o.r + b.r) ** 2) continue; const x = this.versusBody(b, o), y = this.versusBody(o, b); if (!x && !y) this.ignore.delete(this.key(b, o)); }
    }
    for (let it = 0; it < 6; it++) for (let i = 0; i < this.nc; i++) {
      const c = this.contacts[i]; if (!c.a.awake && !c.o?.awake) continue; const vn = this.rel(c, a1).dot(c.n), bias = Math.min(.9, Math.max(0, c.d - .004) * 12); let j = (c.e + bias - vn) * c.k; const J = Math.max(0, c.j + j); j = J - c.j; c.j = J; if (j) this.impulse(c, c.n, j);
      this.rel(c, a1); a1.addScaledVector(c.n, -a1.dot(c.n)); const vt = a1.length(); if (vt < 1e-4) continue; c.t.copy(a1).divideScalar(vt); const jt = -vt / this.eff(c, c.t); a4.copy(c.f).addScaledVector(c.t, jt); a4.clampLength(0, MU * c.j); a5.subVectors(a4, c.f); c.f.copy(a4); const l = a5.length(); if (l > 1e-7) this.impulse(c, a5.divideScalar(l).clone(), l);
    }
    for (const b of L) {
      if (!b.awake) continue; b.v.clampLength(0, VMAX); b.w.clampLength(0, WMAX); const l = b.v.length() * h; if (l > .015) { a4.copy(b.v).normalize(); const w = this.hooks.ray(b.p, a4, l + .02, b); if (w) { const vn = b.v.dot(w.n); if (vn < 0) b.v.addScaledVector(w.n, -1.25 * vn); } }
      b.p.addScaledVector(b.v, h); qa.set(b.w.x * h / 2, b.w.y * h / 2, b.w.z * h / 2, 0).multiply(b.q); b.q.set(b.q.x + qa.x, b.q.y + qa.y, b.q.z + qa.z, b.q.w + qa.w).normalize(); this.axes(b);
    }
  }
  update(dt) {
    if (dt > 0) { const b = this.broke.shift(); if (b) this.shatter(b); this.debris(dt); }
    if (this.live.length && dt > 0) {
      let mx = 0; for (const b of this.live) { mx = Math.max(mx, b.v.length() + b.w.length() * Math.min(.5, b.r) * .5); b.snd -= dt; const B = this.bounds(b).expandByScalar(.12 + b.v.length() * dt); b.near = this.colliders.filter(k => k.on && k.kind !== 'nav' && k.min.x < B.max.x && k.max.x > B.min.x && k.min.y < B.max.y && k.max.y > B.min.y && k.min.z < B.max.z && k.max.z > B.min.z); }
      const n = clamp(Math.ceil(mx * dt / .045), 2, 6); for (let i = 0; i < n; i++) this.step(dt / n);
      for (const b of this.live) { this.place(b); b.still = b.v.lengthSq() < .02 && b.w.lengthSq() < .06 ? b.still + dt : 0; if (!isFinite(b.p.x + b.q.x + b.v.x) || b.p.y < -2) { b.p.copy(b.c0); b.q.copy(b.q0); b.v.set(0, 0, 0); b.w.set(0, 0, 0); this.place(b); b.still = 1; } if (b.still > .45) { b.awake = false; b.v.set(0, 0, 0); b.w.set(0, 0, 0); this.pending.push(b); } }
      this.live = this.live.filter(b => b.awake);
    }
    // Liegt ein großes Stück wieder still, wird es zum festen Hindernis, sofern kein Weg verloren geht
    if ((this.wait -= dt) < 0 && this.pending.length) { this.wait = .25; const b = this.pending.shift(); if (!b.awake && b.moved && !b.gone) { const B = this.bounds(b); if (B.max.y > .42 && b.m > 6) { b.sc ||= (k => (this.colliders.push(k), k))({ min: V(), max: V(), on: false, kind: 'nav', body: b }); b.sc.min.copy(B.min); b.sc.max.copy(B.max); if (this.hooks.settle(b.sc) === 'later') this.pending.push(b); } } }
  }
  release() { for (const b of this.all) if (b.sc?.on) { b.sc.on = false; this.pending.push(b); } this.hooks.nav(); }
}
