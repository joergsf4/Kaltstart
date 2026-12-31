// Berechnet das indirekte Licht einmal im Browser und schreibt es nach public/licht.bin.
// Nötig nach Änderungen an Level, Materialfarben oder Lampen. Aufruf bei laufendem `npm run dev`:
//   node tools/licht.mjs [http://localhost:5188/]
import { chromium } from 'playwright-core'; import { writeFileSync } from 'node:fs';
const url = process.argv[2] || 'http://localhost:5188/', b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal'], ...(process.env.CHROME && { channel: undefined, executablePath: process.env.CHROME }) });
const p = await b.newPage(); await p.goto(url + '?test&licht'); await p.waitForFunction(() => window.G?.state === 'menu', null, { timeout: 180000 });
const d = Buffer.from(await p.evaluate(() => G.dumpLight())); writeFileSync(new URL('../public/licht.bin', import.meta.url), d); console.log(`public/licht.bin: ${d.length} Bytes`); await b.close();
