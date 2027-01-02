# KALTSTART – Nachts im Vereinsheim

Ego-Shooter-Vertical-Slice in Three.js (WebGPU). Schauplatz ist das Vereinsheim des Retro Computer Dresden e.V., nachgebaut nach den Fotos der Vereinsseite, einem Raumscan (Innenraum) und Luftbildern (Hof).

**Spielen: [joergsf4.github.io/Kaltstart](https://joergsf4.github.io/Kaltstart/)** (Browser mit WebGPU, Maus und Tastatur, rund 45 MB Download). Enthält sehr viel Blut, nichts für Kinder.

## Starten

    npm install
    npm run dev        # öffnet http://localhost:5188

Fertige Fassung: `npm run build`, danach `npm run preview`. Benötigt einen Browser mit WebGPU (Chrome, Edge, Safari 26). Jeder Push auf `main` veröffentlicht die Seite neu (`.github/workflows/pages.yml`).

## Ablauf

1. Erste Welle im Vereinsheim überleben
2. Drei Startdisketten finden: Küche, WC, Pavillon im Hof
3. Disketten am Großrechner neben der Leinwand einlegen (E)
4. Startvorgang verteidigen und den Endgegner ausschalten

## Bestenliste

Nach Tod oder Sieg gibt es Punkte für Kills, Kopftreffer, Sieg und Tempo. Wer mag, trägt sich mit einem Spitznamen in die Online-Bestenliste ein, getrennt nach normalem Spiel und New Game +. Eigene Einträge lassen sich dort wieder löschen. Ohne Verbindung läuft das Spiel normal weiter. Der Dienst dazu liegt in [server/](server/README.md).

## New Game +

Nach dem ersten Sieg erscheint im Menü und im Siegbildschirm der Knopf „New Game +“. Der Browser merkt sich die Freischaltung. Das normale Spiel bleibt davon unberührt.

Die vier bekannten Waffen sind von Anfang an dabei. Nach einem Tod beginnt die laufende Welle neu.

| Welle | Auftrag |
| --- | --- |
| 1 Überstunden | Das Vereinsheim räumen |
| 2 Sicherungen raus | Drei Sicherungen finden und im Schaltkasten im Saal einsetzen (E halten) |
| 3 Stromausfall | Im Dunkeln drei Schaltkästen nacheinander umlegen. Ohne Taschenlampe (F) geht es kaum |
| 4 Notstrom | Drei Kanister zum Generator im Hof tragen. Mit Kanister geht nur Treten, E stellt ihn ab |
| 5 Datensicherung | An drei Rechnern im Kreis bleiben, bis die Sicherung durch ist |
| 6 Kernel Panic | Den Kernel ausschalten |

| Gegner | Verhalten | Was hilft |
| --- | --- | --- |
| Pascal (mit dem Lüfter) | Schnell, läuft im Zickzack, geht in die Hocke und springt dann, auch über Tische und Stühle. Prallt er gegen etwas Festes, stürzt er | Hält wenig aus |
| Das Netzteil | Entlädt sich kurz nach dem Tod und trifft alle im Umkreis | Aus der Entfernung töten, am besten neben anderen Zombies |
| Der Säurespucker | Spuckt im Bogen, die Pfützen schaden einige Sekunden | In Bewegung bleiben |
| Der Panzerschrank | Gehäuseplatten fangen Rumpftreffer ab, bis sie abfallen | Kopf und Beine, MG, Axt |
| Der Kernel | Nimmt Anlauf und rennt geradeaus, ruft Verstärkung, löscht das Licht | Ausweichen: An der Wand ist er kurz benommen |

| Taste | Waffe | Fundort | Eigenheit |
| --- | --- | --- | --- |
| 5 | MG „Nadeldrucker 24“ | Kiste im Hof, ab Welle 2 | Dauerfeuer, der Lauf erhitzt sich und streut dann stärker |
| 6 | Flammenwerfer „Lötlampe XXL“ | Kiste am Generator, ab Welle 5 | Nach knapp einer halben Sekunde steht ein Zombie in Flammen. Die meisten torkeln dann brüllend herum, etwa jeder vierte rennt brennend auf dich zu. Nach rund drei Sekunden brechen sie verkohlt zusammen und können vorher andere anstecken. Auch Boden, Wände und Möbel brennen kurz, die Gasflasche zündet. Im Regen etwas kürzere Reichweite |

Alle Werte zur Schwierigkeit stehen oben in `src/plus.js`.

## Waffen

| Taste | Waffe | Fundort | Eigenheit |
| --- | --- | --- | --- |
| 1 | Pumpflinte „Lötkolben 12“ | von Anfang an | 6 Schuss |
| 2 | Doppelflinte | Abstellraum, auf den Getränkekisten | Feuert beide Läufe auf einmal und zerreißt aus nächster Nähe. Lädt von selbst nach, der Schrot trifft abgeschwächt auch die Figur dahinter. Stark gegen Gruppen, schwach auf Entfernung |
| 3 | Feueraxt | rotes Brett an der Wand neben der Küchentür | Links schwingt sie quer, rechts spaltet sie von oben. Trennt Köpfe am Stück ab |
| 4 | Kettensäge | Hackklotz unterm Kirschbaum | Feuer gedrückt halten. Braucht Sprit, Kanister lassen Zombies fallen |

Im Menü lassen sich die Maus umkehren (hoch/runter) und die Musik lauter, leiser oder ganz aus stellen. Leertaste oder V tritt mit jeder Waffe: Figuren fliegen mehrere Meter, reißen andere und die Einrichtung mit und platzen an Wänden auf. Wer kriecht, wird zertreten. Schwere Ziele bremsen das Bein und stoßen dich zurück.

Rund 130 Möbel und Kleinteile sind beweglich: treten, anschießen, umwerfen. Schnelle Stücke verletzen Zombies. Nach mehreren Treffern zerbricht jedes Stück in seine Einzelteile, die nach einigen Sekunden verschwinden: ein Stuhl nach zwei Tritten, ein Tisch nach drei, ein Automat nach fünf. Liegt ein großes Stück wieder still, ist es ein festes Hindernis, außer es würde einen Weg versperren. Fest bleiben Großrechner, Küchenzeile, hohe Schränke und die Regale im Windfang.

Möbel halten auch Zombies auf. Loses Zeug schieben sie vor sich her und werden dabei langsamer, je schwerer das Stück ist. Kommen sie nicht weiter oder wäre der Umweg zu lang, holen sie aus: Niedriges treten sie weg, Hohes schubsen sie mit beiden Armen, Bosse deutlich kräftiger. Ihre Tritte sind schwächer als deine, beschädigen die Stücke aber ebenfalls. Trifft dich so ein Stück, wirst du gestoßen, verlierst aber kein Leben.

Die drei Autos im Hof lassen sich beschädigen, aber nicht bewegen. Blech beult dort ein, wo Schuss, Axt, Säge, Tritt, Explosion, ein geworfenes Möbel oder ein getretener Zombie trifft. Scheiben bekommen erst Sprünge und zerspringen dann, dahinter liegt ein Innenraum. Scheinwerfer, Rücklichter und Spiegel brechen ab, der Flammenwerfer schwärzt den Lack. Bei zwei Wagen geht die Alarmanlage los.

Rumpftreffer mit Axt, Säge oder naher Ladung öffnen den Bauch. Der Darm hängt an der Figur und wickelt sich ab, sobald daran gezogen wird. Draußen wäscht der Regen Blut in etwa 10 bis 25 Sekunden weg, unterm Pavillon bleibt es liegen. Mausrad wechselt die Waffe, Q nimmt die vorige. Beide Flinten teilen sich die Patronen.

Die Gasflasche am Pavillon lässt sich beschießen: Ein Streifschuss setzt sie in Brand, dann bleiben knapp zwei Sekunden. Eine volle Ladung zündet sie sofort. Die Explosion trifft alles im Umkreis von rund sieben Metern, auch dich.

Der Grill lässt sich umtreten: Die Kohlen fliegen heraus, sprühen Funken und setzen Zombies kurz in Brand. Im Regen zischen sie und kühlen in etwa zehn Sekunden aus, auch brennende Figuren gehen draußen schneller aus.

## Aufbau

| Datei | Inhalt |
| --- | --- |
| `src/main.js` | Spiellogik, Wegfindung, Bildpipeline |
| `src/level.js` | Vereinsheim, Hof, Requisiten, Licht |
| `src/scan.js` | Möbel aus dem Raumscan |
| `src/zombie.js` | Figuren, Animation, Schadensmodell, Ragdoll, abgetrennte Teile |
| `src/koerper.js`, `src/koerper.worker.js`, `src/sdf.js` | Körperformen als Distanzfelder, beim Laden parallel in Workern vernetzt |
| `src/weapon.js` | Pumpflinte, Bausteine für Handmodelle |
| `src/arsenal.js` | Doppelflinte, Axt, Kettensäge, Tritt, Waffenwechsel, Blut an Waffen |
| `src/plus.js` | New Game +: Wellen, Aufträge, neue Gegner, Endgegner. Wird erst beim ersten Start des Modus geladen |
| `src/plus-waffen.js` | MG und Flammenwerfer |
| `src/feuer.js` | Flammen und Qualm |
| `src/furniture.js` | Bewegliche Einrichtung: Starrkörperphysik, Herauslösen aus dem Levelnetz |
| `public/musik/` | Musik: „Cold Iron Advance“ für die normalen Wellen, „Terminal Overload“ für Startvorgang und Endgegner |
| `src/autos.js` | Autos im Hof: Beulen, Scheiben, Lampen, Alarm |
| `src/guts.js` | Därme als Seile |
| `src/coals.js` | Grillkohlen: Flug, Glut, Funken, Dampf |
| `src/fx.js` | Partikel, Einschusslöcher, Blut: Spritzer, Läufer, Lachen, Fußspuren, Auswaschen im Regen |
| `src/textures.js` | Materialien, Poster, Bildschirminhalte |
| `src/assets.js` | Gescannte Materialien und Modelle, Schmutz, Pfützen |
| `src/audio.js` | Synthetisierte Klänge |
| `src/taau.js` | Kantenglättung und Hochskalieren über mehrere Bilder |
| `src/lampen.js`, `src/rauschen.js`, `src/fuse.js` | Sparsame Punktlichter, schnelles Rauschen, Zusammenfassen von Netzen |
| `tools/mocap.py`, `tools/bvh.py` | Wandelt BVH-Aufnahmen in `public/mocap.json` um |
| `tools/licht.mjs` | Berechnet das Raumlicht vor und legt es in `public/licht.bin` ab |

## Leistung

- **Auflösung:** Gerechnet wird mit rund zwei Dritteln der Ausgabeauflösung, `src/taau.js` setzt daraus über mehrere Bilder das volle Bild zusammen. Unter Last sinkt nur die innere Auflösung (`TIER` in `src/main.js`), Anzeige und Ausgabe bleiben scharf.
- **Verdecktes:** Der Hauptpass übernimmt die Tiefe des Vorpasses und beleuchtet jeden Bildpunkt nur einmal.
- **Schatten:** Level und Figuren haben eigene Schattennetze auf der Ebene `SHADE`. Das Level teilt sich einen Eckpunktpuffer. Wird ein Möbel herausgelöst, verschwindet es aus Bild und Schatten zugleich.
- **Raumlicht:** Das indirekte Licht liegt fertig in `public/licht.bin`. Nach Änderungen an `level.js`, `scan.js`, `textures.js` oder `assets.js` passt die Datei nicht mehr. Der Build warnt dann, und das Spiel rechnet beim Start selbst (rund drei Sekunden länger). Erneuern bei laufendem `npm run dev`:

      node tools/licht.mjs

## Schadensmodell

Jede Schrotkugel trifft einen bestimmten Körperteil und wirkt dort.

| Treffer | Wirkung |
| --- | --- |
| Kopf | 2,1-facher Schaden. Beim tödlichen Treffer platzt der Kopf, Mütze, Brille oder Lampe fliegen weg |
| Rumpf | Voller Schaden. Eine nahe Ladung wirft um, danach steht die Figur wieder auf |
| Arm | Reißt am Ellbogen oder an der Schulter ab. Mit einem Arm schlägt die Figur schwächer zu, ohne Arme beißt sie |
| Bein | Knickt ein und hinkt. Ist es ab, fällt die Figur und kriecht weiter |

Stümpfe bluten, auch daran kann eine Figur sterben. Der Endgegner verliert Arme, aber weder Beine noch Kopf.

Treffer erzeugen am getroffenen Glied ein Drehmoment aus Trefferpunkt und Schussrichtung, Drehfedern fangen es ab. Gestürzte und tote Figuren sind Ragdolls mit Massen je Körperteil. Der Impuls einer Schrotkugel ist gegenüber der Wirklichkeit gut verdoppelt (`PELLET` in `src/zombie.js`).

## Bewegungsdaten

Gang und Schläge stammen aus dem [Bandai-Namco-Research-Motiondataset](https://github.com/BandaiNamcoResearchInc/Bandai-Namco-Research-Motiondataset) (Bandai Namco Research Inc., [arXiv:2306.08861](https://arxiv.org/abs/2306.08861)), umgerechnet auf das Skelett der Figuren. **Lizenz: [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/), also Namensnennung und keine kommerzielle Nutzung.** Das gilt für `public/mocap.json` und damit für das Spiel, solange die Datei enthalten ist. Stürzen, Aufstehen, Kriechen und Beißen kommen im Datensatz nicht vor und werden berechnet.

    python3 tools/mocap.py <Ordner des Datensatzes>   # erzeugt public/mocap.json neu, braucht numpy

## Grundriss

Der Innenraum folgt dem Raumscan „Vereinsraum in 3D“ im Maßstab 1,15 zu 1: Wände, Türen, Fenster, Pfeiler, Möbel und Bilder stehen an den gemessenen Stellen. Die Möbel liegen als Liste in `src/scan.js` (cm, wie im Scan). Achsen im Spiel: Leinwand bei -z, Küche bei +z, Hof bei +x. Küche, WC und Abstellraum liegen nebeneinander am Küchenende, WC und Abstellraum mit Fenster zum Hof.

Hinter der Hoftür bilden zwei schwarze Regale mit Vorhang einen Windfang, davor stehen die beiden Automaten Rücken an Rücken. Die grüne Küchentür (Notausgang) bleibt im Spiel verschlossen.

Abweichungen vom Scan, damit man durchkommt:

- Sessel und ein Holzstuhl aus dem Durchgang gerückt
- Küchentisch schmaler, Gelber Sack neben statt vor dem Kühlschrank, Tür zum Abstellraum breiter
- Großrechner (Spielziel, erfunden) statt des Schranks mit Lautsprecher neben der Leinwand, Sideboards dafür 20 cm verschoben
- Automaten, Poster und Bildschirminhalte sind eigene Entwürfe

Der Hof folgt Luftbildern und Angaben des Vereins: ein U aus zwei Flügeln und Verbindungsbau, in der Mitte eine von einer Hecke umschlossene Rasenfläche mit großem Kirschbaum und Sandkasten dahinter, gegenüber die gelbe Villa. Hoftor, Autos, der Durchgang in der Hecke und Kleinkram sind erfunden oder nach Fotos ergänzt.

Figuren, Waffe, Arcade-Automaten, Poster und Klänge entstehen beim Laden im Code. Gescannte Materialien, Requisiten und der Nachthimmel (`public/`) stammen von [Poly Haven](https://polyhaven.com) und stehen unter CC0. Die neun Mitglieder-Zombies (Alex, Andreas, Andreas W., Denis, Jörg, Jupi, Robert, Steffen und Thomas) sind frei nach gezeichneten Karikaturen gestaltet, Endgegner und Sondertypen sind erfunden.
