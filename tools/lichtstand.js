// Prüfsumme der Dateien, von denen das vorberechnete Licht abhängt
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
export const FILES = ['level', 'scan', 'textures', 'assets'].map(n => new URL(`../src/${n}.js`, import.meta.url).pathname);
export const stand = () => { const h = createHash('sha256'); for (const f of FILES) h.update(readFileSync(f, 'utf8').replace(/\r/g, '')); return h.digest().readUInt32LE(0); };
