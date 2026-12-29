// Event: tidsbegränsade teman som följer kalendern (finsk tid) – jul, nyår, sportlov, påsk, vappen, midsommar …
// Här finns bara data och datum (inget DOM, körs också i självtestet). Menyn: js/ui/handelse.js · tema och partiklar: js/theme.js ·
// dekor och föremål på banan: js/event3d.js · affischer: assets/loading/ev/ (tools/event/affischer.py).
// Lägga till ett event: en rad i EVENTS (datum, färger, banor, föremål, uppdrag), en lack i PAINTS (js/data.js) med samma ev-id,
// en dekor i js/event3d.js och två affischer.
const DAY = 864e5, D = (y, m, d) => Date.UTC(y, m - 1, d), wd = t => (new Date(t).getUTCDay() + 6) % 7; // 0 = måndag
export const iso = t => new Date(t).toISOString().slice(0, 10);
// påskdagen (gregoriansk kalender, Meeus/Jones/Butcher)
export function easter(y) { const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = b >> 2, e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = c >> 2, k = c % 4,
  l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114; return D(y, Math.floor(n / 31), n % 31 + 1); }
// måndagen i ISO-vecka w
export function isoMonday(y, w) { const j4 = D(y, 1, 4); return j4 - wd(j4) * DAY + (w - 1) * 7 * DAY; }
export function isoWeek(t) { const th = t + (3 - wd(t)) * DAY, y = new Date(th).getUTCFullYear(); return 1 + Math.round((th - wd(th) * DAY + 0 - isoMonday(y, 1)) / (7 * DAY)); }
const satFrom = (y, m, d) => { let t = D(y, m, d); while (wd(t) !== 5) t += DAY; return t; }; // första lördagen från och med datumet

// range(år) → [första dagen, sista dagen] (UTC-midnatt). c = färger: hi (knappar, siffror), a/b (toningar). fx = partiklar i menyn.
// goal = uppdrag: [typ, antal] – items (samla), wins, races, days, clean (vinn med < 10 % skador), gold (guldföremålet), podium
export const EVENTS = [
  { id: 'nyar', ico: '🎆', name: 'Nyårssmällen', kick: 'NYÅRSEVENT', range: y => [D(y, 12, 28), D(y + 1, 1, 6)], c: { hi: '#ffd76a', a: '#3a2390', b: '#0a0f2e' }, fx: 'fyrverkeri',
    text: 'Kör in det nya året under fyrverkerierna. Samla raketer på isen mitt i natten – guldraketen är värd tio vanliga.',
    item: ['raket', 'raketer', '🚀'], gold: 'Guldraketen', tracks: ['rantasalmi-is', 'heinola-is', 'pieksamaki-is', 'vilppula-is'], wx: ['sol', 'sol', 'sno'], tod: ['natt'], paint: 'ev_nyar', title: 'Nyårskung', goal: [['items', 80], ['wins', 2], ['days', 3]] },
  { id: 'sport', ico: '⛷️', name: 'Sportlovscupen', kick: 'SPORTLOV', range: y => [isoMonday(y, 8), isoMonday(y, 10) + 6 * DAY], c: { hi: '#86d8ff', a: '#0f5f9c', b: '#0d2f49' }, fx: 'sno',
    text: 'Tre veckor, tre isbanor: vecka 8, 9 och 10 har varsin bana. Samla snöflingor, håll bilen på isen och kör alla tre.',
    item: ['snöflinga', 'snöflingor', '❄️'], gold: 'Guldflingan', weeks: { 8: 'tammisaari-is', 9: 'pieksamaki-is', 10: 'pihtipudas-is' }, tracks: ['tammisaari-is', 'pieksamaki-is', 'pihtipudas-is'], wx: ['sno', 'sol', 'mulet', 'sol'], tod: ['dag', 'morgon', 'kvall'], paint: 'ev_sport', title: 'Iskung', goal: [['items', 150], ['weeks', 3], ['podium', 6]] },
  { id: 'pask', ico: '🐣', name: 'Påskäggsjakten', kick: 'PÅSKEVENT', range: y => [easter(y) - 7 * DAY, easter(y) + DAY], c: { hi: '#ffe14a', a: '#7a45b8', b: '#2f5a2c' }, fx: 'fjadrar',
    text: 'Påskharen har kört runt banan och tappat ägg överallt. Hitta guldägget – det ligger på en ny plats varje lopp.',
    item: ['påskägg', 'påskägg', '🥚'], gold: 'Guldägget', tracks: ['tammisaari', 'joutsa', 'vilppula', 'heinola'], wx: ['sol', 'mulet', 'sol'], tod: ['morgon', 'dag'], paint: 'ev_pask', title: 'Äggjägare', goal: [['items', 100], ['gold', 3], ['days', 3]] },
  { id: 'vapp', ico: '🎈', name: 'Vappkarnevalen', kick: 'VAPPEN', range: y => [D(y, 4, 28), D(y, 5, 3)], c: { hi: '#ff9ad6', a: '#b3247c', b: '#17588a' }, fx: 'konfetti',
    text: 'Serpentiner, ballonger och full gas. Kör genom ballongerna så smäller det.',
    item: ['ballong', 'ballonger', '🎈'], gold: 'Guldballongen', tracks: ['hyvinkaa', 'virtasalmi', 'akaa', 'kouvola'], wx: ['sol', 'mulet', 'sol'], tod: ['dag', 'kvall'], paint: 'ev_vapp', title: 'Karnevalskung', goal: [['items', 80], ['wins', 2], ['races', 6]] },
  { id: 'midsommar', ico: '🌼', name: 'Midsommarnatten', kick: 'MIDSOMMAR', range: y => { const s = satFrom(y, 6, 20); return [s - 6 * DAY, s + DAY]; }, c: { hi: '#ffe27a', a: '#2f7d3b', b: '#7d4b12' }, fx: 'blommor',
    text: 'Natten då solen inte går ner. Kör i kvällsljuset förbi midsommarstången och kokkon, och plocka blommor till kransen.',
    item: ['blomma', 'blommor', '🌼'], gold: 'Guldblomman', tracks: ['karstula', 'rantasalmi', 'joutsa', 'tammisaari'], wx: ['sol'], tod: ['kvall', 'morgon'], paint: 'ev_midsommar', title: 'Midsommarkung', goal: [['items', 90], ['podium', 3], ['days', 3]] },
  { id: 'sommar', ico: '🍦', name: 'Sommarturnén', kick: 'SOMMAREVENT', range: y => [D(y, 7, 3), D(y, 8, 1)], c: { hi: '#ffb52e', a: '#c8481b', b: '#10607c' }, fx: 'sol',
    text: 'En månad på turné: ny bana varje dag, damm och högsommar. Glassen smälter – plocka den i farten.',
    item: ['glass', 'glassar', '🍦'], gold: 'Guldglassen', tracks: ['pihtipudas', 'vilppula', 'kouvola', 'hyvinkaa', 'heinola', 'karstula', 'akaa', 'pieksamaki'], wx: ['sol', 'sol', 'sol', 'mulet', 'regn'], tod: ['dag', 'dag', 'kvall'], paint: 'ev_sommar', title: 'Turnéräv', goal: [['items', 250], ['days', 8], ['wins', 5]] },
  { id: 'forneld', ico: '🔥', name: 'Forneldarnas natt', kick: 'FORNELDARNA', range: y => { const s = satFrom(y, 8, 25); return [s - 5 * DAY, s + DAY]; }, c: { hi: '#ff9a48', a: '#8c2a10', b: '#0b2138' }, fx: 'glod',
    text: 'Längs kusten tänds eldarna när sommaren tar slut. Kör mellan brasorna i mörkret och samla facklor.',
    item: ['fackla', 'facklor', '🔥'], gold: 'Guldfacklan', tracks: ['tammisaari', 'rantasalmi', 'virtasalmi'], wx: ['sol'], tod: ['natt', 'skymning'], paint: 'ev_forneld', title: 'Eldvakt', goal: [['items', 80], ['clean', 2], ['days', 3]] },
  { id: 'halloween', ico: '🎃', name: 'Spökracet', kick: 'HALLOWEEN', range: y => [D(y, 10, 24), D(y, 11, 2)], c: { hi: '#ff962e', a: '#5b2a90', b: '#170d22' }, fx: 'fladder',
    text: 'Dimma, månsken och något som rör sig mellan träden. Samla pumpor – och titta inte för länge i backspegeln.',
    item: ['pumpa', 'pumpor', '🎃'], gold: 'Guldpumpan', tracks: ['kouvola', 'pieksamaki', 'vilppula', 'karstula'], wx: ['dimma', 'sol', 'dimma'], tod: ['natt'], paint: 'ev_halloween', title: 'Spökförare', goal: [['items', 100], ['gold', 3], ['wins', 3]] },
  { id: 'sjalvst', ico: '🕯️', name: 'Självständighetsracet', kick: 'SJÄLVSTÄNDIGHETSDAGEN', range: y => [D(y, 12, 1), D(y, 12, 6)], c: { hi: '#b9d6ff', a: '#1a4fa6', b: '#0c1a33' }, fx: 'sno',
    text: 'Blåvita flaggor och ljus längs banan till självständighetsdagen den 6 december.',
    item: ['ljus', 'ljus', '🕯️'], gold: 'Guldljuset', tracks: ['rantasalmi-is', 'karstula-is', 'joutsa-is'], wx: ['sol', 'sno'], tod: ['natt', 'skymning'], paint: 'ev_sjalvst', title: 'Blåvit förare', goal: [['items', 60], ['races', 6], ['days', 2]] },
  { id: 'jul', ico: '🎄', name: 'Julrallyt', kick: 'JULEVENT', range: y => [D(y, 12, 13), D(y, 12, 27)], c: { hi: '#ffcf5a', a: '#a81f2b', b: '#123a24' }, fx: 'sno',
    text: 'Tomten har tappat klapparna ute på isen. Samla så många du hinner innan motståndarna kör dem platta.',
    item: ['julklapp', 'julklappar', '🎁'], gold: 'Guldklappen', tracks: ['karstula-is', 'vilppula-is', 'tammisaari-is', 'joutsa-is'], wx: ['sno', 'sol', 'sno'], tod: ['natt', 'kvall', 'morgon'], paint: 'ev_jul', title: 'Tomtens favorit', goal: [['items', 100], ['wins', 3], ['days', 4]] },
];
export const byEv = id => EVENTS.find(e => e.id === id) || null;

// dagens datum i Finland som UTC-midnatt
export const finDay = (now = Date.now()) => { let s; try { s = new Date(now).toLocaleDateString('sv-SE', { timeZone: 'Europe/Helsinki' }); } catch (e) { s = iso(now); } return Date.parse(s + 'T00:00:00Z'); };
// alla tillfällen runt en dag: { ev, from, to, key } – key är eventets id + året det börjar
const occ = (ev, y) => { const [from, to] = ev.range(y); return { ev, from, to, key: ev.id + '-' + y }; };
export function occAt(day = finDay()) { const y = new Date(day).getUTCFullYear(), L = [];
  for (const ev of EVENTS) for (const k of [y - 1, y]) { const o = occ(ev, k); if (day >= o.from && day <= o.to) L.push(o); }
  return L.sort((a, b) => b.from - a.from)[0] || null; } // överlappar två event gäller det som började senast
// kommande event (det som pågår räknas inte), närmast först
export function upcoming(day = finDay(), n = 10) { const y = new Date(day).getUTCFullYear(), L = [];
  for (const ev of EVENTS) { const o = [occ(ev, y), occ(ev, y + 1)].find(q => q.from > day); if (o) L.push(o); }
  return L.sort((a, b) => a.from - b.from).slice(0, n); }

const h32 = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; return h >>> 0; };
// dagens bana, väder och ljus: samma för alla spelare. Sportlovet har en bana per vecka.
export function dayPlan(o, day = finDay()) { const e = o.ev, n = Math.round((day - o.from) / DAY), pick = (a, k) => a[h32(o.key + '|' + k + '|' + n) % a.length], wk = e.weeks ? isoWeek(day) : 0;
  return { track: e.weeks?.[wk] || e.tracks[((n % e.tracks.length) + e.tracks.length) % e.tracks.length], weather: pick(e.wx, 'wx'), tod: pick(e.tod, 'tod'), week: wk, n }; }

// poäng: föremål, guldföremål och placering. Dagens första lopp räknas dubbelt.
export const PT = { item: 5, gold: 50, place: [60, 45, 35, 25, 15, 10, 5, 5], goal: 100 };
// belöningarna finns bara i eventen: färgad däckrök, neonljus under bilen, lack och titel (pengar tjänar man i karriären och säsongen)
export const TIERS = [[150, 'rok'], [450, 'neon'], [900, 'paint'], [1500, 'title']];
export const racePts = r => (r.items || 0) * PT.item + (r.gold ? PT.gold : 0) + (r.solo || !r.finished ? 0 : PT.place[(r.pos || 8) - 1] || 0);

// framsteg för ett tillfälle: ny post i P (S.evt[key]) uppdateras med ett lopp. Returnerar vad loppet gav.
export const freshProg = () => ({ pts: 0, items: 0, gold: 0, races: 0, wins: 0, podium: 0, clean: 0, days: [], weeks: [], tiers: 0, goals: [] });
export const goalVal = (P, t) => Array.isArray(P[t]) ? P[t].length : P[t] || 0;
export function addRace(o, P, r, day = finDay()) { const d = iso(day), first = !P.days.includes(d), base = racePts(r), out = { base, dbl: first && base > 0, pts: 0, goals: [], tiers: [] };
  P.items += r.items || 0; P.gold += r.gold ? 1 : 0;
  if (r.finished || r.items) { P.races++; if (first) P.days.push(d); const w = isoWeek(day); if (o.ev.weeks?.[w] && !P.weeks.includes(w)) P.weeks.push(w); }
  if (r.finished && !r.solo) { if (r.pos === 1) { P.wins++; if ((r.dmg || 0) < 10) P.clean++; } if (r.pos <= 3) P.podium++; }
  out.pts = base * (out.dbl ? 2 : 1); P.pts += out.pts;
  o.ev.goal.forEach(([t, n], i) => { if (!P.goals.includes(i) && goalVal(P, t) >= n) { P.goals.push(i); P.pts += PT.goal; out.goals.push(i); } });
  while (P.tiers < TIERS.length && P.pts >= TIERS[P.tiers][0]) out.tiers.push(P.tiers++);
  return out; }
