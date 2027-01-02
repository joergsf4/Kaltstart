// Bestenliste für KALTSTART
//   POST   /runde         { modus }                                  → { runde }
//   POST   /ergebnis      { runde, name, kills, kopf, sek, sieg }    → { punkte, platz }
//   GET    /bestenliste                                              → { normal: [...], plus: [...] }
//   DELETE /ergebnis      { runde }                                  → { geloescht }
import { DAUER, MODI, fehler, name, punkte } from './regeln.js';

const LAENGE = 20, UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
class Nein extends Error { constructor(status, text) { super(text); this.status = status; } }

async function koerper(req) {
  const t = await req.text(); if (t.length > 1000) throw new Nein(413, 'Anfrage zu groß');
  let d; try { d = JSON.parse(t); } catch { } if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Nein(400, 'Kein gültiges JSON');
  return d;
}
const nummer = d => { if (typeof d.runde !== 'string' || !UUID.test(d.runde)) throw new Nein(400, 'Rundennummer ungültig'); return d.runde; };

const WEGE = {
  async 'POST /runde'(req, env, ctx) {
    const { modus } = await koerper(req); if (!Object.hasOwn(MODI, modus)) throw new Nein(400, 'Modus unbekannt');
    const runde = crypto.randomUUID(), jetzt = Date.now();
    await env.DB.prepare('INSERT INTO runden (id, modus, start) VALUES (?, ?, ?)').bind(runde, modus, jetzt).run();
    ctx.waitUntil(env.DB.prepare('DELETE FROM runden WHERE start < ?').bind(jetzt - DAUER).run());
    return { runde };
  },
  // Je Runde ein Eintrag. Kommt dieselbe Runde noch einmal (Wiederholung, weitergespielt in New Game +), zählt das bessere Ergebnis
  async 'POST /ergebnis'(req, env) {
    const d = await koerper(req), id = nummer(d), jetzt = Date.now();
    const r = await env.DB.prepare('SELECT modus, start FROM runden WHERE id = ? AND start >= ?').bind(id, jetzt - DAUER).first(); if (!r) throw new Nein(404, 'Runde unbekannt oder abgelaufen');
    const n = name(d.name); if (!n) throw new Nein(422, 'Name nicht erlaubt');
    const grund = fehler(r.modus, d, (jetzt - r.start) / 1000); if (grund) throw new Nein(422, grund);
    await env.DB.prepare(`INSERT INTO eintraege (id, modus, name, punkte, kills, kopf, sek, sieg, zeit) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET name = excluded.name, punkte = excluded.punkte, kills = excluded.kills, kopf = excluded.kopf, sek = excluded.sek, sieg = excluded.sieg, zeit = excluded.zeit WHERE excluded.punkte > eintraege.punkte`)
      .bind(id, r.modus, n, punkte(r.modus, d), d.kills, d.kopf, d.sek, +d.sieg, jetzt).run();
    return env.DB.prepare(`SELECT e.punkte, 1 + (SELECT COUNT(*) FROM eintraege b WHERE b.modus = e.modus AND (b.punkte > e.punkte OR b.punkte = e.punkte AND b.zeit < e.zeit)) AS platz FROM eintraege e WHERE e.id = ?`).bind(id).first();
  },
  async 'GET /bestenliste'(req, env) {
    const q = env.DB.prepare('SELECT name, punkte, kills, kopf, sek, sieg, zeit FROM eintraege WHERE modus = ? ORDER BY punkte DESC, zeit LIMIT ?');
    const L = await env.DB.batch(Object.keys(MODI).map(m => q.bind(m, LAENGE)));
    return Object.fromEntries(Object.keys(MODI).map((m, i) => [m, L[i].results.map(e => ({ ...e, sieg: !!e.sieg }))]));
  },
  async 'DELETE /ergebnis'(req, env) {
    const id = nummer(await koerper(req));
    const [e] = await env.DB.batch([env.DB.prepare('DELETE FROM eintraege WHERE id = ?').bind(id), env.DB.prepare('DELETE FROM runden WHERE id = ?').bind(id)]);
    return { geloescht: e.meta.changes > 0 };
  },
};

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), origin = req.headers.get('Origin'), h = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', Vary: 'Origin' };
    if (origin && env.ORIGINS.split(',').includes(origin)) h['Access-Control-Allow-Origin'] = origin;
    const antwort = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: h });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...h, 'Access-Control-Allow-Methods': 'GET, POST, DELETE', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } });
    try {
      const weg = WEGE[`${req.method} ${url.pathname}`]; if (!weg) throw new Nein(404, 'Gibt es nicht');
      // Die Adresse dient nur als Zählschlüssel und wird nicht gespeichert
      if (req.method !== 'GET' && !(await env.LIMIT.limit({ key: req.headers.get('CF-Connecting-IP') || 'lokal' })).success) throw new Nein(429, 'Zu viele Anfragen, bitte kurz warten');
      return antwort(await weg(req, env, ctx));
    } catch (e) {
      if (e instanceof Nein) return antwort({ fehler: e.message }, e.status);
      console.error(e); return antwort({ fehler: 'Interner Fehler' }, 500);
    }
  },
};
