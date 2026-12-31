import { readFileSync } from 'node:fs';
import { stand, FILES } from './tools/lichtstand.js';
// Gibt dem Spiel die Prüfsumme des Levels mit, damit es erkennt, ob public/licht.bin noch passt
const licht = { name: 'licht', resolveId: id => id === 'virtual:licht' ? '\0licht' : null, load(id) { if (id !== '\0licht') return null; FILES.forEach(f => this.addWatchFile(f)); return `export default ${stand()}`; }, buildStart() { let ok = false; try { ok = readFileSync(new URL('./public/licht.bin', import.meta.url)).readUInt32LE(0) === stand(); } catch { } if (!ok) this.warn('public/licht.bin passt nicht zum Level, das Spiel rechnet das Licht beim Start selbst. Erneuern mit: node tools/licht.mjs'); } };
export default { base: './', plugins: [licht], build: { target: 'esnext', chunkSizeWarningLimit: 3000 }, worker: { format: 'es' }, server: { port: 5188 } };
