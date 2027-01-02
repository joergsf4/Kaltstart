// Was ein gültiges Ergebnis ist und wie viele Punkte es gibt
export const DAUER = 12 * 3600e3; // so lange gilt eine Rundennummer

// start + rate × Sekunden: mehr Gegner schickt das Spiel nicht (Abstände in director() und WAVES, mit Reserve)
// siegKills, siegSek: darunter ist ein Sieg nicht möglich
// wertbar: nur so viele Kills bringen Punkte. Gegner kommen endlos nach, sonst würde Warten belohnt
// zeit: unter so vielen Sekunden gibt es beim Sieg einen Zeitbonus
export const MODI = {
  normal: { start: 12, rate: .9, siegKills: 8, siegSek: 90, wertbar: 80, sieg: 5000, zeit: 900 },
  plus: { start: 14, rate: 1.7, siegKills: 27, siegSek: 150, wertbar: 200, sieg: 10000, zeit: 1800 },
};

export function punkte(modus, { kills, kopf, sek, sieg }) {
  const m = MODI[modus], k = Math.min(kills, m.wertbar);
  return k * 100 + Math.min(kopf, k) * 50 + (sieg ? m.sieg + Math.max(0, m.zeit - sek) * 5 : 0);
}

const SPERRE = ['hitler', 'nazi', 'heil', 'nigg', 'neger', 'fuck', 'fick', 'fotze', 'hure', 'schwuchtel', 'kanake', 'wichs'];
// Liefert den bereinigten Namen oder null
export function name(roh) {
  if (typeof roh !== 'string' || roh.length > 100) return null;
  const n = roh.normalize('NFC').replace(/\s+/g, ' ').trim(); if (!/^[\p{L}\p{N} ._-]{1,16}$/u.test(n) || !/[\p{L}\p{N}]/u.test(n)) return null;
  const flach = n.toLowerCase().replace(/[013457]/g, z => ({ 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't' })[z]).replace(/[^\p{L}]/gu, '');
  return SPERRE.some(w => flach.includes(w)) ? null : n;
}

// Liefert den Grund der Ablehnung oder null. vergangen: Sekunden seit Rundenbeginn nach der Uhr des Servers
export function fehler(modus, e, vergangen) {
  const m = MODI[modus];
  if (![e.kills, e.kopf, e.sek].every(v => Number.isSafeInteger(v) && v >= 0) || typeof e.sieg !== 'boolean') return 'Werte ungültig';
  if (e.kopf > e.kills) return 'Mehr Kopftreffer als Kills';
  if (e.sek > vergangen + 5) return 'Spielzeit länger als die Runde';
  if (e.kills > m.start + m.rate * e.sek) return 'Zu viele Kills für die Zeit';
  if (e.sieg && (e.sek < m.siegSek || e.kills < m.siegKills)) return 'Sieg nicht möglich';
  return null;
}
