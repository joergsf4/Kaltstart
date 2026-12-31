import { Fn, If, float, int, uint, floor, mix, select } from 'three/tsl';
// Perlin-Rauschen wie mx_noise_float (gleiche Kantengradienten, gleicher Wertebereich), aber mit einem kurzen Hash statt Bob Jenkins.
// Der Hash läuft achtmal je Aufruf und war der teuerste Teil der Schmutz- und Blutmaterialien.
const corner = (h, x, y, z) => {
  const k = h.bitXor(h.shiftRight(uint(15))).mul(uint(0x2c1b3c6d)).toVar(), b = k.shiftRight(uint(27)).toVar(), e = b.bitAnd(uint(15)).toVar();
  const u = select(e.lessThan(uint(8)), x, y), v = select(e.lessThan(uint(4)), y, select(e.equal(uint(12)).or(e.equal(uint(14))), x, z));
  return select(e.bitAnd(uint(1)).equal(uint(1)), u.negate(), u).add(select(e.bitAnd(uint(2)).equal(uint(2)), v.negate(), v));
};
export const noise = Fn(([p]) => {
  const i = floor(p).toVar(), f = p.sub(i).toVar(), g = f.sub(1).toVar(), w = f.mul(f).mul(f).mul(f.mul(f.mul(6).sub(15)).add(10)).toVar();
  const X = uint(int(i.x)).mul(uint(0x8da6b343)).toVar(), Y = uint(int(i.y)).mul(uint(0xd8163841)).toVar(), Z = uint(int(i.z)).mul(uint(0xcb1ab31f)).toVar();
  const X1 = X.add(uint(0x8da6b343)).toVar(), Y1 = Y.add(uint(0xd8163841)).toVar(), Z1 = Z.add(uint(0xcb1ab31f)).toVar();
  const c = (a, b, d) => corner((a ? X1 : X).bitXor(b ? Y1 : Y).bitXor(d ? Z1 : Z), a ? g.x : f.x, b ? g.y : f.y, d ? g.z : f.z);
  const lay = d => mix(mix(c(0, 0, d), c(1, 0, d), w.x), mix(c(0, 1, d), c(1, 1, d), w.x), w.y);
  return mix(lay(0), lay(1), w.z).mul(.982);
}).setLayout({ name: 'rauschen', type: 'float', inputs: [{ name: 'p', type: 'vec3' }] });
// Blutmaske aus zwei Rauschlagen (p grob, q fein); k = Pegel 0..1. Ohne Blut wird gar nicht gerechnet
export const bloodMask = (k, p, q, soft) => Fn(() => { const r = float(0).toVar(), l = float(k).toVar(); If(l.greaterThan(.002), () => { r.assign(noise(p).mul(.6).add(noise(q).mul(.4)).mul(.5).add(.5).sub(l.oneMinus()).div(soft).clamp().toVar()); r.assign(r.mul(r).mul(float(3).sub(r.mul(2)))); }); return r; })().toVar();
