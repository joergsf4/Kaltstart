import { BufferGeometry, BufferAttribute, Float32BufferAttribute } from 'three'; // nur der Kern: läuft auch im Worker
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
// Signed-Distance-Bausteine + Surface-Nets-Vernetzung
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const ell = (x, y, z, cx, cy, cz, rx, ry, rz) => { x = (x - cx); y = (y - cy); z = (z - cz); const k0 = Math.hypot(x / rx, y / ry, z / rz), k1 = Math.hypot(x / rx / rx, y / ry / ry, z / rz / rz); return k1 < 1e-6 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1; };
export const cap = (x, y, z, a, b, r1, r2, sq = 1) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2]; const h = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz))); return Math.hypot(px - bx * h, py - by * h, (pz - bz * h) * sq) - (r1 + (r2 - r1) * h); };
export function mesh(f, lo, hi, s) {
  const nx = Math.ceil((hi[0] - lo[0]) / s) + 1, ny = Math.ceil((hi[1] - lo[1]) / s) + 1, nz = Math.ceil((hi[2] - lo[2]) / s) + 1, d = new Float32Array(nx * ny * nz);
  const B = 6, lim = B * s * 2.2; // grobe Blöcke weit weg von der Oberfläche werden nur einmal ausgewertet
  for (let bz = 0; bz < nz; bz += B) for (let by = 0; by < ny; by += B) for (let bx = 0; bx < nx; bx += B) { const h = (B - 1) / 2, q = f(lo[0] + (bx + h) * s, lo[1] + (by + h) * s, lo[2] + (bz + h) * s), far = Math.abs(q) > lim; for (let z = bz; z < Math.min(nz, bz + B); z++) for (let y = by; y < Math.min(ny, by + B); y++) for (let x = bx; x < Math.min(nx, bx + B); x++) d[x + y * nx + z * nx * ny] = far ? q : f(lo[0] + x * s, lo[1] + y * s, lo[2] + z * s); }
  const id = new Int32Array(d.length).fill(-1), pos = [], ix = [], o = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const c = x + y * nx + z * nx * ny; let m = 0; for (let k = 0; k < 8; k++) if (d[c + o[k]] < 0) m |= 1 << k; if (m === 0 || m === 255) continue;
    let X = 0, Y = 0, Z = 0, n = 0; for (const [a, b] of E) { const A = m >> a & 1, B = m >> b & 1; if (A === B) continue; const da = d[c + o[a]], t = da / (da - d[c + o[b]]); const ax = a & 1, ay = a >> 1 & 1, az = a >> 2; X += ax + ((b & 1) - ax) * t; Y += ay + ((b >> 1 & 1) - ay) * t; Z += az + ((b >> 2) - az) * t; n++; }
    id[c] = pos.length / 3; pos.push(lo[0] + (x + X / n) * s, lo[1] + (y + Y / n) * s, lo[2] + (z + Z / n) * s);
  }
  const q = (a, b, c, e, flip) => { if (a < 0 || b < 0 || c < 0 || e < 0) return; flip ? ix.push(a, c, b, a, e, c) : ix.push(a, b, c, a, c, e); }, sx = 1, sy = nx, sz = nx * ny;
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) { const c = x + y * sy + z * sz, a = d[c] < 0; if (a !== d[c + sx] < 0) q(id[c - sy - sz], id[c - sz], id[c], id[c - sy], !a); if (a !== d[c + sy] < 0) q(id[c - sx - sz], id[c - sx], id[c], id[c - sz], !a); if (a !== d[c + sz] < 0) q(id[c - sx - sy], id[c - sy], id[c], id[c - sx], !a); }
  const g = new BufferGeometry(), nrm = new Float32Array(pos.length), e = s * .5;
  for (let i = 0; i < pos.length; i += 3) { const x = pos[i], y = pos[i + 1], z = pos[i + 2]; let a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e); const l = Math.hypot(a, b, c) || 1; nrm[i] = a / l; nrm[i + 1] = b / l; nrm[i + 2] = c / l; }
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(nrm, 3)); g.setIndex(ix); return g;
}
// Gröberes Netz: Eckpunkte in Zellen der Kantenlänge s zusammenlegen, alle Werte gemittelt, Knochengewichte vom ersten Punkt.
// full = mit Farbe und UV (Figuren in der Ferne), sonst nur für den Schattenwurf
export function coarse(g, s, full) {
  const A = g.attributes, p = A.position.array, n = p.length / 3, id = new Int32Array(n), map = new Map(), cnt = [], src = [];
  for (let i = 0; i < n; i++) { const k = (Math.floor(p[i * 3] / s) + 512) * 1048576 + (Math.floor(p[i * 3 + 1] / s) + 512) * 1024 + Math.floor(p[i * 3 + 2] / s) + 512; let j = map.get(k); if (j === undefined) { map.set(k, j = cnt.length); cnt.push(0); src.push(i); } id[i] = j; cnt[j]++; }
  const q = new BufferGeometry(), N = cnt.length;
  for (const k of full ? ['position', 'normal', 'color', 'uv'] : ['position', 'normal']) { const a = A[k].array, w = A[k].itemSize, o = new Float32Array(N * w); for (let i = 0; i < n; i++) for (let c = 0; c < w; c++) o[id[i] * w + c] += a[i * w + c] / cnt[id[i]]; if (k === 'normal') for (let j = 0; j < N * 3; j += 3) { const l = Math.hypot(o[j], o[j + 1], o[j + 2]) || 1; o[j] /= l; o[j + 1] /= l; o[j + 2] /= l; } q.setAttribute(k, new BufferAttribute(o, w)); }
  for (const k of ['skinIndex', 'skinWeight']) { const a = A[k].array, o = new a.constructor(N * 4); for (let j = 0; j < N; j++) for (let c = 0; c < 4; c++) o[j * 4 + c] = a[src[j] * 4 + c]; q.setAttribute(k, new BufferAttribute(o, 4)); }
  const X = [], ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const a = id[ix[i]], b = id[ix[i + 1]], c = id[ix[i + 2]]; if (a !== b && b !== c && a !== c) X.push(a, b, c); } q.setIndex(X); return q;
}
export const merge = L => L.length > 1 ? mergeGeometries(L) : L[0];
