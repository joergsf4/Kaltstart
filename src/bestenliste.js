// Online-Bestenliste (Dienst: server/). Ist er nicht erreichbar, läuft das Spiel normal weiter, der eigene Rekord bleibt im Browser
import { name as sauber, punkte } from '../server/src/regeln.js';
const DIENST = import.meta.env.DEV ? 'http://localhost:8788' : 'https://kaltstart-bestenliste.kaltstart-bestenliste.workers.dev', TITEL = { normal: 'Normales Spiel', plus: 'New Game +' };
const $ = i => document.getElementById(i), zahl = n => n.toLocaleString('de-DE'); export const uhr = s => `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`;
class Absage extends Error { }
async function ruf(method, weg, daten) {
  const r = await fetch(DIENST + weg, { method, headers: daten && { 'Content-Type': 'application/json' }, body: daten && JSON.stringify(daten), signal: AbortSignal.timeout(8000) }), d = await r.json();
  if (!r.ok) throw new Absage(d.fehler || 'Fehler ' + r.status); return d;
}
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };

export function bestenliste(store, an) { // an = false: Testlauf, nichts geht ins Netz
  let lauf = null, stand = null, ladung = 0; const eigene = () => { try { const L = JSON.parse(store.get('eintraege')); return Array.isArray(L) ? L : []; } catch { return []; } };
  const api = {
    sek: 0, get lauf() { return lauf; },
    // Neue Runde. In New Game + gehört das Wiederholen einer Welle zur selben Runde
    beginn(modus) { api.sek = 0; stand = null; lauf = { modus, id: an ? ruf('POST', '/runde', { modus }).then(d => d.runde, () => null) : Promise.resolve(null) }; },
    // Ergebnis im Augenblick von Tod oder Sieg festhalten
    halt(kills, kopf, sieg) { if (!lauf) return null; const e = { kills, kopf, sek: Math.floor(api.sek), sieg }; stand = { ...e, punkte: punkte(lauf.modus, e), lauf }; const k = 'rekord.' + lauf.modus, alt = +store.get(k) || 0; stand.rekord = stand.punkte > alt; if (stand.rekord) store.set(k, stand.punkte); stand.alt = alt; return stand; },
    async zeig() { // Feld auf der Schlussseite
      const s = stand, f = $('eintrag'); f.hidden = true; $('platz').textContent = ''; if (!s) { $('punkte').textContent = ''; return; }
      $('punkte').textContent = `${zahl(s.punkte)} Punkte${s.rekord ? s.alt ? ', neuer Rekord' : '' : ` (dein Rekord: ${zahl(s.alt)})`}`; if (!s.punkte) return;
      const id = await s.lauf.id; if (stand !== s) return; if (!id) { if (an) $('platz').textContent = 'Die Online-Bestenliste ist gerade nicht erreichbar.'; return; }
      $('name').value = store.get('name') || ''; $('senden').disabled = false; f.hidden = false;
    },
    async senden() {
      const s = stand, id = await s?.lauf.id; if (!id || $('senden').disabled) return; const n = sauber($('name').value); if (!n) { $('platz').textContent = 'Bitte 1 bis 16 Buchstaben oder Ziffern, ohne Schimpfwörter.'; $('name').focus(); return; }
      $('senden').disabled = true; $('platz').textContent = 'Wird eingetragen …';
      try {
        const { kills, kopf, sek, sieg } = s, d = await ruf('POST', '/ergebnis', { runde: id, name: n, kills, kopf, sek, sieg }); store.set('name', n); const L = eigene(); if (!L.includes(id)) store.set('eintraege', JSON.stringify([...L, id].slice(-50))); if (stand !== s) return;
        $('eintrag').hidden = true; $('platz').textContent = `Platz ${d.platz} mit ${zahl(d.punkte)} Punkten.${d.punkte > s.punkte ? ' Dein besseres Ergebnis aus dieser Runde bleibt stehen.' : ''}`;
      } catch (e) { if (stand !== s) return; $('senden').disabled = false; $('platz').textContent = e instanceof Absage ? `Nicht eingetragen: ${e.message}.` : 'Keine Verbindung zur Bestenliste. Versuch es noch einmal.'; }
    },
    async offen(modus) {
      const nr = ++ladung, box = $('tafeln'); $('liste').classList.add('on'); $('weg').hidden = !eigene().length; $('weg').textContent = 'Meine Einträge löschen'; delete $('weg').dataset.sicher; $('zurueck').focus(); box.replaceChildren(el('p', 'Wird geladen …'));
      try { const d = await ruf('GET', '/bestenliste'); if (nr !== ladung) return; box.replaceChildren(...['normal', 'plus'].map(m => tafel(TITEL[m], d[m]))); } catch { if (nr === ladung) box.replaceChildren(el('p', 'Die Online-Bestenliste ist gerade nicht erreichbar.')); }
    },
    zu() { ladung++; $('liste').classList.remove('on'); },
    async loeschen() {
      const b = $('weg'), L = eigene(); if (!b.dataset.sicher) { b.dataset.sicher = 1; b.textContent = `${L.length === 1 ? 'Einen Eintrag' : L.length + ' Einträge'} wirklich löschen?`; return; }
      b.textContent = 'Wird gelöscht …'; const rest = []; for (const id of L) try { await ruf('DELETE', '/ergebnis', { runde: id }); } catch { rest.push(id); } store.set('eintraege', JSON.stringify(rest)); await api.offen(); if (rest.length) { b.hidden = false; b.textContent = 'Nicht alles gelöscht, noch einmal versuchen'; }
    },
  };
  function tafel(titel, L) {
    const s = el('section'); s.append(el('h2', titel)); if (!L.length) { s.append(el('p', 'Noch keine Einträge.')); return s; } const t = el('table'), k = el('tr'); for (const [n, c] of [['', ''], ['Name', ''], ['Punkte', 'r'], ['Kills', 'r'], ['Zeit', 'r']]) k.append(el('th', n, c)); t.append(k);
    L.forEach((e, i) => { const r = el('tr'); r.append(el('td', i + 1 + '.'), el('td', e.name), el('td', zahl(e.punkte), 'r'), el('td', e.kills, 'r'), el('td', uhr(e.sek), 'r')); if (e.sieg) { r.className = 'sieg'; r.title = 'Gewonnen'; } t.append(r); }); s.append(t, el('p', 'Türkis: gewonnen', 'klein')); return s;
  }
  $('eintrag').onsubmit = e => { e.preventDefault(); api.senden(); }; for (const i of ['best', 'obest']) $(i).onclick = () => api.offen(); $('zurueck').onclick = api.zu; $('weg').onclick = api.loeschen; addEventListener('keydown', e => { if (e.code === 'Escape') api.zu(); });
  return api;
}
