// Säsongens tidräkning och kalender (utan DOM, testas i tests/selftest.mjs). Vyerna ligger i js/ui/sasong.js.
// En vecka i verkligheten = ett år i spelet. Säsongen börjar måndag 00:00 och slutar söndag 23:59 (finsk tid).
import { TRACKS } from './data.js';
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const DAY = 864e5;
export const DAYS = ['Måndag', 'Tisdag', 'Onsdag', 'Torsdag', 'Fredag', 'Lördag', 'Söndag'];
const EPOCH = Date.UTC(2026, 11, 7), YEAR0 = 2026; // måndagen 7.12.2026 = säsongen (året) 2026, varje vecka efter det ett år till
export const PRIZES = { super: [10000, 5000, 1000], other: [1000, 500, 100] };
export const prizeFor = (cls, pos) => (cls === 'super' ? PRIZES.super : PRIZES.other)[pos - 1] || 0;

// finsk tid just nu: år, månad, dag, timme, minut
function hki(d = new Date()) {
  try { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Helsinki', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map(x => [x.type, x.value]));
    return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute }; } catch (e) { return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate(), h: d.getHours(), mi: d.getMinutes() }; }
}
// veckans säsong: id = måndagens datum, dag 0–6 (måndag–söndag), år i spelet, veckonummer, tid kvar, klockan (h, mi)
export function seasonNow(d = new Date()) {
  const t = hki(d), u = Date.UTC(t.y, t.m - 1, t.d), dow = (new Date(u).getUTCDay() + 6) % 7, mon = u - dow * DAY, id = new Date(mon).toISOString().slice(0, 10);
  const th = new Date(mon + 3 * DAY), j4 = Date.UTC(th.getUTCFullYear(), 0, 4), week = 1 + Math.round(((th - j4) / DAY - 3 + ((new Date(j4).getUTCDay() + 6) % 7)) / 7);
  const left = (7 - dow) * 1440 - (t.h * 60 + t.mi); // minuter kvar till måndag 00:00
  return { id, day: dow, year: YEAR0 + Math.round((mon - EPOCH) / (7 * DAY)), week, left, winter: dow >= 5, h: t.h, mi: t.mi };
}
export const seasonYear = id => YEAR0 + Math.round((Date.parse(id + 'T00:00:00Z') - EPOCH) / (7 * DAY));
export const fmtLeft = m => m >= 1440 ? `${Math.floor(m / 1440)} d ${Math.floor(m % 1440 / 60)} h` : `${Math.floor(m / 60)} h ${m % 60} min`;
// datumet för en dag i säsongen (d.m.åååå, som på eräkaaviot)
export const dayDate = (id, day) => { const x = new Date(Date.parse(id + 'T00:00:00Z') + day * DAY); return `${x.getUTCDate()}.${x.getUTCMonth() + 1}.${x.getUTCFullYear()}`; };

// Varje dag är en tävlingshelg på samma bana: lördagstävlingen körs 12:00–17:59 och söndagstävlingen 18:00–23:59 (finsk tid).
// Klasserna lottas per dag: Super körs båda dagarna, de sex andra klasserna delas tre och tre på lördag och söndag –
// Vetari och Kardaani hamnar alltid på olika dagar.
export const SESS = { L: { name: 'Lördag', fi: 'lauantai', from: 12, to: 18 }, S: { name: 'Söndag', fi: 'sunnuntai', from: 18, to: 24 } };
const SPLIT = ['vetari', 'kardaani', 'junior', 'lady', 'senior', 'supersenior'];
// veckans kalender räknas fram ur säsongens id – samma för alla spelare utan server; en ny bana (since) är med först från veckan efter
export function seasonCal(id) {
  const r = mulberry(hash('rokkikraft-sasong-' + id)), sh = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const ok = t => !t.since || t.since <= id, summer = sh(TRACKS.filter(t => t.surface !== 'is' && ok(t)).map(t => t.id)), winter = sh(TRACKS.filter(t => t.surface === 'is' && ok(t)).map(t => t.id)), pick = a => a[Math.floor(r() * a.length)];
  const R = [];
  for (let d = 0; d < 7; d++) {
    const win = d >= 5, track = win ? winter[(d - 5) % winter.length] : summer[d % summer.length], cls = sh(SPLIT);
    { const v = cls.indexOf('vetari'), k = cls.indexOf('kardaani'); if ((v < 3) === (k < 3)) { const j = k < 3 ? 3 : 0; [cls[k], cls[j]] = [cls[j], cls[k]]; } } // Vetari och Kardaani aldrig samma dag: den ena lördag, den andra söndag
    for (const k of ['L', 'S']) R.push({ id: `r${d + 1}${k.toLowerCase()}`, day: d, kind: k, track, winter: win,
      classes: ['super', ...(k === 'L' ? cls.slice(0, 3) : cls.slice(3))],
      weather: win ? pick(['sol', 'sno', 'mulet']) : pick(['sol', 'sol', 'sol', 'mulet', 'mulet', 'regn', 'regn', 'dimma']),
      tod: k === 'L' ? pick(['dag', 'dag', 'morgon']) : pick(['dag', 'kvall', 'kvall', 'skymning']) });
  }
  return R;
}
// antal tävlingar i veckan där klassen körs (Super: 14, övriga: 7)
export const clsRounds = (id, cls) => seasonCal(id).filter(r => r.classes.includes(cls)).length;
export const roundName = (rd, year) => `Säsongen ${year} · ${DAYS[rd.day].toLowerCase()} · ${SESS[rd.kind].name.toLowerCase()}stävlingen`;
// öppen bara under sin tid: lördag 12:00–17:59 och söndag 18:00–23:59 samma dag (now = seasonNow())
export const roundOpen = (rd, now) => now.day === rd.day && now.h >= SESS[rd.kind].from && now.h < SESS[rd.kind].to;
// stängd för gott (resultaten kan jämföras): veckan är slut, dagen har passerat eller lördagens tid är ute
export const roundClosed = (rd, now, id) => now.id !== id || now.day > rd.day || (now.day === rd.day && now.h >= SESS[rd.kind].to);
export const sesKey = (id, round) => `${id}-${round}`;
