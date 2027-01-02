import { test, before, after, beforeEach } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
import { createTestHarness } from 'wrangler';
const pfad = p => fileURLToPath(new URL('../' + p, import.meta.url)), SEITE = 'https://joergsf4.github.io'; let mf, db, ip = 0;
before(async () => {
  mf = createTestHarness({ root: pfad(''), workers: [{ configPath: './wrangler.jsonc' }] }); await mf.listen();
  db = (await mf.getWorker().getEnv()).DB; const sql = readFileSync(pfad('migrations/0001_anfang.sql'), 'utf8').replace(/--.*$/gm, ''); for (const s of sql.split(';')) if (s.trim()) await db.prepare(s).run();
});
after(() => mf.close());
beforeEach(async () => { ip++; await db.batch([db.prepare('DELETE FROM runden'), db.prepare('DELETE FROM eintraege')]); });

const ruf = async (method, weg, d, kopf = {}) => { const r = await mf.fetch(weg, { method, body: d === undefined ? undefined : typeof d === 'string' ? d : JSON.stringify(d), headers: { Origin: SEITE, 'CF-Connecting-IP': '10.0.0.' + ip, ...kopf } }); const t = await r.text(); return { s: r.status, h: r.headers, d: t && JSON.parse(t) }; };
// Runde anlegen und ihren Beginn zurückdatieren
const runde = async (modus = 'normal', sek = 600) => { const { d } = await ruf('POST', '/runde', { modus }); await db.prepare('UPDATE runden SET start = start - ? WHERE id = ?').bind(sek * 1000, d.runde).run(); return d.runde; };
const E = { name: 'Testerin', kills: 40, kopf: 10, sek: 500, sieg: true }, melden = async (x = {}, modus, sek) => { const id = await runde(modus, sek); return { id, ...await ruf('POST', '/ergebnis', { runde: id, ...E, ...x }) }; };

test('Ergebnis speichern, Punkte und Platz kommen vom Server', async () => {
  const a = await melden({ punkte: 999999 }); assert.equal(a.s, 200); assert.deepEqual(a.d, { punkte: 4000 + 500 + 5000 + 2000, platz: 1 });
  assert.equal((await melden({ name: 'Zweiter', kills: 30 })).d.platz, 2); assert.equal((await melden({ name: 'Dritter', kills: 30 })).d.platz, 3);
  const { d, h } = await ruf('GET', '/bestenliste'); assert.deepEqual(d.normal.map(e => e.name), ['Testerin', 'Zweiter', 'Dritter']); assert.deepEqual(d.plus, []); assert.ok(!JSON.stringify(d).includes(a.id), 'Rundennummer ist öffentlich'); assert.equal(h.get('Access-Control-Allow-Origin'), SEITE);
});
test('Modi getrennt, höchstens 20 Einträge', async () => {
  await melden({}, 'plus'); const jetzt = Date.now(); await db.batch(Array.from({ length: 25 }, (_, i) => db.prepare("INSERT INTO eintraege VALUES (?, 'normal', 'n', ?, 1, 0, 1, 0, ?)").bind('x' + i, i, jetzt)));
  const { d } = await ruf('GET', '/bestenliste'); assert.equal(d.plus.length, 1); assert.equal(d.normal.length, 20); assert.equal(d.normal[0].punkte, 24);
});
test('Gefälschte Werte werden abgelehnt', async () => {
  for (const [x, grund] of [[{ kills: 500 }, /Kills/], [{ kopf: 41 }, /Kopftreffer/], [{ sek: 700 }, /Spielzeit/], [{ sek: 60 }, /Sieg/], [{ kills: 5, kopf: 0 }, /Sieg/], [{ kills: -1 }, /ungültig/], [{ kills: 1.5 }, /ungültig/], [{ kills: '40' }, /ungültig/], [{ sieg: 1 }, /ungültig/], [{ sek: null }, /ungültig/]]) { const r = await melden(x); assert.equal(r.s, 422, JSON.stringify(x)); assert.match(r.d.fehler, grund); }
  assert.equal((await melden({}, 'normal', 0)).s, 422, 'sofort nach dem Start');
  assert.equal((await ruf('GET', '/bestenliste')).d.normal.length, 0);
});
test('Rundennummern: erfunden, abgelaufen, doppelt, gleichzeitig', async () => {
  assert.equal((await ruf('POST', '/ergebnis', { runde: crypto.randomUUID(), ...E })).s, 404); assert.equal((await ruf('POST', '/ergebnis', { runde: "' OR 1=1", ...E })).s, 400); assert.equal((await melden({}, 'normal', 13 * 3600)).s, 404);
  const id = await runde(), L = await Promise.all([30, 50, 40].map(kills => ruf('POST', '/ergebnis', { runde: id, ...E, kills }))); assert.ok(L.every(r => r.s === 200)); const { d } = await ruf('GET', '/bestenliste'); assert.equal(d.normal.length, 1); assert.equal(d.normal[0].kills, 50, 'das bessere zählt');
});
test('Abgelaufene Runden werden aufgeräumt', async () => { const alt = await runde('normal', 13 * 3600); await ruf('POST', '/runde', { modus: 'plus' }); await new Promise(r => setTimeout(r, 200)); assert.equal(await db.prepare('SELECT id FROM runden WHERE id = ?').bind(alt).first(), null); });
test('Namen', async () => {
  for (const n of ['', '   ', '...', 'a'.repeat(17), '<b>x</b>', 'a\u202eb', 'H1tler', 7, null]) assert.equal((await melden({ name: n })).s, 422, String(n));
  await melden({ name: '  Jörg   M. ' }); assert.equal((await ruf('GET', '/bestenliste')).d.normal[0].name, 'Jörg M.');
});
test('Löschen nur mit Rundennummer', async () => { const { id } = await melden(); assert.equal((await ruf('DELETE', '/ergebnis', { runde: crypto.randomUUID() })).d.geloescht, false); assert.equal((await ruf('DELETE', '/ergebnis', { runde: id })).d.geloescht, true); assert.equal((await ruf('GET', '/bestenliste')).d.normal.length, 0); });
test('Kaputte Anfragen, fremde Seiten, Vorabfrage', async () => {
  for (const b of ['{', '[]', 'null', '']) assert.equal((await ruf('POST', '/runde', b)).s, 400, b); assert.equal((await ruf('POST', '/runde', { modus: 'constructor' })).s, 400); assert.equal((await ruf('POST', '/runde', 'x'.repeat(2000))).s, 413); assert.equal((await ruf('GET', '/nix')).s, 404);
  assert.equal((await ruf('GET', '/bestenliste', undefined, { Origin: 'https://fremd.example' })).h.get('Access-Control-Allow-Origin'), null); const o = await ruf('OPTIONS', '/ergebnis'); assert.equal(o.s, 204); assert.match(o.h.get('Access-Control-Allow-Methods'), /DELETE/);
});
test('Zu viele Anfragen werden gebremst', async () => { const L = []; for (let i = 0; i < 65; i++) L.push((await ruf('POST', '/runde', { modus: 'normal' })).s); assert.ok(L.includes(429)); assert.ok(L.slice(0, 30).every(s => s === 200)); });
