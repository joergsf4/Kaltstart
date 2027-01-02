# Bestenliste für KALTSTART

Kleiner Dienst für die Online-Bestenliste: ein Cloudflare Worker mit D1-Datenbank. Das Spiel liegt auf GitHub Pages und ruft ihn über das Netz auf. Adresse: https://kaltstart-bestenliste.kaltstart-bestenliste.workers.dev. Die Anbindung im Spiel steht in `../src/bestenliste.js`.

## Lokal

    npm install
    npm run dev     # legt die Datenbank an, startet http://localhost:8788
    npm test

Das Spiel aus `npm run dev` (Port 5188) spricht immer mit diesem lokalen Dienst, die gebaute Fassung mit dem echten.

Die Tests benutzen eine eigene Datenbank, die lokalen Einträge bleiben erhalten.

## Schnittstelle

| Aufruf | Senden | Antwort |
| --- | --- | --- |
| `POST /runde` | `modus`: `normal` oder `plus` | `runde` |
| `POST /ergebnis` | `runde`, `name`, `kills`, `kopf`, `sek`, `sieg` | `punkte`, `platz` |
| `GET /bestenliste` | | `normal` und `plus`, je die besten 20 |
| `DELETE /ergebnis` | `runde` | `geloescht` |

Fehler kommen als `{ "fehler": "…" }` mit passendem Status. `sek` ist die gespielte Zeit ohne Pausen.

Eine Rundennummer gilt 12 Stunden und ergibt höchstens einen Eintrag. Wird sie mehrmals gemeldet, zählt das bessere Ergebnis. Sie erscheint nie in der Liste: Wer sie kennt, darf den Eintrag löschen.

## Regeln

Punkteformel, Grenzwerte und gesperrte Wörter stehen in `src/regeln.js`. Ändert sich im Spiel, wie schnell Gegner nachkommen, müssen `start` und `rate` dort mitgezogen werden. Die Prüfung hält einfache Fälschungen ab, aber niemanden, der glaubwürdige Werte erfindet.

Gespeichert werden Spitzname, Ergebnis und Zeitpunkt. Die IP-Adresse dient nur als Zählschlüssel für die Begrenzung der Aufrufe und kommt nicht in die Datenbank.

## Veröffentlichen

    npx wrangler login                                # einmalig
    npx wrangler d1 migrations apply DB --remote      # nur bei neuen Dateien in migrations/
    npx wrangler deploy

Die Datenbank liegt in der EU (`wrangler d1 create kaltstart --jurisdiction eu`). `src/regeln.js` benutzt auch das Spiel: Nach einer Änderung Dienst und Spiel zusammen veröffentlichen.

Einzelnen Eintrag entfernen:

    npx wrangler d1 execute DB --remote --command "DELETE FROM eintraege WHERE name = '…'"
