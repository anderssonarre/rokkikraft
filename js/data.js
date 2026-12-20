import { REG_ENGINES, GEARBOXES, COMBOS, BUILDS } from './drivlina.js';
import { GEO } from './trackgeo.js';
// Rokkikraft – speldata enligt ROKKIRALLI RY SÄÄNTÖKIRJA (21.04.2026),
// Säännöt ja luokka esittelyt samt Kaaret-ritningarna (Hitsatut / Taivutetut mutkat & Super-luokan kaaret).

export const CLASSES = {
  vetari: 'Vetari Rock',
  kardaani: 'Kardaani Rock',
  super: 'Super Rock',
  junior: 'Junior Rock',
  lady: 'Lady Rock',
  senior: 'Senior Rock',
  supersenior: 'Super Senior Rock',
};

// Förarkrav per klass (ålder och kön ställs in under Inställningar → Förare). Inte angivet = inget krav kontrolleras.
export const DRV_REQ = { vetari: { min: 18 }, kardaani: { min: 18 }, super: { min: 18 }, junior: { min: 15, max: 18 }, lady: { min: 18, sex: 'f' }, senior: { min: 50 }, supersenior: { min: 50 } };
export const DRV_ORDER = ['vetari', 'kardaani', 'super', 'junior', 'lady', 'senior', 'supersenior'];
// null = föraren får köra klassen, annars en kort förklaring varför inte.
export function clsReq(cls, age, sex) {
  const r = DRV_REQ[cls]; if (!r) return null;
  const a = Number.isFinite(+age) && age !== '' && age != null ? +age : null;
  if (r.sex === 'f' && sex === 'm') return `${CLASSES[cls]} är för kvinnor (18+ år).`;
  if (a != null && a < r.min) return `${CLASSES[cls]} kräver minst ${r.min} år.`;
  if (a != null && r.max != null && a > r.max) return `${CLASSES[cls]} är bara för förare 15–18 år.`;
  return null;
}

// Exakta klassregler enligt Sääntökirja 21.04.2026
export const CLASS_RULES = {
  vetari: {
    id: 'vetari', name: 'Vetari Rock', short: 'Vetari', drv: 'fwd',
    fee: 60, minLaps: 2, gridRows: 2, joker: false, sideContact: true,
    turbo: false, diffFwd: false, rallyTires: false, maxMass: 1800,
    salePrice: 850, saleFrom: 'semi', prefix: '', age: '18+ år',
    desc: 'Framhjulsdrivna bilar (etuveto). Fri trimningsgrad men turbo och lustgas är förbjudna. Diffspärr (lukkoperä) är ej tillåten på framhjulsdrivna bilar i myyntiluokat. Endast gatgodkända däck på sommaren (rallydubbdäck på vintern). Start från 2 led (7 m mellanrum), min 2 varv, ingen lisälenkki. Semifinal- och finalbilar har myyntivelvoite (850 €).',
  },
  kardaani: {
    id: 'kardaani', name: 'Kardaani Rock', short: 'Kardaani', drv: 'rwd',
    fee: 60, minLaps: 2, gridRows: 2, joker: false, sideContact: true,
    turbo: false, diffFwd: false, rallyTires: false, maxMass: 1800,
    salePrice: 850, saleFrom: 'semi', prefix: '', age: '18+ år',
    desc: 'Bakhjulsdrivna bilar (takaveto). Fri trimningsgrad men turbo och lustgas är förbjudna. Svetsad diff / lukkoperä är tillåten! Endast gatgodkända däck på sommaren (rallydubbdäck på vintern). Start från 2 led (7 m mellanrum), min 2 varv, ingen lisälenkki. Semifinal- och finalbilar har myyntivelvoite (850 €). Kör du både Vetari och Kardaani samma helg är avgiften 100 € totalt.',
  },
  super: {
    id: 'super', name: 'Super Rock', short: 'Super', drv: 'any',
    fee: 60, minLaps: 3, gridRows: 1, joker: true, sideContact: false,
    turbo: true, diffFwd: true, rallyTires: true, maxMass: Infinity,
    salePrice: 0, saleFrom: null, prefix: 'S', age: '18+ år',
    desc: 'Klassen för de starkaste bilarna. Turbo är tillåtet (lustgas förbjudet), ingen viktgräns, diffspärr (lukkoperä) tillåten även på framhjulsdrivna bilar samt rallydäck och slicks tillåtna (däckvärmare förbjudna). Kräver Super-luokan kaaret (8 karossfästen, takkryss & hörntrianglar), 6-punktsbälte, sidospeglar, representativ kaross (siisti) och bokstaven S framför startnumret. Start från 1 led, min 3 varv + lisälenkki. Sidokontakt förbjuden (A3). Ingen myyntivelvoite!',
  },
  junior: {
    id: 'junior', name: 'Junior Rock', short: 'Junior', drv: 'any',
    fee: 0, minLaps: 3, gridRows: 1, joker: true, sideContact: false,
    turbo: false, diffFwd: false, rallyTires: false, maxMass: 1800,
    salePrice: 850, saleFrom: 'B', prefix: 'J', age: '15–18 år',
    desc: 'För 15–18-åringar med fram- eller bakhjulsdriven bil (ingen turbo). Debutanter gör skriftligt prov och körprov före tävling. Kräver sidospeglar på båda sidor och J framför numret. Total kontaktförbud (A3) och egen körlinje. Start från 1 led, min 3 varv + lisälenkki. A- och B-finalbilar har myyntivelvoite (850 €). Anmälningsavgift 0 € säsongen 2026 (Rokkiralli ry betalar).',
  },
  lady: {
    id: 'lady', name: 'Lady Rock', short: 'Lady', drv: 'any',
    fee: 40, minLaps: 3, gridRows: 1, joker: true, sideContact: true,
    turbo: false, diffFwd: false, rallyTires: false, maxMass: 1800,
    salePrice: 850, saleFrom: 'C', prefix: 'L', age: '18+ år',
    desc: 'Damklassen för både fram- och bakhjulsdrivna bilar (ingen turbo, gatdäck på sommaren / rallydubb på vintern). Bokstaven L framför startnumret. Start från 1 led, min 3 varv + lisälenkki. Sidokontakt i samma färdriktning framför bakhjulet är tillåten. A–C-finalbilar har myyntivelvoite (850 €). Anmälningsavgift 40 €.',
  },
  senior: {
    id: 'senior', name: 'Senior Rock', short: 'Senior', drv: 'any',
    fee: 40, minLaps: 3, gridRows: 1, joker: true, sideContact: true,
    turbo: false, diffFwd: false, rallyTires: false, maxMass: 1800,
    salePrice: 850, saleFrom: 'A', prefix: '', age: '50+ år',
    desc: 'För förare som fyllt 50 år med Vetari-, Lady- eller Kardaani-bil (6–18 förare). Start från 1 led, min 3 varv + lisälenkki. A-finalbilar har myyntivelvoite (850 €). Anmälningsavgift 40 €.',
  },
  supersenior: {
    id: 'supersenior', name: 'Super Senior Rock', short: 'Super Senior', drv: 'any',
    fee: 40, minLaps: 3, gridRows: 1, joker: true, sideContact: false,
    turbo: true, diffFwd: true, rallyTires: true, maxMass: Infinity,
    salePrice: 0, saleFrom: null, prefix: 'S', age: '50+ år',
    desc: 'För förare som fyllt 50 år med Super-bil (6–18 förare). Turbo, rallydäck/slicks och diffspärr tillåtna. Start från 1 led, min 3 varv + lisälenkki, ingen sidokontakt (A3) och ingen myyntivelvoite. Anmälningsavgift 40 €.',
  },
};

export const CARS = [
  // Priserna är vad bilen kostar i gatskick (nya bilar i Marknad levereras alltid utan störtbur och bygge): vanliga bruksbilar
  // kostar 850 € (rokkirallins myyntiluokka – nya spelare får en slumpad bil ur den här gruppen som startbil, se js/state.js),
  // samlarbilar och klassiska rallybilar kostar vad de är värda (en Porsche kostar aldrig 850 €).
  // ===================== RALLYCROSS-BILAR (myyntiluokka) =====================
  { id: 'mazda626', name: 'Mazda 626 1989', nick: 'Sexhundra', cls: 'vetari', drv: 'fwd', body: 'hatch', price: 850, starter: 1,
    Vd: 2.0, cyl: 5, redline: 6500, rc: 9.6, etaPeak: 0.88, peakRpm: 4600, mass: 1024, showMass: 998, regMass: 1090, wb: 2.52, front: 0.62,
    final: 4.1, gears: [3.31, 1.83, 1.31, 1.03, 0.80], CdA: 0.66, cool: 50, boost: 0,
    defaultEng: 'g20_5', engines: ['g20_5'],
    tag: 'Lätt framhjulsdriven – 2,0 L femcylindrig, 150 hk, 998 kg (startbil i originalskick)',
    desc: 'Lättast av de tre. Svänger villigt och tappar lite fart i kurvorna – men får se sig slagen på långa raksträckor.' },
  { id: 'passat_rx', name: 'Volkswagen Passat 3.0 V6', nick: 'Passaten', cls: 'kardaani', drv: 'rwd', body: 'sedan', price: 1900, starter: 1,
    Vd: 3.0, cyl: 6, redline: 6800, rc: 10.5, etaPeak: 0.92, peakRpm: 5200, mass: 1481, showMass: 1455, regMass: 1550, wb: 2.70, front: 0.56,
    final: 3.7, gears: [3.56, 2.05, 1.43, 1.10, 0.89, 0.72], CdA: 0.70, cool: 70, boost: 0,
    defaultEng: 'vw30_v6', engines: ['vw30_v6'],
    tag: 'Bakhjulsdriven V6 – 260 hk, 1 455 kg',
    desc: 'Tung men stark. Drar ifrån på rakorna och kan sladdas runt kurvorna på gasen, men kräver tidig inbromsning.' },
  { id: 'mondeo_st', name: 'Ford Mondeo ST220', nick: 'ST:n', cls: 'vetari', drv: 'fwd', body: 'hatch', price: 2400, starter: 1,
    Vd: 3.0, cyl: 6, redline: 6800, rc: 10.0, etaPeak: 0.90, peakRpm: 5000, mass: 1426, showMass: 1400, regMass: 1500, wb: 2.75, front: 0.63,
    final: 4.06, gears: [3.42, 2.14, 1.45, 1.03, 0.81, 0.62], CdA: 0.68, cool: 66, boost: 0,
    defaultEng: 'g30_v6', engines: ['g30_v6'],
    tag: 'Framhjulsdriven V6 – 220 hk, 1 400 kg',
    desc: 'Mittemellan: mycket kraft för en framhjulsdrivare. Stabil och snabb, men understyr om man går in för fort.' },
  // ===================== VETARI – FRAMHJULSDRIVNA BILAR (ETUVETO) =====================
  { id: 'sunny', name: 'Volvo S40 / V40 1.8–2.0', nick: 'S40 Vetari', cls: 'vetari', drv: 'fwd', body: 'sedan', price: 850,
    Vd: 1.8, cyl: 4, redline: 6500, rc: 9.8, etaPeak: 0.87, peakRpm: 4300, mass: 1020, regMass: 1180, wb: 2.55, front: 0.61,
    final: 4.06, gears: [3.38, 1.90, 1.31, 0.97, 0.76], CdA: 0.65, cool: 46, boost: 0,
    defaultEng: 's40_18', engines: ['s40_18', 's40_20', 'volvo_b5254'],
    tag: 'Dokumenterat Vetari-bygge (1,8 & 2,0 fyrcylindrig sugmotor)',
    desc: 'Bekräftad i aktuella Rokkiralliannonser på Nettiauto! Fyrcylindriga sugmotorer på 1,8 och 2,0 liter. Köpt färdigbyggd med godkända kaaret (två dörrsträvor i förardörren), kuppipenkki, 4-punktsbälte och Nascar-verkko.' },
  { id: 'mazda3', name: 'Mazda 3 / Mazda 6 2.0–2.3', nick: 'MZR-Vetari', cls: 'vetari', drv: 'fwd', body: 'hatch', price: 1500,
    Vd: 2.0, cyl: 4, redline: 6800, rc: 10.0, etaPeak: 0.90, peakRpm: 4700, mass: 995, regMass: 1160, wb: 2.64, front: 0.61,
    final: 4.10, gears: [3.30, 1.84, 1.31, 0.97, 0.75], CdA: 0.63, cool: 50, boost: 0,
    defaultEng: 'mzr_20', engines: ['mzr_20', 'mzr_23'],
    tag: 'Bekräftat Rokkirallibygge (2,0 & 2,3 fyrcylindrig MZR)',
    desc: 'Konkret bekräftad som färdigt Rokkirallibygge (Mazda 3 2,0) i finska annonser. Lätt, varvvillig 16V-sugmotor på 2,0 eller 2,3 liter med fint chassi.' },
  { id: 'kadett', name: 'Opel Kadett E / Astra / Vectra 2.0 16V & 2.5 V6', nick: 'Ooppeli', cls: 'vetari', drv: 'fwd', body: 'hatch', price: 850,
    Vd: 2.0, cyl: 4, redline: 6600, rc: 9.8, etaPeak: 0.89, peakRpm: 4500, mass: 985, regMass: 1140, wb: 2.58, front: 0.62,
    final: 3.74, gears: [3.55, 1.95, 1.28, 0.89, 0.71], CdA: 0.64, cool: 48, boost: 0,
    defaultEng: 'opel_20_16v', engines: ['opel_20_16v', 'opel_25_v6'],
    tag: 'Klassisk Opel-vetari (2,0 16V eller 2,5 V6)',
    desc: 'Vanlig i Vetari med antingen 2,0 16V (X20XEV / C20XE) eller 2,5-liters V6. Starkt bottenvrid på gatgodkända däck.' },
  { id: 'passat_vetari', name: 'VW Passat B5 1.8 20V / 2.8 V6', nick: 'Pasuuna (Vetari)', cls: 'vetari', drv: 'fwd', body: 'sedan', price: 850,
    Vd: 1.8, cyl: 4, redline: 6700, rc: 10.3, etaPeak: 0.90, peakRpm: 4800, mass: 1120, regMass: 1290, wb: 2.70, front: 0.62,
    final: 3.89, gears: [3.50, 1.94, 1.30, 0.94, 0.76], CdA: 0.65, cool: 54, boost: 0,
    defaultEng: 'vag_18_20v', engines: ['vag_18_20v', 'vag_28_v6'],
    tag: 'Typisk Rokkiralli-modell (1,8 20V eller 2,8 V6 30V)',
    desc: 'Bekräftad i Rokkiralliannonser! 5 ventiler per cylinder (1,8 20V) ger hög fyllnadsgrad ηV, eller byt upp till 2,8-liters 30V V6 för maximalt sugmoment.' },
  { id: 'civic', name: 'Volvo 850 / S70 / V70 2.4–2.5 5-cyl', nick: 'Viitos-Volvo', cls: 'vetari', drv: 'fwd', body: 'wagon', price: 850,
    Vd: 2.5, cyl: 5, redline: 6500, rc: 10.0, etaPeak: 0.90, peakRpm: 4600, mass: 1190, regMass: 1380, wb: 2.67, front: 0.62,
    final: 4.00, gears: [3.38, 1.90, 1.19, 0.87, 0.70], CdA: 0.68, cool: 60, boost: 0,
    defaultEng: 'volvo_b5252_140', engines: ['volvo_b5252_140', 'volvo_b5254'],
    tag: 'Ikonisk 5-cylindrig Vetari (2,4–2,5 L, 140 / 170 hk)',
    desc: 'En av de mest klassiska bilmodellerna i Rokkiralli! 2,4–2,5-liters femcylindriga sugmotorer (10V 140 hk eller 20V 170 hk) och kombi som kan kapas enligt farmariauton typistys.' },
  { id: 'volvo_j22', name: 'Volvo V70 2.4 20V flakbil', nick: 'Flakvolvon', cls: 'vetari', drv: 'fwd', body: 'wagon', price: 850,
    Vd: 2.44, cyl: 5, redline: 6500, rc: 10.3, etaPeak: 0.90, peakRpm: 4800, mass: 1160, regMass: 1350, wb: 2.665, front: 0.63,
    final: 4.00, gears: [3.38, 1.90, 1.19, 0.87, 0.70], CdA: 0.70, cool: 60, boost: 0,
    defaultEng: 'volvo_b5254', engines: ['volvo_b5254', 'volvo_b5252_140'],
    tag: 'Volvo V70 kapad till flak – 2,4 20V, 170 hk',
    desc: 'En Volvo V70 där kombin är kapad bakom dörrarna enligt farmariauton typistys och har fått en egen bakgavel full av krita. Femcylindrig 2,4 20V med 170 hk och framhjulsdrift.' },
  { id: 'mondeo', name: 'Ford Mondeo 2.0 / 2.5 V6 / ST220 3.0 V6', nick: 'Mönde', cls: 'vetari', drv: 'fwd', body: 'sedan', price: 850,
    Vd: 2.5, cyl: 6, redline: 6800, rc: 9.7, etaPeak: 0.89, peakRpm: 4600, mass: 1180, regMass: 1360, wb: 2.70, front: 0.63,
    final: 3.82, gears: [3.42, 2.14, 1.45, 1.03, 0.77], CdA: 0.66, cool: 64, boost: 0,
    defaultEng: 'mondeo_25_v6', engines: ['mondeo_20', 'mondeo_25_v6', 'mondeo_st220'],
    tag: 'Vetari-toppmodell (2,0 4-cyl, 2,5 V6 eller ST220 3,0 V6)',
    desc: 'Typisk Rokkiralli-vetari som förekommer med 2,0 fyrcylindrig Duratec/Zetec, 2,5 V6 eller ST220:s 3,0-liters V6 för enormt sugmoment utan turbo!' },
  { id: 'mondeo_j11', name: 'Ford Mondeo ST220 3.0 V6 flakbil', nick: 'Flakmondeon', cls: 'vetari', drv: 'fwd', body: 'wagon', price: 850,
    Vd: 3.0, cyl: 6, redline: 6800, rc: 9.7, etaPeak: 0.89, peakRpm: 4600, mass: 1180, regMass: 1360, wb: 2.754, front: 0.63,
    final: 3.82, gears: [3.42, 2.14, 1.45, 1.03, 0.77], CdA: 0.68, cool: 64, boost: 0,
    defaultEng: 'mondeo_st220', engines: ['mondeo_st220', 'mondeo_25_v6', 'mondeo_20'],
    tag: 'Mondeo ST220 kapad till flak – 3,0 V6, 220 hk',
    desc: 'En Ford Mondeo ST220 där kombin är kapad bakom bakdörrarna och har fått en egen bakgavel med varningstriangel och lampor på hyttens bakkant. 3,0-liters V6 med 220 hk och framhjulsdrift.' },
  { id: 'mazda3_v365', name: 'Mazda 3 2.0 gul', nick: 'Gula Mazdan', cls: 'vetari', drv: 'fwd', body: 'hatch', price: 850,
    Vd: 2.0, cyl: 4, redline: 6800, rc: 10.0, etaPeak: 0.90, peakRpm: 4700, mass: 1010, regMass: 1180, wb: 2.64, front: 0.61,
    final: 4.10, gears: [3.30, 1.84, 1.31, 0.97, 0.75], CdA: 0.64, cool: 50, boost: 0,
    defaultEng: 'mzr_20', engines: ['mzr_20', 'mzr_23'],
    tag: 'Gul Mazda 3 med svarta detaljer – 2,0 MZR, 150 hk',
    desc: 'En gul Mazda 3 med svarta detaljer. Lätt halvkombi med varvvillig 2,0-liters MZR-sugmotor på 150 hk och framhjulsdrift.' },
  { id: 'passat_v65', name: 'VW Passat B5 2.8 V6 30V orange', nick: 'Tigern', cls: 'vetari', drv: 'fwd', body: 'sedan', price: 850,
    Vd: 2.8, cyl: 6, redline: 6800, rc: 10.3, etaPeak: 0.91, peakRpm: 4800, mass: 1190, regMass: 1360, wb: 2.70, front: 0.64,
    final: 3.89, gears: [3.50, 1.94, 1.30, 0.94, 0.76], CdA: 0.66, cool: 64, boost: 0,
    defaultEng: 'vag_28_v6', engines: ['vag_28_v6', 'vag_18_20v'],
    tag: 'Orange och svart Passat – 2,8 V6 30V, 230 hk',
    desc: 'En orange och svart Passat B5. 2,8-liters V6 med 30 ventiler och 230 hk på framhjulen – mycket kraft för en Vetari, så gasa försiktigt ut ur kurvorna.' },
  { id: 'volvo_v215', name: 'Volvo V70 2.4 svart med blixtar', nick: 'Fläsh', cls: 'vetari', drv: 'fwd', body: 'wagon', price: 850,
    Vd: 2.44, cyl: 5, redline: 6300, rc: 10.0, etaPeak: 0.88, peakRpm: 4500, mass: 1180, regMass: 1370, wb: 2.665, front: 0.63,
    final: 4.00, gears: [3.38, 1.90, 1.19, 0.87, 0.70], CdA: 0.70, cool: 60, boost: 0,
    defaultEng: 'volvo_b5252_140', engines: ['volvo_b5252_140', 'volvo_b5254'],
    tag: 'Svart Volvo med gula blixtar – 2,4, 140 hk',
    desc: 'En Volvo V70, svart med gula blixtar runt om. Femcylindrig 2,4 med 140 hk och framhjulsdrift – stabil och förlåtande i gruset.' },
  { id: 'ka', name: 'Ford Ka 1.3 Rocam 2006', nick: 'Kaakku', cls: 'vetari', drv: 'fwd', body: 'hatch', price: 850,
    Vd: 1.3, cyl: 4, redline: 6000, rc: 8.8, etaPeak: 0.84, peakRpm: 3800, mass: 845, regMass: 935, wb: 2.45, front: 0.64,
    final: 4.06, gears: [3.58, 2.04, 1.32, 0.95, 0.76], CdA: 0.61, cool: 38, boost: 0,
    defaultEng: 'rocam_13', engines: ['rocam_13'],
    tag: 'Liten och lätt Vetari – 1,3 Rocam 8V, 51 kW / 70 hk',
    desc: 'Ford Ka, registrerad 28.07.2006. 1,3-liters fyrcylindrig Rocam (1 299 cm³, 51 kW / 70 hk). Klenast i fältet men lättast och kortast – vänder runt hårnålarna och bromsar sent.' },
  { id: 'ka_kaj', name: 'Ford Ka 1.3', nick: 'Kaj', cls: 'vetari', drv: 'fwd', body: 'hatch', price: 850,
    Vd: 1.3, cyl: 4, redline: 6000, rc: 8.8, etaPeak: 0.84, peakRpm: 3800, mass: 850, regMass: 935, wb: 2.45, front: 0.64,
    final: 4.06, gears: [3.58, 2.04, 1.32, 0.95, 0.76], CdA: 0.61, cool: 38, boost: 0,
    defaultEng: 'rocam_13', engines: ['rocam_13'],
    tag: 'Vinröd Ford Ka – 1,3 8V, 70 hk',
    desc: 'Kaj är en vinröd Ford Ka med stålfälgar och lera upp längs sidorna. Minst och lättast i fältet: svag 1,3-liters åttaventilare men vänder runt hårnålarna och bromsar sent.' },

  // ---- nya Vetari-bilar med 3D-modeller (december 2026) ----
  { id: 'corsa_b', name: 'Opel Corsa B 1.4 16V 1998', nick: 'Korsa', cls: 'vetari', drv: 'fwd', body: 'hatch', price: 850,
    Vd: 1.39, cyl: 4, redline: 6500, rc: 10.5, etaPeak: 0.87, peakRpm: 4000, mass: 930, regMass: 1010, wb: 2.443, front: 0.64,
    final: 3.94, gears: [3.55, 1.96, 1.30, 0.95, 0.76], CdA: 0.62, cool: 40, boost: 0,
    defaultEng: 'opel_x14xe', engines: ['opel_x14xe', 'opel_x16xe', 'opel_20_16v'],
    tag: 'Liten och billig Vetari – 1,4 16V, 90 hk; GSi:ns 1,6 16V och C20XE-byte möjliga',
    desc: 'Corsa B (1993–2000) är rokkirallins vardagsmat: lätt, enkel och reservdelar finns på varje skrot. 1,4-liters Ecotec 16V (X14XE) ger 90 hk, GSi:ns 1,6 16V (X16XE) 106 hk – och den klassiska tokigheten är att klämma in Calibrans 2,0 16V C20XE.' },
  { id: 'racing_puma', name: 'Ford Racing Puma 1999', nick: 'Puuma', cls: 'vetari', drv: 'fwd', body: 'hatch', price: 12000,
    Vd: 1.68, cyl: 4, redline: 7200, rc: 11.0, etaPeak: 0.92, peakRpm: 4500, mass: 1100, regMass: 1180, wb: 2.446, front: 0.63,
    final: 4.25, gears: [3.58, 2.14, 1.45, 1.03, 0.79], CdA: 0.63, cool: 50, boost: 0,
    defaultEng: 'ford_17_racing_puma', engines: ['ford_17_racing_puma', 'ford_17_puma'],
    tag: 'Sällsynt fabrikstrimmad Vetari – 1,7 Zetec-SE, 155 hk, breddade skärmar',
    desc: 'Ford Racing Puma byggdes i bara 500 exemplar 1999–2000 av Ford Racing och Tickford. 1,7-liters Zetec-SE med variabel kamtid fick vassare kamaxlar och insug – 155 hk – och bilen fick breddade skärmar, Alcon-bromsar och Sparco-stolar. Den vanliga Puman hade 125 hk.' },
  { id: 'xsara_picasso', name: 'Citroën Xsara Picasso 1.8 16V 2000', nick: 'Perhebussi', cls: 'vetari', drv: 'fwd', body: 'wagon', price: 850,
    Vd: 1.75, cyl: 4, redline: 6300, rc: 10.4, etaPeak: 0.86, peakRpm: 4000, mass: 1250, regMass: 1340, wb: 2.76, front: 0.62,
    final: 4.06, gears: [3.42, 1.81, 1.28, 0.98, 0.77], CdA: 0.82, cool: 50, boost: 0,
    defaultEng: 'psa_ew7j4', engines: ['psa_ew7j4', 'psa_ew10j4'],
    tag: 'Familjebuss på rallycrossbanan – 1,8 16V, 117 hk, hög och tung',
    desc: 'Xsara Picasso – Citroëns kompakta familjebuss från 1999. Hög tyngdpunkt, stort luftmotstånd och 1,8-liters 16-ventilare (EW7J4, 117 hk) – men den långa hjulbasen gör den stabil på grus. 2,0 16V (136 hk) går att byta in.' },
  { id: 'passat_variant', name: 'Volkswagen Passat Variant B5.5 2.0 2001', nick: 'Passu', cls: 'vetari', drv: 'fwd', body: 'wagon', price: 850,
    Vd: 1.98, cyl: 4, redline: 6000, rc: 10.3, etaPeak: 0.86, peakRpm: 3200, mass: 1320, regMass: 1430, wb: 2.703, front: 0.60,
    final: 4.24, gears: [3.78, 2.12, 1.36, 1.03, 0.84], CdA: 0.70, cool: 55, boost: 0,
    defaultEng: 'vag_20_alt', engines: ['vag_20_alt', 'vag_18_20v', 'vag_28_v6'],
    tag: 'Rymlig kombi-Vetari – 2,0 8V, 115 hk; 1,8 20V och 2,8 V6 passar också',
    desc: 'Passat Variant B5.5 (faceliftad, 2000–2005) – kombin som finns i varje grusgrop. 2,0-liters 8-ventilare (ALT) med 115 hk och segt vridmoment. Längre och tyngre bak än sedanen men samma motorer: 1,8 20V och 2,8 V6 30V går att montera.' },
  { id: 'golf_243', name: 'VW Golf III 2.0 8V', nick: 'Golfen', cls: 'vetari', drv: 'fwd', body: 'hatch', price: 850,
    Vd: 1.98, cyl: 4, redline: 6000, rc: 10.0, etaPeak: 0.86, peakRpm: 3400, mass: 960, regMass: 1090, wb: 2.475, front: 0.63,
    final: 3.67, gears: [3.78, 2.12, 1.43, 1.03, 0.84], CdA: 0.62, cool: 48, boost: 0,
    defaultEng: 'vag_20_alt', engines: ['vag_20_alt', 'vag_18_20v'],
    tag: 'Svart Golf III med röda ränder – 2,0 8V, 115 hk',
    desc: 'En svart VW Golf III med två röda ränder över huv, tak och baklucka. Kort, lätt och lättkörd med 2,0-liters åttaventilare och framhjulsdrift.' },
  { id: 'passat_manda', name: 'VW Passat B5 Variant 2.0 silver', nick: 'Manda', cls: 'vetari', drv: 'fwd', body: 'wagon', price: 850,
    Vd: 1.98, cyl: 4, redline: 6000, rc: 10.3, etaPeak: 0.86, peakRpm: 3200, mass: 1300, regMass: 1420, wb: 2.703, front: 0.60,
    final: 4.24, gears: [3.78, 2.12, 1.36, 1.03, 0.84], CdA: 0.70, cool: 55, boost: 0,
    defaultEng: 'vag_20_alt', engines: ['vag_20_alt', 'vag_18_20v', 'vag_28_v6'],
    tag: 'Silverfärgad Passat-kombi – 2,0 8V, 115 hk',
    desc: 'Manda är en silverfärgad Passat B5 Variant med lerstänk längs trösklarna. Segt vridmoment från 2,0-liters åttaventilaren; 1,8 20V och 2,8 V6 passar också.' },

  // Gatbilar under 850 €: köps i originalskick (inte rensade, ingen bur, inget besiktningskort) och måste byggas och besiktas som startbilen
  { id: 'mazda121', name: 'Mazda 121 1.8 16V 1993', nick: 'Bubblan', cls: 'vetari', drv: 'fwd', body: 'sedan', price: 300,
    Vd: 1.84, cyl: 4, redline: 7000, rc: 10.0, etaPeak: 0.9, peakRpm: 5000, mass: 850, regMass: 930, wb: 2.39, front: 0.63,
    final: 4.105, gears: [3.31, 1.83, 1.31, 1.03, 0.80], CdA: 0.60, cool: 45, boost: 0,
    defaultEng: 'mazda_bp_dohc', engines: ['mazda_bp_dohc', 'mazda_fe_dohc'],
    tag: 'Liten gatbil i originalskick – 1,8 16V, 150 hk, ca 850 kg (måste byggas och besiktas)',
    desc: 'Mazda 121 (DB, 1991–1996) – den runda lilla sedanen som kallas bubblan. Den här har fått 1,8-liters BP DOHC 16V från 323 GT: 150 hk i en bil som väger under 900 kg, så den är snabb men nervös. Säljs billigt i gatskick: rensa, svetsa in bur och stol och gå igenom alkukatsastus innan första start.' },
  { id: 'mazda626_gd', name: 'Mazda 626 GD Hatchback 1988', nick: 'GD:n', cls: 'vetari', drv: 'fwd', body: 'hatch', price: 400,
    Vd: 2.0, cyl: 4, redline: 7000, rc: 9.2, etaPeak: 0.9, peakRpm: 4800, mass: 1120, regMass: 1200, wb: 2.575, front: 0.62,
    final: 4.105, gears: [3.31, 1.83, 1.31, 1.03, 0.80], CdA: 0.62, cool: 50, boost: 0,
    defaultEng: 'mazda_fe_dohc', engines: ['mazda_fe_dohc', 'mazda_bp_dohc'],
    tag: 'Gatbil i originalskick – 2,0 FE-DOHC 16V, 150 hk, ca 1 120 kg (måste byggas och besiktas)',
    desc: 'Mazda 626 GD halvkombi (1987–1992) – lång, låg och kantig med den stora bakluckan. Tvåliters FE-DOHC med sexton ventiler ger 150 hk och tål att varvas. Stabil på raka och förlåtande i kurvorna. Säljs billigt i gatskick: rensa, svetsa in bur och stol och gå igenom alkukatsastus innan första start.' },
  { id: 'mazda626_vit', name: 'Mazda 626 GD Coupé 2.0 16V vit', nick: 'Vita coupén', cls: 'vetari', drv: 'fwd', body: 'hatch', price: 850,
    Vd: 2.0, cyl: 4, redline: 7000, rc: 9.2, etaPeak: 0.9, peakRpm: 4800, mass: 1080, regMass: 1180, wb: 2.515, front: 0.62,
    final: 4.105, gears: [3.31, 1.83, 1.31, 1.03, 0.80], CdA: 0.62, cool: 50, boost: 0,
    defaultEng: 'mazda_fe_dohc', engines: ['mazda_fe_dohc', 'mazda_bp_dohc'],
    tag: 'Vit coupé med orange huv – 2,0 FE-DOHC 16V, 150 hk',
    desc: 'En vit Mazda 626 GD Coupé med orange motorhuv, intryckt front och en varningstriangel målad på nosen. Låg och lång tvådörrars med tvåliters FE-DOHC på 150 hk och framhjulsdrift.' },
  { id: 'mazda626_coupe', name: 'Mazda 626 GD Coupé 2.0 16V', nick: 'Coupén', cls: 'vetari', drv: 'fwd', body: 'hatch', price: 850,
    Vd: 2.0, cyl: 4, redline: 7000, rc: 9.2, etaPeak: 0.9, peakRpm: 4800, mass: 1080, regMass: 1180, wb: 2.515, front: 0.62,
    final: 4.105, gears: [3.31, 1.83, 1.31, 1.03, 0.80], CdA: 0.62, cool: 50, boost: 0,
    defaultEng: 'mazda_fe_dohc', engines: ['mazda_fe_dohc', 'mazda_bp_dohc'],
    tag: 'Röd coupé med blå ränder – 2,0 FE-DOHC 16V, 150 hk',
    desc: 'En röd Mazda 626 GD Coupé med två blå ränder över huven och en blå list längs sidan. Låg och lång tvådörrars med tvåliters FE-DOHC på 150 hk och framhjulsdrift.' },
  { id: 'primera_p11', name: 'Nissan Primera P11 2.0 16V', nick: 'Primeran', cls: 'vetari', drv: 'fwd', body: 'sedan', price: 850,
    Vd: 2.0, cyl: 4, redline: 7000, rc: 10.0, etaPeak: 0.88, peakRpm: 4800, mass: 1150, regMass: 1300, wb: 2.60, front: 0.62,
    final: 4.17, gears: [3.29, 1.84, 1.28, 0.97, 0.76], CdA: 0.64, cool: 52, boost: 0,
    defaultEng: 'nissan_sr20de', engines: ['nissan_sr20de'],
    tag: 'Mörkblå sedan – 2,0 SR20DE 16V, 140 hk',
    desc: 'En mörkblå Nissan Primera P11 sedan med kromad grill och bur. Tvåliters SR20DE med sexton ventiler och 140 hk, framhjulsdrift och lugna, förutsägbara reaktioner.' },
  { id: 'primera_hatch', name: 'Nissan Primera P11 2.0 16V halvkombi', nick: 'Vinnarbilen', cls: 'vetari', drv: 'fwd', body: 'hatch', price: 850,
    Vd: 2.0, cyl: 4, redline: 7000, rc: 10.0, etaPeak: 0.88, peakRpm: 4800, mass: 1140, regMass: 1290, wb: 2.60, front: 0.62,
    final: 4.17, gears: [3.29, 1.84, 1.28, 0.97, 0.76], CdA: 0.64, cool: 52, boost: 0,
    defaultEng: 'nissan_sr20de', engines: ['nissan_sr20de'],
    tag: 'Röd halvkombi med blå ränder – 2,0 SR20DE 16V, 140 hk',
    desc: 'En röd Nissan Primera halvkombi med blå ränder över huven och längs sidorna och en ordentligt intryckt front – vinnarbilen. Tvåliters SR20DE med sexton ventiler och 140 hk och framhjulsdrift.' },
  // ----- Rallylegender 1965–2002 (3D-modeller: supercarmodels (https://sketchfab.com/supercarmodels) och amogusstrikesback2, CC-BY-4.0) – framhjulsdrivna -----
  { id: 'mini_cooper', name: 'Mini Cooper S 1275 1965', nick: 'Minin', cls: 'vetari', drv: 'fwd', body: 'sedan', price: 35000, rally: 1,
    Vd: 1.275, cyl: 4, redline: 7200, rc: 10.0, etaPeak: 0.86, peakRpm: 4500, mass: 640, regMass: 700, wb: 2.036, front: 0.62,
    final: 3.44, gears: [3.33, 2.09, 1.35, 1.0], CdA: 0.55, cool: 30, boost: 0,
    defaultEng: 'rc_bmc_a1275', engines: ['rc_bmc_a1275'],
    tag: 'Rallylegend från 60-talet – 1,3 L, 95 hk, bara 640 kg',
    desc: 'Mini Cooper S vann Monte Carlo-rallyt 1964, 1965 och 1967. Liten, lätt och framhjulsdriven med hjulen ute i hörnen: den svänger som en gokart men är svag på långa rakor.' },
  { id: 'lancia_fulvia', name: 'Lancia Fulvia Coupé HF 1.6 1969', nick: 'Fulvian', cls: 'vetari', drv: 'fwd', body: 'sedan', price: 45000, rally: 1,
    Vd: 1.584, cyl: 4, redline: 7500, rc: 10.5, etaPeak: 0.88, peakRpm: 5200, mass: 850, regMass: 930, wb: 2.33, front: 0.62,
    final: 4.1, gears: [3.17, 2.06, 1.45, 1.1, 0.9], CdA: 0.6, cool: 38, boost: 0,
    defaultEng: 'rc_lancia_v4_16', engines: ['rc_lancia_v4_16'],
    tag: 'Framhjulsdriven italienare – smal V4, 132 hk, 850 kg',
    desc: 'Lancia Fulvia Coupé HF vann rally-VM för märken 1972. Låg, smal och framhjulsdriven med en varvglad V4 – stabil och lättkörd, mest kurvbil.' },
  // ===================== KARDAANI – BAKHJULSDRIVNA BILAR (TAKAVETO) =====================
  { id: 'v343', name: 'Opel Kadett C / Ascona B (Kardaani)', nick: 'Ascona / Kadetti', cls: 'kardaani', drv: 'rwd', body: 'sedan', price: 2500,
    Vd: 2.0, cyl: 4, redline: 6300, rc: 9.4, etaPeak: 0.86, peakRpm: 4000, mass: 940, regMass: 1030, wb: 2.51, front: 0.52,
    final: 3.67, gears: [3.65, 2.16, 1.37, 1.00, 0.83], CdA: 0.66, cool: 46, boost: 0,
    defaultEng: 'opel_cih_20', engines: ['opel_cih_20', 'opel_20_16v', 'volvo_b230_bmwbox'],
    tag: 'Dokumenterad i Kardaani (äldre Opel-motor eller Volvo-teknik)',
    desc: 'Lätt bakhjulsdriven klassiker som dokumenterats i Kardaani och Super. Kör med äldre Opel CIH/OHC-motor eller byt in en 2,3-liters Volvo B230 med BMW-växellåda!' },
  { id: 'sierra', name: 'Ford Sierra 2.0 OHC Pinto / DOHC', nick: 'Sirkka', cls: 'kardaani', drv: 'rwd', body: 'sedan', price: 850,
    Vd: 2.0, cyl: 4, redline: 6400, rc: 9.4, etaPeak: 0.87, peakRpm: 4100, mass: 1030, regMass: 1120, wb: 2.61, front: 0.53,
    final: 3.62, gears: [3.65, 1.97, 1.37, 1.00, 0.82], CdA: 0.65, cool: 48, boost: 0,
    defaultEng: 'sierra_pinto', engines: ['sierra_pinto', 'sierra_dohc', 'volvo_b230_bmwbox', 'bmw_m50b25'],
    tag: 'Klassisk Kardaani-bil (2,0 OHC/Pinto, 2,0 DOHC eller motorbyte)',
    desc: 'En av de mest omtalade bakhjulsdrivarna i Rokkiralli. Körs med klassisk 2,0 OHC Pinto, 2,0 DOHC eller med utbytt motor (t.ex. Volvo B230 eller BMW sexa).' },
  { id: 'v940', name: 'Volvo 240 / 740 / 940 2.3 Rödblock', nick: 'Rödblockare', cls: 'kardaani', drv: 'rwd', body: 'wagon', price: 850,
    Vd: 2.3, cyl: 4, redline: 6200, rc: 9.8, etaPeak: 0.89, peakRpm: 4100, mass: 1210, regMass: 1380, wb: 2.77, front: 0.53,
    final: 3.73, gears: [4.03, 2.16, 1.37, 1.00, 0.82], CdA: 0.70, cool: 60, boost: 0,
    defaultEng: 'volvo_b230', engines: ['volvo_b230', 'volvo_b230_folkrace', 'volvo_b230_bmwbox'],
    tag: '2,3-liters rödblock (B23 / B230) med lukkoperä',
    desc: 'Stommen i finsk och nordisk folkrace/Rokkiralli: 2,3-liters rödblock (B23/B230), svetsad bakaxel (lukkoperä) och kombi som kan kapas enligt farmariauton typistys!' },
  { id: 'passat_kardaani', name: 'VW Passat B5 / Audi A4 2.8 V6 (RWD-ombyggd)', nick: 'Takaveto-V6', cls: 'kardaani', drv: 'rwd', body: 'sedan', price: 850,
    Vd: 2.8, cyl: 6, redline: 6800, rc: 10.3, etaPeak: 0.91, peakRpm: 4800, mass: 1180, regMass: 1360, wb: 2.70, front: 0.54,
    final: 3.89, gears: [3.50, 1.94, 1.30, 0.94, 0.76], CdA: 0.65, cool: 66, boost: 0,
    defaultEng: 'vag_28_v6', engines: ['vag_28_v6', 'vag_18_20v'],
    tag: 'Ombyggd från 4WD till bakhjulsdrift med 2,8 V6 (Kardaani)',
    desc: 'Längsmonterad 2,8-liters 30V V6 i Passat B5 / Audi A4 som byggts om från fyrhjulsdrift (Syncro/Quattro) till ren bakhjulsdrift med lukkoperä för Kardaani!' },
  // Andersson Motorsports egna bilar (3D-modellerna gjorda med Tripo AI av Arvid Andersson)
  { id: 'passat_k265', name: 'VW Passat B5 2.8 V6 krockad', nick: 'Bucklan', cls: 'kardaani', drv: 'rwd', body: 'sedan', price: 850,
    Vd: 2.8, cyl: 6, redline: 6800, rc: 10.3, etaPeak: 0.91, peakRpm: 4800, mass: 1180, regMass: 1360, wb: 2.70, front: 0.54,
    final: 3.89, gears: [3.50, 1.94, 1.30, 0.94, 0.76], CdA: 0.66, cool: 66, boost: 0,
    defaultEng: 'vag_28_v6', engines: ['vag_28_v6', 'vag_18_20v'],
    tag: 'Krockad Passat – 2,8 V6 ombyggd till bakhjulsdrift (Kardaani)',
    desc: 'En rokkiralli-Passat som den ser ut efter en ordentlig smäll i fronten: omålad reservskärm, intryckt framparti och skrapad lack runt om. Under bucklorna sitter den längsmonterade 2,8-liters 30V V6:an, ombyggd från fyrhjulsdrift till bakhjulsdrift med lukkoperä.' },
  { id: 'passat_k165', name: 'VW Passat B5 Variant 3.0 V6 bakhjulsdriven', nick: 'Panssari', cls: 'kardaani', drv: 'rwd', body: 'wagon', price: 850,
    Vd: 3.0, cyl: 6, redline: 6800, rc: 10.5, etaPeak: 0.92, peakRpm: 5200, mass: 1240, regMass: 1420, wb: 2.70, front: 0.55,
    final: 3.89, gears: [3.50, 1.94, 1.30, 0.94, 0.76], CdA: 0.69, cool: 68, boost: 0,
    defaultEng: 'vw30_v6', engines: ['vw30_v6', 'vag_28_v6', 'vag_18_20v'],
    tag: 'Vinröd Passat-kombi – 3,0 V6, omkring 250 hk, bakhjulsdriven',
    desc: 'En vinröd Passat B5 Variant, ombyggd till bakhjulsdrift med lukkoperä. 3,0-liters V6 med omkring 250 hk – kraftig och lätt att sätta i sladd.' },
  { id: 'sierra_215', name: 'Ford Sierra 2.0 svart', nick: 'Riesan', cls: 'kardaani', drv: 'rwd', body: 'hatch', price: 850,
    Vd: 2.0, cyl: 4, redline: 6400, rc: 9.4, etaPeak: 0.87, peakRpm: 4100, mass: 1040, regMass: 1130, wb: 2.61, front: 0.53,
    final: 3.62, gears: [3.65, 1.97, 1.37, 1.00, 0.82], CdA: 0.65, cool: 48, boost: 0,
    defaultEng: 'sierra_pinto', engines: ['sierra_pinto', 'sierra_dohc', 'volvo_b230_bmwbox', 'bmw_m50b25'],
    tag: 'Svart Sierra med marmorerad huv – 2,0 Pinto, bakhjulsdriven',
    desc: 'Riesan är en svart Ford Sierra med vit front, marmorerad motorhuv och graffiti på bakluckan. Klassisk 2,0 Pinto och bakhjulsdrift; DOHC, Volvo B230 eller BMW-sexa går att byta in.' },
  { id: 'omega_163', name: 'Opel Omega B Caravan 2.5 V6', nick: 'Omegan', cls: 'kardaani', drv: 'rwd', body: 'wagon', price: 850,
    Vd: 2.5, cyl: 6, redline: 6500, rc: 10.0, etaPeak: 0.89, peakRpm: 4600, mass: 1290, regMass: 1460, wb: 2.73, front: 0.53,
    final: 3.70, gears: [3.86, 2.18, 1.38, 1.00, 0.81], CdA: 0.70, cool: 62, boost: 0,
    defaultEng: 'opel_25_v6', engines: ['opel_25_v6', 'opel_20_16v'],
    tag: 'Svart Omega-kombi med röda ränder – 2,5 V6, bakhjulsdriven',
    desc: 'Omegan är en svart Opel Omega B Caravan med två röda ränder över hela bilen. Lång hjulbas och 2,5-liters V6 med bakhjulsdrift – lugn på raksträckorna och lätt att styra med gasen.' },
  { id: 'bmw325', name: 'BMW 3-serie E36 / E46 (M50 / M52 / M54)', nick: 'Bemari', cls: 'kardaani', drv: 'rwd', body: 'sedan', price: 1600,
    Vd: 2.5, cyl: 6, redline: 6900, rc: 10.0, etaPeak: 0.92, peakRpm: 4900, mass: 1150, regMass: 1280, wb: 2.70, front: 0.50,
    final: 3.45, gears: [4.20, 2.49, 1.66, 1.24, 1.00], CdA: 0.64, cool: 68, boost: 0,
    defaultEng: 'bmw_m50b25', engines: ['bmw_m50b20', 'bmw_m50b25', 'bmw_m52b28', 'bmw_m54b30'],
    tag: 'Raka sexor 2,0–2,8 L (M50/M52) & 3,0 L (M54)',
    desc: 'Förekommer flitigt i aktuella Rokkiralliannonser! 50/50-viktfördelning, svetsad diff (lukkoperä) och raka sexor från 2,0–2,8 liter (M50/M52) upp till 3,0 liter (M54B30).' },

  // ---- nya Kardaani-bilar med 3D-modeller (december 2026) ----
  { id: 'lada2107', name: 'Lada 2107 1.6 1995', nick: 'Seiska', cls: 'kardaani', drv: 'rwd', body: 'sedan', price: 850,
    Vd: 1.57, cyl: 4, redline: 5600, rc: 8.5, etaPeak: 0.84, peakRpm: 3400, mass: 1030, regMass: 1110, wb: 2.424, front: 0.54,
    final: 4.10, gears: [3.67, 2.10, 1.36, 1.00, 0.82], CdA: 0.72, cool: 40, boost: 0,
    defaultEng: 'vaz_2106', engines: ['vaz_2106'],
    tag: 'Sovjetisk Kardaani – 1,6 L 8V förgasare, 75 hk, stel bakaxel',
    desc: 'Lada 2107 byggdes 1982–2012 och är en Fiat 124 i grunden: bakhjulsdrift, stel bakaxel och en 1,6-liters fyra med kedjedriven överliggande kamaxel (75 hk). Tung för effekten men nästan omöjlig att ta sönder – och den glider fint.' },
  { id: 'corolla_dx', name: 'Toyota Corolla DX KE70 1981', nick: 'Koro', cls: 'kardaani', drv: 'rwd', body: 'sedan', price: 3500,
    Vd: 1.29, cyl: 4, redline: 6000, rc: 9.0, etaPeak: 0.84, peakRpm: 3800, mass: 860, regMass: 930, wb: 2.40, front: 0.54,
    final: 4.30, gears: [3.79, 2.18, 1.42, 1.00, 0.86], CdA: 0.66, cool: 35, boost: 0,
    defaultEng: 'toyota_4k', engines: ['toyota_4k', 'toyota_2t', 'toyota_4age'],
    tag: 'Lätt klassisk Kardaani – 1,3 4K stötstångsfyra, 65 hk; 4A-GE-byte möjligt',
    desc: 'Corolla DX (KE70) från början av 80-talet: lätt fyrdörrars sedan med bakhjulsdrift och stel bakaxel. 1,3-liters 4K-U är klen men tålig. Mekarnas favorit är att byta till 1,6 4A-GE 16V från AE86 – då blir den en riktig sladdmaskin.' },
  { id: 'bmw116', name: 'BMW 116i E87 2005', nick: 'Ykkönen', cls: 'kardaani', drv: 'rwd', body: 'hatch', price: 2200,
    Vd: 1.6, cyl: 4, redline: 6500, rc: 10.5, etaPeak: 0.86, peakRpm: 4300, mass: 1220, regMass: 1310, wb: 2.66, front: 0.50,
    final: 3.64, gears: [4.23, 2.52, 1.66, 1.22, 1.00], CdA: 0.68, cool: 50, boost: 0,
    defaultEng: 'bmw_n45b16', engines: ['bmw_n45b16', 'bmw_n46b20'],
    tag: 'Bakhjulsdriven halvkombi – 1,6 L 115 hk, 50/50-viktfördelning',
    desc: 'BMW 116i (E87, 2004–2011) – den enda halvkombin i sin klass med bakhjulsdrift. Grundmotorn N45 1,6 är snäll (115 hk), men viktfördelningen 50/50 gör den lätt att styra med gasen. 120i-motorn N46B20 (150 hk) passar rakt in.' },
  { id: 'bmw_e30', name: 'BMW 325i E30 1985', nick: 'Kolmonen', cls: 'kardaani', drv: 'rwd', body: 'sedan', price: 12000,
    Vd: 2.49, cyl: 6, redline: 6500, rc: 9.7, etaPeak: 0.90, peakRpm: 4300, mass: 1180, regMass: 1260, wb: 2.565, front: 0.52,
    final: 3.73, gears: [3.83, 2.20, 1.40, 1.00, 0.81], CdA: 0.62, cool: 60, boost: 0,
    defaultEng: 'bmw_m20b25', engines: ['bmw_m20b25', 'bmw_m20b20', 'bmw_s14b23'],
    tag: 'Klassisk sladdkung – 2,5 L rak sexa M20, 170 hk',
    desc: 'BMW E30 (1982–1994): lätt, bakhjulsdriven och balanserad – den här är byggd i M3-stil med breddade skärmar och vinge. 325i:ns M20B25 rak sexa ger 170 hk och härligt ljud. 320i:ns M20B20 (129 hk) eller M3:ans 2,3 16V S14 (195 hk) kan också monteras.' },
  { id: 'bmw_e90', name: 'BMW 320i E90 2006', nick: 'E90', cls: 'kardaani', drv: 'rwd', body: 'sedan', price: 4500,
    Vd: 1.99, cyl: 4, redline: 6500, rc: 10.5, etaPeak: 0.88, peakRpm: 3600, mass: 1410, regMass: 1500, wb: 2.76, front: 0.50,
    final: 3.46, gears: [4.11, 2.32, 1.54, 1.18, 1.00, 0.85], CdA: 0.65, cool: 65, boost: 0,
    defaultEng: 'bmw_n46b20', engines: ['bmw_n46b20', 'bmw_n52b25', 'bmw_n52b30'],
    tag: 'Tung men modern Kardaani – 2,0 L 150 hk; 325i:s och 330i:s raka sexor ger upp till 258 hk',
    desc: 'BMW 3-serie E90 (2004–2012). 320i:ns N46B20 ger 150 hk; byt till N52-sexan (2,5 L 218 hk eller 3,0 L 258 hk) så hänger den med Passat V6:an. Tyngst i Kardaani, men stabil och snäll på gas.' },

  // ----- Rallylegender 1965–2002 (3D-modeller: supercarmodels (https://sketchfab.com/supercarmodels) och amogusstrikesback2, CC-BY-4.0) – bakhjulsdrivna -----
  { id: 'bmw_m3_e30', name: 'BMW M3 E30 Gr. A 1988', nick: 'M3:an', cls: 'kardaani', drv: 'rwd', body: 'sedan', price: 180000, rally: 1,
    Vd: 2.302, cyl: 4, redline: 7500, rc: 11.0, etaPeak: 0.92, peakRpm: 5600, mass: 1100, regMass: 1200, wb: 2.562, front: 0.52,
    final: 4.1, gears: [3.72, 2.4, 1.77, 1.26, 1.0], CdA: 0.62, cool: 55, boost: 0,
    defaultEng: 'rc_bmw_s14', engines: ['rc_bmw_s14'],
    tag: 'Rallyversionen av M3:an – 2,3 16V, 235 hk, bakhjulsdrift',
    desc: 'BMW M3 E30 i grupp A-utförande med breddade skärmar. Välbalanserad 50/50, rak fyra som vill varvas och bakhjulsdrift – lätt att placera i kurvorna och snabb ut ur dem.' },
  { id: 'fiat_131', name: 'Fiat 131 Abarth Rally 1978', nick: 'Abarthen', cls: 'kardaani', drv: 'rwd', body: 'sedan', price: 160000, rally: 1,
    Vd: 1.995, cyl: 4, redline: 7800, rc: 10.5, etaPeak: 0.92, peakRpm: 5800, mass: 980, regMass: 1060, wb: 2.49, front: 0.54,
    final: 4.3, gears: [3.2, 2.06, 1.48, 1.17, 0.95], CdA: 0.64, cool: 55, boost: 0,
    defaultEng: 'rc_fiat_abarth20', engines: ['rc_fiat_abarth20'],
    tag: 'Trefaldig världsmästare – 2,0 16V, 215 hk, bakhjulsdrift',
    desc: 'Fiat 131 Abarth vann märkes-VM 1977, 1978 och 1980. En vanlig familjesedan med breda plastskärmar, Abarth-motor och oberoende bakfjädring – stabil och lätt att sladda.' },
  { id: 'escort_rs1800', name: 'Ford Escort RS1800 Mk2 1979', nick: 'RS1800', cls: 'kardaani', drv: 'rwd', body: 'sedan', price: 120000, rally: 1,
    Vd: 1.993, cyl: 4, redline: 8500, rc: 11.5, etaPeak: 0.93, peakRpm: 6300, mass: 900, regMass: 980, wb: 2.4, front: 0.52,
    final: 4.4, gears: [2.98, 2.01, 1.4, 1.0, 0.82], CdA: 0.62, cool: 55, boost: 0,
    defaultEng: 'rc_ford_bda20', engines: ['rc_ford_bda20'],
    tag: 'Den klassiska bakhjulsdrivna rallybilen – BDA 2.0, 245 hk, 900 kg',
    desc: 'Escort RS1800 vann rally-VM 1979 och Ari Vatanen tog förar-VM 1981. Lätt, enkel och bakhjulsdriven med stel bakaxel – kastas in i kurvan och körs på gasen.' },
  { id: 'porsche_911', name: 'Porsche 911 SC RS 1984', nick: 'Elvan', cls: 'kardaani', drv: 'rwd', body: 'sedan', price: 300000, rally: 1,
    Vd: 2.994, cyl: 6, redline: 7200, rc: 10.3, etaPeak: 0.92, peakRpm: 5200, mass: 1060, regMass: 1140, wb: 2.27, front: 0.38,
    final: 4.0, gears: [3.18, 1.83, 1.26, 0.97, 0.76], CdA: 0.65, cool: 60, boost: 0,
    defaultEng: 'rc_porsche_30', engines: ['rc_porsche_30'],
    tag: 'Motorn bak – 3,0 boxersexa, 255 hk, mycket vikt på bakhjulen',
    desc: 'Porsche 911 SC RS (grupp B, 1984). Motorn hänger bakom bakaxeln: enormt grepp ut ur kurvorna men bakvagnen pendlar om man lättar på gasen mitt i kurvan.' },
  { id: 'alpine_a110', name: 'Alpine-Renault A110 1800 1973', nick: 'Berlinetten', cls: 'kardaani', drv: 'rwd', body: 'sedan', price: 120000, rally: 1,
    Vd: 1.796, cyl: 4, redline: 7200, rc: 10.5, etaPeak: 0.9, peakRpm: 5600, mass: 720, regMass: 790, wb: 2.1, front: 0.38,
    final: 4.1, gears: [3.6, 2.25, 1.6, 1.21, 0.97], CdA: 0.55, cool: 45, boost: 0,
    defaultEng: 'rc_renault_18', engines: ['rc_renault_18'],
    tag: 'Lätt plastbil med motorn bak – 1,8 L, 175 hk, 720 kg',
    desc: 'Alpine A110 vann det första rally-VM:et för märken 1973. Plastkaross på stålrörsram och motorn bak – extremt lätt och kvick, men nervös på höga farter.' },
  { id: 'lancia_stratos', name: 'Lancia Stratos HF 1975', nick: 'Stratos', cls: 'kardaani', drv: 'rwd', body: 'sedan', price: 450000, rally: 1,
    Vd: 2.418, cyl: 6, redline: 7800, rc: 10.5, etaPeak: 0.92, peakRpm: 6000, mass: 920, regMass: 1000, wb: 2.18, front: 0.42,
    final: 4.0, gears: [3.15, 2.12, 1.59, 1.24, 0.95], CdA: 0.6, cool: 60, boost: 0,
    defaultEng: 'rc_ferrari_dino', engines: ['rc_ferrari_dino'],
    tag: 'Den första riktiga rallybilen – Ferrari-V6 i mitten, 280 hk',
    desc: 'Lancia Stratos HF byggdes enbart för rally och vann märkes-VM 1974, 1975 och 1976. Mycket kort hjulbas och mittmotor: vrider sig blixtsnabbt, kräver en lugn hand.' },
  // ===================== SUPER – SUPER ROCK (MOTORBYTEN, TURBO & V8) =====================
  { id: 'starlet_super', name: 'Toyota Starlet KP60 Super (Motorbyte)', nick: 'Super-Starlet', cls: 'super', drv: 'rwd', body: 'hatch', price: 3200,
    Vd: 2.0, cyl: 4, redline: 7600, rc: 10.6, etaPeak: 0.94, peakRpm: 5800, mass: 790, regMass: 860, wb: 2.30, front: 0.50,
    final: 4.10, gears: [3.55, 2.04, 1.40, 1.10, 0.88], CdA: 0.61, cool: 58, boost: 0,
    defaultEng: 'opel_20_16v', engines: ['opel_20_16v', 'volvo_b230_bmwbox', 'bmw_m50b25'],
    tag: 'Ultralätt 2026 Super-bygge med utbytt drivlina',
    desc: 'Rapporterad i Super under 2026! I en fjäderlätt Starlet-kaross ger ett motorbyte (2,0 16V, Volvo B230 eller BMW-sexa) ett extremt vikt/effekt-förhållande på rallydäck/slicks.' },
  { id: 'ascona_super', name: 'Opel Ascona B Super (Volvo B230 & BMW-låda)', nick: 'Volvo-Ascona', cls: 'super', drv: 'rwd', body: 'sedan', price: 5500,
    Vd: 2.3, cyl: 4, redline: 6800, rc: 9.0, etaPeak: 0.92, peakRpm: 4600, mass: 960, regMass: 1050, wb: 2.52, front: 0.51,
    final: 3.73, gears: [4.20, 2.49, 1.66, 1.24, 1.00], CdA: 0.63, cool: 66, boost: 0.55, ic: 0.6, boostStart: 2400, boostFull: 3600,
    defaultEng: 'volvo_b230_bmwbox', engines: ['volvo_b230_bmwbox', 'bmw_m54b30', 'volvo_v8_44'],
    tag: 'Verkligt Super-bygge: Opel-kaross + Volvo-motor + BMW-låda',
    desc: 'Dokumenterad Super-bil till salu i Finland: Ascona-kaross kombinerad med 2,3-liters Volvo-motor och BMW-växellåda. I Super säger karossen lite om tekniken under huven!' },
  { id: 'saab9000', name: 'Ford Escort Mk2 Super (Motorbyte)', nick: 'Super-Escort', cls: 'super', drv: 'rwd', body: 'sedan', price: 7800,
    Vd: 2.3, cyl: 4, redline: 7400, rc: 10.4, etaPeak: 0.94, peakRpm: 5600, mass: 860, regMass: 940, wb: 2.40, front: 0.50,
    final: 3.89, gears: [3.65, 2.04, 1.38, 1.08, 0.86], CdA: 0.62, cool: 62, boost: 0,
    defaultEng: 'volvo_b230_folkrace', engines: ['volvo_b230_folkrace', 'sierra_cosworth', 'bmw_m52b28'],
    tag: 'Klassisk Super-Escort med motorbyte & Super-kaaret',
    desc: 'Lätt bakhjulsdriven Escort med utbytt motor och Super-luokan kaaret (8 karossfästen, kattoristikko & hörntrianglar). Kan även köras med Cosworth-turbo i Super!' },
  { id: 'sierra_super', name: 'BMW E36 / Sierra Super Turbo', nick: 'Super-Turbo', cls: 'super', drv: 'rwd', body: 'sedan', price: 12500,
    Vd: 2.0, cyl: 4, redline: 7200, rc: 8.3, etaPeak: 0.92, peakRpm: 5000, mass: 1080, regMass: 1200, wb: 2.68, front: 0.51,
    final: 3.45, gears: [4.20, 2.49, 1.66, 1.24, 1.00], CdA: 0.64, cool: 72, boost: 0.70, ic: 0.65, boostStart: 2500, boostFull: 3700,
    defaultEng: 'sierra_cosworth', engines: ['sierra_cosworth', 'bmw_m54b30', 'volvo_b230_bmwbox', 'volvo_v8_44'],
    tag: 'Överladdad Super-maskin / Motorbyte utan myyntivelvoite',
    desc: 'Byggd för Super Rock: turbo är tillåtet, rallydäck/slicks ger brutalt fäste och bilen har ingen myyntivelvoite på 850 €.' },
  { id: 'volvo_v8_super', name: 'Volvo 240 / 740 V8 Super (2026-bygge)', nick: 'V8-Volvo', cls: 'super', drv: 'rwd', body: 'sedan', price: 19500,
    Vd: 4.4, cyl: 8, redline: 6600, rc: 10.2, etaPeak: 0.91, peakRpm: 4500, mass: 1180, regMass: 1340, wb: 2.65, front: 0.53,
    final: 3.54, gears: [4.00, 2.40, 1.58, 1.19, 0.94], CdA: 0.67, cool: 82, boost: 0,
    defaultEng: 'volvo_v8_44', engines: ['volvo_v8_44', 'volvo_b230_bmwbox'],
    tag: 'Rapporterad V8-Volvo i Super säsongen 2026!',
    desc: 'Ett finskt team rapporterar tävling med V8-Volvo i Super under 2026! 4,4-liters V8 ger ett massivt vridmoment från tomgång till varvstopp och oslagbart ljud.' },
  { id: 'passat_ruinen', name: 'VW Passat B5 Variant 2.8 V6 Super', nick: 'Ruinen', cls: 'super', drv: 'fwd', body: 'wagon', price: 2500,
    Vd: 2.8, cyl: 6, redline: 6800, rc: 10.3, etaPeak: 0.91, peakRpm: 4800, mass: 1250, regMass: 1420, wb: 2.703, front: 0.62,
    final: 3.89, gears: [3.50, 1.94, 1.30, 0.94, 0.76], CdA: 0.70, cool: 64, boost: 0,
    defaultEng: 'vag_28_v6', engines: ['vag_28_v6', 'vag_18_20v', 'vag_20_alt'],
    tag: 'Mörkblå Passat-kombi i Super – 2,8 V6, framhjulsdriven',
    desc: 'Ruinen är en sliten mörkblå Passat B5 Variant med avskalad front i Super-klassen. 2,8-liters V6 och framhjulsdrift; i Super får den både lukkoperä, turbo och rallydäck.' },
  { id: 'volvo740_s233', name: 'Volvo 740 2.3 Super', nick: '740', cls: 'super', drv: 'rwd', body: 'sedan', price: 2500,
    Vd: 2.3, cyl: 4, redline: 6600, rc: 10.2, etaPeak: 0.92, peakRpm: 4900, mass: 1180, regMass: 1340, wb: 2.77, front: 0.53,
    final: 3.73, gears: [4.03, 2.16, 1.37, 1.00, 0.82], CdA: 0.70, cool: 66, boost: 0,
    defaultEng: 'volvo_b230_folkrace', engines: ['volvo_b230_folkrace', 'volvo_b230_bmwbox', 'volvo_b230', 'volvo_v8_44'],
    tag: 'Svart Volvo 740 i Super – trimmat 2,3 rödblock, bakhjulsdriven',
    desc: 'En svart Volvo 740 sedan i Super-klassen. Trimmat 2,3-liters rödblock och bakhjulsdrift i en lång och stabil kaross; i Super går det att bygga vidare med BMW-låda, V8 eller turbo.' },
  { id: 'audi_a6_v8', name: 'Audi A6 C6 Avant 4.2 V8 FSI quattro', nick: 'V8-Audin', cls: 'super', drv: 'awd', body: 'wagon', price: 9500,
    Vd: 4.2, cyl: 8, redline: 6800, rc: 12.5, etaPeak: 0.9, peakRpm: 4975, mass: 1650, regMass: 1820, wb: 2.843, front: 0.58,
    final: 3.20, gears: [4.17, 2.34, 1.52, 1.14, 0.87, 0.69], CdA: 0.75, cool: 95, boost: 0,
    defaultEng: 'x_audi_bvj_fsi', engines: ['x_audi_bvj_fsi'],
    tag: 'Svart kombi med fyrhjulsdrift i Super – 4,2 V8 FSI, 350 hk',
    desc: 'En svart Audi A6 C6 Avant med 4,2-liters V8 FSI på 350 hk och quattro-fyrhjulsdrift. Tung men med enormt grepp och vridmoment – i Super finns ingen viktgräns.' },
  { id: 'flixbus', name: 'VDL Futura FHD2 turistbuss', nick: 'Flixbussen', cls: 'super', drv: 'rwd', body: 'wagon', price: 3000,
    Vd: 10.8, cyl: 6, redline: 2300, rc: 5.8, etaPeak: 0.90, peakRpm: 1150, mass: 13200, regMass: 13500, wb: 6.10, front: 0.36,
    final: 2.80, gears: [4.46, 3.53, 2.79, 2.21, 1.75, 1.38, 1.09, 0.86], CdA: 3.10, cool: 240, boost: 2.0,
    defaultEng: 'paccar_mx11', engines: ['paccar_mx11'],
    len: 12.1, wid: 3.1, camF: 4.95, camY: 1.05, lock: 1.35,
    tag: 'En hel turistbuss i Super – 10,8 L sexcylindrig turbodiesel, 449 hk och 13 ton',
    desc: 'Flixbussen är en grön tvåaxlig turistbuss, 12 meter lång och 13 ton tung, som får köra i Super där det inte finns någon viktgräns. 10,8-liters turbodiesel med 449 hk och enormt vridmoment från tomgång. Den accelererar sakta och svänger brett, men den som krockar med den flyger.' },
  // ----- Rallylegender 1965–2002 (3D-modeller: supercarmodels (https://sketchfab.com/supercarmodels) och amogusstrikesback2, CC-BY-4.0) – Super: turbo och fyrhjulsdrift -----
  { id: 'renault5_turbo', name: 'Renault 5 Maxi Turbo 1985', nick: 'Maxi', cls: 'super', drv: 'rwd', body: 'hatch', price: 350000, rally: 1,
    Vd: 1.397, cyl: 4, redline: 7000, rc: 7.0, etaPeak: 0.92, peakRpm: 5000, mass: 905, regMass: 990, wb: 2.43, front: 0.4,
    final: 4.2, gears: [3.0, 1.9, 1.4, 1.1, 0.9], CdA: 0.62, cool: 70, boost: 1.3, ic: 0.6, boostStart: 3200, boostFull: 4600,
    defaultEng: 'rc_renault_14t', engines: ['rc_renault_14t'],
    tag: 'Grupp B med motorn i mitten – 1,4 turbo, 350 hk, bakhjulsdrift',
    desc: 'Renault 5 Maxi Turbo (grupp B). Motorn sitter där baksätet var och driver bakhjulen – enormt turbolyft när den väl kommer och en bakvagn som vill komma runt.' },
  { id: 'audi_quattro', name: 'Audi Sport quattro S1 E2 1985', nick: 'Quattron', cls: 'super', drv: 'awd', body: 'hatch', price: 600000, rally: 1,
    Vd: 2.11, cyl: 5, redline: 7800, rc: 7.5, etaPeak: 0.93, peakRpm: 5200, mass: 1090, regMass: 1180, wb: 2.22, front: 0.6,
    final: 4.2, gears: [3.0, 2.1, 1.6, 1.3, 1.05, 0.88], CdA: 0.7, cool: 90, boost: 1.5, ic: 0.7, boostStart: 3000, boostFull: 4500,
    defaultEng: 'rc_audi_21t', engines: ['rc_audi_21t'],
    tag: 'Grupp B-monster med fyrhjulsdrift – 2,1 femcylindrig turbo, 470 hk',
    desc: 'Audi Sport quattro S1 E2 – bilen som gjorde fyrhjulsdriften till ett måste i rally. Femcylindrig turbo framför framaxeln, stora vingar och 470 hk – drar som ett tåg men vill gärna rakt fram.' },
  { id: 'lancia_s4', name: 'Lancia Delta S4 1986', nick: 'S4:an', cls: 'super', drv: 'awd', body: 'hatch', price: 600000, rally: 1,
    Vd: 1.759, cyl: 4, redline: 8000, rc: 7.0, etaPeak: 0.93, peakRpm: 5500, mass: 890, regMass: 980, wb: 2.44, front: 0.4,
    final: 4.3, gears: [3.0, 2.1, 1.6, 1.3, 1.05], CdA: 0.68, cool: 90, boost: 1.6, ic: 0.7, boostStart: 1800, boostFull: 3800,
    defaultEng: 'rc_lancia_s4', engines: ['rc_lancia_s4'],
    tag: 'Den vildaste av dem alla – kompressor + turbo, 480 hk, mittmotor',
    desc: 'Lancia Delta S4 (grupp B, 1985–86) hade både kompressor och turbo, mittmotor och fyrhjulsdrift i en rörram. Inget turbolyft, bara rå kraft – snabbast av allt men oförlåtande.' },
  { id: 'peugeot_205', name: 'Peugeot 205 T16 Evo 2 1986', nick: 'T16', cls: 'super', drv: 'awd', body: 'hatch', price: 600000, rally: 1,
    Vd: 1.775, cyl: 4, redline: 8000, rc: 7.0, etaPeak: 0.93, peakRpm: 5400, mass: 910, regMass: 1000, wb: 2.54, front: 0.4,
    final: 4.3, gears: [3.0, 2.1, 1.6, 1.3, 1.05], CdA: 0.68, cool: 90, boost: 1.5, ic: 0.7, boostStart: 3200, boostFull: 4700,
    defaultEng: 'rc_peugeot_xu8t', engines: ['rc_peugeot_xu8t'],
    tag: 'Världsmästare 1985 och 1986 – mittmotor, turbo och fyrhjulsdrift, 450 hk',
    desc: 'Peugeot 205 T16 vann rally-VM 1985 och 1986 (Timo Salonen och Juha Kankkunen). Mittmotor och fyrhjulsdrift i en kort kaross – vrider sig lätt och har grepp överallt.' },
  { id: 'ford_rs200', name: 'Ford RS200 Evolution 1986', nick: 'RS200', cls: 'super', drv: 'awd', body: 'hatch', price: 450000, rally: 1,
    Vd: 1.803, cyl: 4, redline: 8000, rc: 7.2, etaPeak: 0.93, peakRpm: 5400, mass: 1050, regMass: 1140, wb: 2.53, front: 0.42,
    final: 4.3, gears: [3.0, 2.1, 1.6, 1.3, 1.05], CdA: 0.66, cool: 88, boost: 1.4, ic: 0.7, boostStart: 3300, boostFull: 4800,
    defaultEng: 'rc_ford_bdt', engines: ['rc_ford_bdt'],
    tag: 'Fords grupp B-bil – mittmotor, turbo och fyrhjulsdrift, 420 hk',
    desc: 'Ford RS200 byggdes för grupp B och blev sedan en legend i rallycross. Mittmotor, växellådan fram för bättre viktfördelning och fyrhjulsdrift – välbalanserad och stabil.' },
  { id: 'lancia_delta', name: 'Lancia Delta HF Integrale 1992', nick: 'Deltan', cls: 'super', drv: 'awd', body: 'hatch', price: 80000, rally: 1,
    Vd: 1.995, cyl: 4, redline: 7000, rc: 8.0, etaPeak: 0.92, peakRpm: 4500, mass: 1200, regMass: 1300, wb: 2.48, front: 0.6,
    final: 4.1, gears: [3.5, 2.17, 1.54, 1.17, 0.93], CdA: 0.68, cool: 80, boost: 1.0, ic: 0.7, boostStart: 2600, boostFull: 3800,
    defaultEng: 'rc_lancia_20t', engines: ['rc_lancia_20t'],
    tag: 'Sexfaldig märkesvärldsmästare – 2,0 turbo, 295 hk, fyrhjulsdrift',
    desc: 'Lancia Delta HF Integrale vann märkes-VM sex år i rad (1987–1992). En vanlig halvkombi med breda skärmar, turbo och fyrhjulsdrift – lättkörd och snabb på alla underlag.' },
  { id: 'toyota_celica', name: 'Toyota Celica GT-Four ST185 1993', nick: 'Celican', cls: 'super', drv: 'awd', body: 'hatch', price: 35000, rally: 1,
    Vd: 1.998, cyl: 4, redline: 7200, rc: 8.5, etaPeak: 0.92, peakRpm: 4600, mass: 1200, regMass: 1300, wb: 2.525, front: 0.6,
    final: 4.3, gears: [3.29, 1.96, 1.42, 1.08, 0.86], CdA: 0.66, cool: 80, boost: 1.0, ic: 0.7, boostStart: 2700, boostFull: 3900,
    defaultEng: 'rc_toyota_3sgte', engines: ['rc_toyota_3sgte'],
    tag: 'Japansk VM-vinnare – 2,0 turbo, 295 hk, fyrhjulsdrift',
    desc: 'Toyota Celica GT-Four ST185 gav Juha Kankkunen förar-VM 1993 och Toyota märkes-VM. Lång och stabil med jämn kraft – lätt att köra fort.' },
  { id: 'escort_cosworth', name: 'Ford Escort RS Cosworth 1994', nick: 'Cossien', cls: 'super', drv: 'awd', body: 'sedan', price: 70000, rally: 1,
    Vd: 1.993, cyl: 4, redline: 7000, rc: 8.0, etaPeak: 0.92, peakRpm: 4600, mass: 1230, regMass: 1330, wb: 2.55, front: 0.58,
    final: 4.1, gears: [3.6, 2.2, 1.6, 1.25, 1.0], CdA: 0.68, cool: 80, boost: 1.0, ic: 0.7, boostStart: 2700, boostFull: 3900,
    defaultEng: 'rc_ford_yb', engines: ['rc_ford_yb'],
    tag: 'Escort med Sierra-chassi och valsvinge – 2,0 turbo, 300 hk',
    desc: 'Ford Escort RS Cosworth (1992–1996) är en Escort-kaross på Sierra Cosworths fyrhjulsdrivna golv, med den stora valsvingen bak. Stabil och stark – en favorit även i rallycross.' },
  { id: 'subaru_impreza', name: 'Subaru Impreza WRC 1997', nick: 'Imprezan', cls: 'super', drv: 'awd', body: 'sedan', price: 350000, rally: 1,
    Vd: 1.994, cyl: 4, redline: 7500, rc: 8.0, etaPeak: 0.92, peakRpm: 4800, mass: 1230, regMass: 1330, wb: 2.52, front: 0.58,
    final: 4.1, gears: [3.6, 2.2, 1.6, 1.25, 1.0, 0.85], CdA: 0.66, cool: 82, boost: 1.0, ic: 0.7, boostStart: 2800, boostFull: 4000,
    defaultEng: 'rc_subaru_ej20', engines: ['rc_subaru_ej20'],
    tag: 'Blå och gul VM-legend – boxerturbo, 300 hk, fyrhjulsdrift',
    desc: 'Subaru Impreza WRC97 vann märkes-VM 1997. Boxermotorn sitter lågt och ger låg tyngdpunkt – bilen är lugn och har grepp, och låter som inget annat.' },
  { id: 'lancer_evo', name: 'Mitsubishi Lancer Evolution VII WRC 2002', nick: 'Evon', cls: 'super', drv: 'awd', body: 'sedan', price: 300000, rally: 1,
    Vd: 1.997, cyl: 4, redline: 7500, rc: 8.5, etaPeak: 0.92, peakRpm: 4600, mass: 1230, regMass: 1330, wb: 2.62, front: 0.58,
    final: 4.1, gears: [3.6, 2.2, 1.6, 1.25, 1.0, 0.85], CdA: 0.66, cool: 82, boost: 1.0, ic: 0.7, boostStart: 2700, boostFull: 3900,
    defaultEng: 'rc_mitsu_4g63', engines: ['rc_mitsu_4g63'],
    tag: 'Makinens efterträdare – 4G63 turbo, 300 hk, fyrhjulsdrift',
    desc: 'Mitsubishi Lancer Evolution – bilen som Tommi Mäkinen vann fyra förar-VM i rad med (1996–1999). Aktiv mittdiff och ett segt turbovridmoment gör den lätt att få runt.' },
  { id: 'peugeot_206', name: 'Peugeot 206 WRC 2002', nick: 'Tvåhundrasexan', cls: 'super', drv: 'awd', body: 'hatch', price: 350000, rally: 1,
    Vd: 1.997, cyl: 4, redline: 7500, rc: 8.5, etaPeak: 0.92, peakRpm: 4800, mass: 1230, regMass: 1330, wb: 2.468, front: 0.58,
    final: 4.1, gears: [3.6, 2.2, 1.6, 1.25, 1.0, 0.85], CdA: 0.64, cool: 82, boost: 1.0, ic: 0.7, boostStart: 2800, boostFull: 4000,
    defaultEng: 'rc_peugeot_xu9j4', engines: ['rc_peugeot_xu9j4'],
    tag: 'Trefaldig märkesvärldsmästare – 2,0 turbo, 300 hk, fyrhjulsdrift',
    desc: 'Peugeot 206 WRC vann märkes-VM 2000, 2001 och 2002 och Marcus Grönholm tog förar-VM 2000 och 2002. Kort och kvick med fyrhjulsdrift – vrider sig lätt i snäva kurvor.' },
];

// Dokumenterade motoralternativ och motorbyten (Tekniikanvaihto) i Rokkiralli!
export const ENGINES = {
  // Motoralternativ i garaget (passar alla bilar, gratis). hp = effekt med standardtrim; w = motorvikt (kg)
  g09_3: { id: 'g09_3', gen: 1, name: '0,9 L R3 8V', Vd: 0.9, cyl: 3, valves: 8, hp: 35, w: 75, redline: 6000, rc: 9.5, etaPeak: 0.82, peakRpm: 4200, price: 150, desc: 'Liten trecylindrig. Lätt framvagn men nästan ingen kraft.' },
  g13_4: { id: 'g13_4', gen: 1, name: '1,3 L R4 8V', Vd: 1.3, cyl: 4, valves: 8, hp: 67, w: 95, redline: 6200, rc: 9.5, etaPeak: 0.84, peakRpm: 4400, price: 250, desc: 'Enkel åttaventilare.' },
  g16_5: { id: 'g16_5', gen: 1, name: '1,6 L R5 8V', Vd: 1.6, cyl: 5, valves: 8, hp: 97, w: 120, redline: 6300, rc: 9.6, etaPeak: 0.85, peakRpm: 4500, price: 400, desc: 'Liten femcylindrig.' },
  g20_5: { id: 'g20_5', gen: 1, name: '2,0 L R5 8V', Vd: 2.0, cyl: 5, valves: 8, hp: 150, w: 140, redline: 6500, rc: 9.6, etaPeak: 0.88, peakRpm: 4600, price: 500, desc: 'Mazda 626:ans motor. Jämn och seg.' },
  g25_5: { id: 'g25_5', gen: 1, name: '2,5 L R5 20V', Vd: 2.5, cyl: 5, valves: 20, hp: 166, w: 160, redline: 6800, rc: 10.0, etaPeak: 0.89, peakRpm: 4800, price: 750, desc: 'Fyrventilig femma med bra mellanregister.' },
  g30_v6: { id: 'g30_v6', gen: 1, name: '3,0 L V6 24V', Vd: 3.0, cyl: 6, valves: 24, hp: 220, w: 175, redline: 6800, rc: 10.0, etaPeak: 0.90, peakRpm: 5000, price: 900, desc: 'Mondeo ST220:ns V6.' },
  vw30_v6: { id: 'vw30_v6', gen: 1, name: '3,0 L V6 24V (VW)', Vd: 3.0, cyl: 6, valves: 24, hp: 260, w: 178, redline: 6800, rc: 10.5, etaPeak: 0.92, peakRpm: 5200, price: 1000, desc: 'Passatens V6 – 260 hk.' },
  g35_v6: { id: 'g35_v6', gen: 1, name: '3,5 L V6 24V', Vd: 3.5, cyl: 6, valves: 24, hp: 270, w: 185, redline: 6900, rc: 10.3, etaPeak: 0.91, peakRpm: 5200, price: 1300, desc: 'Stor V6 med mycket vridmoment.' },
  g40_6: { id: 'g40_6', gen: 1, name: '4,0 L R6 24V', Vd: 4.0, cyl: 6, valves: 24, hp: 321, w: 205, redline: 6800, rc: 10.5, etaPeak: 0.92, peakRpm: 5000, price: 1600, desc: 'Rak sexa – tung men stark.' },
  g52_v8: { id: 'g52_v8', gen: 1, name: '5,2 L V8 32V', Vd: 5.2, cyl: 8, valves: 32, hp: 589, w: 230, redline: 8250, rc: 12.0, etaPeak: 0.96, peakRpm: 6500, price: 4500, desc: 'Högvarvande V8. Brutal på rakorna, tung i nosen.' },
  // Vetari-motorer
  s40_18: { id: 's40_18', name: 'Volvo 1.8 16V (B4184S)', Vd: 1.8, cyl: 4, redline: 6500, rc: 9.8, etaPeak: 0.87, peakRpm: 4300, price: 0, kg: 0,
    desc: 'Fyrcylindrig 1,8-liters sugmotor i Volvo S40/V40.' },
  s40_20: { id: 's40_20', name: 'Volvo 2.0 16V (B4204S)', Vd: 2.0, cyl: 4, redline: 6700, rc: 10.0, etaPeak: 0.89, peakRpm: 4500, price: 160, kg: 4,
    desc: '2,0-liters fyrcylindrig sugmotor i S40/V40 – mer vridmoment i hela registret.' },
  mzr_20: { id: 'mzr_20', name: 'Mazda 2.0 MZR 16V', Vd: 2.0, cyl: 4, redline: 6800, rc: 10.0, etaPeak: 0.90, peakRpm: 4700, price: 0, kg: 0,
    desc: 'Bekräftad i Mazda 3 Rokkirallibygge på Nettiauto. Kvick 2,0-liters aluminiumfyra.' },
  mzr_23: { id: 'mzr_23', name: 'Mazda 2.3 MZR 16V', Vd: 2.3, cyl: 4, redline: 6800, rc: 10.0, etaPeak: 0.91, peakRpm: 4600, price: 220, kg: 6,
    desc: 'Större 2,3-liters MZR-fyra från Mazda 3/6 – betydligt starkare ut ur grushårnålarna.' },
  opel_20_16v: { id: 'opel_20_16v', name: 'Opel 2.0 16V (X20XEV / C20XE)', Vd: 2.0, cyl: 4, redline: 7000, rc: 10.2, etaPeak: 0.91, peakRpm: 5000, price: 0, kg: 0,
    desc: 'Klassisk 2,0 16V Opel-motor – populär både i Astra/Vectra (Vetari) och som motorbyte i Kardaani/Super.' },
  opel_25_v6: { id: 'opel_25_v6', name: 'Opel 2.5 V6 24V (X25XE)', Vd: 2.5, cyl: 6, redline: 6800, rc: 10.0, etaPeak: 0.90, peakRpm: 4700, price: 240, kg: 22,
    desc: '2,5-liters 24V V6 från Vectra/Calibra – fylligt vrid utan turbo.' },
  vag_18_20v: { id: 'vag_18_20v', name: 'VW/Audi 1.8 20V (5 ventiler/cyl)', Vd: 1.8, cyl: 4, redline: 6800, rc: 10.3, etaPeak: 0.90, peakRpm: 4800, price: 0, kg: 0,
    desc: '20-ventilers 1,8-fyra i Passat B5 / Audi A4.' },
  vag_28_v6: { id: 'vag_28_v6', name: 'VW/Audi 2.8 V6 30V', Vd: 2.8, cyl: 6, redline: 6800, rc: 10.3, etaPeak: 0.91, peakRpm: 4800, price: 280, kg: 26,
    desc: '2,8-liters 30V V6 – körs både i framhjulsdriven Passat B5 (Vetari) och i 4WD→RWD-ombyggda Passat/A4 i Kardaani!' },
  volvo_b5252_140: { id: 'volvo_b5252_140', name: 'Volvo 2.4/2.5 10V 5-cyl (140 hk)', Vd: 2.4, cyl: 5, redline: 6200, rc: 10.0, etaPeak: 0.87, peakRpm: 4200, price: 0, kg: 0,
    desc: 'Femcylindrig 10-ventilare i Volvo 850/S70/V70 med brett bottenregister.' },
  volvo_b5254: { id: 'volvo_b5254', name: 'Volvo 2.5 20V 5-cyl (170 hk B5254S)', Vd: 2.5, cyl: 5, redline: 6700, rc: 10.3, etaPeak: 0.92, peakRpm: 4900, price: 210, kg: 8,
    desc: '20-ventilers femcylindrig sugmotor (170 hk original) från Volvo 850/S70/V70 – en favorit i Vetari!' },
  mondeo_20: { id: 'mondeo_20', name: 'Ford 2.0 16V Zetec / Duratec', Vd: 2.0, cyl: 4, redline: 6700, rc: 9.8, etaPeak: 0.88, peakRpm: 4500, price: 0, kg: -24,
    desc: 'Lättare 2,0-liters fyrcylindrig sugmotor i Mondeo.' },
  mondeo_25_v6: { id: 'mondeo_25_v6', name: 'Ford 2.5 V6 24V Duratec', Vd: 2.5, cyl: 6, redline: 6800, rc: 9.7, etaPeak: 0.89, peakRpm: 4600, price: 0, kg: 0,
    desc: '2,5-liters Duratec V6 med starkt mellanregister.' },
  mondeo_st220: { id: 'mondeo_st220', name: 'Ford Mondeo ST220 3.0 V6 24V', Vd: 3.0, cyl: 6, redline: 7000, rc: 10.0, etaPeak: 0.92, peakRpm: 5100, price: 340, kg: 10,
    desc: 'ST220:s 3,0-liters Duratec V6 – ett av de starkaste sugmotoralternativen i Vetari!' },
  rocam_13: { id: 'rocam_13', name: 'Ford 1.3 Rocam 8V (Duratec 8V)', Vd: 1.3, cyl: 4, valves: 8, hp: 70, redline: 6000, rc: 8.8, etaPeak: 0.84, peakRpm: 3800, price: 0, kg: 0,
    desc: 'Ka:ns 1 299 cm³ stötstångsfyra med 8 ventiler – 51 kW / 70 hk vid 5 500 rpm och seg i botten.' },

  // motorer till de nya bilarna (december 2026)
  nissan_a10: { id: 'nissan_a10', name: 'Nissan A10 1.0 OHV 8V', Vd: 0.99, cyl: 4, valves: 8, hp: 58, redline: 6200, rc: 9.0, etaPeak: 0.84, peakRpm: 3600, price: 0, kg: 0,
    desc: 'Datsun 100A:s 988 cm³ stötstångsfyra – ca 58 hk, lätt och enkel.' },
  nissan_a12: { id: 'nissan_a12', name: 'Nissan A12 1.2 OHV 8V', Vd: 1.17, cyl: 4, valves: 8, hp: 69, redline: 6400, rc: 9.0, etaPeak: 0.85, peakRpm: 3600, price: 140, kg: 4,
    desc: '1 171 cm³-versionen från Datsun 120A – ca 69 hk i samma lätta block.' },
  // rallylegendernas motorer
  rc_bmc_a1275: { id: 'rc_bmc_a1275', name: 'BMC A-serie 1275 S', Vd: 1.275, cyl: 4, valves: 8, hp: 95, redline: 7200, rc: 10.0, etaPeak: 0.86, peakRpm: 4500, price: 0, kg: 0,
    desc: 'Mini Cooper S:ns lilla 1 275 cm³ stötstångsfyra – rallytrimmad till 95 hk.' },
  rc_lancia_v4_16: { id: 'rc_lancia_v4_16', name: 'Lancia V4 1.6 HF', Vd: 1.584, cyl: 4, valves: 8, hp: 132, redline: 7500, rc: 10.5, etaPeak: 0.88, peakRpm: 5200, price: 0, kg: 0,
    desc: 'Fulvians smala V4 med 13 graders cylindervinkel – 1,6 liter och 132 hk i HF-utförande.' },
  rc_bmw_s14: { id: 'rc_bmw_s14', name: 'BMW S14 2.3 16V', Vd: 2.302, cyl: 4, valves: 16, hp: 235, redline: 7500, rc: 11.0, etaPeak: 0.92, peakRpm: 5600, price: 0, kg: 0,
    desc: 'M3:ans sextonventilare (S14B23), en kapad M1-sexa – varvglad och 235 hk i rallytrim.' },
  rc_fiat_abarth20: { id: 'rc_fiat_abarth20', name: 'Fiat-Abarth 2.0 16V', Vd: 1.995, cyl: 4, valves: 16, hp: 215, redline: 7800, rc: 10.5, etaPeak: 0.92, peakRpm: 5800, price: 0, kg: 0,
    desc: 'Abarths tvåliters sextonventilare med dubbla förgasare – 215 hk.' },
  rc_ford_bda20: { id: 'rc_ford_bda20', name: 'Ford Cosworth BDA 2.0 16V', Vd: 1.993, cyl: 4, valves: 16, hp: 245, redline: 8500, rc: 11.5, etaPeak: 0.93, peakRpm: 6300, price: 0, kg: 0,
    desc: 'Cosworths sextonventilare på Ford-block – skriker upp till 8 500 rpm, 245 hk.' },
  rc_porsche_30: { id: 'rc_porsche_30', name: 'Porsche 3.0 boxersexa', Vd: 2.994, cyl: 6, valves: 12, hp: 255, redline: 7200, rc: 10.3, etaPeak: 0.92, peakRpm: 5200, price: 0, kg: 0,
    desc: 'Luftkyld boxersexa bakom bakaxeln – 255 hk och ett ljud som inget annat.' },
  rc_renault_18: { id: 'rc_renault_18', name: 'Renault-Gordini 1.8', Vd: 1.796, cyl: 4, valves: 8, hp: 175, redline: 7200, rc: 10.5, etaPeak: 0.9, peakRpm: 5600, price: 0, kg: 0,
    desc: 'Gordini-trimmad Renault-fyra bak i bilen – 175 hk i en bil på 720 kg.' },
  rc_ferrari_dino: { id: 'rc_ferrari_dino', name: 'Ferrari Dino 2.4 V6', Vd: 2.418, cyl: 6, valves: 12, hp: 280, redline: 7800, rc: 10.5, etaPeak: 0.92, peakRpm: 6000, price: 0, kg: 0,
    desc: 'Ferraris V6 från Dino 246 mitt i bilen – 280 hk i grupp 4-trim.' },
  rc_renault_14t: { id: 'rc_renault_14t', name: 'Renault 1.4 Turbo (Maxi)', Vd: 1.397, cyl: 4, valves: 8, hp: 350, redline: 7000, rc: 7.0, etaPeak: 0.92, peakRpm: 5000, boost: 1.3, bs: 3200, bf: 4600, ic: 0.6, price: 0, kg: 0,
    desc: 'Liten turbofyra mitt i bilen – 350 hk ur 1,4 liter.' },
  rc_audi_21t: { id: 'rc_audi_21t', name: 'Audi 2.1 R5 20V Turbo', Vd: 2.11, cyl: 5, valves: 20, hp: 470, redline: 7800, rc: 7.5, etaPeak: 0.93, peakRpm: 5200, boost: 1.5, bs: 3000, bf: 4500, ic: 0.7, price: 0, kg: 0,
    desc: 'Femcylindrig turbo med det berömda ljudet – 470 hk i S1 E2.' },
  rc_lancia_s4: { id: 'rc_lancia_s4', name: 'Lancia 1.8 kompressor + turbo', Vd: 1.759, cyl: 4, valves: 16, hp: 480, redline: 8000, rc: 7.0, etaPeak: 0.93, peakRpm: 5500, boost: 1.6, bs: 1800, bf: 3800, ic: 0.7, price: 0, kg: 0,
    desc: 'Både kompressor och turbo: kompressorn drar från låga varv och turbon tar över uppe – 480 hk.' },
  rc_peugeot_xu8t: { id: 'rc_peugeot_xu8t', name: 'Peugeot 1.8 16V Turbo (XU8T)', Vd: 1.775, cyl: 4, valves: 16, hp: 450, redline: 8000, rc: 7.0, etaPeak: 0.93, peakRpm: 5400, boost: 1.5, bs: 3200, bf: 4700, ic: 0.7, price: 0, kg: 0,
    desc: 'Tvärställd turbofyra bakom förarna – 450 hk i Evo 2.' },
  rc_ford_bdt: { id: 'rc_ford_bdt', name: 'Ford Cosworth BDT 1.8 Turbo', Vd: 1.803, cyl: 4, valves: 16, hp: 420, redline: 8000, rc: 7.2, etaPeak: 0.93, peakRpm: 5400, boost: 1.4, bs: 3300, bf: 4800, ic: 0.7, price: 0, kg: 0,
    desc: 'Turboversionen av BDA-motorn – 420 hk.' },
  rc_lancia_20t: { id: 'rc_lancia_20t', name: 'Lancia 2.0 16V Turbo', Vd: 1.995, cyl: 4, valves: 16, hp: 295, redline: 7000, rc: 8.0, etaPeak: 0.92, peakRpm: 4500, boost: 1.0, bs: 2600, bf: 3800, ic: 0.7, price: 0, kg: 0,
    desc: 'Integrales tvåliters turbo – 295 hk i grupp A.' },
  rc_toyota_3sgte: { id: 'rc_toyota_3sgte', name: 'Toyota 3S-GTE 2.0 Turbo', Vd: 1.998, cyl: 4, valves: 16, hp: 295, redline: 7200, rc: 8.5, etaPeak: 0.92, peakRpm: 4600, boost: 1.0, bs: 2700, bf: 3900, ic: 0.7, price: 0, kg: 0,
    desc: 'Toyotas tåliga tvåliters turbo – 295 hk.' },
  rc_ford_yb: { id: 'rc_ford_yb', name: 'Ford Cosworth YB 2.0 Turbo', Vd: 1.993, cyl: 4, valves: 16, hp: 300, redline: 7000, rc: 8.0, etaPeak: 0.92, peakRpm: 4600, boost: 1.0, bs: 2700, bf: 3900, ic: 0.7, price: 0, kg: 0,
    desc: 'Sierra Cosworths berömda YB-turbo – 300 hk i rallytrim.' },
  rc_subaru_ej20: { id: 'rc_subaru_ej20', name: 'Subaru EJ20 2.0 boxerturbo', Vd: 1.994, cyl: 4, valves: 16, hp: 300, redline: 7500, rc: 8.0, etaPeak: 0.92, peakRpm: 4800, boost: 1.0, bs: 2800, bf: 4000, ic: 0.7, price: 0, kg: 0,
    desc: 'Subarus platta fyra med turbo och det typiska mullret – 300 hk.' },
  rc_mitsu_4g63: { id: 'rc_mitsu_4g63', name: 'Mitsubishi 4G63 2.0 Turbo', Vd: 1.997, cyl: 4, valves: 16, hp: 300, redline: 7500, rc: 8.5, etaPeak: 0.92, peakRpm: 4600, boost: 1.0, bs: 2700, bf: 3900, ic: 0.7, price: 0, kg: 0,
    desc: 'Mitsubishis klassiska 4G63-turbo – 300 hk, tål nästan vad som helst.' },
  rc_peugeot_xu9j4: { id: 'rc_peugeot_xu9j4', name: 'Peugeot 2.0 16V Turbo (WRC)', Vd: 1.997, cyl: 4, valves: 16, hp: 300, redline: 7500, rc: 8.5, etaPeak: 0.92, peakRpm: 4800, boost: 1.0, bs: 2800, bf: 4000, ic: 0.7, price: 0, kg: 0,
    desc: 'Tvåliters turbo med restriktor enligt WRC-reglerna – 300 hk.' },
  mazda_bp_dohc: { id: 'mazda_bp_dohc', name: 'Mazda BP 1.8 DOHC 16V', Vd: 1.84, cyl: 4, valves: 16, hp: 150, redline: 7000, rc: 10.0, etaPeak: 0.9, peakRpm: 5000, price: 0, kg: 0,
    desc: 'Mazdas 1 839 cm³ sextonventilare från 323 GT och MX-5 – varvvillig, här 150 hk i originalskick.' },
  mazda_fe_dohc: { id: 'mazda_fe_dohc', name: 'Mazda FE-DOHC 2.0 16V', Vd: 2.0, cyl: 4, valves: 16, hp: 150, redline: 7000, rc: 9.2, etaPeak: 0.9, peakRpm: 4800, price: 0, kg: 0,
    desc: '626 GD:s tvåliters FE-DOHC med sexton ventiler – 150 hk i originalskick, seg i botten och glad att varva.' },
  ford_cvh_16_efi: { id: 'ford_cvh_16_efi', name: 'Ford 1.6 CVH EFI 8V', Vd: 1.6, cyl: 4, valves: 8, hp: 110, redline: 6500, rc: 9.75, etaPeak: 0.86, peakRpm: 4000, price: 0, kg: 0,
    desc: 'XR2i:ns insprutade 1,6 CVH – 81 kW / 110 hk vid 6 000 rpm.' },
  ford_zetec_18_16v: { id: 'ford_zetec_18_16v', name: 'Ford 1.8 Zetec 16V', Vd: 1.8, cyl: 4, valves: 16, hp: 130, redline: 6800, rc: 10.0, etaPeak: 0.88, peakRpm: 4500, price: 220, kg: 6,
    desc: 'Fiesta RS1800:s och senare XR2i:s 1,8 Zetec 16V – 96 kW / 130 hk.' },
  opel_x14xe: { id: 'opel_x14xe', name: 'Opel 1.4 16V Ecotec (X14XE)', Vd: 1.39, cyl: 4, valves: 16, hp: 90, redline: 6500, rc: 10.5, etaPeak: 0.87, peakRpm: 4000, price: 0, kg: 0,
    desc: 'Corsans 1 389 cm³ 16-ventilare – 66 kW / 90 hk.' },
  opel_x16xe: { id: 'opel_x16xe', name: 'Opel 1.6 16V Ecotec (X16XE, GSi)', Vd: 1.6, cyl: 4, valves: 16, hp: 106, redline: 6600, rc: 10.5, etaPeak: 0.88, peakRpm: 4000, price: 160, kg: 3,
    desc: 'Corsa GSi:s 1 598 cm³ 16V – 78 kW / 106 hk.' },
  toyota_3zz: { id: 'toyota_3zz', name: 'Toyota 1.6 VVT-i (3ZZ-FE)', Vd: 1.6, cyl: 4, valves: 16, hp: 110, redline: 6400, rc: 10.5, etaPeak: 0.88, peakRpm: 4400, price: 0, kg: 0,
    desc: '1 598 cm³ med variabla insugskamtider – 81 kW / 110 hk, seg och pålitlig.' },
  ford_17_racing_puma: { id: 'ford_17_racing_puma', name: 'Ford 1.7 Zetec-SE VCT (Racing Puma)', Vd: 1.68, cyl: 4, valves: 16, hp: 155, redline: 7200, rc: 11.0, etaPeak: 0.92, peakRpm: 4500, price: 0, kg: 0,
    desc: 'Racing Pumans 1 679 cm³ Sigma-motor med skarpare kamaxlar och insug – 114 kW / 155 hk vid 7 000 rpm.' },
  ford_17_puma: { id: 'ford_17_puma', name: 'Ford 1.7 Zetec-SE VCT (Puma)', Vd: 1.68, cyl: 4, valves: 16, hp: 125, redline: 6800, rc: 11.0, etaPeak: 0.89, peakRpm: 4500, price: 0, kg: 0,
    desc: 'Vanliga Pumans 1,7 med variabel kamtid – 92 kW / 125 hk.' },
  psa_ew7j4: { id: 'psa_ew7j4', name: 'PSA 1.8 16V (EW7J4)', Vd: 1.75, cyl: 4, valves: 16, hp: 117, redline: 6300, rc: 10.4, etaPeak: 0.86, peakRpm: 4000, price: 0, kg: 0,
    desc: 'Picassons 1 749 cm³ 16-ventilare – 86 kW / 117 hk.' },
  psa_ew10j4: { id: 'psa_ew10j4', name: 'PSA 2.0 16V (EW10J4)', Vd: 2.0, cyl: 4, valves: 16, hp: 136, redline: 6500, rc: 10.8, etaPeak: 0.88, peakRpm: 4100, price: 200, kg: 6,
    desc: '1 997 cm³ från Xsara VTS och Peugeot 406 – 100 kW / 136 hk.' },
  vag_20_alt: { id: 'vag_20_alt', name: 'VW 2.0 8V (ALT)', Vd: 1.98, cyl: 4, valves: 8, hp: 115, redline: 6000, rc: 10.3, etaPeak: 0.86, peakRpm: 3200, price: 0, kg: 0,
    desc: 'Passat B5.5:ns 1 984 cm³ 8-ventilare – 85 kW / 115 hk och segt vridmoment långt ner.' },

  // Kardaani & Super-motorer / Motorbyten (Tekniikanvaihto)
  opel_cih_20: { id: 'opel_cih_20', name: 'Opel 2.0 CIH / OHC', Vd: 2.0, cyl: 4, redline: 6300, rc: 9.4, etaPeak: 0.86, peakRpm: 4000, price: 0, kg: 0,
    desc: 'Klassisk Opel 2,0-motor i Kadett C / Ascona B.' },
  sierra_pinto: { id: 'sierra_pinto', name: 'Ford 2.0 OHC Pinto', Vd: 2.0, cyl: 4, redline: 6400, rc: 9.4, etaPeak: 0.87, peakRpm: 4100, price: 0, kg: 0,
    desc: 'Klassisk enkelkam-Pinto (2,0 OHC) i Ford Sierra – lättmeckad och stryktålig.' },
  sierra_dohc: { id: 'sierra_dohc', name: 'Ford 2.0 DOHC 8V/16V', Vd: 2.0, cyl: 4, redline: 6700, rc: 9.8, etaPeak: 0.90, peakRpm: 4600, price: 170, kg: 2,
    desc: '2,0 DOHC-motor till Sierra med bättre andning på högre varv.' },
  volvo_b230: { id: 'volvo_b230', name: 'Volvo 2.3 Rödblock (B23 / B230)', Vd: 2.3, cyl: 4, redline: 6200, rc: 9.8, etaPeak: 0.89, peakRpm: 4100, price: 0, kg: 0,
    desc: '2,3-liters Volvo rödblock (B23/B230) – odödlig klassiker i 240/740/940.' },
  volvo_b230_folkrace: { id: 'volvo_b230_folkrace', name: 'Trimmat Volvo 2.3 B230 (531-topp & H-kam)', Vd: 2.3, cyl: 4, redline: 6900, rc: 10.5, etaPeak: 0.93, peakRpm: 5100, price: 260, kg: 0,
    desc: 'Portad 531-topp, vass kam och Weber/extraktor på 2,3-liters B230 rödblock.' },
  volvo_b230_bmwbox: { id: 'volvo_b230_bmwbox', name: 'Motorbyte: Volvo 2.3 B230 + BMW ZF/Getrag-låda', Vd: 2.3, cyl: 4, redline: 6900, rc: 10.2, etaPeak: 0.93, peakRpm: 5000, price: 320, kg: 8, shift: 0.16,
    desc: 'Dokumenterad kombination i bl.a. Ascona och Sierra: 2,3-liters Volvo rödblock ihopsatt med en tätstegad BMW-växellåda!' },
  bmw_m50b20: { id: 'bmw_m50b20', name: 'BMW 2.0 Rak Sexa (M50B20 / M52B20)', Vd: 2.0, cyl: 6, redline: 6900, rc: 10.5, etaPeak: 0.90, peakRpm: 5000, price: 0, kg: -8,
    desc: '2,0-liters 24V rak sexa i E36/E46 – varvvillig men mindre vrid än 2,5/2,8.' },
  bmw_m50b25: { id: 'bmw_m50b25', name: 'BMW 2.5 Rak Sexa (M50B25 / M52B25)', Vd: 2.5, cyl: 6, redline: 6900, rc: 10.0, etaPeak: 0.92, peakRpm: 4900, price: 220, kg: 0,
    desc: '2,5-liters 24V M50/M52 rak sexa – en av de populäraste motorerna i Kardaani och vid motorbyten.' },
  bmw_m52b28: { id: 'bmw_m52b28', name: 'BMW 2.8 Rak Sexa (M52B28)', Vd: 2.8, cyl: 6, redline: 6800, rc: 10.2, etaPeak: 0.92, peakRpm: 4800, price: 310, kg: 2,
    desc: '2,8-liters M52B28 med aluminiumblock – stort sugmoment ur varje kurva.' },
  // motorer till de nya Kardaani-bilarna (december 2026)
  vaz_2106: { id: 'vaz_2106', name: 'VAZ-2106 1.6 8V', Vd: 1.57, cyl: 4, valves: 8, hp: 75, redline: 5600, rc: 8.5, etaPeak: 0.84, peakRpm: 3400, price: 0, kg: 0,
    desc: '1 569 cm³ med kedjedriven överliggande kamaxel och tvåports förgasare – 55 kW / 75 hk.' },
  toyota_4k: { id: 'toyota_4k', name: 'Toyota 1.3 4K-U OHV 8V', Vd: 1.29, cyl: 4, valves: 8, hp: 65, redline: 6000, rc: 9.0, etaPeak: 0.84, peakRpm: 3800, price: 0, kg: 0,
    desc: 'KE70:ns 1 290 cm³ stötstångsfyra – ca 65 hk, klen men tålig.' },
  toyota_2t: { id: 'toyota_2t', name: 'Toyota 1.6 2T OHV 8V', Vd: 1.59, cyl: 4, valves: 8, hp: 75, redline: 6000, rc: 9.0, etaPeak: 0.85, peakRpm: 3800, price: 120, kg: 8,
    desc: '1 588 cm³ stötstångsfyra från TE-Corollorna – ca 75 hk.' },
  toyota_4age: { id: 'toyota_4age', name: 'Toyota 1.6 4A-GE 16V', Vd: 1.59, cyl: 4, valves: 16, hp: 115, redline: 7600, rc: 9.4, etaPeak: 0.90, peakRpm: 5800, price: 300, kg: 4,
    desc: 'AE86-motorn: 1 587 cm³, dubbla överliggande kamaxlar och 16 ventiler – ca 115 hk och varvvillig.' },
  bmw_n45b16: { id: 'bmw_n45b16', name: 'BMW 1.6 (N45B16)', Vd: 1.6, cyl: 4, valves: 16, hp: 115, redline: 6500, rc: 10.5, etaPeak: 0.86, peakRpm: 4300, price: 0, kg: 0,
    desc: '116i:ns 1 596 cm³ 16-ventilare – 85 kW / 115 hk.' },
  bmw_n46b20: { id: 'bmw_n46b20', name: 'BMW 2.0 Valvetronic (N46B20)', Vd: 1.99, cyl: 4, valves: 16, hp: 150, redline: 6500, rc: 10.5, etaPeak: 0.88, peakRpm: 3600, price: 220, kg: 4,
    desc: '120i:ns och 320i:ns 1 995 cm³ med variabel ventillyft – 110 kW / 150 hk.' },
  bmw_n52b25: { id: 'bmw_n52b25', name: 'BMW 2.5 rak sexa (N52B25)', Vd: 2.5, cyl: 6, valves: 24, hp: 218, redline: 7000, rc: 11.0, etaPeak: 0.92, peakRpm: 4250, price: 320, kg: 18,
    desc: '325i:ns magnesiumsexa – 160 kW / 218 hk.' },
  bmw_n52b30: { id: 'bmw_n52b30', name: 'BMW 3.0 rak sexa (N52B30)', Vd: 3.0, cyl: 6, valves: 24, hp: 258, redline: 7000, rc: 10.7, etaPeak: 0.93, peakRpm: 4000, price: 420, kg: 20,
    desc: '330i:ns 2 996 cm³ rak sexa – 190 kW / 258 hk.' },
  bmw_m20b25: { id: 'bmw_m20b25', name: 'BMW 2.5 rak sexa (M20B25, 325i)', Vd: 2.49, cyl: 6, valves: 12, hp: 170, redline: 6500, rc: 9.7, etaPeak: 0.90, peakRpm: 4300, price: 0, kg: 0,
    desc: 'E30 325i:s remdrivna sexa – 125 kW / 170 hk.' },
  bmw_m20b20: { id: 'bmw_m20b20', name: 'BMW 2.0 rak sexa (M20B20, 320i)', Vd: 1.99, cyl: 6, valves: 12, hp: 129, redline: 6500, rc: 9.8, etaPeak: 0.87, peakRpm: 4300, price: 0, kg: 0,
    desc: 'E30 320i:s mindre sexa – 95 kW / 129 hk.' },
  bmw_s14b23: { id: 'bmw_s14b23', name: 'BMW 2.3 16V (S14B23, M3)', Vd: 2.3, cyl: 4, valves: 16, hp: 195, redline: 7250, rc: 10.5, etaPeak: 0.93, peakRpm: 4750, price: 450, kg: -10,
    desc: 'E30 M3:ans racingfyra med enskilda trottlar – 143 kW / 195 hk och varvglad.' },
  bmw_m54b30: { id: 'bmw_m54b30', name: 'BMW 3.0 Rak Sexa (M54B30)', Vd: 3.0, cyl: 6, redline: 7000, rc: 10.2, etaPeak: 0.94, peakRpm: 5200, price: 420, kg: 4,
    desc: '3,0-liters M54B30 rak sexa från E46 330i – toppvalet bland raka BMW-sexor i Kardaani och Super!' },
  sierra_cosworth: { id: 'sierra_cosworth', name: 'Ford 2.0 16V YB Cosworth Turbo (Super)', Vd: 2.0, cyl: 4, redline: 7200, rc: 8.3, etaPeak: 0.92, peakRpm: 5000, price: 380, kg: 6, boost: 0.7,
    desc: 'Överladdad 2,0 16V YB-turbomotor för Super-luokka.' },
  volvo_v8_44: { id: 'volvo_v8_44', name: 'Motorbyte: 4.4 V8 Sugmotor (Super 2026)', Vd: 4.4, cyl: 8, redline: 6700, rc: 10.2, etaPeak: 0.92, peakRpm: 4600, price: 480, kg: 35,
    desc: 'Rapporterad i V8-Volvo i Super under 2026! 4,4-liters V8 med enormt vridmoment genom hela registret.' },
  nissan_sr20de: { id: 'nissan_sr20de', name: 'Nissan SR20DE 2.0 16V', Vd: 2.0, cyl: 4, valves: 16, hp: 140, redline: 7000, rc: 10.0, etaPeak: 0.88, peakRpm: 4800, price: 0, kg: 0,
    desc: 'Nissans tvåliters sextonventilare från Primera och Sunny GTI: 140 hk, varvvillig och tålig.' },
  paccar_mx11: { id: 'paccar_mx11', name: 'PACCAR MX-11 10,8 L R6 turbodiesel (buss)', Vd: 10.8, cyl: 6, redline: 2300, rc: 5.8, etaPeak: 0.90, peakRpm: 1150, hp: 449, boost: 2.0, bs: 850, bf: 1200, ic: 0.85, price: 0, kg: 0,
    desc: 'Bussmotorn: sexcylindrig turbodiesel på 10,8 liter med 449 hk och drygt 2 100 Nm redan vid 1 250 varv. Varvar bara till 2 300.' },
};// Drivlineregistret (Excel): 39 motorer och 11 växellådor – se js/drivlina.js
Object.assign(ENGINES, REG_ENGINES);
export { GEARBOXES, COMBOS, BUILDS };


// Bygget: exakt vad som krävs enligt Sääntökirja 2026 & Kaaret-ritningarna för att gå igenom alkukatsastus.
export const BUILD = [
  { id: 'strip', name: '1. Rensa, täta & dörrplåt', price: 40, kg: -65,
    desc: 'Alla lampor, grill och sköra plastdelar bort (plaststötfångare får sitta kvar). Inredning ut, ev. taklucka täcks med plåt, inget uretan, motorhuv fästs med sprintar (sokat). Förardörren får EJ lättas och dörrsidan ersätts med ≥0,5 mm metallplåt (≥20 popnit/borrskruv). Polykarbonat/folierad sidoruta, hel vindruta, bogseröglor, 1,5 l oljeuppsamlingskärl, täta brandväggar (tulipellit), inkapslad tank/batteri, stänkskydd och 21W broms-/bakljus.' },
  { id: 'cage', name: '2. Turvakaaret (42/48×2,5 mm)', price: 450, kg: 44, req: 'strip',
    desc: 'Bockade rör min 42×2,5 mm eller svetsade böjar min 48×2,5 mm, 100 % svetsfog. Huvudbåge med tvärrör nere (1) och bakåtsträvor (2), frambågar längs A-stolpar (3) med tvärrör vid vindrutan (4), takrör (5, 7), diagonalstag (8), 4 karossfästen ≥50 mm (9), max 70 mm till kaross vid förarstolpe (10), två dörrsträvor i förardörren (6) + en i passagerardörren, samt 200×200×3 mm golvplattor med ≥50 % svets (11).' },
  { id: 'seat', name: '3. Kuppipenkki, bälten & nackskydd', price: 280, kg: -6, req: 'strip',
    desc: 'Hel skålad stol (kuppipenkki), hela minst 4-punktsbälten (axelbälten 0–45° nedåt), CE-märkt hjälm, obligatoriskt nackskydd (niskatuki i alla klasser) samt heltäckande klädsel och handskar (nylonoverall förbjuden).' },
  { id: 'net', name: '4. Nascar-verkko i förardörren', price: 45, kg: 1, req: 'cage',
    desc: 'Obligatoriskt i alla klasser sedan 2024! Fästs i burrören (ej i dörren!) på minst 4 punkter bakom rattlinjen så att förarens hand inte kan komma ut ur bilen.' },
  { id: 'switch', name: '5. Alkukatsastus, kortti & nummer', price: 50, kg: 0, req: 'net',
    desc: 'Alkukatsastuslomake ifylld, besiktningsnummer instansat/svetsat på höger dörrsträva eller bursko, matta/presenning under bilen + 6 kg pulversläckare i depån. Tävlingsnummer (svart på vitt eller vitt på svart) i bakre sidorutorna (min 20 cm – ej på dörren!), framrutan på passagerarsidan och bakrutan (min 10 cm).' },
];

export const UPG = [
  { id: 'chip', name: 'Chiptrimning', komp: 'fyllnadsgrad', levels: [
    { name: 'Chiptrim (motorstyrning)', price: 329, fx: { tq: 0.12 }, desc: 'Omprogrammerad motorstyrning: ca +12 % vridmoment och effekt i hela registret.' } ] },
  { id: 'superkit', name: 'Super-luokan utrustning (krävs för Super)', komp: 'kaaret', levels: [
    { name: 'Super-kaaret, 6-punktsbälte & sidospeglar', price: 1100, fx: { superReady: 1, kg: 8, dmg: 0.92 },
      desc: 'Uppgraderar buren till Super-luokan kaaret: stolpar fästa på 8 ställen à ≥50 mm (9), takkryss (kattoristikko, 7) och hörntrianglar (11). 6-punktsbälte med grenbälteshål i stolen, sidospeglar på båda sidor, representativ kaross (siisti) och S framför numret.' } ] },
  { id: 'insug', name: 'Insug', komp: 'fyllnadsgrad', levels: [
    { name: 'Öppet sportfilter', price: 60, fx: { eta: 0.025 }, desc: 'Mindre strypning före spjället. Fyllnadsgraden ηV stiger ett par procent i hela registret. Tillåtet i alla klasser.' },
    { name: 'Portat insug & större spjällhus', price: 350, fx: { eta: 0.055, peak: 250 }, desc: 'Slipade kanaler och större spjällhus. ηV +5,5 % och toppen flyttas 250 rpm uppåt. Tillåtet i alla klasser (viritysaste vapaa).' } ] },
  { id: 'kam', name: 'Kamaxel', komp: 'fyllnadsgrad', levels: [
    { name: 'Sportkam', price: 300, fx: { eta: 0.02, peak: 600, red: 400 }, desc: 'Längre öppettider flyttar ηV-toppen +600 rpm och höjer varvgränsen 400 rpm. P = T·ω ökar på höga varv.' },
    { name: 'Racekam & hårdare ventilfjädrar', price: 650, fx: { eta: 0.04, peak: 1100, red: 800, low: 0.05 }, desc: 'ηV-toppen +1 100 rpm och varvgränsen +800 rpm. Viktigaste effektvägen i Vetari och Kardaani där turbo är förbjudet!' } ] },
  { id: 'avgas', name: 'Avgassystem (max 110 dB @ 4 500 rpm)', komp: 'pumpforlust', levels: [
    { name: '2,5" rör bakom B-stolpen & fullflödesdämpare', price: 180, fx: { pmep: 0.6, eta: 0.015 },
      desc: 'Enligt reglerna måste avgasröret gå förbi B-stolpen och klara max 110 dB vid 4 500 rpm (mätt 50 cm höjd, 45° vinkel, 50 cm avstånd). Sänker mottrycket pe och PMEP.' },
    { name: 'Extraktorgrenrör 4-2-1 & dämpare (≤110 dB)', price: 450, fx: { pmep: 0.4, eta: 0.035 },
      desc: 'Avstämda rörlängder hjälper till att tömma cylindern samtidigt som ljudgränsen 110 dB hålls under hela tävlingsdagen.' } ] },
  { id: 'turbo', name: 'Turbo (endast tillåtet i Super Rock!)', komp: 'turbo', onlySuper: true, levels: [
    { name: 'Skrotturbo 0,4 bar', price: 400, fx: { boost: 0.4, bs: 2800, bf: 4000 }, desc: 'ENDASТ SUPER-LUOKKA (i myyntiluokat är turbo och lustgas förbjudna!). Högre insugstryck pi ger tätare luft och större FUELMEP.' },
    { name: 'Större turbo 0,8 bar', price: 900, fx: { boost: 0.8, bs: 3200, bf: 4400 }, desc: 'ENDAST SUPER-LUOKKA. Dubbla laddtrycket. Laddluften blir het (T2) – intercooler och fetare blandning behövs för knackmarginalen.' },
    { name: 'Hybridturbo 1,2 bar', price: 1800, fx: { boost: 1.2, bs: 3600, bf: 5000 }, desc: 'ENDAST SUPER-LUOKKA. Mest effekt, mest värme, mest knackrisk. Lustgas (ilokaasu) är förbjudet även i Super!' } ] },
  { id: 'ic', name: 'Intercooler (Super Rock)', komp: 'turbo', needsTurbo: true, onlySuper: true, levels: [
    { name: 'Luft-luftkylare', price: 250, fx: { ic: 0.6 }, desc: 'Verkningsgrad ε = 0,6. Kallare laddluft Ti ger högre densitet ρi och bättre knackmarginal.' },
    { name: 'Stor frontmonterad', price: 450, fx: { ic: 0.82 }, desc: 'ε = 0,82: laddluften kommer nära utetemperatur. Sitter utsatt – skydda fronten.' } ] },
  { id: 'styr', name: 'Motorstyrning', komp: 'tandning', levels: [
    { name: 'Justerbar tändning', price: 80, fx: { ignMax: 10 }, desc: 'Tändläget kan ställas upp till +10° i Trimning (annars +5°).' },
    { name: 'Programmerbart sprut & knackreglering', price: 1200, fx: { ignMax: 10, knockCtl: 1 }, desc: 'Knackgivaren backar tändningen automatiskt så att marginalen hålls ≥ 0. Kostar lite verkningsgrad, sparar kolvar.' } ] },
  { id: 'kyl', name: 'Kylning', komp: 'kylning', levels: [
    { name: 'Större kylare & tvärgående fäströr (20×50×2 mm)', price: 120, fx: { cool: 16 },
      desc: 'Mellan framskärmarnas överkant får man sätta 1 st max 20×50×2 mm rör för kylare och huvlås (får ej stagas bakåt). +16 kW kylkapacitet.' },
    { name: 'Kylaren flyttad bak + extra fläkt', price: 250, fx: { cool: 24, radSafe: 1 },
      desc: 'Kylaren sitter skyddad bakom kupén. Extra fläkt märks i katsastuskortti (och får då plockas ur vid myyntitilaisuus!). +24 kW och skyddad vid frontsmällar.' },
    { name: 'Racingkylare i aluminium (dubbelrad) + 2 elfläktar', price: 650, fx: { cool: 42, radSafe: 1 },
      desc: 'Tjock dubbelradig aluminiumkylare bakom kupén med två termostatstyrda elfläktar och oljekylare. +42 kW kylkapacitet – motorn håller temperaturen även i långa heat med full gas, och kylaren är skyddad vid frontsmällar.' },
    { name: 'Komplett racingkylsystem: trippelradig kylare, oljekylare & elvattenpump', price: 1500, fx: { cool: 80, radSafe: 1 },
      desc: 'Det bästa som finns: tjock trippelradig aluminiumkylare bakom kupén i egen luftkanal, separat oljekylare, elektrisk vattenpump som går även på tomgång och två kraftiga fläktar med kåpa. +80 kW kylkapacitet – räcker även för de starkaste Super-motorerna i långa heat, och kylaren är skyddad vid frontsmällar.' } ] },
  { id: 'rokkivaxel', name: '2½-växel på femmans plats', komp: 'utvaxling', levels: [
    { name: '2½-växel på femmans plats', price: 300, fx: { halfGear: 1 },
      desc: 'Vanligt i myyntiluokat: i hög fart varvar tvåan för högt och trean är nästan för lång för en klen motor. Femmans drev byts mot ett drev mellan tvåan och trean, så man växlar 2 → 5 (2½) och håller motorn vid maxeffekten på rakorna. Super-bilar med mycket effekt kör i stället trean som effektiv växel.' } ] },
  { id: 'vaxel', name: 'Växellåda', komp: 'utvaxling', levels: [
    { name: 'Kort slutväxel', price: 200, fx: { final: 1.12 }, desc: 'Slutväxeln 12 % kortare. Mer drivkraft i varje växel (F = T·i/r), lägre toppfart – rätt val på rokkibanor.' },
    { name: 'Kort slutväxel & tätstegad låda', price: 700, fx: { final: 1.12, shift: 0.14, eff: 0.02 }, desc: 'Kortare växelväg halverar växlingstiden och drivlinan förlorar mindre.' } ] },
  { id: 'awd', name: 'Fyrhjulsdrift (endast Super)', komp: 'drivning', onlySuper: true, levels: [
    { name: 'Fyrhjulsdrift med mittdiff (40/60)', price: 4500, fx: { awd: 1, kg: 75 },
      desc: 'Kraften går till alla fyra hjulen: snabbare än framhjulsdrift på raka och snabbare än bakhjulsdrift i kurvorna. Mitt emellan på båda – sammanlagt lika snabb som fram- och bakhjulsdrift, men jämnare och lättare att köra med mycket effekt. +75 kg. Bara i Super.' } ] },
  { id: 'fourlink', name: '4-link bakaxel', komp: 'drivning', needsDriven: 'rear', levels: [
    { name: '4-link bakaxelupphängning', price: 650, fx: { fourlink: 1, kg: 6 },
      desc: 'Fyra länkarmar (två nedre, två övre) med panhardstag håller den stela bakaxeln exakt på plats i stället för bladfjädrar/originalstag. Axeln vrider sig inte vid gaspådrag (ingen "axle hop"), anti-squat trycker ner bakhjulen och bakaxeln styr inte själv i gupp: bättre dragkraft ut ur kurvorna, stabilare bakvagn och mer grepp mot marken. Bara för bakhjuls- och fyrhjulsdrivna bilar.' } ] },
  { id: 'diff', name: 'Differential (Lukkoperä)', komp: 'drivning', rwdOrSuper: true, levels: [
    { name: 'Svetsad diff / Lukkoperä', price: 50, fx: { trac: 1 },
      desc: 'REGEL: Lukkoperä är ENDAST tillåten i bakhjulsdrivna bilar (Kardaani) samt i Super-luokka (där den även är tillåten på framhjulsdrivna bilar). Förbjuden på framhjulsdrivna Vetari-bilar!' } ] },
  { id: 'vikt', name: 'Lättning & Kaross (förardörren får EJ lättas!)', komp: 'kghk', levels: [
    { name: 'Polykarbonat-/akrylrutor runt om (ej vindruta)', price: 220, fx: { kg: -22 },
      desc: '−22 kg. Förardörrens sidoruta i polykarbonat eller nät + akryl. Vindrutan måste vara kvar och framsidorutor får ej mörktonas!' },
    { name: 'Lättad passagerardörr, huv & baklucka', price: 120, fx: { kg: -45 },
      desc: '−45 kg totalt. OBS: Förardörrens bärande struktur får ENLIGT REGEL INTE lättas (har den lättats måste minst 1 mm plåt svetsas dit)!' },
    { name: 'Farmariauton typistys / lättad bakände', price: 80, fx: { kg: -80, chop: 1 },
      desc: '−80 kg totalt. På kombibil får D-stolpen tas bort och bakänden kapas bakom hjulhusen längs sidolinjen om C-stolpen förstärks med hjälpbåge av burrörsmaterial (50 % svetsfog)!' } ] },
  { id: 'dack', name: 'Däck (Renkaat)', komp: 'grepp', levels: [
    { name: 'Nya gatgodkända däck / Rallydubbdäck (vinter)', price: 320, fx: { mu: 0.06 },
      desc: 'Tillåtna i alla klasser. I myyntiluokat är däckskärning förbjuden på sommaren och på vintern krävs rallydubbdäck (ruusu- och sorvinastat förbjudna!).' },
    { name: 'Grovmönstrade E-märkta gatdäck', price: 400, fx: { mu: 0.12 },
      desc: 'Bästa tillåtna däcken i Vetari, Kardaani, Junior, Lady och Senior (katuliikenteeseen hyväksytyt renkaat). Grepp +12 %. Får tas bort vid försäljning om hela reservhjul sätts dit!' },
    { name: 'Rallirenkaat & sliksit (endast Super Rock!)', price: 900, fx: { mu: 0.21, rallyTire: 1 }, onlySuper: true,
      desc: 'ENDAST SUPER-LUOKKA: Riktiga rallydäck och slicks är tillåtna i Super Rock och Super Senior (däckvärmare förbjudna). Grepp +21 %!' } ] },
  { id: 'fjad', name: 'Chassi & Fjädring (Auton alustaa saa muuttaa)', komp: 'grepp', levels: [
    { name: 'Höjd & styvare fjädring', price: 250, fx: { susp: 0.5 }, desc: 'Chassit får ändras fritt i alla klasser. Bilen studsar mindre och tappar inte lika mycket grepp.' },
    { name: 'Rallydämpare & spacere', price: 900, fx: { susp: 1, mu: 0.04 }, desc: 'Däcken hålls i marken över gupp (+4 % grepp). Spacere får plockas bort vid myyntitilaisuus!' } ] },
  { id: 'broms', name: 'Bromsar', komp: 'grepp', levels: [
    { name: 'Hårdare belägg & justerbar bromsbalans', price: 180, fx: { brake: 0.12 }, desc: 'Bromskraften +12 % och bromsbalansen kan ställas i Trimning. Fungerande 21W bromsljus bak krävs.' } ] },
  { id: 'skydd', name: 'Pohjapanssari & Keulan vahvistus', komp: 'regler', levels: [
    { name: 'Pohjapanssari (fäst med ≥2 st M10-bultar)', price: 150, fx: { dmg: 0.72, kg: 10 },
      desc: 'Hasplåt fäst med minst 2 st M10-bultar i fästbalk direkt framför kylaren/motorn. Får ej gå förbi röret mellan rambenen eller bilda stötfångare. Skador −28 %.' },
    { name: 'Keulan vahvistus innanför rambenen', price: 90, fx: { dmg: 0.45, kg: 24 },
      desc: 'Endast innanför rambenens yttermått: 1 st max 60×60×3 mm (eller Ø60 mm) rör + 2 vertikala möbelrör (max 2 mm gods) vid rambenen, klätt med max 1,5 mm plåt/stålnät. Inga balkar utanför rambenen! Skador −55 %.' } ] },
];

export const FUELS = [
  { id: 'b95', name: 'Bensin 95', short: '95', price: 0, knock: 11.5, lhv: 43.0, afs: 14.5, cool: 4,
    desc: 'Standardbränsle. Räcker gott till en sugmotor med originalkompression.' },
  { id: 'b98', name: 'Bensin 98', short: '98', price: 120, knock: 12.4, lhv: 43.0, afs: 14.5, cool: 4,
    desc: 'Högre oktantal tål mer laddtryck och tidigare tändning. Samma värmevärde som 95.' },
  { id: 'e85', name: 'E85', short: 'E85', price: 350, knock: 14.2, lhv: 29.0, afs: 9.8, cool: 14,
    desc: 'Etanolen kyler laddningen kraftigt när den förångas. Perfekt både för högkompade sugmotorer och Super-turbobilar.' },
];

export const PAINTS = [
  { id: 'gul', name: 'Varselgul', rgb: [1.0, 0.82, 0.05] },
  { id: 'rod', name: 'Lackröd', rgb: [0.85, 0.12, 0.10] },
  { id: 'bla', name: 'Finlandsblå', rgb: [0.10, 0.32, 0.78] },
  { id: 'gron', name: 'Traktorgrön', rgb: [0.12, 0.55, 0.22] },
  { id: 'vit', name: 'Rollervit', rgb: [0.92, 0.92, 0.90] },
  { id: 'orange', name: 'Grävmaskinsorange', rgb: [0.98, 0.45, 0.05] },
  { id: 'rosa', name: 'Tuggummirosa', rgb: [0.95, 0.35, 0.62] },
  { id: 'svart', name: 'Mattsvart', rgb: [0.13, 0.13, 0.15] },
  // upplåses med erfarenhetsnivå (lvl)
  { id: 'guld', name: 'Guldmetallic', rgb: [0.83, 0.66, 0.22], lvl: 2 },
  { id: 'neon', name: 'Neongrön', rgb: [0.45, 1.0, 0.12], lvl: 4 },
  { id: 'lila', name: 'Kungslila', rgb: [0.42, 0.16, 0.68], lvl: 4 },
  { id: 'rost', name: 'Rostpatina', rgb: [0.52, 0.27, 0.12], lvl: 6 },
  { id: 'krom', name: 'Kromsilver', rgb: [0.78, 0.80, 0.84], lvl: 8 },
  { id: 'natt', name: 'Midnattsblå', rgb: [0.05, 0.08, 0.26], lvl: 10 },
];

// Erfarenhet (XP): nivågränser och vad varje nivå låser upp. bonus = extra prispengar i procent.
export const XP_LEVELS = [0, 150, 400, 800, 1400, 2200, 3300, 4700, 6500, 9000, 12500];
export const XP_UNLOCKS = {
  2: { text: 'Lack: Guldmetallic' }, 3: { text: '+3 % prispengar', bonus: 3 }, 4: { text: 'Lack: Neongrön och Kungslila' }, 5: { text: '+6 % prispengar', bonus: 6 },
  6: { text: 'Lack: Rostpatina' }, 7: { text: '+10 % prispengar', bonus: 10 }, 8: { text: 'Lack: Kromsilver' }, 9: { text: '+12 % prispengar', bonus: 12 },
  10: { text: 'Lack: Midnattsblå' }, 11: { text: '+15 % prispengar och titeln Veteraani', bonus: 15 },
};

// Banor. Tammisaari (Grabbskogin Rata) och Rantasalmi (RUA) är exakt modellerade efter de officiella banprofilerna!
export const TRACKS = [
  {
    id: 'tammisaari',
    name: 'Tammisaari – Grabbskogin Rata',
    addr: 'Tenholantie 416, 10620 Tammisaari (E-TMK/UA)',
    surface: 'grus',
    width: 12,
    info: [
      'Grabbskogin Rata (E-TMK/UA), Tenholantie 416, 10620 Tammisaari',
      'Banlängd ca 800 m (moturs)',
      'Asfalt (ca 20 %): kring start och mål, nedre vänstra kurvan och södra hårnålen – resten grus',
      'Lisälenkki: den inre hårnålen i spiralen, ansluter igen i S-kurvan före målet',
    ],
    // Kontrollpunkter [x, z, bredd(m), underlag('grus'|'asfalt')] i moturs varvriktning med start vid post 7 / L-sammanfogningen
    waypoints: [
      [-36,  97, 13.0, 'asfalt'], // 0: Startrakan vid post 7 (LH) och L (Lähtö)
      [  0,  97, 12.5, 'asfalt'], // 1: Asfalt övergår i grus
      [ 38,  94, 12.0, 'grus'],   // 2: Södra rakan mot post 1
      [ 74,  80, 12.5, 'grus'],   // 3: Post 1 (EP / Kioski)
      [108,  42, 12.5, 'grus'],   // 4: Östra bågen uppåt
      [118, -10, 12.0, 'grus'],   // 5: Post 2 (EP)
      [ 90, -66, 12.0, 'grus'],   // 6: Infart mot norra spetsen
      [ 48,-102, 12.5, 'asfalt'], // 7: Post 3 (EP) – asfalterad nordkurva
      [  8, -90, 12.0, 'asfalt'], // 8: Utgång ur kurva 3
      [-38, -74, 11.5, 'grus'],   // 9: Post 4 – övre rakan
      [-95, -60, 11.5, 'grus'],   // 10: Mot västra hårnålen (EP)
      [-136,-33, 12.5, 'asfalt'], // 11: Ingång västra hårnålen (asfalt)
      [-138,  8, 12.5, 'asfalt'], // 12: Utgång västra hårnålen (Hinaus-väg)
      [-98,  18, 12.0, 'grus'],   // 13: Post 5 – här delar sig banan (normalrutt = den yttre slingan, lisälenkki = den raka innerrutten)
      [-82,  13, 12.0, 'grus'],   // 14: Normalrutten svänger ut mot norr
      [-67,   4, 12.0, 'grus'],   // 15
      [-50,   0, 12.0, 'grus'],   // 16: Slingans yttersta punkt (förbi PL)
      [-33,   4, 12.0, 'grus'],   // 17
      [-22,  11, 12.0, 'grus'],   // 18: Post 6
      [-15,  21, 11.5, 'grus'],   // 19
      [-12,  31, 11.5, 'grus'],   // 20
      [-14,  42, 11.5, 'grus'],   // 21: Lisälenkki ansluter igen
      [-36,  64, 12.0, 'grus'],   // 22: M = Maali (mellan Toimisto och Johto) – mållinjen
      [-50,  84, 12.5, 'asfalt'], // 23: Kurva in mot post 7 / startrakan
    ],
    // Lisälenkki: den raka innerrutten mellan post 5 och anslutningen före M (normalrutten är den yttre slingan förbi PL och post 6)
    customJoker: { startFrac: 0.7623, endFrac: 0.9069, side: 1, D: 18.5, w: 8.5, uShape: true, skew: -0.15 },
    // Depån (satellitbilden): bilarna svänger av direkt efter mål och kör tillbaka längs startrakans utsida till grusplanen i sydost
    paddock: { exitM: 25, D: 33, back: 108, lat: 52, L: 75, W: 45, via: [[48, 37]] },
    startChute: { x0: -108, z0: 95, x1: -38, z1: 95, w: 13.5, surface: 'asfalt', label: 'L (KERÄILY)' },
    posts: [
      { n: '1', x: 74, z: 90 }, { n: '2', x: 96, z: -10 }, { n: '3', x: 42, z: -82 },
      { n: '4', x: -42, z: -58 }, { n: '5', x: -102, z: 6 }, { n: 'PL', x: -60, z: 6 },
      { n: '6', x: -22, z: 8 }, { n: '7', x: -38, z: 108 },
    ],
    buildings: [
      { name: 'TUOMARISTO / TORNISSA', x: -72, z: 112, sx: 22, sz: 8, sy: 5.2, col: [0.75, 0.20, 0.15, 1] },
      { name: 'TOIMISTO & OSTOTARJ.', x: -68, z: 60, sx: 12, sz: 18, sy: 3.2, col: [0.85, 0.82, 0.72, 1] },
      { name: 'JOHTO.', x: -8, z: 66, sx: 11, sz: 9, sy: 3.0, col: [0.80, 0.78, 0.70, 1] },
      { name: 'KIOSKI', x: 98, z: 88, sx: 8, sz: 6, sy: 2.8, col: [0.22, 0.38, 0.58, 1] },
    ],
  },
  {
    id: 'rantasalmi',
    name: 'Rantasalmi (RUA)',
    addr: 'Joroistentie 314, 58900 Rantasalmi',
    surface: 'grus',
    width: 15,
    info: [
      'Lähtöalue on päällystettyä asfalttia, josta siirrytään soralle ennen tuomaritornia',
      'Radan pituus vajaa kilometri (~950 m)',
      'Kapein kohta 12 m, levein kohta 22 m',
      'Kahden kierroksen erään sisältyy kestopäällystettä 235 metriä',
    ],
    // Kontrollpunkter [x, z, bredd(m), underlag('grus'|'asfalt')] i moturs varvriktning
    // Bredd varierar exakt mellan 12 m (kapein kohta vid S-kurvan 5–6) och 22 m (levein kohta i östra kurvan vid post 2)!
    waypoints: [
      [-42,  79, 16.0, 'grus'],   // 0: M (Maali) & tuomaritorni (precis efter asfaltens slut)
      [ 28,  96, 15.0, 'grus'],   // 1: Södra rakan före post 1.
      [101, 101, 16.5, 'grus'],   // 2: Post 1.
      [166,  85, 19.5, 'grus'],   // 3: Ingång östra kurvan
      [199,  39, 22.0, 'grus'],   // 4: Post 2. – LEVEIN KOHTA 22 m!
      [173, -11, 18.5, 'grus'],   // 5: Utgång ur kurva 2.
      [124, -10, 15.0, 'grus'],   // 6: Början på Sakkolenkki-rakan
      [ 72, -12, 14.5, 'grus'],   // 7: Förbi post 3. (Sakkolenkki viker av söderut runt 3.!)
      [ 20, -15, 14.0, 'grus'],   // 8: Post 4. (Sakkolenkki ansluter)
      [-20, -31, 12.2, 'asfalt'], // 9: Post 5. – KESTOPÄÄLLYSTE (asfalt) börjar, KAPEIN KOHTA 12 m!
      [-37, -61, 12.0, 'asfalt'], // 10: S-kurvan i asfalt (12 m bred)
      [-26, -96, 12.0, 'asfalt'], // 11: Post 6. – S-kurvans övre del i asfalt (12 m bred)
      [-60,-123, 15.5, 'grus'],   // 12: Övergång till grus efter post 6.
      [-114,-127,17.5, 'grus'],   // 13: Norra bågen runt post 7.
      [-145, -96,17.0, 'grus'],   // 14: Post 7. vändning
      [-112, -52,14.5, 'grus'],   // 15: Mellanrakan ner mot post 8.
      [-81,   9, 14.5, 'grus'],   // 16: Före post 8.
      [-64,  53, 16.5, 'asfalt'], // 17: Post 8. – Lähtöalueen asfaltti (fram till före tuomaritorni)
    ],
    // Sakkolenkki: Röd U-formad slinga som viker av inåt/söderut runt post 3. (mellan punkt 6 och 8)
    customJoker: { startFrac: 0.381, endFrac: 0.475, side: -1, D: 64.0, w: 11.0, uShape: true }, // enligt satellitbilden: djup U runt gräsön söder om mellanpartiet
    // Depån (satellitbilden): avfart i slutet av södra rakan, vägen tillbaka söder om rakan förbi tornet och runt till grusplanen i nordväst
    paddock: { exitM: 150, back: 146, lat: 6, ang: 0.88, L: 80, W: 56, via: [[48, 38], [80, 42]] },
    startChute: { x0: -138, z0: 33, x1: -50, z1: 72, w: 18.0, surface: 'asfalt', label: 'L (ASFALTTI)' },
    posts: [
      { n: '1.', x: 90, z: 79 }, { n: '2.', x: 166, z: 39 }, { n: '3.', x: 72, z: 6 },
      { n: '4.', x: 20, z: -4 }, { n: '5.', x: -9, z: -55 }, { n: '6.', x: -53, z: -83 },
      { n: '7.', x: -112, z: -98 }, { n: '8.', x: -53, z: 26 },
    ],
    buildings: [
      { name: 'TUOMARITORNI', x: -50, z: 94, sx: 6, sz: 6, sy: 6.0, col: [0.75, 0.20, 0.15, 1] },
      { name: 'KATSASTUS / VARIKKO', x: -115, z: 72, sx: 14, sz: 8, sy: 3.4, col: [0.82, 0.80, 0.72, 1] },
      { name: 'YLEISÖ / AUTOKATSOMO', x: -90, z: -148, sx: 24, sz: 6, sy: 2.5, col: [0.25, 0.38, 0.55, 1] },
    ],
  },
  {
    id: 'pihtipudas',
    name: 'Pihtipudas',
    addr: 'Haapavuorentie 145, 44800 Pihtipudas',
    surface: 'grus',
    width: 13.5,
    info: [
      '1994 ajettu JM Naisten SM ja 2002 JM SM Liigafinaali',
      'Rata on 920 m pitkä',
      'n. 20 % pinnoitettu (~184 m), lähtölaatta ja pari mutkaa asfalttia',
      'Korkeuseroja on vähän · Lähtölaatalle mahtuu 7 autoa rinnakkain · Varikko nurmipintainen',
    ],
    // Exakt hästsko-/M-profil enligt flygfotot från Haapavuorentie 145 (920 m totalt, ~20 % belagd i kurvorna + lähtölaatta)
    waypoints: [
      [-37, -55, 15.0, 'asfalt'], // 0: Sammanfogning från den breda asfalterade lähtölaattan (7 bilar i bredd)
      [-88, -14, 13.5, 'grus'],   // 1: Västra ytterkurvan söderut
      [-99,  60, 13.0, 'grus'],   // 2: Västra rakan söderut
      [-88, 132, 13.0, 'grus'],   // 3: Ingång sydvästra vändningen
      [-48, 155, 13.5, 'asfalt'], // 4: Sydvästra hårnålen (belagd kurva 1)
      [ -9, 120, 12.5, 'grus'],   // 5: Utgång sydvästra hårnålen
      [-25,  51, 12.0, 'grus'],   // 6: Inre rakan norrut mot mittkurvan
      [-16,  -7, 12.5, 'asfalt'], // 7: Inre högerhårnålen i mitten (belagd kurva 2)
      [ 30,  -2, 12.5, 'grus'],   // 8: Utgång mittkurvan mot sydost
      [ 76,  48, 12.5, 'grus'],   // 9: Inre rakan mot sydöstra slingan
      [125,  83, 13.0, 'grus'],   // 10: Ingång sydöstra hårnålen
      [157,  60, 13.5, 'grus'],   // 11: Sydöstra vändningen
      [132,   9, 13.0, 'grus'],   // 12: Östra ytterbågen norrut
      [ 74, -39, 13.5, 'grus'],   // 13: Nordöstra rakan förbi varikko
      [ 14, -60, 14.0, 'grus'],   // 14: Mållinje M före lähtölaattan
    ],
    customJoker: { startFrac: 0.78, endFrac: 0.92, side: 1, D: 18.0, w: 8.5, skew: 0 },
    startChute: { x0: 62, z0: -99, x1: -37, z1: -55, w: 16.0, surface: 'asfalt', label: 'LÄHTÖLAATTA (7 AUTOA)' },
    posts: [
      { n: '1', x: -74, z: -2 }, { n: '2', x: -78, z: 99 }, { n: '3', x: -44, z: 136 },
      { n: '4', x: -2, z: 14 }, { n: '5', x: 136, z: 55 }, { n: '6', x: 88, z: -23 },
    ],
    buildings: [
      { name: 'TUOMARITORNI', x: 32, z: -78, sx: 6, sz: 6, sy: 5.5, col: [0.75, 0.22, 0.16, 1] },
      { name: 'VARIKKO (NURMIKKO)', x: 99, z: -102, sx: 18, sz: 10, sy: 3.0, col: [0.32, 0.48, 0.28, 1] },
    ],
  },
  {
    id: 'pieksamaki',
    name: 'Pieksämäki – Paltasen autourheilukeskus',
    addr: 'Järvisuomentie 2000, 76100 Pieksämäki',
    surface: 'grus',
    width: 15,
    info: [
      'Valmistunut 1977, päivitetty 1986, uusiutunut 2017 (Paltasen autourheilukeskus)',
      'Lähtöön mahtuu 8 autoa rinnakkain · Leveys 18–12 m',
      'Ratatuomaripisteitä 7',
      'Pinta kesällä sora/asfaltti. Talvella sama rata, pinta lumi/jää',
    ],
    // Efter drönarbilden: yttre grusslingan runt asfaltsbanorna, medurs, start på östra sidan (asfalt vid starten)
    waypoints: [
      [  125,    13, 18.0, 'asfalt'],
      [  123,    69, 17.0, 'asfalt'],
      [  104,   117, 16.0, 'asfalt'],
      [   61,   154, 15.5, 'asfalt'],
      [    0,   165, 15.0, 'grus'],
      [  -60,   148, 15.0, 'grus'],
      [ -104,   102, 15.0, 'grus'],
      [ -129,    40, 15.0, 'grus'],
      [ -131,   -25, 15.0, 'grus'],
      [ -118,   -78, 15.0, 'grus'],
      [  -92,  -114, 13.0, 'grus'],
      [  -85,  -137, 13.0, 'grus'],
      [  -65,  -157, 14.0, 'grus'],
      [  -28,  -165, 15.0, 'grus'],
      [   19,  -170, 14.5, 'asfalt'],
      [   63,  -176, 14.5, 'asfalt'],
      [   90,  -165, 15.0, 'grus'],
      [   84,  -125, 15.0, 'grus'],
      [   78,   -76, 15.0, 'grus'],
      [   89,   -41, 15.0, 'grus'],
      [  113,   -13, 16.0, 'asfalt'],
    ],
    buildings: [
      { name: 'TUOMARITORNI (VALKOINEN)', x: 30, z: -10, sx: 6.5, sz: 6.5, sy: 7.5, col: [0.92, 0.94, 0.96, 1] },
      { name: 'VARIKKO', x: 175, z: -40, sx: 16, sz: 26, sy: 3.0, col: [0.75, 0.74, 0.70, 1] },
    ],
  },
  {
    id: 'vilppula', name: 'Vilppula', surface: 'grus', width: 13,
    // Efter drönarbilden: smal spets i norr, bred botten; moturs, start nere i sydost, lisälenkki på nedre rakan (insidan)
    waypoints: [
      [   89,    94, 14.0, 'grus'], // start-/målkurvan: mjuk båge
      [   91,    74, 13.0, 'grus'],
      [   86,    34, 13.0, 'grus'],
      [   62,     8, 13.0, 'grus'],
      [   19,     0, 13.0, 'grus'],
      [  -19,   -11, 13.0, 'grus'],
      [  -37,   -38, 13.0, 'grus'],
      [  -51,   -81, 13.0, 'grus'],
      [  -58,  -104, 13.0, 'grus'],
      [  -62,  -126, 13.5, 'grus'], // spetsen i norr: jämn hårnål (radie ca 18 m)
      [  -78,  -138, 13.5, 'grus'],
      [  -94,  -126, 13.5, 'grus'],
      [  -98,  -104, 13.0, 'grus'],
      [  -98,   -78, 13.0, 'grus'],
      [  -91,   -11, 13.0, 'grus'],
      [  -82,    49, 13.0, 'grus'],
      [  -64,    97, 14.0, 'grus'],
      [  -24,   101, 14.0, 'grus'],
      [   31,   103, 14.0, 'grus'],
      [   60,   107, 14.0, 'grus'],
      [   78,   107, 14.0, 'grus'],
    ],
    customJoker: { startFrac: 0.80, endFrac: 0.915, side: -1, D: 14, w: 8.5, skew: 0 },
  },
  {
    id: 'joutsa',
    name: 'Joutsa – JoSeMoRan Moottorirata',
    addr: 'Röksäntie 169, Joutsa (Joutsan Seudun Ratakeskus)',
    surface: 'grus',
    width: 12,
    info: [
      'JoSeMoRan Moottorirata, Röksäntie 169 (Joutsan Seudun Ratakeskus)',
      'Radan pituus 800–1 000 m (~900 m)',
      'Leveys 12 m',
      'Päällyste: asfaltti 60 % (~540 m), sora 40 % (~360 m)',
    ],
    // Exakt profil enligt JoSeMoRa-kartan:
    // Lähdön järjestely & Lähtö -> Maali (post 6) -> östra rakan norrut -> SAKKOLENKKI uppe i nordost före post 1 ->
    // nordvästra hästskon (post 1 & 2) -> mellersta rakan förbi post 3 -> sydvästra slingan (post 4 & 5) tillbaka till Lähtö/Maali!
    waypoints: [
      [  61,  23, 12.0, 'asfalt'], // 0: Maali vid post 6 (strax norr om Lähtö och Lähdön järjestely)
      [  69, -54, 12.0, 'asfalt'], // 1: Östra huvudrakan norrut
      [  74,-131, 12.0, 'asfalt'], // 2: Sakkolenkki-sektionen uppe till höger före post 1
      [  28,-174, 12.0, 'grus'],   // 3: Post 1 – ingång i norra grusvallen
      [ -46,-169, 12.0, 'grus'],   // 4: Nordvästra kurvan
      [ -87,-118, 12.0, 'grus'],   // 5: Post 2 – utgång ur övre vänsterbågen
      [ -28, -79, 12.0, 'asfalt'], // 6: Inre högersvängen söderut (asfaltti)
      [ -44, -10, 12.0, 'asfalt'], // 7: Mellersta rakan förbi post 3 (röd prick)
      [ -87,  44, 12.0, 'grus'],   // 8: Ingång mot post 4 (sora)
      [-110, 100, 12.0, 'grus'],   // 9: Post 4 – sydvästra vändningen (sora)
      [ -61, 138, 12.0, 'asfalt'], // 10: Södra rakan österut mot post 5
      [   5, 131, 12.0, 'asfalt'], // 11: Post 5 (röd prick) – sväng upp mot Lähtö/Maali
      [  46,  84, 12.0, 'asfalt'], // 12: Förbi Lähtö upp till Maali (post 6)
    ],
    // Röd SAKKOLENKKI uppe i nordöstra hörnet före post 1
    customJoker: { startFrac: 0.08, endFrac: 0.24, side: 1, D: 24.0, w: 9.5, skew: -0.15 },
    startChute: { x0: 28, z0: 123, x1: 56, z1: 46, w: 12.0, surface: 'asfalt', label: 'LÄHTÖ' },
    posts: [
      { n: '1', x: 31, z: -143 }, { n: '2', x: -61, z: -113 }, { n: '3', x: -66, z: -8 },
      { n: '4', x: -84, z: 95 }, { n: '5', x: -10, z: 110 }, { n: '6', x: 38, z: 23 },
    ],
    buildings: [
      { name: 'TUOMARISTO', x: 105, z: 10, sx: 6, sz: 14, sy: 5.0, col: [0.92, 0.82, 0.12, 1] },
      { name: 'LÄHETTÄJÄ', x: 61, z: 92, sx: 5, sz: 10, sy: 3.2, col: [0.92, 0.82, 0.12, 1] },
      { name: 'VARIKKO', x: -15, z: 194, sx: 36, sz: 16, sy: 3.0, col: [0.72, 0.70, 0.65, 1] },
    ],
  },
  {
    id: 'kouvola',
    name: 'Kouvola – Tykkimäen Moottorirata',
    addr: 'Tehontie 51, 45200 KOUVOLA',
    surface: 'grus',
    width: 15,
    info: [
      'Tykkimäen Moottorirata, Tehontie 51, 45200 Kouvola (Rakennettu 1979, Rokki-Rallia vuodesta 2000)',
      'Radan pituus 1 060 m · Leveys 12–18 m · Korkeusero radalla n. 11 m (mitattu 3D-skannauksesta)',
      'Päällyste: sora 47 % (~497 m), asfaltti 53 % (~563 m)',
      'Start och mål på norra rakan vid nordvästra hörnet; sakkolenkkin går norr om den inre slingan',
    ],
    // Exakt profil enligt Tykkimäen Moottorirata-kartan (medurs varv från Lähtö/Maali rakt norrut på västra asfaltrakan):
    // Grå = Asvalttia (58 %), Orange = Soraa (42 %), Röd = Sakkolenkki
    waypoints: [
      [ -97,  52, 18.0, 'asfalt'], // 0: Maali på västra rakan (efter Lähtö längst nere till vänster, 18 m bred!)
      [ -97,   0, 17.0, 'asfalt'], // 1: Västra asfaltrakan norrut
      [ -95, -47, 16.5, 'asfalt'], // 2: Nordvästra 90°-kurvan (asfalt)
      [ -60, -65, 15.5, 'grus'],   // 3: Övergång från asfalt till sora
      [ -20, -82, 15.0, 'grus'],   // 4: Sora-stigning mot Radalta poistuminen
      [  18,-119, 14.5, 'grus'],   // 5: Förbi Radalta poistuminen upp mot nordspetsen
      [  57,-129, 15.0, 'asfalt'], // 6: Norra toppkurvan (asfaltti!)
      [  87,-105, 15.0, 'asfalt'], // 7: Utgång ur norra asfaltkurvan
      [  95, -55, 15.5, 'grus'],   // 8: Östra långa grusutförslöpan (soraa)
      [ 107,  -5, 16.0, 'grus'],   // 9: Östra ytterkurvan (soraa)
      [  87,  48, 15.0, 'grus'],   // 10: Sydöstra grusrakan ner mot hårnålen
      [  70,  95, 14.5, 'asfalt'], // 11: Sydöstra hårnålen (asfaltti!)
      [  40,  89, 14.0, 'asfalt'], // 12: Utgång ur sydöstra asfalthårnålen
      [  47,  35, 13.5, 'grus'],   // 13: Inre rakan norrut (soraa!)
      [  57, -15, 13.0, 'grus'],   // 14: Övergång till inre asfaltspartiet
      [  45, -47, 12.5, 'asfalt'], // 15: Inre S-knixen (asfaltti)
      [  12, -70, 12.5, 'asfalt'], // 16: Inre norra vändningen (asfaltti)
      [ -20, -47, 13.0, 'asfalt'], // 17: Nedfart mot Sakkolenkki-delningen (asfaltti)
      [ -32,  -7, 12.5, 'asfalt'], // 18: Delning: Huvudspår (vänster) vs Sakkolenkki (röd, höger)
      [ -15,  28, 12.0, 'asfalt'], // 19: Huvudspårets inre båge (smalast: 12 m, asfaltti)
      [   8,  60, 12.5, 'asfalt'], // 20: Huvudspårets högersväng före Betonikaide
      [ -10,  80, 14.0, 'asfalt'], // 21: Betonikaide – Sakkolenkki ansluter
      [ -38,  94, 15.0, 'grus'],   // 22: Kort grusparti (soraa) efter Betonikaide
      [ -74, 102, 16.5, 'asfalt'], // 23: Asfaltkurva in på västra start-/målrakan
    ],
    // Röd Sakkolenkki som går på högra/västra sidan mellan punkt 18 och 21 (fram till Betonikaide)
    // Höjdprofil (m) per vägpunkt: start/mål lågt i sydväst, gruset klättrar till nordspetsen (högst, ~18 m),
    // östra grusbacken ner till sydöstra hårnålen (lägst), inre slingan upp till mitten och ner mot Betonikaide.
    elev: [2, 2.5, 4.5, 8, 12, 16.5, 21.5, 21.5, 17, 11, 6, 2, 2.5, 7, 10.5, 13, 14, 11, 7, 5, 4, 3, 2.5, 2],
    customJoker: { startFrac: 0.72, endFrac: 0.87, side: 1, D: 22.0, w: 9.5, skew: 0.1 },
    startChute: { x0: -97, z0: 132, x1: -97, z1: 82, w: 18.0, surface: 'asfalt', label: 'LÄHTÖ (18 M)' },
    posts: [
      { n: '1', x: -80, z: -54 }, { n: '2', x: 5, z: -104 }, { n: '3', x: 74, z: -115 },
      { n: '4', x: 94, z: -5 }, { n: '5', x: 57, z: 104 }, { n: '6', x: 13, z: -55 }, { n: '7', x: -13, z: 68 },
    ],
    buildings: [
      { name: 'TUOMARITORNI', x: -118, z: 48, sx: 7, sz: 7, sy: 6.5, col: [0.78, 0.22, 0.16, 1] },
      { name: 'BETONIKAIDE', x: -3, z: 87, sx: 10, sz: 1.5, sy: 1.2, col: [0.75, 0.76, 0.78, 1] },
      { name: 'RADALTA POISTUMINEN', x: -13, z: -114, sx: 8, sz: 6, sy: 2.6, col: [0.25, 0.38, 0.58, 1] },
    ],
  },
  {
    id: 'heinola', name: 'Heinola', surface: 'grus', width: 12.5,
    // Efter banritningen: slinga runt hallen, moturs, lähtö uppe i nordost, sakkolenkki på insidan av nordvästra hörnet
    waypoints: [
      [   56,   -71, 14.0, 'grus'],
      [   21,   -91, 14.0, 'grus'],
      [  -19,  -106, 13.5, 'grus'],
      [  -59,  -115, 12.5, 'grus'],
      [  -95,  -116, 12.5, 'grus'],
      [ -118,  -102, 12.5, 'grus'],
      [ -122,   -71, 12.5, 'grus'],
      [ -114,   -35, 12.5, 'grus'],
      [ -107,    -7, 12.5, 'grus'],
      [ -103,    28, 12.5, 'grus'],
      [  -98,    68, 12.5, 'grus'],
      [  -80,    96, 12.5, 'grus'],
      [  -39,   110, 12.5, 'grus'],
      [   12,   114, 12.5, 'grus'],
      [   60,   112, 12.5, 'grus'],
      [   96,   100, 12.5, 'grus'],
      [  112,    76, 12.5, 'grus'],
      [  110,    40, 12.5, 'grus'],
      [  105,    -3, 12.5, 'grus'],
      [  100,   -31, 12.5, 'grus'],
      [   86,   -55, 12.5, 'grus'],
    ],
    customJoker: { startFrac: 0.13, endFrac: 0.27, side: -1, D: 18, w: 8.5, skew: 0 },
    buildings: [
      { name: 'TUOMARIT', x: -40, z: -68, sx: 7, sz: 6, sy: 5.0, col: [0.85, 0.86, 0.88, 1] },
      { name: 'HALLI', x: 0, z: 25, sx: 110, sz: 80, sy: 9.0, col: [0.62, 0.64, 0.66, 1] },
    ],
  },
  { id: 'karstula', name: 'Karstula', surface: 'grus', width: 12.5, shape: { R: 98, sx: 1.35, sz: 0.95, h: [[3, 0.14, 2.4], [5, 0.07, 0.3], [2, 0.06, 1.0]] } },
  {
    id: 'hyvinkaa',
    name: 'Hyvinkää – Vauhtipuisto (Rata D)',
    addr: 'Hikiäntie 1508, 05801 Hyvinkää (Hyvinkään Urheiluautoilijat)',
    surface: 'grus',
    width: 13.5,
    info: [
      'Hyvinkään Vauhtipuisto (Rata D), Hikiäntie 1508, 05801 Hyvinkää',
      'Radan pituus 1 450 m · 42 % asfalttia (~611 m) / 58 % soraa (~839 m)',
      'Startformationsområde vid startlinjen, utkörning i norra hörnet till depån',
      'Lång teknisk bana med 9 domarposter (1–9 + Päälippupiste P) och Lisälenkki runt innerslingans topp',
    ],
    // Exakt profil enligt "HYVINKÄÄN VAUHTIPUISTO Rata D 2010: 1450 m / 35 % asf. / 50 m lähtöliittymä":
    // Moturs varv från slutet av 50 m lähtöliittymä -> asfalterad ytterkurva vid post 1 -> grusraka förbi post 2 ->
    // asfalterad sydhårnål vid post 3 -> grusklättring förbi post 4 -> östra slingan med asfalthårnål vid post 5 & 6 ->
    // grus tillbaka förbi post 7 -> asfaltbåge / Lisälenkki (ap) i mitten -> grusraka förbi Mål (🏁) och P upp runt post 8 & 9!
    waypoints: [
      [ -63, -58, 14.5, 'grus'],   // 0: Anslutning från 50 m lähtöliittymä
      [-136,  -5, 14.0, 'asfalt'], // 1: Västra ytterkurvan utanför post 1 (asfaltti!)
      [-131,  88, 13.5, 'grus'],   // 2: Västra rakan söderut förbi post 2 (sora)
      [-112, 185, 14.0, 'asfalt'], // 3: Ingång södra kurvan vid post 3 (asfaltti!)
      [ -54, 204, 14.0, 'asfalt'], // 4: Post 3 – södra hårnålen (asfaltti!)
      [ -10, 131, 13.0, 'grus'],   // 5: Post 4 – uppgång norrut (sora)
      [  41,  58, 13.0, 'grus'],   // 6: Högersväng mot östra slingan (sora)
      [ 131,  58, 13.5, 'asfalt'], // 7: Post 5 – ingång östra hårnålen (asfaltti!)
      [ 204,  27, 14.0, 'asfalt'], // 8: Post 6 – östra vändningen (asfaltti!)
      [ 173, -29, 13.5, 'grus'],   // 9: Utgång ur kurva 6 mot post 7 (sora)
      [  90, -10, 13.0, 'grus'],   // 10: Förbi post 7 in mot mitten (sora)
      [  10,   5, 12.5, 'asfalt'], // 11: Mellersta asfaltbågen / delning till Lisälenkki (ap)
      [ -29, -27, 12.5, 'asfalt'], // 12: Utgång mellersta asfaltbågen norrut
      [  27, -90, 13.5, 'grus'],   // 13: Mållinje (🏁) och P (Päälippupiste) på grusrakan mot nordost
      [ 105,-153, 14.0, 'grus'],   // 14: Post 8 – nordöstra kurvan (sora, Radalta ulos)
      [  75,-204, 14.0, 'grus'],   // 15: Nordspetsen ovanför post 8 & 9
      [   7,-151, 13.5, 'grus'],   // 16: Förbi post 9 ned mot lähtöliittymä
    ],
    // Lisälenkki runt ap (innanför post 1 i mitten av banan)
    customJoker: { startFrac: 0.62, endFrac: 0.76, side: -1, D: 24.0, w: 9.5, uShape: true },
    startChute: { x0: -32, z0: -102, x1: -63, z1: -62, w: 15.0, surface: 'asfalt', label: '50 M LÄHTÖLIITTYMÄ' },
    posts: [
      { n: '1', x: -100, z: -10 }, { n: '2', x: -107, z: 88 }, { n: '3', x: -80, z: 173 },
      { n: '4', x: -19, z: 112 }, { n: '5', x: 136, z: 34 }, { n: '6', x: 173, z: 7 },
      { n: '7', x: 88, z: -29 }, { n: 'P', x: 51, z: -78 }, { n: '8', x: 78, z: -146 }, { n: '9', x: 29, z: -144 },
    ],
    buildings: [
      { name: 'TOIMISTO / KATSASTUS', x: -58, z: -124, sx: 14, sz: 8, sy: 4.2, col: [0.82, 0.80, 0.74, 1] },
      { name: 'YLEISÖ / KATSOMO', x: -95, z: -83, sx: 22, sz: 7, sy: 3.0, col: [0.25, 0.38, 0.55, 1] },
      { name: 'VARIKKO', x: -22, z: -192, sx: 28, sz: 14, sy: 3.2, col: [0.72, 0.70, 0.66, 1] },
    ],
  },
  {
    id: 'virtasalmi', name: 'Virtasalmi Motopark', surface: 'asfalt', width: 13.5,
    // Efter flygbilden: yttre slingan, sedan innerslingan tillbaka mot målet; lisälenkki (Li) strax före starten
    waypoints: [
      [  148,   -29, 14.0, 'asfalt'],
      [  133,   -55, 13.5, 'asfalt'],
      [  104,   -78, 13.5, 'asfalt'],
      [   71,   -95, 13.5, 'asfalt'],
      [   35,  -108, 13.5, 'asfalt'],
      [  -28,  -115, 13.5, 'asfalt'],
      [  -88,  -113, 13.5, 'asfalt'],
      [ -127,   -97, 13.5, 'asfalt'],
      [ -144,   -52, 13.5, 'asfalt'],
      [ -139,     8, 13.5, 'asfalt'],
      [  -99,    55, 13.5, 'asfalt'],
      [  -31,    91, 13.5, 'asfalt'],
      [   38,   112, 13.5, 'asfalt'],
      [   90,   106, 13.5, 'asfalt'],
      [  104,    77, 13.5, 'asfalt'],
      [   71,    43, 13.5, 'asfalt'],
      [   15,    25, 13.5, 'asfalt'],
      [  -36,     1, 13.5, 'asfalt'],
      [  -57,   -35, 13.5, 'asfalt'],
      [  -35,   -64, 13.5, 'asfalt'],
      [   13,   -63, 13.5, 'asfalt'],
      [   50,   -41, 13.5, 'asfalt'],
      [   91,   -22, 14.0, 'asfalt'],
      [  127,   -13, 14.0, 'asfalt'],
    ],
    customJoker: { startFrac: 0.905, endFrac: 0.965, side: 1, D: 10, w: 8, skew: 0 },
  },
  {
    id: 'akaa',
    name: 'Daytona Circuit Akaa',
    addr: 'Syrjäintie 21, 37800 Akaa',
    surface: 'asfalt',
    width: 12,
    info: [
      'Daytona Circuit Akaa, Syrjäintie 21, 37800 Akaa',
      'Radan pituus n. 1 km (1 000 m)',
      'Asvaltti 100 %',
      'Leveys n. 8–16 m',
    ],
    // Exakt 100 % asfalterad profil enligt drönarfotot från Daytona Circuit Akaa (längd 1 000 m, bredd 8–16 m):
    waypoints: [
      [ -41, -93, 16.0, 'asfalt'], // 0: Start-/målrakan i norr vid depån (bredast: 16 m!)
      [ -95, -60, 15.0, 'asfalt'], // 1: Nordvästra kurvan söderut
      [-114,   6, 14.5, 'asfalt'], // 2: Västra ytterkurvan/rakan söderut
      [-101,  89, 14.0, 'asfalt'], // 3: Ingång sydvästra svepande hårnålen
      [ -54, 138, 13.5, 'asfalt'], // 4: Sydvästra vändningen (med parallell Sakkolenkki på insidan!)
      [   4, 114, 12.5, 'asfalt'], // 5: Utgång sydvästra hårnålen
      [ -17,  41, 11.5, 'asfalt'], // 6: Mellersta diagonalrakan norrut
      [ -43, -23, 11.0, 'asfalt'], // 7: Ingång övre mittkurvan
      [  -8, -60, 10.5, 'asfalt'], // 8: Övre mittkurvan österut
      [  47, -45, 10.0, 'asfalt'], // 9: Inre östra bågen söderut
      [  54,  17,  8.5, 'asfalt'], // 10: Inre sydöstra knixen (smalast: ~8 m!)
      [  93,  41,  8.0, 'asfalt'], // 11: Sydöstra hårnålen (8 m bred!)
      [ 120,  -6, 11.5, 'asfalt'], // 12: Östra ytterbågen norrut
      [ 109, -66, 13.5, 'asfalt'], // 13: Nordöstra kurvan
      [  41, -93, 15.5, 'asfalt'], // 14: Norra rakan förbi varikko tillbaka till M
    ],
    // Lisälenkki på insidan av inre östra benet mellan post 3 och 4 (enligt Arvids ritning)
    customJoker: { startFrac: 0.605, endFrac: 0.675, side: 1, D: 14.0, w: 8.5, skew: 0 },
    posts: [
      { n: '1', x: -93, z: -17 }, { n: '2', x: -62, z: 116 }, { n: '3', x: -15, z: -41 },
      { n: '4', x: 74, z: 23 }, { n: '5', x: 101, z: -41 }, { n: '6', x: 12, z: -80 },
    ],
    buildings: [
      { name: 'TUOMARITORNI', x: 66, z: -109, sx: 6, sz: 6, sy: 6.0, col: [0.85, 0.86, 0.88, 1] },
      { name: 'VARIKKO', x: -10, z: -120, sx: 32, sz: 12, sy: 3.2, col: [0.30, 0.34, 0.38, 1] },
    ],
    paddock: { D: 38 }, // depåvägen går utanför depåbyggnaden
  },
  {
    id: 'vessingsboda',
    name: 'Vessingsboda Ring – ÅMK Folkrace (Åland)',
    addr: 'Mönbackavägen 190, 22610 Lemland, Åland',
    surface: 'grus',
    width: 13,
    since: '2026-12-08', // ny bana: med i dagens utmaning från 8.12 och i säsongen från veckan därpå (kalendrarna ändras inte mitt i)
    info: [
      'Ålands Motorklubbs folkracebana på Motorstadion i Vessingsboda, Lemland (ÅMK Folkrace)',
      'Medurs varv · Start och mål på östra rakan, bilarna kör söderut – uppför mot söder, nerför mot norr',
      'Asfalt: startrakan och sista kurvan mot start, samt nedre vänstra kurvan upp till där lisälenkkin slutar',
      'Lisälenkki (grus) genvägen innanför slingan nere till vänster · Depån i åkern nordost om banan',
    ],
    // geometrin (mittlinje, bredd, underlag, lisälenkki, höjd, depå, startväg) kommer från js/trackgeo.js (spårad ur flygbilden)
    waypoints: [], customJoker: null, elev: [], startChute: null, posts: [], buildings: [],
  },
  {
    id: 'pieksamaki-is',
    name: 'Pieksämäki (lumi/jää)',
    addr: 'Paltasen autourheilukeskus, Järvisuomentie 2000, 76100 Pieksämäki',
    surface: 'is',
    width: 15,
    info: [
      'Sama rata kuin kesällä (Paltasen autourheilukeskus), pinta talvella lumi/jää!',
      'Lähtöön mahtuu 8 autoa rinnakkain · Leveys 18–12 m · Ratatuomaripisteitä 7',
    ],
    waypoints: [
      [  125,    13, 18.0, 'is'],
      [  123,    69, 17.0, 'is'],
      [  104,   117, 16.0, 'is'],
      [   61,   154, 15.5, 'is'],
      [    0,   165, 15.0, 'is'],
      [  -60,   148, 15.0, 'is'],
      [ -104,   102, 15.0, 'is'],
      [ -129,    40, 15.0, 'is'],
      [ -131,   -25, 15.0, 'is'],
      [ -118,   -78, 15.0, 'is'],
      [  -92,  -114, 13.0, 'is'],
      [  -85,  -137, 13.0, 'is'],
      [  -65,  -157, 14.0, 'is'],
      [  -28,  -165, 15.0, 'is'],
      [   19,  -170, 14.5, 'is'],
      [   63,  -176, 14.5, 'is'],
      [   90,  -165, 15.0, 'is'],
      [   84,  -125, 15.0, 'is'],
      [   78,   -76, 15.0, 'is'],
      [   89,   -41, 15.0, 'is'],
      [  113,   -13, 16.0, 'is'],
    ],
    buildings: [
      { name: 'TUOMARITORNI (VALKOINEN)', x: 30, z: -10, sx: 6.5, sz: 6.5, sy: 7.5, col: [0.92, 0.94, 0.96, 1] },
      { name: 'VARIKKO', x: 175, z: -40, sx: 16, sz: 26, sy: 3.0, col: [0.75, 0.74, 0.70, 1] },
    ],
  },
  {
    id: 'rantasalmi-is',
    name: 'Rantasalmi (lumi/jää)',
    addr: 'Joroistentie 314, 58900 Rantasalmi',
    surface: 'is',
    width: 15,
    info: [
      'Rantasalmen Urheiluautoilijat Ry (RUA) – talvikisa lumella ja jäällä',
      'Radan pituus vajaa kilometri (~950 m) · Kapein kohta 12 m, levein kohta 22 m',
    ],
    waypoints: [
      [-42,  79, 16.0, 'is'],
      [ 28,  96, 15.0, 'is'],
      [101, 101, 16.5, 'is'],
      [166,  85, 19.5, 'is'],
      [199,  39, 22.0, 'is'],
      [173, -11, 18.5, 'is'],
      [124, -10, 15.0, 'is'],
      [ 72, -12, 14.5, 'is'],
      [ 20, -15, 14.0, 'is'],
      [-20, -31, 12.2, 'is'],
      [-37, -61, 12.0, 'is'],
      [-26, -96, 12.0, 'is'],
      [-60,-123, 15.5, 'is'],
      [-114,-127,17.5, 'is'],
      [-145, -96,17.0, 'is'],
      [-112, -52,14.5, 'is'],
      [-81,   9, 14.5, 'is'],
      [-64,  53, 16.5, 'is'],
    ],
    customJoker: { startFrac: 0.381, endFrac: 0.475, side: -1, D: 64.0, w: 11.0, uShape: true }, // enligt satellitbilden: djup U runt gräsön söder om mellanpartiet
    // Depån (satellitbilden): avfart i slutet av södra rakan, vägen tillbaka söder om rakan förbi tornet och runt till grusplanen i nordväst
    paddock: { exitM: 150, back: 146, lat: 6, ang: 0.88, L: 80, W: 56, via: [[48, 38], [80, 42]] },
    startChute: { x0: -138, z0: 33, x1: -50, z1: 72, w: 18.0, surface: 'is', label: 'L (JÄÄ)' },
    posts: [
      { n: '1.', x: 90, z: 79 }, { n: '2.', x: 166, z: 39 }, { n: '3.', x: 72, z: 6 },
      { n: '4.', x: 20, z: -4 }, { n: '5.', x: -9, z: -55 }, { n: '6.', x: -53, z: -83 },
      { n: '7.', x: -112, z: -98 }, { n: '8.', x: -53, z: 26 },
    ],
    buildings: [
      { name: 'TUOMARITORNI', x: -50, z: 94, sx: 6, sz: 6, sy: 6.0, col: [0.75, 0.20, 0.15, 1] },
      { name: 'KATSASTUS / VARIKKO', x: -115, z: 72, sx: 14, sz: 8, sy: 3.4, col: [0.82, 0.80, 0.72, 1] },
    ],
  },
];

// Banornas geometri kommer från flygbilderna (js/trackgeo.js); vinterbanorna kör exakt samma bana på is.
for (const t of TRACKS) {
  const g = GEO[t.id.replace(/-is$/, '')]; if (!g) continue;
  const winter = t.surface === 'is';
  t.waypoints = winter ? g.waypoints.map(p => [p[0], p[1], p[2]]) : g.waypoints;
  t.customJoker = g.customJoker; t.elev = g.elev; t.startChute = g.startChute || null; t.ground = g.ground || null; // marken ur en 3D-skanning (Kouvola): flygfoto, träd och gräs // startområde vid banan (Hyvinkää: formationsrutan)
  t.posts = g.posts || t.posts; t.buildings = g.buildings || t.buildings; t.paddock = g.paddock || null;
}

export const SURF = {
  grus: { name: 'Grus (sora)', mu: 1.0, B: 10, C: 1.2, crr: 0.028, col: [0.55, 0.45, 0.33], dust: [0.72, 0.62, 0.48] },
  asfalt: { name: 'Asfalt (kestopäällyste)', mu: 1.02, B: 14, C: 1.35, crr: 0.015, col: [0.24, 0.25, 0.27], dust: [0.6, 0.6, 0.6] },
  is: { name: 'Is (piikkipyörät)', mu: 0.52, B: 9, C: 1.25, crr: 0.02, col: [0.72, 0.82, 0.90], dust: [0.95, 0.97, 1.0] },
};

// Karriären: fyra nivåer. Varje tävling körs enligt Rokkiralli Ry Sääntökirja 2026
// (Vilppula 18.4.2026 är första sommartävlingen då 2026 års regler träder i kraft!).
export const CAREER = [
  { id: 'debut', name: 'Kevätkausi 2026', sub: 'Premiär från Vilppula 18.4.2026', ai: 0.80, prize: 260, need: 0, events: [
    { id: 'd1', track: 'vilppula', name: 'Vilppula 18.4.2026 (Säsongspremiär)' },
    { id: 'd2', track: 'tammisaari', name: 'Tammisaari – Grabbskogin Rata' },
    { id: 'd3', track: 'rantasalmi', name: 'Rantasalmi – RUA Kesäkisa' },
    { id: 'd4', track: 'joutsa', name: 'Joutsas majheat' },
    { id: 'd5', track: 'kouvola', name: 'Kouvolas försommarralli' } ] },
  { id: 'kesa', name: 'Kesäpörssi', sub: 'Sommarsäsongens poängjakt', ai: 0.88, prize: 450, need: 60, events: [
    { id: 'k1', track: 'rantasalmi', name: 'Rantasalmis juliheat' },
    { id: 'k2', track: 'karstula', name: 'Karstulas midsommarrock' },
    { id: 'k3', track: 'pieksamaki', name: 'Pieksämäkis grusdag' },
    { id: 'k4', track: 'pihtipudas', name: 'Pihtipudas augustiralli' },
    { id: 'k5', track: 'hyvinkaa', name: 'Hyvinkään Vauhtipuiston kesäralli' } ] },
  { id: 'talvi', name: 'Talvipörssi', sub: 'Vintersäsongen med rallydubbdäck', ai: 0.94, prize: 700, need: 90, events: [
    { id: 't1', track: 'rantasalmi-is', name: 'Rantasalmis januariis' },
    { id: 't2', track: 'pieksamaki-is', name: 'Pieksämäkis isralli' },
    { id: 't3', track: 'pieksamaki-is', name: 'Pieksämäkis vinterfinal' } ] },
  { id: 'mestari', name: 'Mestaruussarja', sub: 'Kampen om topp 10 i pörssin', ai: 1.0, prize: 1200, need: 15, events: [
    { id: 'm1', track: 'tammisaari', name: 'Grabbskogin Ratan stordag' },
    { id: 'm2', track: 'rantasalmi', name: 'Rantasalmis höstklassiker' },
    { id: 'm3', track: 'virtasalmi', name: 'Virtasalmi Motopark' },
    { id: 'm4', track: 'heinola', name: 'Heinolas höstrock' },
    { id: 'm5', track: 'akaa', name: 'Säsongsfinalen på Daytona Circuit Akaa' } ] },
];

export const FINALS = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];

// Exakta poängtabeller enligt Sääntökirja 21.04.2026 s. 17–18!
export const POINTS_TABLE = {
  // Vetari- ja kardaaniluokka:
  // A-finaali: 1=50, 2=40, 3=30, 4=25, 5=23, 6=21, 7=19, 8=17
  // B-finaali: 9=15, 10=14, 11=13, 12=12, 13=11, 14=10
  // C=7, D=5, E=3, F=2, G=1
  vetari: { A: [50, 40, 30, 25, 23, 21, 19, 17], B: [15, 14, 13, 12, 11, 10], C: 7, D: 5, E: 3, F: 2, G: 1, out: 0 },
  kardaani: { A: [50, 40, 30, 25, 23, 21, 19, 17], B: [15, 14, 13, 12, 11, 10], C: 7, D: 5, E: 3, F: 2, G: 1, out: 0 },
  // Super-luokka kesä: A: 25,20,15,12,10,9; B: 8,7,6,5; C=3, D=2, E=1
  super_kesa: { A: [25, 20, 15, 12, 10, 9], B: [8, 7, 6, 5], C: 3, D: 2, E: 1, F: 0, G: 0, out: 0 },
  // Super-luokka talvi: A: 9,6,4,3,2,1
  super_talvi: { A: [9, 6, 4, 3, 2, 1], B: [0, 0, 0, 0], C: 0, D: 0, E: 0, F: 0, G: 0, out: 0 },
  // Lady-luokka: A: 25,20,15,12,10,9; B: 8,7,6,5; C=3
  lady: { A: [25, 20, 15, 12, 10, 9], B: [8, 7, 6, 5], C: 3, D: 0, E: 0, F: 0, G: 0, out: 0 },
  // Junior-luokka: A: 25,20,15,12,10,8; B: 6,4,2,1
  junior: { A: [25, 20, 15, 12, 10, 8], B: [6, 4, 2, 1], C: 0, D: 0, E: 0, F: 0, G: 0, out: 0 },
  // Senior- ja Super-senior: A: 9,6,4,3,2,1
  senior: { A: [9, 6, 4, 3, 2, 1], B: [0, 0, 0, 0], C: 0, D: 0, E: 0, F: 0, G: 0, out: 0 },
  supersenior: { A: [9, 6, 4, 3, 2, 1], B: [0, 0, 0, 0], C: 0, D: 0, E: 0, F: 0, G: 0, out: 0 },
};

export function calcPoints(cls, isWinter, finalLetter, pos) {
  const key = cls === 'super' ? (isWinter ? 'super_talvi' : 'super_kesa') : (POINTS_TABLE[cls] ? cls : 'vetari');
  const tab = POINTS_TABLE[key];
  if (!tab || finalLetter === 'out') return 0;
  if (finalLetter === 'A') return tab.A[Math.min(tab.A.length - 1, Math.max(0, pos - 1))] || 0;
  if (finalLetter === 'B') {
    // I B-finalen får de som inte gör nousu (dvs pos 3..6 eller 4..6) placeringarna efter A-finalen (7..10 eller 9..14)
    const idx = Math.max(0, pos - 3);
    return Array.isArray(tab.B) ? (tab.B[Math.min(tab.B.length - 1, idx)] || 0) : (tab.B || 0);
  }
  return tab[finalLetter] || 0;
}

export const POINTS = POINTS_TABLE.vetari;
export const PRIZE_SHARE = { A: [1, 0.72, 0.52, 0.4, 0.35, 0.3], B: 0.25, C: 0.18, D: 0.14, E: 0.10, F: 0.08, G: 0.06, out: 0 };

// Varningskoder enligt Sääntökirja s. 15
export const CODES = [
  ['A1', 'Takakulmatyöntö ja/tai pyöräytys', 'Knuff i bakhörnet och/eller snurrning av medtävlare'],
  ['A2', 'Päälleajo', 'Påkörning'],
  ['A3', 'Kylkikosketus (junior- ja superluokat)', 'Sidokontakt (förbjudet i Junior- och Super-klasserna – omkörningar ska vara rena)'],
  ['A4', 'Eteenkiilaus (kontakti)', 'Kilar sig in framför med kontakt'],
  ['A5', 'Painaminen', 'Pressar en medtävlare'],
  ['A6', 'Töniminen ja/tai peräänajo', 'Knuffande och/eller påkörning bakifrån'],
  ['A7', 'Häiritsevä kaistanvaihto (lähdössä)', 'Störande filbyte i starten före startljusen'],
  ['A8', 'Lisälenkiltä eteen', 'Kör ut från lisälenkki rakt framför en annan (lisälenkiltä tulija on väistämisvelvollinen)'],
  ['B1', 'Hiljentämättä keltaisella lipulla', 'Saktar inte in tydligt vid gul flagg'],
  ['B2', 'Varomaton ajo keltaisella lipulla', 'Oförsiktig körning vid gul flagg'],
  ['B3', 'Ohitus keltaisella lipulla', 'Omkörning under gul flagg'],
  ['B4', 'Kontakti keltaisella lipulla', 'Kontakt under gul flagg'],
  ['B5', 'STOP-merkin noudattamatta jättäminen', 'Stannar inte vid STOP-skylten på väg till depån'],
  ['B6', 'Ruutulipun jälkeinen päälleajo', 'Påkörning efter målflagg (även onödigt gasande/donuts i myyntiluokat är förbjudet)'],
  ['B7', 'Liputettuun esteeseen törmääminen', 'Kör på ett flaggat hinder (ger alltid minst 1 helgs avstängning + lippumiespesti!)'],
  ['B8', 'Holtiton ajo', 'Vårdslös körning'],
  ['B9', 'Turvallisuuden laiminlyönti', 'Försummelse av säkerheten (t.ex. ta av hjälmen före STOP-skylten)'],
];
export const MARKS = [
  ['Li', 'Lisälenkki ajamatta / keila kaatunut', 'Lisälenkki ej körd eller vält kon i lisälenkki → flyttas sist av målgångna (före Vi)'],
  ['Vi', 'Vilppilähtö', 'Tjuvstart (rört bilen efter att STOP-skylten höjts) → sist av alla målgångna'],
  ['K', 'Keskeyttänyt', 'Brutit heatet (placeras under Vi och Li)'],
  ['KA', 'Kaato', 'Rullat (takrännan/vesikouru i marken → heatet bryts direkt, kräver kaatokatsastus)'],
  ['P', 'Poissa lähdöstä', 'Ej till start → automatiskt allra sist i heatet'],
];

export const DRIVERS = ['Pena Rämäkkö', 'Jorma Kaasujalka', 'Late Sivuluisu', 'Mäkelän Poika', 'Tuukka Soranen', 'Reiska Pultti',
  'Vesa Vänkäri', 'Kake Kardaani', 'Ilpo Ilmanotto', 'Seppo Sytytys', 'Hessu Hiekkala', 'Arska Akseli', 'Jere Jousi', 'Pate Pakosarja',
  'Timppa Turbonen', 'Masa Männänrengas', 'Olli Öljypohja', 'Rami Rattinen', 'Sami Sorakuoppa', 'Veikko Vaihde', 'Eki Etuveto',
  'Nipa Nokka-akseli', 'Tane Takaveto', 'Juha Jäärata', 'Aki Ahdin', 'Kimmo Kytkin'];
export const TEAMS = ['Team Sorakuoppa', 'Hitsipilli Racing', 'Peräkylän Bensa & Pulla', 'Löysä Pultti Motorsport', 'Navetta Racing',
  'Rautakanki RT', 'Team Viimeinen Erä', 'Pärinäpojat', 'Saunan Taka Racing', 'Kuraralli Team'];

export const KOMP = [
  { id: 'tavling', title: 'Tävlingsdagen & Klasserna (Sääntökirja 2026)', formula: 'alkuerä → keräilyerä → last call → semi → final (nousut)',
    body: [
      'Reglerna följer <b>Rokkiralli Ry Sääntökirja (uppdaterad 21.04.2026)</b>. Vid ankomst besiktas bilen först (om den är ny, ändrad eller saknar årets kort) och därefter anmäler man sig på tävlingskontoret senast när förarmötet (kuljettajakokous) börjar.',
      '<b>Anmälningsavgifter (Osallistumismaksut)</b>: Vetari, Kardaani och Super kostar <b>60 €/dag</b> (kör man både Vetari och Kardaani samma helg är paketpriset <b>100 €</b>). Lady, Senior och Super Senior kostar <b>40 €/dag</b>. Junior Rock kostar <b>0 €</b> säsongen 2026 eftersom Rokkiralli ry betalar avgiften! (Efteranmälan +20 € kontant). Går bilen sönder före ditt första heat (innan startljusen tänds) får du ett tillgodokvitto (<b>hyvityskuitti</b>).',
      '<b>Alkueriens startordning</b> bestäms av aktuell poängställning i serien så att serieledaren får sista spåret, medan nybörjare (ensikertalaiset) står i främre ledet och väljer ruta först.',
      '<b>Startuppställning & varvtal</b>: I <b>Vetari</b> och <b>Kardaani</b> sker starten från <b>två led</b> (ca 7 m mellan främre och bakre linjen) och minimivarvtalet är <b>2 varv utan lisälenkki</b>. I <b>Super, Junior, Lady, Senior och Super Senior</b> sker starten från <b>ett led</b>, minimivarvtalet är <b>3 varv</b> och <b>lisälenkki ska köras</b>!',
      '<b>Nousuaika</b>: Vid avancemang (nousu) mellan finaler har föraren <b>5 minuters mektid</b> på sin egen depåplats, räknat från att föraren passerat STOP-märket.'
    ] },
  { id: 'klasser', title: 'Klassreglerna i detalj', formula: 'Vetari · Kardaani · Super · Junior · Lady · Senior · Super Senior',
    body: [
      '<b>Vetari Rock</b> (etuveto, 18+ år) & <b>Kardaani Rock</b> (takaveto, 18+ år): Trimningsgraden är fri, men <b>turbo och lustgas (ilokaasu) är förbjudna</b>! Max tjänstevikt enligt regbevis är 1 800 kg. <b>Lukkoperä (diffspärr/svetsad diff) är endast tillåten på bakhjulsdrivna bilar</b>! Däcken måste vara gatgodkända på sommaren (däckskärning förbjuden) och rallydubbdäck på vintern (ruusu- och sorvinastat förbjudna). Alla semifinal- och finalbilar har <b>myyntivelvoite (850 €)</b>.',
      '<b>Super Rock</b> (18+ år): Klassen för de starkaste bilarna. Här är <b>turbo tillåtet</b> (lustgas förbjudet), bilen har <b>ingen viktgräns</b>, <b>lukkoperä är tillåten även på framhjulsdrivna bilar</b>, och <b>rallydäck samt slicks är tillåtna</b> (däckvärmare förbjudna). Bilen måste vara representativ (edustuskelpoinen/siisti), ha <b>Super-luokan kaaret</b>, <b>6-punktsbälte</b>, <b>sidospeglar på båda sidor</b> och bokstaven <b>S</b> framför startnumret. Sidokontakt är förbjuden (A3) och bilarna har <b>ingen myyntivelvoite</b>.',
      '<b>Junior Rock</b> (15–18 år): Både fram- och bakhjulsdrivna bilar (ingen turbo). Debutanter gör skriftligt prov och körprov. Sidospeglar på båda sidor, bokstaven <b>J</b> framför numret, <b>total kontaktförbud (A3)</b>. A- och B-finalbilar säljs för 850 €.',
      '<b>Lady Rock</b> (18+ år): Fram- eller bakhjulsdrivna bilar (ingen turbo), bokstaven <b>L</b> framför numret. Sidokontakt i samma riktning framför bakhjulet är tillåten. A–C-finalbilar säljs för 850 €.',
      '<b>Senior Rock</b> & <b>Super Senior Rock</b> (50+ år, 6–18 förare): Senior körs med Vetari/Kardaani-bilar (A-finalbilar säljs för 850 €) och Super Senior med Super-bilar (ingen myyntivelvoite).'
    ] },
  { id: 'kaaret', title: 'Turvakaaret (Störtbur) & Besiktning', formula: 'Taivutetut ≥ 42×2,5 mm · Hitsatut ≥ 48×2,5 mm · 100 % svets',
    body: [
      '<b>Rördimensioner</b>: Med bockade böjar (taivutetut mutkat) minst <b>Ø42×2,5 mm</b>; med svetsade böjar (hitsatut mutkat) minst <b>Ø48×2,5 mm</b>. Alla skarvar ska svetsas med 100 % fog (flussfylld tråd rekommenderas ej).',
      '<b>Ritningens punkter (1–11)</b>: (1) Tvärrör nere i huvudbågen bakom stolen · (2) Bakåtsträvor · (3) Frambågar längs A-stolparna ner i golvet · (4) Tvärrör vid vindrutans överkant · (5) Längsgående takrör i sidorna · (6) <b>Två dörrsträvor i förardörren</b> (kryss eller två separata rör, obligatoriskt i alla klasser sedan 2/2024!) samt dörrsträva i passagerardörren · (7) Längsgående takrör i mitten (i Super med svetsade böjar krävs <b>takkryss / kattoristikko</b>) · (8) Diagonalstag från förarhörnet · (9) Fäst i karossens stomme minst 50 mm på 4 ställen i överkant (i Super på <b>8 ställen</b> i stolparna!) · (10) Max 70 mm mellan förarstolpe och kaross (annars plåt/extrastolpe); max 100 mm till taket · (11) Golvplattor minst <b>200×200×3 mm</b> med ≥50 % svetsfog (och i Super med svetsade böjar hörntrianglar av rör/plåt).',
      '<b>Förardörr & rutor</b>: Förardörren får <b>inte lättas</b>! Om dörrsidan tagits bort ska minst 0,5 mm metallplåt fästas med minst 20 popnitar/borrskruvar. Sidorutan ska vara polykarbonat, folierat glas eller nät + akryl. <b>Nascar-nät</b> (fäst i burrör på ≥4 punkter bakom rattlinjen) är obligatoriskt i alla klasser. Vindruta är obligatorisk och framsidorutor får ej tonas.',
      '<b>Keulan vahvistus & Pohjapanssari</b>: Frontförstärkning (gäller ej Super) får endast sitta <b>innanför rambenens yttermått</b>: max 1 st 60×60×3 mm (eller Ø60 mm) rör + 2 vertikala möbelrör vid rambenen + 1 st max 20×50×2 mm mellan framskärmarnas överkant (ej stagat bakåt), klätt med max 1,5 mm plåt/nät. Hasplåt (pohjapanssari) måste fästas med minst <b>2 st M10-bultar</b>.',
      '<b>Farmariauton typistys & Ljudgräns</b>: På kombibilar får D-stolpen tas bort och bakänden kapas bakom hjulhusen om C-stolpen förstärks med hjälpbåge (50 % svets). Ljudgränsen är <b>max 110 dB vid 4 500 rpm</b> (50 cm höjd, 45° vinkel, 50 cm avstånd) och avgasröret måste gå bakom B-stolpen.',
      '<b>Kilpailunumerot</b>: Svart på vitt eller vitt på svart i <b>bakre sidorutorna (min 20 cm – nummer på dörren är förbjudet!)</b>, vindrutans övre kant på passagerarsidan och bakrutan (min 10 cm).'
    ] },
  { id: 'regler', title: 'Varningskoder, Flaggor & Målgångsordning', formula: 'Mål → Li → Vi → K/KA → Sanktion → P  |  3 varningar = Hylky + Lippumiespesti',
    body: [
      '<b>Start & STOP-skylt</b>: När STOP-skylten höjs från startlinjen får bilen inte röra sig åt något håll (man får inte ta "löysiä pois"). På väg in i depån efter heatet måste man alltid stanna vid STOP-skylten (annars B5). Promillegränsen på banområdet är <b>0,00 ‰</b>.',
      '<b>Målgångsordning (Maaliintulojärjestys)</b> vid förseelser i samma heat är exakt fastställd i Sääntökirja s. 14:',
      '1. <b>Felfria</b> förare i målgångsordning · 2. <b>Li</b> (missad lisälenkki eller vält kon i lisälenkki – snudda får man, men konen får inte välta!) · 3. <b>Vi</b> (tjuvstart – placeras <i>efter</i> Li eftersom tjuvstarten skedde först!) · 4. <b>K / KA</b> (brutna / rullade) · 5. <b>Sanktionerade (varning A1–B9)</b> under de brutna, i den ordning de fick sanktionen (den som fick sanktion först blir allra sist!) · 6. <b>P</b> (ej startat).',
      '__CODES__',
      '<b>Varningar, Hylky & Lippumiespesti</b>: Varningar är förarpersonliga (gäller över alla klasser) och ligger kvar tills du kör en <b>hel tävling rent (puhtaan kilpailun)</b>. Vid <b>3:e varningen</b> blir det <b>Hylky</b> (omedelbar diskning ur tävlingen, dagens poäng nollas) samt <b>1 tävlingshelgs avstängning och flaggvaktsuppdrag (lippumiespesti)</b>! Att köra på ett flaggat hinder (B7) ger direkt avstängning och lippumiespesti. Protest kostar <b>50 €</b> (återbetalas om protesten går igenom).'
    ] },
  { id: 'myynti', title: 'Autojen myyntitilaisuus (850 €) & Poängtabeller', formula: 'Bilpris 850 € · Lott (arpa) 20 € · Topp 10 prisas',
    body: [
      '<b>Myyntivelvoite (850 €)</b>: I <b>Vetari och Kardaani</b> är alla semifinalbilar till salu för <b>850 € kontant</b>. I <b>Junior</b> gäller det A–B-final, i <b>Lady</b> A–C-final och i <b>Senior</b> A-final. (Super och Super Senior har ingen myyntivelvoite). Att sabotera eller rusa motorn/göra donuts efter målflagg ger 1 års tävlingsförbud!',
      '<b>Lotteri (Arpa 20 €/st)</b>: Lotter säljs på tävlingskontoret fram till prisutdelningen. När en lott dras får vinnaren antingen <b>skydda sin egen bil (suojata oman auton)</b> eller <b>köpa en ledig försäljningspliktig bil för 850 €</b>.',
      '<b>Vad får man plocka ur bilen vid försäljning?</b> Kuppipenkki, bälten & öglebultar, Nascar-verkko, batteri (kablar ska lämnas kvar), i besiktningskortet inskrivna extravikter, spacers, separat varvräknare, besiktad extra fläkt/datalogger, ratt och däck (om man monterar andra hela, passande hjul med luft i och en ratt) samt turvatankki (om en godkänd fungerande tank monteras i stället – bilen måste vara körklar!).',
      '<b>Poängtabeller (Sääntökirja s. 17–18)</b>: I <b>Vetari & Kardaani</b> ger A-finalen <b>50–40–30–25–23–21–19–17 p</b>, B-finalen (plats 9–14) <b>15–14–13–12–11–10 p</b>, C=7, D=5, E=3, F=2, G=1 p. I <b>Super sommar & Lady</b> ger A-finalen <b>25–20–15–12–10–9 p</b>, B-finalen <b>8–7–6–5 p</b>, C=3 (och i Super D=2, E=1). I <b>Junior</b> ger A-finalen <b>25–20–15–12–10–8 p</b> och B-finalen <b>6–4–2–1 p</b>. I <b>Super vinter, Senior & Super Senior</b> ger A-finalen <b>9–6–4–3–2–1 p</b>.'
    ] },
  { id: 'bilar', title: 'Bilmodeller, Motorer & Motorbyten i Rokkiralli (Kardaani · Vetari · Super)', formula: 'BMW E36/E46 · Ford Sierra/Mondeo · Volvo 240/740/940 & 850/V70 · VW Passat B5 · Mazda 3/6 · Opel · Starlet & V8-Volvo',
    body: [
      '<b>BMW 3-serie (E36/E46), Ford Sierra/Mondeo, Volvo 240/740/940 & 850/V70 samt VW Passat B5</b> är de mest typiska bilmodellerna när man pratar om Rokkiralli. Nedan sammanfattas den teknik och de motoralternativ som förekommer i byggena och i aktuella Rokkiralliannonser:',
      '<b>Kardaani – bakhjulsdrivna bilar (takaveto)</b>:<br>• <b>BMW E36 / E46</b>: Raka sexor på <b>2,0–2,8 liter (M50 / M52)</b> samt <b>3,0 liter (M54)</b>.<br>• <b>Ford Sierra</b>: <b>2,0 OHC / Pinto</b> eller <b>2,0 DOHC</b>, samt vanliga motorbyten.<br>• <b>Volvo 240 / 740 / 940</b>: <b>2,3-liters rödblock</b>, främst <b>B23 / B230</b>.<br>• <b>Opel Kadett C / Ascona B</b>: Äldre Opel-motorer (2,0 CIH/OHC) eller utbytt teknik, exempelvis <b>Volvo B230-motor</b>.<br>• <b>VW Passat B5 / Audi A4</b>: Bland annat <b>2,8 V6 (30V)</b> i bilar som byggts om från fyrhjulsdrift (Syncro/Quattro) till bakhjulsdrift!',
      '<b>Vetari – framhjulsdrivna bilar (etuveto)</b>:<br>• <b>Volvo 850 / S70 / V70</b>: <b>2,4–2,5-liters femcylindriga sugmotorer</b>, bland annat <b>140 hk (10V)</b> och <b>170 hk (20V B5254S)</b>.<br>• <b>Ford Mondeo</b>: <b>2,0 fyrcylindrig</b>, <b>2,5 V6</b> och <b>ST220:s 3,0 V6</b>.<br>• <b>VW Passat B5</b>: <b>1,8 20V</b> (5 ventiler/cyl) och <b>2,8 V6</b>.<br>• <b>Mazda 3 / Mazda 6</b>: <b>2,0</b> och <b>2,3-liters fyrcylindriga MZR-motorer</b> (Mazda 3 2,0 bekräftad i Rokkiralliannonser).<br>• <b>Volvo S40 / V40</b>: Fyrcylindriga sugmotorer, exempelvis <b>1,8</b> och <b>2,0 liter</b> (bekräftad i annonser).<br>• <b>Opel Astra / Vectra</b>: <b>2,0 16V</b> och <b>2,5 V6</b>.',
      '<b>Super – blandad teknik & motorbyten (Tekniikanvaihto)</b>:<br>I Super-luokka säger karossmodellen ganska lite om motorn eftersom motor- och drivlinebyten är vanliga. Där förekommer exempelvis <b>BMW, Ford Escort, Toyota Starlet, Opel Ascona och Volvo</b> med utbytt teknik – bland annat rapporteras både <b>V8-Volvo</b> och <b>Starlet</b> under säsongen 2026, samt en <b>Super-Ascona med Volvo-motor och BMW-växellåda</b>!'
    ] },
  { id: 'banor', title: 'Banorna: Tammisaari, Rantasalmi, Pihtipudas, Pieksämäki, Kouvola, Akaa, Joutsa & Hyvinkää', formula: 'Grabbskog 800 m · Rantasalmi 950 m · Pihtipudas 920 m · Kouvola 1 060 m · Akaa 1 km · Joutsa 900 m · Hyvinkää 1 450 m',
    body: [
      '<b>Tammisaari – Grabbskogin Rata (Tenholantie 416, 10620 Tammisaari, E-TMK/UA)</b>: Banlängd ca 800 m i moturs varvriktning. Från startlinjen på östra rakan går banan norrut runt norra kurvan och västerut längs norra bågen i svag uppförsbacke, nedför västra sidan genom den asfalterade nedre vänstra kurvan och vidare nedför den långa södra rakan till den asfalterade södra hårnålen. Därifrån bär det uppför mot spiralen: huvudspåret går runt den yttre slingan medan lisälenkkin tar den inre hårnålen, och båda kommer ut i S-kurvan som går nedför tillbaka till målet. Startformationsområdet ligger bredvid banan vid startlinjen mellan banan och depån, och utkörningen tar av i norra kurvan förbi funktionären som visar straffen.',
      '<b>Rantasalmi – Rantasalmen Urheiluautoilijat Ry (Joroistentie 314, 58900 Rantasalmi)</b>: Banlängd strax under en kilometer (~950 m), smalaste stället <b>12 m</b> och bredaste stället <b>22 m</b>! Startområdet (<b>L</b>) är belagt med <b>asfalt</b> som övergår i grus precis före domartornet (tuomaritorni) och mållinjen (<b>M</b>). Ett heat om 2 varv innehåller <b>235 meter asfalt (kestopäällyste)</b> tack vare startområdet och den tekniska 12 m breda <b>asfalt-S-kurvan mellan post 5 och 6</b>. På övre rakan mellan den 22 m breda östra kurvan (post 2) och post 4 viker <b>Sakkolenkki</b> av i en djup U-slinga runt post 3.',
      '<b>Pihtipudas (Haapavuorentie 145, 44800 Pihtipudas)</b>: Klassisk bana där JM Naisten SM 1994 och JM SM Liigafinaali 2002 körts. Banlängden är <b>920 m</b>, varav <b>ca 20 % är belagt med asfalt</b> (den breda startplattan <b>lähtölaatta</b> som rymmer <b>7 bilar i bredd</b> samt ett par av hårnålskurvorna). Depån (varikko) har gräsyta (nurmipintainen) och banan har lätta höjdskillnader.',
      '<b>Pieksämäki – Paltasen autourheilukeskus (Järvisuomentie 2000, 76100 Pieksämäki)</b>: Byggd 1977, uppdaterad 1986 och förnyad 2017. Starten rymmer hela <b>8 bilar i bredd</b> och banbredden varierar mellan <b>18 m och 12 m</b> med <b>7 domar-/flaggposter (ratatuomaripisteitä)</b>. På sommaren är underlaget blandat grus/asfalt (sora/asfaltti); på vintern körs <b>exakt samma bana på snö och is (lumi/jää)</b>!',
      '<b>Kouvola – Tykkimäen Moottorirata (Tehontie 51, 45200 Kouvola)</b>: Byggd 1979, Rokkiralli sedan år 2000. Banlängd <b>1 060 m</b>, bredd <b>12–18 m</b>, höjdskillnad <b>20 m</b> och underlag <b>47 % grus (sora) / 53 % asfalt</b>! Banan körs medurs: från startlinjen österut längs den asfalterade norra rakan, söderut längs östra grussträckan (först nedför, sedan uppför), västerut längs södra rakan runt den asfalterade sydvästra hårnålen, österut på mellanrakan och runt den tekniska inre slingan där sakkolenkkin tar en genväg norr om slingan, och sist uppför västra rakan till målet. Startformationsområdet ligger vid nordvästra hörnet med en formationsfil från depån längs västra rakan, och utkörningen går från nordöstra hörnet längs norra vägen tillbaka till depån.',
      '<b>Daytona Circuit Akaa (Syrjäintie 21, 37800 Akaa)</b>: Banlängd <b>ca 1 km (1 000 m)</b> med <b>100 % asfalt</b> och en bredd som varierar mellan <b>8 m och 16 m</b>!',
      '<b>Joutsa – JoSeMoRan Moottorirata (Röksäntie 169)</b>: Banlängd <b>800–1 000 m (900 m)</b>, jämn bredd <b>12 m</b> och underlag <b>60 % asfalt / 40 % grus (sora)</b>. Starten (<b>Lähtö</b> med <i>Lähdön järjestely</i> framför <b>Varikko</b>) leder ut på östra rakan förbi <b>Maali (post 6)</b> och <b>Tuomaristo</b> upp till den röda <b>Sakkolenkki</b> före <b>post 1</b>, vidare runt nordvästkurvan (<b>post 2</b>), mellersta rakan (<b>post 3</b>) och sydvästra slingan (<b>post 4 & 5</b>).',
      '<b>Hyvinkää – Hyvinkään Vauhtipuisto (Rata D, Hikiäntie 1508, 05801 Hyvinkää)</b>: Banlängd <b>1 450 m</b> med <b>42 % asfalt / 58 % grus</b>. Banan körs moturs från startlinjen: asfaltdiagonalen upp mot norra hörnet, grusrakan västerut i svag uppförsbacke, nedför västra sidan och runt södra slingan, upp genom innerslingan där lisälenkkin går runt norr om toppen, ner längs innerdiagonalen och runt östra asfalthårnålen tillbaka till målet. Startformationsområdet ligger vid startlinjen mellan banan och depån, och utkörningen tar av i norra hörnet förbi funktionären som visar straffen.'
    ] },
  { id: 'kghk', title: 'Vikt per hästkraft', formula: 'kg/hk = m / P',
    body: ['Det viktigaste talet på en rokkibil. Accelerationen bestäms av drivkraft delat med massa, så 10 kg mindre är lika mycket värt som ungefär 1 % mer effekt på en 1 000 kg-bil.',
      'Under 5 kg/hk räknas som bra, 5–7 som godkänt och över 7 som tungt.',
      'Kom ihåg att förardörren inte får lättas enligt reglerna, men kombibilar får kapas bakom hjulhusen (farmariauton typistys)!'] },
  { id: 'moment', title: 'Moment, effekt och BMEP', formula: 'P = T · ω     BMEP = 4π·T / Vd',
    body: ['Effekten är moment gånger vinkelhastighet: P [kW] = T [Nm] · N [rpm] / 9549.',
      'BMEP (bromsat medeleffektivt tryck) gör motorer av olika storlek jämförbara. En bra sugmotor i Vetari/Kardaani ligger kring 10–12 bar, en turbomotor i Super Rock på 15–20 bar.',
      'Större slagvolym ger mer moment vid samma BMEP – därför drar en 2,5 V6 eller 2,3 kombi starkt ur kurvorna utan turbo.'] },
  { id: 'fyllnadsgrad', title: 'Fyllnadsgrad ηV', formula: 'ηV = ṁa / (ρ · Vd · N/2)',
    body: ['Hur stor del av slagvolymen som faktiskt fylls med luft varje arbetscykel. Insug, kam och avgassystem formar kurvan.',
      'En vassare kam flyttar toppen uppåt i varvtal: mer effekt på toppen, mindre moment i botten.'] },
  { id: 'turbo', title: 'Turbo och intercooler (Super Rock)', formula: 'ρi = pi / (R · Ti)',
    body: ['I Super Rock är turbo tillåtet (lustgas förbjudet). Turbon höjer insugstrycket pi, vilket ger tätare luft och högre FUELMEP.',
      'Kompressionen värmer luften: T2 = T0·(1 + (π^0,286 − 1)/ηk). Intercoolern kyler tillbaka en andel ε av temperaturhöjningen.'] },
  { id: 'lambda', title: 'Luft/bränsle-förhållandet λ', formula: 'λ = (A/F) / (A/F)s',
    body: ['λ = 1 är stökiometrisk blandning. Lite fet blandning (λ ≈ 0,9) ger mest effekt och kyler förbränningen, men en del bränsle går oförbränt ut.',
      'Lite mager blandning (λ ≈ 1,05–1,1) ger bäst verkningsgrad – men sällan snabbast heat.'] },
  { id: 'tandning', title: 'Tändläge och knack', formula: 'fTiming = 1 − 0,0005 · Δ²',
    body: ['Vid MBT (Δ = 0) ger tändläget högst moment. Varje grads avvikelse kostar kvadratiskt.',
      'Tidig tändning, hög kompression, högt laddtryck och varm laddluft ökar knackrisken. Knackmarginalen i Trimning ska vara över noll, annars tappar motorn effekt och tar skada under heatet.'] },
  { id: 'pumpforlust', title: 'Pumpförlust, friktion & 110 dB-gränsen', formula: 'BMEP = IMEPg − PMEP − FMEP',
    body: ['Av det indikerade arbetet går en del åt till att pumpa gas genom motorn (PMEP = pe − pi) och en del till friktion (FMEP).',
      'Avgasröret måste nå bakom B-stolpen och ljudnivån får vara max 110 dB vid 4 500 rpm (mätt 50 cm från utblåset i 45° vinkel på 50 cm höjd). Om avgasröret lossnar under dagen måste det fästas före nästa heat!'] },
  { id: 'kylning', title: 'Kylning', formula: 'Qkyl = HTMEP · Vd · N/2',
    body: ['Ungefär en sjättedel av bränsleenergin går till kylvattnet. Mer effekt betyder mer värme.',
      'Om kylbehovet är större än kylarens kapacitet stiger temperaturen under heatet; över 115 °C tappar motorn effekt.'] },
  { id: 'utvaxling', title: 'Utväxling', formula: 'F = T · iväxel · islut · η / r',
    body: ['Drivkraften vid hjulen är motorns moment gånger total utväxling delat med hjulradien.',
      'Kort slutväxel ger mer drivkraft men lägre fart per växel.'] },
  { id: 'drivning', title: 'Vetari mot kardaani & Lukkoperä', formula: 'Fmax = μ · Fz,driv',
    body: ['Vid acceleration flyttas vikt bakåt: en bakhjulsdrivare får mer grepp, en framhjulsdrivare mindre. Därför är bakhjulsdrift snabbast på raka.',
      'Framhjulsdrift är i stället lite snabbare i kurvorna: framhjulen drar bilen genom kurvan när man gasar och bakvagnen följer efter. Fyrhjulsdrift (bara Super) ligger mitt emellan på båda.',
      'Enligt Sääntökirja är lukkoperä (diffspärr/svetsad diff) endast tillåten på bakhjulsdrivna bilar i myyntiluokat, medan den i Super-luokka är tillåten även på framhjulsdrivna bilar!'] },
  { id: 'grepp', title: 'Grepp på grus, asfalt och is', formula: 'vmax = √(μ · g · R)',
    body: ['Högsta kurvfart bestäms av friktionstalet μ och kurvradien R. På grus är μ ≈ 0,78, på asfalt ≈ 1,02 och på is med rallydubb ≈ 0,52.',
      'På banor med blandat underlag (som Tammisaari och Rantasalmi) gäller det att utnyttja det höga greppet på asfalten (kestopäällyste) vid inbromsning och kurvtagning!'] },
];

// Däcktyper (gratis att byta). grip = friktionsfaktor, wear = slitagefaktor
export const TYRES = {
  std: { id: 'std', name: 'Standarddäck', price: 240, grip: 0.86, wear: 1.0, desc: 'Billiga standarddäck – lågt grepp.' },
  westlake: { id: 'westlake', name: 'Westlake', price: 260, grip: 1.02, wear: 1.1, desc: 'Lite sämre än CrossClimate, men mycket bättre än standarddäcken.' },
  cc: { id: 'cc', name: 'CrossClimate', price: 380, grip: 1.10, wear: 0.9, desc: 'Mycket högt grepp på alla underlag.' },
  ccplus: { id: 'ccplus', name: 'CrossClimate Plus', price: 420, grip: 1.13, wear: 0.85, desc: 'Ännu lite mer grepp och längre livslängd än CrossClimate.' },
};

// ---- Begagnade bilar: dolda fel (upptäcks efter första loppet eller vid undersökning, lagas på verkstad eller själv) ----
export const FAULTS = {
  rost: { name: 'Rost i trösklar och balkar', desc: 'Karossen är svag – bilen tar mer skada vid smällar och väger lite mer av all spackel.', fix: 420, diy: 160, diyOk: 0.7 },
  motor: { name: 'Trött motor (låg kompression)', desc: 'Slitna kolvringar och ventiler – ungefär 20 % mindre effekt och den går varmare.', fix: 650, diy: 260, diyOk: 0.6 },
  vaxel: { name: 'Sliten växellåda', desc: 'Högsta växeln hoppar ur och växlingarna är sega.', fix: 380, diy: 140, diyOk: 0.65 },
  hjul: { name: 'Böjd länkarm', desc: 'Hjulinställningen är fel – bilen drar åt ena hållet.', fix: 220, diy: 70, diyOk: 0.8 },
  kylare: { name: 'Igensatt kylare', desc: 'Kyler sämre – motorn blir varm i långa heat.', fix: 180, diy: 60, diyOk: 0.85 },
  // uppstår under loppen med extrem bilfysik
  koppling: { name: 'Sliten koppling', desc: 'Lamellen är bränd – kopplingen slirar när motorn ger mycket moment, kraften når inte hjulen.', fix: 340, diy: 120, diyOk: 0.7 },
  turbo: { name: 'Turboskada', desc: 'Lagren i turbon är slitna efter för mycket värme – laddtrycket blir lägre.', fix: 520, diy: 200, diyOk: 0.55 },
  fjadring: { name: 'Skadad fjädring', desc: 'En stötdämpare och fjäder är skadade efter en smäll eller bottning – hörnet sjunker och bilen blir orolig på gupp.', fix: 260, diy: 90, diyOk: 0.75 },
};
export const USED_ADS = ['Säljs i befintligt skick. Startar och går.', 'Bra bil, lite rost men inget farligt.', 'Har stått ett tag, nybesiktad 2019.', 'Ägd av pensionär, bara kört till kyrkan.', 'Byte mot moped kan diskuteras.', 'Gick bra förra säsongen, säljs pga flytt.', 'Motorn renoverad (enligt förra ägaren).', 'Snabb affär = bra pris!'];
export const USED_ADS_BUILT = ['Färdig rokkiauto med bur och kortti, inget trimmat.', 'Klar för start, besiktad inför förra säsongen.', 'Rensad och burad, originalmotor. Bara att köra.', 'Byggd av min bror, han har slutat tävla.'];
export const USED_ADS_TRIM = ['Trimmad för rokkiralli, går som tåget.', 'Massor av delar i, kvittona finns kvar (någonstans).', 'Vann två heat förra säsongen, säljs pga nytt projekt.', 'Allt gjort på motorn, bara att sätta sig och köra.'];
export const USED_SELLERS = ['Pena från Joutsa', 'Bilfirma Mäkinen', 'Raili, 78 år', 'Tuning-Tero', 'Ojalan Auto', 'Kalle i Kuopio', 'Romu-Ripa', 'Jussin Pajat'];

// ---- Sponsorer: betalar per tävling och en bonus om målet klaras ----
export const SPONSORS = [
  { id: 'konepaja', name: 'Kiviniemen Konepaja', base: 120, bonus: 450, goal: 'top3', text: 'Sluta topp 3 i tävlingen' },
  { id: 'lakka', name: 'Lahden Lakka & Lack', base: 90, bonus: 380, goal: 'clean', text: 'Kör utan att skadan någon gång går över 25 %' },
  { id: 'teboil', name: 'Turbo-Teboil', base: 140, bonus: 300, goal: 'heatwin', text: 'Vinn minst ett heat' },
  { id: 'rengas', name: 'Rengas-Rauno', base: 100, bonus: 420, goal: 'beat', text: 'Placera dig före sponsorns rival' },
  { id: 'sauna', name: 'Saunamaailma Oy', base: 160, bonus: 600, goal: 'final', text: 'Kör A-finalen' },
  { id: 'grilli', name: 'Grilli-Kioski Nakki', base: 70, bonus: 250, goal: 'finish', text: 'Gå i mål i alla dina heat' },
];
