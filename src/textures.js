import * as THREE from 'three/webgpu';
import { rng, clamp, lerp, smooth } from './util.js';

// ---------- kachelbares Rauschen ----------
export function fbm(N, cx, oct, seed, gain = 0.5, cy = cx) {
  const out = new Float32Array(N * N); let amp = 1, sum = 0;
  for (let o = 0; o < oct; o++) {
    const W = cx << o, H = cy << o, r = rng(seed + o * 101), g = new Float32Array(W * H);
    for (let i = 0; i < g.length; i++) g[i] = r();
    for (let y = 0; y < N; y++) {
      const fy = y / N * H, y0 = fy | 0, ty = fy - y0, sy = ty * ty * (3 - 2 * ty), a = y0 * W, b = ((y0 + 1) % H) * W;
      for (let x = 0; x < N; x++) {
        const fx = x / N * W, x0 = fx | 0, tx = fx - x0, sx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % W;
        const p = g[a + x0] + (g[a + x1] - g[a + x0]) * sx, q = g[b + x0] + (g[b + x1] - g[b + x0]) * sx;
        out[y * N + x] += (p + (q - p) * sy) * amp;
      }
    }
    sum += amp; amp *= gain;
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}
function data(N, arr, srgb) {
  const t = new THREE.DataTexture(arr, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
// h: Höhe, col(i,h,x,y)->[r,g,b] 0..255, rough(i,h)->0..1
function surface(N, h, strength, col, rough, size, matOpts = {}) {
  const c = new Uint8Array(N * N * 4), n = new Uint8Array(N * N * 4), r = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, k = i * 4;
    const dx = (h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N]) * strength, dy = (h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]) * strength;
    const l = 1 / Math.hypot(dx, dy, 1);
    n[k] = (-dx * l * .5 + .5) * 255; n[k + 1] = (-dy * l * .5 + .5) * 255; n[k + 2] = (l * .5 + .5) * 255; n[k + 3] = 255;
    const q = col(i, h[i], x, y); c[k] = clamp(q[0], 0, 255); c[k + 1] = clamp(q[1], 0, 255); c[k + 2] = clamp(q[2], 0, 255); c[k + 3] = 255;
    const f = clamp(rough(i, h[i])) * 255; r[k] = 255; r[k + 1] = f; r[k + 2] = 0; r[k + 3] = 255;
  }
  const m = new THREE.MeshStandardNodeMaterial({ map: data(N, c, true), normalMap: data(N, n), roughnessMap: data(N, r), roughness: 1, ...matOpts });
  for (const t of [m.map, m.normalMap, m.roughnessMap]) t.repeat.set(1 / size, 1 / size);
  return m;
}
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

export const M = {}; // Materialbibliothek, UVs sind in Metern
export function buildMaterials() {
  const N = 512, big = fbm(N, 4, 5, 1), fine = fbm(N, 64, 3, 2), mid = fbm(N, 16, 4, 3), blot = fbm(N, 3, 6, 4), str = fbm(N, 96, 2, 5, .5, 4), grain = fbm(N, 40, 3, 6, .5, 2);
  const H = f => { const h = new Float32Array(N * N); for (let i = 0; i < h.length; i++) h[i] = f(i, i % N, (i / N) | 0); return h; };

  // Rauputz: dicht gesetzte weiche Körner
  const putz = H(i => smooth(.35, .75, mid[i]) * .7 + fine[i] * .45);
  const plaster = (rgb, dirt) => surface(N, putz, 2.6, (i, h) => { const g = (.86 + h * .13) * (1 - dirt * smooth(.52, .8, blot[i])); return [rgb[0] * g, rgb[1] * g, rgb[2] * g * (1 - dirt * .12 * blot[i])]; }, () => .88, .8);
  M.wall = plaster([226, 222, 214], .07); M.ochre = plaster([164, 118, 50], .1); M.facade = plaster([143, 76, 56], .16); M.sand = plaster([201, 180, 140], .12); M.ceil = plaster([222, 221, 217], .03);
  M.ceil.normalScale.set(.3, .3);
  // Teppich
  const fl = rng(9), fleck = new Float32Array(N * N).map(() => fl());
  M.carpet = surface(N, H(i => fine[i] * .7 + fleck[i] * .5), 5, (i, h) => { const g = 62 + fleck[i] * 44 + big[i] * 20 - 12 * smooth(.5, .8, blot[i]); return [g * .98, g, g * 1.03]; }, () => .98, 1.7);
  // Holz
  const wood = (a, b, boards, size, ro, gap = 1) => {
    const h = H((i, x, y) => { const bx = (x / N * boards) % 1, s = Math.min(bx, 1 - bx) * N / boards; return (s < 1.6 && gap ? 0 : .6) + grain[i] * .25; });
    const tone = rng(boards * 7 + a[0]), tn = Array.from({ length: boards }, () => tone() * .3 - .15);
    return surface(N, h, 2.4, (i, hh, x) => { const bd = (x / N * boards) | 0; const c = mix3(a, b, clamp(smooth(.3, .72, grain[(i + bd * 9173) % (N * N)]) + tn[bd])); const d = hh < .3 ? .4 : 1 - .3 * smooth(.55, .8, blot[i]); return c.map(v => v * d); }, i => ro + .2 * grain[i], size);
  };
  M.pine = wood([204, 156, 100], [178, 126, 74], 4, .5, .5); M.laminate = wood([178, 144, 108], [158, 124, 90], 6, 1.2, .36); M.walnut = wood([140, 100, 68], [112, 76, 48], 1, .7, .35, 0);
  M.bench = wood([214, 176, 110], [196, 152, 86], 3, .5, .4); M.darkwood = wood([84, 46, 30], [48, 25, 17], 4, .8, .5);
  M.greendoor = surface(N, H(i => grain[i] * .35), 2, (i) => { const g = .75 + grain[i] * .4 - .4 * smooth(.6, .8, blot[i]); return [24 * g, 84 * g, 50 * g]; }, i => .32 + .3 * mid[i], .9);
  // Kunststoff & Lack
  const plast = (rgb, ro, y = .1) => surface(256, fbm(256, 64, 2, 12), .9, (() => { const b = fbm(256, 3, 4, 21); return i => { const t = b[i] * y; return [rgb[0] * (1 - t * .5), rgb[1] * (1 - t * .8), rgb[2] * (1 - t * 2)]; }; })(), () => ro, .3);
  M.beige = plast([206, 194, 164], .52, .3); M.lightgrey = plast([188, 186, 178], .5); M.white = plast([226, 225, 220], .4, .06); M.black = plast([20, 20, 23], .42); M.grey = plast([84, 86, 92], .5); M.keys = plast([222, 214, 190], .5, .2); M.keysDark = plast([116, 108, 96], .55);
  M.blackmatte = plast([25, 25, 28], .85); M.blue = plast([34, 72, 132], .4); M.red = plast([176, 26, 22], .3); M.green = plast([42, 112, 64], .45); M.yellow = plast([222, 176, 40], .4); M.orange = plast([218, 96, 26], .4);
  const weave = (rgb, var_ = .35) => surface(256, (() => { const h = new Float32Array(65536); for (let i = 0; i < 65536; i++) { const x = i % 256, y = i >> 8; h[i] = (Math.sin(x * Math.PI / 4) * Math.sin(y * Math.PI / 4) * .5 + .5); } return h; })(), 1.2, (() => { const b = fbm(256, 6, 5, 33); return (i, h) => { const g = .7 + h * .2 + (b[i] - .5) * var_ * 2; return rgb.map(v => v * g); }; })(), () => .94, .16);
  M.redfabric = weave([164, 48, 32]); M.sofa = weave([42, 40, 46]); M.cushion = weave([176, 156, 124]); M.cloth = weave([224, 224, 226], .12); M.jacket = weave([74, 78, 74]); M.jacketY = weave([198, 170, 34]); M.tent = weave([216, 218, 224], .1); M.tent.side = THREE.DoubleSide;
  // Metall
  M.steel = surface(256, fbm(256, 4, 4, 44, .5), .6, () => [172, 174, 178], (() => { const f = fbm(256, 8, 4, 45); return i => .22 + f[i] * .3; })(), .5, { metalness: 1 });
  M.gun = surface(256, fbm(256, 40, 3, 46), .7, (() => { const f = fbm(256, 6, 5, 47); return i => { const g = 78 + smooth(.56, .74, f[i]) * 100; return [g, g, g * 1.06]; }; })(), (() => { const f = fbm(256, 6, 5, 47); return i => .2 + f[i] * .3; })(), .16, { metalness: 1 });
  M.chrome = new THREE.MeshStandardMaterial({ color: 0xc8ccd2, metalness: 1, roughness: .16 });
  M.brass = new THREE.MeshStandardMaterial({ color: 0xc79a45, metalness: 1, roughness: .28 });
  M.dark = new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: .9 });
  M.cable = new THREE.MeshStandardMaterial({ color: 0x111113, roughness: .55 });
  M.glass = new THREE.MeshStandardMaterial({ color: 0x0c1a12, roughness: .06, metalness: .1, transparent: true, opacity: .62 });
  M.pane = new THREE.MeshStandardMaterial({ color: 0x10151d, roughness: .05, metalness: .4, transparent: true, opacity: .4 });
  // Außenbereich
  const stones = H(i => smooth(.42, .7, mid[i]) * .7 + fine[i] * .5);
  M.gravel = surface(N, stones, 6, (i, h) => { const wet = smooth(.5, .7, blot[i]); const g = (46 + h * 78) * (1 - wet * .22); return [g * 1.02, g * .97, g * .88]; }, i => lerp(.92, .45, smooth(.55, .72, blot[i])), 3.1);
  M.stone = plaster([128, 122, 112], .2); M.trim = plaster([206, 196, 166], .1); M.trim.normalScale.set(.35, .35);
  M.roof = plaster([44, 40, 42], .3);
  { const tiles = (c, f, n) => { const m = new THREE.MeshStandardMaterial({ roughness: .22, map: canvas(512, 512, g => { const r = rng(n), k = 512 / n; g.fillStyle = f; g.fillRect(0, 0, 512, 512); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const q = .93 + r() * .1; g.fillStyle = `rgb(${c.map(v => v * q | 0)})`; g.fillRect(x * k + 2, y * k + 2, k - 4, k - 4); } }) }); m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping; m.userData.worldUV = true; return m; }; M.tile = tiles([222, 226, 224], '#8d8b84', 7); M.tilefloor = tiles([96, 100, 104], '#4a4844', 4); M.tilefloor.roughness = .35; }
  M.ceramic = new THREE.MeshPhysicalMaterial({ color: 0xe9ebe8, roughness: .14, clearcoat: 1, clearcoatRoughness: .05 }); M.mirror = new THREE.MeshStandardMaterial({ color: 0xd8dee2, metalness: 1, roughness: .04 }); M.carglass = new THREE.MeshPhysicalMaterial({ color: 0x07090c, roughness: .06, metalness: .3, clearcoat: 1 }); M.lightroof = new THREE.MeshStandardMaterial({ color: 0x74787a, roughness: .7 }); M.blade = new THREE.MeshStandardMaterial({ color: 0x2f4a1c, roughness: .8, side: THREE.DoubleSide });
  M.leaf = new THREE.MeshStandardMaterial({ color: 0x1d3a18, roughness: .8, side: THREE.DoubleSide });
  M.dryleaf = new THREE.MeshStandardMaterial({ roughness: .75, side: THREE.DoubleSide, alphaTest: .5, map: canvas(128, 128, g => { g.clearRect(0, 0, 128, 128); g.translate(64, 64); g.fillStyle = '#6b4020'; g.beginPath(); for (let i = 0; i <= 80; i++) { const a = i / 80 * Math.PI * 2, r = 34 + 20 * Math.abs(Math.cos(a * 2.5)) + 4 * Math.sin(a * 17); g.lineTo(Math.sin(a) * r, -Math.cos(a) * r); } g.fill(); g.strokeStyle = '#3a2110'; g.lineWidth = 3; for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.sin(a) * 46, -Math.cos(a) * 46); g.stroke(); } g.lineWidth = 5; g.beginPath(); g.moveTo(0, 0); g.lineTo(4, 62); g.stroke(); }) });
  { // Haut: Poren und feine Linien aus Worley-Rauschen
    const n = 512, h = new Float32Array(n * n).fill(1), r = rng(77), C = 46, P = Array.from({ length: C * C }, (_, i) => [((i % C) + r()) / C, ((i / C | 0) + r()) / C]); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n, v = y / n, cx = u * C | 0, cy = v * C | 0; let a = 9, b = 9; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const q = P[(cx + i + C) % C + ((cy + j + C) % C) * C]; let dx = Math.abs(q[0] - u), dy = Math.abs(q[1] - v); dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy); const d = dx * dx + dy * dy; if (d < a) { b = a; a = d; } else if (d < b) b = d; } h[y * n + x] = Math.min(1, (Math.sqrt(b) - Math.sqrt(a)) * C * 1.6); } const f = fbm(n, 24, 4, 8); for (let i = 0; i < h.length; i++) h[i] = h[i] * .55 + f[i] * .9;
    M.skin = surface(n, h, 2.6, () => [255, 255, 255], (i, q) => .5 + q * .22, 1); }
  M.skinny = weave([120, 120, 120], .2);
  return M;
}

// ---------- Leinwand-Grafik: eigene Motive ----------
export const FONT = '"Menlo","Consolas",monospace';
export function canvas(w, h, draw, opts = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.userData = { g, w, h }; Object.assign(t, opts); return t;
}
const PIX = { A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111', M: '1000111011101011000110001', N: '10011101101110011001', O: '010101101101010', P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010', W: '1000110001101011101110001', X: '101101010101101', Y: '101101010010010', Z: '111001010100111', 0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110', 4: '101101111001001', 5: '111100110001110', 6: '011100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001110', '-': '000000111000000', '!': '010010010000010', '.': '000000000000010', ' ': '000000000000000', '/': '001001010100100', '%': '101001010100101', ':': '000010000010000' };
export function pixText(g, s, x, y, k, color, center) {
  s = s.toUpperCase().replace(/Ä/g, 'AE').replace(/Ö/g, 'OE').replace(/Ü/g, 'UE'); const W = c => (PIX[c] || PIX[' ']).length / 5; if (center) x -= ([...s].reduce((a, c) => a + W(c) + 1, 0) - 1) * k / 2; g.fillStyle = color;
  for (const ch of s) { const p = PIX[ch] || PIX[' '], w = p.length / 5; for (let i = 0; i < p.length; i++) if (p[i] === '1') g.fillRect(x + (i % w) * k, y + ((i / w) | 0) * k, k + .4, k + .4); x += (w + 1) * k; }
}
function grad(g, w, h, ...cs) { const l = g.createLinearGradient(0, 0, 0, h); cs.forEach((c, i) => l.addColorStop(i / (cs.length - 1), c)); g.fillStyle = l; g.fillRect(0, 0, w, h); }
function wear(g, w, h, seed) { const r = rng(seed); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${r() < .5 ? '255,255,255' : '0,0,0'},${r() * .09})`; g.fillRect(r() * w, r() * h, r() * 30, r() * 2 + .5); } }
const art = [
  ['NEON KRAKE', (g, w, h) => { grad(g, w, h, '#12002e', '#5a0a6b', '#ff4d6d'); g.lineCap = 'round'; for (let i = 0; i < 8; i++) { g.strokeStyle = i % 2 ? '#19e3c2' : '#0fa3a3'; g.beginPath(); g.moveTo(w / 2, h * .42); for (let t = 0; t < 1; t += .05) { g.lineWidth = 26; g.lineTo(w / 2 + (i - 3.5) * 46 * t * 1.5 + Math.sin(t * 7 + i) * 22, h * .42 + t * h * .42); } g.stroke(); } g.fillStyle = '#19e3c2'; g.beginPath(); g.ellipse(w / 2, h * .36, w * .2, h * .16, 0, 0, 7); g.fill(); g.fillStyle = '#ffe14d'; g.fillRect(w * .4, h * .34, 26, 16); g.fillRect(w * .55, h * .34, 26, 16); }],
  ['TURBO MOLCH', (g, w, h) => { grad(g, w, h, '#ffcf3f', '#ff7a1a', '#a3141a'); for (let i = 0; i < 24; i++) { g.fillStyle = i % 2 ? '#ffffff22' : '#00000018'; g.beginPath(); g.moveTo(w / 2, h * .55); const a = i / 24 * 6.29; g.lineTo(w / 2 + Math.cos(a) * 900, h * .55 + Math.sin(a) * 900); g.lineTo(w / 2 + Math.cos(a + .26) * 900, h * .55 + Math.sin(a + .26) * 900); g.fill(); } g.fillStyle = '#14331f'; g.beginPath(); g.moveTo(w * .15, h * .7); g.quadraticCurveTo(w * .4, h * .3, w * .8, h * .42); g.quadraticCurveTo(w * .95, h * .5, w * .75, h * .56); g.quadraticCurveTo(w * .5, h * .6, w * .15, h * .7); g.fill(); g.fillStyle = '#ff3b2f'; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(w * (.35 + i * .07), h * (.55 - i * .018), 9, 0, 7); g.fill(); } g.fillStyle = '#fff'; g.beginPath(); g.arc(w * .77, h * .45, 13, 0, 7); g.fill(); }],
  ['MONDTRAKTOR', (g, w, h) => { grad(g, w, h, '#02030d', '#0c1a45', '#27407a'); const r = rng(4); g.fillStyle = '#fff'; for (let i = 0; i < 130; i++)g.fillRect(r() * w, r() * h * .6, r() * 3, r() * 3); g.fillStyle = '#d8d3bd'; g.beginPath(); g.arc(w * .5, h * 1.02, w * .75, 0, 7); g.fill(); g.fillStyle = '#b4ae96'; for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(w * r(), h * (.75 + r() * .2), 34 * r() + 8, 9, 0, 0, 7); g.fill(); } g.fillStyle = '#e2362b'; g.fillRect(w * .32, h * .48, w * .3, h * .1); g.fillRect(w * .32, h * .4, w * .13, h * .1); g.fillStyle = '#111'; for (const [x, s] of [[.38, 46], [.62, 30]]) { g.beginPath(); g.arc(w * x, h * .61, s, 0, 7); g.fill(); } }],
  ['LASER OMA', (g, w, h) => { grad(g, w, h, '#0b3d3a', '#0e7a68', '#f3e9c1'); g.fillStyle = '#ff2f6e'; g.fillRect(0, h * .36, w, 10); g.fillRect(0, h * .39, w, 4); g.fillStyle = '#222'; g.beginPath(); g.moveTo(w * .22, h * .82); g.lineTo(w * .5, h * .38); g.lineTo(w * .78, h * .82); g.fill(); g.fillStyle = '#e9b48d'; g.beginPath(); g.arc(w * .5, h * .36, 62, 0, 7); g.fill(); g.fillStyle = '#eee'; g.beginPath(); g.arc(w * .5, h * .31, 62, 3.1, 6.3); g.arc(w * .5, h * .2, 28, 0, 7); g.fill(); g.fillStyle = '#ff2f6e'; g.fillRect(w * .36, h * .35, w * .28, 16); }],
  ['PLATINENWALD', (g, w, h) => { grad(g, w, h, '#04140a', '#0b4a26'); const r = rng(8); g.strokeStyle = '#d9a441'; g.lineWidth = 5; for (let i = 0; i < 26; i++) { let x = 20 + i * w / 26, y = h * .86; g.beginPath(); g.moveTo(x, y); y -= r() * h * .3 + 40; g.lineTo(x, y); const d = (r() - .5) * 90; g.lineTo(x + d, y - Math.abs(d)); g.lineTo(x + d, y - Math.abs(d) - r() * 130); g.stroke(); g.fillStyle = '#ffd98a'; g.beginPath(); g.arc(x + d, y - Math.abs(d) - 90, 8, 0, 7); g.fill(); } g.fillStyle = '#f5f1d0'; g.beginPath(); g.arc(w * .7, h * .22, 46, 0, 7); g.fill(); }],
  ['BIT FRESSER', (g, w, h) => { grad(g, w, h, '#1a1a1a', '#1a1a1a'); const c = ['#e94f37', '#f6ae2d', '#2ec4b6', '#7b5ea7']; const r = rng(12); for (let y = 0; y < 15; y++)for (let x = 0; x < 12; x++) if (r() < .6 - Math.abs(y - 6) * .05) { g.fillStyle = c[(y / 3 | 0) % 4]; g.fillRect(x * w / 12 + 3, h * .14 + y * w / 15 + 3, w / 12 - 6, w / 15 - 6); } }],
];
export function poster(i) { const [name, fn] = art[i % art.length]; return canvas(384, 540, (g, w, h) => { fn(g, w, h); pixText(g, name, w / 2, h * .06, Math.min(9, w / name.length / 4.6), '#fff', true); pixText(g, 'JETZT AUF DISKETTE', w / 2, h * .94, 3, '#ffffffcc', true); wear(g, w, h, i + 3); g.strokeStyle = '#0006'; g.lineWidth = 6; g.strokeRect(0, 0, w, h); }); }
export const marquee = (name, a, b) => canvas(512, 128, (g, w, h) => { grad(g, w, h, a, b); for (let i = 0; i < 40; i++) { g.fillStyle = '#ffffff14'; g.fillRect(i * 26, 0, 9, h); } pixText(g, name, w / 2 + 5, 40, 10, '#0009', true); pixText(g, name, w / 2, 34, 10, '#fff', true); });
export const sideArt = (a, b, c, s) => canvas(256, 512, (g, w, h) => { grad(g, w, h, a, b); const r = rng(s); for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? c : '#0008'; g.beginPath(); const y = r() * h, d = r() * 120; g.moveTo(0, y); g.lineTo(w, y - d); g.lineTo(w, y - d + 24 * r()); g.lineTo(0, y + 30 * r()); g.fill(); } wear(g, w, h, s); });
export const sheet = (seed) => canvas(300, 400, (g, w, h) => { g.fillStyle = '#e9e6da'; g.fillRect(0, 0, w, h); g.strokeStyle = '#26303a'; g.lineWidth = 1.5; const r = rng(seed); g.strokeRect(14, 14, w - 28, h - 28); for (let i = 0; i < 9; i++) { const x = 40 + r() * 170, y = 60 + r() * 270; g.strokeRect(x, y, 30 + r() * 40, 24 + r() * 50); g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 30 * r()); g.lineTo(40 + r() * 220, y - 30); g.stroke(); } g.fillStyle = '#26303a'; g.font = `14px ${FONT}`; g.fillText('SCHALTPLAN ' + (seed * 37 % 900), 24, 36); });
export const whiteboard = () => canvas(1024, 512, (g, w, h) => { g.fillStyle = '#e8ebec'; g.fillRect(0, 0, w, h); g.font = 'italic 44px "Marker Felt","Comic Sans MS",cursive'; g.fillStyle = '#1b3f8f'; g.fillText('Mittwoch: Pizza bestellen!', 50, 80); g.fillText('Sicherungskasten → Lager', 50, 160); g.fillStyle = '#b01818'; g.fillText('DISKETTEN NICHT VERLEGEN', 50, 260); g.fillStyle = '#7a0c0c'; g.font = 'bold 74px "Marker Felt","Comic Sans MS",cursive'; g.save(); g.rotate(-.05); g.fillText('SIE KOMMEN WIEDER', 60, 430); g.restore(); for (let i = 0; i < 9; i++) g.fillRect(90 + i * 84, 400 + (i * 37 % 20), 4, 40 + i * 53 % 60); });
export const doorSign = () => canvas(512, 256, (g, w, h) => { g.fillStyle = '#1a0f06'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ffb347'; g.lineWidth = 8; g.strokeRect(14, 14, w - 28, h - 28); pixText(g, 'VEREINSHEIM', w / 2, 62, 9, '#ffb347', true); pixText(g, 'MITTWOCHS OFFEN', w / 2, 150, 6, '#fff1d6', true); });
export const exitSign = () => canvas(256, 128, (g, w, h) => { g.fillStyle = '#0a7a45'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.fillRect(150, 18, 64, 92); g.strokeStyle = '#fff'; g.lineWidth = 11; g.lineCap = 'round'; g.beginPath(); g.moveTo(60, 100); g.lineTo(60, 34); g.moveTo(34, 74); g.lineTo(60, 102); g.lineTo(86, 74); g.stroke(); g.fillStyle = '#0a7a45'; g.fillRect(162, 30, 40, 80); });
export const floppyLabel = () => canvas(256, 200, (g, w, h) => { grad(g, w, h, '#ffb347', '#ff3e7f', '#4b1bd1'); g.fillStyle = '#fff8'; for (let i = 0; i < 5; i++) g.fillRect(0, 60 + i * 26, w, 3 + i * 2); pixText(g, 'BOOT', w / 2, 24, 10, '#fff', true); });

export const splat = (seed, hole) => canvas(256, 256, (g, w, h) => {
  g.clearRect(0, 0, w, h); const r = rng(seed);
  if (hole) { const c = g.createRadialGradient(128, 128, 4, 128, 128, 70); c.addColorStop(0, 'rgba(5,5,5,1)'); c.addColorStop(.28, 'rgba(12,11,10,.95)'); c.addColorStop(.4, 'rgba(70,64,58,.55)'); c.addColorStop(1, 'rgba(40,36,32,0)'); g.fillStyle = c; g.fillRect(0, 0, w, h); return; }
  for (let i = 0; i < 90; i++) { const a = r() * 6.29, d = Math.pow(r(), 1.6) * 112, s = (1 - d / 130) * 26 * r() + 2; g.fillStyle = `rgba(${62 + r() * 40},${2 + r() * 6},${4 + r() * 5},${.75 + r() * .25})`; g.beginPath(); g.ellipse(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, s * (1 + r()), s * .8, a, 0, 7); g.fill(); }
});
// Blut: sternförmiger Spritzer mit Zungen und Tröpfchen, Lache, Läufer an der Wand, Sohlenabdruck
const bloodFill = (r, a = 1) => `rgba(${74 + r() * 42 | 0},${r() * 5 | 0},${3 + r() * 5 | 0},${a})`;
export const gush = seed => canvas(512, 512, (g, w, h) => {
  g.clearRect(0, 0, w, h); const r = rng(seed); g.translate(256, 256);
  for (let i = 0; i < 46; i++) { const a = r() * 6.29, l = 60 + Math.pow(r(), 1.7) * 178, b = 5 + r() * 17; g.fillStyle = bloodFill(r); g.beginPath(); g.moveTo(Math.cos(a + 1.57) * b, Math.sin(a + 1.57) * b); g.quadraticCurveTo(Math.cos(a) * l * .5 + Math.cos(a + 1.57) * b * .25, Math.sin(a) * l * .5 + Math.sin(a + 1.57) * b * .25, Math.cos(a) * l, Math.sin(a) * l); g.quadraticCurveTo(Math.cos(a) * l * .5 - Math.cos(a + 1.57) * b * .25, Math.sin(a) * l * .5 - Math.sin(a + 1.57) * b * .25, -Math.cos(a + 1.57) * b, -Math.sin(a + 1.57) * b); g.fill(); g.beginPath(); g.ellipse(Math.cos(a) * l, Math.sin(a) * l, 3 + r() * 9, 2 + r() * 5, a, 0, 7); g.fill(); }
  for (let i = 0; i < 60; i++) { const a = r() * 6.29, d = Math.pow(r(), .8) * 78; g.fillStyle = bloodFill(r, .8 + r() * .2); g.beginPath(); g.ellipse(Math.cos(a) * d, Math.sin(a) * d, 10 + r() * 26, 8 + r() * 18, a, 0, 7); g.fill(); }
  for (let i = 0; i < 190; i++) { const a = r() * 6.29, d = 90 + r() * 158, q = 1 + Math.pow(r(), 3) * 9; g.fillStyle = bloodFill(r, .7 + r() * .3); g.beginPath(); g.ellipse(Math.cos(a) * d, Math.sin(a) * d, q * (1 + r() * 1.6), q, a, 0, 7); g.fill(); }
});
export const pool = seed => canvas(512, 512, (g, w, h) => {
  g.clearRect(0, 0, w, h); const r = rng(seed), n = 72, ph = [r() * 6, r() * 6, r() * 6, r() * 6]; const R = a => 176 + 24 * Math.sin(a * 2 + ph[0]) + 18 * Math.sin(a * 3 + ph[1]) + 11 * Math.sin(a * 5 + ph[2]) + 6 * Math.sin(a * 9 + ph[3]);
  for (const [k, c] of [[1.04, 'rgba(84,3,5,.55)'], [1, 'rgba(70,2,4,.97)'], [.93, 'rgba(56,1,3,1)'], [.75, 'rgba(46,1,2,1)']]) { g.fillStyle = c; g.beginPath(); for (let i = 0; i <= n; i++) { const a = i / n * 6.2832; g.lineTo(256 + Math.cos(a) * R(a) * k, 256 + Math.sin(a) * R(a) * k); } g.fill(); }
  for (let i = 0; i < 26; i++) { const a = r() * 6.29, d = 215 + r() * 34, q = 2 + r() * 7; g.fillStyle = 'rgba(78,2,4,.95)'; g.beginPath(); g.arc(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, q, 0, 7); g.fill(); }
});
export const drips = seed => canvas(256, 512, (g, w, h) => {
  g.clearRect(0, 0, w, h); const r = rng(seed); for (let i = 0; i < 9; i++) { const x = 24 + r() * 208, l = 90 + Math.pow(r(), 1.3) * 380, b = 2.5 + r() * 5; let y = 0, o = 0; g.fillStyle = bloodFill(r, .95); g.beginPath(); g.moveTo(x - b * 1.8, 0); for (y = 0; y <= l; y += 10) { o = Math.sin(y * .02 + i) * 3; g.lineTo(x + o - b * (1.8 - Math.min(1, y / 60) * .9), y); } for (; y >= 0; y -= 10) { o = Math.sin(y * .02 + i) * 3; g.lineTo(x + o + b * (1.8 - Math.min(1, y / 60) * .9), y); } g.fill(); g.beginPath(); g.ellipse(x + Math.sin(l * .02 + i) * 3, l, b * 1.5, b * 2.5, 0, 0, 7); g.fill(); }
});
export const sole = () => canvas(128, 256, (g, w, h) => {
  g.clearRect(0, 0, w, h); const r = rng(9); g.fillStyle = 'rgba(74,2,4,.96)'; g.beginPath(); g.ellipse(66, 82, 40, 72, .05, 0, 7); g.fill(); g.beginPath(); g.ellipse(62, 208, 30, 36, 0, 0, 7); g.fill(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; for (let y = 16; y < 250; y += 15) { g.save(); g.translate(64, y); g.rotate(y < 150 ? .3 : -.2); g.fillRect(-60, 0, 120, 5); g.restore(); } for (let i = 0; i < 80; i++) { g.globalAlpha = r(); g.beginPath(); g.arc(r() * 128, r() * 256, r() * 4, 0, 7); g.fill(); }
});
export const softDot = () => canvas(64, 64, (g) => { const c = g.createRadialGradient(32, 32, 0, 32, 32, 32); c.addColorStop(0, '#fff'); c.addColorStop(.3, '#aaa'); c.addColorStop(1, '#000'); g.fillStyle = c; g.fillRect(0, 0, 64, 64); });
export const flash = () => canvas(256, 256, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); g.globalCompositeOperation = 'lighter'; const r = rng(5); g.translate(128, 128); for (let i = 0; i < 15; i++) { g.rotate(r() * 2); const l = 60 + r() * 64, c = g.createLinearGradient(0, 0, l, 0); c.addColorStop(0, 'rgba(255,225,150,.9)'); c.addColorStop(1, 'rgba(255,80,0,0)'); g.fillStyle = c; g.beginPath(); g.moveTo(0, -9); g.lineTo(l, 0); g.lineTo(0, 9); g.fill(); } const c = g.createRadialGradient(0, 0, 0, 0, 0, 60); c.addColorStop(0, '#fff'); c.addColorStop(1, 'rgba(255,120,20,0)'); g.fillStyle = c; g.beginPath(); g.arc(0, 0, 60, 0, 7); g.fill(); });

// ---------- lebende Bildschirme (eigene Mini-Demos) ----------
const R = rng(77), stars = Array.from({ length: 70 }, () => [R() * 2 - 1, R() * 2 - 1, R()]);
const demos = {
  stars(g, t, w, h) { g.fillStyle = '#04041a'; g.fillRect(0, 0, w, h); for (const s of stars) { const z = (s[2] + 1 - (t * .25) % 1) % 1 + .05; const k = 3 - z * 2.5; g.fillStyle = z < .4 ? '#fff' : '#6a8cff'; g.fillRect(w / 2 + s[0] * 60 / z, h / 2 + s[1] * 45 / z, k, k); } pixText(g, 'STERNENSTAUB', w / 2, 26 + Math.sin(t * 2) * 8, 4, '#ff8af0', true); },
  term(g, t, w, h) { g.fillStyle = '#021008'; g.fillRect(0, 0, w, h); const L = ['KALTSTART-BASIC V2', '64512 BYTES FREI', '', 'LADE "RETTUNG",8', 'FEHLER: DISK FEHLT', 'BEREIT.', 'SIE SIND IM HAUS', 'SIE SIND IM HAUS']; const n = (t * 1.2 | 0) % 14; L.slice(0, n).forEach((s, i) => pixText(g, s.replace(/"/g, ' '), 14, 14 + i * 20, 2.8, '#46ff9a')); if (t % 1 < .5) { g.fillStyle = '#46ff9a'; g.fillRect(14, 14 + Math.min(n, 8) * 20, 9, 13); } },
  jump(g, t, w, h) { grad(g, w, h, '#3b1d72', '#e2597c'); g.fillStyle = '#251147'; for (let i = 0; i < 9; i++) { const x = ((i * 57 - t * 14) % 340 + 340) % 340 - 40; g.fillRect(x, 80 + (i * 29 % 40), 40, 120); } g.fillStyle = '#2bc48a'; for (let i = 0; i < 6; i++) { const x = ((i * 80 - t * 48) % 480 + 480) % 480 - 80; g.fillRect(x, 156, 62, 40); } const y = 128 - Math.abs(Math.sin(t * 3)) * 40; g.fillStyle = '#ffe14d'; g.fillRect(90, y, 20, 24); g.fillStyle = '#111'; g.fillRect(102, y + 6, 4, 5); pixText(g, '0' + ((t * 10 | 0) % 9999), 10, 10, 3, '#fff'); },
  maze(g, t, w, h) { g.fillStyle = '#101428'; g.fillRect(0, 0, w, h); for (let y = 0; y < 9; y++)for (let x = 0; x < 13; x++) { const v = (x * 7 + y * 13 + x * y) % 5; g.fillStyle = v === 0 ? '#d96a2b' : v === 1 ? '#2c6d8f' : '#1a2140'; g.fillRect(x * 20, 8 + y * 20, 18, 18); } const k = t * 2.5, bx = (k % 13) * 20; g.fillStyle = '#101428'; g.fillRect(0, 88, bx, 18); g.fillStyle = '#49d6c4'; g.fillRect(bx - 8, 90, 16, 13); g.fillStyle = '#c9d2de'; g.fillRect(bx + 8, 93, 8, 7); g.fillStyle = '#7b3ff2'; for (let i = 0; i < 3; i++) g.fillRect(bx - 7 + i * 6, 102 + (k * 6 + i & 1) * 2, 3, 5); },
  plasma(g, t, w, h) { for (let y = 0; y < 24; y++)for (let x = 0; x < 32; x++) { const v = Math.sin(x * .3 + t) + Math.sin(y * .4 - t * 1.3) + Math.sin((x + y) * .2 + t * .7); g.fillStyle = `hsl(${v * 60 + t * 20},85%,${46 + v * 8}%)`; g.fillRect(x * 8, y * 8, 8, 8); } },
  noise(g, t, w, h) { for (let i = 0; i < 1100; i++) { const v = Math.random() * 190 | 0; g.fillStyle = `rgb(${v},${v},${v + 14})`; g.fillRect((Math.random() * 64 | 0) * 4, (Math.random() * 64 | 0) * 3, 8, 3); } },
};
export const screens = {};
export function buildScreens() {
  for (const k in demos) { const tx = canvas(256, 192, g => demos[k](g, 3, 256, 192)); tx.colorSpace = THREE.SRGBColorSpace; screens[k] = { tx, fn: demos[k], g: tx.userData.g }; }
  screens.proj = { tx: canvas(768, 456, () => { }), title: 'STROMAUSFALL', lines: [], bar: -1 };
}
let last = 0, idx = 0;
export function updateScreens(t) { // reihum aktualisieren: konstante Last
  if (t - last < .035) return; last = t; const keys = Object.keys(demos), k = screens[keys[idx++ % keys.length]]; k.g.save(); k.fn(k.g, t, 256, 192); k.g.restore(); k.tx.needsUpdate = true;
  if (idx % 6 === 0) drawProj(t);
}
export function drawProj(t) {
  const s = screens.proj, g = s.tx.userData.g, w = 768, h = 456; g.fillStyle = '#10204a'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#2f58a8'; g.lineWidth = 2; for (let i = 0; i < 16; i++) { const z = ((i / 16 + t * .06) % 1) ** 2; g.beginPath(); g.moveTo(0, h * .62 + z * h * .38); g.lineTo(w, h * .62 + z * h * .38); g.stroke(); } for (let i = -10; i <= 10; i++) { g.beginPath(); g.moveTo(w / 2 + i * 16, h * .62); g.lineTo(w / 2 + i * 120, h); g.stroke(); }
  pixText(g, s.title, w / 2, 56, Math.min(13, 175 / s.title.length), '#ffdf6b', true); s.lines.forEach((l, i) => pixText(g, l, w / 2, 160 + i * 44, 5, '#bfe4ff', true));
  if (s.bar >= 0) { g.strokeStyle = '#fff'; g.lineWidth = 4; g.strokeRect(120, 330, w - 240, 44); g.fillStyle = '#5ff0c8'; for (let i = 0; i < 24 * s.bar; i++) g.fillRect(128 + i * 21.4, 338, 17, 28); }
  s.tx.needsUpdate = true;
}
