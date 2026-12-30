// Möbel und Wandpunkte aus dem Raumscan des Vereinsraums ("Vereinsraum in 3D"), Maße in cm.
// x längs, y quer (Hofseite klein), r = Drehung in Grad (0 = Front zeigt nach +y), z = Höhe über Boden.
// Wo das Spiel vom Scan abweicht, steht es dabei.
export const PILLAR = [161, 426.5, 215, 455];
const O = (t, x, y, r, w, d, h, o = {}) => ({ t, x, y, r, w, d, h, ...o });
export const ITEMS = [
  // Leinwandseite. Sideboards 20 cm Richtung Straße gerückt, Platz für den Großrechner statt des Lautsprecherschranks
  O('schrank', -281, 217, 270, 129, 61, 78), O('schrank', -281, 310, 270, 54, 60, 77, { m: 'white', f: 'black' }), O('schrank', -281, 371, 270, 68, 62, 77, { m: 'white', f: 'black' }),
  O('roehre', -272, 205, 270, 66, 46, 54, { z: 78, m: 'black', s: 'jump' }), O('roehre', -272, 340, 270, 66, 46, 54, { z: 77, m: 'black', s: 'maze' }), O('baum', -215, 320, 0, 56, 56, 115),
  // Hofseite: langer Spieltisch, Schrank mit Rakete, Nintendo-Tisch
  O('tisch', -102, 47, 0, 262, 82, 77, { m: 'laminate', leg: 'white' }), O('roehre', -222, 40, 0, 42, 42, 40, { z: 77, m: 'lightgrey', s: 'stars' }), O('roehre', -158, 40, 0, 62, 48, 58, { z: 77, m: 'lightgrey', s: 'plasma' }), O('kasten', -42, 20, 0, 150, 32, 12, { z: 77 }), O('teleB', -92, 26, 0, 42, 38, 40, { z: 89, k: .95, s: 'maze' }), O('roehre', -42, 32, 0, 42, 38, 40, { z: 89, m: 'black', s: 'term' }), O('tv', 12, 22, 0, 52, 14, 42, { z: 89, s: 'jump' }),
  O('heimpc', -48, 66, 0, 42, 22, 7, { z: 77 }), O('heimpc', 8, 66, 0, 42, 22, 7, { z: 77 }), O('heimpc', -155, 72, 0, 38, 20, 6, { z: 77, m: 'black' }), O('schrank', 75, 33, 0, 44, 54, 143, { m: 'white', f: 'black' }), O('stuhl', -60, 122, 180, 44, 42, 80, { m: 'blackmatte' }),
  O('tisch', 177.7, 43, 0, 145, 74, 77, { m: 'lightgrey' }), O('teleA', 124, 36, 25, 50, 46, 48, { z: 77, k: 1.2, s: 'plasma' }), O('roehre', 214, 38, 0, 54, 46, 50, { z: 77, m: 'black', s: 'stars' }), O('heimpc', 170, 60, 0, 38, 22, 7, { z: 77, m: 'grey' }),
  // Sitzecke. Sessel 80 cm Richtung Leinwand gerückt, sonst kommt niemand zum Großrechner
  O('sofa', 55.9, 165.8, 90, 158, 87, 73), O('tisch', -23, 184.3, 90, 82, 58, 49, { m: 'blackmatte', leg: 'blackmatte', real: 1 }), O('sessel', -150, 305, 32, 75, 86, 74),
  // Straßenseite: Regal, Röhre, Mini-Arcade, PC-Tisch
  O('regal', -190, 439, 180, 100, 30, 195), O('tisch', -122, 402, 180, 52, 50, 70), O('roehre', -122, 408, 180, 62, 48, 54, { z: 70, m: 'black', s: 'noise' }), O('schrank', -54, 424, 180, 48, 60, 67, { m: 'white', f: 'black' }), O('bartop', -54, 424, 180, 40, 42, 46, { z: 67, m: 'blue', s: 'stars', art: ['STERNENSTAUB', '#0a1546', '#2a78d8'] }),
  O('tisch', 69, 415.6, 180, 160, 76, 75), O('crt', 128, 418, 180, 44, 54, 48, { z: 75, s: 'term' }), O('crt', 72, 418, 180, 44, 54, 48, { z: 75, s: 'jump' }), O('roehre', 12, 424, 180, 50, 46, 46, { z: 75, m: 'black', s: 'plasma' }), O('stuhl', 23, 378, 0, 51, 58, 83), O('stuhl', 115, 378, 0, 51, 58, 83),
  O('stuhl', 190, 385, 19, 43, 48, 79), // im Scan bei x 12, y 311 mitten im Durchgang
  // Großer weißer Tisch, Holztisch mit Atari, Arbeitsplatz, Wandregale, Wandfernseher
  O('tisch', 302, 405, 180, 166, 88, 75, { leg: 'blackmatte' }), O('bartop', 250, 404, 180, 56, 66, 78, { z: 75, m: 'blue', s: 'maze', art: ['MOTTENJAGD', '#7a2a08', '#f28a1c'] }), O('crt', 326, 420, 180, 44, 54, 48, { z: 75, s: 'noise' }), O('tv', 288, 441, 180, 40, 14, 40, { z: 75, s: 'stars' }), O('tv', 366, 438, 180, 44, 14, 40, { z: 75, s: 'term' }),
  O('tisch', 432, 420, 180, 76, 64, 75, { m: 'pine', leg: 'pine' }), O('heimpc', 436, 406, 180, 46, 24, 7, { z: 75, m: 'lightgrey' }),
  O('tv', 430, 451, 180, 107, 10, 61, { z: 140, wall: 1, s: 'plasma' }), O('wandregal', 287.4, 440, 180, 140, 35, 45, { z: 178 }), O('wandregal', 556, 440, 180, 105, 34, 40, { z: 178 }),
  O('tisch', 551, 417, 180, 128, 72, 74, { leg: 'grey' }), O('tv', 580, 436, 180, 56, 16, 42, { z: 74, s: 'term' }), O('drucker', 510, 426, 180, 38, 38, 72, { z: 74 }), O('schale', 573.5, 335, 43, 65, 66, 80),
  O('tisch', 684, 380, 180, 80, 62, 72), O('laser', 684, 380, 180, 74, 58, 36, { z: 72 }),
  // Windfang: zwei schwarze Regale mit Vorhang an der Rückseite, davor die Automaten Rücken an Rücken
  O('regal', 300, 83.9, 90, 160, 60, 181, { m: 'blackmatte', vorhang: 1, karton: 1 }), O('regal', 501.5, 71, 270, 160, 60, 181, { m: 'blackmatte', vorhang: 1, karton: 1 }),
  O('arcade', 261, 203, 90, 70, 84, 178, { s: 'jump', oben: 'kartons', art: ['TURBO MOLCH', '#101116', '#2f3fa0', '#e8812a', 5] }), O('arcade', 345, 203, 270, 74, 82, 180, { s: 'plasma', oben: 'haube', art: ['KRAKEN PANIK', '#141416', '#b8202a', '#f4efe2', 3] }),
  O('regal', 347, 95, 270, 62, 32, 50, { m: 'blackmatte' }), O('hocker', 356, 14, 0, 42, 32, 34), O('kiste', 356, 14, 0, 42, 32, 28, { z: 34, m: 'green', leer: 1 }), O('matte', 417, 115, 0, 87, 120, 1), O('stoff', 342, -4, 0, 16, 12, 226), O('stoff', 461, -4, 0, 16, 12, 226),
  // Löt- und Basteltisch am Fenster
  O('tisch', 627, 63.8, 90, 118, 72, 71, { m: 'pine', leg: 'blackmatte' }), O('stuhl', 584, 63.8, 270, 74, 64, 76, { m: 'blackmatte' }), O('schale', 670, 63.8, 90, 74, 64, 76), O('loet', 618, 40, 0, 18, 14, 14, { z: 71 }),
  // Küche und WC. Küchentisch schmaler (Scan 94 x 77), Gelber Sack neben statt vor dem Kühlschrank: sonst ist der Abstellraum versperrt
  O('tisch', 872, 218, 90, 74, 52, 73, { m: 'blackmatte', leg: 'blackmatte' }), O('schrank', 775, 362, 270, 82, 60, 208), O('schrank', 789, 424, 180, 48, 26, 208), O('schrank', 880, 421, 180, 105, 34, 75, { z: 145 }), O('schrank', 804, -8, 0, 52, 20, 60),
  O('kiste', 990, 242, 90, 40, 30, 29, { m: 'blue' }), O('kiste', 990, 242, 90, 40, 30, 29, { z: 29, m: 'blue' }), O('kiste', 990, 242, 90, 40, 30, 32, { z: 58, m: 'red' }), O('sack', 1000, 351, 90, 38, 36, 82),
];
