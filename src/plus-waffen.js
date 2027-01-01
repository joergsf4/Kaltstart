import * as THREE from 'three/webgpu';
import { M } from './textures.js';
import { kit } from './weapon.js';
import { fuseAll } from './fuse.js';
import { ORDER, NAMES } from './arsenal.js';
import { rainy } from './fx.js';
import { sfx } from './audio.js';
import { clamp, damp, lerp, rand } from './util.js';
// Die zwei Waffen aus New Game +. Sie hängen als arms.extra im Arsenal und benutzen Rückstoß, Zielen und Hände der Pumpflinte mit
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, UP = V(0, 1, 0);
NAMES.mg = 'Nadeldrucker 24'; NAMES.flame = 'Lötlampe XXL';
export const EXTRA = ['mg', 'flame'];
const HOT = () => new THREE.MeshStandardMaterial({ color: 0x3a3a3e, metalness: .9, roughness: .34, emissive: 0xff3206, emissiveIntensity: 0 });

// Lauf in -z, Visierlinie wie bei der Pumpflinte auf y = .062
function mgModel(g) {
  const { add, rb, cy } = kit(g), hot = HOT();
  add(rb(.054, .076, .3, .008), M.gun, 0, .006, -.13); add(rb(.05, .02, .24, .006), M.blackmatte, 0, .05, -.12); add(rb(.058, .012, .29, .004), M.blackmatte, 0, -.03, -.13); add(rb(.012, .014, .05, .004), M.chrome, .034, .02, -.1);
  for (let i = 0; i < 7; i++) add(rb(.0555, .03, .0024, .0008), M.dark, 0, .012, -.03 - i * .007);
  // Lauf glüht im Mantel, der Mantel hat Schlitze aus Ringen und Stegen
  const barrel = add(cy(.0105, .0105, .44), hot, 0, .021, -.5, PI / 2); barrel.name = 'hot'; for (let i = 0; i < 12; i++) add(new THREE.TorusGeometry(.0205, .0034, 8, 24), M.gun, 0, .021, -.305 - i * .031); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; add(rb(.006, .006, .35, .002), M.gun, Math.cos(a) * .0205, .021 + Math.sin(a) * .0205, -.475); }
  add(cy(.0165, .0135, .07), M.gun, 0, .021, -.735, PI / 2); for (const s of [-1, 1]) add(rb(.004, .012, .04, .001), M.dark, s * .0155, .021, -.735); add(rb(.004, .032, .01, .001), M.gun, 0, .05, -.67); add(new THREE.TorusGeometry(.011, .0014, 8, 20), M.gun, 0, .062, -.67);
  for (const x of [-.011, .011]) add(rb(.0035, .012, .006, .001), M.gun, x, .063, -.03);
  // Tragegriff, Zweibein, Handschutz
  add(rb(.012, .012, .12, .005), M.black, .062, .036, -.2); for (const z of [-.145, -.255]) add(rb(.04, .01, .01, .003), M.gun, .042, .036, z); for (const s of [-1, 1]) add(cy(.005, .005, .22), M.gun, s * .016, -.012, -.6, PI / 2 + .06); add(rb(.044, .03, .2, .01), M.black, 0, -.014, -.4);
  // Schaft, Griff, Abzug
  add(rb(.032, .05, .2, .012), M.black, 0, -.012, .11, .1); add(rb(.042, .115, .03, .01), M.blackmatte, 0, -.04, .215); add(rb(.034, .1, .042, .012), M.black, 0, -.075, .012, .3); { const t = new THREE.TorusGeometry(.021, .0028, 8, 24, PI); add(t, M.gun, 0, -.034, -.045, PI, PI / 2); }
  // Gurtkasten links, der Gurt läuft in den Deckel
  add(rb(.085, .11, .12, .008), M.green, -.075, -.075, -.14); add(rb(.09, .012, .125, .004), M.blackmatte, -.075, -.017, -.14); add(rb(.05, .035, .002, .001), M.yellow, -.075, -.075, -.0795);
  for (let i = 0; i < 8; i++) { const k = i / 7, x = lerp(-.082, -.024, k), y = lerp(-.01, .038, Math.sin(k * PI / 2)); add(cy(.0062, .0062, .05, 12), M.brass, x, y, -.14, PI / 2); add(cy(.0062, .0015, .018, 12), M.chrome, x, y, -.174, -PI / 2); }
  return hot;
}
function flameModel(g) {
  const { add, rb, cy } = kit(g), hot = HOT(), tube = (m, r, p) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map(q => V(...q))), 32, r, 10), m, 0, 0, 0);
  add(cy(.012, .014, .5), M.steel, 0, .021, -.42, PI / 2); const tip = add(cy(.026, .017, .13), hot, 0, .021, -.72, PI / 2); tip.name = 'hot'; add(new THREE.TorusGeometry(.026, .003, 8, 28), M.brass, 0, .021, -.785); for (let i = 0; i < 5; i++) add(new THREE.TorusGeometry(.0185, .0025, 8, 24), M.brass, 0, .021, -.62 + i * .012);
  add(rb(.05, .06, .2, .012), M.blue, 0, .004, -.1); add(cy(.015, .015, .012, 20), M.brass, .031, .012, -.09, 0, 0, PI / 2); for (let i = 0; i < 6; i++) add(rb(.004, .034, .006, .001), M.brass, .04, .012, -.09, i * PI / 6);
  // Zwei Kartuschen unterm Rohr, Manometer, Schlauch
  for (const s of [-1, 1]) { add(cy(.031, .031, .2, 28), M.orange, s * .034 - .02, -.062, -.24, PI / 2); add(new THREE.SphereGeometry(.031, 20, 12), M.orange, s * .034 - .02, -.062, -.34); add(cy(.012, .014, .03), M.brass, s * .034 - .02, -.062, -.13, PI / 2); } add(rb(.075, .012, .02, .004), M.steel, -.02, -.03, -.2);
  tube(M.black, .007, [[-.054, -.062, -.115], [-.075, -.05, -.06], [-.05, .0, -.03], [-.02, .01, -.05]]); tube(M.brass, .0035, [[.016, .03, -.2], [.024, .05, -.4], [.018, .045, -.64], [.012, .036, -.7]]);
  add(cy(.019, .019, .01, 24), M.white, -.012, .05, -.14, PI / 2 - .5); add(rb(.002, .013, .002, .0005), M.red, -.009, .054, -.1345, -.5, 0, .6); add(rb(.044, .03, .1, .01), M.black, 0, -.012, -.41);
  add(rb(.034, .1, .042, .012), M.black, 0, -.075, .012, .3); add(rb(.03, .036, .16, .012), M.black, 0, -.004, .08); add(rb(.036, .09, .022, .008), M.blackmatte, 0, -.026, .165); { const t = new THREE.TorusGeometry(.021, .0028, 8, 24, PI); add(t, M.brass, 0, -.034, -.045, PI, PI / 2); }
  return hot;
}
export function plusModel(id) { const g = new THREE.Group(); (id === 'mg' ? mgModel : flameModel)(g); g.traverse(o => { o.castShadow = o.receiveShadow = true; }); return fuseAll(g); }

class Extra {
  constructor(K, id, model, max) {
    this.K = K; this.id = id; this.max = max; this.firearm = true; const { gun, arms, camera } = K, g = this.g = new THREE.Group(), { add, arm } = kit(g); g.visible = false; g.userData.id = id; model(g);
    add(gun.geo.right.clone(), M.leather, 0, 0, 0); arm([.07, -.122, .135], [.11, -.19, .25], [.16, -.28, .42], g); add(gun.geo.left.clone(), M.leather, 0, -.004, 0); arm([-.088, -.107, -.285], [-.17, -.2, -.12], [-.26, -.33, .12], g);
    fuseAll(g); camera.add(g); arms.g[id] = g; const w = arms.blood[id] = { b: 0 }; g.traverse(o => { o.userData.w = w; }); K.dressGun(g, K.scene.environment); g.traverse(o => { if (o.name === 'hot') this.hot = o.material; }); this.reset();
  }
  reset() { this.count = 0; this.cd = 0; this.heat = 0; this.on = 0; }
  give(n) { const { arms } = this.K, first = !arms.own[this.id]; arms.own[this.id] = true; this.count = Math.min(this.max, this.count + n); if (first) arms.select(this.id); return first; }
  bar() { return `<u><b style="width:${this.count / this.max * 100}%"></b></u>`; }
  get ready() { const { gun, arms } = this.K; return gun.draw <= .4 && !arms.want; }
  empty() { this.cd = .35; sfx.dry(); const { arms, mouse, feed } = this.K; mouse.l = false; feed(this.id === 'mg' ? 'Gurt leer' : 'Kartuschen leer'); arms.select(arms.own[arms.last] && !arms.extra[arms.last] ? arms.last : 'pump'); }
}
export class MG extends Extra {
  constructor(K) { super(K, 'mg', mgModel, 250); this.flash = K.gun.flash.clone(); this.flash.position.set(0, .021, -.82); this.flash.visible = false; this.g.add(this.flash); this.fl = 0; this.n = 0; this.burst = 0; }
  hud() { return `${this.count}<small>Schuss</small>`; }
  fire() {
    if (!this.ready) return; this.on = .12; if (this.cd > 0) return; if (this.count <= 0) return this.empty(); const { K } = this, { gun, P, fx, camera, lights } = K; this.count--; const late = Math.min(.016, -this.cd); this.cd += .095; this.n++; this.burst++; this.heat = Math.min(1, this.heat + .021);
    gun.kv += 10.5; gun.rk = rand(-1, 1); P.kp += .0105; P.ky += rand(-.008, .008); P.kr += rand(-.007, .007); P.pitch = Math.min(1.45, P.pitch + .0016); P.fk = Math.max(P.fk, 2.5); K.trauma = Math.max(K.trauma, this.burst < 2 ? .42 : .33); const fw = camera.getWorldDirection(V()); P.vel.addScaledVector(fw.clone().setY(0).normalize(), -.32); sfx.mg(.017 - late, this.burst < 2 ? 1.25 : 1);
    this.fl = .035; this.flash.visible = true; this.flash.rotation.z = rand(6); this.flash.scale.setScalar(rand(.85, 1.45)); const mz = this.flash.getWorldPosition(V()); lights.muzzle.position.copy(mz).addScaledVector(fw, .25); lights.muzzle.intensity = 48; if (this.n % 3 === 0) fx.smoke(mz, fw, 1, .04, .045);
    { const r = V(1, 0, 0).applyQuaternion(camera.quaternion), p = this.g.localToWorld(V(.035, .02, -.12)); fx.drops.emit(p, r.multiplyScalar(rand(1.6, 2.6)).add(V(rand(-.3, .3), rand(1, 2), rand(-.3, .3))), { life: 1.3, size: .011, color: [.5, .33, .09], stretch: .35 }); if (this.n % 4 === 0) sfx.casing(P.pos); }
    this.shot(mz);
  }
  // Ein Geschoss: durchschlägt die erste Figur und trifft mit halber Wucht, was dahinter steht
  shot(mz) {
    const { K } = this, { fx, gibs, furn, camera, zombies } = K, org = V(), dir = V(); K.aim(); camera.getWorldPosition(org); const s = (.008 + this.heat * .016) * lerp(1, .5, K.gun.ads), a = rand(6.28), r = Math.sqrt(Math.random()) * s; dir.set(Math.cos(a) * r, Math.sin(a) * r, -1).applyQuaternion(camera.quaternion).normalize();
    const w = K.hitWorld(org, dir), L = []; for (const z of zombies) { if (z.state === 'off') continue; const h = z.ray(org, dir, w.t); if (h) L.push(h); } L.sort((p, q) => p.t - q.t); let end = w.t, mark = null;
    for (const [i, h] of L.slice(0, 2).entries()) { const p = org.clone().addScaledVector(dir, h.t), d = 7.6 * clamp(1.15 - h.t * .02, .6, 1) * (i ? .5 : 1); fx.gore(p, dir, 8, 1.2); fx.spray(p, dir, 2, { cone: .3 }); if (h.t < 1.5 && Math.random() < .4) K.screenBlood(1); mark = K.applyHits(h.z, [0, 1, 2].map(k => ({ bone: h.bone, part: h.part, p, dir: dir.clone(), d, nw: k > 0 })), { how: ' · durchsiebt' }) || mark; if (h.z.plates?.on) { end = h.t; break; } }
    if (end < 30) { const n = Math.min(3, end / 3 | 0); for (let i = 0; i < n; i++) fx.glow.emit(mz.clone().addScaledVector(dir, end * i / 3), dir.clone().multiplyScalar(70), { life: .05, size: .016, g: 0, color: [6, 3.2, .9], stretch: .3 }); }
    if (end === w.t && w.n) { const p = org.clone().addScaledVector(dir, w.t); K.wall(w, p, dir, 9, 34); } K.hitMark(mark);
  }
  update(o, dt) { const { gun, arms } = this.K; o.position.copy(gun.g.position); o.rotation.copy(gun.g.rotation); o.position.x += .012 * (1 - gun.ads); o.position.y -= .008 * gun.ads; o.position.z -= .13 * gun.ads; this.g.position.z += rand(-.002, .002) * (this.on > 0 ? 1 : 0); arms.slow = this.on > 0 ? .6 : .94; }
  tick(dt) { this.cd = this.cd > 0 ? this.cd - dt : 0; this.on -= dt; if (this.burst && this.on < .07) { sfx.mgTail(Math.min(1, .45 + this.burst * .08)); this.burst = 0; } if ((this.fl -= dt) <= 0) this.flash.visible = false; this.heat = Math.max(0, this.heat - dt * (this.on > 0 ? 0 : .2)); this.hot.emissiveIntensity = Math.pow(this.heat, 2) * 5; if (this.heat > .75 && Math.random() < dt * 9 && this.g.visible) this.K.fx.smoke(this.g.localToWorld(V(0, .05, -.55)), V(0, .5, 0), 1, .03, .04); }
}
export class Flame extends Extra {
  constructor(K) { super(K, 'flame', flameModel, 100); this.firearm = false; this.run = 0; this.t = 0; this.fires = []; }
  reset() { super.reset(); this.run = 0; this.t = 0; this.fires = []; sfx.burner(0); }
  hud() { return `${Math.ceil(this.count)}<small>% Gas</small>`; }
  fire() { if (!this.ready || this.cd > 0) return; if (this.count <= 0) return this.empty(); if (this.on <= 0) { // Zündstoß: ein Feuerball aus der Düse, der die Waffe nach hinten drückt
      const { K } = this, mz = this.g.localToWorld(V(0, .021, -.84)), fw = K.camera.getWorldDirection(V()); sfx.whump(); K.gun.kv += 9; K.P.kp += .02; K.P.fk = Math.max(K.P.fk, 3.5); K.trauma = Math.max(K.trauma, .5); for (let i = 0; i < 12; i++) K.fx.fire.emit(mz.clone().addScaledVector(fw, rand(.1, .5)), fw.clone().multiplyScalar(rand(3, 9)).add(V(rand(-1.4, 1.4), rand(-.8, 1.8), rand(-1.4, 1.4))), { life: rand(.25, .5), size: .12, grow: rand(.4, .8), tall: 1.2, heat: 1.15, soot: .4, drag: 4 }); } this.on = .1; }
  update(o, dt) { const { gun, arms } = this.K; o.position.copy(gun.g.position); o.rotation.copy(gun.g.rotation); const v = this.run * .0042; o.position.x += rand(-v, v); o.position.y += rand(-v, v); o.position.z += this.run * .022 + rand(-v, v); o.rotation.z += rand(-v, v) * 1.4; arms.slow = this.on > 0 ? .8 : 1; }
  // Brandstelle an Boden, Wand oder Möbel; n zeigt von der Fläche weg
  spot(p, n, b) { const wall = Math.abs(n.y) < .5; if (this.fires.some(f => f.p.distanceToSquared(p) < .14)) return; const wet = rainy(p.x, p.z); this.fires.push({ p: p.clone().addScaledVector(n, .05), n: n.clone(), wall, t: wall ? rand(1.6, 2.6) : wet ? rand(3, 4) : rand(4, 5.5), b, s: rand(.75, 1.25) }); if (!b) this.K.fx.holes.put(p, n, rand(.7, 1.25)); if (this.fires.length > 22) this.fires.shift(); }
  // Ein Tropfen Brennstoff: fliegt bis zur nächsten Fläche und platzt dort zu einer Feuerwalze auf
  squirt(mz, fw, o) {
    const { K } = this, { P, fx } = K, F = fx.fire, c = .05, v = fw.clone().add(V(rand(-c, c), rand(-c, c), rand(-c, c))).normalize(), sp = rand(12, 15.5), life = rand(.5, .8), w = K.hitWorld(o, v, 8), far = w.n ? Math.max(.05, w.t - .8) : 99, drag = 1.05, x = far * drag / sp, stop = x < .98 ? -Math.log(1 - x) / drag : 9;
    F.emit(mz.clone().addScaledVector(v, rand(.3)), v.multiplyScalar(sp).addScaledVector(P.vel, .5), { life, size: .08, grow: rand(1, 1.75), tall: 1.3, dir: .035, heat: rand(.8, 1.2), soot: rand(.25, .7), g: rand(-1.2, 1.8), drag, stop, hit: q => {
      const n = w.n; for (let i = 0; i < 2; i++) { const t = V(rand(-1, 1), rand(-1, 1), rand(-1, 1)); t.addScaledVector(n, -t.dot(n)).normalize().multiplyScalar(rand(1, 4)).addScaledVector(n, rand(.3, 1.4)); F.emit(q.clone().addScaledVector(n, .08), t, { life: rand(.3, .6), size: .3, grow: rand(.4, .8), tall: 1.3, heat: rand(.85, 1.1), soot: .6, g: -3, drag: 3 }); }
      if (Math.random() < .22) this.spot(q, n, w.b); if (Math.random() < .12) fx.sparks(q, n, 2, [7, 2.4, .4]); } });
  }
  tick(dt) {
    const { K } = this, { fx, P, camera, lights, zombies, tank, furn } = K, F = fx.fire, held = K.arms.cur === 'flame' && K.state === 'play'; this.cd = Math.max(0, this.cd - dt); const was = this.on > 0; this.on -= dt; const on = this.on > 0 && held; this.run = damp(this.run, on ? 1 : 0, on ? 14 : 9, dt); this.heat = damp(this.heat, on ? 1 : 0, on ? .8 : .35, dt); this.hot.emissiveIntensity = this.heat * 4; sfx.burner(on ? 1 : held && this.g.visible && this.count > 0 ? .12 : 0);
    const mz = this.g.localToWorld(V(0, .021, -.84)), fw = camera.getWorldDirection(V()); if (held && this.g.visible && this.count > 0 && !on && Math.random() < dt * 40) fx.glow.emit(this.g.localToWorld(V(rand(-.006, .006), .021, -.8)), V(0, .25, 0), { life: .16, size: .022, g: -.5, color: [.5, .9, 3] });
    if (was && !on) { sfx.puff(); this.after = .45; } if (!held) this.after = 0; // Nachflamme: Was noch im Rohr ist, verpufft
    if (!on && (this.after -= dt) > 0 && Math.random() < dt * 45) F.emit(mz.clone(), fw.clone().multiplyScalar(rand(1, 4) * this.after * 2).add(V(0, .4, 0)), { life: rand(.2, .4), size: .07, grow: .22, tall: 1.5, heat: .9, soot: .6, drag: 3 });
    if (on) {
      this.count = Math.max(0, this.count - dt * 6.2); const wet = rainy(P.pos.x, P.pos.z), R = wet ? 6.2 : 6.8, o = camera.getWorldPosition(V()); K.trauma = Math.max(K.trauma, .27); P.vel.addScaledVector(fw.clone().setY(0).normalize(), -dt * 7.5); P.kp += rand(-.0016, .0022); P.kr += rand(-.002, .002);
      for (let i = 0, n = dt * 88 + Math.random() | 0; i < n; i++) this.squirt(mz, fw, o);
      for (let i = 0, n = dt * 60 + Math.random() | 0; i < n; i++) fx.glow.emit(mz.clone().addScaledVector(fw, rand(.16)), fw.clone().multiplyScalar(9).addScaledVector(P.vel, 1), { life: rand(.03, .07), size: rand(.03, .055), g: 0, color: [.7, 1.5, 4.5], stretch: .06 });
      if (Math.random() < dt * 9) F.soot(mz.clone().addScaledVector(fw, rand(3, 5.5)), 1.3); if (Math.random() < dt * 26) fx.glow.emit(mz.clone().addScaledVector(fw, rand(.6, 3)), fw.clone().multiplyScalar(rand(3, 9)).add(V(rand(-1, 1), rand(-1, 2), rand(-1, 1))), { life: rand(.5, 1.1), size: .014, g: 6, drag: .6, color: [8, 2.8, .4], stretch: .1 });
      lights.muzzle.position.copy(mz).addScaledVector(fw, 1.7); lights.muzzle.intensity = Math.max(lights.muzzle.intensity, 12 + rand(-3.5, 3.5));
      if ((this.t -= dt) < 0) { this.t = .08; const w = K.hitWorld(o, fw, R);
        for (const z of zombies) { if (z.state === 'off') continue; const q = (z.P ? z.P[2] : z.pos).clone(); if (!z.P) q.y = z.state === 'crawl' ? .35 : 1.1; const x = q.clone().sub(o), d = x.length(); if (d > R || d > .7 && x.dot(fw) / d < 1 - .5 * (.66 / Math.max(.8, d)) ** 2 - .004 || !K.clearSight(o, q)) continue; this.scorch(z, .08, d / R, fw, wet, clamp(o.y + fw.y * d, .2, 1.8)); }
        if (w.n && w.c === tank.col && tank.col.on) K.puncture(o.clone().addScaledVector(fw, w.t), fw, 1); if (w.b) furn.hurt(w.b, 3.2, fw); if (w.car) K.autos.scorch(w, o.clone().addScaledVector(fw, w.t), .08);
        // Wer über den Boden streicht, lässt auch ohne Treffer eine brennende Spur
        if (!w.n && Math.random() < .35) { const e = o.clone().addScaledVector(fw, R - .3).setY(.012); if (K.clearSight(o, e.clone().setY(.4))) this.spot(e, UP); } }
    }
    for (const f of this.fires) { f.t -= dt; const k = clamp(f.t / 1.4, .25, 1) * f.s; if (Math.random() < dt * (f.wall ? 11 : 15)) { const r = f.wall ? .16 : .24, q = V(f.p.x + rand(-r, r) * (1 - Math.abs(f.n.x)), f.p.y + (f.wall ? rand(-r, r) : 0), f.p.z + rand(-r, r) * (1 - Math.abs(f.n.z))); F.lick(q, 1.35 * k, { soot: .3 }); } if (Math.random() < dt * 1.3 * k) F.soot(f.p.clone().setY(f.p.y + .5), .9); if (rainy(f.p.x, f.p.z) && Math.random() < dt * 5) fx.smoke(f.p.clone(), UP, 1, .1, .05); F.shine(V(f.p.x, f.p.y + .4, f.p.z), .6 * k);
      if (!f.wall) for (const z of zombies) if (z.mobile && !z.type.boss && !(z.blaze > 0) && Math.hypot(z.pos.x - f.p.x, z.pos.z - f.p.z) < .5) { z.burn = Math.max(z.burn, .8); if ((z.hot += dt * 1.1) > .4) K.ignite(z, 1, .2); } } this.fires = this.fires.filter(f => f.t > 0);
  }
  scorch(z, dt, far, fw, wet, y) {
    const { K } = this, k = (1.1 - far * .45) * (wet ? .85 : 1), boss = z.type.boss; z.fuel = true; if (!z.burn || z.burn <= 0) z.litY = y; z.burn = Math.max(z.burn, (boss ? 1.1 : z.alive ? 3.2 : 5) * k); if (!z.alive) return; if (z.plates?.on) for (const p of z.plates.L) p.hp -= 22 * dt; K.hitMark('#ffb03a');
    if (z.blaze > 0) { z.blaze += dt * 2.2; return; } // Wer schon brennt, bricht unter dem Strahl früher zusammen
    if (!boss) { z.stagger = Math.max(z.stagger, .45); z.hot += dt * (1 + .35 * k); if (z.hot > .3) K.ignite(z, 0, y); } if (!(z.blaze > 0) && (boss || z.type.id === 'panzer')) z.hp -= (boss ? 62 : 74) * k * dt;
    if (z.hp <= 0) K.kill(z, fw.clone().multiplyScalar(2.5), z.P ? z.P[2].clone() : z.pos.clone().setY(1), false, null, ' · durchgeglüht');
  }
}
export function equip(K) { const a = K.arms; a.extra ||= {}; a.extra.mg = new MG(K); a.extra.flame = new Flame(K); }
export const order = on => { ORDER.length = 4; if (on) ORDER.push(...EXTRA); };
