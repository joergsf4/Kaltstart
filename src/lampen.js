import * as THREE from 'three/webgpu';
import { If } from 'three/tsl';
// Punktlicht, das im Shader übersprungen wird, wo es nicht hinreicht oder gerade aus ist. Jenseits der Reichweite ist sein Beitrag
// ohnehin genau null, das Bild ändert sich also nicht. Bei 15 Lampen treffen meist nur zwei bis vier einen Bildpunkt.
// Die erste Lampe je Shader bleibt ohne Abfrage: Mit ihr entstehen die Zwischenwerte (Normale, Rauheit, Blickrichtung ...), die sich alle
// Lampen teilen. Lägen sie in einer Abfrage, wären sie dort, wo die erste Lampe nicht hinreicht, leer und alle anderen dunkel.
const seen = new WeakSet();
class NearLightNode extends THREE.PointLightNode {
  static get type() { return 'NearLightNode'; }
  setup(builder) { if (!seen.has(builder)) { seen.add(builder); return super.setup(builder); } const c = this.baseColorNode || this.colorNode; If(this.getLightVector(builder).length().lessThan(this.cutoffDistanceNode).and(c.r.add(c.g).add(c.b).greaterThan(0)), () => { super.setup(builder); }); }
}
export const nearLights = () => { THREE.PointLight.prototype._lightNode = NearLightNode; };
