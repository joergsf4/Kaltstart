import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
// Unbewegte Einzelteile einer Gruppe je Material zu einem Netz verschmelzen: gleiches Bild, weniger Zeichenaufrufe.
// Untergruppen und Instanznetze bleiben, wie sie sind. from/to begrenzen auf einen Teil der Kinder.
export function fuse(g, from = 0, to = Infinity) {
  const B = new Map(); for (const o of g.children.slice(from, to)) { if (o.constructor !== THREE.Mesh || o.children.length || Array.isArray(o.material)) continue; const k = [o.material.uuid, o.castShadow, o.receiveShadow, o.visible, o.renderOrder].join(); (B.get(k) || B.set(k, []).get(k)).push(o); }
  for (const L of B.values()) {
    if (L.length < 2) continue; const parts = L.map(o => { o.updateMatrix(); const s = o.geometry, q = new THREE.BufferGeometry(), n = s.attributes.position.count; for (const [k, w] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) { const a = s.attributes[k]; if (!a && k === 'color') continue; q.setAttribute(k, a ? new THREE.BufferAttribute(new Float32Array(a.array.subarray(0, n * w)), w) : new THREE.BufferAttribute(new Float32Array(n * w), w)); } q.setIndex(s.index ? Array.from(s.index.array) : Array.from({ length: n }, (_, i) => i)); q.applyMatrix4(o.matrix); if (o.matrix.determinant() < 0) { const i = q.index.array; for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 1]; i[k + 1] = t; } } return q; });
    const f = L[0], m = new THREE.Mesh(mergeGeometries(parts), f.material); m.castShadow = f.castShadow; m.receiveShadow = f.receiveShadow; m.visible = f.visible; m.renderOrder = f.renderOrder; g.children[g.children.indexOf(f)] = m; m.parent = g; f.parent = null; for (const o of L.slice(1)) g.remove(o); parts.forEach(q => q.dispose());
  }
  return g;
}
export const fuseAll = g => { g.traverse(o => { if (!o.isMesh) fuse(o); }); return g; };
// Reine Schattennetze liegen auf einer eigenen Ebene, die nur die Schattenkameras sehen
export const SHADE = 11, shadeMat = [new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial({ side: THREE.BackSide }), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })];
