-- Zeiten in Millisekunden seit 1970
CREATE TABLE runden (
  id TEXT PRIMARY KEY,
  modus TEXT NOT NULL CHECK (modus IN ('normal', 'plus')),
  start INTEGER NOT NULL
);
CREATE INDEX runden_start ON runden (start);

-- id ist die Rundennummer. Sie bleibt geheim, denn wer sie kennt, darf den Eintrag löschen.
-- Die Rohwerte bleiben erhalten, damit sich die Punkteformel später ändern lässt.
CREATE TABLE eintraege (
  id TEXT PRIMARY KEY,
  modus TEXT NOT NULL CHECK (modus IN ('normal', 'plus')),
  name TEXT NOT NULL,
  punkte INTEGER NOT NULL,
  kills INTEGER NOT NULL,
  kopf INTEGER NOT NULL,
  sek INTEGER NOT NULL,
  sieg INTEGER NOT NULL,
  zeit INTEGER NOT NULL
);
CREATE INDEX eintraege_rang ON eintraege (modus, punkte DESC, zeit);
