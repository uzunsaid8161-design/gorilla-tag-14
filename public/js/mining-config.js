// Hier kannst du alle Werte ändern.  Erz: [Name, Coins, Farbe, Härte]
export const ORES = {
  gold: ['Kleines Gold', 10, 0xffc21a, 3], biggold: ['Großes Gold', 50, 0xffa000, 6], silver: ['Silber', 25, 0xd8dde6, 4], purple: ['Lila Kristall', 40, 0xa040ff, 5],
  blue: ['Blauer Kristall', 100, 0x2090ff, 8], emerald: ['Smaragd', 200, 0x10d060, 12], diamond: ['Diamant', 500, 0xbff6ff, 20], ruby: ['Legendärer Rubin', 1000, 0xff1038, 30]
};
// [Name, Preis, Stärke, Pause zwischen Treffern in s, Farbe]
export const PICKS = [['Holzhacke', 0, 1, 0.5, 0x8a5a2c], ['Steinhacke', 150, 1.5, 0.45, 0x8a8a90], ['Metallhacke', 500, 2.5, 0.4, 0xc8d0da], ['Goldhacke', 1500, 3.5, 0.28, 0xffc21a], ['Kristallhacke', 4000, 6, 0.3, 0x9a50ff], ['Drachenhacke', 10000, 12, 0.25, 0xff2810]];
// [Name, Preis, Plätze]
export const BAGS = [['Kein Rucksack', 0, 0], ['Beutel', 30, 5], ['Rucksack', 400, 12], ['Riesenrucksack', 1500, 30]];
export const LAMPS = [['Keine Lampe', 0, 0], ['Taschenlampe', 80, 25], ['Grubenstrahler', 600, 80]];
export const MAGNET_PRICE = 2000;
export const LEVELS = [0, 300, 2000];      // insgesamt verdiente Coins für Ebene 1, 2, 3
