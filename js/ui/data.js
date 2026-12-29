// Data: tävlingsdagens eräkaavio i samma form som arrangörernas kalkylark (t.ex. "Akaa lauantai 3.10.2026").
// Varje klass har sin färg. Varje heat är en ruta: heatnummer och bokstav överst, startordningen till vänster, resultatet
// till höger och straffkoden bredvid. Säsongens Data visar alla förares tävlingsdagar i lördags- eller söndagstävlingen
// (SessionBoard i js/net.js) och dagens resultat där pokalerna delas ut: placering först, sedan snabbaste totaltid.
import { TRACKS, CLASSES, bilNamn } from '../data.js';
import { S } from '../state.js';
import { U, esc, toast } from './core.js';
import { fmtTime } from '../race.js';
import { trophyPlaces } from '../net.js';
import { seasonCal, seasonNow, seasonYear, roundClosed, SESS, dayDate, DAYS } from '../season.js';
import { dayEntry, sesBoard } from './sasong.js';
import { kid } from '../identity.js';
import { render } from '../ui.js';

const COL = { super: '#ffe599', lady: '#f58fb1', junior: '#ecff57', vetari: '#a4c2f4', kardaani: '#b4a7d6', senior: '#b6d7a8', supersenior: '#e6b8af' };
const RND = { alku: 'alkuerät', kerailu: 'keräilyerät', lastcall: 'Last Call', semi: 'semit', final: 'finaalit' };
const tname = id => (TRACKS.find(t => t.id === id)?.name || id || '').split(/\s[–-]\s/)[0];
const short = c => (CLASSES[c] || c).replace(' Rock', '');
const klo = t => { if (!t) return ''; try { return new Intl.DateTimeFormat('fi-FI', { timeZone: 'Europe/Helsinki', hour: '2-digit', minute: '2-digit' }).format(new Date(t)).replace('.', ':'); } catch (e) { return ''; } };
// straffkoder som korta märken (som på arket: K, Li, B1 …)
const flagTxt = f => String(f || '').replace('EJ AJA LISÄLENKKI', 'EL').replace('KEILA KAATUI', 'KK').replace(/\bLI\b/, 'Li').trim();
const advTxt = (r, heats) => r === 'alku' ? '1.–2. semeihin' : r === 'kerailu' ? (heats.every(h => h.ids.length >= 5) ? '1.–2. semeihin' : heats.some(h => h.ids.length >= 5) ? '1.–2. / 1. semeihin' : '1. semeihin') : r === 'lastcall' ? '1. semeihin' : r === 'semi' ? 'sija = finaali (1. A, 2. B …)' : '';

// en förares tävlingsdag som ark: en rad per omgång (alkuerät, keräilyerät, Last Call, semit, finaalit)
function sheetHtml(e) {
  const sh = e.sheet; if (!sh?.rounds?.length) return '<p class="dim">Ingen eräkaavio sparad för den här tävlingen.</p>';
  const c = COL[e.cls] || '#ddd', who = sh.who || {};
  const groups = []; for (const r of sh.rounds) { const k = r.r === 'final' ? 'final' : r.r; let g = groups.find(x => x.k === k); if (!g) groups.push(g = { k, rounds: [] }); g.rounds.push(r); }
  let seq = 0, prevAt = sh.t0 || 0, out = '';
  for (const g of groups) {
    const heats = g.rounds.flatMap(r => r.heats.map((h, i) => ({ ...h, lbl: r.r === 'final' ? `${r.l}-finaali` : String.fromCharCode(65 + i % 26) })));
    const start = prevAt; prevAt = g.rounds[g.rounds.length - 1].at || prevAt;
    out += `<div class="sh-sec"><div class="sh-title" style="--cc:${c}">${esc(short(e.cls))} ${RND[g.k]}</div><div class="sh-meta"><b>${start ? 'klo ' + klo(start) : ''}</b><span>${advTxt(g.k, heats)}${g.k === 'final' ? '1.–3. ylempään finaaliin' : ''}</span></div><div class="sh-heats">`;
    for (const h of heats) {
      const n = Math.max(h.ids.length, h.res.length), best = Math.min(...h.res.map(x => x[3] ?? Infinity)), res = Object.fromEntries(h.res.map(x => [x[0], x]));
      let rows = ''; for (let i = 0; i < n; i++) {
        const a = h.ids[i], b = h.res[i], ra = a != null ? res[a] : null, me = v => v != null && v === sh.me ? ' me' : '';
        const la = a == null ? '' : ra && ra[2] == null ? ' dnf' : ra && ra[1] ? ' pen' : '', lb = b && b[3] != null && b[3] === best && isFinite(best) ? ' fast' : '';
        rows += `<tr><td class="${la}${me(a)}" title="${esc(who[a] || '')}">${a ?? ''}</td><td class="${lb}${me(b?.[0])}" title="${esc(who[b?.[0]] || '')}${b?.[2] != null ? ' · ' + fmtTime(b[2]) : ''}">${b ? b[0] : ''}</td><td class="fl">${b ? esc(flagTxt(b[1])) : ''}</td></tr>`; }
      out += `<div class="sh-heat" style="--cc:${c}"><div class="sh-hh">${++seq} ${h.lbl}</div><table>${rows}</table></div>`;
    }
    out += `</div></div>`;
  }
  return out;
}

export function dataView() {
  const D = U.data; if (!D) { U.view = 'sasong'; return ''; }
  let entries = [], title = '', banner = '', note = '', classes = [], closed = true, rd = null;
  if (D.key) {
    const [sid] = D.key.split(/-(?=r\d)/), round = D.key.slice(sid.length + 1); rd = seasonCal(sid).find(r => r.id === round);
    const b = sesBoard(D.key); for (const k of Object.keys(S.daySheets || {})) if (k.startsWith(D.key + ':') && b && !b.list.has(kid() + ':' + S.daySheets[k].cls)) b.recv({ ...JSON.parse(JSON.stringify(S.daySheets[k])), id: kid() });
    entries = b ? [...b.list.values()] : Object.keys(S.daySheets || {}).filter(k => k.startsWith(D.key + ':')).map(k => S.daySheets[k]);
    classes = rd ? rd.classes.filter(c => entries.some(e => e.cls === c)) : [...new Set(entries.map(e => e.cls))]; closed = rd ? roundClosed(rd, seasonNow(), sid) : true;
    title = rd ? `${tname(rd.track)} ${SESS[rd.kind].name.toLowerCase()} ${dayDate(sid, rd.day)}` : 'Data';
    banner = rd ? `Rokkikraft · säsongen ${seasonYear(sid)} · ${DAYS[rd.day].toLowerCase()} ${SESS[rd.kind].from}:00–${SESS[rd.kind].to === 24 ? '23:59' : SESS[rd.kind].to - 1 + ':59'}` : 'Rokkikraft';
    note = b && !b.connected ? 'Ansluter – andra förares tävlingsdagar dyker upp när anslutningen är klar.' : '';
  } else if (D.local) {
    entries = [D.local]; classes = [D.local.cls]; const sh = D.local.sheet || {};
    title = `${tname(sh.track)} ${new Date(D.local.t).toLocaleDateString('fi-FI')}`; banner = `Rokkikraft · ${sh.title || 'tävlingsdag'}`;
  }
  const cls = classes.includes(D.cls) ? D.cls : classes[0];
  const L = entries.filter(e => e.cls === cls).sort((a, b) => a.pos - b.pos || (a.time ?? 1e9) - (b.time ?? 1e9) || a.t - b.t), pl = trophyPlaces(L);
  const medal = p => p === 1 ? '🥇' : p === 2 ? '🥈' : p === 3 ? '🥉' : p <= 10 ? '🏆' : '';
  let h = `<section class="panel data-top"><div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px"><button class="btn small ghost" data-act="data-back">‹ Tillbaka</button>
      <div class="row">${classes.map(c => `<button class="chip s ${c === cls ? 'on' : ''}" data-act="data-cls" data-arg="${c}">${short(c)} (${entries.filter(e => e.cls === c).length})</button>`).join('')}<button class="btn small" data-act="data-print">🖨 Skriv ut / spara som PDF</button></div></div>
      ${note ? `<p class="dim">${note}</p>` : ''}</section>
    <div class="sheet"><div class="sh-name">${esc(title)}</div><div class="sh-banner">${esc(banner)}</div>`;
  if (!cls) h += `<p class="sh-empty">Inga körningar sparade för den här tävlingen än.</p>`;
  else {
    h += `<div class="sh-sec"><div class="sh-title" style="--cc:${COL[cls]}">${esc(CLASSES[cls])} – dagens resultat${D.key && !closed ? ' (preliminärt – pokalerna delas ut när tävlingen stängt)' : ''}</div>
      <table class="sh-res"><tr><th>Pokal</th><th>Förare</th><th>Team</th><th>Bil</th><th>Nr</th><th>Final</th><th>Plats</th><th>Totaltid</th><th>Poäng</th></tr>
      ${L.map((e, i) => `<tr class="${e.id === kid() ? 'me' : ''}"><td>${D.key ? `${pl[i]} ${medal(pl[i])}` : '–'}</td><td>${esc(e.name)}</td><td>${esc(e.team || '–')}</td><td>${esc(bilNamn(e.car) || '–')}</td><td><b>${esc(e.num)}</b></td><td>${e.final === 'out' ? 'Last Call' : e.final + '-finaali'}</td><td>${e.pos}${e.of ? ' / ' + e.of : ''}</td><td>${e.time != null ? fmtTime(e.time) : 'K'}</td><td>${e.pts}</td></tr>`).join('')}</table></div>`;
    for (const e of L) h += `<div class="sh-driver"><div class="sh-dh" style="--cc:${COL[cls]}"><b>${esc(e.name)}</b>${e.team ? ` · ${esc(e.team)}` : ''}${bilNamn(e.car) ? ` · ${esc(bilNamn(e.car))}` : ''} · #${esc(e.num)} — sija ${e.pos}${e.final !== 'out' ? ` (${e.final}-finaali)` : ''}${e.time != null ? ` · ${fmtTime(e.time)}` : ''}</div>${sheetHtml(e)}</div>`;
    h += `<div class="sh-legend"><span><i class="dnf"></i>bröt / ej i mål</span><span><i class="pen"></i>straff (röd siffra)</span><span><i class="fast"></i>snabbaste varvet i heatet</span><span><i class="me"></i>förarens egen bil</span><span>K = keskeytys · Li = tjuvstart · EL = ej ajanut lisälenkki · KK = keila kaatui · A1–B9 = varningskoder</span></div>`;
  }
  return h + '</div>';
}

export const ACT_DATA = {
  'data-open'(a) { const [key, cls] = String(a).split('|'); U.data = { key, cls, back: U.view }; U.view = 'data'; window.scrollTo(0, 0); },
  'data-ev'() { const ev = U.ev; if (!ev?.ch) return; if (ev.dataKey) { U.data = { key: ev.dataKey, cls: ev.cls, back: 'event' }; } else { const me = ev.ch.overall?.find(o => o.id === 'me') || { pos: 0, pts: 0 }; U.data = { local: dayEntry(ev, me, null), cls: ev.cls, back: 'event' }; } U.view = 'data'; window.scrollTo(0, 0); },
  'data-cls'(a) { if (U.data && CLASSES[a]) U.data.cls = a; },
  'data-back'() { const b = U.data?.back; U.view = b && b !== 'data' ? b : 'sasong'; if (U.view === 'event' && !U.ev) U.view = 'sasong'; },
  'data-print'() { try { window.print(); } catch (e) { toast('Utskrift fungerar inte i den här webbläsaren.'); } return false; },
};
