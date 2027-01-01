import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, rand } from './util.js';
import { sfx } from './audio.js';
import { Decals } from './fx.js';
// Geparkte Autos: Blech beult ein, Scheiben reißen und zerspringen, Lampen und Spiegel brechen ab. Die Wagen selbst stehen fest.
// Lack und Glas werden beim Laden aus den verschmolzenen Levelnetzen gelöst und fein unterteilt, erst dadurch sind Beulen möglich.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), l1 = V(), l2 = V(), l3 = V(), l4 = V(), m4 = new THREE.Matrix4();
const DEEP = .13, GLAS = [.5, .62, .58]; // tiefste Beule in Metern, Farbe der Splitter
// Wirkung je Treffer: r Radius, d Tiefe, g Wucht
export const WUCHT = { schrot: { r: .12, d: .013, g: 1 }, mg: { r: .13, d: .017, g: 1.3 }, axt: { r: .21, d: .05, g: 5, riss: .5 }, hieb: { r: .27, d: .075, g: 8, riss: .6 }, tritt: { r: .42, d: .07, g: 3.4, dumpf: true }, saege: { r: .1, d: .006, g: .7, riss: .3 } };

// Scheibe an einem Punkt der Kabine: Seiten vorn/hinten, Front, Heck; -1 = Dachstreifen
const pane = (x, nz) => Math.abs(nz) > .6 ? (x > -.45 ? 0 : 2) + (nz > 0 ? 1 : 0) : x > .2 ? 4 : x < -1.2 ? 5 : -1;
const inCab = (x, z) => Math.abs(z) < .7 && x > -1.82 && x < .97;

// Ebene Seitenflächen bestehen aus wenigen langen Splittern. Sie werden mit gleichmäßig verteilten Punkten neu vernetzt (Delaunay), der Rand bleibt
function remesh(pos, nor, L) {
  const caps = new Map(), P = [], N = []; for (let i = 0; i < pos.length; i += 9) { const z = pos[i + 2]; if (Math.abs(nor[i + 2]) > .995 && Math.abs(nor[i + 5]) > .995 && Math.abs(nor[i + 8]) > .995 && Math.abs(z - pos[i + 5]) + Math.abs(z - pos[i + 8]) < 1e-3) { const k = Math.round(z * 1e3) + (nor[i + 2] > 0 ? 'v' : 'h'); (caps.get(k) || caps.set(k, []).get(k)).push(i); } else for (let k = 0; k < 9; k++) { P.push(pos[i + k]); N.push(nor[i + k]); } }
  // Der Rest sind Streifen aus Vierecken (je zwei Dreiecke): gleichmäßig in Felder teilen. Unterm Wagen genügt es grob
  const A = P.splice(0), B = N.splice(0), same = (i, j) => Math.abs(A[i] - A[j]) + Math.abs(A[i + 1] - A[j + 1]) + Math.abs(A[i + 2] - A[j + 2]) < 1e-3, len = (i, j) => Math.hypot(A[i] - A[j], A[i + 1] - A[j + 1], A[i + 2] - A[j + 2]), raw = i => { for (let k = 0; k < 9; k++) { P.push(A[i + k]); N.push(B[i + k]); } };
  for (let i = 0; i < A.length; i += 9) {
    const j = i + 9; if (j >= A.length || !same(i + 3, j) || !same(i + 6, j + 6)) { raw(i); continue; } const a = i, b = i + 3, c = j + 3, d = i + 6, l = A[a + 1] < .32 && A[c + 1] < .32 ? .8 : L, u = Math.ceil(Math.max(len(a, b), len(d, c)) / l - .02) || 1, v = Math.ceil(Math.max(len(b, c), len(a, d)) / l - .02) || 1; if (u * v < 2) { raw(i); raw(j); i = j; continue; }
    const at = (x, y) => { for (const [S, O] of [[A, P], [B, N]]) for (let k = 0; k < 3; k++) O.push((S[a + k] * (1 - x) + S[b + k] * x) * (1 - y) + (S[d + k] * (1 - x) + S[c + k] * x) * y); };
    for (let y = 0; y < v; y++) for (let x = 0; x < u; x++) { const x0 = x / u, x1 = (x + 1) / u, y0 = y / v, y1 = (y + 1) / v; at(x0, y0); at(x1, y0); at(x0, y1); at(x1, y0); at(x1, y1); at(x0, y1); } i = j;
  }
  for (const list of caps.values()) {
    const E = new Map(), key = o => Math.round(pos[o] * 2e3) + ',' + Math.round(pos[o + 1] * 2e3), z = pos[list[0] + 2], nz = Math.sign(nor[list[0] + 2]); let area = 0; for (const i of list) { const q = [i, i + 3, i + 6]; area += Math.abs((pos[i + 3] - pos[i]) * (pos[i + 7] - pos[i + 1]) - (pos[i + 6] - pos[i]) * (pos[i + 4] - pos[i + 1])) / 2; for (let e = 0; e < 3; e++) { const a = key(q[e]), b = key(q[(e + 1) % 3]); if (a === b) continue; const k = a < b ? a + ';' + b : b + ';' + a; E.has(k) ? E.delete(k) : E.set(k, [pos[q[e]], pos[q[e] + 1], pos[q[(e + 1) % 3]], pos[q[(e + 1) % 3] + 1]]); } }
    if (area < L * L * 3) { for (const i of list) for (let k = 0; k < 9; k++) { P.push(pos[i + k]); N.push(nor[i + k]); } continue; }
    const pts = new Map(), put = (x, y) => pts.set(Math.round(x * 2e3) + ',' + Math.round(y * 2e3), [x, y]), segs = []; const parts = (a, b, c, d) => { const n = Math.ceil(Math.hypot(c - a, d - b) / (b < .32 && d < .32 && L < .09 ? .8 : L) - .02) || 1; for (let k = 0; k < n; k++) { const q = [a + (c - a) * k / n, b + (d - b) * k / n, a + (c - a) * (k + 1) / n, b + (d - b) * (k + 1) / n]; put(q[0], q[1]); put(q[2], q[3]); segs.push(q); } }; for (const e of E.values()) parts(...e);
    const inside = (x, y) => { let c = false; for (const [a, b, u, v] of segs) if (b > y !== v > y && x < (u - a) * (y - b) / (v - b) + a) c = !c; return c; }, far = (x, y) => segs.every(([a, b, u, v]) => { const t = clamp(((x - a) * (u - a) + (y - b) * (v - b)) / ((u - a) ** 2 + (v - b) ** 2 || 1)); return Math.hypot(a + (u - a) * t - x, b + (v - b) * t - y) > L * .5; });
    for (let j = 0, y = .2; y < 1.6; y += L * .86, j++) for (let x = -2.3 + (j & 1) * L / 2; x < 2.3; x += L) { const u = x + Math.sin(j * 7.3 + x * 31) * L * .08, v = y + Math.cos(j * 3.1 + x * 47) * L * .08; if (inside(u, v) && far(u, v)) put(u, v); }
    const Q = [...pts.values()].sort((a, b) => a[0] - b[0]), m = Q.length; Q.push([-60, -40], [60, -40], [0, 90]); const mk = (a, b, c) => { const [ax, ay] = Q[a], [bx, by] = Q[b], [cx, cy] = Q[c], d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by)), A = ax * ax + ay * ay, B = bx * bx + by * by, C = cx * cx + cy * cy, x = (A * (by - cy) + B * (cy - ay) + C * (ay - by)) / d, y = (A * (cx - bx) + B * (ax - cx) + C * (bx - ax)) / d; return { t: [a, b, c], x, y, r: Math.hypot(ax - x, ay - y) + 1e-9 }; }; let live = [mk(m, m + 1, m + 2)]; const done = [];
    for (let i = 0; i < m; i++) { const [x, y] = Q[i], R = new Map(), keep = []; for (const t of live) { if (x - t.x > t.r) { done.push(t); continue; } if (Math.hypot(x - t.x, y - t.y) >= t.r) { keep.push(t); continue; } for (let e = 0; e < 3; e++) { const a = t.t[e], b = t.t[(e + 1) % 3], k = Math.min(a, b) * 1e5 + Math.max(a, b); R.has(k) ? R.delete(k) : R.set(k, [a, b]); } } live = keep; for (const [a, b] of R.values()) { const t = mk(a, b, i); if (Number.isFinite(t.r)) live.push(t); } }
    for (const { t } of [...done, ...live]) { if (Math.max(...t) >= m) continue; let [a, b, c] = t.map(i => Q[i]); if (!inside((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3)) continue; const w = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(w) < 1e-8) continue; if (w * nz < 0) [b, c] = [c, b]; for (const q of [a, b, c]) { P.push(q[0], q[1], z); N.push(0, 0, nz); } }
  }
  return [P, N];
}
// Dreiecke teilen, bis keine Kante länger ist als erlaubt. Ob eine Kante geteilt wird, hängt nur von ihr selbst ab, deshalb entstehen keine Risse
function refine(pos, nor, len) {
  const P = [], N = [], key = new Map(), put = (x, y, z, a, b, c) => { const k = [x, y, z].map(v => Math.round(v * 2e3)).join() + '|' + [a, b, c].map(v => Math.round(v * 20)).join(); let i = key.get(k); if (i === undefined) { key.set(k, i = P.length / 3); P.push(x, y, z); N.push(a, b, c); } return i; };
  let T = []; for (let i = 0; i < pos.length; i += 9) { const q = [0, 3, 6].map(o => put(pos[i + o], pos[i + o + 1], pos[i + o + 2], nor[i + o], nor[i + o + 1], nor[i + o + 2])); if (q[0] !== q[1] && q[1] !== q[2] && q[0] !== q[2]) T.push(q); }
  const long = (a, b) => { a *= 3; b *= 3; const d = Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]); return d / len((P[a + 1] + P[b + 1]) / 2); };
  const mid = (a, b) => { a *= 3; b *= 3; const n = l1.set(N[a] + N[b], N[a + 1] + N[b + 1], N[a + 2] + N[b + 2]).normalize(); return put((P[a] + P[b]) / 2, (P[a + 1] + P[b + 1]) / 2, (P[a + 2] + P[b + 2]) / 2, n.x, n.y, n.z); };
  const pk = i => Math.round(P[i * 3] * 2e3) + ',' + Math.round(P[i * 3 + 1] * 2e3) + ',' + Math.round(P[i * 3 + 2] * 2e3), ek = (a, b) => { a = pk(a); b = pk(b); return a < b ? a + ';' + b : b + ';' + a; };
  for (let r = 0; r < 14; r++) {
    const cut = new Set(), L = T.map(t => { let m = 0, k = -1; for (let e = 0; e < 3; e++) { const v = long(t[e], t[(e + 1) % 3]); if (v > m + 1e-6) { m = v; k = e; } } if (m > 1) cut.add(ek(t[k], t[(k + 1) % 3])); return k; }); if (!cut.size) break; const out = [];
    const split = (t, d) => { let m = 0, k = -1; for (let e = 0; e < 3; e++) { const a = t[e], b = t[(e + 1) % 3]; if (!cut.has(ek(a, b))) continue; const v = long(a, b); if (v > m) { m = v; k = e; } } if (k < 0 || d > 3) { out.push(t); return; } const a = t[k], b = t[(k + 1) % 3], c = t[(k + 2) % 3], x = mid(a, b); split([a, x, c], d + 1); split([x, b, c], d + 1); };
    for (const t of T) split(t, 0); T = out;
  }
  return { P: new Float32Array(P), N: new Float32Array(N), T };
}
// Verformbares Netz mit Ausgangszustand und Nachbarschaft für neue Normalen
class Skin {
  constructor({ P, N, T }, mat, color) {
    const n = P.length / 3; this.n = n; this.p0 = P; this.n0 = N; this.p = P.slice(); this.nn = N.slice(); this.ix = new Uint32Array(T.flat()); this.ix0 = this.ix.slice(); const g = this.g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.nn, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); if (color) { this.c = new Float32Array(n * 3).fill(1); g.setAttribute('color', new THREE.BufferAttribute(this.c, 3)); } g.setIndex(new THREE.BufferAttribute(this.ix, 1)); g.computeBoundingSphere();
    this.mesh = new THREE.Mesh(g, mat); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.userData.zone = 'out';
    const at = this.at = new Uint32Array(n + 1); for (const i of this.ix) at[i + 1]++; for (let i = 0; i < n; i++) at[i + 1] += at[i]; const f = at.slice(); this.tri = new Uint32Array(this.ix.length); this.ix.forEach((v, i) => this.tri[f[v]++] = i / 3 | 0);
    this.g0 = new Float32Array(n * 3); for (let i = 0; i < n; i++) { this.face(i, l1).toArray(this.g0, i * 3); } this.bent = false;
  }
  face(i, o) { const p = this.p, I = this.ix0; o.set(0, 0, 0); for (let k = this.at[i]; k < this.at[i + 1]; k++) { const t = this.tri[k] * 3, a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], u = p[c] - p[a], v = p[c + 1] - p[a + 1], w = p[c + 2] - p[a + 2]; o.x += y * w - z * v; o.y += z * u - x * w; o.z += x * v - y * u; } return o.normalize(); }
  // move(x, y, z) liefert die Stärke der Verschiebung längs d
  bend(c, r, d, move) { const p = this.p, near = []; for (let i = 0, j = 0; i < this.n; i++, j += 3) { const x = p[j] - c.x, y = p[j + 1] - c.y, z = p[j + 2] - c.z, q = x * x + y * y + z * z; if (q < (r + .16) ** 2) { near.push(i); if (q < r * r) { const k = move(p[j], p[j + 1], p[j + 2]); p[j] += d.x * k; p[j + 1] += d.y * k; p[j + 2] += d.z * k; } } }
    const { nn, n0, g0 } = this; for (const i of near) { const j = i * 3; this.face(i, l1); l1.set(n0[j] + l1.x - g0[j], n0[j + 1] + l1.y - g0[j + 1], n0[j + 2] + l1.z - g0[j + 2]).normalize().toArray(nn, j); } if (near.length) { this.bent = true; this.g.attributes.position.needsUpdate = this.g.attributes.normal.needsUpdate = true; } return near; }
  // Verschiebung der Fläche am nächsten Eckpunkt
  sunk(c, o) { const p = this.p0; let m = 9, k = 0; for (let j = 0; j < p.length; j += 3) { const q = (p[j] - c.x) ** 2 + (p[j + 1] - c.y) ** 2 + (p[j + 2] - c.z) ** 2; if (q < m) { m = q; k = j; } } return o.set(this.p[k] - p[k], this.p[k + 1] - p[k + 1], this.p[k + 2] - p[k + 2]); }
  hide(list) { for (const t of list) this.ix.fill(0, t * 3, t * 3 + 3); this.g.index.needsUpdate = true; }
  reset() { this.ix.set(this.ix0); this.g.index.needsUpdate = true; if (this.c) { this.c.fill(1); this.g.attributes.color.needsUpdate = true; } if (!this.bent) return; this.bent = false; this.p.set(this.p0); this.nn.set(this.n0); this.g.attributes.position.needsUpdate = this.g.attributes.normal.needsUpdate = true; }
}
function paint(size, draw) { const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); g.lineCap = 'round'; draw(g, size); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
// Sprung im Glas: Strahlen vom Einschlag, gebrochene Ringe dazwischen
const crackTex = () => paint(256, (g, s) => { const h = s / 2, A = Array.from({ length: 17 }, (_, i) => (i + rand(-.3, .3)) / 17 * 6.283), L = A.map(() => rand(.55, .97) * h), J = A.map(() => Array.from({ length: 9 }, () => rand(-.07, .07))), at = (i, r) => { i = (i + 17) % 17; const a = A[i] + J[i][Math.min(8, r / h * 9 | 0)]; return [h + Math.cos(a) * r, h + Math.sin(a) * r]; };
  for (let i = 0; i < 17; i++) for (let k = 0; k < 9; k++) { const r0 = L[i] * k / 9, r1 = L[i] * (k + 1) / 9; g.strokeStyle = `rgba(225,238,240,${.95 - k * .09})`; g.lineWidth = 2.6 - k * .22; g.beginPath(); g.moveTo(...at(i, r0)); g.lineTo(...at(i, r1)); g.stroke(); }
  for (let r = 11; r < h * .8; r *= 1.42) for (let i = 0; i < 17; i++) if (r < Math.min(L[i], L[(i + 1) % 17]) && Math.random() < .82) { g.strokeStyle = `rgba(215,230,234,${.8 - r / h * .55})`; g.lineWidth = 1.5; g.beginPath(); g.moveTo(...at(i, r)); g.lineTo(...at(i + 1, r * rand(.94, 1.06))); g.stroke(); } const q = g.createRadialGradient(h, h, 0, h, h, 17); q.addColorStop(0, 'rgba(240,248,250,.95)'); q.addColorStop(1, 'rgba(230,240,244,0)'); g.fillStyle = q; g.fillRect(0, 0, s, s); });
// Schramme: blankes Blech in hellen Striemen mit dunklem Rand
const scratchTex = () => paint(256, (g, s) => { for (let i = 0; i < 26; i++) { const y = s / 2 + rand(-1, 1) * rand(1, 46), a = rand(8, 90), b = rand(150, 248); for (const [c, w, o] of [['rgba(12,12,13,.5)', 5, 1.5], [`rgba(${150 + rand(70) | 0},${152 + rand(70) | 0},${156 + rand(70) | 0},${rand(.5, .95)})`, rand(.7, 2.8), 0]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(a, y + o); g.quadraticCurveTo((a + b) / 2, y + o + rand(-6, 6), b, y + o + rand(-5, 5)); g.stroke(); } } });
// Innenraum, sichtbar sobald eine Scheibe fehlt: Wanne, Sitze, Armaturenbrett, Lenkrad und dunkle Fassungen hinter den Lampen
function cabin() {
  const L = [], add = (g, c, x, y, z, rx = 0, ry = 0, rz = 0) => { g = g.index ? g.toNonIndexed() : g; g.applyMatrix4(m4.makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z)); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); L.push(g); }, B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const tub = B(2.76, .6, 1.38).toNonIndexed(); { const p = tub.attributes.position.array, n = tub.attributes.normal.array; for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) { const t = p[i + k]; p[i + k] = p[i + 6 + k]; p[i + 6 + k] = t; } for (let i = 0; i < n.length; i++) n[i] *= -1; } // die Deckfläche der umgestülpten Wanne schaut nach unten und stört nicht
  add(tub, [.03, .03, .034], -.42, .68, 0); const S = [.04, .037, .036], D = [.02, .02, .022]; for (const z of [-.36, .36]) { add(B(.5, .14, .5), S, -.08, .54, z); add(B(.13, .62, .48), S, -.4, .83, z, 0, 0, .2); add(B(.08, .15, .26), S, -.5, 1.2, z, 0, 0, .2); add(B(.16, .13, .2), D, -.06, .62, z * .02); }
  add(B(.48, .16, 1.24), S, -1.08, .55, 0); add(B(.14, .56, 1.24), S, -1.42, .82, 0, 0, 0, .28); add(B(.36, .2, 1.34), D, .74, .9, 0); add(B(.05, .09, .3), [.012, .014, .018], .58, .99, -.36, 0, 0, -.3); add(new THREE.TorusGeometry(.17, .016, 6, 22), D, .42, 1.0, -.36, 0, Math.PI / 2, 0); add(B(.03, .03, .32), D, .42, 1.0, -.36); add(B(.3, .03, .03), D, .55, .94, -.36, 0, 0, -.4);
  for (const z of [-.6, .6]) { add(B(.045, .1, .32), [.008, .008, .009], 2.075, .66, z); add(B(.035, .14, .24), [.008, .008, .009], -2.13, .78, z); } const g = mergeGeometries(L); return g;
}

export class Autos {
  // hooks: gibs, fx, feed(text), shake(k), near(p) = Abstand des Spielers
  constructor(scene, colliders, fx, hooks) {
    Object.assign(this, { scene, fx, hooks, cars: [] }); this.cracks = new Decals(scene, 40, crackTex(), .25); this.scratch = new Decals(scene, 60, scratchTex(), .42); fx.sets.push(this.cracks, this.scratch);
    const meshes = []; scene.traverse(m => { if (m.constructor === THREE.Mesh && m.geometry.index && m.userData.zone === 'out') meshes.push(m); }); const paints = meshes.filter(m => m.material.type === 'MeshPhysicalMaterial'), pos = meshes.find(m => m.geometry.attributes.tint).geometry.attributes.position; this.buf = pos; this.raw = new Map();
    const room = cabin(), rm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85 });
    for (const [x, z, r, horn] of [[12.3, 2.1, .12, 1], [15.6, 4.6, 1.2, 0], [6.3, 18.1, -.12, .84]]) {
      const co = Math.cos(r), si = Math.sin(r), a = { i: this.cars.length, x, z, co, si, horn, g: new THREE.Group(), lamps: [], bits: [], mirrors: [], panes: [], open: false }; a.g.position.set(x, 0, z); a.g.rotation.y = r; a.g.updateMatrixWorld(true); scene.add(a.g); a.inv = a.g.matrixWorld.clone().invert(); a.iq = a.g.quaternion.clone().invert();
      const take = m => { const I = m.geometry.index.array, P = pos.array, N = m.geometry.attributes.normal.array, p = [], n = [], ids = new Set(); for (let i = 0; i < I.length; i += 3) { l1.fromArray(P, I[i] * 3).applyMatrix4(a.inv); if (Math.abs(l1.x) > 2.4 || Math.abs(l1.z) > 1.1 || l1.y > 1.7) continue; for (let k = 0; k < 3; k++) { const v = I[i + k]; ids.add(v); l1.fromArray(P, v * 3).applyMatrix4(a.inv); l2.fromArray(N, v * 3).transformDirection(a.inv); p.push(l1.x, l1.y, l1.z); n.push(l2.x, l2.y, l2.z); } } return { p, n, ids }; };
      for (const m of paints) { const q = take(m); if (!q.p.length) continue; const glass = m.geometry.index.count !== q.p.length / 3; a[glass ? 'glassRaw' : 'bodyRaw'] = { ...q, m }; }
      const b = a.bodyRaw, w = a.glassRaw; if (!b || !w) { console.warn('Auto nicht gefunden', a.i); scene.remove(a.g); continue; } this.cars.push(a);
      { const p = [], n = []; for (let i = 0; i < w.p.length; i += 9) if (w.n[i + 1] + w.n[i + 4] + w.n[i + 7] > -1.5) { p.push(...w.p.slice(i, i + 9)); n.push(...w.n.slice(i, i + 9)); } w.p = p; w.n = n; }
      // Lack: unterm Wagen grob, sonst fein. Was unter der Kabine liegt, verschwindet mit der ersten Scheibe
      b.m.material.vertexColors = true; b.m.material.needsUpdate = true; a.body = new Skin(refine(...remesh(b.p, b.n, .078), y => y < .32 ? 9 : .2), b.m.material, true); a.glass = new Skin(refine(...remesh(w.p, w.n, .1), () => .25), w.m.material); a.glass.mesh.castShadow = true; a.room = new THREE.Mesh(room, rm); a.room.receiveShadow = true; a.room.userData.zone = 'out'; a.room.visible = false; a.g.add(a.body.mesh, a.glass.mesh, a.room);
      const mid = (S, t, o) => { o.set(0, 0, 0); for (let k = 0; k < 3; k++) { const j = S.ix0[t * 3 + k] * 3; o.x += S.p0[j] / 3; o.y += S.p0[j + 1] / 3; o.z += S.p0[j + 2] / 3; } return o; }, nrm = (S, t) => l2.fromArray(S.n0, S.ix0[t * 3] * 3);
      a.lid = []; const mir = [[], []]; for (let t = 0; t < a.body.ix.length / 3; t++) { mid(a.body, t, l1); if (Math.abs(l1.z) > .89 && l1.y > .92 && l1.y < 1.08) mir[l1.z > 0 ? 1 : 0].push(t); else if (nrm(a.body, t).y > .8 && l1.y > .9 && l1.y < 1.04 && inCab(l1.x, l1.z)) a.lid.push(t); } a.mirrors = mir.map((tris, i) => ({ tris, c: V(.75, 1, i ? .91 : -.91), dead: false }));
      for (let i = 0; i < 6; i++) a.panes.push({ tris: [], edge: new Set(), hp: 0, dead: false, heat: 0, marks: [] }); const who = new Int8Array(a.glass.ix.length / 3).fill(-1); for (let t = 0; t < who.length; t++) { mid(a.glass, t, l1); const k = pane(l1.x, nrm(a.glass, t).z); who[t] = k; if (k >= 0) a.panes[k].tris.push(t); }
      // Rand je Scheibe nach Lage, nicht nach Eckpunkt: an Facetten liegen mehrere Eckpunkte aufeinander
      const E = new Map(), pk = new Map(), G0 = a.glass.p0, at = i => { const k = [0, 1, 2].map(j => Math.round(G0[i * 3 + j] * 1e3)).join(); return pk.get(k) ?? (pk.set(k, pk.size), pk.size - 1); }; who.forEach((k, t) => { for (let e = 0; e < 3; e++) { const A = at(a.glass.ix0[t * 3 + e]), B = at(a.glass.ix0[t * 3 + (e + 1) % 3]), q = Math.min(A, B) * 1e6 + Math.max(A, B); (E.get(q) || E.set(q, []).get(q)).push(t); } }); for (const L of E.values()) if (L.length < 2 || who[L[0]] !== who[L[1]]) for (const t of L) if (who[t] >= 0) a.panes[who[t]].edge.add(t);
      // Strahlen treffen das unverbeulte Ausgangsnetz, dazu Radscheiben und die Wanne
      const T = [], K = [], tri = (p, k) => { for (let i = 0; i < p.length; i += 9) { l1.set(p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]); l2.set(p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]); l3.crossVectors(l1, l2); if (l3.lengthSq() < 1e-12) continue; l3.normalize(); T.push(p[i], p[i + 1], p[i + 2], l1.x, l1.y, l1.z, l2.x, l2.y, l2.z, l3.x, l3.y, l3.z); K.push(k); } }; tri(b.p, 0); tri(w.p, 1);
      for (const x of [-1.32, 1.3]) for (const s of [-1, 1]) { const g = new THREE.CircleGeometry(.32, 16).toNonIndexed(); if (s < 0) g.rotateY(Math.PI); g.translate(x, .33, s * .85); tri(g.attributes.position.array, 2); } tri(room.attributes.position.array.subarray(0, 36 * 3), 3); a.T = new Float32Array(T); a.K = new Uint8Array(K);
      // Anbauteile bleiben im Levelnetz: Scheinwerfer, Rücklichter, Kennzeichen
      const P = pos.array, parts = new Map(); for (const m of meshes) { if (paints.includes(m) || !m.geometry.attributes.tint) continue; const I = m.geometry.index.array, seen = new Set(); for (const v of I) { if (seen.has(v)) continue; seen.add(v); if (Math.abs(P[v * 3] - x) > 2.6 || Math.abs(P[v * 3 + 2] - z) > 2.6) continue; l1.fromArray(P, v * 3).applyMatrix4(a.inv); if (Math.abs(l1.x) < 2.03 || Math.abs(l1.x) > 2.3 || l1.y < .38 || l1.y > .9 || Math.abs(l1.z) > .8) continue; const k = (l1.x > 0 ? 'v' : 'h') + (l1.y > (l1.x > 0 ? .58 : .65) ? l1.z > 0 ? 'r' : 'l' : 'k'); (parts.get(k) || parts.set(k, []).get(k)).push(v); } }
      for (const [k, ids] of parts) { ids.sort((p, q) => p - q); const c = V(); for (const v of ids) c.add(l1.fromArray(P, v * 3)); c.divideScalar(ids.length).applyMatrix4(a.inv); const o = { ids, c, save: new Float32Array(ids.flatMap(v => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]])), off: V(), dead: false, front: k[0] === 'v' }; (k[1] === 'k' ? a.bits : a.lamps).push(o); }
      this.raw.set(a, [...b.ids, ...w.ids]); const c = colliders.find(c => c.kind === 'metal' && Math.abs((c.min.x + c.max.x) / 2 - x) < .05 && Math.abs((c.min.z + c.max.z) / 2 - z) < .05); c.car = a; c.min.y = 0; c.max.y = 1.53; a.col = c; a.bodyRaw = a.glassRaw = null; this.blank(a); b.m.visible = false; w.m.visible = false;
    }
    this.reset();
  }
  // Ursprüngliche Flächen im gemeinsamen Puffer zusammenklappen, sonst werfen sie weiter den alten Schatten
  blank(a) { const p = this.buf, L = this.raw.get(a).sort((x, y) => x - y); this.runs(L, (s, n) => p.array.fill(0, s * 3, (s + n) * 3)); }
  runs(L, f) { let s = L[0], e = s; const p = this.buf, go = () => { f?.(s, e - s + 1); p.addUpdateRange(s * 3, (e - s + 1) * 3); }; for (let i = 1; i < L.length; i++) { if (L[i] > e + 1) { go(); s = L[i]; } e = L[i]; } go(); p.needsUpdate = true; }
  place(o) { const p = this.buf.array; l4.copy(o.off); o.ids.forEach((v, i) => { for (let k = 0; k < 3; k++) p[v * 3 + k] = o.dead ? 0 : o.save[i * 3 + k] + l4.getComponent(k); }); this.runs(o.ids); }
  reset() { for (const a of this.cars) { a.body.reset(); a.glass.reset(); Object.assign(a, { open: false, dmg: 0, hood: 0, alarm: 0, rang: false, beep: 0, snd: 0, mute: false }); a.room.visible = false; for (const p of a.panes) { p.dead = false; p.hp = 2.6; p.heat = 0; p.marks = []; } for (const m of a.mirrors) m.dead = false; for (const o of [...a.lamps, ...a.bits]) if (o.dead || o.off.lengthSq()) { o.dead = false; o.off.set(0, 0, 0); this.place(o); } } }
  demo(on) { for (const a of this.cars) a.room.visible = on || a.open || a.lamps.some(l => l.dead); if (on) { this.cracks.put(V(0, 1, 0), UP, .1); this.scratch.put(V(0, 1, 0), UP, .1); } }
  // ---------- Kollision ----------
  local(a, x, z) { x -= a.x; z -= a.z; return [x * a.co - z * a.si, x * a.si + z * a.co]; }
  // Kreis aus dem gedrehten Grundriss schieben
  push(a, p, r) { const [x, z] = this.local(a, p.x, p.z), X = clamp(x, -2.2, 2.2), Z = clamp(z, -.88, .88); let dx = x - X, dz = z - Z, d = dx * dx + dz * dz, nx, nz; if (d >= r * r) return; if (d > 1e-9) { d = Math.sqrt(d); nx = X + dx / d * r; nz = Z + dz / d * r; } else if (2.2 - Math.abs(x) < .88 - Math.abs(z)) { nx = (x < 0 ? -1 : 1) * (2.2 + r); nz = z; } else { nx = x; nz = (z < 0 ? -1 : 1) * (.88 + r); } p.x = a.x + nx * a.co + nz * a.si; p.z = a.z - nx * a.si + nz * a.co; }
  covers(a, wx, wz, r) { const [x, z] = this.local(a, wx, wz); return Math.abs(x) < 2.2 + r && Math.abs(z) < .88 + r; }
  // Höhe der Oberseite: Haube, Scheibe, Dach, Heck
  top(x, z) { const k = Math.abs(z) < .72 ? x > .2 ? 1.5 - (x - .2) / .8 * .5 : x < -1.2 ? 1.5 - (-1.2 - x) / .66 * .48 : 1.5 : 0, h = x > .95 ? 1.01 - clamp((x - .95) / 1.2) * .26 : 1.03; return Math.max(k, h); }
  lie(a, p, r) { const [x, z] = this.local(a, p.x, p.z), u = this.top(x, z) + r - p.y, e = 2.2 + r - Math.abs(x), f = .88 + r - Math.abs(z); if (u <= 0 || e <= 0 || f <= 0) return; if (u <= e && u <= f) { p.y += u; return; } const s = e < f ? (x < 0 ? -e : e) : 0, t = e < f ? 0 : z < 0 ? -f : f; p.x += s * a.co + t * a.si; p.z += -s * a.si + t * a.co; }
  ray(a, o, d, max) {
    l1.copy(o).applyMatrix4(a.inv); l2.copy(d).transformDirection(a.inv); const ox = l1.x, oy = l1.y, oz = l1.z, dx = l2.x, dy = l2.y, dz = l2.z, { T, K } = a; let best = max, hit = -1, part = 0;
    for (let i = 0, j = 0; i < K.length; i++, j += 12) { const k = K[i]; if (k === 3 && !a.open) break; const nx = T[j + 9], ny = T[j + 10], nz = T[j + 11], q = dx * nx + dy * ny + dz * nz; if (k === 1 ? Math.abs(q) < 1e-6 : q > -1e-6) continue; const t = ((T[j] - ox) * nx + (T[j + 1] - oy) * ny + (T[j + 2] - oz) * nz) / q; if (t < 0 || t >= best) continue;
      const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t, px = x - T[j], py = y - T[j + 1], pz = z - T[j + 2], e1 = T[j + 3], e2 = T[j + 4], e3 = T[j + 5], f1 = T[j + 6], f2 = T[j + 7], f3 = T[j + 8], a11 = e1 * e1 + e2 * e2 + e3 * e3, a12 = e1 * f1 + e2 * f2 + e3 * f3, a22 = f1 * f1 + f2 * f2 + f3 * f3, b1 = px * e1 + py * e2 + pz * e3, b2 = px * f1 + py * f2 + pz * f3, D = a11 * a22 - a12 * a12, u = (a22 * b1 - a12 * b2) / D, v = (a11 * b2 - a12 * b1) / D; if (u < -1e-4 || v < -1e-4 || u + v > 1.0002) continue;
      if (a.open) { if (k === 0 && ny > .8 && y > .9 && y < 1.04 && inCab(x, z)) continue; if (k === 1) { const s = pane(x, nz); if (s >= 0 && a.panes[s].dead) continue; } } best = t; hit = j; part = k; }
    if (hit < 0) return null; const p = V(ox + dx * best, oy + dy * best, oz + dz * best), n = V(T[hit + 9], T[hit + 10], T[hit + 11]), pn = part === 1 ? pane(p.x, n.z) : -1; if (n.dot(l2) > 0) n.negate();
    // Auf verbeultem Blech liegt der Treffer tiefer
    if (part === 0 && a.body.bent) best += clamp(a.body.sunk(p, l3).dot(n) / Math.min(-.3, n.dot(l2)), 0, DEEP);
    return { t: best, n: n.transformDirection(a.g.matrixWorld), kind: part === 1 && pn >= 0 ? 'glass' : part === 2 ? 'plastic' : part === 3 ? 'cloth' : 'metal', c: a.col, car: a, part: part === 1 && pn < 0 ? 0 : part, pane: pn };
  }
  // Nächste Stelle am Blech zu einem Punkt, der nur ungefähr anliegt (Möbel stoßen gegen einen groben Kasten)
  near(p, max = .4) { for (const a of this.cars) { if (!this.covers(a, p.x, p.z, max) || p.y > 1.9) continue; l1.copy(p).applyMatrix4(a.inv); let m = max * max, k = -1; const q = a.body.p; for (let j = 0; j < q.length; j += 3) { const d = (q[j] - l1.x) ** 2 + (q[j + 1] - l1.y) ** 2 + (q[j + 2] - l1.z) ** 2; if (d < m) { m = d; k = j; } } if (k >= 0) return { car: a, part: 0, pane: -1, n: V().fromArray(a.body.nn, k).transformDirection(a.g.matrixWorld), p: V().fromArray(q, k).applyMatrix4(a.g.matrixWorld) }; } return null; }
  // ---------- Schaden ----------
  // true: Glas getroffen, dort gehört kein Einschussloch hin
  hit(w, p, dir, S, quiet) {
    const a = w.car, c = V().copy(p).applyMatrix4(a.inv); if (w.part === 3) { this.fx.debris(p, w.n, [.1, .1, .11], 4); return false; }
    if (w.part === 2) { if (!quiet && a.snd <= 0) { a.snd = .05; sfx.prop('plastic', p, .4); } return false; } a.dmg += S.g; if (w.pane >= 0) { this.smack(a, w.pane, S.g, p, w.n); this.ring(a); return true; }
    const n = l4.copy(w.n).transformDirection(a.inv), d = l3.copy(dir).transformDirection(a.inv); d.multiplyScalar(.45).addScaledVector(n, -1).normalize(); this.dent(a, c, V().copy(d), S.r, S.d * rand(.85, 1.2)); if (c.x > 1 && c.y > .6) a.hood += S.g;
    for (const l of a.lamps) if (!l.dead && l.c.distanceTo(c) < .2 + S.r * .35) this.lamp(a, l, dir); for (const [i, m] of a.mirrors.entries()) if (!m.dead && m.c.distanceTo(c) < .15 + S.r * .2) this.mirror(a, m, i, dir);
    if (S.riss && Math.random() < S.riss) this.scratch.put(p, w.n, rand(.3, .55), { asp: .5, rot: rand(-.5, .5) }); if (!quiet && a.snd <= 0) { a.snd = .05; sfx.blech(p, clamp(S.dumpf ? .9 : .2 + S.g / 9), S.dumpf); }
    // Starke Schläge erschüttern auch das Glas daneben
    if (S.g > 4) a.panes.forEach((q, i) => { if (!q.dead && Math.random() < (S.g - 3) * .05) { const t = q.tris[Math.random() * q.tris.length | 0]; this.spot(a, t); if (l1.distanceTo(c) < .9) this.smack(a, i, 1.5, l1.clone().applyMatrix4(a.g.matrixWorld), l2.clone().transformDirection(a.g.matrixWorld)); } }); this.ring(a); return false;
  }
  // Mitte und Richtung eines Glasdreiecks in l1, l2
  spot(a, t) { const S = a.glass; l1.set(0, 0, 0); for (let k = 0; k < 3; k++) { const j = S.ix0[t * 3 + k] * 3; l1.x += S.p[j] / 3; l1.y += S.p[j + 1] / 3; l1.z += S.p[j + 2] / 3; } l2.fromArray(S.nn, S.ix0[t * 3] * 3); }
  dent(a, c, d, r, depth) {
    depth *= 1 - Math.min(1, a.body.sunk(c, l1).length() / DEEP); if (depth < .0008) return; const s = rand(6.28), f = 2.2 / r, R = r * r, k = (x, y, z) => { const q = ((x - c.x) ** 2 + (y - c.y) ** 2 + (z - c.z) ** 2) / R; return q >= 1 ? 0 : depth * (1 - q) ** 1.6 * (1 + .32 * Math.sin(x * f * 1.7 + y * f + s) * Math.sin(z * f * 1.3 - y * f * 1.9 + s * 2)); };
    a.body.bend(c, r, d, k); if (c.y + r > 1) a.glass.bend(c, r, d, k); const w = V().copy(d).transformDirection(a.g.matrixWorld); for (const o of [...a.lamps, ...a.bits]) { const q = o.dead ? 0 : k(o.c.x, o.c.y, o.c.z); if (q > .001) { o.off.addScaledVector(w, q); this.place(o); } }
    // Löcher, Blut und Schrammen wandern mit dem Blech
    const g = V().copy(c).applyMatrix4(a.g.matrixWorld), v = V(), q = V(); for (const set of this.fx.sets) for (const e of set.e) if (e && e.p.distanceToSquared(g) < R) { v.copy(e.p).applyMatrix4(a.inv); const h = k(v.x, v.y, v.z); if (h > .0005) set.move(e, q.copy(e.p).addScaledVector(w, h), e.q); }
  }
  smack(a, i, g, p, n) { const q = a.panes[i]; if (q.dead) return; q.hp -= g; if (q.hp <= 0) { this.shatter(a, i); return; } if (q.marks.length < 4) q.marks.push(this.cracks.put(p, n, rand(.38, .62))); if (a.snd <= 0) { a.snd = .05; sfx.knacks(p); } this.fx.debris(p, n, GLAS, 3); }
  shatter(a, i) {
    const q = a.panes[i], { fx } = this; if (q.dead) return; q.dead = true; for (const e of q.marks) this.cracks.drop(e); q.marks = []; const gone = q.tris.filter(t => !q.edge.has(t) || Math.random() < .7), c = V(), M = a.g.matrixWorld; a.glass.hide(gone);
    for (let k = 0; k < 70; k++) { this.spot(a, q.tris[Math.random() * q.tris.length | 0]); const p = l1.clone().applyMatrix4(M), n = l2.clone().transformDirection(M); c.addScaledVector(p, 1 / 70); const o = rand(-1.2, 2.2); fx.drops.emit(p, V(n.x * o + rand(-.7, .7), rand(-.3, 1.5), n.z * o + rand(-.7, .7)), { life: rand(.8, 2.4), size: rand(.008, .026), color: GLAS }); if (k % 5 === 0) fx.sparks(p, n, 1, [1.6, 2, 2.2]); }
    if (!a.open) { a.open = true; a.body.hide(a.lid); } a.room.visible = true; sfx.scheibe(c);
  }
  lamp(a, l, dir) { l.dead = true; this.place(l); a.room.visible = true; const p = l.c.clone().applyMatrix4(a.g.matrixWorld).add(l.off), n = V(l.front ? 1 : -1, 0, 0).transformDirection(a.g.matrixWorld); this.fx.debris(p, n, l.front ? [.6, .66, .68] : [.5, .02, .015], 22); this.fx.sparks(p, n, 12, [6, 4, 1.6]); sfx.glass(p); }
  mirror(a, m, i, dir) { m.dead = true; a.body.hide(m.tris); const p = m.c.clone().applyMatrix4(a.g.matrixWorld), g = new THREE.Mesh(this.mg ||= new THREE.BoxGeometry(.16, .1, .1), a.body.mesh.material); if (!this.mg.attributes.color) this.mg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(72).fill(1), 3)); g.castShadow = g.receiveShadow = true; g.quaternion.copy(a.g.quaternion); this.hooks.gibs().piece(g, p, V(dir.x * 3 + rand(-1, 1), rand(1.5, 3.5), dir.z * 3 + rand(-1, 1)), .05, 30, { dry: true }); this.fx.debris(p, UP, GLAS, 10); sfx.prop('plastic', p, .7); }
  // Feuer schwärzt den Lack, Glas springt in der Hitze
  scorch(w, p, dt, r = .5) { const a = w.car; if (w.part > 1) return; if (w.pane >= 0) { const q = a.panes[w.pane]; if ((q.heat += dt) > .35 && !q.marks.length || q.heat > 1.3) this.smack(a, w.pane, q.heat > 1.3 ? 9 : .5, p, w.n); return; } this.soot(a, l1.copy(p).applyMatrix4(a.inv), r, dt * 1.1); a.dmg += dt * 2; this.ring(a); }
  soot(a, c, r, k) { const S = a.body, { p, c: C } = S; for (let j = 0; j < p.length; j += 3) { const q = ((p[j] - c.x) ** 2 + (p[j + 1] - c.y) ** 2 + (p[j + 2] - c.z) ** 2) / (r * r); if (q >= 1) continue; const v = C[j] + (.05 - C[j]) * Math.min(1, k * (1 - q)); C[j] = C[j + 1] = C[j + 2] = v; } S.g.attributes.color.needsUpdate = true; }
  // Druckwelle: Strahlen auf die zugewandte Seite
  boom(C, R, ray) { const o = V(C.x, 1, C.z), d = V(); for (const a of this.cars) { let n = 0; for (let i = 0; i < 22; i++) { const x = rand(-2.1, 2.1), z = rand(-.8, .8); d.set(a.x + x * a.co + z * a.si, rand(.4, 1.35), a.z - x * a.si + z * a.co).sub(o); const l = d.length(); d.divideScalar(l); const k = 1 - l / R; if (k <= 0) continue; const w = ray(o, d, l + 1); if (w.car !== a) continue; const p = o.clone().addScaledVector(d, w.t); this.hit(w, p, d, { r: .3 + .2 * k, d: .07 * k, g: 7 * k }, true); if (w.part === 0) { l1.copy(p).applyMatrix4(a.inv); this.soot(a, l1, .7, k * .6); } n++; } if (n) sfx.blech(V(a.x, .8, a.z), 1, true); } }
  // ---------- Alarm, Dampf ----------
  ring(a) { if (!a.horn || a.rang || a.dmg < 6) { if (a.alarm > 0 && a.dmg > 42 && !a.mute) { a.mute = true; a.alarm = Math.min(a.alarm, 1.1); } return; } a.rang = true; a.alarm = 7.5; a.beep = .25; this.hooks.feed('Alarmanlage ausgelöst'); }
  update(dt) {
    for (const a of this.cars) { a.snd -= dt; if (a.alarm > 0) { a.alarm -= dt; if ((a.beep -= dt) < 0) { a.beep = .46; a.tick = !a.tick; sfx.hupe(l1.set(a.x, .8, a.z), a.horn * (a.tick ? 1 : .8), a.mute ? clamp(a.alarm) * .6 + .25 : 1); for (const l of a.lamps) if (!l.dead) this.fx.glow.emit(l2.copy(l.c).applyMatrix4(a.g.matrixWorld).add(l.off).addScaledVector(l3.set(l.front ? .12 : -.12, 0, 0).transformDirection(a.g.matrixWorld), .12), V(), { life: .3, size: .48, g: 0, color: [1.3, .45, .05] }); } }
      if (a.hood > 11 && this.hooks.near(a) < 15 && Math.random() < dt * 9) { l1.set(rand(1.1, 1.8), .98, rand(-.5, .5)).applyMatrix4(a.g.matrixWorld); this.fx.smoke(l1, UP, 1, .11, .07); } }
  }
}
