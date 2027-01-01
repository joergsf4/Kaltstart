import * as THREE from 'three/webgpu';
import { Fn, attribute, clamp as sat, float, mix, smoothstep, texture, uv, vec2, vec3, vec4 } from 'three/tsl';
import { clamp, rand } from './util.js';
// Feuer und Qualm: ein Instanznetz mit fester Obergrenze. Jede Flamme ist eine Fläche, deren Umriss aus wanderndem Rauschen
// ausgefranst wird. Die Mischung (eins, eins minus Alpha) lässt den Kern leuchten und den Rauch abdunkeln.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), N = 560, HIDE = new THREE.Matrix4().makeScale(0, 0, 0), Z = V(0, 0, 1), UP = V(0, 1, 0);
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), qi = new THREE.Quaternion(), qz = new THREE.Quaternion(), s = V(), d = V(), c = V();

// Kachelbares Wolkenrauschen, zwei unabhängige Kanäle
function clouds(n = 128) {
  const a = new Uint8Array(n * n * 4), lay = (g, o) => { const r = Float32Array.from({ length: g * g }, Math.random); return (x, y) => { const u = x / n * g, v = y / n * g, i = u | 0, j = v | 0, f = u - i, h = v - j, k = f * f * (3 - 2 * f), l = h * h * (3 - 2 * h), R = (p, t) => r[(p % g) + (t % g) * g]; return ((R(i, j) * (1 - k) + R(i + 1, j) * k) * (1 - l) + (R(i, j + 1) * (1 - k) + R(i + 1, j + 1) * k) * l) * o; }; };
  const ch = [0, 1].map(() => [lay(5, .5), lay(11, .28), lay(23, .15), lay(47, .07)]); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (x + y * n) * 4; ch.forEach((L, k) => { a[i + k] = clamp((L.reduce((t, f) => t + f(x, y), 0) - .5) * 1.75 + .5) * 255; }); a[i + 3] = 255; }
  const t = new THREE.DataTexture(a, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

export class Fire {
  constructor(scene, cam) {
    this.cam = cam; this.i = 0; this.p = Array.from({ length: N }, () => ({ life: 0, on: false, pos: V(), vel: V() })); const g = new THREE.PlaneGeometry(1, 1); this.a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aF', this.a);
    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false }); mat.blending = THREE.CustomBlending; mat.blendSrc = THREE.OneFactor; mat.blendDst = THREE.OneMinusSrcAlphaFactor; mat.blendSrcAlpha = THREE.ZeroFactor; mat.blendDstAlpha = THREE.OneFactor;
    const tex = clouds(); mat.colorNode = Fn(() => {
      const f = attribute('aF', 'vec4'), age = f.x, seed = f.y, heat = f.z, soot = f.w, u = uv(), y = u.y;
      const a = texture(tex, vec2(u.x.mul(.55).add(seed), y.mul(.42).sub(age.mul(.75)).add(seed.mul(7.3)))).r, b = texture(tex, vec2(u.x.mul(1.3).sub(seed.mul(3.1)), y.mul(.95).sub(age.mul(1.6)).add(seed))).g, n = a.mul(.62).add(b.mul(.38));
      // Umriss: unten bauchig, nach oben schmaler, vom Rauschen seitlich verzogen
      const x = u.x.sub(.5).mul(2).add(a.sub(.5).mul(1.25).mul(y.add(.15))), w = mix(float(.92), float(.5), y), r = vec2(x.div(w), y.sub(.43).mul(2.05)).length();
      const body = r.oneMinus().mul(1.5).add(n.sub(.5).mul(2.1)).sub(smoothstep(.25, 1, age).mul(1.05)).add(.1), edge = smoothstep(1, .72, u.x.sub(.5).abs().mul(2)).mul(smoothstep(0, .24, y)).mul(smoothstep(1, .8, y)), k = sat(body, 0, 1).mul(edge).toVar();
      const t = k.mul(heat).mul(age.mul(.55).oneMinus()).toVar(), glow = mix(mix(vec3(.34, .014, .001), vec3(1.55, .25, .01), smoothstep(.08, .45, t)), vec3(3.3, 1.45, .2), smoothstep(.42, 1, t)).toVar(), fire = smoothstep(.02, .22, k).mul(smoothstep(1, .55, age.add(soot.mul(.35)))).mul(smoothstep(0, .12, heat));
      const smoke = smoothstep(.08, .7, k).mul(soot); return vec4(glow.mul(fire).add(vec3(.012, .010, .009).mul(smoke)), sat(fire.mul(mix(float(.42), float(.84), smoothstep(.05, .5, t))).add(smoke.mul(.55)), 0, .93));
    })();
    this.mesh = new THREE.InstancedMesh(g, mat, N); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; for (let i = 0; i < N; i++) this.mesh.setMatrixAt(i, HIDE); scene.add(this.mesh); this.lamp = { k: 0, p: V() };
  }
  // size Breite in m, grow Zuwachs bis zum Ende, tall Höhe zu Breite, heat Glut 0..1.2, soot Rauch 0..1, stop Zeit bis zum Aufprall
  emit(pos, vel, o) { const p = this.p[this.i]; this.i = (this.i + 1) % N; p.pos.copy(pos); p.vel.copy(vel); p.life = p.max = o.life; p.size = o.size; p.grow = o.grow || 0; p.tall = o.tall || 1.5; p.g = o.g ?? -2; p.drag = o.drag ?? 1.5; p.heat = o.heat ?? 1; p.soot = o.soot || 0; p.seed = Math.random(); p.dir = o.dir || 0; p.lean = rand(-.22, .22); p.stop = o.stop ?? 9; p.hit = o.hit || null; p.bone = o.bone || null; if (p.bone) { c.setFromMatrixPosition(p.bone.matrixWorld); p.last = (p.last || V()).copy(c); } }
  // Züngelnde Flamme ab dem Punkt p nach oben; k = Größe
  lick(p, k = 1, o = {}) { const w = rand(.16, .3) * k; this.emit(c.copy(p).clone(), V(rand(-.25, .25), rand(.35, .95) * (.6 + k * .4), rand(-.25, .25)), { life: rand(.3, .6) * (.75 + k * .3), size: w, grow: w * .35, tall: rand(1.7, 2.6), heat: rand(.62, .98), soot: .2, g: -1.6, drag: 1.2, ...o }); }
  soot(p, k = 1, v) { this.emit(p, v || V(rand(-.25, .25), rand(.6, 1.2), rand(-.25, .25)), { life: rand(1.1, 2), size: .22 * k, grow: .75 * k, tall: 1.1, heat: 0, soot: rand(.55, .9), g: -.35, drag: .9 }); }
  // Hellste Brandstelle des Bildes: sie leiht sich das Mündungslicht, wenn gerade keine Waffe blitzt
  shine(p, k) { const w = k / (1 + this.cam.position.distanceToSquared(p) * .05); if (w > this.lamp.k) { this.lamp.k = w; this.lamp.p.copy(p); } }
  light(L, t) { if (this.lamp.k > .02 && L.intensity < 6) { L.position.copy(this.lamp.p); L.intensity = Math.min(13, this.lamp.k * 9) * (.82 + Math.sin(t * 23) * .1 + Math.sin(t * 37.7) * .08); } this.lamp.k = 0; }
  update(dt) {
    let any = 0; const A = this.a.array; qi.copy(this.cam.quaternion).invert(); for (let i = 0; i < N; i++) {
      const p = this.p[i]; if (p.life <= 0) { if (p.on) { p.on = false; this.mesh.setMatrixAt(i, HIDE); any = 1; } continue; } any = 1; p.on = true; p.life -= dt; p.vel.y -= p.g * dt; p.vel.multiplyScalar(Math.exp(-p.drag * dt)); p.pos.addScaledVector(p.vel, dt);
      if (p.bone) { c.setFromMatrixPosition(p.bone.matrixWorld); if (c.distanceToSquared(p.last) < .2) p.pos.addScaledVector(d.subVectors(c, p.last), .8); p.last.copy(c); } // haftet am Knochen und hinkt etwas nach
      if ((p.stop -= dt) < 0) { const h = p.hit; p.stop = 9; p.hit = null; p.life = Math.min(p.life, .12); h?.(p.pos); } if (p.pos.y < .05 && p.vel.y < 0) { p.pos.y = .05; p.vel.y = 0; }
      const k = clamp(1 - p.life / p.max), w = p.size + p.grow * Math.pow(k, .7); let h = w * p.tall, a = p.lean; if (p.dir) { d.copy(p.vel).applyQuaternion(qi); const l = Math.hypot(d.x, d.y); h = w * (p.tall + Math.min(2.2, l * p.dir)); if (l > .3) a = Math.atan2(d.y, d.x) - Math.PI / 2; } else { d.copy(UP).addScaledVector(p.vel, .12).applyQuaternion(qi); a += Math.atan2(d.y, d.x) - Math.PI / 2; }
      c.copy(p.pos); if (!p.dir) c.y += h * .32; const nah = clamp((c.distanceTo(this.cam.position) - .3) / .9, .05); s.set(w * nah, h * nah, 1); // direkt vor den Augen kleiner, sonst sieht man nichts mehr
      this.mesh.setMatrixAt(i, m.compose(c, q.copy(this.cam.quaternion).multiply(qz.setFromAxisAngle(Z, a)), s)); const j = i * 4; A[j] = k; A[j + 1] = p.seed; A[j + 2] = p.heat; A[j + 3] = p.soot;
    } if (any) { this.mesh.instanceMatrix.needsUpdate = true; this.a.needsUpdate = true; }
  }
  clear() { for (const p of this.p) p.life = 0; }
}
