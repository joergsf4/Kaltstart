import * as THREE from 'three/webgpu';
import { uniform, positionGeometry, mix, float, vec3, materialColor, materialRoughness, materialMetalness } from 'three/tsl';
import { bloodMask } from './rauschen.js';
import { smin, smax, cap, ell, mesh } from './sdf.js';
import { M } from './textures.js';
import { kit } from './weapon.js';
import { fuseAll } from './fuse.js';
import { sfx } from './audio.js';
import { damp, clamp, smooth, rand, lerp } from './util.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI;
export const NAMES = { pump: 'Lötkolben 12', dbl: 'Doppelflinte', axe: 'Feueraxt', saw: 'Kettensäge' }, ORDER = ['pump', 'dbl', 'axe', 'saw'];

// Alles in der Hand wird mit der Zeit blutig; der Pegel hängt an der jeweiligen Waffe
const CLEAN = { b: 0 }, uB = uniform(0).onObjectUpdate(({ object }) => (object.userData.w || CLEAN).b);
export function bloodMat(m) { const p = positionGeometry, k = bloodMask(uB, p.mul(38), p.mul(130), .06); m.colorNode = mix(materialColor, vec3(.095, .003, .005), k.mul(.94)); m.roughnessNode = mix(materialRoughness, float(.13), k); m.metalnessNode = materialMetalness.mul(k.oneMinus()); return m; }

// ---------- Modelle ohne Hände; dieselben liegen auch als Fundstück in der Welt ----------
function axeModel(g) {
  const { add, cy, uvs } = kit(g);
  const stick = mesh((x, y, z) => { const b = Math.sin((z + .5) * 3.4) * .006 - .003, r = .0135 + .005 * smooth(.2, .32, z) + .002 * smooth(-.3, -.45, z); return Math.hypot(x * 1.18, (y - b) * .86) - r + Math.max(0, Math.abs(z + .08) - .4); }, [-.03, -.035, -.51], [.03, .04, .35], .0046); add(uvs(stick, 1), M.stock, 0, 0, 0);
  const head = (x, y, z) => { const u = clamp((.02 - y) / .15), hw = .026 + .05 * u * u + .008 * u, c = z + .452 + .008 * u; const edge = -.128 + c * c * 3.2; const sh = Math.max(Math.abs(c) - hw, edge - y, y - .03); const th = lerp(.0165, .0026, Math.pow(u, .8)); return smax(Math.abs(x) - th, sh, .004); };
  const sp = (x, y, z) => cap(x, y, z + .452, [0, .02, 0], [0, .115, 0], .0145, .002), red = mesh((x, y, z) => smin(Math.max(head(x, y, z), -y - .088), sp(x, y, z), .012), [-.03, -.1, -.54], [.03, .125, -.36], .0036), steel = mesh((x, y, z) => Math.max(head(x, y, z), y + .0875), [-.02, -.145, -.56], [.02, -.08, -.34], .0026);
  add(uvs(red, 1), M.red, 0, 0, 0); add(uvs(steel, 1), M.steel, 0, 0, 0); add(cy(.0165, .0165, .006), M.gun, 0, 0, -.49, PI / 2); add(cy(.0205, .019, .02), M.black, 0, .004, .318, PI / 2);
}
const CH = { r: .031, a: -.09, b: -.56 }; // Schiene: Radius, Anfang, Ende
function sawModel(g) {
  const { add, rb, cy } = kit(g), tube = (m, r, p) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map(q => V(...q))), 40, r, 12), m, 0, 0, 0);
  add(rb(.135, .115, .2, .022), M.orange, .01, 0, .07); add(rb(.11, .05, .17, .02), M.orange, .01, .07, .065); add(rb(.14, .03, .21, .012), M.black, .01, -.058, .075); add(rb(.05, .1, .15, .014), M.black, -.052, .0, .05); add(rb(.1, .012, .1, .005), M.black, .01, .097, .07);
  for (let i = 0; i < 6; i++) add(rb(.075, .004, .006, .001), M.dark, .01, .1035, .035 + i * .013);
  add(cy(.048, .048, .012, 32), M.black, .082, .002, .085, 0, 0, PI / 2); add(cy(.02, .02, .016, 20), M.orange, .086, .002, .085, 0, 0, PI / 2); for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2; add(rb(.004, .018, .004, .001), M.dark, .0885, .002 + Math.cos(a) * .034, .085 + Math.sin(a) * .034, a); }
  add(cy(.017, .017, .012, 20), M.black, .05, -.02, .175, PI / 2); add(cy(.014, .02, .035, 16), M.steel, .055, -.028, -.035, PI / 2); add(rb(.004, .012, .024, .001), M.chrome, -.078, .03, .02);
  // Bügel vorn, Griff hinten, Handschutz, Seilzug
  tube(M.black, .0105, [[-.098, -.045, .0], [-.1, .03, -.012], [-.09, .11, -.03], [-.04, .138, -.036], [.05, .138, -.036], [.088, .1, -.03], [.09, .02, -.01]]); tube(M.black, .0135, [[.01, .05, .16], [.01, .052, .21], [.01, .045, .27], [.01, .0, .305], [.01, -.05, .285], [.01, -.055, .17]]);
  add(rb(.15, .06, .006, .003), M.black, -.01, .135, -.075, -.25); add(rb(.022, .008, .03, .003), M.red, .01, .068, .2);
  // Schiene mit Kralle
  const L = CH.a - CH.b, bar = new THREE.Shape(); bar.absarc(0, L, CH.r - .002, 0, PI, false); bar.absarc(0, -.05, CH.r - .002, PI, 2 * PI, false); const bg = new THREE.ExtrudeGeometry(bar, { depth: .0046, bevelEnabled: true, bevelSize: .001, bevelThickness: .0008, bevelSegments: 1, curveSegments: 20 }); const bm = add(bg, M.steel, -.0255, .005, CH.a); bm.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 1, 0), V(0, 0, -1), V(-1, 0, 0)));
  for (const y of [-.022, 0, .022]) add(new THREE.ConeGeometry(.007, .024, 8), M.gun, -.045, .005 + y, -.062, -PI / 2);
  const n = 54, tooth = rb(.0075, .0085, .012, .0014), ch = new THREE.InstancedMesh(tooth, M.gun, n); { const p = tooth.attributes.position, m = tooth.attributes.normal, u = tooth.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getZ(i), p.getY(i) + m.getX(i) * .01); } ch.frustumCulled = false; ch.receiveShadow = true; g.add(ch); return ch;
}
const cm4 = new THREE.Matrix4(), cq = new THREE.Quaternion(), cp = V(), cs = V(1, 1, 1), XA = V(1, 0, 0);
function runChain(ch, off) { const L = CH.a - CH.b, r = CH.r + .002, A = PI * r, T = 2 * (L + A), n = ch.count; for (let i = 0; i < n; i++) { let u = ((i / n * T + off) % T + T) % T, y, z, a; if (u < L) { y = r; z = CH.a - u; a = 0; } else if (u < L + A) { const k = (u - L) / r; y = Math.cos(k) * r; z = CH.b - Math.sin(k) * r; a = -k; } else if (u < 2 * L + A) { y = -r; z = CH.b + (u - L - A); a = PI; } else { const k = (u - 2 * L - A) / r; y = -Math.cos(k) * r; z = CH.a + Math.sin(k) * r; a = PI - k; } cp.set(-.028 + (i % 2 ? .0012 : -.0012), y + .005, z); cs.set(1, i % 2 ? 1.25 : .7, 1); ch.setMatrixAt(i, cm4.compose(cp, cq.setFromAxisAngle(XA, a), cs)); } ch.instanceMatrix.needsUpdate = true; }
function dblModel(g, geo) {
  const { add, rb, cy } = kit(g), B = new THREE.Group(); B.position.set(0, -.018, -.125); g.add(B);
  add(rb(.05, .05, .1, .01), M.gun, 0, .002, -.07); add(rb(.054, .02, .085, .007), M.gun, 0, -.022, -.072); add(rb(.03, .02, .03, .006), M.gun, 0, .022, -.03); add(rb(.012, .006, .036, .002), M.chrome, 0, .034, -.022, 0, .3);
  for (const s of [-1, 1]) { add(rb(.008, .026, .01, .003), M.gun, s * .014, .036, -.014, .5); add(cy(.006, .006, .003, 16), M.brass, s * .0258, .0, -.06, 0, 0, PI / 2); add(rb(.0012, .026, .055, .0004), M.chrome, s * .0252, .004, -.088); }
  const tg = new THREE.TorusGeometry(.021, .0028, 8, 24, PI); add(tg, M.gun, 0, -.03, -.045, PI, PI / 2); for (const z of [-.052, -.038]) add(rb(.005, .018, .005, .002), M.chrome, 0, -.036, z, .3); add(geo.stock.clone(), M.stock, 0, 0, 0); add(rb(.045, .13, .016, .006), M.red, 0, -.075, .306); for (let i = 0; i < 5; i++) add(rb(.041 - i * .0004, .004, .012, .0015), M.black, 0, -.036 - i * .0055, .14 + i * .02, -.2); // Lederwicklung
  for (const s of [-1, 1]) { const x = s * .0138; add(cy(.0135, .0155, .47), M.gun, x, .036, -.232, -PI / 2, 0, 0, B); add(cy(.011, .011, .012), M.dark, x, .036, -.4625, PI / 2, 0, 0, B); add(new THREE.TorusGeometry(.0126, .0018, 10, 28), M.gun, x, .036, -.467, 0, 0, 0, B); add(cy(.0112, .0112, .006), M.dark, x, .036, .0025, PI / 2, 0, 0, B); }
  add(rb(.055, .036, .06, .006), M.gun, 0, .032, -.03, 0, 0, 0, B); add(rb(.007, .005, .42, .0015), M.gun, 0, .05, -.24, 0, 0, 0, B); add(new THREE.SphereGeometry(.0036, 12, 8), M.brass, 0, .0565, -.44, 0, 0, 0, B); add(rb(.046, .028, .19, .012), M.stock, 0, .012, -.16, 0, 0, 0, B); add(rb(.02, .01, .02, .003), M.chrome, 0, -.003, -.21, 0, 0, 0, B); add(rb(.02, .03, .05, .004), M.gun, 0, .006, -.02, 0, 0, 0, B);
  const sh = [-1, 1].map(s => { const q = new THREE.Group(); add(cy(.0092, .0092, .046), M.red, 0, 0, -.026, PI / 2, 0, 0, q); add(cy(.0108, .0108, .012), M.brass, 0, 0, .002, PI / 2, 0, 0, q); add(cy(.003, .003, .013), M.chrome, 0, 0, .002, PI / 2, 0, 0, q); q.position.set(s * .0138, .036, .004); B.add(q); return q; }); return { B, sh };
}
export function worldModel(id, gun) { const g = new THREE.Group(); if (id === 'axe') axeModel(g); else if (id === 'saw') runChain(sawModel(g), 0); else dblModel(g, gun.geo); g.traverse(o => { o.castShadow = o.receiveShadow = true; }); return fuseAll(g); }

// Bewegungsablauf aus Stützstellen [t, x, y, z, rx, ry, rz], Drehung gier-nick-roll
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), eu = new THREE.Euler(0, 0, 0, 'YXZ');
function track(g, K, t) { let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], k = smooth(a[0], b[0], t); g.position.set(lerp(a[1], b[1], k), lerp(a[2], b[2], k), lerp(a[3], b[3], k)); qa.setFromEuler(eu.set(a[4], a[5], a[6], 'YXZ')); const f = g.userData.fists; if (f) for (const h of f) h.rotation.z = -(lerp(a[6], b[6], k) - REST[5]) * .9; g.quaternion.copy(qa.slerp(qb.setFromEuler(eu.set(b[4], b[5], b[6], 'YXZ')), k)); }
const REST = [.21, -.25, -.44, 1.02, .16, -.42];
const SWING = {
  // von rechts nach links, von links nach rechts, von oben
  a: { dur: .56, hit: .2, k: [[0, ...REST], [.13, .3, -.1, -.34, .85, -1.15, -1.15], [.2, .06, -.13, -.5, .12, -.1, -1.45], [.28, -.24, -.24, -.4, -.12, 1.15, -1.5], [.4, -.22, -.4, -.36, .3, 1.2, -1.1], [.56, ...REST]] },
  b: { dur: .56, hit: .2, k: [[0, ...REST], [.13, -.24, -.1, -.34, .85, 1.1, 1.1], [.2, .02, -.13, -.5, .12, .1, 1.45], [.28, .26, -.24, -.4, -.12, -1.1, 1.5], [.4, .3, -.36, -.4, .4, -.9, .9], [.56, ...REST]] },
  h: { dur: .92, hit: .4, k: [[0, ...REST], [.3, .08, .06, -.28, 2.15, .05, -.1], [.4, .03, -.08, -.5, .25, .02, 0], [.47, .04, -.35, -.56, -.6, 0, .02], [.62, .05, -.39, -.54, -.5, 0, .04], [.92, ...REST]] },
};
const KICK = [[0, .06, -1.15, .1, -1.1, 0, 0], [.09, .07, -.62, -.02, -.35, 0, .05], [.15, .03, -.3, -.72, .1, 0, 0], [.2, .03, -.27, -.98, .14, 0, -.04], [.27, .03, -.31, -.86, .08, 0, 0], [.38, .06, -.7, -.2, -.5, 0, .05], [.52, .06, -1.15, .1, -1.1, 0, 0]];

export class Arsenal {
  constructor(cam, scene, gun) {
    this.gun = gun; this.cam = cam; const mk = id => { const g = new THREE.Group(); g.visible = false; g.userData.id = id; cam.add(g); return g; }; const dbl = mk('dbl'), axe = mk('axe'), saw = mk('saw'), leg = mk('leg');
    // Doppelflinte: Hände der Pumpflinte, die linke wandert mit dem Lauf
    Object.assign(this, dblModel(dbl, gun.geo)); { const { add, arm } = kit(dbl); add(gun.geo.right.clone(), M.leather, 0, 0, 0); arm([.07, -.122, .135], [.11, -.19, .25], [.16, -.28, .42], dbl); const H = new THREE.Group(); H.position.set(0, .02, .27); this.B.add(H); add(gun.geo.left.clone(), M.leather, 0, 0, 0, 0, 0, 0, H); arm([-.088, -.107, -.285], [-.17, -.2, -.12], [-.26, -.33, .12], H); this.fl2 = gun.flash.clone(); this.fl2.position.set(0, .036, -.5); this.fl2.visible = false; this.B.add(this.fl2); }
    // Faust um einen Stiel in z-Richtung; links gebaut, rechts gespiegelt
    const fist = (to, z0, r, right) => { const { add, uvs, wrap } = kit(to), H = new THREE.Group(); if (right) H.scale.x = -1; to.add(H); const f = wrap(0, 0, r, [z0 - .032, z0 - .011, z0 + .01, z0 + .03], 3.5, 6.7, .0098), th = wrap(0, 0, r + .001, [z0 - .012], 3.3, 1.3, .0115); const m = mesh((x, y, z) => { let d = smin(f(x, y, z), th(x, y, z), .01); d = smin(d, ell(x, y, z, -r - .001, -r * .95, z0 + .002, .02, .028, .043), .018); return smin(d, cap(x, y, z, [-r - .006, -r - .006, z0 + .02], [-.062, -.056, z0 + .115], .026, .029), .03); }, [-.11, -.1, z0 - .06], [.05, .05, z0 + .15], .0048); add(uvs(m, 1), M.leather, 0, 0, 0, 0, 0, 0, H); return H; };
    axeModel(axe); for (const [z, r] of [[-.02, false], [.22, true]]) { const H = fist(axe, z, .025, r), { arm } = kit(axe); arm([-.058, -.052, z + .1], [-.13, -.085, z + .32], [-.2, -.15, z + .6], H); (axe.userData.fists ||= []).push(H); }
    this.chain = sawModel(saw); { const { arm } = kit(saw), R = new THREE.Group(); R.position.set(.01, .049, 0); saw.add(R); const h = fist(R, .235, .025, true); arm([-.062, -.06, .335], [-.1, -.12, .46], [-.15, -.24, .72], h); const L = new THREE.Group(); L.position.set(.0, .138, -.036); L.rotation.y = -PI / 2; saw.add(L); fist(L, -.035, .0225, false); arm([-.078, .09, -.092], [-.135, -.01, .08], [-.17, -.26, .36], saw); }
    { // Bein: Sohle zeigt nach -z
      const { add, uvs } = kit(leg); const boot = mesh((x, y, z) => { let d = cap(x, y, z, [0, -.075, .05], [0, .1, .042], .047, .04, .95); d = smin(d, cap(x, y, z, [0, .1, .045], [0, .155, .052], .042, .03), .03); d = smin(d, cap(x, y, z, [0, -.085, .08], [0, -.075, .27], .05, .058), .045); for (let i = 0; i < 4; i++) d = Math.min(d, cap(x, y, z, [-.03, .0 - i * .005 + i * .02, .088 - i * .001], [.03, .012 + i * .02, .088], .0045, .0045)); return smax(d, .012 - z, .012); }, [-.085, -.16, -.01], [.085, .21, .32], .007); add(uvs(boot, 1), M.black, 0, 0, 0);
      const sole = mesh((x, y, z) => { const w = .047 + .009 * smooth(-.02, .1, y) - .012 * smooth(.02, -.04, y) * smooth(-.09, -.04, y), e = Math.max(Math.abs(x) - w, Math.abs(y - .035) - .16), r = Math.hypot(x / w, (y - .035) / .165) - 1; let d = Math.max(r * .045, Math.abs(z - .003) - .013, e); const tr = Math.sin(y * 210 + Math.abs(x) * 60) > .1 ? .006 : 0; return Math.max(d, -z - .01 + tr); }, [-.075, -.15, -.02], [.075, .22, .03], .0052); add(uvs(sole, 1), M.dark, 0, 0, 0);
      const jeans = mesh((x, y, z) => { let d = cap(x, y, z, [0, -.078, .24], [0, -.05, .56], .063, .082); d = smin(d, cap(x, y, z, [0, -.05, .56], [.03, -.22, 1.0], .085, .11), .05); d += Math.sin(z * 46 + Math.sin(x * 30) * 1.4 + y * 18) * .0035 * smooth(.75, .24, z); return Math.max(d, -cap(x, y, z, [0, -.08, .1], [0, -.075, .3], .056, .056)); }, [-.13, -.36, .2], [.16, .07, 1.05], .012); add(uvs(jeans, 1), M.jacket, 0, 0, 0);
    }
    for (const q of [dbl, axe, saw, leg]) fuseAll(q); this.g = { pump: gun.g, dbl, axe, saw, leg }; this.blood = {}; for (const k in this.g) { const w = this.blood[k] = { b: 0 }; this.g[k].traverse(o => { o.userData.w = w; }); } this.off = 0; runChain(this.chain, 0); this.reset();
  }
  reset() { this.own = { pump: true, dbl: false, axe: false, saw: false }; Object.assign(this, { cur: 'pump', last: 'pump', want: null, mag2: 2, rl2: -1, f2: 0, sw: null, side: 0, fuel: 0, rev: 0, load: 0, idle: 0, kickT: -1, kcd: 0, kicked: false, hold: 0, load2: 0, tick: 0, shake: 0 }); for (const k in this.blood) this.blood[k].b = 0; for (const s of this.sh) s.visible = true; sfx.saw(0); }
  get firearm() { return this.cur === 'pump' || this.cur === 'dbl' || !!this.extra?.[this.cur]?.firearm; }
  get busy() { return !!this.sw || this.rl2 >= 0; }
  give(id) { const n = !this.own[id]; this.own[id] = true; if (id === 'saw') this.fuel = 100; if (n) this.select(id); return n; }
  select(id) { if (!id || !this.own[id] || (this.want || this.cur) === id) return; if (this.rl2 >= 0) this.sh.forEach((s, i) => { s.visible = true; s.position.set(i ? .0138 : -.0138, .036, .004); }); this.want = id; this.sw = null; this.rl2 = -1; this.gun.reload = -1; this.gun.shellMesh.visible = false; this.gun.cd = Math.max(this.gun.cd, .15); }
  cycle(d) { const L = ORDER.filter(k => this.own[k]), i = L.indexOf(this.want || this.cur); this.select(L[(i + d + L.length) % L.length]); }
  // Doppelflinte: beide Läufe auf einmal; liefert die Zahl der abgefeuerten Läufe
  fireDbl() { const g = this.gun; if (g.cd > 0 || g.draw > .4 || this.rl2 >= 0) return 0; if (!this.mag2) { sfx.dry(); g.cd = .3; this.reload(); return 0; } const n = this.mag2; this.mag2 = 0; g.cd = .5; g.kv += 18 + n * 9; g.rk = rand(-1, 1); this.f2 = .07; this.fl2.visible = true; this.fl2.rotation.z = rand(6); this.fl2.scale.setScalar(rand(1.4, 1.8) * (n > 1 ? 1.4 : 1)); sfx.blast(n); return n; }
  get muzzle2() { return this.fl2.getWorldPosition(V()); }
  reload() { if (this.cur === 'pump') this.gun.startReload(); else if (this.cur === 'dbl' && this.rl2 < 0 && this.mag2 < 2 && this.gun.reserve > 0 && this.gun.cd < .2) { this.rl2 = 0; this.st2 = 0; this.old2 = 2 - this.mag2; } }
  swing(heavy) { const g = this.gun; if (this.sw || g.cd > 0 || g.draw > .35 || this.want) return; this.side ^= 1; const k = heavy ? 'h' : this.side ? 'a' : 'b'; this.sw = { ...SWING[k], id: k, t: 0, done: false }; setTimeout(() => sfx.whoosh(heavy ? 1.3 : 1), heavy ? 250 : 80); }
  kick() { if (this.kcd > 0 || this.sw) return false; this.kickT = 0; this.kcd = .95; this.kicked = false; sfx.whoosh(.8); return true; }
  // Treffer am Schuh: k = Gegenlast 0..1
  resist(k) { this.hold = .05 + k * .13; this.load2 = k; }
  soak(k, d) { const w = this.blood[k]; w.b = Math.min(.74, Math.max(w.b, .26) + d); }
  update(dt, st) {
    const g = this.gun, G = this.g; this.kcd -= dt; if (this.want) { g.draw += dt * 13; if (g.draw >= 1) { this.last = this.cur; this.cur = this.want; this.want = null; g.draw = 1; if (this.cur === 'saw') { if (this.fuel > 0) { sfx.pull(); this.idle = .35; } } else sfx.pump1(); } }
    for (const k of ORDER) G[k].visible = st.show && !this.hide && this.cur === k; const o = G[this.cur], b = clamp(st.speed / 4) * (1 - g.ads * .8), t = st.t; if ((this.f2 -= dt) <= 0) this.fl2.visible = false; for (const k in this.blood) this.blood[k].b = Math.max(0, this.blood[k].b - dt * (st.wet ? .075 : .002));
    const cx = Math.sin(g.bob) * .012 * b + g.sway.x, cy = -Math.abs(Math.cos(g.bob)) * .012 * b + Math.sin(t * 1.4) * .0025 - g.draw * .5 + g.sway.y, dip = this.kickT >= 0 ? Math.sin(clamp(this.kickT / .5) * PI) : 0;
    if (this.cur === 'dbl') { o.position.copy(g.g.position); o.rotation.copy(g.g.rotation); let op = 0; if (!this.mag2 && this.rl2 < 0 && !this.want) this.reload(); // leer geschossen: klappt von selbst auf
      if (this.rl2 >= 0) { this.rl2 += dt * 1.3; const r = this.rl2; op = smooth(.05, .3, r) * (1 - smooth(1.18, 1.36, r)); if (this.st2 === 0 && r > .1) { this.st2 = 1; sfx.open(); } if (this.st2 === 1 && r > .32) { this.st2 = 2; for (const s of this.sh.slice(0, this.old2)) g.eject(this.cam, s.getWorldPosition(V()), 1.5); this.sh.forEach(s => s.visible = false); this.new2 = Math.min(2, g.reserve); } if (this.st2 === 2 && r > 1.02) { this.st2 = 3; const n = Math.min(2 - this.mag2, g.reserve); this.mag2 += n; g.reserve -= n; sfx.shell(); } if (this.st2 === 3 && r > 1.24) { this.st2 = 4; sfx.close(); g.kv += 2.5; } const k = smooth(.55, 1.02, r); if (this.st2 >= 2) this.sh.forEach((s, i) => { s.visible = i < this.new2 && r > .5; s.position.set(lerp(-.09, i ? .0138 : -.0138, k), lerp(-.13, .036, k), lerp(.13, .004, k)); }); if (r > 1.5) { this.rl2 = -1; this.sh.forEach((s, i) => { s.visible = true; s.position.set(i ? .0138 : -.0138, .036, .004); }); } }
      this.B.rotation.x = -op * .72; o.rotation.x += op * .42; o.rotation.z += op * .3; o.rotation.y += op * .12; o.position.x -= op * .04; o.position.y -= op * .005; }
    else if (this.cur === 'axe') { const s = this.sw; if (s) { s.t += dt; track(o, s.k, s.t); if (s.t >= s.dur) this.sw = null; } else { track(o, [[0, ...REST], [1, ...REST]], 0); const run = g.sp || 0; o.position.y -= run * .05; o.rotateX(-run * .35); } o.position.x += cx; o.position.y += cy; o.rotateX(g.sway.y * 1.5 - g.draw * .6); o.rotateY(g.sway.x * 1.5); }
    else if (this.cur === 'saw') { this.idle = Math.max(0, this.idle - dt); const run = this.fuel > 0 && !this.idle && g.draw < .5 && !this.want, want = run ? (st.fire ? 1 : .22) : 0; this.rev = damp(this.rev, want, want > this.rev ? 9 : 5, dt); if (run) this.fuel = Math.max(0, this.fuel - dt * (st.fire ? 5.5 : .25)); this.load = damp(this.load, 0, 9, dt); this.off += dt * (this.rev > .4 ? this.rev * 4.6 : 0); if (this.rev > .4) runChain(this.chain, this.off); sfx.saw(this.rev > .03 ? this.rev : 0, this.load); const v = this.rev * .0035 + this.load * .006, push = smooth(.4, 1, this.rev); o.position.set(lerp(.29, .235, push) + cx + rand(-v, v), lerp(-.265, -.215, push) + cy + rand(-v, v), lerp(-.4, -.5, push) + g.near * .14 + rand(-v, v)); o.rotation.set(lerp(.12, .1, push) - (g.sp || 0) * .25 + g.sway.y * 1.2 - g.draw * .5 + rand(-v, v) * 2, lerp(.36, .36, push) + (g.sp || 0) * .25 + g.sway.x * 1.5, lerp(-.2, -.3, push) - g.sway.x * 1.6 + rand(-v, v) * 3); }
    else this.extra?.[this.cur]?.update(o, dt, st);
    if (this.cur !== 'saw' && this.rev) { this.rev = 0; sfx.saw(0); }
    if (dip) { o.position.y -= dip * .07; o.position.x += dip * .06; o.rotateZ(-dip * .16); }
    G.leg.visible = st.show && this.kickT >= 0; if (this.kickT >= 0) { // Widerstand: das Bein steht im Ziel, zittert und drückt erst dann durch
      const press = this.hold > 0; if (press) this.hold -= dt; this.kickT += dt * (press ? .1 : 1); track(G.leg, KICK, this.kickT); if (press) { const q = .004 + this.load2 * .009; G.leg.position.x += rand(-q, q); G.leg.position.y += rand(-q, q); G.leg.position.z += .05 * this.load2; G.leg.rotation.x -= .07 * this.load2; } if (this.kickT > .52) this.kickT = -1; }
  }
  // Für das Vorwärmen der Shader: alles zeigen
  demo(on) { for (const k in this.g) this.g[k].visible = on; this.fl2.visible = on; if (on) { this.g.leg.position.set(0, -.2, -.8); this.g.axe.position.set(.2, 0, -.6); this.g.saw.position.set(-.2, 0, -.6); this.g.dbl.position.set(0, -.1, -.5); } }
}
